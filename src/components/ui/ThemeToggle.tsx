"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const key = "ram-finance-v2-theme";


export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      let saved;
      try { saved = localStorage.getItem(key) } catch {}
      const active = saved === "dark" || (saved !== "light" && system.matches);
      document.documentElement.dataset.theme = active ? "dark" : "light";
      setDark(active);
    }
    sync();
    system.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      system.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function toggle() {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    setDark(theme === "dark");
    try { localStorage.setItem(key, theme) } catch { /* Storage may be disabled. */ }
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle}
      aria-label="Dark mode" aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}>
      <Moon size={18} aria-hidden="true" />
      <Sun size={18} aria-hidden="true" />
    </button>
  );
}
