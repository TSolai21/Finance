import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  orientation?: "horizontal" | "vertical";
  showText?: boolean;
  subtitle?: string;
  className?: string;
  textClassName?: string;
}

export function BrandLogo({
  size = "sm",

  showText = true,
  subtitle,
  className = "",
  textClassName = "",
}: BrandLogoProps) {
  return (
    <div
      className={"ramBrand " + className}
      style={{ fontSize: size === "lg" ? 32 : 21 }}
    >
      <svg
        width="26"
        height="26"
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M2 4h16a10 10 0 0 1 5 19l6 6h-9L9 18h9a4 4 0 1 0 0-8H2zM2 13h6v16H2z" />
      </svg>
      {showText && (
        <span className={textClassName}>
          <b>RAM</b> Finance
        </span>
      )}
      {subtitle && <small>{subtitle}</small>}
    </div>
  );
}
