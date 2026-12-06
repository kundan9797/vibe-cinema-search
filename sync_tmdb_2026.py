import asyncio
import json
import os
from pathlib import Path

import httpx
import numpy as np
from dotenv import load_dotenv
from fastembed import TextEmbedding
from tqdm import tqdm

load_dotenv()

TMDB_TOKEN = os.getenv("TMDB_READ_TOKEN", "").strip()
if not TMDB_TOKEN:
    raise RuntimeError("TMDB_READ_TOKEN is required in .env")

TMDB_BASE = "https://api.themoviedb.org/3"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500"

META_FILE = Path("movies_meta.json")
VECTORS_FILE = Path("movie_vectors.npy")
POSTER_CACHE_FILE = Path("poster_cache.json")

LANG_TO_ORIGIN = {
    "en": "American",
    "ko": "South_Korean",
    "ja": "Japanese",
    "hi": "Bollywood",
    "ta": "Tamil",
    "te": "Telugu",
    "ml": "Malayalam",
    "fr": "French",
    "es": "Spanish",
    "de": "German",
    "it": "Italian",
    "zh": "Chinese",
    "cn": "Hong Kong",
    "ru": "Russian",
    "tr": "Turkish",
    "pt": "Brazilian",
    "da": "Danish",
    "sv": "Swedish",
    "no": "Norwegian",
}

COUNTRY_TO_ORIGIN = {
    "US": "American",
    "GB": "British",
    "UK": "British",
    "CA": "Canadian",
    "AU": "Australian",
    "KR": "South_Korean",
    "JP": "Japanese",
    "IN": "Bollywood",
    "FR": "French",
    "ES": "Spanish",
    "DE": "German",
    "IT": "Italian",
    "CN": "Chinese",
    "HK": "Hong Kong",
    "RU": "Russian",
}


def resolve_origin(item: dict) -> str:
    countries = item.get("origin_country") or []
    for c in countries:
        if c in COUNTRY_TO_ORIGIN:
            return COUNTRY_TO_ORIGIN[c]
    lang = item.get("original_language", "")
    return LANG_TO_ORIGIN.get(lang, "International")


async def fetch_json(client: httpx.AsyncClient, sem: asyncio.Semaphore, path: str, params: dict | None = None) -> dict:
    headers = {
        "Authorization": f"Bearer {TMDB_TOKEN}",
        "accept": "application/json",
    }
    async with sem:
        for attempt in range(3):
            try:
                resp = await client.get(f"{TMDB_BASE}{path}", headers=headers, params=params or {})
                if resp.status_code == 200:
                    return resp.json()
                if resp.status_code == 429:
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue
                return {}
            except httpx.HTTPError:
                await asyncio.sleep(0.5 * (attempt + 1))
    return {}


async def gather_tmdb_catalog():
    transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0")
    sem = asyncio.Semaphore(10)

    async with httpx.AsyncClient(transport=transport, timeout=15.0) as client:
        movie_genres_data, tv_genres_data = await asyncio.gather(
            fetch_json(client, sem, "/genre/movie/list"),
            fetch_json(client, sem, "/genre/tv/list"),
        )
        movie_genre_map = {g["id"]: g["name"].lower() for g in movie_genres_data.get("genres", [])}
        tv_genre_map = {g["id"]: g["name"].lower() for g in tv_genres_data.get("genres", [])}

        tasks = []

        # 1. Movies from 2018 to 2026
        for year in range(2018, 2027):
            pop_pages = 5 if year >= 2024 else 4
            for page in range(1, pop_pages + 1):
                params = {
                    "primary_release_year": year,
                    "sort_by": "popularity.desc",
                    "include_adult": "false",
                    "language": "en-US",
                    "page": page,
                }
                if year <= 2025:
                    params["vote_count.gte"] = 30
                tasks.append(("movie", fetch_json(client, sem, "/discover/movie", params)))

            if year <= 2025:
                for page in range(1, 3):
                    tasks.append((
                        "movie",
                        fetch_json(client, sem, "/discover/movie", {
                            "primary_release_year": year,
                            "sort_by": "vote_average.desc",
                            "vote_count.gte": 250,
                            "include_adult": "false",
                            "language": "en-US",
                            "page": page,
                        }),
                    ))

        # Trending / upcoming / now playing movies
        for page in range(1, 4):
            tasks.append(("movie", fetch_json(client, sem, "/trending/movie/week", {"page": page})))
            tasks.append(("movie", fetch_json(client, sem, "/movie/upcoming", {"page": page})))
            tasks.append(("movie", fetch_json(client, sem, "/movie/now_playing", {"page": page})))

        # 2. TV Series (1995–2026)
        for page in range(1, 21):
            tasks.append((
                "series",
                fetch_json(client, sem, "/discover/tv", {
                    "first_air_date.gte": "1995-01-01",
                    "first_air_date.lte": "2026-12-31",
                    "sort_by": "vote_count.desc",
                    "include_adult": "false",
                    "language": "en-US",
                    "page": page,
                }),
            ))

        for year in range(2020, 2027):
            pages = 5 if year >= 2024 else 3
            for page in range(1, pages + 1):
                params = {
                    "first_air_date_year": year,
                    "sort_by": "popularity.desc",
                    "include_adult": "false",
                    "language": "en-US",
                    "page": page,
                }
                if year <= 2025:
                    params["vote_count.gte"] = 15
                tasks.append(("series", fetch_json(client, sem, "/discover/tv", params)))

        for page in range(1, 4):
            tasks.append(("series", fetch_json(client, sem, "/trending/tv/week", {"page": page})))
            tasks.append(("series", fetch_json(client, sem, "/tv/top_rated", {"page": page})))
            tasks.append(("series", fetch_json(client, sem, "/tv/on_the_air", {"page": page})))

        print(f"Fetching {len(tasks)} TMDB catalog pages...")
        raw_responses = await asyncio.gather(*(t[1] for t in tasks))

        return [
            (tasks[i][0], resp, movie_genre_map if tasks[i][0] == "movie" else tv_genre_map)
            for i, resp in enumerate(raw_responses)
        ]


def main():
    if not META_FILE.exists() or not VECTORS_FILE.exists():
        raise RuntimeError("movies_meta.json or movie_vectors.npy missing; run build_index.py first.")

    with open(META_FILE, "r", encoding="utf-8") as f:
        existing_movies = json.load(f)
    existing_vectors = np.load(VECTORS_FILE)

    poster_cache = {}
    if POSTER_CACHE_FILE.exists():
        with open(POSTER_CACHE_FILE, "r", encoding="utf-8") as f:
            poster_cache = json.load(f)

    # Keep only the original classic Wikipedia entries on re-sync so script is idempotent
    base_indices = [
        i for i, m in enumerate(existing_movies) if m.get("source") != "tmdb"
    ]
    base_movies = []
    seen_keys = set()
    for i in base_indices:
        m = dict(existing_movies[i])
        m.setdefault("media_type", "movie")
        base_movies.append(m)
        seen_keys.add((m["title"].strip().lower(), int(m["year"]), m["media_type"]))

    base_vectors = existing_vectors[base_indices]
    print(f"Preserved {len(base_movies)} base classic films ({base_vectors.shape}).")

    catalog_pages = asyncio.run(gather_tmdb_catalog())

    new_movies = []
    new_docs = []
    seen_tmdb_ids = set()

    for media_type, resp, genre_map in catalog_pages:
        for item in resp.get("results", []):
            tmdb_id = item.get("id")
            if not tmdb_id or (media_type, tmdb_id) in seen_tmdb_ids:
                continue

            title = (item.get("title") if media_type == "movie" else item.get("name") or "").strip()
            date_str = (
                item.get("release_date") if media_type == "movie" else item.get("first_air_date")
            ) or ""
            overview = (item.get("overview") or "").strip()

            if not title or len(date_str) < 4 or len(overview) < 45:
                continue

            try:
                year = int(date_str[:4])
            except ValueError:
                continue

            if year < 1995 or year > 2026:
                continue

            dedup_key = (title.lower(), year, media_type)
            if dedup_key in seen_keys:
                continue

            seen_tmdb_ids.add((media_type, tmdb_id))
            seen_keys.add(dedup_key)

            genres = [genre_map[g] for g in item.get("genre_ids", []) if g in genre_map]
            genre_str = ", ".join(genres) if genres else "drama"
            origin = resolve_origin(item)
            rating = round(float(item.get("vote_average") or 0), 1)
            poster_path = item.get("poster_path")
            poster_url = f"{TMDB_IMAGE_BASE}{poster_path}" if poster_path else None

            if poster_url:
                poster_cache[f"{title}|{year}"] = poster_url
                poster_cache[f"{media_type}|{title}|{year}"] = poster_url

            preview = overview if len(overview) <= 260 else overview[:257].rstrip() + "..."
            kind_label = "TV Series" if media_type == "series" else "Movie"
            vibe_doc = f"Type: {kind_label}\nGenre: {genre_str}\nPlot: {overview[:1200]}"

            new_docs.append(vibe_doc)
            new_movies.append({
                "title": title,
                "year": year,
                "origin": origin,
                "genre": genre_str,
                "plot_preview": preview,
                "media_type": media_type,
                "rating": rating if rating > 0 else None,
                "tmdb_id": tmdb_id,
                "source": "tmdb",
            })

    print(f"Collected {len(new_movies)} unique 1995–2026 TMDB movies & series.")
    if not new_movies:
        print("Nothing new to embed.")
        return

    print("Generating semantic embeddings with BAAI/bge-small-en-v1.5...")
    model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
    new_vecs = np.array(
        list(tqdm(model.embed(new_docs, batch_size=32), total=len(new_docs))),
        dtype=np.float32,
    )
    norms = np.linalg.norm(new_vecs, axis=1, keepdims=True)
    new_vecs = new_vecs / np.maximum(norms, 1e-10)

    combined_movies = base_movies + new_movies
    combined_vectors = np.vstack([base_vectors, new_vecs]).astype(np.float32)

    np.save(VECTORS_FILE, combined_vectors)
    with open(META_FILE, "w", encoding="utf-8") as f:
        json.dump(combined_movies, f, ensure_ascii=False, indent=2)
    with open(POSTER_CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(poster_cache, f, ensure_ascii=False, indent=2)

    movie_count = sum(1 for m in combined_movies if m.get("media_type") == "movie")
    series_count = sum(1 for m in combined_movies if m.get("media_type") == "series")
    years = [m["year"] for m in combined_movies]
    print(
        f"Done! Saved {len(combined_movies)} entries "
        f"({movie_count} movies, {series_count} series, years {min(years)}–{max(years)})."
    )


if __name__ == "__main__":
    main()
