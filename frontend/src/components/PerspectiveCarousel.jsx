import { useEffect, useRef, useState } from "react";
import { formatMovieTitle, formatOrigin } from "../utils/formatters";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

const TICK_COUNT = 39;

function getCircularOffset(index, activeIndex, total) {
  let diff = index - activeIndex;
  if (total > 2) {
    const half = total / 2;
    if (diff > half) diff -= total;
    if (diff < -half) diff += total;
  }
  return diff;
}

function getCardStyle(offset, isCompact) {
  const abs = Math.abs(offset);
  if (abs > 2) {
    return {
      transform: `translateX(${offset > 0 ? 480 : -480}px) translateZ(-220px) scale(0.66)`,
      opacity: 0,
      zIndex: 1,
      pointerEvents: "none",
      filter: "brightness(0.85)",
    };
  }

  const step1X = isCompact ? 156 : 228;
  const step2X = isCompact ? 290 : 426;

  if (offset === 0) {
    return {
      transform: "translateX(0px) translateZ(46px) rotateY(0deg) scale(1.06)",
      opacity: 1,
      zIndex: 30,
      pointerEvents: "auto",
      filter: "brightness(1)",
    };
  }

  if (abs === 1) {
    const sign = offset > 0 ? 1 : -1;
    return {
      transform: `translateX(${sign * step1X}px) translateZ(-28px) rotateY(${-sign * 16}deg) scale(0.92)`,
      opacity: 0.96,
      zIndex: 20,
      pointerEvents: "auto",
      filter: "brightness(0.95)",
    };
  }

  const sign = offset > 0 ? 1 : -1;
  return {
    transform: `translateX(${sign * step2X}px) translateZ(-108px) rotateY(${-sign * 27}deg) scale(0.8)`,
    opacity: 0.84,
    zIndex: 10,
    pointerEvents: "auto",
    filter: "brightness(0.88)",
  };
}

export default function PerspectiveCarousel({
  movies,
  activeIndex,
  onSelectIndex,
  onOpenDossier,
  modeLabel = "CURATED SHOWCASE",
}) {
  const [isCompact, setIsCompact] = useState(
    typeof window !== "undefined" ? window.innerWidth < 1020 : false
  );
  const dragStartX = useRef(null);

  useEffect(() => {
    function handleResize() {
      setIsCompact(window.innerWidth < 1020);
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (!movies || movies.length === 0) {
    return (
      <div className="carousel-shell" aria-label="Loading featured films">
        <div className="carousel-stage">
          {[-2, -1, 0, 1, 2].map((offset) => (
            <div
              key={offset}
              className={`carousel-card ${offset === 0 ? "is-center" : ""}`}
              style={getCardStyle(offset, isCompact)}
            >
              <div className="skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const total = movies.length;

  function stepBy(delta) {
    const next = (activeIndex + delta + total) % total;
    onSelectIndex(next);
  }

  function handlePointerDown(e) {
    dragStartX.current = e.clientX;
  }

  function handlePointerUp(e) {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(dx) > 42) {
      stepBy(dx < 0 ? 1 : -1);
    }
  }

  function handleTickClick(tickIdx) {
    if (total <= 1) return;
    const target = Math.round((tickIdx / (TICK_COUNT - 1)) * (total - 1));
    onSelectIndex(target);
  }

  const activeNormalized = total > 1 ? activeIndex / (total - 1) : 0.5;
  const activeTickPos = activeNormalized * (TICK_COUNT - 1);

  return (
    <div className="carousel-shell">
      <div className="carousel-mode-bar">
        <span className="carousel-mode-pill">
          <span>{modeLabel}</span>
          <span>&middot;</span>
          <span>
            {String(activeIndex + 1).padStart(2, "0")} /{" "}
            {String(total).padStart(2, "0")}
          </span>
        </span>
      </div>

      <div
        className="carousel-stage"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        {movies.map((movie, idx) => {
          const offset = getCircularOffset(idx, activeIndex, total);
          const isCenter = offset === 0;
          const cleanTitle = formatMovieTitle(movie.title);

          return (
            <div
              key={movie.id ?? `${movie.title}-${idx}`}
              className={`carousel-card ${isCenter ? "is-center" : ""}`}
              style={getCardStyle(offset, isCompact)}
              onClick={() => {
                if (isCenter) {
                  onOpenDossier(movie);
                } else {
                  onSelectIndex(idx);
                }
              }}
              role="button"
              tabIndex={Math.abs(offset) <= 2 ? 0 : -1}
              aria-label={`${cleanTitle} (${movie.year})`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (isCenter) onOpenDossier(movie);
                  else onSelectIndex(idx);
                }
              }}
            >
              {movie.poster_url ? (
                <img
                  src={movie.poster_url}
                  alt={`${cleanTitle} poster`}
                  draggable={false}
                />
              ) : (
                <div className="carousel-fallback">
                  <span className="fb-year">{movie.year}</span>
                  <div className="fb-title">{cleanTitle}</div>
                </div>
              )}

              <div className="carousel-card-dots" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>

              <div className="carousel-card-scrim">
                {isCenter && (
                  <>
                    <div className="carousel-card-tag">
                      {movie.match_percent
                        ? `${movie.match_percent}% MATCH · ${movie.media_type === "series" ? "SERIES" : "FILM"}`
                        : movie.mood_tag || (movie.media_type === "series" ? "TV SERIES" : formatOrigin(movie.origin))}
                    </div>
                    <div className="carousel-card-title">{cleanTitle}</div>
                    <div className="carousel-card-meta">
                      {movie.year} &middot; {movie.media_type === "series" ? "Series" : "Film"} &middot; {formatOrigin(movie.origin)}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="scrubber-row">
        <button
          type="button"
          className="scrubber-arrow"
          onClick={() => stepBy(-1)}
          aria-label="Previous film"
        >
          <ChevronLeftIcon />
        </button>

        <div
          className="waveform-ruler"
          role="slider"
          aria-label="Film showcase scrubber"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={activeIndex + 1}
        >
          {Array.from({ length: TICK_COUNT }).map((_, tickIdx) => {
            const dist = Math.abs(tickIdx - activeTickPos);
            const curve = Math.exp(-(dist * dist) / 28);
            const height = Math.round(7 + curve * 21);
            const isActive = dist < 0.75;
            const isNear = dist < 3.5;

            return (
              <span
                key={tickIdx}
                className={`wave-tick ${isActive ? "active" : isNear ? "near" : ""}`}
                style={{ height: `${height}px` }}
                onClick={() => handleTickClick(tickIdx)}
              />
            );
          })}
        </div>

        <button
          type="button"
          className="scrubber-arrow"
          onClick={() => stepBy(1)}
          aria-label="Next film"
        >
          <ChevronRightIcon />
        </button>
      </div>

      <div className="carousel-caption-hint">
        Click center card for dossier &middot; Drag or use arrows to browse
      </div>
    </div>
  );
}
