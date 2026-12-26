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

# Real-tile FP32 vs INT8 quantisation audit across both 20x20 presets
python -m ml.quant_audit --runs 5 --markdown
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

### Live deployed API verification (`api.daerul.tech`, Dec 26, 2026)
Checked live on the Azure `Standard_B2als_v2` VM (2 logical CPUs, Docker container running ONNX Runtime `1.21.0`, `CPUExecutionProvider`) across both full 20x20 (400-tile) Sentinel-2 L2A presets after skipping `cloud_masked` tiles:
* `thessaly_flood_2023` (398 valid, 2 cloud-masked): `1289 ms` avg (`1225.33-1386.02 ms`, `fp32`) vs `739 ms` avg (`706.97-787.86 ms`, `int8`), **1.75×** live speedup
* `palisades_wildfire_2025` (396 valid, 4 cloud-masked): `1254 ms` avg (`1214.62-1308.16 ms`, `fp32`) vs `693 ms` avg (`670.13-738.83 ms`, `int8`), **1.81×** live speedup

*(Use [`BENCHMARK_LOG.md`](../BENCHMARK_LOG.md) as the single source of truth for demo and submission metrics.)*

---

## Real-tile quantisation audit (`ml/quant_audit.py`)

Run `python -m ml.quant_audit --runs 5 --markdown` to reproduce these numbers on the cached 20x20 Sentinel-2 presets. Local run below used ONNX Runtime `1.32.0` on 16 logical CPUs with `conf_threshold = 0.50` and high-priority built-up classes `{Residential, Industrial, Highway}`.

### FP32 vs INT8 agreement and label flips (20x20 caches)

| Preset | Valid Tiles (Cloud Excl.) | Raw Agreement | Gated Agreement | FP32 >= 0.50 Agree | Total Flips (Gated / Both >= 0.50) | Confident Built-Up Boundary Flips |
|---|---:|---:|---:|---:|---:|---:|
| Thessaly Floods (2023) | 398 (2) | 97.7% | 96.2% | 98.7% (373 tiles) | 9 (6 / 3) | **0** |
| Pacific Palisades Wildfire (2025) | 396 (4) | 94.7% | 94.9% | 100.0% (223 tiles) | 21 (21 / 0) | **0** |

### Confidence breakdown and `< 0.50` uncertainty gate

| Preset | Model | < 0.50 (Uncertain) | 0.50–0.70 | 0.70–0.90 | >= 0.90 | Mean Conf |
|---|---|---:|---:|---:|---:|---:|
| Thessaly Floods (2023) | FP32 | 25 (6.3%) | 46 | 84 | 243 | 0.846 |
| Thessaly Floods (2023) | INT8 | 27 (6.8%) | 50 | 80 | 241 | 0.845 |
| Pacific Palisades Wildfire (2025) | FP32 | 173 (43.7%) | 78 | 59 | 86 | 0.607 |
| Pacific Palisades Wildfire (2025) | INT8 | 181 (45.7%) | 76 | 54 | 85 | 0.600 |

### Probability drift and local median CPU runtime (5 runs/preset)

| Preset | Mean Abs Prob Diff | p95 Tile Max Prob Diff | Max Prob Diff | Mean Conf Shift (INT8 - FP32) | FP32 Median | INT8 Median | Speedup |
|---|---:|---:|---:|---:|---:|---:|---:|
| Thessaly Floods (2023) | 0.0057 | 0.0996 | 0.2218 | -0.0017 | 231.80 ms (0.582 ms/tile) | 126.90 ms (0.319 ms/tile) | **1.83×** |
| Pacific Palisades Wildfire (2025) | 0.0099 | 0.1032 | 0.2032 | -0.0068 | 232.07 ms (0.586 ms/tile) | 132.58 ms (0.335 ms/tile) | **1.75×** |

* **Overall (794 non-cloud tiles):** FP32 and INT8 match on `96.2%` (764/794) of raw labels, with a mean absolute probability difference of `0.0078` and mean confidence shift of `-0.0043`. Only 3 tiles flip when both models are at or above `0.50` confidence (all `River -> Forest` in Thessaly), and `0` confident flips cross between built-up and non-built-up classes.
* **Domain shift and gating:** On `palisades_wildfire_2025`, the non-European coastal chaparral and wildland-urban terrain pushes `43.7%` (FP32) / `45.7%` (INT8) of tiles below the `0.50` confidence gate. All `21` raw flips on this preset occur on tiles where FP32 is already below `0.50`, giving `100.0%` agreement across all `223` FP32 `>= 0.50` tiles and `0` flips where both models reach `0.50` (top flip pairs: `Forest -> Pasture` 7, `River -> Pasture` 6, `Forest -> River` 3, `River -> Forest` 2, `Pasture -> River` 1).

---

## Limitations & QA notes

1. Tile level granularity (640m x 640m): each 64 x 64 patch at 10m resolution gets a single dominant land cover label. Mixed peri-urban tiles (e.g. homes adjacent to crops or highways) are not resolvable to the individual structure level. The triage figures are intended to support rapid prioritisation rather than any kind of parcel level damage survey.
2. Sentinel-2 L1C to L2A and geographic domain shift: EuroSAT RGB is derived from European Sentinel-2 L1C imagery, the inference is performed on Sentinel-2 L2A surface reflectance imagery which includes non-European terrain (palisades_wildfire_2025).
3. Radiometric stretch sensitivity: the post-2022 Sentinel-2 L2A processing baselines incorporate a +1000 DN offset. If the RGB tile stretching doesn't subtract the offset then the pixel floors get washed out and the tile contrast is lost which in turn biases the predictions away from the darker classes (Forest, Residential). ml/qa_check.py looks at the real tile RGB distributions and the agreement between FP32 and INT8 whenever the preset caches are updated.
4. Optical occlusion: Sentinel-2 optical bands can't see through clouds or dense smoke. Tiles below the valid pixel threshold are explicitly marked as `cloud_masked` and are excluded from inference rather than being guessed at.
5. Quantisation drift on borderline tiles: static INT8 remains within 0.18pp of FP32 on the held-out EuroSAT tiles. There can still be occasional single tile FP32 vs INT8 label differences on the low contrast or out of distribution borderline tiles.
