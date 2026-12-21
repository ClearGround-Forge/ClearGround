from __future__ import annotations

from dataclasses import dataclass
from rasterio.enums import Resampling


@dataclass(frozen=True)
class TileBox:
    row_off: int
    col_off: int
    height: int
    width: int


def resampling_for_layer(layer_name: str) -> Resampling:
    if layer_name.strip().lower() == "scl":
        return Resampling.nearest
    return Resampling.bilinear


def pixel_area_km2_from_utm(pixel_size_x_m: float, pixel_size_y_m: float) -> float:
    if pixel_size_x_m <= 0 or pixel_size_y_m <= 0:
        raise ValueError("UTM pixel sizes must be positive.")
    return (pixel_size_x_m * pixel_size_y_m) / 1_000_000.0


def generate_tiles(height: int, width: int, tile_size: int = 256) -> list[TileBox]:
    if height <= 0 or width <= 0 or tile_size <= 0:
        raise ValueError("Dimensions and tile_size must be positive.")
    tiles: list[TileBox] = []
    for r in range(0, height, tile_size):
        h = min(tile_size, height - r)
        for c in range(0, width, tile_size):
            w = min(tile_size, width - c)
            tiles.append(TileBox(row_off=r, col_off=c, height=h, width=w))
    return tiles


def validate_bbox_lon_lat(bbox: list[float] | tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    if len(bbox) != 4:
        raise ValueError("bbox must have 4 values: [min_lon, min_lat, max_lon, max_lat].")
    min_lon, min_lat, max_lon, max_lat = (float(x) for x in bbox)
    if not (-180.0 <= min_lon <= 180.0 and -180.0 <= max_lon <= 180.0):
        raise ValueError("Longitude out of range [-180, 180].")
    if not (-90.0 <= min_lat <= 90.0 and -90.0 <= max_lat <= 90.0):
        raise ValueError("Latitude out of range [-90, 90].")
    if min_lon >= max_lon or min_lat >= max_lat:
        raise ValueError("bbox min values must be strictly less than max values.")
    return (min_lon, min_lat, max_lon, max_lat)
