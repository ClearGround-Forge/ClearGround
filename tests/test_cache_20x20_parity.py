import json
from pathlib import Path
import numpy as np
import pytest

CACHE_ROOT = Path("data/cache")
PRESETS = ("thessaly_flood_2023", "palisades_wildfire_2025")


@pytest.mark.parametrize("preset_id", PRESETS)
def test_committed_cache_matches_20x20_contract(preset_id: str) -> None:
    preset_dir = CACHE_ROOT / preset_id
    payload = json.loads((preset_dir / "gis_result.json").read_text(encoding="utf-8"))

    assert payload["n_tiles"] == 400
    assert payload["geojson"]["type"] == "FeatureCollection"
    assert len(payload["geojson"]["features"]) == 400
    assert payload["tiles_cache"]["shape"] == [400, 64, 64, 3]
    assert payload["tiles_cache"]["dtype"] == "uint8"

    with np.load(preset_dir / "tiles_rgb.npz") as archive:
        assert "tiles_rgb" in archive.files
        tiles_rgb = archive["tiles_rgb"]
        assert tiles_rgb.shape == (400, 64, 64, 3)
        assert tiles_rgb.dtype == np.uint8

    receipts = payload.get("receipts", {})
    scene_ids = receipts.get("stac_scene_ids", [])
    assert len(scene_ids) == 2 and all(scene_ids)
