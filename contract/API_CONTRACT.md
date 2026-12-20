# ClearGround — API Contract (v1)

## Who Owns What
- **Harshini (`contract/`, `ml/`):** Maintains `contract/` and supplies FP32/INT8 ONNX predictions + latency benchmarks (for `/predict` and `/health`).
- **Darul (`backend/` + Azure VM):** Builds and serves all 4 endpoints below, caching layer, Docker, and HTTPS hosting.
- **Kostis (`frontend/`):** Calls all 4 endpoints to render the map, triage brief, FP32/INT8 toggle, and chat sidebar.
- **Yuming (`gis/`, `data/samples/`, `tests/`):** Supplies `presets.json` (for `/presets`) and GeoJSON + receipts + 64×64 RGB tile arrays for ML inference (for `/predict`).

*Rule: Once `contract-v1` is locked on Day 1, only additive optional fields are allowed unless all 4 teammates approve.*

---

## 1. GET /health
*(Darul serves • Harshini supplies model status • Kostis calls)*

```json
{
  "status": "ok",
  "version": "dev",
  "mode": "mock",
  "models": {
    "fp32": true,
    "int8": true
  }
}
```
*(Allowed `status`: `"ok"` | `"degraded"`. Allowed `mode`: `"mock"` | `"live"`.)*

---

## 2. GET /presets
*(Darul serves • Yuming supplies `data/samples/presets.json` • Kostis calls)*

```json
{
  "presets": [
    {
      "id": "thessaly_flood_2023",
      "name": "Thessaly Floods (2023)",
      "hazard": "flood",
      "description": "Storm Daniel flooding in Lake Karla basin",
      "bbox": [22.74, 39.40, 22.88, 39.51],
      "center": [22.81, 39.455],
      "zoom": 11,
      "before_date": "2023-08-31",
      "after_date": "2023-09-10"
    },
    {
      "id": "palisades_wildfire_2025",
      "name": "Pacific Palisades Wildfire (2025)",
      "hazard": "wildfire",
      "description": "January 2025 coastal wildfire affecting residential neighborhoods and PCH",
      "bbox": [-118.60, 34.01, -118.48, 34.11],
      "center": [-118.54, 34.06],
      "zoom": 11,
      "before_date": "2025-01-02",
      "after_date": "2025-01-12"
    }
  ]
}
```
*(Coordinates are `[lon, lat]`. Allowed `hazard`: `"flood"` | `"wildfire"`. Both preset bboxes are verified <= 12.8 km per side: Thessaly `12.03 × 12.22 km` in UTM `EPSG:32634`, Palisades `11.07 × 11.11 km` in UTM `EPSG:32611`. Dates are cloud-free Sentinel-2 L2A targets verified via Copernicus Browser; Yuming confirms exact STAC scene IDs.)*

---

## 3. POST /predict
*(Darul routes • Yuming GIS + Harshini ML compute • Kostis renders)*  
Toggling FP32/INT8 re-calls `/predict` with the selected model; GIS loads from cache while ML re-runs live on CPU.

**Request:**
```json
{
  "preset_id": "thessaly_flood_2023",
  "model": "int8"
}
```
*(Allowed `model`: `"fp32"` | `"int8"`; invalid values return `422 VALIDATION_ERROR`. Optional stretch fields: `bbox`, `hazard`, `before_date`, `after_date` — v1 rejects custom `bbox` with `422 INVALID_BBOX`.)*

**Response (illustrative schema — scene IDs and `0.0` timing/benchmark fields are placeholders replaced at runtime; see `contract/examples/predict_mock.json` for a complete non-zero mock fixture):**
```json
{
  "preset_id": "thessaly_flood_2023",
  "hazard": "flood",
  "model": "int8",
  "bbox": [22.74, 39.40, 22.88, 39.51],
  "grid": {
    "rows": 20,
    "cols": 20,
    "n_tiles": 400,
    "tile_px": 64,
    "tile_m": 640,
    "utm_epsg": 32634,
    "tile_area_km2": 0.4096
  },
  "geojson": {
    "type": "FeatureCollection",
    "features": [
      {
        "type": "Feature",
        "id": "r05_c12",
        "geometry": {
          "type": "Polygon",
          "coordinates": [
            [
              [22.8, 39.46],
              [22.80745, 39.46],
              [22.80745, 39.46576],
              [22.8, 39.46576],
              [22.8, 39.46]
            ]
          ]
        },
        "properties": {
          "tile_id": "r05_c12",
          "row": 5,
          "col": 12,
          "status": "affected",
          "hazard_fraction": 0.62,
          "affected_km2": 0.254,
          "cloud_fraction": 0.0,
          "valid_fraction": 1.0,
          "land_cover": "Annual Crop",
          "land_cover_conf": 0.91,
          "uncertain": false,
          "priority": "medium"
        }
      }
    ]
  },
  "summary": {
    "total_km2": 163.84,
    "affected_km2": 8.4,
    "cloud_masked_km2": 1.64
  },
  "brief": {
    "headline": "8.4 km² flooded",
    "hazard": "flood",
    "affected_km2": 8.4,
    "not_assessed_km2": 1.64,
    "lines": [
      {
        "land_cover": "Residential",
        "affected_km2": 2.3,
        "tiles": 9,
        "priority": "high",
        "text": "2.3 km² Residential (High Priority)"
      }
    ],
    "text": "8.4 km² flooded — 2.3 km² Residential (High Priority)..."
  },
  "receipts": {
    "source": "Sentinel-2 L2A via Earth Search STAC",
    "before": {
      "scene_id": "S2A_34SFJ_20230831_0_L2A",
      "datetime": "2023-08-31T09:20:31Z",
      "platform": "sentinel-2a",
      "mgrs_tile": "34SFJ",
      "scene_cloud_pct": 1.2,
      "aoi_cloud_pct": 0.0,
      "processing_baseline": "05.09"
    },
    "after": {
      "scene_id": "S2A_34SFJ_20230910_0_L2A",
      "datetime": "2023-09-10T09:20:29Z",
      "platform": "sentinel-2a",
      "mgrs_tile": "34SFJ",
      "scene_cloud_pct": 4.8,
      "aoi_cloud_pct": 1.1,
      "processing_baseline": "05.09"
    },
    "thresholds": {
      "mndwi_gt": 0.0
    },
    "valid_pixel_pct": 94.2,
    "generated_at": "2026-12-20T17:00:00Z",
    "cache_hit": true
  },
  "benchmarks": {
    "active": "int8",
    "live": {
      "model": "int8",
      "n_tiles": 396,
      "batch_size": 64,
      "total_ms": 0.0,
      "per_tile_ms": 0.0
    },
    "fp32": {
      "size_mb": 0.0,
      "p50_ms_per_tile": 0.0,
      "p50_ms_batch64": 0.0,
      "top1_acc": 0.0
    },
    "int8": {
      "size_mb": 0.0,
      "p50_ms_per_tile": 0.0,
      "p50_ms_batch64": 0.0,
      "top1_acc": 0.0
    },
    "speedup_x": 0.0,
    "size_reduction_pct": 0.0,
    "hardware": {
      "cpu": "AMD EPYC 7763",
      "cores": 2,
      "ort_version": "1.20.1",
      "threads": 2
    }
  },
  "timing": {
    "gis_ms": 0.0,
    "ml_ms": 0.0,
    "fusion_ms": 0.0,
    "total_ms": 0.0
  },
  "warnings": []
}
```
*(Allowed `status`: `"affected"` | `"clear"` | `"cloud_masked"`. Allowed `priority`: `"high"` | `"medium"` | `"low"` | `"info"` | `null`. `land_cover` and `land_cover_conf` are `null` when `cloud_masked`. Mock responses MUST include `"warnings": ["MOCK DATA"]`.)*

---

## 4. POST /chat
*(Darul builds • Kostis calls)*  
Grounded server-side on the cached `brief` and `receipts` (LLM explains numbers, never invents them).

**Request:**
```json
{
  "message": "What should we dispatch first?",
  "preset_id": "thessaly_flood_2023",
  "model": "int8",
  "history": [
    { "role": "user", "content": "Summarize the flood impact." },
    { "role": "assistant", "content": "8.4 km² flooded, with 2.3 km² Residential at High Priority." }
  ]
}
```
*(`message` is required, non-empty, max 1000 chars — returns `422 VALIDATION_ERROR` if empty or exceeded. `model` is optional, defaults to `"int8"`. `history` is optional, defaults to `[]`; server truncates `history` to the last 6 turns; allowed `role`: `"user"` | `"assistant"`. Unknown `preset_id` returns `404 UNKNOWN_PRESET`. Allowed `provider`: `"gemini"` | `"groq"` | `"deterministic"` | `"mock"`.)*

**Response:**
```json
{
  "reply": "Prioritize the 2.3 km² of affected Residential zones first...",
  "provider": "gemini",
  "grounded_on": "thessaly_flood_2023",
  "fallback": false
}
```

---

## Error Format (All non-2xx responses)
| HTTP | `error.code` | When |
| :--- | :--- | :--- |
| 404 | `UNKNOWN_PRESET` | `preset_id` not in `presets.json` |
| 422 | `VALIDATION_ERROR` | Missing or invalid request field (e.g., invalid `model`, empty `message`, `message` > 1000 chars, invalid `history` role) |
| 422 | `INVALID_BBOX` | lat/lon out of range, min > max, raw bbox > 12.8 km per side, or custom `bbox` sent in v1 |
| 404 | `NO_SCENES` | No Sentinel-2 scene in the date window |
| 422 | `ALL_CLOUD` | Valid pixels < 5% of the AOI |
| 422 | `OCEAN_ONLY` | > 98% permanent water in the Before scene |
| 500 | `MODEL_ERROR` | ONNX session failure |
| 503 | `UPSTREAM_UNAVAILABLE` | STAC unreachable (live path only) |
| 500 | `INTERNAL` | Unexpected server error |

```json
{
  "error": {
    "code": "UNKNOWN_PRESET",
    "message": "Preset not found",
    "details": {}
  }
}
```

---

## Canonical Rules (v1)

### 10 → 7 Land Cover Folding & Priority Matrix
Train ResNet-18 on all 10 EuroSAT RGB folders (27,000 images), then sum folded class probabilities before `argmax` (`land_cover_conf`):

| API `land_cover` | EuroSAT Folders Folded | Images | Flood Priority | Wildfire Priority |
| :--- | :--- | :--- | :--- | :--- |
| `"Residential"` | `Residential` | 3,000 | `"high"` | `"high"` |
| `"Industrial"` | `Industrial` | 2,500 | `"high"` | `"high"` |
| `"Highway"` | `Highway` | 2,500 | `"high"` | `"high"` |
| `"Annual Crop"` | `AnnualCrop` + `PermanentCrop` | 5,500 | `"medium"` | `"medium"` |
| `"Pasture"` | `Pasture` + `HerbaceousVegetation` | 5,000 | `"low"` | `"medium"` |
| `"Forest"` | `Forest` | 3,000 | `"low"` | `"medium"` |
| `"River"` | `River` + `SeaLake` | 5,500 | `"info"` | `"info"` |

### Confidence Gate (`uncertain`)
- For non-`cloud_masked` tiles, `uncertain = true` if `land_cover_conf < 0.50`, else `false`. For `cloud_masked` tiles, `uncertain = false`.
- **GeoJSON tile properties:** When `uncertain = true`, `properties.land_cover` keeps the 7-class argmax label and `properties.priority` stays per the matrix above (so map tooltips still display the top class and low confidence).
- **Triage brief aggregation:** In `brief.lines`, all `"affected"` tiles with `uncertain = true` are grouped together under `land_cover: "Uncertain"` with `priority: "low"` (sorted alongside other `"low"` lines by descending `affected_km2`).

### Tile Status & Exact Area Formulas
- `cloud_fraction`: fraction of total tile pixels classified as cloud or cloud-shadow (`0.0–1.0`).
- `valid_fraction`: fraction of total tile pixels that are cloud-free and non-nodata (`0.0–1.0`; `valid_fraction <= 1.0 - cloud_fraction`).
- `hazard_fraction`: fraction of **valid** pixels in the tile exceeding the hazard threshold (`0.0–1.0`, or `0.0` when `cloud_masked`).
- **Status rules:**
  - `valid_fraction < 0.50` → `"cloud_masked"` (`land_cover = null`, `land_cover_conf = null`, `priority = null`, `uncertain = false`, `hazard_fraction = 0.0`, `affected_km2 = 0.0`; skipped by ML).
  - Else `hazard_fraction >= 0.10` → `"affected"` (`affected_km2 = hazard_fraction * valid_fraction * tile_area_km2`, uses priority matrix above).
  - Else → `"clear"` (`priority = null`, `affected_km2 = 0.0`).
- **Summary & brief invariants:**
  - `summary.total_km2 = grid.n_tiles * grid.tile_area_km2`.
  - `summary.affected_km2 = sum(tile.affected_km2 for tile in features if tile.status == "affected")`.
  - `summary.cloud_masked_km2 = count(tile.status == "cloud_masked") * grid.tile_area_km2`.
  - `brief.affected_km2 == summary.affected_km2` and `brief.not_assessed_km2 == summary.cloud_masked_km2`.
  - `sum(line.affected_km2 for line in brief.lines) == brief.affected_km2` (within `±0.01` rounding tolerance).
  - `brief.lines` sorts by `priority` (`high → medium → low → info`), then descending `affected_km2`.

### Units, Grid & Runtime
- `*_fraction` and `land_cover_conf` are `0.0–1.0`; `*_pct` fields are `0–100`.
- GeoJSON polygon exterior rings MUST follow **RFC 7946 counterclockwise winding order** (`SW → SE → NE → NW → SW`).
- Raw `bbox` is validated against `<= 12.8 km` per side; GIS snaps/pads to integer `640 m` UTM tiles (`0.4096 km²` each).
- `receipts.thresholds`: flood uses `{"mndwi_gt": 0.0}`; wildfire uses `{"dnbr_gt": 0.27}`.
- `benchmarks.live.n_tiles`: count of non-`cloud_masked` tiles passed to ONNX Runtime (`<= grid.n_tiles`); `benchmarks.live.per_tile_ms = total_ms / n_tiles` (`0.0` if `n_tiles == 0`).
- `benchmarks.speedup_x = fp32.p50_ms_batch64 / int8.p50_ms_batch64`; `benchmarks.size_reduction_pct = (1 - int8.size_mb / fp32.size_mb) * 100`.
- `benchmarks.*.top1_acc`: **7-class folded** EuroSAT test accuracy (10-class reported separately in `ml/README.md`).
- `timing.ml_ms == benchmarks.live.total_ms` (ORT `session.run` only; preprocessing/GIS excluded).
- `benchmarks.hardware.ort_version`: populated dynamically from `onnxruntime.__version__`.
- `benchmarks.*.p50_ms_per_tile`: amortized batch latency (`p50_ms_batch64 / 64`).
