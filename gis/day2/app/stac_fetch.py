from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

STAC_URL = "https://earth-search.aws.element84.com/v1"
COLLECTION_ID = "sentinel-2-c1-l2a"
REQUIRED_ASSETS = ("scl", "blue", "green", "red", "nir")


@dataclass(frozen=True)
class SceneReceipt:
    collection: str
    item_id: str | None
    datetime: str | None
    cloud_cover_pct: float | None
    source: str  # "stac_live" | "cache_hit" | "fallback_mock"


def cache_key_for_model(precision: str, scene_id: str, tile_id: str = "full") -> str:
    """Aisla llaves de caché entre fp32 e int8 para no mezclar salidas."""
    norm = precision.strip().lower()
    if norm not in {"fp32", "int8"}:
        raise ValueError(f"Unsupported precision: {precision}")
    return f"contract-v1:{norm}:{scene_id}:{tile_id}"


def search_scene_with_fallback(
    bbox: tuple[float, float, float, float],
    datetime_range: str,
    search_fn: Callable[[str, str, tuple[float, float, float, float], str], dict[str, Any]],
    cached_fallback: dict[str, Any] | None = None,
) -> tuple[dict[str, Any] | None, SceneReceipt]:
    try:
        item = search_fn(STAC_URL, COLLECTION_ID, bbox, datetime_range)
        props = item.get("properties", {})
        return item, SceneReceipt(
            collection=COLLECTION_ID,
            item_id=item.get("id"),
            datetime=props.get("datetime"),
            cloud_cover_pct=props.get("eo:cloud_cover"),
            source="stac_live",
        )
    except Exception:
        if cached_fallback is not None:
            props = cached_fallback.get("properties", {})
            return cached_fallback, SceneReceipt(
                collection=COLLECTION_ID,
                item_id=cached_fallback.get("id"),
                datetime=props.get("datetime"),
                cloud_cover_pct=props.get("eo:cloud_cover"),
                source="cache_hit",
            )
        return None, SceneReceipt(
            collection=COLLECTION_ID,
            item_id=None,
            datetime=None,
            cloud_cover_pct=None,
            source="fallback_mock",
        )
