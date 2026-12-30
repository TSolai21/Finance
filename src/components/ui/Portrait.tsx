"use client";

import { useState } from "react";

type Person = { full_name?: string | null; photo_url?: string | null };

export function Portrait({ person, size = 34 }: {
  person?: Person | null;
  size?: number;
}) {
  const [loaded, setLoaded] = useState("");
  const [failed, setFailed] = useState("");
  const url = person?.photo_url?.trim() || "";
  const initials = person?.full_name?.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]).join("").toUpperCase() || "?";
  const safe = /^(https:\/\/|\/(?!\/)|data:image\/(jpeg|png|webp);base64,)/i.test(url);
  return (
    <span aria-hidden="true" className={safe && failed !== url && loaded !== url ? "ram-portrait sk-line" : "ram-portrait"}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.35) }}>
      {safe && failed !== url ? (
        <img key={url} src={url} alt="" width={size} height={size}
          loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onLoad={() => setLoaded(url)} onError={() => setFailed(url)} />
      ) : initials}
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
