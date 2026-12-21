from __future__ import annotations

import numpy as np

# 0: NO_DATA, 1: SATURATED_DEFECTIVE, 2: DARK_AREA_PIXELS,
# 3: CLOUD_SHADOWS, 8: CLOUD_MEDIUM_PROB, 9: CLOUD_HIGH_PROB,
# 10: THIN_CIRRUS, 11: SNOW_ICE
DEFAULT_MASKED_SCL_CLASSES: tuple[int, ...] = (0, 1, 2, 3, 8, 9, 10, 11)


def _safe_ratio(numerator: np.ndarray, denominator: np.ndarray) -> np.ndarray:
    num = np.asarray(numerator, dtype=np.float32)
    den = np.asarray(denominator, dtype=np.float32)
    out = np.full(np.broadcast_shapes(num.shape, den.shape), np.nan, dtype=np.float32)
    valid = np.isfinite(num) & np.isfinite(den) & (np.abs(den) > 1e-6)
    out[valid] = num[valid] / den[valid]
    return out


def compute_mndwi(green: np.ndarray, swir1: np.ndarray) -> np.ndarray:
    """Modified Normalized Difference Water Index (inundaciones)."""
    return _safe_ratio(green - swir1, green + swir1)


def compute_dndvi(
    nir_pre: np.ndarray,
    red_pre: np.ndarray,
    nir_post: np.ndarray,
    red_post: np.ndarray,
) -> np.ndarray:
    """Delta NDVI (pérdida de vegetación)."""
    ndvi_pre = _safe_ratio(nir_pre - red_pre, nir_pre + red_pre)
    ndvi_post = _safe_ratio(nir_post - red_post, nir_post + red_post)
    return ndvi_pre - ndvi_post


def compute_dnbr(
    nir_pre: np.ndarray,
    swir2_pre: np.ndarray,
    nir_post: np.ndarray,
    swir2_post: np.ndarray,
) -> np.ndarray:
    """Delta NBR (severidad de quemadura)."""
    nbr_pre = _safe_ratio(nir_pre - swir2_pre, nir_pre + swir2_pre)
    nbr_post = _safe_ratio(nir_post - swir2_post, nir_post + swir2_post)
    return nbr_pre - nbr_post


def build_valid_mask(
    scl: np.ndarray,
    masked_classes: tuple[int, ...] = DEFAULT_MASKED_SCL_CLASSES,
) -> np.ndarray:
    scl_arr = np.asarray(scl)
    is_masked = np.isin(scl_arr, masked_classes)
    return ~is_masked


def summarize_damage(
    damage_candidate: np.ndarray,
    scl: np.ndarray,
    pixel_area_km2: float,
    masked_classes: tuple[int, ...] = DEFAULT_MASKED_SCL_CLASSES,
) -> dict[str, float | int]:
    candidate = np.asarray(damage_candidate, dtype=bool)
    scl_arr = np.asarray(scl)
    if candidate.shape != scl_arr.shape:
        raise ValueError(f"Shape mismatch: candidate {candidate.shape} vs scl {scl_arr.shape}")
    if pixel_area_km2 < 0:
        raise ValueError("pixel_area_km2 must be non-negative.")

    valid_mask = build_valid_mask(scl_arr, masked_classes=masked_classes)
    masked_mask = ~valid_mask
    confirmed_damage = candidate & valid_mask

    total_pixels = int(candidate.size)
    masked_pixels = int(np.count_nonzero(masked_mask))
    confirmed_pixels = int(np.count_nonzero(confirmed_damage))

    return {
        "total_pixels": total_pixels,
        "masked_pixels": masked_pixels,
        "confirmed_damage_pixels": confirmed_pixels,
        "cloud_or_masked_pct": round((masked_pixels / total_pixels) * 100.0, 2) if total_pixels else 0.0,
        "confirmed_damage_km2": round(confirmed_pixels * pixel_area_km2, 6),
    }
