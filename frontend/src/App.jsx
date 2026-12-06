import { useCallback, useEffect, useRef, useState } from "react";
import FilmDossierModal from "./components/FilmDossierModal";
import { ArrowRightIcon, SearchIcon, SparklesIcon } from "./components/Icons";
import MovieCard from "./components/MovieCard";
import PerspectiveCarousel from "./components/PerspectiveCarousel";
import SearchForm from "./components/SearchForm";
import SpotlightModal from "./components/SpotlightModal";
import WatchlistDrawer from "./components/WatchlistDrawer";
import { formatMovieTitle } from "./utils/formatters";

const API_BASE =
  import.meta.env.VITE_API_BASE ||
  (typeof window !== "undefined" &&
  !["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? ""
    : "http://127.0.0.1:8000");
const WATCHLIST_KEY = "vibe_cinema_watchlist_v1";

function loadInitialWatchlist() {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [vibe, setVibe] = useState("");
  const [exclude, setExclude] = useState("");
  const [origin, setOrigin] = useState("");
  const [mediaType, setMediaType] = useState("");
  const [minYear, setMinYear] = useState("");
  const [topK, setTopK] = useState(9);

  const [origins, setOrigins] = useState([]);
  const [totalMovies, setTotalMovies] = useState(0);
  const [yearRange, setYearRange] = useState({ min: 1995, max: 2026 });
  const [backendStatus, setBackendStatus] = useState("connecting");

  const [featured, setFeatured] = useState([]);
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [statusText, setStatusText] = useState(
    "Curated showcase loaded — search any atmosphere below or click a poster."
  );
  const [loading, setLoading] = useState(false);
  const [activeNav, setActiveNav] = useState("home");

  const [carouselSource, setCarouselSource] = useState("featured"); // "featured" | "results"
  const [activeSlide, setActiveSlide] = useState(2);

  const [dossierMovie, setDossierMovie] = useState(null);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [watchlist, setWatchlist] = useState(loadInitialWatchlist);

  const vibeInputRef = useRef(null);

  // Persist watchlist
  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [watchlist]);

  // Bootstrap metadata + featured showcase films (with retry if backend is booting)
  useEffect(() => {
    let cancelled = false;

    async function bootstrap(attempt = 0) {
      try {
        const [filtersRes, featuredRes] = await Promise.all([
          fetch(`${API_BASE}/filters`),
          fetch(`${API_BASE}/featured`),
        ]);

        if (!filtersRes.ok) {
          throw new Error("Backend initializing");
        }

        const filtersData = await filtersRes.json();
        let items = [];

        if (featuredRes.ok) {
          const featuredData = await featuredRes.json();
          items = featuredData.results || [];
        } else {
          // Fallback for an already-running backend before restart
          const fallbackRes = await fetch(`${API_BASE}/search`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              vibe: "mind-bending sci-fi neo-noir mystery with visual atmosphere",
              top_k: 9,
            }),
          });
          if (fallbackRes.ok) {
            const fallbackData = await fallbackRes.json();
            items = fallbackData.results || [];
          }
        }

        if (cancelled) return;
        setOrigins(filtersData.origins || []);
        setTotalMovies(filtersData.total_movies || 0);
        setYearRange({
          min: filtersData.min_year || 1995,
          max: filtersData.max_year || 2026,
        });
        setFeatured(items);
        setActiveSlide(items.length >= 5 ? 2 : 0);
        setBackendStatus("online");
      } catch {
        if (cancelled) return;
        if (attempt < 4) {
          setTimeout(() => bootstrap(attempt + 1), 1800);
        } else {
          setBackendStatus("offline");
          setStatusText(
            "Backend API unreachable on port 8000. Start uvicorn api:app to enable live semantic search."
          );
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const stageMovies =
    carouselSource === "results" && results.length > 0 ? results : featured;

  // Global keyboard shortcuts (Cmd/Ctrl+K or '/' for spotlight, arrows for 3D carousel)
  useEffect(() => {
    function handleKeyDown(e) {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
        return;
      }

      if (e.key === "/" && !isTyping && !dossierMovie && !watchlistOpen) {
        e.preventDefault();
        setSpotlightOpen(true);
        return;
      }

      if (!isTyping && !dossierMovie && !spotlightOpen && !watchlistOpen && stageMovies.length > 1) {
        if (e.key === "ArrowLeft") {
          setActiveSlide((prev) => (prev - 1 + stageMovies.length) % stageMovies.length);
        } else if (e.key === "ArrowRight") {
          setActiveSlide((prev) => (prev + 1) % stageMovies.length);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dossierMovie, spotlightOpen, watchlistOpen, stageMovies.length]);

  const scrollToSection = useCallback((id, navKey) => {
    setActiveNav(navKey);
    if (id === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  function isMovieSaved(movieId) {
    return watchlist.some((item) => item.id === movieId);
  }

  function toggleSaveMovie(movie) {
    setWatchlist((prev) => {
      const exists = prev.some((item) => item.id === movie.id);
      if (exists) {
        return prev.filter((item) => item.id !== movie.id);
      }
      return [movie, ...prev];
    });
  }

  async function handleSearch(params) {
    const cleanVibe = params.vibe.trim();
    if (!cleanVibe) return;

    setLoading(true);
    setHasSearched(true);
    setStatusText("Embedding vibe vector & scoring cinema archive...");

    try {
      const response = await fetch(`${API_BASE}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vibe: cleanVibe,
          exclude: (params.exclude || "").trim(),
          origin: params.origin || "",
          media_type: params.mediaType ?? mediaType,
          min_year: params.minYear ? Number(params.minYear) : null,
          top_k: params.topK || 9,
        }),
      });

      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      const data = await response.json();

      setBackendStatus("online");
      setResults(data.results || []);
      if (data.results?.length > 0) {
        setCarouselSource("results");
        setActiveSlide(0);
        setStatusText(
          `${data.results.length} matches across ${data.searched_count.toLocaleString()} films · ${data.search_time_ms} ms`
        );
        setTimeout(() => scrollToSection("gallery", "gallery"), 120);
      } else {
        setStatusText(
          "No films matched those exact constraints. Try widening Origin or Release Era."
        );
      }
    } catch (err) {
      setStatusText(`Could not reach backend (${err.message}). Ensure uvicorn api:app is running.`);
    } finally {
      setLoading(false);
    }
  }

  async function handleFindSimilar(movieId) {
    setLoading(true);
    setHasSearched(true);
    setStatusText("Computing nearest semantic neighbors...");

    try {
      const response = await fetch(`${API_BASE}/similar/${movieId}?top_k=${topK}`);
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      const data = await response.json();
      const src = data.source_movie;

      setResults(data.results || []);
      setCarouselSource("results");
      setActiveSlide(0);
      setStatusText(
        `Films resonating with "${formatMovieTitle(src.title)}" (${src.year}) · ${data.search_time_ms} ms`
      );
      setTimeout(() => scrollToSection("gallery", "gallery"), 120);
    } catch (err) {
      setStatusText(`Could not fetch similar films (${err.message}).`);
    } finally {
      setLoading(false);
    }
  }

  async function handleSurpriseMe() {
    setLoading(true);
    setHasSearched(true);
    setStatusText("Curating an unexpected mood pairing...");

    try {
      let response = await fetch(
        `${API_BASE}/surprise?top_k=${topK}&media_type=${encodeURIComponent(mediaType)}`
      );
      if (response.status === 404) {
        response = await fetch(`${API_BASE}/search`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vibe: "melancholic neon-lit sci-fi mystery about memory and identity",
            exclude: "slapstick comedy",
            top_k: topK,
          }),
        });
      }
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      const data = await response.json();

      setVibe(data.vibe || "");
      setExclude(data.exclude || "");
      setResults(data.results || []);
      setCarouselSource("results");
      setActiveSlide(0);
      setStatusText(
        `Surprise mood: "${data.vibe}" · ${data.results.length} matches in ${data.search_time_ms} ms`
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setStatusText(`Surprise mode unavailable (${err.message}).`);
    } finally {
      setLoading(false);
    }
  }

  const galleryMovies = hasSearched ? results : featured;

  return (
    <div className="page-shell">
      <div className="halftone-layer" aria-hidden="true" />
      <div className="ambient-glow" aria-hidden="true" />

      {/* Top Navigation Bar */}
      <header className="top-nav">
        <div className="top-nav-inner">
          <button
            type="button"
            className="brand"
            onClick={() => scrollToSection("top", "home")}
          >
            <span className="brand-mark" aria-hidden="true">
              <span />
              <span className="empty" />
              <span />
              <span className="empty" />
              <span />
              <span className="empty" />
              <span />
              <span className="empty" />
              <span />
            </span>
            <span className="brand-name">VIBE</span>
            <span className="brand-tag">CINEMA</span>
          </button>

          <nav className="nav-links" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-link ${activeNav === "home" ? "active" : ""}`}
              onClick={() => scrollToSection("top", "home")}
            >
              <span className="plus">+</span> Home
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === "explore" ? "active" : ""}`}
              onClick={() => {
                scrollToSection("explore", "explore");
                setTimeout(() => vibeInputRef.current?.focus(), 350);
              }}
            >
              <span className="plus">+</span> Explore
            </button>
            <button
              type="button"
              className={`nav-link ${activeNav === "gallery" ? "active" : ""}`}
              onClick={() => scrollToSection("gallery", "gallery")}
            >
              <span className="plus">+</span> Gallery
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => setWatchlistOpen(true)}
            >
              <span className="plus">+</span> Watchlist
              {watchlist.length > 0 && (
                <span className="nav-badge">{watchlist.length}</span>
              )}
            </button>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className="nav-kbd-btn"
              onClick={() => setSpotlightOpen(true)}
              title="Quick command search"
            >
              <SearchIcon size={13} />
              <span>Quick Vibe</span>
              <kbd>/</kbd>
            </button>

            <button
              type="button"
              className="nav-pill-btn"
              onClick={handleSurpriseMe}
              disabled={loading}
            >
              <SparklesIcon size={14} />
              <span>Surprise Me</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Stage + 3D Curved Perspective Showcase */}
      <main>
        <section className="hero-section">
          <span className="reg-tick tl" aria-hidden="true">+</span>
          <span className="reg-tick tr" aria-hidden="true">+</span>

          <div className="hero-eyebrow">
            <span
              className={`status-dot ${
                backendStatus === "online"
                  ? "online"
                  : backendStatus === "offline"
                  ? "offline"
                  : ""
              }`}
            />
            <span>
              {backendStatus === "online"
                ? `Movies & Series Engine · ${totalMovies.toLocaleString()} Titles (${yearRange.min}–${yearRange.max})`
                : backendStatus === "offline"
                ? "API Offline · Start uvicorn on :8000"
                : "Warming up embedding vectors..."}
            </span>
          </div>

          <h1 className="hero-title">
            Your mood to cinema
            <br />
            in seconds
          </h1>

          <p className="hero-subtitle">
            Whether it&apos;s slow-burn tension, neon solitude, or a binge-worthy series —
            discover films and TV shows through {yearRange.max} by atmosphere and premise.
          </p>

          <div className="hero-cta-row">
            <button
              type="button"
              className="btn-primary-pill"
              onClick={() => {
                scrollToSection("explore", "explore");
                setTimeout(() => vibeInputRef.current?.focus(), 380);
              }}
            >
              <span>Start Exploring</span>
              <ArrowRightIcon size={15} />
            </button>

            <button
              type="button"
              className="btn-secondary-pill"
              onClick={() => setSpotlightOpen(true)}
            >
              <SearchIcon size={15} />
              <span>Quick Search</span>
            </button>
          </div>

          <PerspectiveCarousel
            movies={stageMovies}
            activeIndex={Math.min(activeSlide, Math.max(stageMovies.length - 1, 0))}
            onSelectIndex={setActiveSlide}
            onOpenDossier={setDossierMovie}
            modeLabel={
              carouselSource === "results" && results.length > 0
                ? "LIVE VIBE RESULTS"
                : "CURATED SHOWCASE"
            }
          />
        </section>

        {/* Semantic Vibe Studio */}
        <SearchForm
          vibe={vibe}
          setVibe={setVibe}
          exclude={exclude}
          setExclude={setExclude}
          origin={origin}
          setOrigin={setOrigin}
          mediaType={mediaType}
          setMediaType={setMediaType}
          minYear={minYear}
          setMinYear={setMinYear}
          topK={topK}
          setTopK={setTopK}
          origins={origins}
          totalMovies={totalMovies}
          yearRange={yearRange}
          loading={loading}
          onSearch={handleSearch}
          inputRef={vibeInputRef}
        />

        {/* Editorial Results / Curated Gallery */}
        <section id="gallery" className="gallery-section" aria-label="Film Gallery">
          <div className="telemetry-bar">
            <div className="telemetry-left">
              <h2 className="telemetry-title">
                {hasSearched ? "Matched Films" : "Featured Collection"}
              </h2>
              <span className="telemetry-meta">{statusText}</span>
            </div>

            {results.length > 0 && featured.length > 0 && (
              <div className="view-switcher" role="group" aria-label="Stage source toggle">
                <button
                  type="button"
                  className={`view-tab ${carouselSource === "results" ? "active" : ""}`}
                  onClick={() => {
                    setCarouselSource("results");
                    setActiveSlide(0);
                    window.scrollTo({ top: 180, behavior: "smooth" });
                  }}
                >
                  Stage: Results
                </button>
                <button
                  type="button"
                  className={`view-tab ${carouselSource === "featured" ? "active" : ""}`}
                  onClick={() => {
                    setCarouselSource("featured");
                    setActiveSlide(2);
                    window.scrollTo({ top: 180, behavior: "smooth" });
                  }}
                >
                  Stage: Curated
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="editorial-grid">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="skeleton-card">
                  <div className="skeleton-shimmer" />
                </div>
              ))}
            </div>
          ) : galleryMovies.length === 0 ? (
            <div className="empty-state-box">
              <p style={{ fontWeight: 600, color: "var(--ink)", marginBottom: 6 }}>
                No matching films found
              </p>
              <p style={{ fontSize: "0.9rem" }}>
                Try broadening your Origin or Release Era filter, or click &ldquo;Surprise Me&rdquo;.
              </p>
            </div>
          ) : (
            <div className="editorial-grid">
              {galleryMovies.map((movie, idx) => (
                <MovieCard
                  key={movie.id}
                  movie={movie}
                  index={idx}
                  isSaved={isMovieSaved(movie.id)}
                  onToggleSave={toggleSaveMovie}
                  onFindSimilar={handleFindSimilar}
                  onOpenDossier={setDossierMovie}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Modals & Drawers */}
      <FilmDossierModal
        movie={dossierMovie}
        isSaved={dossierMovie ? isMovieSaved(dossierMovie.id) : false}
        onToggleSave={toggleSaveMovie}
        onFindSimilar={handleFindSimilar}
        onClose={() => setDossierMovie(null)}
      />

      <WatchlistDrawer
        open={watchlistOpen}
        watchlist={watchlist}
        onClose={() => setWatchlistOpen(false)}
        onRemove={toggleSaveMovie}
        onOpenDossier={setDossierMovie}
        onFindSimilar={handleFindSimilar}
      />

      <SpotlightModal
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        onQuickSearch={(qVibe, qExclude) => {
          setVibe(qVibe);
          setExclude(qExclude);
          handleSearch({
            vibe: qVibe,
            exclude: qExclude,
            origin,
            minYear,
            topK,
          });
        }}
      />
    </div>
  );
}
