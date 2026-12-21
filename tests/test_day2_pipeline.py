from __future__ import annotations

import sys
import types
import numpy as np
import pytest


try:
    from rasterio.enums import Resampling
except ModuleNotFoundError:
    mod = types.ModuleType("rasterio.enums")

    class Resampling:  # type: ignore[no-redef]
        nearest = "nearest"
        bilinear = "bilinear"

    mod.Resampling = Resampling
    sys.modules.setdefault("rasterio", types.ModuleType("rasterio"))
    sys.modules["rasterio.enums"] = mod

from gis.spectral import (
    build_valid_mask,
    compute_dnbr,
    compute_dndvi,
    compute_mndwi,
    summarize_damage,
)
from gis.stac_fetch import cache_key_for_model, search_scene_with_fallback
from gis.tiling import (
    TileBox,
    generate_tiles,
    pixel_area_km2_from_utm,
    resampling_for_layer,
    validate_bbox_lon_lat,
)


def test_spectral_indices_and_zero_division():
    green = np.array([[0.2, 0.0]], dtype=np.float32)
    swir1 = np.array([[0.1, 0.0]], dtype=np.float32)
    mndwi = compute_mndwi(green, swir1)
    assert np.isclose(mndwi[0, 0], 1.0 / 3.0)
    assert np.isnan(mndwi[0, 1])

    nir_pre = np.array([[0.6]], dtype=np.float32)
    red_pre = np.array([[0.2]], dtype=np.float32)
    nir_post = np.array([[0.2]], dtype=np.float32)
    red_post = np.array([[0.3]], dtype=np.float32)
    dndvi = compute_dndvi(nir_pre, red_pre, nir_post, red_post)
    assert dndvi[0, 0] > 0.5

    dnbr = compute_dnbr(nir_pre, red_pre, nir_post, red_post)
    assert np.isfinite(dnbr[0, 0])


def test_scl_masks_out_confirmed_damage():
    candidate = np.ones((2, 2), dtype=bool)
    scl = np.array([[4, 9], [3, 5]], dtype=np.uint8)
    assert build_valid_mask(scl).tolist() == [[True, False], [False, True]]

    area_px = pixel_area_km2_from_utm(10.0, 10.0)
    summary = summarize_damage(candidate, scl, pixel_area_km2=area_px)
    assert summary["confirmed_damage_pixels"] == 2
    assert summary["masked_pixels"] == 2
    assert summary["cloud_or_masked_pct"] == 50.0
    assert summary["confirmed_damage_km2"] == pytest.approx(0.0002)


def test_summarize_damage_shape_mismatch():
    with pytest.raises(ValueError):
        summarize_damage(np.ones((2, 2), dtype=bool), np.zeros((2, 3), dtype=np.uint8), 0.0001)


def test_tiling_and_resampling_rules():
    assert resampling_for_layer("scl") == Resampling.nearest
    assert resampling_for_layer("SCL") == Resampling.nearest
    assert resampling_for_layer("nir") == Resampling.bilinear

    default_tiles = generate_tiles(height=128, width=128)
    assert [(t.row_off, t.col_off, t.height, t.width) for t in default_tiles] == [
        (0, 0, 64, 64),
        (0, 64, 64, 64),
        (64, 0, 64, 64),
        (64, 64, 64, 64),
    ]

    tiles = generate_tiles(height=512, width=300, tile_size=256)
    assert len(tiles) == 4
    assert isinstance(tiles[0], TileBox)
    assert [(t.row_off, t.col_off, t.height, t.width) for t in tiles] == [
        (0, 0, 256, 256),
        (0, 256, 256, 44),
        (256, 0, 256, 256),
        (256, 256, 256, 44),
    ]

    bbox = validate_bbox_lon_lat([-83.10, 9.95, -83.00, 10.05])
    assert bbox == (-83.1, 9.95, -83.0, 10.05)
    with pytest.raises(ValueError):
        validate_bbox_lon_lat([-83.00, 10.05, -83.10, 9.95])


def test_stac_fallback_and_cache_isolation():
    def boom(*_args, **_kwargs):
        raise TimeoutError("STAC timeout")

    fallback = {
        "id": "S2_CACHED_01",
        "properties": {"datetime": "2026-01-10T00:00:00Z", "eo:cloud_cover": 4.2},
    }
    item, receipt = search_scene_with_fallback(
        (-83.10, 9.95, -83.00, 10.05),
        "2026-01-01/2026-01-15",
        search_fn=boom,
        cached_fallback=fallback,
    )
    assert item is not None
    assert item["id"] == "S2_CACHED_01"
    assert receipt.source == "cache_hit"

    assert cache_key_for_model("fp32", "S2_01") != cache_key_for_model("int8", "S2_01")
    with pytest.raises(ValueError):
        cache_key_for_model("fp16", "S2_01")
