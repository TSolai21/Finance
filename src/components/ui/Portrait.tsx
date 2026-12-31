"use client";

import { isPrivate, resolveAttachment } from "@/lib/attachments";
import { useEffect, useState, useLayoutEffect, useRef } from "react";

type Person = { full_name?: string | null; photo_url?: string | null };

let origin: { box: DOMRect; at: number; id: string } | null = null;
export function rememberPortrait(link: HTMLAnchorElement, id: string) {
  const portrait =
    link.querySelector(".ram-portrait") ||
    link.closest("tr")?.querySelector(".ram-portrait");
  if (portrait)
    origin = {
      box: portrait.getBoundingClientRect(),
      at: performance.now(),
      id,
    };
}
export function Portrait({
  person,
  size = 34,
}: {
  person?: Person | null;
  size?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || size !== 88 || !origin) return;
    const { box, at, id } = origin;
    origin = null;
    if (
      performance.now() - at > 1800 ||
      id !== (person as Person & { id?: string })?.id ||
      document.documentElement.dataset.reduce === "yes" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const end = node.getBoundingClientRect();
    if (!end.width || !box.width) return;
    node.animate(
      [
        {
          transformOrigin: "top left",
          transform:
            "translate(" +
            (box.left - end.left) +
            "px," +
            (box.top - end.top) +
            "px) scale(" +
            box.width / end.width +
            ")",
        },
        { transformOrigin: "top left", transform: "none" },
      ],
      { duration: 370, easing: "cubic-bezier(.2,.8,.25,1)" },
    );
  }, [size, person]);
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");
  const source = person?.photo_url?.trim() || "";
  const [resolved, setResolved] = useState({ source: "", url: "" });
  useEffect(() => {
    if (!isPrivate(source)) return;
    let active = true;
    resolveAttachment(source).then(url => {
      if (active) setResolved({ source, url });
    }).catch(() => { /* Keep initials when access is unavailable. */ });
    return () => { active = false; };
  }, [source]);
  const url = isPrivate(source) ? (resolved.source === source ? resolved.url : "") : source;
  const initials =
    person?.full_name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase() || "?";
  const safe =
    /^(https:\/\/|\/(?!\/)|data:image\/(jpeg|png|webp);base64,)/i.test(url);
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={
        safe && failed !== url && loaded !== url
          ? "ram-portrait sk-line"
          : "ram-portrait"
      }
      style={{ width: size, height: size, fontSize: Math.round(size * 0.35) }}
    >
      {safe && failed !== url ? (
        <img
          key={url}
          src={url}
          alt=""
          width={size}
          height={size}
          loading={isPrivate(source) ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(url)}
          onError={() => setFailed(url)}
        />
      ) : (
        initials
      )}
    </span>
  );
}

export function PersonName({ person }: { person?: Person | null }) {
  return (
    <span className="ram-name">
      <Portrait person={person} size={32} />
      <span>{person?.full_name || "Customer"}</span>
    </span>
  );
}
