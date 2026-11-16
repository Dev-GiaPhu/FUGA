/** FG&UA V18 — base.js */
import { CONFIG } from "../config.js";

export function json(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type":
          "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
      }
    }
  );
}

export function tidy(value, length = 200) {
  return String(value ?? "")
    .replace(/[\x00-\x1f]+/g, " ")
    .trim()
    .slice(0, length);
}

export function norm(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function sourceName(value) {
  return CONFIG.NAMES[value] || value;
}

export function normalizedSource(value) {
  return value === "STEAM_FTK"
    ? "STEAM"
    : value;
}

export function timestamp(value) {
  if (!value) return 0;

  const result = Date.parse(value);

  return Number.isFinite(result) ? result : 0;
}

export function dateVN(value) {
  const time = timestamp(value);

  if (!time) return "";

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: CONFIG.TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(time);
}
