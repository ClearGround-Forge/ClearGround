from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pytest

from gis.build_cache import TILE_KM2, TILE_M, TILE_PX, build_cache

try:
    from ml.inference import preprocess_tiles
except ModuleNotFoundError:
    def preprocess_tiles(tiles: np.ndarray) -> np.ndarray:
        return np.transpose(tiles, (0, 3, 1, 2)).astype(np.float32) / 255.0


def _signed_area_2d(ring: list[list[float]]) -> float:
    area = 0.0
    for (x1, y1), (x2, y2) in zip(ring[:-1], ring[1:]):
        area += (x1 * y2) - (x2 * y1)
    return area * 0.5


@pytest.mark.parametrize("preset_id", ["thessaly_flood_2023", "palisades_wildfire_2025"])
def test_cache_bundle_contract_and_tiling(tmp_path: Path, preset_id: str) -> None:
    out_dir = build_cache(preset_id, tmp_path, n_tiles=12, key_name="tiles")
    npz = np.load(out_dir / "tiles_rgb.npz")
    assert "tiles" in npz.files

    tiles = npz["tiles"]
    assert tiles.dtype == np.uint8
    assert tiles.shape == (12, TILE_PX, TILE_PX, 3)

    # Compatibilidad directa con ml/inference.py (NCHW float32)
    x = preprocess_tiles(tiles)
    assert x.shape == (12, 3, 64, 64)
    assert x.dtype == np.float32

    data = json.loads((out_dir / "gis_result.json").read_text(encoding="utf-8"))
    assert data["tile_size_px"] == 64
    assert data["tile_size_m"] == pytest.approx(TILE_M)
    assert data["tile_area_km2"] == pytest.approx(TILE_KM2)
    assert data["total_km2"] == pytest.approx(12 * TILE_KM2)

    features = data["geojson"]["features"]
    assert len(features) == 12

    affected_count = 0
    cloud_count = 0
    for feat in features:
        assert feat["type"] == "Feature"
        geom = feat["geometry"]
        assert geom["type"] == "Polygon"
        ring = geom["coordinates"][0]
        assert ring[0] == ring[-1], "Polígono RFC 7946 debe estar cerrado"
        assert _signed_area_2d(ring) > 0.0, "Polígono RFC 7946 debe ir en sentido antihorario"

        props = feat["properties"]
        expected_cloud = props["valid_fraction"] < 0.50
        expected_affected = (not expected_cloud) and (props["hazard_fraction"] >= 0.10)
        expected_uncertain = props["land_cover_conf"] < 0.50

        assert props["cloud_masked"] is expected_cloud
        assert props["affected"] is expected_affected
        assert props["uncertain"] is expected_uncertain

        cloud_count += int(expected_cloud)
        affected_count += int(expected_affected)

    assert data["cloud_masked_tiles"] == cloud_count
    assert data["affected_tiles"] == affected_count
    assert data["affected_km2"] == pytest.approx(affected_count * TILE_KM2)


def test_nepal_is_deferred(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="deferred"):
        build_cache("nepal_landslide_2024", tmp_path)
