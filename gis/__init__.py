"""ClearGround GIS interface (stub).

Import this package from the backend and code against the signatures below.
Real implementations replace the stubs without changing the signatures.
"""

from .interface import (
    BBox,
    SceneRef,
    FloodExtent,
    get_preset,
    list_presets,
    find_scenes,
    compute_flood_extent,
)

__all__ = [
    "BBox",
    "SceneRef",
    "FloodExtent",
    "get_preset",
    "list_presets",
    "find_scenes",
    "compute_flood_extent",
]
