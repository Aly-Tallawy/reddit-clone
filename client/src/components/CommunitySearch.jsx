import { useEffect, useId, useRef, useState } from "react";
import { api } from "../api";
import "../styles/posts.css";

const DEBOUNCE_MS = 200;

const membersText = (count = 0) => `${count} member${count === 1 ? "" : "s"}`;

// "r/ ____" box that searches communities while typing.
// value = the community name. onChange(name, community) runs on typing (community = null) and on picking a result.
export default function CommunitySearch({ value, onChange }) {
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const wrapRef = useRef(null);
  const requestIdRef = useRef(0);
  const listId = useId();

  useEffect(() => {
    const text = value.trim();
    if (!open || !text) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const requestId = ++requestIdRef.current;
    const timer = setTimeout(async () => {
      try {
        const data = await api(
          `/posts/community-search?q=${encodeURIComponent(text)}`,
        );
        if (requestId !== requestIdRef.current) return; // ignore answers to older searches
        setResults(data.communities);
        setHighlighted(0);
      } catch {
        if (requestId === requestIdRef.current) setResults([]);
      } finally {
        if (requestId === requestIdRef.current) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value, open]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) =>
      !wrapRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const pick = (community) => {
    onChange(community.name, community);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open || results.length === 0) {
      if (e.key === "ArrowDown") setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(results[highlighted]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && value.trim();

  return (
    <div className="community-search" ref={wrapRef}>
      <label className="create-community-text">
        <span>r/</span>
        <input
          value={value}
          onChange={(e) => {
            onChange(e.target.value, null);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Search for a community"
          aria-label="Community"
          role="combobox"
          aria-expanded={Boolean(showList)}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          required
        />
      </label>

      {showList && (
        <ul className="community-search-list" id={listId} role="listbox">
          {results.map((c, i) => (
            <li key={c._id}>
              <button
                type="button"
                role="option"
                aria-selected={i === highlighted}
                className={i === highlighted ? "highlighted" : ""}
                onMouseEnter={() => setHighlighted(i)}
                onClick={() => pick(c)}
              >
                <span>r/{c.name}</span>
                <small className="muted">{membersText(c.memberCount)}</small>
              </button>
            </li>
          ))}
          {loading && results.length === 0 && (
            <li className="muted">Searching...</li>
          )}
          {!loading && results.length === 0 && (
            <li className="muted">No communities found</li>
          )}
        </ul>
      )}
    </div>
  );
}
