/** FG&UA V18 — proxy.js */
import { imageHostAllowed, normalizeOffer } from "../utils.js";
import { findCover, steamCover } from "./covers.js";
import { cachedDetails } from "./details.js";

export async function imageProxy(request, ctx) {
  const input = new URL(request.url);

  const source =
    input.searchParams.get("source") || "";

  const src =
    input.searchParams.get("url") || "";

  if (!imageHostAllowed(src, source)) {
    return new Response(
      "Invalid image source",
      { status: 400 }
    );
  }

  const key = new Request(input.href);

  const cached = await caches.default
    .match(key)
    .catch(() => null);

  if (cached) return cached;

  try {
    let target = src;
    let response;

    for (let step = 0; step < 3; step++) {
      if (
        !imageHostAllowed(
          target,
          source
        )
      ) {
        return new Response(
          "Invalid image host",
          { status: 400 }
        );
      }

      response = await fetch(target, {
        redirect: "manual",
        headers: {
          Accept:
            "image/avif,image/webp,image/png,image/jpeg,image/*"
        }
      });

      if (
        ![301, 302, 303, 307, 308].includes(
          response.status
        )
      ) {
        break;
      }

      const location =
        response.headers.get("Location");

      if (!location || step === 2) {
        return new Response(
          "Image redirect failed",
          { status: 502 }
        );
      }

      target = new URL(
        location,
        target
      ).href;
    }

    if (!response?.ok) {
      return new Response(
        "Image unavailable",
        { status: 404 }
      );
    }

    const type = (
      response.headers.get("content-type") || ""
    ).split(";")[0].toLowerCase();

    const accepted = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
      "image/gif"
    ];

    if (!accepted.includes(type)) {
      return new Response(
        "Invalid image",
        { status: 404 }
      );
    }

    const length = Number(
      response.headers.get("content-length") || 0
    );

    if (length > 6000000) {
      return new Response(
        "Image too large",
        { status: 413 }
      );
    }

    // Do not trust Content-Length from upstream. Bound the actual streamed
    // bytes too, so public requests cannot force unlimited bandwidth/memory.
    if(!response.body)return new Response("Image unavailable",{status:404});
    const reader=response.body.getReader();
    const chunks=[];let bytesRead=0;
    try{
      while(true){
        const part=await reader.read();
        if(part.done)break;
        bytesRead+=part.value.byteLength;
        if(bytesRead>6000000){
          await reader.cancel().catch(()=>{});
          return new Response("Image too large",{status:413});
        }
        chunks.push(part.value);
      }
    }finally{try{await reader.cancel()}catch{}}
    const imageBytes=new Uint8Array(bytesRead);
    let offset=0;
    for(const chunk of chunks){imageBytes.set(chunk,offset);offset+=chunk.byteLength;}
    const output = new Response(
      imageBytes,
      {
        status: 200,
        headers: {
          "Content-Type": type,
          "Cache-Control":
            "public, max-age=86400",
          "X-Content-Type-Options":
            "nosniff"
        }
      }
    );

    if (ctx?.waitUntil) {
      ctx.waitUntil(
        caches.default.put(
          key,
          output.clone()
        ).catch(() => {})
      );
    }

    return output;
  } catch {
    return new Response(
      "Image unavailable",
      { status: 502 }
    );
  }
}

export async function productPoster(request, ctx) {
  const url = new URL(request.url);

  const offer = normalizeOffer({
    source: url.searchParams.get("source"),
    url: url.searchParams.get("url"),
    title: url.searchParams.get("title") || "Product"
  });

  if (!offer) {
    return new Response(
      "Invalid product",
      { status: 400 }
    );
  }

  const details = await cachedDetails(
    offer,
    ctx
  );

  const candidates = [
    details.image,
    await findCover(offer),
    steamCover(offer)
  ].filter(
    image =>
      image &&
      imageHostAllowed(
        image,
        offer.source
      )
  );

  for (const image of [...new Set(candidates)]) {
    const target = new URL(request.url);

    target.pathname = "/api/image";
    target.search = "";

    target.searchParams.set(
      "source",
      offer.source
    );

    target.searchParams.set(
      "url",
      image
    );

    const result = await imageProxy(
      new Request(target.href),
      ctx
    );

    if (result.ok) return result;
  }

  return new Response(
    "Image not found",
    {
      status: 404,
      headers: {
        "Cache-Control":
          "public, max-age=120"
      }
    }
  );
}
