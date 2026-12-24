from __future__ import annotations

import numpy as np

import gis.build_cache as bc

PRESET = "palisades_wildfire_2025"


def halves(left, right):
    """A band whose left and right halves differ. Values stay under 1000, so no offset is removed."""
    band = np.full((64, 64), left, dtype=np.float32)
    band[:, 32:] = right
    return band


def test_water_that_was_already_there_is_not_burned(stac):
    before, after = stac.use(PRESET, 3.0, 0.0)
    # NBR falls by 0.4 everywhere, but the left half was sea before the fire
    stac.bands.update({
        f"{before}/nir": halves(750, 750), f"{before}/swir22": halves(250, 250),
        f"{after}/nir": halves(550, 550), f"{after}/swir22": halves(450, 450),
        f"{before}/green": halves(600, 200), f"{before}/swir16": halves(200, 600),
    })
    metrics, *_ = bc._fetch_hazard_fractions_from_stac(PRESET, "wildfire", bc.PRESET_META[PRESET]["bbox"], 1)
    # The sea is still valid ground that was checked, it just can't burn
    assert metrics == [(1.0, 0.5)]
