/** FG&UA V18 — html.js */
import { httpsURL } from "./urls.js";

export function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(
      /&#(\d+);/g,
      (_, n) => String.fromCodePoint(Number(n))
    )
    .replace(
      /&#x([0-9a-f]+);/gi,
      (_, n) =>
        String.fromCodePoint(parseInt(n, 16))
    );
}

export function attr(tag, name) {
  const pattern = new RegExp(
    "(?:\\s|<)" +
      name +
      "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))",
    "i"
  );

  const match = String(tag || "").match(pattern);

  return match
    ? decodeEntities(
        match[1] ?? match[2] ?? match[3]
      )
    : "";
}

export function textOnly(html) {
  return decodeEntities(
    String(html || "")
      .replace(
        /<script\b[^>]*>[\s\S]*?<\/script>/gi,
        " "
      )
      .replace(
        /<style\b[^>]*>[\s\S]*?<\/style>/gi,
        " "
      )
      .replace(/<[^>]*>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function metaImage(html, pageURL) {
  const tags =
    html.match(/<meta\b[^>]*>/gi) || [];

  const priorities = [
    "og:image:secure_url",
    "og:image",
    "twitter:image:src",
    "twitter:image"
  ];

  for (const priority of priorities) {
    for (const tag of tags) {
      const key = (
        attr(tag, "property") ||
        attr(tag, "name")
      ).toLowerCase();

      if (key !== priority) continue;

      try {
        const url = new URL(
          attr(tag, "content"),
          pageURL
        );

        if (httpsURL(url.href)) {
          return url.href;
        }
      } catch {}
    }
  }

  const links =
    html.match(/<link\b[^>]*>/gi) || [];

  for (const tag of links) {
    if (
      !/\bimage_src\b/i.test(attr(tag, "rel"))
    ) {
      continue;
    }

    try {
      const url = new URL(
        attr(tag, "href"),
        pageURL
      );

      if (httpsURL(url.href)) {
        return url.href;
      }
    } catch {}
  }

  const scripts =
    html.match(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi
    ) || [];

  for (const script of scripts.slice(0, 8)) {
    try {
      const value = JSON.parse(
        script
          .replace(/^<script[^>]*>/i, "")
          .replace(/<\/script>$/i, "")
      );

      const nodes = Array.isArray(value)
        ? value
        : [value];

      for (const node of nodes) {
        const image =
          node.image ||
          node.thumbnailUrl;

        const candidate =
          typeof image === "string"
            ? image
            : Array.isArray(image)
              ? image[0]
              : image?.url;

        if (!candidate) continue;

        const url = new URL(
          candidate,
          pageURL
        );

        if (httpsURL(url.href)) {
          return url.href;
        }
      }
    } catch {}
  }

  return "";
}


/** A short factual description supplied by the official product page. */
export function metaDescription(html) {
  const tags=String(html||"").match(/<meta\b[^>]*>/gi)||[];
  for(const name of ["og:description","description","twitter:description"]){
    for(const tag of tags){
      const key=(attr(tag,"property")||attr(tag,"name")).toLowerCase();
      if(key!==name)continue;
      const value=textOnly(attr(tag,"content")).replace(/\s+/g," ").trim();
      if(value.length>=25 && !/^\s*(?:sign in|log in|cookies? policy)/i.test(value))
        return value.slice(0,440);
    }
  }
  return "";
}
