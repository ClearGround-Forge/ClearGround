from __future__ import annotations

import sys
import types

import numpy as np
import pytest

import gis.build_cache as bc


@pytest.fixture
def stac(monkeypatch):
    """Stand in for STAC and rasterio. Bands are looked up as "<scene>/<band>"; missing scl reads as clear land."""
    bands, opened = {}, []

    class Item:
        def __init__(self, scene_id, date, clouds):
            self.id, self.datetime = scene_id, date
            self.properties = {"eo:cloud_cover": clouds, "datetime": date}
            names = ("red", "green", "blue", "nir", "swir16", "swir22", "scl")
            self.assets = {n: types.SimpleNamespace(href=f"{scene_id}/{n}") for n in names}

    def use(preset_id, before_clouds, after_clouds):
        before, after = bc.SCENE_IDS[preset_id]
        items = [Item(before, bc.STAC_FALLBACK_QUERIES[preset_id][1].split("/")[0], before_clouds),
                 Item(after, bc.STAC_FALLBACK_QUERIES[preset_id][1].split("/")[1], after_clouds)]

        def search(ids=None, **_):
            found = [i for i in items if ids is None or i.id in ids]
            return types.SimpleNamespace(items=lambda: found)

        client = types.SimpleNamespace(open=lambda url: types.SimpleNamespace(search=search))
        monkeypatch.setitem(sys.modules, "pystac_client", types.SimpleNamespace(Client=client))
        return before, after

    def read(href, tile, resampling):
        clear = np.full((64, 64), 4, dtype=np.uint8)
        return bands.get(href, clear) if href.endswith("/scl") else bands[href]

    def open_raster(href):
        opened.append(href)
        raise OSError("only the choice of scene matters here")

    enums = types.SimpleNamespace(Resampling=types.SimpleNamespace(nearest=0, bilinear=1))
    warp = types.SimpleNamespace(transform_bounds=None)
    monkeypatch.setitem(sys.modules, "rasterio", types.SimpleNamespace(open=open_raster, enums=enums, warp=warp))
    monkeypatch.setitem(sys.modules, "rasterio.enums", enums)
    monkeypatch.setitem(sys.modules, "rasterio.warp", warp)
    monkeypatch.setattr(bc, "_read_window", read)
    return types.SimpleNamespace(use=use, bands=bands, opened=opened)
