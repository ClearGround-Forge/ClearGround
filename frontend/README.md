# ClearGround frontend

Landing page and dashboard, built with React, Tailwind CSS v4 and Vite.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173 (landing page) or
http://localhost:5173/dashboard.html (dashboard).
If the development server is already running, another `npm run dev` reports
that it is running instead of starting a second server.

`npm run build` writes the production site to `dist/`, and `npm run preview` serves it.

## Dashboard API

The dashboard uses Darul’s backend at `https://api.daerul.tech`. Set
`VITE_API_URL` in `frontend/.env.local` to point Vite at a different
contract-compatible backend. Restart the dev server or rebuild after changing it.

The Models page runs fresh inference for the selected event whenever you switch
between FP32 and INT8. Chat uses the selected prediction’s preset and model and
shows when the backend replies with Gemini.
