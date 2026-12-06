import { formatMovieTitle, formatOrigin } from "../utils/formatters";
import { ArrowRightIcon, BookmarkIcon } from "./Icons";

export default function MovieCard({
  movie,
  index = 0,
  isSaved,
  onToggleSave,
  onFindSimilar,
  onOpenDossier,
}) {
  const cleanTitle = formatMovieTitle(movie.title);

  return (
    <article
      className="film-card"
      style={{ animationDelay: `${Math.min(index * 45, 360)}ms` }}
    >
      <div
        className="film-poster-box"
        onClick={() => onOpenDossier(movie)}
        role="button"
        tabIndex={0}
        aria-label={`Inspect ${cleanTitle}`}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenDossier(movie);
          }
        }}
      >
        {movie.poster_url ? (
          <img
            className="film-poster-img"
            src={movie.poster_url}
            alt={`${cleanTitle} poster`}
            loading="lazy"
          />
        ) : (
          <div className="film-poster-fallback">
            <span>{movie.year}</span>
            <strong>{cleanTitle}</strong>
          </div>
        )}

        <div className="film-poster-overlay" />

        <div className="film-top-badges">
          {movie.match_percent !== undefined ? (
            <span className="match-pill">{movie.match_percent}% match</span>
          ) : (
            <span className="match-pill">{movie.mood_tag || movie.year}</span>
          )}

          <button
            type="button"
            className={`save-icon-btn ${isSaved ? "saved" : ""}`}
            aria-label={isSaved ? "Remove from watchlist" : "Save to watchlist"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(movie);
            }}
          >
            <BookmarkIcon size={15} filled={isSaved} />
          </button>
        </div>
      </div>

      <div className="film-card-body">
        <div className="film-meta-row">
          <span className={`media-badge ${movie.media_type === "series" ? "is-series" : ""}`}>
            {movie.media_type === "series" ? "Series" : "Film"}
          </span>
          <span>{movie.year}</span>
          {movie.rating ? (
            <>
              <span>&middot;</span>
              <span>&#9733; {movie.rating}</span>
            </>
          ) : null}
          <span>&middot;</span>
          <span>{formatOrigin(movie.origin)}</span>
          {movie.genre && movie.genre !== "unknown" && (
            <>
              <span>&middot;</span>
              <span>{movie.genre}</span>
            </>
          )}
        </div>

        <button
          type="button"
          className="film-title-btn"
          onClick={() => onOpenDossier(movie)}
        >
          {cleanTitle}
        </button>

        <p className="film-plot">{movie.plot_preview}</p>

        <div className="film-card-actions">
          <button
            type="button"
            className="similar-pill-btn"
            onClick={() => onFindSimilar(movie.id)}
          >
            <span>More like this</span>
            <ArrowRightIcon size={14} />
          </button>

          <button
            type="button"
            className="dossier-link-btn"
            onClick={() => onOpenDossier(movie)}
          >
            Dossier &rarr;
          </button>
        </div>
      </div>
    </article>
  );
}
