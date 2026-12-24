from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

import gis.build_cache as bc

ROOT = Path(__file__).resolve().parents[1]
PRESETS = json.loads((ROOT / "data/samples/presets.json").read_text(encoding="utf-8"))["presets"]


@pytest.mark.parametrize("preset", PRESETS, ids=lambda p: p["id"])
def test_committed_cache_cites_the_scenes_it_was_built_from(preset):
    payload = json.loads((ROOT / "data/cache" / preset["id"] / "gis_result.json").read_text(encoding="utf-8"))
    before, after = payload["receipts"]["stac_scene_ids"]
    assert preset["before_date"].replace("-", "") in before
    assert preset["after_date"].replace("-", "") in after
    assert payload["tiles_cache"]["source"].removeprefix("stac_cog:") in (before, after)


def _build(monkeypatch, tmp_path, preset_id, tile_scene, hazard_scenes):
    tiles = np.zeros((16, 64, 64, 3), dtype=np.uint8)
    monkeypatch.setattr(bc, "_fetch_real_tiles_rgb", lambda *a: (tiles, f"stac_cog:{tile_scene}"))
    monkeypatch.setattr(bc, "_fetch_hazard_fractions_from_stac",
                        lambda *a: ([(1.0, 0.5)] * 16, "stac_spectral", hazard_scenes))
    out = bc.build_cache(preset_id, tmp_path, real_stac=True)
    return json.loads((out / "gis_result.json").read_text(encoding="utf-8"))["receipts"]


def test_flood_cites_tile_scene_as_before(monkeypatch, tmp_path):
    receipts = _build(monkeypatch, tmp_path, "thessaly_flood_2023", "TILES", (None, "POST"))
    assert receipts["stac_scene_ids"] == ["TILES", "POST"]


def test_flood_does_not_cite_one_scene_as_both(monkeypatch, tmp_path):
    receipts = _build(monkeypatch, tmp_path, "thessaly_flood_2023", "POST", (None, "POST"))
    assert receipts["stac_scene_ids"] == ["", "POST"]


def test_wildfire_cites_the_dnbr_pair(monkeypatch, tmp_path):
    receipts = _build(monkeypatch, tmp_path, "palisades_wildfire_2025", "POST", ("PRE", "POST"))
    assert receipts == {"stac_scene_ids": ["PRE", "POST"], "pre_scene_id": "PRE", "post_scene_id": "POST"}


def test_wildfire_never_cites_the_tile_photo_as_before(monkeypatch, tmp_path):
    tiles = np.zeros((16, 64, 64, 3), dtype=np.uint8)
    monkeypatch.setattr(bc, "_fetch_real_tiles_rgb", lambda *a: (tiles, "stac_cog:AFTER_FIRE"))
    monkeypatch.setattr(bc, "_fetch_hazard_fractions_from_stac", lambda *a: None)
    out = bc.build_cache("palisades_wildfire_2025", tmp_path, real_stac=True)
    payload = json.loads((out / "gis_result.json").read_text(encoding="utf-8"))
    assert payload["receipts"]["stac_scene_ids"] == []


def test_synthetic_cache_cites_no_scenes(tmp_path):
    out = bc.build_cache("thessaly_flood_2023", tmp_path)
    payload = json.loads((out / "gis_result.json").read_text(encoding="utf-8"))
    assert payload["receipts"] == {"stac_scene_ids": []}
