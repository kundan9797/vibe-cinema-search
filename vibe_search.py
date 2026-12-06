import numpy as np
from fastembed import TextEmbedding

# 1. A mini dataset of 8 movies with very different vibes
movies = [
    {
        "title": "Ocean's Eleven",
        "description": "Stylish, clever casino heist with a charismatic crew, sharp banter, and slick plot twists. Lighthearted and cool, not violent."
    },
    {
        "title": "Parasite",
        "description": "Darkly funny, tense social thriller about a poor family infiltrating a wealthy household. Clever scam that spirals into shocking chaos."
    },
    {
        "title": "Superbad",
        "description": "Chaotic, awkward teen hangout comedy about best friends trying to make one last unforgettable night before college."
    },
    {
        "title": "Arrival",
        "description": "Quiet, emotional, cerebral sci-fi mystery about language, grief, and how humans perceive time. Slow-burn and deeply moving."
    },
    {
        "title": "Knives Out",
        "description": "Playful, cozy whodunit murder mystery featuring an eccentric detective, greedy family members, and clever misdirection."
    },
    {
        "title": "Mad Max: Fury Road",
        "description": "Relentless, high-octane desert chase action film with explosive stunts, gritty survival, and nonstop adrenaline."
    },
    {
        "title": "The Grand Budapest Hotel",
        "description": "Whimsical, quirky, visually symmetrical caper comedy about a devoted hotel concierge framed for murder."
    },
    {
        "title": "Nightcrawler",
        "description": "Creepy, cynical nocturnal thriller about a manipulative, morally bankrupt loner filming crime scenes in Los Angeles."
    },
]

# 2. Load the model (downloads once on first run)
print("Loading embedding model...")
model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")

# 3. Convert every movie description into a 384-number vector
descriptions = [m["description"] for m in movies]
movie_vectors = list(model.embed(descriptions))

def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    return float(np.dot(vec_a, vec_b) / (np.linalg.norm(vec_a) * np.linalg.norm(vec_b)))

def search_by_vibe(query: str, top_k: int = 3):
    query_vector = list(model.embed([query]))[0]
    scored_movies = [
        (cosine_similarity(query_vector, vec), movie["title"])
        for movie, vec in zip(movies, movie_vectors)
    ]
    scored_movies.sort(reverse=True, key=lambda x: x[0])
    return scored_movies[:top_k]

# 4. Interactive terminal loop
print("\nReady! Describe a movie vibe (or type 'quit' to exit).")
while True:
    user_vibe = input("\nEnter a vibe: ").strip()
    if user_vibe.lower() == "quit":
        break

    results = search_by_vibe(user_vibe)
    print("\nTop matches:")
    for score, title in results:
        print(f"  {score * 100:.1f}% match — {title}")