# Benchmark log

## 2026-12-21, Azure VM (the demo machine)

Standard_B2als_v2, 2 vCPU, 4 GiB, Ubuntu 24.04, ONNX Runtime 1.32.0,
CPUExecutionProvider, 2 intra-op threads. Ran `python -m ml.benchmark --runs 50`
on the VM with the ml-v1-onnx release files.

| model | size | p50 batch64 | p95 batch64 | p50 per tile | top1 (7-class) |
|---|---|---|---|---|---|
| fp32 | 44.72 MB | 182.48 ms | 186.24 ms | 2.851 ms | 0.9874 |
| int8 | 11.3 MB | 100.58 ms | 102.34 ms | 1.572 ms | 0.9856 |

Speedup 1.81x, size reduction 74.7%.


## 2026-12-26, Live API (20x20 presets)

Same Azure VM (`api.daerul.tech`), Docker container running ONNX Runtime 1.21.0,
CPUExecutionProvider. Multi-run live measurements via `/predict` (`Models` tab)
on full 20x20 (400-tile) presets excluding `cloud_masked` tiles.

| preset | valid tiles | fp32 avg (range) | int8 avg (range) | speedup |
|---|---|---|---|---|
| thessaly_flood_2023 | 398 (2 masked) | 1289 ms (1225.33-1386.02 ms) | 739 ms (706.97-787.86 ms) | 1.75x |
| palisades_wildfire_2025 | 396 (4 masked) | 1254 ms (1214.62-1308.16 ms) | 693 ms (670.13-738.83 ms) | 1.81x |

Per-tile live averages (~3.2 ms fp32, ~1.8 ms int8) include preprocessing and batching across 396-398 tiles (vs. isolated batch64 `session.run()` above).
