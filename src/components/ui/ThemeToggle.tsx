"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const key = "ram-finance-v2-theme";


// Join the midpoints with smooth curves so the advancing edge looks like wet paint.
function paintEdge(x: number, y: number, radius: number, phase: number) {
  const points = Array.from({ length: 40 }, (_, i) => {
    const a = i * Math.PI / 20;
    const r = radius * (1 + .05 * Math.sin(5 * a + phase) + .035 * Math.cos(9 * a - phase));
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  const mid = (i: number) => points[i].map((n, j) =>
    ((n + points[(i + 1) % points.length][j]) / 2).toFixed(1)).join(" ");
  const curves = points.map(([px, py], i) =>
    `Q${px.toFixed(1)} ${py.toFixed(1)} ${mid(i)}`).join(" ");
  return `path("M${mid(points.length - 1)} ${curves} Z")`;
}

function clearPaint(root: HTMLElement) {
  delete root.dataset.paint;
  for (const step of ["start", "mid", "end"]) root.style.removeProperty("--paint-" + step);
}

export function ThemeToggle() {
  const pending = useRef<ViewTransition | null>(null);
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

  function toggle(button: HTMLButtonElement) {
    const root = document.documentElement;
    const theme = (root.dataset.paint ?? root.dataset.theme) === "dark" ? "light" : "dark";
    if (pending.current) {
      pending.current.skipTransition();
      pending.current = null;
      clearPaint(root);
    }
    function apply() {
      root.dataset.theme = theme;
      setDark(theme === "dark");
      try { localStorage.setItem(key, theme) } catch { /* Storage may be disabled. */ }
    }

    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      apply();
      return;
    }

    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const organic = CSS.supports("clip-path", 'path("M0 0 Q1 1 2 2 Z")');
    const edge = (r: number, phase: number) => organic
      ? paintEdge(x, y, r, phase)
      : `circle(${r}px at ${x}px ${y}px)`;

    // Scope the snapshot styles to this switch, including rapid repeat clicks.
    root.dataset.paint = theme;
    root.style.setProperty("--paint-start", edge(rect.width / 2, 0));
    root.style.setProperty("--paint-mid", edge(reach * .52, 1.5));
    root.style.setProperty("--paint-end", edge(reach * 1.14, 3));
    const transition = document.startViewTransition(() => {
      if (pending.current === transition) apply();
    });
    pending.current = transition;
    // During snapshot capture browsers can retarget a second tap to the root.
    // Only recover a tap inside this same button while its transition is active.
    function repeat(event: MouseEvent) {
      if (event.target !== root || !button.isConnected || pending.current !== transition) return;
      const bounds = button.getBoundingClientRect();
      if (event.clientX >= bounds.left && event.clientX <= bounds.right &&
          event.clientY >= bounds.top && event.clientY <= bounds.bottom) {
        toggle(button);
      }
    }
    root.addEventListener("click", repeat);
    function cleanup() {
      root.removeEventListener("click", repeat);
      if (pending.current !== transition) return;
      pending.current = null;
      clearPaint(root);
    }
    transition.finished.then(cleanup, cleanup);
  }

  return (
    <button type="button" className="theme-toggle" onClick={event => toggle(event.currentTarget)}
      aria-label="Dark mode" aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}>
      <Moon size={18} aria-hidden="true" />
      <Sun size={18} aria-hidden="true" />
    </button>
  );
}
