export function formatMovieTitle(rawTitle = "") {
  // Clean Wikipedia CSV artifacts like "Book of Esther, TheThe Book of Esther"
  const cleaned = rawTitle.replace(/^.*?,\s*(?:The|A|An)\s*(?=(?:The|A|An)\b)/i, "").trim();
  return cleaned || rawTitle;
}

export function formatOrigin(origin = "") {
  return origin.replace(/_/g, " ").trim();
}

export const STARTER_VIBES = [
  {
    label: "Neon Neo-Noir",
    vibe: "rain-soaked neon cyberpunk detective mystery with existential solitude",
    exclude: "slapstick comedy, superheroes",
  },
  {
    label: "Time-Loop Sci-Fi",
    vibe: "mind-bending sci-fi mystery with time loops and paradoxes",
    exclude: "alien war explosions",
  },
  {
    label: "White-Collar Heist",
    vibe: "clever financial scam or white-collar heist with moral gray areas",
    exclude: "bloody violence",
  },
  {
    label: "Psychological Obsession",
    vibe: "quiet psychological thriller with an obsessive protagonist",
    exclude: "supernatural ghosts",
  },
  {
    label: "Melancholic Future",
    vibe: "intimate futuristic romance about loneliness, memory, and connection",
    exclude: "action shootouts",
  },
  {
    label: "Dystopian Workplace",
    vibe: "corporate dystopian mystery series with surreal psychological control",
    exclude: "superheroes",
  },
  {
    label: "Chaotic Hangout",
    vibe: "chaotic small-town friends comedy that spirals out of control",
    exclude: "romance",
  },
];
