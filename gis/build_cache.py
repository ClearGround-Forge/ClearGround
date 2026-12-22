from __future__ import annotations

import argparse
import json
from pathlib import Path
import numpy as np

TILE_PX = 64
TILE_M = 640.0
TILE_KM2 = (TILE_M * TILE_M) / 1_000_000.0  # 0.4096 km^2
VALID_FRAC_MIN = 0.50
HAZARD_FRAC_MIN = 0.10
CONF_MIN = 0.50


def ccw_tile_polygon(min_lon: float, min_lat: float, max_lon: float, max_lat: float) -> dict:
    coords = [
        [min_lon, min_lat],  # SW
        [max_lon, min_lat],  # SE
        [max_lon, max_lat],  # NE
        [min_lon, max_lat],  # NW
        [min_lon, min_lat],  # SW (cerrado)
    ]
    return {"type": "Polygon", "coordinates": [coords]}


def build_cache(preset_id: str, out_root: Path, n_tiles: int = 16, key_name: str = "tiles_rgb", seed: int = 42) -> Path:
    if preset_id == "nepal_landslide_2024":
        raise ValueError("Nepal is deferred in contract-v1")

    rng = np.random.default_rng(seed)
    tiles_rgb = rng.integers(0, 256, size=(n_tiles, TILE_PX, TILE_PX, 3), dtype=np.uint8)

    preset_dir = out_root / preset_id
    preset_dir.mkdir(parents=True, exist_ok=True)

    npz_path = preset_dir / "tiles_rgb.npz"
    np.savez_compressed(npz_path, **{key_name: tiles_rgb})

    is_flood = preset_id == "thessaly_flood_2023"
    hazard = "flood" if is_flood else "wildfire"
    crs = "EPSG:32634" if is_flood else "EPSG:32611"
    bbox = [21.8, 39.2, 22.7, 39.8] if is_flood else [-118.7, 34.0, -118.45, 34.15]

    dlon = (bbox[2] - bbox[0]) / max(n_tiles, 1)
    dlat = (bbox[3] - bbox[1]) / max(n_tiles, 1)

    features = []
    affected_tiles = 0
    cloud_masked_tiles = 0
    uncertain_tiles = 0

    for i in range(n_tiles):
        valid_frac = 0.20 if i == n_tiles - 1 else 0.95
        hazard_frac = 0.35 if (valid_frac >= VALID_FRAC_MIN and i % 3 == 0) else 0.02
        conf = 0.40 if i == 1 else 0.85

        cloud_masked = valid_frac < VALID_FRAC_MIN
        affected = (not cloud_masked) and (hazard_frac >= HAZARD_FRAC_MIN)
        uncertain = conf < CONF_MIN

        cloud_masked_tiles += int(cloud_masked)
        affected_tiles += int(affected)
        uncertain_tiles += int(uncertain)

        t_bbox = [bbox[0] + i * dlon, bbox[1] + i * dlat, bbox[0] + (i + 1) * dlon, bbox[1] + (i + 1) * dlat]
        features.append({
            "type": "Feature",
            "geometry": ccw_tile_polygon(*t_bbox),
            "properties": {
                "tile_id": f"{preset_id}_{i:04d}",
                "valid_fraction": valid_frac,
                "hazard_fraction": hazard_frac,
                "cloud_masked": cloud_masked,
                "affected": affected,
                "land_cover_conf": conf,
                "uncertain": uncertain,
            },
        })

    payload = {
        "preset_id": preset_id,
        "hazard": hazard,
        "crs": crs,
        "tile_size_px": TILE_PX,
        "tile_size_m": TILE_M,
        "tile_area_km2": TILE_KM2,
        "n_tiles": n_tiles,
        "cloud_masked_tiles": cloud_masked_tiles,
        "affected_tiles": affected_tiles,
        "uncertain_tiles": uncertain_tiles,
        "total_km2": round(n_tiles * TILE_KM2, 4),
        "affected_km2": round(affected_tiles * TILE_KM2, 4),
        "tiles_cache": {"file": "tiles_rgb.npz", "key": key_name, "dtype": "uint8", "shape": [n_tiles, TILE_PX, TILE_PX, 3]},
        "geojson": {"type": "FeatureCollection", "features": features},
        "receipts": {
            "stac_scene_ids": {
                "thessaly_flood_2023": [
                    "S2A_MSIL2A_20230902T090601_R050_T34SFJ_20240825T114259",
                    "S2A_MSIL2A_20230922T090701_R050_T34SFJ_20241027T090232",
                ],
                "palisades_wildfire_2025": [
                    "S2B_MSIL2A_20241218T183709_R027_T11SLT_20241218T222347",
                    "S2A_MSIL2A_20250112T183731_R027_T11SLT_20250112T222951",
                ],
            }.get(preset_id, []),
        },
    }

    (preset_dir / "gis_result.json").write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return preset_dir


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--preset", required=True, choices=["thessaly_flood_2023", "palisades_wildfire_2025"])
    parser.add_argument("--out", type=Path, default=Path("data/cache"))
    parser.add_argument("--n-tiles", type=int, default=16)
    parser.add_argument("--key", default="tiles_rgb")
    args = parser.parse_args()
    out_dir = build_cache(args.preset, args.out, n_tiles=args.n_tiles, key_name=args.key)
    print(f"Wrote cache bundle: {out_dir}")


if __name__ == "__main__":
    main()
