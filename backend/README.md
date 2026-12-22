# ClearGround backend

FastAPI service for the ClearGround dashboard. Serves `/health`, `/presets`,
`/predict`, and `/chat` as defined in `../contract/API_CONTRACT.md`.

## Run locally

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
MOCK_MODE=1 uvicorn app.main:app --reload --port 8000
```

Then open http://localhost:8000/docs or try:

```bash
curl localhost:8000/health
curl localhost:8000/presets
curl -X POST localhost:8000/predict -H 'content-type: application/json' \
  -d '{"preset_id": "thessaly_flood_2023", "model": "int8"}'
```

Mock mode is the default for now. Live GIS and ONNX inference land behind
`MOCK_MODE=0` once the model files are in the repo.

## Live mode

Download both ONNX files from the `ml-v1-onnx` release into `ml/artifacts/`,
make sure `data/cache/<preset_id>/` exists, set `MOCK_MODE=0` in `.env`,
then `docker compose up -d --build`. Models and the GIS cache are mounted,
not baked into the image.
