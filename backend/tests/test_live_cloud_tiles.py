import json

import numpy as np
import pytest

from app import live, mock
from ml import inference


@pytest.fixture
def classified(monkeypatch, tmp_path):
    """Four tiles whose pixels hold their own index. The classifier labels them by that index."""
    preset = mock.PRESETS[0]
    folder = tmp_path / preset["id"]
    folder.mkdir()
    monkeypatch.setenv("GIS_CACHE_DIR", str(tmp_path))
    np.savez(folder / "tiles_rgb.npz",
             tiles_rgb=np.arange(4, dtype=np.uint8).reshape(4, 1, 1, 1) * np.ones((1, 64, 64, 3), dtype=np.uint8))
    seen = []

    def fake_classify(tiles, model="int8", batch_size=64):
        ids = [int(t[0, 0, 0]) for t in tiles]
        seen.extend(ids)
        n = len(ids)
        return inference.ClassifyResult(
            labels=[inference.CLASSES[i] for i in ids], confidences=np.full(n, 0.9, dtype=np.float32),
            probs=np.zeros((n, 7), dtype=np.float32), model=model, n_tiles=n, batch_size=batch_size,
            total_ms=float(n), per_tile_ms=1.0 if n else 0.0)

    monkeypatch.setattr(inference, "classify_tiles", fake_classify)

    def run(valid_fractions):
        features = [{"type": "Feature", "geometry": {"type": "Polygon", "coordinates": []},
                     "properties": {"tile_id": str(i), "valid_fraction": v, "hazard_fraction": 0.5}}
                    for i, v in enumerate(valid_fractions)]
        (folder / "gis_result.json").write_text(json.dumps({"geojson": {"features": features}}))
        return live.predict(preset, "int8"), seen

    return run


def test_cloud_tiles_are_not_classified(classified):
    body, seen = classified([1.0, 0.2, 1.0, 1.0])
    assert seen == [0, 2, 3]
    assert body["benchmarks"]["live"]["n_tiles"] == 3
    assert body["benchmarks"]["live"]["per_tile_ms"] == 1.0
    # the tiles after the cloud keep their own labels
    covers = [f["properties"]["land_cover"] for f in body["geojson"]["features"]]
    assert covers == [inference.CLASSES[0], None, inference.CLASSES[2], inference.CLASSES[3]]


def test_every_tile_under_cloud(classified):
    body, seen = classified([0.2, 0.2, 0.2, 0.2])
    assert seen == []
    assert body["benchmarks"]["live"]["n_tiles"] == 0
    assert body["benchmarks"]["live"]["per_tile_ms"] == 0.0
