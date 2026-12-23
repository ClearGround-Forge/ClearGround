"""Offline and real-tile QA harness for ClearGround ONNX inference.

Usage:
    # Offline contract, FP32/INT8 agreement, confidence gating, and domain-shift probe:
    python -m ml.qa_check

    # Real Sentinel-2 preset tiles (excluding cloud_masked tiles via gis_result.json):
    python -m ml.qa_check --tiles data/cache/<preset_id>/tiles_rgb.npz --gis-json data/cache/<preset_id>/gis_result.json

    # Optional EuroSAT reference comparison (>15% per-channel mean/std drift flag):
    python -m ml.qa_check --tiles data/cache/<preset_id>/tiles_rgb.npz --ref-tiles path/to/eurosat_val.npy
"""

from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import sys

import numpy as np

from ml.inference import CLASSES, ClassifyResult, classify_tiles, warmup


def _assert_contract(res: ClassifyResult, expected_n: int, tag: str) -> None:
    assert res.n_tiles == expected_n, f"{tag}: expected n_tiles={expected_n}, got {res.n_tiles}"
    assert len(res.labels) == expected_n, f"{tag}: len(labels) mismatch"
    assert res.confidences.shape == (expected_n,), f"{tag}: confidences shape {res.confidences.shape}"
    assert res.probs.shape == (expected_n, len(CLASSES)), f"{tag}: probs shape {res.probs.shape}"

    valid_classes = set(CLASSES)
    bad_labels = [lbl for lbl in res.labels if lbl not in valid_classes]
    assert not bad_labels, f"{tag}: invalid contract labels found: {bad_labels[:5]}"

    if expected_n > 0:
        assert np.all(np.isfinite(res.confidences)), f"{tag}: non-finite confidences"
        assert np.all(np.isfinite(res.probs)), f"{tag}: non-finite probabilities"
        assert float(res.confidences.min()) >= 0.0 and float(res.confidences.max()) <= 1.0 + 1e-5, (
            f"{tag}: confidences out of [0, 1]"
        )
        row_sums = res.probs.sum(axis=1)
        assert np.allclose(row_sums, 1.0, atol=1e-4), (
            f"{tag}: probability rows do not sum to 1 (min={row_sums.min():.5f}, max={row_sums.max():.5f})"
        )
        assert np.allclose(res.confidences, res.probs.max(axis=1), atol=1e-4), (
            f"{tag}: confidences do not match max(probs)"
        )


def _run_edge_and_dtype_checks(rng: np.random.Generator, batch_size: int) -> None:
    print("1. Contract, edge-case, and dtype equivalence checks...")

    # N=0 cloud-masked empty scene
    empty = np.empty((0, 64, 64, 3), dtype=np.uint8)
    for model in ("fp32", "int8"):
        res = classify_tiles(empty, model=model, batch_size=batch_size)
        _assert_contract(res, expected_n=0, tag=f"empty/{model}")

    # N=1 single tile
    single = rng.integers(0, 256, size=(1, 64, 64, 3), dtype=np.uint8)
    for model in ("fp32", "int8"):
        res = classify_tiles(single, model=model, batch_size=batch_size)
        _assert_contract(res, expected_n=1, tag=f"single/{model}")

    # uint8 (0-255) vs float32 (0-1) scaling equivalence
    sample_u8 = rng.integers(0, 256, size=(32, 64, 64, 3), dtype=np.uint8)
    sample_f32 = sample_u8.astype(np.float32) / 255.0
    for model in ("fp32", "int8"):
        r_u8 = classify_tiles(sample_u8, model=model, batch_size=batch_size)
        r_f32 = classify_tiles(sample_f32, model=model, batch_size=batch_size)
        _assert_contract(r_u8, expected_n=32, tag=f"u8/{model}")
        _assert_contract(r_f32, expected_n=32, tag=f"f32/{model}")
        assert r_u8.labels == r_f32.labels, f"{model}: uint8 vs float32 label mismatch"
        max_diff = float(np.max(np.abs(r_u8.probs - r_f32.probs)))
        assert max_diff < 1e-4, f"{model}: uint8 vs float32 max prob diff too high ({max_diff:.6f})"

    print("   OK: N=0, N=1, 7-class contract, and uint8/float32 scaling equivalence passed.")


def _load_tiles(path: Path) -> np.ndarray:
    if not path.exists():
        raise FileNotFoundError(f"Tiles file not found: {path}")

    if path.suffix.lower() == ".npz":
        with np.load(path) as data:
            for preferred_key in ("tiles_rgb", "tiles"):
                if preferred_key in data:
                    arr = data[preferred_key]
                    break
            else:
                arr = next(
                    (data[k] for k in data.files if data[k].ndim == 4),
                    None,
                )
                if arr is None:
                    raise ValueError(f"No 4D tile array found in {path} (keys={data.files})")
    else:
        arr = np.load(path)

    if arr.ndim != 4 or arr.shape[1:] != (64, 64, 3):
        raise ValueError(f"Expected shape (N, 64, 64, 3), got {arr.shape}")
    return arr


def _filter_cloud_masked(tiles: np.ndarray, gis_json_path: Path) -> tuple[np.ndarray, int]:
    if not gis_json_path.exists():
        raise FileNotFoundError(f"GIS result JSON not found: {gis_json_path}")

    payload = json.loads(gis_json_path.read_text(encoding="utf-8"))
    features = payload.get("features")
    if features is None and isinstance(payload.get("geojson"), dict):
        features = payload["geojson"].get("features")
    if not isinstance(features, list):
        raise ValueError(f"No 'features' list found in {gis_json_path}")
    if len(features) != tiles.shape[0]:
        raise ValueError(
            f"Feature count ({len(features)}) != tile count ({tiles.shape[0]}) in {gis_json_path}"
        )

    keep_mask = np.array(
        [
            ((f.get("properties") or {}).get("status") != "cloud_masked")
            and not bool((f.get("properties") or {}).get("cloud_masked", False))
            for f in features
        ],
        dtype=bool,
    )
    excluded = int((~keep_mask).sum())
    return tiles[keep_mask], excluded


def _to_float01(tiles: np.ndarray) -> np.ndarray:
    x = tiles.astype(np.float32, copy=False)
    if np.issubdtype(tiles.dtype, np.integer) or (x.size > 0 and float(np.nanmax(x)) > 1.5):
        x = x / 255.0
    return np.clip(x, 0.0, 1.0)


def _print_input_stats(
    tiles: np.ndarray,
    source_label: str,
    ref_tiles: np.ndarray | None = None,
    excluded_clouds: int = 0,
) -> None:
    print(f"\n2. Input tile stats & domain-alignment check ({source_label})...")
    print(f"   shape={tiles.shape}  dtype={tiles.dtype}")
    if excluded_clouds > 0:
        print(f"   cloud_masked excluded via --gis-json: {excluded_clouds} tiles")
    if tiles.dtype != np.uint8:
        print(f"   [WARN] Contract expects uint8 tiles_rgb, got {tiles.dtype}.")
    if tiles.shape[0] == 0:
        print("   (0 valid tiles after filtering)")
        return

    vals = tiles.astype(np.float32, copy=False)
    if not np.all(np.isfinite(vals)):
        print("   [WARN] Non-finite pixel values (NaN/Inf) detected in input tiles!")
    if np.issubdtype(tiles.dtype, np.integer) and float(vals.max()) > 255.0:
        print(f"   [WARN] Integer max={vals.max():.1f} exceeds 255 (unscaled DN values?).")

    x01 = _to_float01(tiles)
    ch_mean = x01.mean(axis=(0, 1, 2))
    ch_std = x01.std(axis=(0, 1, 2))
    zero_pct = float((x01 <= 0.0).mean() * 100.0)
    sat_pct = float((x01 >= 1.0).mean() * 100.0)

    print(f"   raw min={vals.min():.3f}  max={vals.max():.3f}  clipped_0={zero_pct:.2f}%  sat_255={sat_pct:.2f}%")
    print(f"   RGB mean (0-1): R={ch_mean[0]:.4f}  G={ch_mean[1]:.4f}  B={ch_mean[2]:.4f}")
    print(f"   RGB std  (0-1): R={ch_std[0]:.4f}  G={ch_std[1]:.4f}  B={ch_std[2]:.4f}")

    if ref_tiles is not None and ref_tiles.shape[0] > 0:
        ref01 = _to_float01(ref_tiles)
        ref_mean = ref01.mean(axis=(0, 1, 2))
        ref_std = ref01.std(axis=(0, 1, 2))
        mean_drift = [
            100.0 * abs(float(ch_mean[c] - ref_mean[c])) / max(float(ref_mean[c]), 1e-6)
            for c in range(3)
        ]
        std_drift = [
            100.0 * abs(float(ch_std[c] - ref_std[c])) / max(float(ref_std[c]), 1e-6)
            for c in range(3)
        ]
        print(
            f"   Ref RGB mean:   R={ref_mean[0]:.4f}  G={ref_mean[1]:.4f}  B={ref_mean[2]:.4f} "
            f"(std: {ref_std[0]:.4f}, {ref_std[1]:.4f}, {ref_std[2]:.4f})"
        )
        print(f"   Mean drift vs ref: R={mean_drift[0]:.1f}%  G={mean_drift[1]:.1f}%  B={mean_drift[2]:.1f}%")
        print(f"   Std  drift vs ref: R={std_drift[0]:.1f}%  G={std_drift[1]:.1f}%  B={std_drift[2]:.1f}%")
        if max(mean_drift) > 15.0 or max(std_drift) > 15.0:
            print("   [WARN] Per-channel mean or std drift exceeds 15% — review RGB_STRETCH_MAX with GIS.")


def _run_fp32_vs_int8(tiles: np.ndarray, batch_size: int, conf_threshold: float) -> None:
    print(f"\n3. FP32 vs INT8 agreement, confidence gating (< {conf_threshold:.2f}), and class distribution...")
    r_fp32 = classify_tiles(tiles, model="fp32", batch_size=batch_size)
    r_int8 = classify_tiles(tiles, model="int8", batch_size=batch_size)
    _assert_contract(r_fp32, expected_n=int(tiles.shape[0]), tag="batch/fp32")
    _assert_contract(r_int8, expected_n=int(tiles.shape[0]), tag="batch/int8")

    n = int(tiles.shape[0])
    if n == 0:
        print("   0 tiles: both models returned empty contract results.")
        return

    matches = sum(a == b for a, b in zip(r_fp32.labels, r_int8.labels))
    agreement_pct = 100.0 * matches / n
    max_prob_diff = float(np.max(np.abs(r_fp32.probs - r_int8.probs)))
    speedup = (r_fp32.total_ms / r_int8.total_ms) if r_int8.total_ms > 0 else 0.0

    unc_fp32 = int((r_fp32.confidences < conf_threshold).sum())
    unc_int8 = int((r_int8.confidences < conf_threshold).sum())

    conf_indices = [i for i, c in enumerate(r_fp32.confidences) if c >= conf_threshold]
    if conf_indices:
        conf_matches = sum(r_fp32.labels[i] == r_int8.labels[i] for i in conf_indices)
        conf_agree_str = f"{conf_matches}/{len(conf_indices)} ({100.0 * conf_matches / len(conf_indices):.1f}%)"
    else:
        conf_agree_str = "n/a (0 confident tiles)"

    print(
        f"   FP32: {r_fp32.total_ms:7.2f} ms ({r_fp32.per_tile_ms:.3f} ms/tile) | "
        f"mean_conf={r_fp32.confidences.mean():.3f} min_conf={r_fp32.confidences.min():.3f} | "
        f"uncertain={unc_fp32}/{n} ({100.0 * unc_fp32 / n:.1f}%)"
    )
    print(
        f"   INT8: {r_int8.total_ms:7.2f} ms ({r_int8.per_tile_ms:.3f} ms/tile) | "
        f"mean_conf={r_int8.confidences.mean():.3f} min_conf={r_int8.confidences.min():.3f} | "
        f"uncertain={unc_int8}/{n} ({100.0 * unc_int8 / n:.1f}%)"
    )
    print(
        f"   Agreement (all): {matches}/{n} ({agreement_pct:.1f}%) | "
        f"Agreement (FP32>={conf_threshold:.2f}): {conf_agree_str}"
    )
    print(f"   INT8 speedup: {speedup:.2f}x | max |prob diff|: {max_prob_diff:.4f}")

    c_fp32 = Counter(r_fp32.labels)
    c_int8 = Counter(r_int8.labels)
    print("\n   Class Distribution:")
    print(f"   {'Class':<14} {'FP32':>6} {'INT8':>6}")
    print(f"   {'-' * 14} {'-' * 6} {'-' * 6}")
    for cls in CLASSES:
        print(f"   {cls:<14} {c_fp32.get(cls, 0):>6} {c_int8.get(cls, 0):>6}")
    print(f"   {'-' * 14} {'-' * 6} {'-' * 6}")
    print(f"   {'Uncertain':<14} {unc_fp32:>6} {unc_int8:>6}")


def _run_domain_shift_probe(tiles: np.ndarray, batch_size: int, conf_threshold: float) -> None:
    print("\n4. Radiometric / domain-shift probe (up to 64 evenly sampled tiles)...")
    if tiles.shape[0] == 0:
        print("   Skipped (0 tiles).")
        return

    n_sample = min(64, int(tiles.shape[0]))
    sample_idx = np.linspace(0, int(tiles.shape[0]) - 1, num=n_sample, dtype=int)
    base = _to_float01(tiles[sample_idx])
    regimes = [
        ("normal (1.0x)", base),
        ("dark (0.35x)", np.clip(base * 0.35, 0.0, 1.0)),
        ("dim (0.70x)", np.clip(base * 0.70, 0.0, 1.0)),
        ("bright (1.30x)", np.clip(base * 1.30, 0.0, 1.0)),
        ("hazy (0.5x+0.43)", np.clip(base * 0.50 + 0.43, 0.0, 1.0)),
    ]

    print(
        f"   {'Regime':<18} {'Agree%':>7} {'INT8 Conf':>10} {'Uncert%':>8} {'Top INT8 Class (Share)':<26}"
    )
    print(f"   {'-' * 18} {'-' * 7} {'-' * 10} {'-' * 8} {'-' * 26}")
    for name, shifted in regimes:
        shifted_u8 = np.rint(shifted * 255.0).astype(np.uint8)
        r_fp32 = classify_tiles(shifted_u8, model="fp32", batch_size=batch_size)
        r_int8 = classify_tiles(shifted_u8, model="int8", batch_size=batch_size)
        _assert_contract(r_fp32, expected_n=shifted_u8.shape[0], tag=f"probe/{name}/fp32")
        _assert_contract(r_int8, expected_n=shifted_u8.shape[0], tag=f"probe/{name}/int8")

        n = shifted_u8.shape[0]
        agree_pct = 100.0 * sum(a == b for a, b in zip(r_fp32.labels, r_int8.labels)) / n
        unc_pct = 100.0 * float((r_int8.confidences < conf_threshold).mean())
        top_cls, top_cnt = Counter(r_int8.labels).most_common(1)[0]
        top_summary = f"{top_cls} ({100.0 * top_cnt / n:.0f}%)"
        print(
            f"   {name:<18} {agree_pct:>6.1f}% {r_int8.confidences.mean():>10.3f} "
            f"{unc_pct:>7.1f}% {top_summary:<26}"
        )


def main() -> int:
    parser = argparse.ArgumentParser(description="ClearGround ML QA harness")
    parser.add_argument("--tiles", type=Path, default=None, help="Optional .npy/.npz file of [N, 64, 64, 3] tiles")
    parser.add_argument(
        "--gis-json",
        type=Path,
        default=None,
        help="Optional gis_result.json to exclude cloud_masked tiles from QA stats",
    )
    parser.add_argument(
        "--ref-tiles",
        type=Path,
        default=None,
        help="Optional EuroSAT validation .npy/.npz for per-channel mean/std drift check",
    )
    parser.add_argument(
        "--conf-threshold",
        type=float,
        default=0.50,
        help="Confidence gate threshold for uncertain tiles (default: 0.50)",
    )
    parser.add_argument("--batch-size", type=int, default=64, help="Inference batch size (default: 64)")
    parser.add_argument("--seed", type=int, default=42, help="RNG seed for offline synthetic checks")
    args = parser.parse_args()

    rng = np.random.default_rng(args.seed)

    print("Warming up ONNX sessions...")
    warmup()

    _run_edge_and_dtype_checks(rng, batch_size=args.batch_size)

    if args.tiles is not None:
        tiles = _load_tiles(args.tiles)
        source_label = str(args.tiles)
    else:
        base_colors = rng.integers(35, 220, size=(400, 1, 1, 3), dtype=np.int16)
        noise = rng.integers(-25, 26, size=(400, 64, 64, 3), dtype=np.int16)
        tiles = np.clip(base_colors + noise, 0, 255).astype(np.uint8)
        source_label = "offline synthetic 400-tile grid"

    excluded_clouds = 0
    if args.gis_json is not None:
        tiles, excluded_clouds = _filter_cloud_masked(tiles, args.gis_json)

    ref_tiles = _load_tiles(args.ref_tiles) if args.ref_tiles is not None else None

    _print_input_stats(
        tiles,
        source_label=source_label,
        ref_tiles=ref_tiles,
        excluded_clouds=excluded_clouds,
    )
    _run_fp32_vs_int8(tiles, batch_size=args.batch_size, conf_threshold=args.conf_threshold)
    _run_domain_shift_probe(tiles, batch_size=args.batch_size, conf_threshold=args.conf_threshold)

    print("\nALL ML QA CHECKS COMPLETED SUCCESSFULLY.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
