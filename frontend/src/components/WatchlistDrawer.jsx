import { useEffect } from "react";
import { formatMovieTitle, formatOrigin } from "../utils/formatters";
import { ArrowRightIcon, CloseIcon } from "./Icons";

export default function WatchlistDrawer({
  open,
  watchlist,
  onClose,
  onRemove,
  onOpenDossier,
  onFindSimilar,
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div className="studio-kicker">+ CURATED ARCHIVE</div>
            <h2 className="studio-heading">Watchlist ({watchlist.length})</h2>
          </div>
          <button
            type="button"
            className="scrubber-arrow"
            onClick={onClose}
            aria-label="Close watchlist"
          >
            <CloseIcon />
          </button>
        </div>

        {watchlist.length === 0 ? (
          <div className="empty-state-box">
            <p style={{ fontWeight: 600, color: "var(--ink)", marginBottom: 6 }}>
              Your watchlist is empty
            </p>
            <p style={{ fontSize: "0.86rem" }}>
              Bookmark films from the 3D showcase or search gallery to queue them here.
            </p>
          </div>
        ) : (
          <div className="drawer-list">
            {watchlist.map((movie) => {
              const cleanTitle = formatMovieTitle(movie.title);
              return (
                <div key={movie.id} className="drawer-item">
                  {movie.poster_url ? (
                    <img
                      className="drawer-thumb"
                      src={movie.poster_url}
                      alt={cleanTitle}
                    />
                  ) : (
                    <div className="drawer-thumb" />
                  )}

                  <div className="drawer-item-info">
                    <div className="drawer-item-title">{cleanTitle}</div>
                    <div className="drawer-item-meta">
                      {movie.year} &middot; {formatOrigin(movie.origin)}
                    </div>
                    <div className="drawer-item-actions">
                      <button
                        type="button"
                        className="similar-pill-btn"
                        style={{ padding: "4px 10px", fontSize: "0.72rem" }}
                        onClick={() => {
                          onClose();
                          onFindSimilar(movie.id);
                        }}
                      >
                        <span>Similar</span>
                        <ArrowRightIcon size={12} />
                      </button>
                      <button
                        type="button"
                        className="dossier-link-btn"
                        onClick={() => {
                          onClose();
                          onOpenDossier(movie);
                        }}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="dossier-link-btn"
                        onClick={() => onRemove(movie)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </aside>
    </div>
  );
}
