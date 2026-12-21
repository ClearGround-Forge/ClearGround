"""Standalone CPU ONNX Runtime benchmark CLI for FP32 vs static INT8."""

from __future__ import annotations

import argparse
import json
import os
import platform
import time

import numpy as np
import onnxruntime as ort

from .inference import (
    ModelError,
    ModelName,
    _DEFAULT_ARTIFACTS_DIR,
    _get_session,
    resolve_benchmarks_path,
    resolve_model_path,
)


def _time_batch(session: ort.InferenceSession, batch_size: int, warmup_runs: int, timed_runs: int) -> dict[str, float]:
    # Warm-up runs initialize the session and avoid counting one-time CPU/JIT overhead.
    input_name = session.get_inputs()[0].name
    output_name = session.get_outputs()[0].name
    rng = np.random.default_rng(42)
    # Synthetic RGB tiles use the same tensor shape as real 64x64 inference inputs.
    x = rng.standard_normal((batch_size, 3, 64, 64), dtype=np.float32)

    for _ in range(warmup_runs):
        session.run([output_name], {input_name: x})

    # Record each full session.run call in milliseconds, then report percentile latency.
    times_ms: list[float] = []
    for _ in range(timed_runs):
        t0 = time.perf_counter()
        session.run([output_name], {input_name: x})
        times_ms.append((time.perf_counter() - t0) * 1000.0)

    arr = np.array(times_ms, dtype=np.float64)
    return {
        "p50_ms": round(float(np.percentile(arr, 50)), 2),
        "p95_ms": round(float(np.percentile(arr, 95)), 2),
    }


def run_benchmark(warmup_runs: int = 10, timed_runs: int = 50) -> dict:
    try:
        existing_path = resolve_benchmarks_path()
        existing = json.loads(existing_path.read_text(encoding="utf-8"))
    except (ModelError, OSError, json.JSONDecodeError):
        # Accuracy values are collected separately, so benchmark-only runs start safely with zeroes.
        existing = {}

    results: dict[str, dict] = {}
    for model in ("fp32", "int8"):
        m: ModelName = model
        model_path = resolve_model_path(m)
        size_mb = round(model_path.stat().st_size / 1_000_000, 2)
        session = _get_session(m)

        # Batch 64 is the production-oriented throughput case; batch 1 shows single-tile latency.
        b64 = _time_batch(session, batch_size=64, warmup_runs=warmup_runs, timed_runs=timed_runs)
        b1 = _time_batch(session, batch_size=1, warmup_runs=warmup_runs, timed_runs=timed_runs)

        prev = existing.get(m, {})
        results[m] = {
            "size_mb": size_mb,
            "p50_ms_batch64": b64["p50_ms"],
            "p95_ms_batch64": b64["p95_ms"],
            "p50_ms_batch1": b1["p50_ms"],
            "p95_ms_batch1": b1["p95_ms"],
            "p50_ms_per_tile": round(b64["p50_ms"] / 64.0, 3),
            # Preserve accuracy metadata from the existing benchmark file when refreshing timings.
            "top1_acc": float(prev.get("top1_acc", 0.0)),
            "top1_acc_10class": float(prev.get("top1_acc_10class", 0.0)),
        }

    fp32_ms = results["fp32"]["p50_ms_batch64"]
    int8_ms = results["int8"]["p50_ms_batch64"]
    fp32_mb = results["fp32"]["size_mb"]
    int8_mb = results["int8"]["size_mb"]

    threads_env = os.getenv("ML_INTRA_OP_THREADS")
    threads = int(threads_env) if threads_env else (os.cpu_count() or 1)

    return {
        "fp32": results["fp32"],
        "int8": results["int8"],
        "speedup_x": round(fp32_ms / int8_ms, 2) if int8_ms > 0 else 0.0,
        "size_reduction_pct": round((1.0 - int8_mb / fp32_mb) * 100.0, 1) if fp32_mb > 0 else 0.0,
        "hardware": {
            "cpu": platform.processor() or platform.machine(),
            "cpu_count": os.cpu_count() or 1,
            "intra_op_threads": threads,
            "ort_version": ort.__version__,
            "provider": "CPUExecutionProvider",
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark ClearGround FP32 vs INT8 ONNX models on CPU.")
    parser.add_argument("--warmup", type=int, default=10)
    parser.add_argument("--runs", type=int, default=50)
    parser.add_argument("--write", action="store_true", help="Overwrite ml/artifacts/benchmarks.json with fresh timings.")
    args = parser.parse_args()

    payload = run_benchmark(warmup_runs=args.warmup, timed_runs=args.runs)
    formatted = json.dumps(payload, indent=2)
    print(formatted)

    if args.write:
        out_path = _DEFAULT_ARTIFACTS_DIR / "benchmarks.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(formatted + "\n", encoding="utf-8")
        print(f"\nWrote benchmark results to {out_path}")


if __name__ == "__main__":
    main()
