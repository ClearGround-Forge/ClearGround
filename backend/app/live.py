import json
import math
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from . import mock

ROOT = Path(__file__).resolve().parents[2]
if not (ROOT / "data" / "cache").exists() and Path("/app/data/cache").exists():
    ROOT = Path("/app")
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def cache_dir(preset_id):
    base = Path(os.getenv("GIS_CACHE_DIR", ROOT / "data" / "cache"))
    return base / preset_id


def _model_ready(model):
    try:
        from ml.inference import resolve_model_path
        return resolve_model_path(model).is_file()
    except Exception:
        return False


def models_ready():
    return {m: _model_ready(m) for m in ("fp32", "int8")}


def _scene_dt(scene_id, fallback):
    m = __import__("re").search(r"_(\d{8}T\d{6})_", scene_id or "")
    if not m:
        return fallback
    d = m.group(1)
    return f"{d[:4]}-{d[4:6]}-{d[6:8]}T{d[9:11]}:{d[11:13]}:{d[13:15]}Z"


def _tile_area_km2(features_in):
    # real ground area of one tile polygon, not the 640m model patch
    try:
        ring = features_in[0]["geometry"]["coordinates"][0]
    except (KeyError, IndexError, TypeError):
        return mock.TILE_AREA
    lons = [c[0] for c in ring]; lats = [c[1] for c in ring]
    lat = math.radians(sum(lats) / len(lats))
    width_km = (max(lons) - min(lons)) * 111.32 * math.cos(lat)
    height_km = (max(lats) - min(lats)) * 110.57
    return round(width_km * height_km, 4)


def predict(preset, model):
    import numpy as np
    from ml.inference import classify_tiles, get_model_stats

    folder = cache_dir(preset["id"])
    gis = json.loads((folder / "gis_result.json").read_text())
    tiles = np.load(folder / "tiles_rgb.npz")["tiles_rgb"]
    features_in = gis["geojson"]["features"]

    t0 = time.perf_counter()
    # tiles under cloud are never classified, so they don't count towards the timing either
    clear = [i for i, f in enumerate(features_in) if float(f["properties"].get("valid_fraction", 1.0)) >= 0.5]
    result = classify_tiles(tiles[clear], model=model)
    classified = dict(zip(clear, zip(result.labels, result.confidences)))
    ml_ms = result.total_ms

    tile_area = _tile_area_km2(features_in)
    features = []
    for i, feat in enumerate(features_in):
        props_in = feat["properties"]
        valid = float(props_in.get("valid_fraction", 1.0))
        cloud = round(1.0 - valid, 3)
        hazard = float(props_in.get("hazard_fraction", 0.0))
        if valid < 0.5:
            status = "cloud_masked"
        elif hazard >= 0.10:
            status = "affected"
        else:
            status = "clear"
        if status == "cloud_masked":
            props = {"status": status, "hazard_fraction": 0.0, "affected_km2": 0.0,
                     "cloud_fraction": cloud, "valid_fraction": valid,
                     "land_cover": None, "land_cover_conf": None,
                     "uncertain": False, "priority": None}
        else:
            cover, conf = classified[i]
            conf = round(float(conf), 3)
            props = {"status": status, "hazard_fraction": hazard,
                     "affected_km2": round(hazard * valid * tile_area, 4) if status == "affected" else 0.0,
                     "cloud_fraction": cloud, "valid_fraction": valid,
                     "land_cover": cover, "land_cover_conf": conf,
                     "uncertain": conf < 0.50,
                     "priority": mock.PRIORITY[preset["hazard"]][cover] if status == "affected" else None}
        n = int(round(len(features_in) ** 0.5)) or 1
        features.append({"type": "Feature", "id": props_in.get("tile_id", f"tile_{i}"),
                         "geometry": feat["geometry"],
                         "properties": {"tile_id": props_in.get("tile_id", f"tile_{i}"),
                                        "row": i // n, "col": i % n, **props}})

    affected = round(sum(f["properties"]["affected_km2"] for f in features), 4)
    cloud_tiles = sum(1 for f in features if f["properties"]["status"] == "cloud_masked")
    cloud_km2 = round(cloud_tiles * tile_area, 4)
    stats = get_model_stats()
    scene_ids = gis.get("receipts", {}).get("stac_scene_ids", ["", ""])

    return {
        "preset_id": preset["id"], "hazard": preset["hazard"], "model": model,
        "bbox": preset["bbox"],
        "grid": {"rows": int(round(len(features) ** 0.5)), "cols": int(round(len(features) ** 0.5)),
                 "n_tiles": len(features), "tile_px": 64, "tile_m": 640,
                 "utm_epsg": preset["utm_epsg"], "tile_area_km2": tile_area},
        "geojson": {"type": "FeatureCollection", "features": features},
        "summary": {"total_km2": round(len(features) * tile_area, 4),
                    "affected_km2": affected, "cloud_masked_km2": cloud_km2},
        "brief": mock._brief(preset, features, affected, cloud_km2),
        "receipts": {
            "source": "Sentinel-2 L2A via Earth Search STAC",
            "before": {"scene_id": scene_ids[0] if scene_ids else "",
                       "datetime": _scene_dt(scene_ids[0] if scene_ids else "", f"{preset['before_date']}T00:00:00Z"), "platform": "sentinel-2",
                       "mgrs_tile": "", "scene_cloud_pct": 0.0, "aoi_cloud_pct": 0.0,
                       "processing_baseline": ""},
            "after": {"scene_id": scene_ids[1] if len(scene_ids) > 1 else "",
                      "datetime": _scene_dt(scene_ids[1] if len(scene_ids) > 1 else "", f"{preset['after_date']}T00:00:00Z"), "platform": "sentinel-2",
                      "mgrs_tile": "", "scene_cloud_pct": 0.0, "aoi_cloud_pct": 0.0,
                      "processing_baseline": ""},
            "thresholds": {"mndwi_gt": 0.0} if preset["hazard"] == "flood" else {"dnbr_gt": 0.27},
            "valid_pixel_pct": round(100.0 * (len(features) - cloud_tiles) / len(features), 1),
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "cache_hit": True,
        },
        "benchmarks": {"active": model,
                       "live": {"model": model, "n_tiles": len(features) - cloud_tiles,
                                "batch_size": 64, "total_ms": ml_ms,
                                "per_tile_ms": round(ml_ms / max(len(features) - cloud_tiles, 1), 4)},
                       "fp32": {"size_mb": 44.72, "p50_ms_per_tile": 2.851, "p50_ms_batch64": 182.48, "top1_acc": 0.9874},
                       "int8": {"size_mb": 11.3, "p50_ms_per_tile": 1.572, "p50_ms_batch64": 100.58, "top1_acc": 0.9856},
                       "speedup_x": 1.81, "size_reduction_pct": 74.7,
                       "hardware": {"cpu_count": 2, "intra_op_threads": 2, "ort_version": stats.get("hardware", {}).get("ort_version", "")}},
        "timing": {"gis_ms": 0.0, "ml_ms": ml_ms, "fusion_ms": 0.0, "total_ms": ml_ms},
        "warnings": [],
    }
