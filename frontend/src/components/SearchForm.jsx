import { STARTER_VIBES, formatOrigin } from "../utils/formatters";
import { MinusCircleIcon, SearchIcon, SparklesIcon } from "./Icons";

export default function SearchForm({
  vibe,
  setVibe,
  exclude,
  setExclude,
  origin,
  setOrigin,
  mediaType,
  setMediaType,
  minYear,
  setMinYear,
  topK,
  setTopK,
  origins,
  totalMovies,
  yearRange,
  loading,
  onSearch,
  inputRef,
}) {
  function handleSubmit(e) {
    e.preventDefault();
    onSearch({ vibe, exclude, origin, mediaType, minYear, topK });
  }

  function handleChipClick(chip) {
    setVibe(chip.vibe);
    setExclude(chip.exclude);
    onSearch({
      vibe: chip.vibe,
      exclude: chip.exclude,
      origin,
      mediaType,
      minYear,
      topK,
    });
  }

  return (
    <section id="explore" className="studio-section" aria-label="Semantic Vibe Studio">
      <div className="studio-card">
        <div className="studio-header">
          <div>
            <div className="studio-kicker">+ SEMANTIC VIBE STUDIO</div>
            <h2 className="studio-heading">Compose your atmosphere</h2>
          </div>

          <div className="studio-stats-wrap">
            <div className="view-switcher" role="group" aria-label="Format filter">
              {[
                { value: "", label: "All" },
                { value: "movie", label: "Movies" },
                { value: "series", label: "TV Series" },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`view-tab ${mediaType === opt.value ? "active" : ""}`}
                  onClick={() => setMediaType(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="studio-stats">
              {totalMovies > 0
                ? `${totalMovies.toLocaleString()} titles · ${yearRange.min}–${yearRange.max}`
                : "Connecting to embedding engine..."}
            </div>
          </div>
        </div>

        <form className="vibe-form" onSubmit={handleSubmit}>
          <div className="vibe-inputs-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="vibe">
                <span>Desired Vibe / Premise</span>
                <span className="hint-badge">Semantic embedding</span>
              </label>
              <div className="input-wrap">
                <span className="input-icon">
                  <SearchIcon />
                </span>
                <input
                  ref={inputRef}
                  id="vibe"
                  type="text"
                  className="vibe-input"
                  value={vibe}
                  onChange={(e) => setVibe(e.target.value)}
                  placeholder="e.g., quiet psychological tension on a rainy night"
                  required
                />
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="exclude">
                <span>Steer Away From</span>
                <span className="hint-badge">Optional negative vector</span>
              </label>
              <div className="input-wrap">
                <span className="input-icon">
                  <MinusCircleIcon />
                </span>
                <input
                  id="exclude"
                  type="text"
                  className="vibe-input"
                  value={exclude}
                  onChange={(e) => setExclude(e.target.value)}
                  placeholder="e.g., heavy gore, slapstick"
                />
              </div>
            </div>
          </div>

          <div className="filters-bar">
            <div className="field-group">
              <label className="field-label" htmlFor="origin">
                <span>Cinema / Origin</span>
              </label>
              <select
                id="origin"
                className="vibe-select"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
              >
                <option value="">All Origins</option>
                {origins.map((item) => (
                  <option key={item} value={item}>
                    {formatOrigin(item)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="min-year">
                <span>Release Era</span>
              </label>
              <select
                id="min-year"
                className="vibe-select"
                value={minYear}
                onChange={(e) => setMinYear(e.target.value)}
              >
                <option value="">Any Year ({yearRange.min}–{yearRange.max})</option>
                <option value="2024">2024–{yearRange.max} (Latest)</option>
                <option value="2020">2020 and newer</option>
                <option value="2018">2018 and newer</option>
                <option value="2010">2010 and newer</option>
                <option value="2000">2000 and newer</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="top-k">
                <span>Match Count</span>
              </label>
              <select
                id="top-k"
                className="vibe-select"
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
              >
                <option value={6}>Top 6 titles</option>
                <option value={9}>Top 9 titles</option>
                <option value={12}>Top 12 titles</option>
                <option value={18}>Top 18 titles</option>
              </select>
            </div>

            <button type="submit" className="submit-btn" disabled={loading}>
              <SparklesIcon />
              <span>{loading ? "Embedding..." : "Match Titles"}</span>
            </button>
          </div>
        </form>

        <div className="presets-row">
          <span className="presets-label">Curated vibes:</span>
          {STARTER_VIBES.map((chip) => {
            const isActive = vibe === chip.vibe;
            return (
              <button
                key={chip.label}
                type="button"
                className={`preset-chip ${isActive ? "active" : ""}`}
                onClick={() => handleChipClick(chip)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
