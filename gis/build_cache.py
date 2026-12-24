from __future__ import annotations
import math

import argparse
import hashlib
import json
import logging
from pathlib import Path
import numpy as np

from gis.spectral import build_valid_mask, compute_dnbr, compute_mndwi
from gis.stac_fetch import COLLECTION_ID, EXPECTED_STAC_ERRORS, STAC_URL

logger = logging.getLogger(__name__)

TILE_PX = 64
TILE_M = 640.0
TILE_KM2 = (TILE_M * TILE_M) / 1_000_000.0  # 0.4096 km^2
VALID_FRAC_MIN = 0.50
HAZARD_FRAC_MIN = 0.10
CONF_MIN = 0.50
DNBR_BURN_THRESHOLD = 0.27  # contract: receipts.thresholds.dnbr_gt

SCENE_IDS: dict[str, list[str]] = {
    "thessaly_flood_2023": [
        "S2A_MSIL2A_20230902T090601_R050_T34SFJ_20240825T114259",
        "S2A_MSIL2A_20230922T090701_R050_T34SFJ_20241027T090232",
    ],
    "palisades_wildfire_2025": [
        "S2B_MSIL2A_20241218T183709_R027_T11SLT_20241218T222347",
        "S2A_MSIL2A_20250112T183731_R027_T11SLT_20250112T222951",
    ],
}

STAC_FALLBACK_QUERIES: dict[str, tuple[list[float], str]] = {
    "thessaly_flood_2023": ([22.74, 39.40, 22.88, 39.51], "2023-08-31/2023-09-10"),
    "palisades_wildfire_2025": ([-118.60, 34.01, -118.48, 34.11], "2025-01-02/2025-01-12"),
}


PRESET_META: dict[str, dict[str, object]] = {
    "thessaly_flood_2023": {
        "hazard": "flood",
        "crs": "EPSG:32634",
        "bbox": [22.74, 39.40, 22.88, 39.51],
    },
    "palisades_wildfire_2025": {
        "hazard": "wildfire",
        "crs": "EPSG:32611",
        "bbox": [-118.60, 34.01, -118.48, 34.11],
    },
}


def _default_seed_for_preset(preset_id: str) -> int:
    digest = hashlib.sha256(preset_id.encode("utf-8")).hexdigest()
    return int(digest[:8], 16)

def ccw_tile_polygon(min_lon: float, min_lat: float, max_lon: float, max_lat: float) -> dict:
    coords = [
        [min_lon, min_lat],  # SW
        [max_lon, min_lat],  # SE
        [max_lon, max_lat],  # NE
        [min_lon, max_lat],  # NW
        [min_lon, min_lat],  # SW (cerrado)
    ]
    return {"type": "Polygon", "coordinates": [coords]}

def _tile_bboxes(bbox: list[float], n_tiles: int) -> list[list[float]]:
    n = max(int(n_tiles), 1)
    minx, miny, maxx, maxy = [float(v) for v in bbox]
    cols = math.isqrt(n)
    if cols * cols < n:
        cols += 1
    rows = math.ceil(n / cols)
    dx = (maxx - minx) / cols
    dy = (maxy - miny) / rows
    tiles: list[list[float]] = []
    for idx in range(n):
        r = idx // cols
        c = idx % cols
        y1 = maxy - r * dy
        y0 = maxy - (r + 1) * dy
        x0 = minx + c * dx
        x1 = minx + (c + 1) * dx
        tiles.append([x0, y0, x1, y1])
    return tiles

RGB_SCALE_MAX = 3000.0


def _harmonize_s2_l2a(
    band: np.ndarray,
    offset: float = 1000.0,
    processing_baseline: str | None = None,
) -> np.ndarray:
    """Subtract Sentinel-2 L2A +1000 DN offset (baseline 04.00+) while keeping 0 as no-data."""
    arr = band.astype(np.float32, copy=True)
    valid = arr > 0
    if not np.any(valid):
        return arr

    should_subtract = False
    if processing_baseline:
        try:
            should_subtract = float(processing_baseline) >= 4.0
        except ValueError:
            should_subtract = False

    if not should_subtract:
        should_subtract = float(np.nanmedian(arr[valid])) > offset

    if should_subtract:
        arr[valid] = np.clip(arr[valid] - offset, 0.0, None)
    return arr


def _fetch_real_tiles_rgb(
    preset_id: str,
    bbox: list[float],
    n_tiles: int,
) -> tuple[np.ndarray, str] | None:
    scene_ids = SCENE_IDS.get(preset_id)
    if not scene_ids:
        return None
    post_scene_id = scene_ids[-1]
    try:
        from pystac_client import Client
        import rasterio
        from rasterio.enums import Resampling
        from rasterio.warp import transform_bounds

        client = Client.open(STAC_URL)
        items = list(client.search(collections=[COLLECTION_ID], ids=[post_scene_id]).items())
        if not items and preset_id in STAC_FALLBACK_QUERIES:
            fb_bbox, fb_dt = STAC_FALLBACK_QUERIES[preset_id]
            candidates = list(
                client.search(collections=[COLLECTION_ID], bbox=fb_bbox, datetime=fb_dt).items()
            )
            if candidates:
                candidates.sort(key=lambda it: float((it.properties or {}).get("eo:cloud_cover", 999.0)))
                items = [candidates[0]]
                logger.info(
                    "Resolved STAC item by bbox/datetime for preset=%s -> %s (clouds=%s)",
                    preset_id,
                    candidates[0].id,
                    (candidates[0].properties or {}).get("eo:cloud_cover"),
                )
        if not items:
            logger.warning("STAC returned 0 items for preset=%s item_id=%s", preset_id, post_scene_id)
            return None

        item = items[0]
        assets = item.assets
        hrefs = [assets["red"].href, assets["green"].href, assets["blue"].href]
        tile_boxes = _tile_bboxes(bbox, n_tiles)
        chips = np.zeros((n_tiles, TILE_PX, TILE_PX, 3), dtype=np.uint8)

        for band_idx, href in enumerate(hrefs):
            with rasterio.open(href) as src:
                for t_idx, tb in enumerate(tile_boxes):
                    minx, miny, maxx, maxy = transform_bounds("EPSG:4326", src.crs, *tb, densify_pts=21)
                    window = src.window(minx, miny, maxx, maxy)
                    baseline = (item.properties or {}).get("s2:processing_baseline")
                    data = _harmonize_s2_l2a(
                        src.read(
                            1,
                            window=window,
                            out_shape=(TILE_PX, TILE_PX),
                            resampling=Resampling.bilinear,
                            boundless=True,
                            fill_value=0,
                        ),
                        processing_baseline=baseline,
                    )
                    scaled = np.clip((data / RGB_SCALE_MAX) * 255.0, 0, 255).astype(np.uint8)
                    chips[t_idx, :, :, band_idx] = scaled

        return chips, f"stac_cog:{item.id}"
    except (*EXPECTED_STAC_ERRORS, ImportError) as exc:
        logger.warning(
            "Real STAC fetch failed (%s: %s); preset=%s item_id=%s fallback=synthetic_fallback",
            type(exc).__name__,
            exc,
            preset_id,
            post_scene_id,
        )
        return None

def _read_window(href: str, tb: list[float], resampling: object) -> np.ndarray:
    import rasterio
    from rasterio.warp import transform_bounds

    with rasterio.open(href) as src:
        minx, miny, maxx, maxy = transform_bounds("EPSG:4326", src.crs, *tb, densify_pts=21)
        window = src.window(minx, miny, maxx, maxy)
        return src.read(
            1,
            window=window,
            out_shape=(TILE_PX, TILE_PX),
            resampling=resampling,  # type: ignore[arg-type]
            boundless=True,
            fill_value=0,
        )

def _fetch_hazard_fractions_from_stac(
    preset_id: str,
    hazard: str,
    bbox: list[float],
    n_tiles: int,
) -> tuple[list[tuple[float, float]], str, tuple[str | None, str]] | None:
    """Per-tile (valid, hazard) fractions, their source, and the (before, after) scene ids they were read from."""
    if preset_id not in STAC_FALLBACK_QUERIES:
        return None
    try:
        from pystac_client import Client
        from rasterio.enums import Resampling

        client = Client.open(STAC_URL)
        fb_bbox, fb_dt = STAC_FALLBACK_QUERIES[preset_id]
        items = list(client.search(collections=[COLLECTION_ID], bbox=fb_bbox, datetime=fb_dt).items())
        if not items:
            return None
        def _rank_item(it: object) -> tuple[int, float, str]:
            props = getattr(it, "properties", None) or {}
            dt_str = str(getattr(it, "datetime", None) or props.get("datetime") or "")
            clouds = float(props.get("eo:cloud_cover", 999.0))
            if preset_id == "thessaly_flood_2023":
                # Priorizar ventana del pico de inundación (2023-09-10..2023-09-20) antes que drenaje tardío.
                in_peak = 0 if ("2023-09-10" <= dt_str[:10] <= "2023-09-20" and clouds < 50.0) else 1
                return (in_peak, clouds, dt_str)
            return (0, clouds, dt_str)

        items.sort(key=_rank_item)
        post_item = items[0]
        tile_boxes = _tile_bboxes(bbox, n_tiles)

        scl_href = post_item.assets["scl"].href
        metrics: list[tuple[float, float]] = []

        if hazard == "flood":
            green_href = post_item.assets["green"].href
            swir16_href = post_item.assets["swir16"].href
            for tb in tile_boxes:
                scl = _read_window(scl_href, tb, Resampling.nearest)
                valid_mask = build_valid_mask(scl)
                valid_frac = float(valid_mask.mean())
                if valid_frac <= 0.0:
                    metrics.append((0.0, 0.0))
                    continue
                green = _harmonize_s2_l2a(_read_window(green_href, tb, Resampling.bilinear))
                swir16 = _harmonize_s2_l2a(_read_window(swir16_href, tb, Resampling.bilinear))
                mndwi = compute_mndwi(green, swir16)
                water_valid = np.isfinite(mndwi) & (mndwi > 0.0) & valid_mask
                hazard_frac = float(water_valid.sum()) / float(valid_mask.sum())
                metrics.append((valid_frac, hazard_frac))
            return metrics, "stac_spectral_mndwi", (None, post_item.id)  # water is read from the after scene alone

        if hazard == "wildfire":
            scene_pair = SCENE_IDS.get(preset_id, [])
            by_id = {getattr(it, "id", ""): it for it in items}
            if len(scene_pair) >= 2 and scene_pair[0] in by_id and scene_pair[1] in by_id:
                pre_item = by_id[scene_pair[0]]
                post_item = by_id[scene_pair[1]]
            else:
                chrono = sorted(
                    items,
                    key=lambda it: str(getattr(it, "datetime", None) or (getattr(it, "properties", None) or {}).get("datetime") or ""),
                )
                if len(chrono) < 2:
                    return None
                pre_item = chrono[0]
                post_item = chrono[-1]
            if getattr(pre_item, "id", None) == getattr(post_item, "id", None):
                return None
            scl_pre_href = pre_item.assets["scl"].href
            scl_post_href = post_item.assets["scl"].href
            nir_pre = pre_item.assets["nir"].href
            swir22_pre = pre_item.assets["swir22"].href
            nir_post = post_item.assets["nir"].href
            swir22_post = post_item.assets["swir22"].href
            for tb in tile_boxes:
                scl_pre = _read_window(scl_pre_href, tb, Resampling.nearest)
                scl_post = _read_window(scl_post_href, tb, Resampling.nearest)
                valid_mask = build_valid_mask(scl_pre) & build_valid_mask(scl_post)
                valid_frac = float(valid_mask.mean())
                if valid_frac <= 0.0:
                    metrics.append((0.0, 0.0))
                    continue
                dnbr = compute_dnbr(
                    _harmonize_s2_l2a(_read_window(nir_pre, tb, Resampling.bilinear)),
                    _harmonize_s2_l2a(_read_window(swir22_pre, tb, Resampling.bilinear)),
                    _harmonize_s2_l2a(_read_window(nir_post, tb, Resampling.bilinear)),
                    _harmonize_s2_l2a(_read_window(swir22_post, tb, Resampling.bilinear)),
                )
                burn_valid = np.isfinite(dnbr) & (dnbr > DNBR_BURN_THRESHOLD) & valid_mask
                hazard_frac = float(burn_valid.sum()) / float(valid_mask.sum())
                metrics.append((valid_frac, hazard_frac))
            return metrics, "stac_spectral_dnbr", (pre_item.id, post_item.id)

        return None
    except (*EXPECTED_STAC_ERRORS, ImportError) as exc:
        logger.warning("Spectral hazard fetch failed (%s: %s); fallback=placeholder", type(exc).__name__, exc)
        return None

def build_cache(
    preset_id: str,
    out_root: Path,
    n_tiles: int = 16,
    key_name: str = "tiles_rgb",
    seed: int | None = None,
    real_stac: bool = False,
) -> Path:
    if preset_id == "nepal_landslide_2024":
        raise ValueError("Nepal is deferred in contract-v1")
    if preset_id not in PRESET_META:
        raise ValueError(f"Unsupported preset_id: {preset_id}")

    meta = PRESET_META[preset_id]
    hazard = str(meta["hazard"])
    crs = str(meta["crs"])
    bbox = list(meta["bbox"])  # type: ignore[arg-type]

    tile_source = "synthetic_fallback"
    tiles_rgb: np.ndarray | None = None
    if real_stac:
        fetched = _fetch_real_tiles_rgb(preset_id, bbox, n_tiles)
        if fetched is not None:
            tiles_rgb, tile_source = fetched

    if tiles_rgb is None:
        effective_seed = _default_seed_for_preset(preset_id) if seed is None else seed
        rng = np.random.default_rng(effective_seed)
        tiles_rgb = rng.integers(0, 256, size=(n_tiles, TILE_PX, TILE_PX, 3), dtype=np.uint8)

    preset_dir = out_root / preset_id
    preset_dir.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(preset_dir / "tiles_rgb.npz", **{key_name: tiles_rgb})

    tile_boxes = _tile_bboxes(bbox, n_tiles)
    features = []
    affected_tiles = cloud_masked_tiles = uncertain_tiles = 0

    hazard_source = "placeholder"
    spectral_metrics: list[tuple[float, float]] | None = None
    before_id: str | None = None
    after_id: str | None = None
    if real_stac:
        fetched_metrics = _fetch_hazard_fractions_from_stac(preset_id, hazard, bbox, n_tiles)
        if fetched_metrics is not None:
            spectral_metrics, hazard_source, (before_id, after_id) = fetched_metrics
    # Cite the scenes that were actually read. A flood is measured from the after scene alone, so the
    # tile photo stands in as its "before".
    if hazard == "flood" and tile_source.startswith("stac_cog:"):
        tile_scene = tile_source.removeprefix("stac_cog:")
        before_id = tile_scene if tile_scene != after_id else None

    for i, t_bbox in enumerate(tile_boxes):
        if spectral_metrics is not None:
            valid_frac, hazard_frac = spectral_metrics[i]
        else:
            valid_frac = 0.20 if i == n_tiles - 1 else 0.95
            hazard_frac = 0.35 if (valid_frac >= VALID_FRAC_MIN and i % 3 == 0) else 0.02
        conf = 0.40 if i == 1 else 0.85

        cloud_masked = valid_frac < VALID_FRAC_MIN
        affected = (not cloud_masked) and (hazard_frac >= HAZARD_FRAC_MIN)
        uncertain = conf < CONF_MIN

        cloud_masked_tiles += int(cloud_masked)
        affected_tiles += int(affected)
        uncertain_tiles += int(uncertain)

        features.append(
            {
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
            }
        )

    payload = {
        "preset_id": preset_id,
        "hazard": hazard,
        "hazard_fraction_source": hazard_source,
        "crs": crs,
        "bbox": bbox,
        "tile_size_px": TILE_PX,
        "tile_size_m": TILE_M,
        "tile_area_km2": TILE_KM2,
        "n_tiles": n_tiles,
        "cloud_masked_tiles": cloud_masked_tiles,
        "affected_tiles": affected_tiles,
        "uncertain_tiles": uncertain_tiles,
        "total_km2": round(n_tiles * TILE_KM2, 4),
        "affected_km2": round(affected_tiles * TILE_KM2, 4),
        "tiles_cache": {
            "file": "tiles_rgb.npz",
            "key": key_name,
            "dtype": "uint8",
            "shape": [n_tiles, TILE_PX, TILE_PX, 3],
            "source": tile_source,
        },
        "geojson": {"type": "FeatureCollection", "features": features},
        "receipts": {
            "stac_scene_ids": [before_id or "", after_id or ""] if before_id or after_id else [],
            **(
                {
                    "pre_scene_id": before_id,
                    "post_scene_id": after_id,
                }
                if hazard == "wildfire" and before_id and after_id
                else {}
            ),
        },
    }

    (preset_dir / "gis_result.json").write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return preset_dir

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--preset", required=True, choices=list(PRESET_META.keys()))
    parser.add_argument("--out", type=Path, default=Path("data/cache"))
    parser.add_argument("--n-tiles", type=int, default=16)
    parser.add_argument("--key", default="tiles_rgb")
    parser.add_argument("--real-stac", action="store_true")
    args = parser.parse_args()
    out_dir = build_cache(
        args.preset,
        args.out,
        n_tiles=args.n_tiles,
        key_name=args.key,
        real_stac=args.real_stac,
    )
    print(f"Wrote cache bundle: {out_dir}")

if __name__ == "__main__":
    main()


def _compute_nbr(nir, swir22, valid_mask):
    import numpy as np

    nir_f = np.asarray(nir, dtype=np.float32)
    swir_f = np.asarray(swir22, dtype=np.float32)
    denom = nir_f + swir_f
    nbr = np.full(nir_f.shape, np.nan, dtype=np.float32)
    ok = np.asarray(valid_mask, dtype=bool) & (np.abs(denom) > 1e-6)
    nbr[ok] = (nir_f[ok] - swir_f[ok]) / denom[ok]
    return nbr


def _compute_dnbr_hazard_fraction(pre_bands, post_bands):
    import numpy as np

    if not pre_bands or not post_bands:
        return None, "placeholder", {}

    required = ("nir", "swir22", "valid_mask")
    if not (
        all(k in pre_bands for k in required)
        and all(k in post_bands for k in required)
    ):
        return None, "placeholder", {}

    pre_valid = np.asarray(pre_bands["valid_mask"], dtype=bool)
    post_valid = np.asarray(post_bands["valid_mask"], dtype=bool)
    both_valid = pre_valid & post_valid

    nbr_pre = _compute_nbr(pre_bands["nir"], pre_bands["swir22"], pre_valid)
    nbr_post = _compute_nbr(post_bands["nir"], post_bands["swir22"], post_valid)
    dnbr = nbr_pre - nbr_post

    valid_dnbr = dnbr[both_valid & np.isfinite(dnbr)]
    if valid_dnbr.size == 0:
        return None, "placeholder", {}

    fraction = float(np.mean(valid_dnbr > DNBR_BURN_THRESHOLD))
    receipt_patch = {
        "pre_scene_id": pre_bands.get("scene_id"),
        "post_scene_id": post_bands.get("scene_id"),
        "dnbr_valid_pixels": int(valid_dnbr.size),
        "dnbr_threshold": DNBR_BURN_THRESHOLD,
    }
    return fraction, "stac_spectral_dnbr", receipt_patch
