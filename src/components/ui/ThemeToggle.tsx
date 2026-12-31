"use client";

import { Palette, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const key = "ram-finance-v2-theme";

// Join the midpoints with smooth curves so the advancing edge looks like wet paint.
function paintEdge(x: number, y: number, radius: number, phase: number) {
  const points = Array.from({ length: 40 }, (_, i) => {
    const a = (i * Math.PI) / 20;
    const r =
      radius *
      (1 + 0.05 * Math.sin(5 * a + phase) + 0.035 * Math.cos(9 * a - phase));
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  const mid = (i: number) =>
    points[i]
      .map((n, j) => ((n + points[(i + 1) % points.length][j]) / 2).toFixed(1))
      .join(" ");
  const curves = points
    .map(([px, py], i) => `Q${px.toFixed(1)} ${py.toFixed(1)} ${mid(i)}`)
    .join(" ");
  return `path("M${mid(points.length - 1)} ${curves} Z")`;
}

function clearPaint(root: HTMLElement) {
  delete root.dataset.paint;
  for (const step of ["start", "mid", "end"])
    root.style.removeProperty("--paint-" + step);
}

export function ThemeToggle() {
  const pending = useRef<ViewTransition | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [choice, setChoice] = useState("system");
  const [reduce, setReduce] = useState(false);
  const [sound, setSound] = useState(false);
  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      let saved;
      try {
        saved = localStorage.getItem(key);
        document.documentElement.dataset.reduce =
          localStorage.getItem("ram21:reduce") || "";
      } catch {}
      const active = saved === "dark" || (saved === "system" && system.matches);
      document.documentElement.dataset.theme = active ? "dark" : "light";
      document.documentElement.dataset.palette = saved || "light";
      setChoice(saved || "light");
      setReduce(document.documentElement.dataset.reduce === "yes");
      try {
        setSound(localStorage.getItem("ram21:sound") === "yes");
      } catch {}
    }
    sync();
    system.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      system.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function toggle(button: HTMLButtonElement, selected: string) {
    const root = document.documentElement;
    const theme =
      selected === "dark" ||
      (selected === "system" &&
        matchMedia("(prefers-color-scheme: dark)").matches)
        ? "dark"
        : "light";
    const rect = button.getBoundingClientRect();
    modal.current?.close();
    if (pending.current) {
      pending.current.skipTransition();
      pending.current = null;
      clearPaint(root);
    }
    function apply() {
      root.dataset.theme = theme;
      root.dataset.palette = selected;
      setChoice(selected);
      try {
        localStorage.setItem(key, selected);
      } catch {
        /* Storage may be disabled. */
      }
    }

    if (
      reduce ||
      !document.startViewTransition ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      apply();
      return;
    }

    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const reach = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y),
    );
    const organic = CSS.supports("clip-path", 'path("M0 0 Q1 1 2 2 Z")');
    const edge = (r: number, phase: number) =>
      organic ? paintEdge(x, y, r, phase) : `circle(${r}px at ${x}px ${y}px)`;

    // Scope the snapshot styles to this switch, including rapid repeat clicks.
    root.dataset.paint = theme;
    root.style.setProperty("--paint-start", edge(rect.width / 2, 0));
    root.style.setProperty("--paint-mid", edge(reach * 0.52, 1.5));
    root.style.setProperty("--paint-end", edge(reach * 1.14, 3));
    const transition = document.startViewTransition(() => {
      if (pending.current === transition) apply();
    });
    pending.current = transition;
    // During snapshot capture browsers can retarget a second tap to the root.
    // Only recover a tap inside this same button while its transition is active.
    function repeat(event: MouseEvent) {
      if (
        event.target !== root ||
        !button.isConnected ||
        pending.current !== transition
      )
        return;
      const bounds = button.getBoundingClientRect();
      if (
        event.clientX >= bounds.left &&
        event.clientX <= bounds.right &&
        event.clientY >= bounds.top &&
        event.clientY <= bounds.bottom
      ) {
        toggle(button, selected);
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
    <>
      <button
        className="theme-toggle"
        aria-label="Appearance"
        title="Appearance"
        type="button"
        onClick={() => modal.current?.showModal()}
      >
        <Palette size={18} />
      </button>
      <dialog ref={modal} className="sheet21" aria-label="Appearance">
        <header>
          <h2>Appearance</h2>
          <button aria-label="Close" onClick={() => modal.current?.close()}>
            <X size={18} />
          </button>
        </header>
        <p>Choose a look for this device.</p>
        {Object.entries({
          light: "Emerald",
          dark: "Midnight",
          sapphire: "Sapphire",
          champagne: "Champagne",
          system: "Use system theme",
        }).map(([value, name], index) => (
          <button
            className="option21"
            key={value}
            aria-pressed={choice === value}
            onClick={(e) => toggle(e.currentTarget, value)}
          >
            <i
              style={{
                background: [
                  "#087c52",
                  "#24252a",
                  "#2353b8",
                  "#a57636",
                  "linear-gradient(45deg,#eee 50%,#333 50%)",
                ][index],
              }}
            />
            {name}
          </button>
        ))}
        <label>
          Reduce motion
          <input
            type="checkbox"
            checked={reduce}
            onChange={() => {
              document.documentElement.dataset.reduce = reduce ? "" : "yes";
              setReduce(!reduce);
              try {
                localStorage.setItem("ram21:reduce", reduce ? "" : "yes");
              } catch {}
            }}
          />
        </label>
        <label>
          Payment sound
          <input
            type="checkbox"
            checked={sound}
            onChange={() => {
              setSound(!sound);
              try {
                localStorage.setItem("ram21:sound", sound ? "" : "yes");
              } catch {}
            }}
          />
        </label>
      </dialog>
    </>
  );
}
