from __future__ import annotations

import json
import numpy as np
import pytest

from gis.build_cache import build_cache
from gis.spectral import build_valid_mask, compute_mndwi, summarize_damage
from gis.tiling import validate_bbox_lon_lat


def test_heavy_cloud_scl_produces_zero_confirmed_damage():
    candidate = np.ones((4, 4), dtype=bool)
    # SCL 3=shadow, 8=cloud med, 9=cloud high, 10=cirrus
    scl = np.array(
        [
            [3, 8, 9, 10],
            [8, 9, 10, 3],
            [9, 10, 3, 8],
            [10, 3, 8, 9],
        ],
        dtype=np.uint8,
    )
    assert not build_valid_mask(scl).any()

    summary = summarize_damage(candidate, scl, pixel_area_km2=0.0001)
    assert summary["confirmed_damage_pixels"] == 0
    assert summary["masked_pixels"] == 16
    assert summary["cloud_or_masked_pct"] == 100.0
    assert summary["confirmed_damage_km2"] == 0.0


def test_open_water_ocean_mndwi_behavior():
    green = np.full((2, 2), 0.15, dtype=np.float32)
    swir1 = np.full((2, 2), 0.02, dtype=np.float32)
    mndwi = compute_mndwi(green, swir1)
    assert np.all(np.isfinite(mndwi))
    assert np.all(mndwi > 0.5)


@pytest.mark.parametrize(
    "bad_bbox",
    [
        [-190.0, 9.0, -83.0, 10.0],    # lon fuera de rango
        [-83.0, -95.0, -82.0, 10.0],   # lat fuera de rango
        [-83.0, 10.0, -83.0, 10.0],    # área cero
        [float("nan"), 9.0, -83.0, 10.0],
    ],
)
def test_invalid_bboxes_rejected(bad_bbox):
    with pytest.raises(ValueError):
        validate_bbox_lon_lat(bad_bbox)


def test_build_cache_contract_and_nepal_deferred(tmp_path):
    with pytest.raises(ValueError, match="deferred"):
        build_cache("nepal_landslide_2024", tmp_path)

    out_dir = build_cache("thessaly_flood_2023", tmp_path, n_tiles=16)
    with np.load(out_dir / "tiles_rgb.npz") as z:
        assert "tiles_rgb" in z.files
        arr = z["tiles_rgb"]
        assert arr.dtype == np.uint8
        assert arr.shape == (16, 64, 64, 3)

    payload = json.loads((out_dir / "gis_result.json").read_text(encoding="utf-8"))
    assert len(payload["geojson"]["features"]) == 16
    assert payload["tiles_cache"]["source"] == "synthetic_fallback"


def test_build_cache_spectral_metrics_and_cloud_mask(monkeypatch, tmp_path):
    import json
    import gis.build_cache as bc

    fake_metrics = [(0.95, 0.40) if i % 3 == 0 else (0.10, 0.80) for i in range(16)]
    monkeypatch.setattr(
        bc,
        "_fetch_hazard_fractions_from_stac",
        lambda preset_id, hazard, bbox, n_tiles: (fake_metrics, "stac_spectral_mndwi", ("PRE", "POST")),
    )

    out_dir = bc.build_cache("thessaly_flood_2023", tmp_path, n_tiles=16, real_stac=True)
    payload = json.loads((out_dir / "gis_result.json").read_text(encoding="utf-8"))

    assert payload["hazard_fraction_source"] == "stac_spectral_mndwi"
    feats = payload["geojson"]["features"]
    cloud_feats = [f for f in feats if f["properties"]["valid_fraction"] < bc.VALID_FRAC_MIN]
    assert cloud_feats
    assert all(f["properties"]["cloud_masked"] is True and f["properties"]["affected"] is False for f in cloud_feats)
    expected_affected = sum(1 for f in feats if f["properties"]["affected"])
    assert payload["affected_tiles"] == expected_affected
    assert payload["affected_km2"] == round(expected_affected * payload["tile_area_km2"], 4)


def test_build_cache_spectral_fallback_to_placeholder(monkeypatch, tmp_path):
    import json
    import gis.build_cache as bc

    monkeypatch.setattr(
        bc,
        "_fetch_hazard_fractions_from_stac",
        lambda preset_id, hazard, bbox, n_tiles: None,
    )

    out_dir = bc.build_cache("thessaly_flood_2023", tmp_path, n_tiles=16, real_stac=True)
    payload = json.loads((out_dir / "gis_result.json").read_text(encoding="utf-8"))

    assert payload["hazard_fraction_source"] == "placeholder"


def test_harmonize_s2_l2a_offset_and_nodata():
    import numpy as np
    from gis.build_cache import _harmonize_s2_l2a

    raw = np.array([[0, 1000, 1100], [1500, 2000, 0]], dtype=np.float32)
    out = _harmonize_s2_l2a(raw, processing_baseline="05.00")
    assert out[0, 0] == 0.0
    assert out[1, 2] == 0.0
    assert out[0, 2] == 100.0
    assert out[1, 1] == 1000.0

    # Sin baseline explícito, debe detectar el offset por mediana > 1000
    out_fb = _harmonize_s2_l2a(raw, processing_baseline=None)
    assert np.array_equal(out, out_fb)
