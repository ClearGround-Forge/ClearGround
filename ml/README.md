 # ClearGround ML Module

CPU only land cover classification engine for ClearGround. Given 64x64 pre-event Sentinel-2 RGB tiles (640m x 640m at 10m/px), ml/ predicts the 7 contract land cover classes (Residential, Industrial, Highway, Annual Crop, Pasture, Forest, River) so that the backend fusion can take the physics derived hazard masks (MNDWI flood, dNBR wildfire) and turn them into a prioritised triage brief.

* **API contract:** [`contract/API_CONTRACT.md`](../contract/API_CONTRACT.md)
* **Canonical server benchmarks:** [`BENCHMARK_LOG.md`](../BENCHMARK_LOG.md)

---

## Setup & environment variables

From the repository root (Python 3.12):

```bash
pip install -r ml/requirements-infer.txt
```

The ONNX model weights (model_fp32.onnx, model_int8.onnx) are published under the GitHub release tag ml-v1-onnx and are in ml/artifacts/ (or the directory specified by ML_ARTIFACTS_DIR).

| Variable | Default | Description |
|---|---|---|
| `ML_ARTIFACTS_DIR` | `ml/artifacts` | Directory containing `model_fp32.onnx`, `model_int8.onnx`, and `benchmarks.json` |
| `ML_INTRA_OP_THREADS` | `os.cpu_count()` | ONNX Runtime CPU intra-op thread count |

---

## Usage & QA commands

```bash
# Quick inference sanity check
python -m ml.smoke_test

# CPU latency benchmark (add --write to refresh ml/artifacts/benchmarks.json)
python -m ml.benchmark --warmup 10 --runs 50

# Offline contract, dtype equivalence, and edge-case QA (N=0, N=1, uint8 vs float32)
python -m ml.qa_check

# Real Sentinel-2 preset tile QA (skips cloud_masked tiles using gis_result.json)
python -m ml.qa_check \
  --tiles data/cache/<preset_id>/tiles_rgb.npz \
  --gis-json data/cache/<preset_id>/gis_result.json
```

---

## Model architecture & 10 → 7 class folding

* Backbone: torchvision.models.resnet18 initialised from IMAGENET1K_V1, final linear head replaced with nn.Linear(512,10) (ml/train.py)
* Input and preprocessing: takes in `uint8 [N, 64, 64, 3]` RGB (or `float32 [0, 1]`). Normalisation is entirely within `ml/inference.py` (scale to [0,1], transpose to NCHW float32 and apply ImageNet mean (0.485, 0.456, 0.406) and std (0.229, 0.224, 0.225)).
* **10 → 7 probability folding (API Contract v1):** Trained on all 10 EuroSAT RGB classes and folded at inference by summing softmax probabilities via a fixed `10 × 7` matrix:
  * `Residential` → `Residential`
  * `Industrial` → `Industrial`
  * `Highway` → `Highway`
  * `AnnualCrop`, `PermanentCrop` → `Annual Crop`
  * `Pasture`, `HerbaceousVegetation` → `Pasture`
  * `Forest` → `Forest`
  * `River`, `SeaLake` → `River`

Training on all 10 classes stops open water (SeaLake), perennial crops (PermanentCrop) and scrub (HerbaceousVegetation) being forced into the built-up classes, all whilst maintaining the public API contract at 7 land cover labels.

---

## Dataset, split & training recipe

* Dataset: EuroSAT RGB (64 x 64 Sentinel-2 RGB patches, 10 classes, 27k images).
* Split: Stratified 80 / 10 / 10 split (21,600 train / 2,700 val / 2,700 test) with SEED = 42. Stored in ml/artifacts/splits.json.
* **Training (`ml/train.py`):**
  * Optimizer: `AdamW` (`lr = 3e-4`, `weight_decay = 1e-4`)
  * Scheduler: `CosineAnnealingLR` (`T_max = 20`, `eta_min = 1e-6`)
  * Loss: `CrossEntropyLoss(label_smoothing=0.05)` for training; unsmoothed `CrossEntropyLoss` for validation/test
  * Batch size: `128`, Epochs: `20`, CUDA AMP mixed precision (`5.22 min` total)
  * Augmentations (train only): random horizontal/vertical flips (`p = 0.5`) and random 90° rotations
  * Best checkpoint: epoch 19 selected by validation 7-class macro-F1 (val loss 0.0900, val 10-class top-1 98.70%, val 7-class top-1 99.07%, val 7-class macro-F1 0.9910)

---

## Accuracy report (held-out test split, N = 2,700)

### FP32 vs. Static INT8

| Variant | Artifact | File Size | 7-Class Top-1 | 10-Class Top-1 | 7-Class Macro-F1 |
|---|---|---:|---:|---:|---:|
| **FP32** | `model_fp32.onnx` | 44.72 MB | **98.74%** | **98.41%** | **0.9879** |
| **Static INT8** | `model_int8.onnx` | 11.30 MB | **98.56%** | **98.22%** | — |
| **Delta (INT8 − FP32)** | — | **−74.7%** (`3.96×` smaller) | **−0.18 pts** | **−0.19 pts** | — |

### Per-class 7-class test F1 (FP32, `ml/artifacts/train_metrics.json`)

| Land-Cover Class | Test F1 |
|---|---:|
| Residential | 0.9967 |
| Forest | 0.9967 |
| Industrial | 0.9920 |
| River | 0.9882 |
| Pasture | 0.9841 |
| Annual Crop | 0.9836 |
| Highway | 0.9742 |
| **Macro Average** | **0.9879** |

---

## CPU latency benchmarks

Inference is via `onnxruntime.InferenceSession` (CPUExecutionProvider, ORT_ENABLE_ALL, inter_op_num_threads=1, session.intra_op.allow_spinning=0) with thread safe session caching (`ml/inference.py`). Benchmarks just the `session.run()` time (10 warmup + 50 timed runs).

### Production server — Azure VM (canonical, `BENCHMARK_LOG.md`)
*Azure `Standard_B2als_v2` (2 vCPU, 4 GiB RAM, Ubuntu 24.04), ONNX Runtime `1.32.0`, `CPUExecutionProvider`, 2 intra-op threads.*

| Model | Size | p50 (Batch 64) | p95 (Batch 64) | p50 / Tile | Speedup |
|---|---:|---:|---:|---:|---:|
| **FP32** | 44.72 MB | 182.48 ms | 186.24 ms | 2.851 ms | 1.00× |
| **INT8** | 11.30 MB | 100.58 ms | 102.34 ms | 1.572 ms | **1.81×** |

### Local reference (`ml/artifacts/benchmarks.json`)
*4 logical CPUs, ONNX Runtime `1.32.0`, `CPUExecutionProvider`.*

| Model | Size | p50 (Batch 64) | p50 / Tile | Speedup |
|---|---:|---:|---:|---:|
| **FP32** | 44.72 MB | 114.92 ms | 1.796 ms | 1.00× |
| **INT8** | 11.30 MB | 70.56 ms | 1.103 ms | **1.63×** |

### Live deployed API verification (`api.daerul.tech`, Dec 23, 2026)
Verified live across both active presets (`15` valid tiles + `1` cloud-masked tile per preset, warm wall time `229–298 ms` total):
* `thessaly_flood_2023`: `52.69 ms` (`fp32`) vs `29.11 ms` (`int8`) — **1.81×** live speedup
* `palisades_wildfire_2025`: `52.34 ms` (`fp32`) vs `29.22 ms` (`int8`) — **1.79×** live speedup

*(Use [`BENCHMARK_LOG.md`](../BENCHMARK_LOG.md) as the single source of truth for demo and submission metrics.)*

---

## Limitations & QA notes

1. Tile level granularity (640m x 640m): each 64 x 64 patch at 10m resolution gets a single dominant land cover label. Mixed peri-urban tiles (e.g. homes adjacent to crops or highways) are not resolvable to the individual structure level. The triage figures are intended to support rapid prioritisation rather than any kind of parcel level damage survey.
2. Sentinel-2 L1C to L2A and geographic domain shift: EuroSAT RGB is derived from European Sentinel-2 L1C imagery, the inference is performed on Sentinel-2 L2A surface reflectance imagery which includes non-European terrain (palisades_wildfire_2025).
3. Radiometric stretch sensitivity: the post-2022 Sentinel-2 L2A processing baselines incorporate a +1000 DN offset. If the RGB tile stretching doesn't subtract the offset then the pixel floors get washed out and the tile contrast is lost which in turn biases the predictions away from the darker classes (Forest, Residential). ml/qa_check.py looks at the real tile RGB distributions and the agreement between FP32 and INT8 whenever the preset caches are updated.
4. Optical occlusion: Sentinel-2 optical bands can't see through clouds or dense smoke. Tiles below the valid pixel threshold are explicitly marked as `cloud_masked` and are excluded from inference rather than being guessed at.
5. Quantisation drift on borderline tiles: static INT8 remains within 0.18pp of FP32 on the held-out EuroSAT tiles. There can still be occasional single tile FP32 vs INT8 label differences on the low contrast or out of distribution borderline tiles.