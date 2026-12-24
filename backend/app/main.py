import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import chat as chatmod
from . import live
from . import mock
from .ratelimit import RateLimitMiddleware

app = FastAPI(title="ClearGround")

app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://clearground-forge.github.io", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MOCK_MODE = os.getenv("MOCK_MODE", "1") == "1"


def error(status, code, message):
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message, "details": {}}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    return error(422, "VALIDATION_ERROR", "Missing or invalid request field")


@app.get("/health")
def health():
    models = {"fp32": True, "int8": True} if MOCK_MODE else live.models_ready()
    return {
        "status": "ok" if all(models.values()) else "degraded",
        "version": os.getenv("VERSION", "dev"),
        "mode": "mock" if MOCK_MODE else "live",
        "models": models,
    }


@app.get("/presets")
def presets():
    return {"presets": [mock.public_preset(p) for p in mock.PRESETS]}


class PredictRequest(BaseModel):
    preset_id: str
    model: str
    bbox: list[float] | None = None
    hazard: str | None = None
    before_date: str | None = None
    after_date: str | None = None


@app.post("/predict")
def predict(body: PredictRequest):
    if body.model not in ("fp32", "int8"):
        return error(422, "VALIDATION_ERROR", "model must be fp32 or int8")
    if body.bbox is not None:
        return error(422, "INVALID_BBOX", "custom bbox is not supported in v1")
    preset = mock.find_preset(body.preset_id)
    if preset is None:
        return error(404, "UNKNOWN_PRESET", "Preset not found")
    if body.hazard is not None and body.hazard != preset["hazard"]:
        return error(422, "VALIDATION_ERROR", "hazard does not match the preset")
    if MOCK_MODE:
        return mock.predict(preset, body.model)
    try:
        return live.predict(preset, body.model)
    except FileNotFoundError:
        return error(503, "UPSTREAM_UNAVAILABLE", "gis cache for this preset is missing")
    except Exception:
        return error(500, "MODEL_ERROR", "live inference failed")


class ChatTurn(BaseModel):
    role: str
    content: str = Field(max_length=1000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000, pattern=r"\S")
    preset_id: str
    model: str = "int8"
    history: list[ChatTurn] = Field(default=[], max_length=50)


@app.post("/chat")
def chat(body: ChatRequest):
    if body.model not in ("fp32", "int8"):
        return error(422, "VALIDATION_ERROR", "model must be fp32 or int8")
    body.history = body.history[-6:]
    for turn in body.history:
        if turn.role not in ("user", "assistant"):
            return error(422, "VALIDATION_ERROR", "history role must be user or assistant")
    preset = mock.find_preset(body.preset_id)
    if preset is None:
        return error(404, "UNKNOWN_PRESET", "Preset not found")

    try:
        result = mock.predict(preset, body.model) if MOCK_MODE else live.predict(preset, body.model)
    except Exception:
        return error(503, "UPSTREAM_UNAVAILABLE", "live inference is not available")
    reply = chatmod.gemini_reply(body.message, body.history, result["brief"], result["receipts"], result["benchmarks"])
    if reply:
        return {"reply": reply, "provider": "gemini", "grounded_on": preset["id"], "fallback": False}
    return {
        "reply": chatmod.deterministic_reply(result["brief"]),
        "provider": "deterministic",
        "grounded_on": preset["id"],
        "fallback": True,
    }
