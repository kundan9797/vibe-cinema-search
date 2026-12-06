import json
import time
import numpy as np
from fastembed import TextEmbedding

print("Loading saved movie index...")
movie_vectors = np.load("movie_vectors.npy")
with open("movies_meta.json", "r", encoding="utf-8") as f:
    movies = json.load(f)

model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
print(f"Ready! Loaded {len(movies)} movies.\n")

def embed_one(text: str) -> np.ndarray:
    vec = np.array(list(model.embed([text]))[0], dtype=np.float32)
    return vec / max(np.linalg.norm(vec), 1e-10)

def search(positive_vibe: str, negative_vibe: str = "", top_k: int = 5):
    start = time.perf_counter()

    query_vec = embed_one(positive_vibe)

    # Subtract the excluded vibe so results steer away from it
    if negative_vibe.strip():
        neg_vec = embed_one(negative_vibe)
        query_vec = query_vec - 0.45 * neg_vec
        query_vec = query_vec / max(np.linalg.norm(query_vec), 1e-10)

    # One matrix multiplication compares your query against all 3,000 movies at once
    scores = movie_vectors @ query_vec

    # Sort highest-to-lowest and grab top_k indices
    top_indices = np.argsort(scores)[::-1][:top_k]
    elapsed_ms = (time.perf_counter() - start) * 1000

    return [(float(scores[i]), movies[i]) for i in top_indices], elapsed_ms

while True:
    vibe = input("Describe a vibe (or 'quit'): ").strip()
    if vibe.lower() == "quit":
        break
    if not vibe:
        continue

    exclude = input("Exclude a vibe (press Enter to skip): ").strip()

    results, ms = search(vibe, exclude)
    print(f"\nTop 5 matches (searched {len(movies)} movies in {ms:.1f} ms):\n")
    for rank, (score, m) in enumerate(results, 1):
        print(f"{rank}. {m['title']} ({m['year']}) — {score * 100:.1f}% match")
        print(f"   [{m['origin']} | {m['genre']}]")
        print(f"   {m['plot_preview']}\n")