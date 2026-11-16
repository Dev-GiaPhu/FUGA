/** FG&UA V18 — urls.js */
import { normalizedSource } from "./base.js";

export function httpsURL(value) {
  try {
    const url = new URL(String(value || ""));

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password
    ) {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
}

export function validStoreURL(value, source) {
  const safe = httpsURL(value);

  if (!safe) return false;

  const url = new URL(safe);
  const host = url.hostname;
  const path = url.pathname;

  switch (source) {
    case "STEAM":
    case "STEAM_FTK":
      return (
        host === "store.steampowered.com" &&
        /^\/app\/\d+(?:\/|$)/.test(path)
      );

    case "EPIC":
      return (
        host === "store.epicgames.com" &&
        /^\/[a-z-]+\/p\/[a-z0-9-]+/i.test(path)
      );

    case "GOG":
      return (
        host === "gog.com" ||
        host === "www.gog.com"
      );

    case "ITCH":
      return (
        /^[a-z0-9-]+\.itch\.io$/i.test(host) &&
        path !== "/"
      );

    case "UNITY":
      return (
        host === "assetstore.unity.com" ||
        host === "marketplace.unity.com"
      );

    case "FAB":
      return (
        host === "www.fab.com" &&
        /^\/listings\/[0-9a-f-]{36}$/i.test(path)
      );

    default:
      return false;
  }
}

export function imageHostAllowed(value, source) {
  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password
    ) {
      return false;
    }

    const host = url.hostname.toLowerCase();

    switch (normalizedSource(source)) {
      case "STEAM":
        return (
          host.endsWith(".steamstatic.com") ||
          host.endsWith(".steamcdn-a.akamaihd.net")
        );

      case "EPIC":
        return (
          host.endsWith(".epicgames.com") ||
          host.endsWith(".akamaized.net") ||
          host.endsWith(".unrealengine.com") ||
          host.endsWith(".graphassets.com")
        );

      case "GOG":
        return (
          host.endsWith(".gog-statics.com") ||
          host.endsWith(".gogcdn.net") ||
          host === "images.gog.com"
        );

      case "ITCH":
        return (
          host.endsWith(".itch.zone") ||
          host.endsWith(".itch.io")
        );

      case "UNITY":
        return (
          host.endsWith(".unity3d.com") ||
          host === "storage.googleapis.com" ||
          host.endsWith(".storage.googleapis.com") ||
          host === "cdn.sanity.io"
        );

      case "FAB":
        return (
          host === "media.fab.com" ||
          host === "static.fab.com"
        );

      default:
        return false;
    }
  } catch {
    return false;
  }
}

export function sameStoreHost(value, source) {
  try {
    const host = new URL(value).hostname;

    if (normalizedSource(source) === "STEAM") {
      return host === "store.steampowered.com";
    }

    if (source === "EPIC") {
      return host === "store.epicgames.com";
    }

    if (source === "GOG") {
      return (
        host === "gog.com" ||
        host === "www.gog.com"
      );
    }

    if (source === "ITCH") {
      return host.endsWith(".itch.io");
    }

    if (source === "UNITY") {
      return (
        host === "assetstore.unity.com" ||
        host === "marketplace.unity.com"
      );
    }

    if (source === "FAB") {
      return host === "www.fab.com";
    }

    return false;
  } catch {
    return false;
  }
}
