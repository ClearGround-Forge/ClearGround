from __future__ import annotations

import numpy as np

import gis.build_cache as bc

PRESET = "thessaly_flood_2023"
WATER, LAND = (600, 200), (200, 600)   # green, swir16


def _band(quarters):
    """Four vertical strips. Values stay under 1000, so no offset is removed."""
    return np.repeat(np.array(quarters, dtype=np.float32), 16)[None, :].repeat(64, axis=0)


def _scene(stac, scene_id, strips):
    stac.bands[f"{scene_id}/green"] = _band([s[0] for s in strips])
    stac.bands[f"{scene_id}/swir16"] = _band([s[1] for s in strips])


def _measure():
    return bc._fetch_hazard_fractions_from_stac(PRESET, "flood", bc.PRESET_META[PRESET]["bbox"], 1)


def test_water_that_was_already_there_is_not_flood(stac):
    before, after = stac.use(PRESET, 1.0, 6.0)
    _scene(stac, before, [WATER, LAND, LAND, LAND])
    _scene(stac, after, [WATER, WATER, LAND, LAND])
    metrics, _, scenes = _measure()
    assert metrics == [(1.0, 0.25)]
    assert scenes == (before, after)


def test_ground_hidden_in_the_before_image_is_not_judged(stac):
    before, after = stac.use(PRESET, 1.0, 6.0)
    _scene(stac, before, [LAND, LAND, LAND, LAND])
    _scene(stac, after, [WATER, WATER, LAND, LAND])
    stac.bands[f"{before}/scl"] = _band([9, 4, 4, 4]).astype(np.uint8)   # 9: cloud
    metrics, *_ = _measure()
    assert metrics == [(0.75, 1 / 3)]
