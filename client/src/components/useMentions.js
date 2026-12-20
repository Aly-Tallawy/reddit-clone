import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { api } from "../api";

// A mention starts at a text boundary, never inside an email address.
export const mentionPattern = /(?<![\p{L}\p{N}_@.+-])(@[A-Za-z0-9_]{3,20})(?![A-Za-z0-9_@])/u;

export default function useMentions(content, setContent, disabled) {
  const input = useRef(null);
  const caret = useRef(null);
  const listId = useId();
  const [token, setToken] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [index, setIndex] = useState(0);
  const active = !disabled && token?.text === content ? token : null;

  function close() {
    setToken(null);
    setSuggestions([]);
    setIndex(0);
  }

  function onChange(event) {
    const { value, selectionStart, selectionEnd } = event.target;
    setContent(value);
    close();
    if (disabled || selectionStart !== selectionEnd) return;
    const line = value.slice(0, selectionStart).split("\n").pop();
    if (line.split("`").length % 2 === 0) return;
    const match = line.match(/(?<![\p{L}\p{N}_@.+-])@([A-Za-z0-9_]{1,20})$/u);
    if (!match) return;
    const suffix = value.slice(selectionStart).match(/^[A-Za-z0-9_]*/)[0];
    setToken({
      text: value, query: match[1], cursor: selectionStart,
      start: selectionStart - match[0].length, end: selectionStart + suffix.length,
    });
  }

  useEffect(() => {
    if (!active) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const { users } = await api(`/search?q=${encodeURIComponent(active.query)}`);
        if (stale) return;
        const prefix = active.query.toLowerCase();
        const starts = user => user.username.toLowerCase().startsWith(prefix);
        setSuggestions(users.sort((a, b) => starts(b) - starts(a)).slice(0, 5));
      } catch {
        // Search is optional. A failed lookup must never block writing a comment.
        if (!stale) setSuggestions([]);
      }
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [active]);

  useLayoutEffect(() => {
    if (caret.current === null) return;
    input.current.focus();
    input.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  function choose(user) {
    if (!active) return;
    const tail = content.slice(active.end);
    const before = content.slice(0, active.start) + "@" + user.username + (tail ? "" : " ");
    caret.current = before.length;
    setContent(before + tail);
    close();
  }

  const open = active && suggestions.length > 0;
  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (active && event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (!open || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Enter") {
      event.preventDefault();
      choose(suggestions[index]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setIndex(i => (i + step + suggestions.length) % suggestions.length);
    }
  }

  return {
    listId, index, choose, close, suggestions: open ? suggestions : [],
    inputProps: {
      ref: input, onChange, onKeyDown, onBlur: close,
      onSelect: ({ target }) => {
        if (active && (target.selectionStart !== active.cursor || target.selectionEnd !== active.cursor)) close();
      },
      "aria-autocomplete": "list",
      "aria-controls": open ? listId : undefined,
      "aria-activedescendant": open ? `${listId}-${index}` : undefined,
    },
  };
}
