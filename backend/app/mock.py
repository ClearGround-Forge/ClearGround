import hashlib
import math
from datetime import datetime, timezone

PRESETS = [
    {
        "id": "thessaly_flood_2023",
        "name": "Thessaly Floods (2023)",
        "hazard": "flood",
        "description": "Storm Daniel flooding in Lake Karla basin",
        "bbox": [22.74, 39.40, 22.88, 39.51],
        "center": [22.81, 39.455],
        "zoom": 11,
        "before_date": "2023-08-31",
        "after_date": "2023-09-10",
        "utm_epsg": 32634,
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
        "after_date": "2025-01-12",
        "utm_epsg": 32611,
    },
]

LAND_COVER = ["Residential", "Industrial", "Highway", "Annual Crop", "Pasture", "Forest", "River"]

PRIORITY = {
    "flood": {
        "Residential": "high", "Industrial": "high", "Highway": "high",
        "Annual Crop": "medium", "Pasture": "low", "Forest": "low", "River": "info",
    },
    "wildfire": {
        "Residential": "high", "Industrial": "high", "Highway": "high",
        "Annual Crop": "medium", "Pasture": "medium", "Forest": "medium", "River": "info",
    },
}

ROWS = 20
COLS = 20
TILE_AREA = 0.4096


def find_preset(preset_id):
    for preset in PRESETS:
        if preset["id"] == preset_id:
            return preset
    return None


def public_preset(preset):
    return {k: v for k, v in preset.items() if k != "utm_epsg"}


def _rand(seed):
    digest = hashlib.md5(seed.encode()).hexdigest()
    return int(digest[:8], 16) / 0xFFFFFFFF


def _tile(preset, row, col):
    min_lon, min_lat, max_lon, max_lat = preset["bbox"]
    lon_step = (max_lon - min_lon) / COLS
    lat_step = (max_lat - min_lat) / ROWS
    lon = min_lon + col * lon_step
    lat = max_lat - (row + 1) * lat_step  # row 0 is the northern edge, like the live grid
    ring = [
        [round(lon, 6), round(lat, 6)],
        [round(lon + lon_step, 6), round(lat, 6)],
        [round(lon + lon_step, 6), round(lat + lat_step, 6)],
        [round(lon, 6), round(lat + lat_step, 6)],
        [round(lon, 6), round(lat, 6)],
    ]

    seed = f"{preset['id']}-{row}-{col}"
    cloud = round(0.55 + _rand(seed + "cloud") * 0.35, 3) if _rand(seed + "cloudy") > 0.92 else 0.0
    valid = round(1.0 - cloud, 3)
    cover = LAND_COVER[int(_rand(seed + "cover") * len(LAND_COVER)) % len(LAND_COVER)]
    conf = round(0.48 + _rand(seed + "conf") * 0.51, 3)

    centre_dist = math.hypot(row - ROWS / 2, col - COLS / 2) / (ROWS / 2)
    hazard_fraction = round(max(0.0, 0.85 - centre_dist) * (0.5 + _rand(seed + "hazard")), 3)
    hazard_fraction = min(hazard_fraction, 1.0)

    if valid < 0.5:
        status = "cloud_masked"
    elif hazard_fraction >= 0.10:
        status = "affected"
    else:
        status = "clear"

    if status == "cloud_masked":
        props = {
            "status": status, "hazard_fraction": 0.0, "affected_km2": 0.0,
            "cloud_fraction": cloud, "valid_fraction": valid,
            "land_cover": None, "land_cover_conf": None,
            "uncertain": False, "priority": None,
        }
    else:
        affected = round(hazard_fraction * valid * TILE_AREA, 4) if status == "affected" else 0.0
        props = {
            "status": status,
            "hazard_fraction": hazard_fraction,
            "affected_km2": affected,
            "cloud_fraction": cloud,
            "valid_fraction": valid,
            "land_cover": cover,
            "land_cover_conf": conf,
            "uncertain": conf < 0.50,
            "priority": PRIORITY[preset["hazard"]][cover] if status == "affected" else None,
        }

    tile_id = f"r{row:02d}_c{col:02d}"
    return {
        "type": "Feature",
        "id": tile_id,
        "geometry": {"type": "Polygon", "coordinates": [ring]},
        "properties": {"tile_id": tile_id, "row": row, "col": col, **props},
    }


def _brief(preset, features, affected_km2, cloud_km2):
    groups = {}
    for feature in features:
        props = feature["properties"]
        if props["status"] != "affected":
            continue
        if props["uncertain"]:
            name, priority = "Uncertain", "low"
        else:
            name, priority = props["land_cover"], props["priority"]
        group = groups.setdefault(name, {"land_cover": name, "affected_km2": 0.0, "tiles": 0, "priority": priority})
        group["affected_km2"] += props["affected_km2"]
        group["tiles"] += 1

    order = {"high": 0, "medium": 1, "low": 2, "info": 3}
    lines = sorted(groups.values(), key=lambda g: (order[g["priority"]], -g["affected_km2"]))
    for line in lines:
        line["affected_km2"] = round(line["affected_km2"], 4)
        line["text"] = f"{line['affected_km2']:.2f} km² {line['land_cover']} ({line['priority'].capitalize()} Priority)"

    word = "flooded" if preset["hazard"] == "flood" else "burned"
    headline = f"{affected_km2:.2f} km² {word}"
    text = headline
    if lines:
        text += " — " + ", ".join(line["text"] for line in lines)

    return {
        "headline": headline,
        "hazard": preset["hazard"],
        "affected_km2": affected_km2,
        "not_assessed_km2": cloud_km2,
        "lines": lines,
        "text": text,
    }


def predict(preset, model):
    features = [_tile(preset, row, col) for row in range(ROWS) for col in range(COLS)]
    affected_km2 = round(sum(f["properties"]["affected_km2"] for f in features), 4)
    cloud_tiles = sum(1 for f in features if f["properties"]["status"] == "cloud_masked")
    cloud_km2 = round(cloud_tiles * TILE_AREA, 4)
    live_tiles = len(features) - cloud_tiles

    if model == "int8":
        total_ms = round(live_tiles * 1.103, 1)
    else:
        total_ms = round(live_tiles * 1.796, 1)

    return {
        "preset_id": preset["id"],
        "hazard": preset["hazard"],
        "model": model,
        "bbox": preset["bbox"],
        "grid": {
            "rows": ROWS, "cols": COLS, "n_tiles": ROWS * COLS,
            "tile_px": 64, "tile_m": 640, "utm_epsg": preset["utm_epsg"],
            "tile_area_km2": TILE_AREA,
        },
        "geojson": {"type": "FeatureCollection", "features": features},
        "summary": {
            "total_km2": round(ROWS * COLS * TILE_AREA, 4),
            "affected_km2": affected_km2,
            "cloud_masked_km2": cloud_km2,
        },
        "brief": _brief(preset, features, affected_km2, cloud_km2),
        "receipts": {
            "source": "Sentinel-2 L2A via Earth Search STAC",
            "before": {
                "scene_id": "MOCK", "datetime": f"{preset['before_date']}T00:00:00Z",
                "platform": "sentinel-2a", "mgrs_tile": "MOCK",
                "scene_cloud_pct": 0.0, "aoi_cloud_pct": 0.0, "processing_baseline": "05.09",
            },
            "after": {
                "scene_id": "MOCK", "datetime": f"{preset['after_date']}T00:00:00Z",
                "platform": "sentinel-2a", "mgrs_tile": "MOCK",
                "scene_cloud_pct": 0.0, "aoi_cloud_pct": 0.0, "processing_baseline": "05.09",
            },
            "thresholds": {"mndwi_gt": 0.0} if preset["hazard"] == "flood" else {"dnbr_gt": 0.27},
            "valid_pixel_pct": round(100.0 * live_tiles / len(features), 1),
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "cache_hit": False,
        },
        "benchmarks": {
            "active": model,
            "live": {
                "model": model, "n_tiles": live_tiles, "batch_size": 64,
                "total_ms": total_ms,
                "per_tile_ms": round(total_ms / live_tiles, 2) if live_tiles else 0.0,
            },
            "fp32": {"size_mb": 44.72, "p50_ms_per_tile": 1.796, "p50_ms_batch64": 114.92, "top1_acc": 0.9874},
            "int8": {"size_mb": 11.3, "p50_ms_per_tile": 1.103, "p50_ms_batch64": 70.56, "top1_acc": 0.9856},
            "speedup_x": 1.63,
            "size_reduction_pct": 74.7,
            "hardware": {"cpu": "mock", "cores": 2, "ort_version": "mock", "threads": 2},
        },
        "timing": {"gis_ms": 0.0, "ml_ms": total_ms, "fusion_ms": 0.0, "total_ms": total_ms},
        "warnings": ["MOCK DATA"],
    }
