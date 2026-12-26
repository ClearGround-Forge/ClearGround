# ClearGround

ClearGround turns pre- and post-disaster satellite imagery into a prioritized
view of affected infrastructure and land cover. It includes a React landing
page and dashboard, plus a FastAPI service for flood and wildfire presets.

The dashboard defaults to the hosted API for live model inference and chat.
The local FastAPI service defaults to deterministic mock data.

- **Live dashboard:** https://clearground-forge.github.io/clearground-live/dashboard.html
- **Live API health:** https://api.daerul.tech/health


## Features

- Flood and wildfire scenario presets
- Tile grids sized by the prediction response
- Affected, clear, and cloud-masked tile states
- Residential, industrial, highway, crop, pasture, forest, and river land-cover
  labels
- High, medium, low, and informational priority triage
- FP32/INT8 model benchmarking metadata
- A grounded chat endpoint that summarizes the selected preset
- Responsive React landing page and dashboard UI

## Project structure

```text
ClearGround/
├── backend/          # FastAPI application and Docker        configuration 
├── frontend/         # React, Tailwind CSS, and Vite application
├── ml/               # ResNet-18 ONNX FP32/INT8 inference and QA
├── gis/              # Sentinel-2 STAC flood and wildfire pipeline
├── data/             # Precomputed 20x20 real-STAC preset caches
├── contract/         # Versioned API contract and example responses
├── tests/            # Unit, contract, and cache parity tests
├── BENCHMARK_LOG.md  # Canonical Azure VM CPU latency benchmarks
├── .env.example      # Environment variables used by the backend
├── CONTRIBUTING.md   # Team branch and pull request workflow
└── README.md
```

## Tech stack

- **Frontend:** React 19, Tailwind CSS 4, Vite
- **Backend:** Python 3.12, FastAPI, Uvicorn
- **ML inference:** PyTorch (ResNet-18 EuroSAT 10 → 7 fold), ONNX Runtime CPU (FP32 & static INT8)
- **GIS & imagery:** Sentinel-2 L2A STAC COGs, MNDWI flood & dNBR wildfire spectral indices
- **API contract:** JSON/GeoJSON documented in `contract/API_CONTRACT.md`
- **Container:** Docker

## Quick start

### 1. Start the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
MOCK_MODE=1 uvicorn app.main:app --reload --port 8000
```

The API is available at `http://localhost:8000`. Interactive Swagger
documentation is at `http://localhost:8000/docs`.

### 2. Start the frontend

In a second terminal:

```bash
npm --prefix frontend install
npm run dev
```

- Landing page: `http://localhost:5173`
- Dashboard: `http://localhost:5173/dashboard.html`

To use the local API, set `VITE_API_URL=http://localhost:8000` in
`frontend/.env.local` before starting Vite. The hosted API needs no local backend.

## Environment variables

Copy `.env.example` to `.env` and adjust the values as needed:

| Variable | Default | Description |
| --- | --- | --- |
| `MOCK_MODE` | `1` | Use deterministic mock predictions when enabled |
| `GEMINI_API_KEY` | empty | Gemini API key for live grounded chat (falls back safely if unset)|
| `VERSION` | `dev` | Version returned by `/health` |

Never commit `.env` or API keys.

## API overview

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/health` | `GET` | Service status, version, mode, and model availability |
| `/presets` | `GET` | Available flood and wildfire scenarios |
| `/predict` | `POST` | Tile-level prediction data, summary, receipt, and benchmark metadata |
| `/chat` | `POST` | Grounded preset summary and triage response |

Example requests:

```bash
curl http://localhost:8000/health
curl http://localhost:8000/presets

curl -X POST http://localhost:8000/predict \
  -H "Content-Type: application/json" \
  -d '{"preset_id":"thessaly_flood_2023","model":"int8"}'

curl -X POST http://localhost:8000/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message":"What should we dispatch first?",
    "preset_id":"thessaly_flood_2023",
    "model":"int8",
    "history":[]
  }'
```

The complete request and response contract, error format, formulas, and
canonical rules are in [`contract/API_CONTRACT.md`](contract/API_CONTRACT.md).

## Frontend build

```bash
cd frontend
npm run build
npm run preview
```

Vite writes the production site to `frontend/dist/`.

## Backend Docker image

```bash
cd backend
docker build -t clearground-backend .
docker run --rm -p 8000:8000 -e MOCK_MODE=1 clearground-backend
```

## Development

- [Backend setup](backend/README.md)
- [Frontend setup](frontend/README.md)
- [ML module & quantization audit](ml/README.md)
- [Benchmark log](BENCHMARK_LOG.md)
- [Contribution workflow](CONTRIBUTING.md)
- [API contract](contract/API_CONTRACT.md)
