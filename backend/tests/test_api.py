from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["mode"] == "mock"


def test_presets():
    body = client.get("/presets").json()
    ids = [p["id"] for p in body["presets"]]
    assert ids == ["thessaly_flood_2023", "palisades_wildfire_2025"]


def test_predict_mock():
    body = client.post(
        "/predict", json={"preset_id": "thessaly_flood_2023", "model": "int8"}
    ).json()
    features = body["geojson"]["features"]
    assert len(features) == body["grid"]["n_tiles"]
    assert body["warnings"] == ["MOCK DATA"]
    total = round(sum(f["properties"]["affected_km2"] for f in features), 4)
    assert total == body["summary"]["affected_km2"]
    lines = round(sum(line["affected_km2"] for line in body["brief"]["lines"]), 4)
    assert lines == body["brief"]["affected_km2"]


def test_predict_mock_row_zero_is_north():
    body = client.post(
        "/predict", json={"preset_id": "thessaly_flood_2023", "model": "int8"}
    ).json()
    _, south, _, north = body["bbox"]
    lats = {}
    for f in body["geojson"]["features"]:
        ring = f["geometry"]["coordinates"][0]
        lats[f["properties"]["row"]] = (min(p[1] for p in ring), max(p[1] for p in ring))
    assert lats[0][1] == north
    assert lats[body["grid"]["rows"] - 1][0] == south


def test_predict_unknown_preset():
    res = client.post("/predict", json={"preset_id": "nope", "model": "int8"})
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "UNKNOWN_PRESET"


def test_predict_custom_bbox_rejected():
    res = client.post(
        "/predict",
        json={"preset_id": "thessaly_flood_2023", "model": "int8", "bbox": [0, 0, 1, 1]},
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_BBOX"


def test_chat_mock():
    body = client.post(
        "/chat", json={"message": "what first?", "preset_id": "thessaly_flood_2023"}
    ).json()
    assert body["provider"] in ("gemini", "deterministic")
    assert body["grounded_on"] == "thessaly_flood_2023"


def test_chat_blank_message_rejected():
    res = client.post("/chat", json={"message": " \n ", "preset_id": "thessaly_flood_2023"})
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "VALIDATION_ERROR"


def test_rate_limit_chat():
    codes = [
        client.post("/chat", json={"message": "hi", "preset_id": "thessaly_flood_2023"}).status_code
        for _ in range(65)
    ]
    assert 429 in codes
