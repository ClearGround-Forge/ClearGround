from __future__ import annotations

import numpy as np

import gis.build_cache as bc


def halves(left, right):
    """A band whose left and right halves differ. Values stay under 1000, so no offset is removed."""
    band = np.full((64, 64), left, dtype=np.float32)
    band[:, 32:] = right
    return band


def test_only_drops_above_the_contract_threshold_count_as_burned(stac):
    preset_id = "palisades_wildfire_2025"
    before, after = stac.use(preset_id, 3.0, 0.0)
    # NBR falls from 0.5 to 0.3 on the left (dNBR 0.2) and to 0.1 on the right (dNBR 0.4)
    stac.bands.update({
        f"{before}/nir": halves(750, 750), f"{before}/swir22": halves(250, 250),
        f"{after}/nir": halves(650, 550), f"{after}/swir22": halves(350, 450),
        f"{before}/green": halves(200, 200), f"{before}/swir16": halves(600, 600),   # dry land
    })
    bbox = bc.PRESET_META[preset_id]["bbox"]
    metrics, *_ = bc._fetch_hazard_fractions_from_stac(preset_id, "wildfire", bbox, 1)
    assert metrics == [(1.0, 0.5)]


def test_threshold_matches_the_one_in_the_receipts():
    assert bc.DNBR_BURN_THRESHOLD == 0.27
