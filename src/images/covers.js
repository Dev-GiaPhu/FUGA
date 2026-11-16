/** FG&UA V18 — covers.js */
import { fetchStorePage, imageHostAllowed, metaImage, normalizedSource } from "../utils.js";

export function steamCover(offer) {
  if (
    normalizedSource(offer.source) !== "STEAM"
  ) {
    return "";
  }

  const match = new URL(offer.url)
    .pathname
    .match(/^\/app\/(\d+)/);

  if (!match) return "";

  return (
    "https://shared.fastly.steamstatic.com/" +
    "store_item_assets/steam/apps/" +
    match[1] +
    "/header.jpg"
  );
}

export async function findCover(offer) {
  if (
    offer.image &&
    imageHostAllowed(
      offer.image,
      offer.source
    )
  ) {
    return offer.image;
  }

  const steam = steamCover(offer);

  if (steam) return steam;

  try {
    const page = await fetchStorePage(offer);

    const image = metaImage(
      page.html,
      page.url
    );

    if (
      imageHostAllowed(
        image,
        offer.source
      )
    ) {
      return image;
    }
  } catch {}

  return "";
}
