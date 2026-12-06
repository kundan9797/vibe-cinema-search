import { useEffect, useRef, useState } from "react";
import { STARTER_VIBES } from "../utils/formatters";
import { CloseIcon, SearchIcon, SparklesIcon } from "./Icons";

export default function SpotlightModal({ open, onClose, onQuickSearch }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function submitQuick(e) {
    e.preventDefault();
    if (!query.trim()) return;
    onQuickSearch(query.trim(), "");
    setQuery("");
    onClose();
  }

  return (
    <div className="spotlight-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="spotlight-box" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span className="studio-kicker" style={{ marginBottom: 0 }}>
            + QUICK SEMANTIC COMMAND
          </span>
          <button
            type="button"
            className="scrubber-arrow"
            style={{ width: 28, height: 28 }}
            onClick={onClose}
            aria-label="Close quick search"
          >
            <CloseIcon size={14} />
          </button>
        </div>

        <form onSubmit={submitQuick} style={{ display: "flex", gap: 10 }}>
          <div className="input-wrap" style={{ flex: 1 }}>
            <span className="input-icon">
              <SearchIcon />
            </span>
            <input
              ref={inputRef}
              type="text"
              className="vibe-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Describe any mood, scene, or premise..."
            />
          </div>
          <button type="submit" className="submit-btn">
            <SparklesIcon />
            <span>Search</span>
          </button>
        </form>

        <div className="presets-row" style={{ marginTop: 14, paddingTop: 14 }}>
          <span className="presets-label">Instant moods:</span>
          {STARTER_VIBES.slice(0, 4).map((chip) => (
            <button
              key={chip.label}
              type="button"
              className="preset-chip"
              onClick={() => {
                onQuickSearch(chip.vibe, chip.exclude);
                onClose();
              }}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
