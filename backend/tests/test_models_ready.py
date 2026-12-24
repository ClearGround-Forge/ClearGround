from app import live


def test_one_missing_model_does_not_hide_the_other(monkeypatch, tmp_path):
    (tmp_path / "model_int8.onnx").touch()
    monkeypatch.setenv("ML_ARTIFACTS_DIR", str(tmp_path))
    assert live.models_ready() == {"fp32": False, "int8": True}


def test_no_models(monkeypatch, tmp_path):
    monkeypatch.setenv("ML_ARTIFACTS_DIR", str(tmp_path))
    assert live.models_ready() == {"fp32": False, "int8": False}
