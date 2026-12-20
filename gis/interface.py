"""GIS interface contract for ClearGround.

Stubs only. Functions marked STUB return sample data; functions marked
NOT_IMPLEMENTED raise NotImplementedError until the real GIS code lands.
Signatures are the contract: do not change them without team approval.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Optional

PRESETS_PATH = Path(__file__).resolve().parent.parent / "data" / "samples" / "presets.json"


@dataclass(frozen=True)
class BBox:
    """Geographic bounding box in WGS84 degrees."""

    min_lon: float
    min_lat: float
    max_lon: float
    max_lat: float

    def as_list(self) -> list[float]:
        """Return [min_lon, min_lat, max_lon, max_lat] (GeoJSON order)."""
        return [self.min_lon, self.min_lat, self.max_lon, self.max_lat]


@dataclass(frozen=True)
class SceneRef:
    """Reference to one satellite scene (e.g. a Sentinel-2 L2A product)."""

    scene_id: str
    sensor: str                      # e.g. "Sentinel-2B"
    acquired: date
    cloud_cover_pct: Optional[float]  # None if unknown; 0-100 otherwise


@dataclass
class FloodExtent:
    """Result of a flood-extent computation."""

    preset_id: str
    area_km2: float
    geojson: dict                    # FeatureCollection of flooded polygons
    pre_scene: Optional[SceneRef] = None
    post_scene: Optional[SceneRef] = None
    notes: list[str] = field(default_factory=list)


def list_presets() -> list[dict]:
    """Return all disaster presets from data/samples/presets.json.

    STUB: reads the real presets file (no network). Returns [] if missing.
    """
    if not PRESETS_PATH.exists():
        return []
    data = json.loads(PRESETS_PATH.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        presets = data.get("presets", [])
        return presets if isinstance(presets, list) else []
    return data if isinstance(data, list) else []


def get_preset(preset_id: str) -> Optional[dict]:
    """Return one preset by id, or None if no preset matches.

    STUB: lookup over list_presets().
    """
    for preset in list_presets():
        if preset.get("id") == preset_id:
            return preset
    return None


def find_scenes(bbox: BBox, start: date, end: date,
                max_cloud_pct: float = 100.0) -> list[SceneRef]:
    """Find satellite scenes covering bbox between start and end.

    Args:
        bbox: area of interest.
        start, end: acquisition date range (inclusive).
        max_cloud_pct: drop scenes with cloud cover above this value.

    Returns:
        Matching scenes, sorted by acquisition date.

    NOT_IMPLEMENTED: real STAC query (pystac-client) comes later.
    """
    raise NotImplementedError("find_scenes: real STAC search not implemented yet")


def compute_flood_extent(preset_id: str) -> FloodExtent:
    """Compute flood extent for a preset from its pre/post scenes.

    Args:
        preset_id: id of an entry in presets.json.

    Returns:
        FloodExtent with area in km2 and a GeoJSON FeatureCollection.

    STUB: returns an empty extent so the API can be wired up.
    """
    if get_preset(preset_id) is None:
        raise KeyError(f"unknown preset: {preset_id}")
    return FloodExtent(
        preset_id=preset_id,
        area_km2=0.0,
        geojson={"type": "FeatureCollection", "features": []},
        notes=["stub: no real flood computation yet"],
    )
