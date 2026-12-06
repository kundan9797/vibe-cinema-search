import asyncio
import json
import os
import random
import re
import time
from collections import Counter
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import numpy as np
from dotenv import load_dotenv
from fastembed import TextEmbedding
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

load_dotenv()

TMDB_TOKEN = os.getenv("TMDB_READ_TOKEN", "").strip()
POSTER_CACHE_FILE = Path("poster_cache.json")
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500"

state = {}


def load_poster_cache() -> dict:
    if POSTER_CACHE_FILE.exists():
        with open(POSTER_CACHE_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_poster_cache(cache: dict) -> None:
    try:
        with open(POSTER_CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False, indent=2)
    except OSError:
        # Container / serverless filesystems may be read-only outside /tmp
        pass


def load_index_into_state() -> None:
    state["vectors"] = np.load("movie_vectors.npy")
    with open("movies_meta.json", "r", encoding="utf-8") as f:
        state["movies"] = json.load(f)
    state["poster_cache"] = load_poster_cache()

    origin_counts = Counter(m["origin"] for m in state["movies"])
    state["origins"] = sorted(
        origin for origin, count in origin_counts.items() if count >= 10
    )
    years = [m["year"] for m in state["movies"]]
    state["min_year"] = min(years)
    state["max_year"] = max(years)
    state["movie_count"] = sum(
        1 for m in state["movies"] if m.get("media_type", "movie") == "movie"
    )
    state["series_count"] = sum(
        1 for m in state["movies"] if m.get("media_type") == "series"
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading movie vectors and embedding model...")
    load_index_into_state()
    state["model"] = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
    transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0")
    state["http"] = httpx.AsyncClient(transport=transport, timeout=8.0)

    if not TMDB_TOKEN:
        print("WARNING: TMDB_READ_TOKEN not found in .env — posters will be skipped.")
    else:
        print(f"TMDB enabled. Loaded {len(state['poster_cache'])} cached posters.")

    print(f"Server ready! Loaded {len(state['movies'])} movies.")
    yield
    await state["http"].aclose()
    state.clear()


app = FastAPI(title="Vibe Movie Search API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class SearchRequest(BaseModel):
    vibe: str = Field(..., min_length=2, description="Mood or plot vibe to search for")
    exclude: str = Field(default="", description="Optional vibe to steer away from")
    origin: str = Field(default="", description="Optional Origin/Ethnicity filter")
    media_type: str = Field(default="", description="Optional media type: movie, series, or empty for all")
    min_year: int | None = Field(default=None, description="Minimum release year")
    max_year: int | None = Field(default=None, description="Maximum release year")
    top_k: int = Field(default=9, ge=1, le=20)


def embed_one(text: str) -> np.ndarray:
    vec = np.array(list(state["model"].embed([text]))[0], dtype=np.float32)
    return vec / max(np.linalg.norm(vec), 1e-10)


def filter_movie_indices(
    origin: str = "",
    min_year: int | None = None,
    max_year: int | None = None,
    media_type: str = "",
) -> np.ndarray:
    origin_clean = origin.strip().lower()
    media_clean = media_type.strip().lower()
    valid = []
    for i, m in enumerate(state["movies"]):
        if media_clean and m.get("media_type", "movie").lower() != media_clean:
            continue
        if origin_clean and m["origin"].lower() != origin_clean:
            continue
        if min_year is not None and m["year"] < min_year:
            continue
        if max_year is not None and m["year"] > max_year:
            continue
        valid.append(i)
    return np.array(valid, dtype=np.int32)


def clean_title_for_search(title: str) -> str:
    # Fix Wikipedia dataset export artifacts like "Book of Esther, TheThe Book of Esther"
    cleaned = re.sub(r"^.*?,\s*(?:The|A|An)\s*(?=(?:The|A|An)\b)", "", title)
    return cleaned.strip() or title


async def fetch_poster_url(title: str, year: int, media_type: str = "movie") -> str | None:
    typed_key = f"{media_type}|{title}|{year}"
    if typed_key in state["poster_cache"]:
        return state["poster_cache"][typed_key]

    cache_key = f"{title}|{year}"
    if cache_key in state["poster_cache"]:
        return state["poster_cache"][cache_key]

    if not TMDB_TOKEN:
        return None

    headers = {
        "Authorization": f"Bearer {TMDB_TOKEN}",
        "accept": "application/json",
    }

    search_title = clean_title_for_search(title)
    endpoint = "tv" if media_type == "series" else "movie"
    year_param = "first_air_date_year" if media_type == "series" else "year"
    poster_url = None
    try:
        resp = await state["http"].get(
            f"https://api.themoviedb.org/3/search/{endpoint}",
            headers=headers,
            params={"query": search_title, year_param: year},
        )
        results = resp.json().get("results", []) if resp.status_code == 200 else []

        if not results:
            resp = await state["http"].get(
                f"https://api.themoviedb.org/3/search/{endpoint}",
                headers=headers,
                params={"query": search_title},
            )
            results = resp.json().get("results", []) if resp.status_code == 200 else []

        for item in results:
            if item.get("poster_path"):
                poster_url = f"{TMDB_IMAGE_BASE}{item['poster_path']}"
                break
    except httpx.HTTPError:
        return None

    state["poster_cache"][typed_key] = poster_url
    state["poster_cache"][cache_key] = poster_url
    return poster_url


async def attach_posters(movies_list: list[dict]) -> None:
    before_count = len(state["poster_cache"])
    urls = await asyncio.gather(
        *(
            fetch_poster_url(m["title"], m["year"], m.get("media_type", "movie"))
            for m in movies_list
        )
    )
    for movie, url in zip(movies_list, urls):
        movie["poster_url"] = url

    if len(state["poster_cache"]) > before_count:
        save_poster_cache(state["poster_cache"])


FRONTEND_DIST = Path("frontend/dist")


@app.get("/health")
def health_check():
    return {
        "status": "running",
        "movies_indexed": len(state["movies"]),
        "movie_count": state["movie_count"],
        "series_count": state["series_count"],
        "cached_posters": len(state["poster_cache"]),
    }


@app.get("/")
def root():
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return health_check()


@app.get("/filters")
def get_filters():
    return {
        "total_movies": len(state["movies"]),
        "movie_count": state["movie_count"],
        "series_count": state["series_count"],
        "origins": state["origins"],
        "min_year": state["min_year"],
        "max_year": state["max_year"],
    }


@app.post("/search")
async def search_movies(req: SearchRequest):
    start = time.perf_counter()

    valid_idx = filter_movie_indices(
        req.origin, req.min_year, req.max_year, req.media_type
    )
    if len(valid_idx) == 0:
        return {
            "vibe": req.vibe,
            "exclude": req.exclude,
            "searched_count": 0,
            "search_time_ms": round((time.perf_counter() - start) * 1000, 1),
            "results": [],
        }

    query_vec = embed_one(req.vibe)
    if req.exclude.strip():
        neg_vec = embed_one(req.exclude)
        query_vec = query_vec - 0.45 * neg_vec
        query_vec = query_vec / max(np.linalg.norm(query_vec), 1e-10)

    # Score only the filtered subset of vectors
    subset_scores = state["vectors"][valid_idx] @ query_vec
    top_local = np.argsort(subset_scores)[::-1][: req.top_k]

    results = []
    for pos in top_local:
        movie_idx = int(valid_idx[pos])
        movie = state["movies"][movie_idx]
        results.append({
            "id": movie_idx,
            "match_percent": round(float(subset_scores[pos]) * 100, 1),
            **movie,
        })

    elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
    await attach_posters(results)

    return {
        "vibe": req.vibe,
        "exclude": req.exclude,
        "searched_count": int(len(valid_idx)),
        "search_time_ms": elapsed_ms,
        "results": results,
    }


@app.get("/similar/{movie_id}")
async def similar_movies(movie_id: int, top_k: int = 9):
    if movie_id < 0 or movie_id >= len(state["movies"]):
        raise HTTPException(status_code=404, detail="Movie not found")

    top_k = max(1, min(top_k, 20))
    start = time.perf_counter()

    target_vec = state["vectors"][movie_id]
    scores = state["vectors"] @ target_vec
    scores[movie_id] = -1.0

    top_indices = np.argsort(scores)[::-1][:top_k]
    results = []
    for idx in top_indices:
        movie = state["movies"][int(idx)]
        results.append({
            "id": int(idx),
            "match_percent": round(float(scores[idx]) * 100, 1),
            **movie,
        })

    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    await attach_posters(results)

    source = state["movies"][movie_id]
    return {
        "source_movie": {"id": movie_id, **source},
        "search_time_ms": elapsed_ms,
        "results": results,
    }


FEATURED_CURATED = [
    ("Dune: Part Two", 2024, "MYTHIC SCI-FI EPIC"),
    ("Severance", 2022, "DYSTOPIAN WORKPLACE SERIES"),
    ("Blade Runner 2049", 2017, "NEON NEO-NOIR"),
    ("Oppenheimer", 2023, "ATOMIC BIOGRAPHY"),
    ("Shōgun", 2024, "FEUDAL EPIC SERIES"),
    ("The Bear", 2022, "CULINARY PRESSURE SERIES"),
    ("Everything Everywhere All at Once", 2022, "MULTIVERSE ABSURDISM"),
    ("Arcane", 2021, "ANIMATED STEAMPUNK SERIES"),
    ("Inception", 2010, "DREAM ARCHITECTURE"),
    ("Fallout", 2024, "RETRO-FUTURE SERIES"),
    ("Drive", 2011, "SYNTHWAVE THRILLER"),
    ("Spirited Away", 2001, "MYTHIC ANIME"),
    ("Adolescence", 2025, "CRIME DRAMA SERIES"),
    ("The Odyssey", 2026, "2026 MYTHIC EPIC"),
]


@app.get("/featured")
async def get_featured():
    """Return curated showcase films and series with posters for the hero 3D carousel."""
    lookup_title = {}
    for idx, m in enumerate(state["movies"]):
        lookup_title[(m["title"], m["year"])] = idx
        lookup_title.setdefault(m["title"].lower(), idx)

    featured = []
    for title, year, mood_tag in FEATURED_CURATED:
        idx = lookup_title.get((title, year))
        if idx is None:
            idx = lookup_title.get(title.lower())
        if idx is not None:
            movie = state["movies"][idx]
            featured.append({
                "id": idx,
                "media_type": movie.get("media_type", "movie"),
                "mood_tag": mood_tag,
                **movie,
            })

    # Ensure at least 9 items by mixing top recent 2024-2026 entries if needed
    if len(featured) < 9:
        seen = {f["id"] for f in featured}
        for idx in range(len(state["movies"]) - 1, -1, -1):
            if idx in seen:
                continue
            movie = state["movies"][idx]
            if movie["year"] >= 2024 and (movie.get("rating") or 0) >= 7.0:
                featured.append({
                    "id": idx,
                    "media_type": movie.get("media_type", "movie"),
                    "mood_tag": "SERIES" if movie.get("media_type") == "series" else "NEW CINEMA",
                    **movie,
                })
                seen.add(idx)
            if len(featured) >= 11:
                break

    await attach_posters(featured)
    return {"results": featured}


SURPRISE_VIBES = [
    ("melancholic neon-lit sci-fi about memory, identity, and loneliness", "slapstick comedy"),
    ("tense single-night heist or crime thriller that spirals out of control", "superheroes"),
    ("mind-bending mystery with unreliable narrator and hidden twist", "gore"),
    ("sun-drenched bittersweet coming-of-age romance in a quiet town", "action"),
    ("claustrophobic psychological survival in an isolated location", "slapstick"),
    ("whimsical hand-crafted fantasy journey through a surreal spirit world", "horror"),
]


@app.get("/surprise")
async def surprise_me(top_k: int = 9, media_type: str = ""):
    """Run a curated surprise vibe query and return matching films or series."""
    vibe, exclude = random.choice(SURPRISE_VIBES)
    req = SearchRequest(vibe=vibe, exclude=exclude, media_type=media_type, top_k=top_k)
    return await search_movies(req)


if (FRONTEND_DIST / "assets").exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/favicon.svg")
def favicon():
    icon = FRONTEND_DIST / "favicon.svg"
    if icon.exists():
        return FileResponse(icon)
    raise HTTPException(status_code=404, detail="Not found")