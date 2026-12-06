import { useEffect } from "react";
import { formatMovieTitle, formatOrigin } from "../utils/formatters";
import { ArrowRightIcon, BookmarkIcon, CloseIcon } from "./Icons";

export default function FilmDossierModal({
  movie,
  isSaved,
  onToggleSave,
  onFindSimilar,
  onClose,
}) {
  useEffect(() => {
    if (!movie) return;
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [movie, onClose]);

  if (!movie) return null;
  const cleanTitle = formatMovieTitle(movie.title);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="dossier-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="modal-close-btn"
          onClick={onClose}
          aria-label="Close film dossier"
        >
          <CloseIcon />
        </button>

        <div className="dossier-poster-col">
          {movie.poster_url ? (
            <img src={movie.poster_url} alt={`${cleanTitle} poster`} />
          ) : (
            <div className="film-poster-fallback">
              <span>{movie.year}</span>
              <strong>{cleanTitle}</strong>
            </div>
          )}
        </div>

        <div className="dossier-content-col">
          <div className="dossier-kicker">
            {movie.media_type === "series" ? "SERIES DOSSIER" : "FILM DOSSIER"} &middot; ID #{String(movie.id).padStart(4, "0")}
          </div>

          <h2 className="dossier-title">{cleanTitle}</h2>

          <div className="dossier-tags">
            <span className="dossier-tag">
              {movie.media_type === "series" ? "TV Series" : "Movie"}
            </span>
            <span className="dossier-tag">{movie.year}</span>
            {movie.rating ? (
              <span className="dossier-tag">&#9733; {movie.rating} TMDB</span>
            ) : null}
            <span className="dossier-tag">{formatOrigin(movie.origin)}</span>
            {movie.genre && movie.genre !== "unknown" && (
              <span className="dossier-tag">{movie.genre}</span>
            )}
            {movie.match_percent !== undefined && (
              <span className="dossier-tag">{movie.match_percent}% Vibe Match</span>
            )}
          </div>

          <p className="dossier-plot">{movie.plot_preview}</p>

          <div className="dossier-actions">
            <button
              type="button"
              className="btn-primary-pill"
              onClick={() => {
                onClose();
                onFindSimilar(movie.id);
              }}
            >
              <span>More like this vibe</span>
              <ArrowRightIcon />
            </button>

            <button
              type="button"
              className="btn-secondary-pill"
              onClick={() => onToggleSave(movie)}
            >
              <BookmarkIcon size={16} filled={isSaved} />
              <span>{isSaved ? "Saved to Watchlist" : "Save to Watchlist"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
