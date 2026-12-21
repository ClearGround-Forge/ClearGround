"""Smoke tests for ClearGround CPU ONNX inference engine."""

from __future__ import annotations

import numpy as np

from .inference import CLASSES, classify_tiles, get_model_stats, warmup


def main() -> None:
    print("1. Warmup...")
    loaded = warmup()
    print("   loaded:", loaded)
    assert loaded == {"fp32": True, "int8": True}, f"Both models must load: {loaded}"

    print("2. Edge cases (N=0 and N=1)...")
    empty = classify_tiles(np.empty((0, 64, 64, 3), dtype=np.uint8), model="int8")
    assert empty.n_tiles == 0 and empty.labels == [] and empty.probs.shape == (0, 7)

    rng = np.random.default_rng(0)
    single = classify_tiles(rng.integers(0, 256, size=(1, 64, 64, 3), dtype=np.uint8), model="int8")
    assert single.n_tiles == 1 and len(single.labels) == 1 and single.labels[0] in CLASSES
    assert np.isclose(single.probs.sum(), 1.0, atol=1e-4)

    print("3. Full 20x20 grid (400 tiles) FP32 vs INT8...")
    grid = rng.integers(0, 256, size=(400, 64, 64, 3), dtype=np.uint8)
    res_fp32 = classify_tiles(grid, model="fp32", batch_size=64)
    res_int8 = classify_tiles(grid, model="int8", batch_size=64)

    for res in (res_fp32, res_int8):
        assert res.n_tiles == 400
        assert len(res.labels) == 400
        assert res.confidences.shape == (400,)
        assert res.probs.shape == (400, 7)
        assert all(lbl in CLASSES for lbl in res.labels)
        assert np.allclose(res.probs.sum(axis=1), 1.0, atol=1e-4)
        assert res.total_ms > 0.0
        print(f"   {res.model.upper()}: 400 tiles in {res.total_ms:.2f} ms ({res.per_tile_ms:.3f} ms/tile)")

    print("4. Contract stats check...")
    stats = get_model_stats()
    for key in ("fp32", "int8", "speedup_x", "size_reduction_pct", "hardware"):
        assert key in stats, f"Missing key in get_model_stats(): {key}"
    for m in ("fp32", "int8"):
        for k in ("size_mb", "p50_ms_per_tile", "p50_ms_batch64", "top1_acc"):
            assert k in stats[m], f"Missing {m}.{k}"
    print("   stats OK:", stats["fp32"]["size_mb"], "MB ->", stats["int8"]["size_mb"], "MB")

    print("\nALL ML INFERENCE SMOKE TESTS PASSED.")


if __name__ == "__main__":
    main()
