"""Real-tile FP32 vs. Static INT8 quantization audit for ClearGround.

Reuses ml.inference and ml.qa_check to quantify disagreement forensics,
confidence-gate behavior (< 0.50 Uncertain), probability drift, and
multi-run CPU throughput across verified Sentinel-2 preset caches.

Usage:
    python -m ml.quant_audit
    python -m ml.quant_audit --runs 5 --markdown
"""

from __future__ import annotations

import argparse
from collections import Counter
import os
from pathlib import Path
import statistics
import sys

import numpy as np
import onnxruntime as ort

from ml.inference import classify_tiles, warmup
from ml.qa_check import _filter_cloud_masked, _load_tiles

DEFAULT_PRESETS: tuple[tuple[str, str], ...] = (
    ("thessaly_flood_2023", "Thessaly Floods (2023)"),
    ("palisades_wildfire_2025", "Pacific Palisades Wildfire (2025)"),
)

HIGH_PRIORITY_CLASSES: frozenset[str] = frozenset({"Residential", "Industrial", "Highway"})


def _audit_preset(
    preset_id: str,
    display_name: str,
    cache_root: Path,
    conf_threshold: float,
    batch_size: int,
    runs: int,
) -> dict:
    preset_dir = cache_root / preset_id
    tiles_path = preset_dir / "tiles_rgb.npz"
    gis_path = preset_dir / "gis_result.json"

    raw_tiles = _load_tiles(tiles_path)
    valid_tiles, excluded_clouds = _filter_cloud_masked(raw_tiles, gis_path)
    n = int(valid_tiles.shape[0])

    fp32_times: list[float] = []
    int8_times: list[float] = []
    r_fp32 = None
    r_int8 = None

    for _ in range(max(1, runs)):
        r_fp32 = classify_tiles(valid_tiles, model="fp32", batch_size=batch_size)
        r_int8 = classify_tiles(valid_tiles, model="int8", batch_size=batch_size)
        fp32_times.append(float(r_fp32.total_ms))
        int8_times.append(float(r_int8.total_ms))

    assert r_fp32 is not None and r_int8 is not None

    fp32_med = statistics.median(fp32_times)
    int8_med = statistics.median(int8_times)
    speedup = (fp32_med / int8_med) if int8_med > 0 else 0.0

    total_flips = 0
    confident_both_count = 0
    confident_both_flips = 0
    fp32_conf_count = 0
    fp32_conf_flips = 0
    gated_flips = 0
    high_priority_boundary_flips = 0
    confident_hp_boundary_flips = 0
    transitions: Counter[tuple[str, str]] = Counter()
    confident_transitions: Counter[tuple[str, str]] = Counter()

    for i in range(n):
        l_fp = r_fp32.labels[i]
        l_i8 = r_int8.labels[i]
        c_fp = float(r_fp32.confidences[i])
        c_i8 = float(r_int8.confidences[i])

        fp_conf = c_fp >= conf_threshold
        i8_conf = c_i8 >= conf_threshold
        both_conf = fp_conf and i8_conf

        if fp_conf:
            fp32_conf_count += 1
        if both_conf:
            confident_both_count += 1

        if l_fp != l_i8:
            total_flips += 1
            transitions[(l_fp, l_i8)] += 1
            crosses_hp = (l_fp in HIGH_PRIORITY_CLASSES) != (l_i8 in HIGH_PRIORITY_CLASSES)
            if crosses_hp:
                high_priority_boundary_flips += 1

            if fp_conf:
                fp32_conf_flips += 1
            if both_conf:
                confident_both_flips += 1
                confident_transitions[(l_fp, l_i8)] += 1
                if crosses_hp:
                    confident_hp_boundary_flips += 1
            else:
                gated_flips += 1

    eff_fp32 = [
        lbl if c >= conf_threshold else "Uncertain"
        for lbl, c in zip(r_fp32.labels, r_fp32.confidences)
    ]
    eff_int8 = [
        lbl if c >= conf_threshold else "Uncertain"
        for lbl, c in zip(r_int8.labels, r_int8.confidences)
    ]
    eff_matches = sum(a == b for a, b in zip(eff_fp32, eff_int8))

    low_hi = max(conf_threshold, 0.70)
    mid_hi = max(low_hi, 0.90)

    def _bands(confs: np.ndarray) -> dict[str, int]:
        return {
            "uncertain": int((confs < conf_threshold).sum()),
            "mid": int(((confs >= conf_threshold) & (confs < low_hi)).sum()),
            "high": int(((confs >= low_hi) & (confs < mid_hi)).sum()),
            "very_high": int((confs >= mid_hi).sum()),
        }

    abs_diff = np.abs(r_fp32.probs - r_int8.probs)
    conf_delta = r_int8.confidences - r_fp32.confidences
    if n > 0:
        tile_max_diff = abs_diff.max(axis=1)
        mean_conf_fp32 = float(r_fp32.confidences.mean())
        mean_conf_int8 = float(r_int8.confidences.mean())
        mean_conf_delta = float(conf_delta.mean())
        mean_abs_prob_diff = float(abs_diff.mean())
        p95_tile_max_prob_diff = float(np.percentile(tile_max_diff, 95))
        max_abs_prob_diff = float(abs_diff.max())
    else:
        mean_conf_fp32 = 0.0
        mean_conf_int8 = 0.0
        mean_conf_delta = 0.0
        mean_abs_prob_diff = 0.0
        p95_tile_max_prob_diff = 0.0
        max_abs_prob_diff = 0.0

    return {
        "preset_id": preset_id,
        "display_name": display_name,
        "n_total": int(raw_tiles.shape[0]),
        "n_valid": n,
        "excluded_clouds": excluded_clouds,
        "fp32_med_ms": fp32_med,
        "int8_med_ms": int8_med,
        "fp32_per_tile_ms": fp32_med / n if n else 0.0,
        "int8_per_tile_ms": int8_med / n if n else 0.0,
        "speedup": speedup,
        "overall_agree_pct": 100.0 * (n - total_flips) / n if n else 100.0,
        "gated_agree_pct": 100.0 * eff_matches / n if n else 100.0,
        "fp32_conf_count": fp32_conf_count,
        "fp32_conf_agree_pct": (
            100.0 * (fp32_conf_count - fp32_conf_flips) / fp32_conf_count
            if fp32_conf_count
            else 100.0
        ),
        "confident_both_count": confident_both_count,
        "confident_both_flips": confident_both_flips,
        "total_flips": total_flips,
        "gated_flips": gated_flips,
        "hp_boundary_flips": high_priority_boundary_flips,
        "confident_hp_boundary_flips": confident_hp_boundary_flips,
        "top_transitions": transitions.most_common(5),
        "confident_transitions": confident_transitions.most_common(5),
        "bands_fp32": _bands(r_fp32.confidences),
        "bands_int8": _bands(r_int8.confidences),
        "mean_conf_fp32": mean_conf_fp32,
        "mean_conf_int8": mean_conf_int8,
        "mean_conf_delta": mean_conf_delta,
        "mean_abs_prob_diff": mean_abs_prob_diff,
        "p95_tile_max_prob_diff": p95_tile_max_prob_diff,
        "max_abs_prob_diff": max_abs_prob_diff,
        "probs_abs_diff": abs_diff,
        "conf_deltas": conf_delta,
    }


def _artifact_size_mb(path: Path) -> str:
    if not path.exists():
        return "n/a"
    size_bytes = path.stat().st_size
    return f"{size_bytes / 1_000_000:.2f} MB ({size_bytes / (1024 * 1024):.2f} MiB)"


def _print_report(results: list[dict], conf_threshold: float, runs: int, markdown: bool) -> None:
    artifacts_dir = Path(os.environ.get("ML_ARTIFACTS_DIR", "ml/artifacts"))
    fp32_size = _artifact_size_mb(artifacts_dir / "model_fp32.onnx")
    int8_size = _artifact_size_mb(artifacts_dir / "model_int8.onnx")

    low_hi = max(conf_threshold, 0.70)
    mid_hi = max(low_hi, 0.90)

    print(f"Environment: ONNX Runtime {ort.__version__} | logical CPUs: {os.cpu_count()} | runs/preset: {runs}")
    print(f"Artifacts:   model_fp32.onnx = {fp32_size} | model_int8.onnx = {int8_size}")
    print(f"Gate:        conf_threshold = {conf_threshold:.2f} | high-priority set = {sorted(HIGH_PRIORITY_CLASSES)}\n")

    if markdown:
        print("### 1. Disagreement & Triage-Safety Forensics (Real 20x20 Sentinel-2 Caches)\n")
        print(
            "| Preset | Valid Tiles (Cloud Excl.) | Raw Agreement | Gated Agreement | "
            f"FP32>={conf_threshold:.2f} Agree | Total Flips (Gated / Both>={conf_threshold:.2f}) | "
            "Confident Built-Up Boundary Flips |"
        )
        print("|---|---:|---:|---:|---:|---:|---:|")
        for r in results:
            print(
                f"| {r['display_name']} | {r['n_valid']} ({r['excluded_clouds']}) | "
                f"{r['overall_agree_pct']:.1f}% | {r['gated_agree_pct']:.1f}% | "
                f"{r['fp32_conf_agree_pct']:.1f}% ({r['fp32_conf_count']} tiles) | "
                f"{r['total_flips']} ({r['gated_flips']} / {r['confident_both_flips']}) | "
                f"{r['confident_hp_boundary_flips']} |"
            )

        print("\n### 2. Confidence Calibration & OOD Uncertainty Gating\n")
        print(
            f"| Preset | Model | <{conf_threshold:.2f} (Uncertain) | "
            f"{conf_threshold:.2f}-{low_hi:.2f} | {low_hi:.2f}-{mid_hi:.2f} | >={mid_hi:.2f} | Mean Conf |"
        )
        print("|---|---|---:|---:|---:|---:|---:|")
        for r in results:
            for model_lbl, bands, mconf in (
                ("FP32", r["bands_fp32"], r["mean_conf_fp32"]),
                ("INT8", r["bands_int8"], r["mean_conf_int8"]),
            ):
                unc = bands["uncertain"]
                unc_pct = (100.0 * unc / r["n_valid"]) if r["n_valid"] else 0.0
                print(
                    f"| {r['display_name']} | {model_lbl} | "
                    f"{unc} ({unc_pct:.1f}%) | "
                    f"{bands['mid']} | {bands['high']} | {bands['very_high']} | {mconf:.3f} |"
                )

        print("\n### 3. Probability Stability & Local Median CPU Throughput\n")
        print(
            "| Preset | Mean Abs Prob Diff | p95 Tile Max Prob Diff | Max Prob Diff | "
            "Mean Conf Shift (INT8-FP32) | FP32 Median | INT8 Median | Speedup |"
        )
        print("|---|---:|---:|---:|---:|---:|---:|---:|")
        for r in results:
            print(
                f"| {r['display_name']} | {r['mean_abs_prob_diff']:.4f} | "
                f"{r['p95_tile_max_prob_diff']:.4f} | {r['max_abs_prob_diff']:.4f} | "
                f"{r['mean_conf_delta']:+.4f} | {r['fp32_med_ms']:.2f} ms ({r['fp32_per_tile_ms']:.3f} ms/tile) | "
                f"{r['int8_med_ms']:.2f} ms ({r['int8_per_tile_ms']:.3f} ms/tile) | **{r['speedup']:.2f}x** |"
            )

        print("\n### 4. Top FP32 -> INT8 Flip Pairs\n")
        for r in results:
            all_pairs = ", ".join(f"`{a} -> {b}` ({c})" for (a, b), c in r["top_transitions"]) or "none"
            conf_pairs = ", ".join(f"`{a} -> {b}` ({c})" for (a, b), c in r["confident_transitions"]) or "none"
            print(f"- **{r['display_name']}:** all flips = {all_pairs} | both>={conf_threshold:.2f} flips = {conf_pairs}")
    else:
        for r in results:
            print(f"=== {r['display_name']} ({r['preset_id']}) ===")
            print(f"  Valid tiles: {r['n_valid']}/{r['n_total']} (cloud_masked excluded: {r['excluded_clouds']})")
            print(
                f"  Median CPU ({runs} runs): FP32={r['fp32_med_ms']:.2f} ms ({r['fp32_per_tile_ms']:.3f} ms/tile) | "
                f"INT8={r['int8_med_ms']:.2f} ms ({r['int8_per_tile_ms']:.3f} ms/tile) | Speedup={r['speedup']:.2f}x"
            )
            print(
                f"  Agreement: raw={r['overall_agree_pct']:.1f}% | gated={r['gated_agree_pct']:.1f}% | "
                f"FP32>={conf_threshold:.2f}={r['fp32_conf_agree_pct']:.1f}% ({r['fp32_conf_count']} tiles)"
            )
            print(
                f"  Flips: total={r['total_flips']} | gated (<{conf_threshold:.2f})={r['gated_flips']} | "
                f"both>={conf_threshold:.2f}={r['confident_both_flips']} | "
                f"confident built-up boundary flips={r['confident_hp_boundary_flips']}"
            )
            print(
                f"  Prob drift: mean|dp|={r['mean_abs_prob_diff']:.4f} | "
                f"p95_tile_max|dp|={r['p95_tile_max_prob_diff']:.4f} | "
                f"max|dp|={r['max_abs_prob_diff']:.4f} | mean_conf_shift={r['mean_conf_delta']:+.4f}"
            )
            print(f"  Bands FP32: {r['bands_fp32']} (mean={r['mean_conf_fp32']:.3f})")
            print(f"  Bands INT8: {r['bands_int8']} (mean={r['mean_conf_int8']:.3f})")
            print(f"  Top transitions (all):       {r['top_transitions']}")
            print(f"  Top transitions (both>=0.5): {r['confident_transitions']}\n")

    all_abs = np.concatenate([r["probs_abs_diff"] for r in results], axis=0)
    all_cd = np.concatenate([r["conf_deltas"] for r in results], axis=0)
    tot_valid = sum(r["n_valid"] for r in results)
    tot_flips = sum(r["total_flips"] for r in results)
    tot_both_flips = sum(r["confident_both_flips"] for r in results)
    tot_conf_hp = sum(r["confident_hp_boundary_flips"] for r in results)
    comb_agree = (100.0 * (tot_valid - tot_flips) / tot_valid) if tot_valid else 100.0
    comb_mean_abs = float(all_abs.mean()) if all_abs.size else 0.0
    comb_mean_cd = float(all_cd.mean()) if all_cd.size else 0.0
    print(
        f"\nCombined ({tot_valid} real non-cloud tiles): "
        f"raw agreement={comb_agree:.1f}% ({tot_valid - tot_flips}/{tot_valid}), "
        f"both>={conf_threshold:.2f} flips={tot_both_flips}, "
        f"confident built-up boundary flips={tot_conf_hp}, "
        f"mean_abs_prob_diff={comb_mean_abs:.4f}, mean_conf_shift={comb_mean_cd:+.4f}."
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Real-tile FP32 vs INT8 quantization audit")
    parser.add_argument("--cache-root", type=Path, default=Path("data/cache"), help="Preset cache directory")
    parser.add_argument("--conf-threshold", type=float, default=0.50, help="Confidence gate threshold")
    parser.add_argument("--batch-size", type=int, default=64, help="Inference batch size")
    parser.add_argument("--runs", type=int, default=3, help="Timed runs per preset for median latency")
    parser.add_argument("--markdown", action="store_true", help="Print copy-ready Markdown tables")
    args = parser.parse_args()

    warmup()
    results = [
        _audit_preset(
            preset_id=pid,
            display_name=name,
            cache_root=args.cache_root,
            conf_threshold=args.conf_threshold,
            batch_size=args.batch_size,
            runs=args.runs,
        )
        for pid, name in DEFAULT_PRESETS
    ]
    _print_report(results, conf_threshold=args.conf_threshold, runs=args.runs, markdown=args.markdown)
    return 0


if __name__ == "__main__":
    sys.exit(main())
