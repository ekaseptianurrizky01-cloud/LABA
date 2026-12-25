"use client";

import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./Icons";

export type LabaTheme = "dark" | "light";

export function applyTheme(theme: LabaTheme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("laba-theme", theme);
  } catch {}
  window.dispatchEvent(new CustomEvent("laba-theme-change", { detail: theme }));
}

export default function ThemeToggle({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [theme, setTheme] = useState<LabaTheme>("dark");

  useEffect(() => {
    const sync = () => {
      const current =
        document.documentElement.dataset.theme === "light" ? "light" : "dark";
      setTheme(current);
    };
    sync();
    window.addEventListener("laba-theme-change", sync);
    return () => window.removeEventListener("laba-theme-change", sync);
  }, []);

  const nextTheme: LabaTheme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      className={
        compact ? "sm ghost theme-toggle-btn" : "ghost theme-toggle-btn"
      }
      aria-label={
        theme === "dark" ? "Beralih ke Mode Terang" : "Beralih ke Mode Gelap"
      }
      title={theme === "dark" ? "Mode Terang" : "Mode Gelap"}
      onClick={() => {
        applyTheme(nextTheme);
        setTheme(nextTheme);
      }}
    >
      {theme === "dark" ? <IconSun size={15} /> : <IconMoon size={15} />}
      <span>{theme === "dark" ? "Terang" : "Gelap"}</span>
    </button>
  );
}
