/** FG&UA V18 — hero.js */
import { HERO_BASE64 } from "../config.js";

export function heroImage(value) {
  const raw = String(value || "").trim();

  if (
    !raw ||
    raw.startsWith("DAN_BASE64_")
  ) {
    return "";
  }

  if (raw.startsWith("data:image/")) {
    return raw;
  }

  const mime = raw.startsWith("/9j/")
    ? "image/jpeg"
    : raw.startsWith("UklGR")
      ? "image/webp"
      : raw.startsWith("AAAA")
        ? "image/avif"
        : "image/png";

  return "data:" + mime + ";base64," + raw;
}

export function heroBannerResponse(index) {
  const source = String(HERO_BASE64[index - 1] || "").trim();
  if (!source || source.startsWith("DAN_BASE64_")) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const raw = source.replace(/^data:image\/[\w.+-]+;base64,/, "");
    const bytes = Uint8Array.from(atob(raw), x => x.charCodeAt(0));
    const mime = raw.startsWith("/9j/") ? "image/jpeg" :
      raw.startsWith("UklGR") ? "image/webp" :
      raw.startsWith("AAAA") ? "image/avif" : "image/png";
    return new Response(bytes, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=604800",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return new Response("Invalid image", { status: 400 });
  }
}
