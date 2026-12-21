"""CPU ONNX Runtime inference engine for ClearGround (ResNet-18 EuroSAT 10 -> 7 fold)."""

from __future__ import annotations

import json
import os
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import numpy as np
import onnxruntime as ort

ModelName = Literal["fp32", "int8"]

# Exact training output index order from ml/train.py (do not reorder)
CLASSES_10: tuple[str, ...] = (
    "AnnualCrop",
    "Forest",
    "HerbaceousVegetation",
    "Highway",
    "Industrial",
    "Pasture",
    "PermanentCrop",
    "Residential",
    "River",
    "SeaLake",
)

# Frozen API Contract v1 land-cover classes (exact display strings)
CLASSES: tuple[str, ...] = (
    "Residential",
    "Industrial",
    "Highway",
    "Annual Crop",
    "Pasture",
    "Forest",
    "River",
)

# EuroSAT training has 10 classes, but the public API exposes 7 merged land-cover categories.
FOLD_MAP: dict[str, str] = {
    "Residential": "Residential",
    "Industrial": "Industrial",
    "Highway": "Highway",
    "AnnualCrop": "Annual Crop",
    "PermanentCrop": "Annual Crop",
    "Pasture": "Pasture",
    "HerbaceousVegetation": "Pasture",
    "Forest": "Forest",
    "River": "River",
    "SeaLake": "River",
}

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 3, 1, 1)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 3, 1, 1)

# The primary filename is preferred; the legacy filename keeps existing installations compatible.
MODEL_FILENAMES: dict[ModelName, tuple[str, ...]] = {
    "fp32": ("model_fp32.onnx", "fp32.onnx"),
    "int8": ("model_int8.onnx", "int8.onnx"),
}

_DEFAULT_ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
# Cache by model variant and resolved artifact path so different deployments can coexist safely.
_SESSIONS: dict[tuple[ModelName, str], ort.InferenceSession] = {}
_SESSION_LOCK = threading.Lock()


def _build_fold_matrix() -> np.ndarray:
    c7_to_idx = {name: i for i, name in enumerate(CLASSES)}
    mat = np.zeros((len(CLASSES_10), len(CLASSES)), dtype=np.float32)
    for i10, name10 in enumerate(CLASSES_10):
        mat[i10, c7_to_idx[FOLD_MAP[name10]]] = 1.0
    return mat


_FOLD_MATRIX: np.ndarray = _build_fold_matrix()


class ModelError(RuntimeError):
    """Raised when an ONNX model cannot be loaded or executed (maps to HTTP 500 MODEL_ERROR)."""

    code = "MODEL_ERROR"


@dataclass
class ClassifyResult:
    labels: list[str]
    confidences: np.ndarray  # float32 [N]
    probs: np.ndarray        # float32 [N, 7] in CLASSES order
    model: ModelName
    n_tiles: int
    batch_size: int
    total_ms: float          # ORT session.run time only (normalization excluded)
    per_tile_ms: float


def get_artifacts_dir() -> Path:
    env_dir = os.getenv("ML_ARTIFACTS_DIR")
    return Path(env_dir) if env_dir else _DEFAULT_ARTIFACTS_DIR


def resolve_benchmarks_path() -> Path:
    """Look in ML_ARTIFACTS_DIR first, then fall back to repo ml/artifacts/benchmarks.json."""
    primary = get_artifacts_dir() / "benchmarks.json"
    if primary.is_file():
        return primary
    fallback = _DEFAULT_ARTIFACTS_DIR / "benchmarks.json"
    if fallback.is_file():
        return fallback
    raise ModelError(f"Missing benchmark stats file: {primary}")


def resolve_model_path(model: ModelName) -> Path:
    if model not in MODEL_FILENAMES:
        raise ModelError(f"Unsupported model '{model}'. Expected 'fp32' or 'int8'.")

    artifacts_dir = get_artifacts_dir()
    for fname in MODEL_FILENAMES[model]:
        candidate = artifacts_dir / fname
        if candidate.is_file():
            return candidate

    expected = " or ".join(MODEL_FILENAMES[model])
    raise ModelError(
        f"ONNX model for '{model}' not found in {artifacts_dir} (expected {expected}). "
        "Download assets from GitHub release 'ml-v1-onnx' into ml/artifacts/."
    )


def _get_session(model: ModelName) -> ort.InferenceSession:
    model_path = resolve_model_path(model)
    cache_key = (model, str(model_path.resolve()))
    session = _SESSIONS.get(cache_key)
    if session is not None:
        return session

    # The lock prevents duplicate ORT sessions when the API receives concurrent first requests.
    with _SESSION_LOCK:
        session = _SESSIONS.get(cache_key)
        if session is not None:
            return session

        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

        threads_env = os.getenv("ML_INTRA_OP_THREADS")
        opts.intra_op_num_threads = int(threads_env) if threads_env else (os.cpu_count() or 1)
        opts.inter_op_num_threads = 1
        opts.add_session_config_entry("session.intra_op.allow_spinning", "0")

        try:
            session = ort.InferenceSession(
                str(model_path),
                sess_options=opts,
                providers=["CPUExecutionProvider"],
            )
        except Exception as exc:
            raise ModelError(f"Failed to initialize ONNX session for '{model}': {exc}") from exc

        _SESSIONS[cache_key] = session
        return session


def preprocess_tiles(tiles_rgb: np.ndarray) -> np.ndarray:
    """Convert uint8 [N, 64, 64, 3] RGB tiles to ImageNet-normalized float32 [N, 3, 64, 64]."""
    arr = np.asarray(tiles_rgb)
    if arr.ndim != 4 or arr.shape[1:] != (64, 64, 3):
        raise ValueError(f"Expected tiles_rgb with shape (N, 64, 64, 3), got {arr.shape}.")

    if arr.shape[0] == 0:
        return np.empty((0, 3, 64, 64), dtype=np.float32)

    x = arr.astype(np.float32, copy=False)
    # Integer pixels use the 0-255 convention; already-scaled floats remain in 0-1 range.
    if np.issubdtype(arr.dtype, np.integer) or float(np.nanmax(x)) > 1.5:
        x = x / 255.0

    # ONNX ResNet-18 expects NCHW layout and ImageNet normalization.
    x = np.transpose(x, (0, 3, 1, 2))
    x = (x - IMAGENET_MEAN) / IMAGENET_STD
    return np.ascontiguousarray(x, dtype=np.float32)


def _softmax(logits: np.ndarray) -> np.ndarray:
    # Subtracting the row maximum keeps the exponential calculation numerically stable.
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


def classify_tiles(
    tiles_rgb: np.ndarray,
    model: ModelName = "int8",
    batch_size: int = 64,
) -> ClassifyResult:
    """Classify a batch of 64x64 RGB tiles on CPU using FP32 or static INT8 ResNet-18."""
    if model not in MODEL_FILENAMES:
        raise ModelError(f"Unsupported model '{model}'. Expected 'fp32' or 'int8'.")
    if batch_size < 1:
        raise ValueError("batch_size must be >= 1.")

    arr = np.asarray(tiles_rgb)
    if arr.ndim != 4 or arr.shape[1:] != (64, 64, 3):
        raise ValueError(f"Expected tiles_rgb with shape (N, 64, 64, 3), got {arr.shape}.")

    n_tiles = int(arr.shape[0])
    if n_tiles == 0:
        # Return the same structured result with empty arrays instead of loading an ONNX session.
        return ClassifyResult(
            labels=[],
            confidences=np.empty((0,), dtype=np.float32),
            probs=np.empty((0, len(CLASSES)), dtype=np.float32),
            model=model,
            n_tiles=0,
            batch_size=batch_size,
            total_ms=0.0,
            per_tile_ms=0.0,
        )

    session = _get_session(model)
    input_name = session.get_inputs()[0].name
    output_name = session.get_outputs()[0].name

    inputs = preprocess_tiles(arr)
    logit_chunks: list[np.ndarray] = []
    total_sec = 0.0

    try:
        # Chunk large requests to bound memory usage and avoid changing batch-size behavior.
        for start in range(0, n_tiles, batch_size):
            batch = inputs[start : start + batch_size]
            t0 = time.perf_counter()
            out = session.run([output_name], {input_name: batch})[0]
            total_sec += time.perf_counter() - t0
            logit_chunks.append(np.asarray(out, dtype=np.float32))
    except Exception as exc:
        raise ModelError(f"ONNX inference failed for '{model}': {exc}") from exc

    logits10 = np.concatenate(logit_chunks, axis=0)
    probs10 = _softmax(logits10)
    # Matrix multiplication folds EuroSAT's 10 classes into the public 7-class API contract.
    probs7 = (probs10 @ _FOLD_MATRIX).astype(np.float32, copy=False)

    # Each row's largest seven-class probability determines both label and confidence.
    top_idx = np.argmax(probs7, axis=1)
    confidences = probs7[np.arange(n_tiles), top_idx].astype(np.float32, copy=False)
    labels = [CLASSES[int(i)] for i in top_idx]

    raw_total_ms = total_sec * 1000.0
    total_ms = round(raw_total_ms, 3)
    per_tile_ms = round(raw_total_ms / n_tiles, 4)

    return ClassifyResult(
        labels=labels,
        confidences=confidences,
        probs=probs7,
        model=model,
        n_tiles=n_tiles,
        batch_size=batch_size,
        total_ms=total_ms,
        per_tile_ms=per_tile_ms,
    )


def warmup(models: tuple[ModelName, ...] = ("fp32", "int8"), batch_size: int = 64) -> dict[str, bool]:
    """Preload cached ONNX sessions and warm up CPU buffers at the live batch size."""
    status: dict[str, bool] = {}
    dummy = np.zeros((batch_size, 64, 64, 3), dtype=np.uint8)
    for model in models:
        try:
            classify_tiles(dummy, model=model, batch_size=batch_size)
            status[model] = True
        except ModelError:
            status[model] = False
    return status


def get_model_stats() -> dict:
    """Return static FP32/INT8 benchmark & accuracy stats matching API Contract v1."""
    bench_path = resolve_benchmarks_path()
    try:
        raw = json.loads(bench_path.read_text(encoding="utf-8"))

        def _model_block(name: ModelName) -> dict:
            entry = raw[name]
            return {
                "size_mb": float(entry["size_mb"]),
                "p50_ms_per_tile": float(entry["p50_ms_per_tile"]),
                "p50_ms_batch64": float(entry["p50_ms_batch64"]),
                "top1_acc": float(entry["top1_acc"]),
            }

        return {
            "fp32": _model_block("fp32"),
            "int8": _model_block("int8"),
            "speedup_x": float(raw["speedup_x"]),
            "size_reduction_pct": float(raw["size_reduction_pct"]),
            "hardware": dict(raw.get("hardware", {})),
        }
    except (OSError, json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
        raise ModelError(f"Invalid benchmark stats file {bench_path}: {exc}") from exc
