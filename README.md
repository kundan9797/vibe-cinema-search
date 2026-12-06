# VIBE — Semantic Cinema & Series Discovery

A full-stack semantic movie and TV series recommendation engine powered by dense vector embeddings (`BAAI/bge-small-en-v1.5`), negative-vector steering, TMDB catalog sync (1995–2026), and an editorial React interface featuring a 3D curved perspective poster showcase.

## Highlights

- **Semantic Vibe Search (`< 50 ms`)**: Search **6,937 titles** (**6,006 movies** + **931 TV series** spanning **1995–2026**) by atmosphere, pacing, or premise instead of rigid genre tags.
- **Negative Vector Steering**: Steer results away from unwanted tropes (e.g., *"time-loop sci-fi"* minus *"alien war explosions"*) using weighted embedding subtraction (`query - 0.45 * exclude`).
- **Movies & Series Filters**: Filter dynamically by format (`All`, `Movies`, `TV Series`), cinema origin, and release era (`2024–2026 Latest`, `2020+`, `2018+`, etc.).
- **3D Perspective Showcase & Waveform Scrubber**: Interactive 5-card curved 3D poster stage with drag/keyboard navigation, Film Dossier modal, `"More like this vibe"` vector similarity, `Cmd/Ctrl+K` quick spotlight search, and persistent `localStorage` Watchlist.
- **TMDB 2026 Catalog Sync**: Includes `sync_tmdb_2026.py` to pull recent and upcoming films & series through 2026 with pre-cached TMDB posters and ratings.

## Tech Stack

- **Frontend**: React 19, Vite, custom 3D CSS perspective stage & editorial design system
- **Backend**: FastAPI, Uvicorn, NumPy, FastEmbed (`BAAI/bge-small-en-v1.5` 384-d unit-normalized embeddings), HTTPX
- **Data & Posters**: Wikipedia Plot Index + TMDB API v3

## Local Setup

### 1. Backend (FastAPI)

```bash
python -m venv venv
# Windows
venv\Scripts\activate
# macOS/Linux
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Add your TMDB_READ_TOKEN inside .env

uvicorn api:app --reload --port 8000
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### 3. Refresh 2026 Movies & Series (Optional)

```bash
python sync_tmdb_2026.py
```

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service status, indexed title count, and cached poster count |
| `GET` | `/filters` | Available cinema origins, format counts, and min/max years |
| `GET` | `/featured` | Curated 1995–2026 movies and series for the 3D showcase |
| `POST` | `/search` | Semantic vibe search with optional `exclude`, `media_type`, `origin`, `min_year` |
| `GET` | `/similar/{id}` | Nearest-neighbor semantic recommendations for a title |
| `GET` | `/surprise` | Randomized curated mood recommendation query |

## Deployment

### Option A: Full-Stack on Vercel (`Dockerfile.vercel`)

Vercel automatically detects `Dockerfile.vercel` at the repository root and deploys both the built React frontend and the FastAPI + FastEmbed backend together on Fluid Compute (2 GB RAM on Hobby):

1. Push this repository to GitHub.
2. Import the repository in Vercel (Framework Preset: **Other** / automatic `Dockerfile.vercel` detection).
3. Add `TMDB_READ_TOKEN` under **Project Settings → Environment Variables**.

### Option B: Single-Container on Hugging Face Spaces / Railway (`Dockerfile`)

The included `Dockerfile` builds `frontend/dist`, pre-caches the `BAAI/bge-small-en-v1.5` ONNX model (~612 MB runtime RAM), and serves both the React app and FastAPI backend on port `7860` (`16 GB RAM` free on Hugging Face Spaces Docker SDK). Add `TMDB_READ_TOKEN` as a Space Secret.

### Option C: Split Deployment (Vercel Frontend + Docker Backend)

1. Deploy the Docker backend on Hugging Face Spaces, Railway, or Render (1 GB+ RAM recommended).
2. Deploy `frontend/` to **Vercel** (Root Directory: `frontend`) and set environment variable:
   ```
   VITE_API_BASE=https://your-backend-url
   ```
