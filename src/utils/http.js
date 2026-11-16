/** FG&UA V18 — http.js */
import { CONFIG } from "../config.js";
import { sameStoreHost } from "./urls.js";

export async function fetchStorePage(offer) {
  let url = offer.url;

  for (let step = 0; step < 3; step++) {
    if (!sameStoreHost(url, offer.source)) {
      return {
        html: "",
        url
      };
    }

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      6500
    );

    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "User-Agent": "Mozilla/5.0"
        }
      });

      if (
        [301, 302, 303, 307, 308].includes(
          response.status
        )
      ) {
        const location =
          response.headers.get("Location");

        if (!location) {
          return {
            html: "",
            url
          };
        }

        url = new URL(location, url).href;
        continue;
      }

      if (!response.ok) {
        return {
          html: "",
          url
        };
      }

      const type =
        response.headers.get("content-type") || "";

      if (!type.includes("text/html")) {
        return {
          html: "",
          url
        };
      }

      if (!response.body) {
        return {
          html: "",
          url
        };
      }

      const reader = response.body.getReader();

      const chunks = [];
      let total = 0;

      try {
        while (total < 500000) {
          const part = await reader.read();

          if (part.done) break;

          const bytes = part.value.slice(
            0,
            500000 - total
          );

          chunks.push(bytes);
          total += bytes.length;

          if (bytes.length < part.value.length) {
            break;
          }
        }
      } finally {
        try {
          await reader.cancel();
        } catch {}
      }

      const buffer = new Uint8Array(total);

      let offset = 0;

      for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.length;
      }

      return {
        html: new TextDecoder().decode(buffer),
        url
      };
    } catch {
      return {
        html: "",
        url
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    html: "",
    url
  };
}

export async function cachedSecondary(key, loader, ctx, ttl=1800) {
  const cacheKey=new Request(CONFIG.SITE_URL+"api/_secondary?source="+encodeURIComponent(key));
  const cached=await caches.default.match(cacheKey).catch(()=>null);
  if (cached) {try{return await cached.json()}catch{}}
  const result=await loader();
  if (ctx?.waitUntil) ctx.waitUntil(caches.default.put(cacheKey,new Response(JSON.stringify(result),{
    headers:{"Cache-Control":"public,max-age="+(result.length?ttl:180)}
  })).catch(()=>{}));
  return result;
}
