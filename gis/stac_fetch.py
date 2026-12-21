from __future__ import annotations

from dataclasses import dataclass
import json
import logging
from typing import Any, Callable

STAC_URL = "https://earth-search.aws.element84.com/v1"
COLLECTION_ID = "sentinel-2-c1-l2a"
REQUIRED_ASSETS = ("scl", "blue", "green", "red", "nir")

logger = logging.getLogger(__name__)

# Errores esperados en red/STAC/payload; se dejan pasar bugs de programación
# (p. ej. NameError, AttributeError o AssertionError) para que no queden mudos.
EXPECTED_STAC_ERRORS = (
    TimeoutError,
    ConnectionError,
    OSError,
    ValueError,
    KeyError,
    TypeError,
    json.JSONDecodeError,
)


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


def _receipt_from_item(item: dict[str, Any], source: str) -> SceneReceipt:
    props = item.get("properties") or {}
    return SceneReceipt(
        collection=COLLECTION_ID,
        item_id=item.get("id"),
        datetime=props.get("datetime"),
        cloud_cover_pct=props.get("eo:cloud_cover"),
        source=source,
    )


def search_scene_with_fallback(
    bbox: tuple[float, float, float, float],
    datetime_range: str,
    search_fn: Callable[[str, str, tuple[float, float, float, float], str], dict[str, Any]],
    cached_fallback: dict[str, Any] | None = None,
) -> tuple[dict[str, Any] | None, SceneReceipt]:
    try:
        item = search_fn(STAC_URL, COLLECTION_ID, bbox, datetime_range)
        return item, _receipt_from_item(item, "stac_live")
    except EXPECTED_STAC_ERRORS as exc:
        fallback_mode = "cache_hit" if cached_fallback is not None else "fallback_mock"
        logger.warning(
            "STAC live search failed (%s: %s); collection=%s bbox=%s datetime=%s fallback=%s",
            type(exc).__name__,
            exc,
            COLLECTION_ID,
            bbox,
            datetime_range,
            fallback_mode,
        )
        if cached_fallback is not None:
            return cached_fallback, _receipt_from_item(cached_fallback, "cache_hit")
        return None, SceneReceipt(
            collection=COLLECTION_ID,
            item_id=None,
            datetime=None,
            cloud_cover_pct=None,
            source="fallback_mock",
        )
