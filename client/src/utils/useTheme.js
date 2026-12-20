import { useCallback, useEffect, useState } from "react";
import { EVENT, applyTheme, getTheme } from "./theme";

// Current theme plus a toggle. Every component using this hook stays in sync.
export default function useTheme() {
  const [theme, setTheme] = useState(getTheme);

  useEffect(() => {
    const onChange = (e) => setTheme(e.detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);

  const toggle = useCallback(
    () => applyTheme(theme === "dark" ? "light" : "dark"),
    [theme],
  );

  return { theme, toggle };
}
