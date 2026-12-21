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
