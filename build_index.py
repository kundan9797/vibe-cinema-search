import json
import numpy as np
import pandas as pd
from fastembed import TextEmbedding
from tqdm import tqdm

CSV_PATH = "wiki_movie_plots_deduped.csv"
MAX_MOVIES = 5000  # Covers 1995-2017 well; runs in ~3-4 mins on CPU

print("1. Loading CSV...")
df = pd.read_csv(CSV_PATH)

# Keep 1995+ films with substantial plot descriptions
df = df.dropna(subset=["Title", "Plot"])
df = df[df["Release Year"] >= 1995]
df = df[df["Plot"].str.len() >= 400]
df = df.drop_duplicates(subset=["Title", "Release Year"])

# Longer Wikipedia plot summaries correlate strongly with notable, well-known films
df["plot_len"] = df["Plot"].str.len()
df = df.sort_values(by="plot_len", ascending=False)

if MAX_MOVIES:
    df = df.head(MAX_MOVIES)

df = df.reset_index(drop=True)
print(f"Selected {len(df)} movies ({int(df['Release Year'].min())}–{int(df['Release Year'].max())}).")

# 2. Build clean Vibe Documents (NO Title or Origin — prevents keyword leakage!)
documents = []
metadata = []

for _, row in df.iterrows():
    title = str(row["Title"]).strip()
    year = int(row["Release Year"])
    origin = str(row.get("Origin/Ethnicity", "Unknown")).strip()
    genre = str(row.get("Genre", "unknown")).strip()
    plot = str(row["Plot"]).strip()

    # Omit "unknown" genre so the model doesn't cluster unrelated films together
    if genre.lower() != "unknown":
        vibe_doc = f"Genre: {genre}\nPlot: {plot[:1200]}"
    else:
        vibe_doc = f"Plot: {plot[:1200]}"

    documents.append(vibe_doc)

    metadata.append({
        "title": title,
        "year": year,
        "origin": origin,
        "genre": genre,
        "plot_preview": plot[:220] + "...",
    })

# 3. Generate embeddings in RAM-safe batches
print("2. Generating embeddings...")
model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
vectors = np.array(
    list(tqdm(model.embed(documents, batch_size=32), total=len(documents))),
    dtype=np.float32,
)

# Normalize to unit length
norms = np.linalg.norm(vectors, axis=1, keepdims=True)
vectors = vectors / np.maximum(norms, 1e-10)

# 4. Save updated index
np.save("movie_vectors.npy", vectors)
with open("movies_meta.json", "w", encoding="utf-8") as f:
    json.dump(metadata, f, ensure_ascii=False, indent=2)

print(f"Done! Saved {vectors.shape[0]} clean vectors to movie_vectors.npy and movies_meta.json.")