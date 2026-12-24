from __future__ import annotations

import pytest

import gis.build_cache as bc


@pytest.mark.parametrize("preset_id", list(bc.PRESET_META))
def test_tiles_come_from_the_before_image_even_when_the_after_one_is_clearer(stac, preset_id):
    before, _ = stac.use(preset_id, 3.0, 0.0)
    bc._fetch_real_tiles_rgb(preset_id, bc.PRESET_META[preset_id]["bbox"], 1)
    assert stac.opened == [f"{before}/red"]
