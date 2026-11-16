import { $, NAMES, completed } from "./state.js";
import { element, source } from "./helpers.js";

/* PRODUCT IMAGE LOADER */

export function posterImage(container, product) {
  const placeholder = element(
    "div",
    undefined,
    "placeholder"
  );

  placeholder.appendChild(
    element(
      "small",
      product.category +
      " / " +
      (
        NAMES[product.source] ||
        product.source
      )
    )
  );

  placeholder.appendChild(
    element(
      "b",
      product.title
    )
  );

  placeholder.appendChild(
    element(
      "small",
      "ĐANG TẢI ẢNH"
    )
  );

  container.appendChild(placeholder);

  const candidates = [];

  for (const offer of product.stores) {
    if (offer.image) {
      const proxy = new URL(
        "/api/image",
        location.origin
      );

      proxy.searchParams.set(
        "source",
        offer.source
      );

      proxy.searchParams.set(
        "url",
        offer.image
      );

      candidates.push(
        proxy.href,
        offer.image
      );
    }

    // Do not crawl the source again for a missing cover on page open.
    // /api/poster remains available for explicit detail requests.

    if (
      source(offer.source) === "STEAM"
    ) {
      const match = offer.url.match(
        /\/app\/(\d+)/
      );

      if (match) {
        candidates.push(
          "https://shared.fastly.steamstatic.com/" +
          "store_item_assets/steam/apps/" +
          match[1] +
          "/header.jpg"
        );
      }
    }
  }

  const urls = [...new Set(candidates)];

  let index = 0;

  function next() {
    if (!container.isConnected) return;

    if (index >= urls.length) {
      placeholder.lastChild.textContent =
        "CHƯA LẤY ĐƯỢC ẢNH CHÍNH THỨC";

      return;
    }

    const image = new Image();

    image.alt =
      "Ảnh " + product.title;

    image.decoding = "async";
    image.loading = "eager";
    image.referrerPolicy = "no-referrer";

    image.onload = () => {
      if (!container.isConnected) return;

      if (image.naturalWidth <= 0) {
        next();
        return;
      }

      const badge = container.querySelector(
        ".ribbon"
      );

      container.replaceChildren(image);

      if (badge) {
        container.appendChild(badge);
      }
    };

    image.onerror = next;

    image.src = urls[index++];
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      entries => {
        if (
          entries.some(
            entry => entry.isIntersecting
          )
        ) {
          observer.disconnect();
          next();
        }
      },
      {
        rootMargin: "380px"
      }
    );

    observer.observe(container);
  } else {
    next();
  }
}

/* DETAILS QUEUE */

const jobs = [];
let activeJobs = 0;

export function processQueue() {
  while (
    activeJobs < 3 &&
    jobs.length
  ) {
    activeJobs++;

    Promise.resolve()
      .then(jobs.shift())
      .catch(() => {})
      .finally(() => {
        activeJobs--;
        processQueue();
      });
  }
}

export function lookupDetails(product, card, renderCard) {
  if (
    !["FREE", "ASSET"].includes(
      product.category
    )
  ) {
    return;
  }

  const missing = product.stores.filter(
    offer => {
      const key =
        offer.id +
        "|" +
        offer.url;

      return (
        !completed.has(key) &&
        (
          !offer.image ||
          !offer.oldPrice ||
          (
            offer.source === "UNITY" &&
            offer.url.includes("publisher-sale")
          )
        )
      );
    }
  );

  if (!missing.length) return;

  Promise.all(
    missing.map(
      offer => {
        completed.add(
          offer.id +
          "|" +
          offer.url
        );

        return new Promise(
          resolve => {
            jobs.push(
              async () => {
                try {
                  const url = new URL(
                    "/api/details",
                    location.origin
                  );

                  url.searchParams.set(
                    "source",
                    offer.source
                  );

                  url.searchParams.set(
                    "url",
                    offer.url
                  );

                  url.searchParams.set(
                    "title",
                    offer.title
                  );

                  const response = await fetch(
                    url.href
                  );

                  const data =
                    await response.json();

                  if (data.ok) {
                    if (data.image) {
                      offer.image = data.image;
                    }

                    if (data.oldPrice) {
                      offer.oldPrice = data.oldPrice;
                    }

                    if (data.endsAt) {
                      offer.endsAt = data.endsAt;
                    }

                    if (
                      data.url &&
                      data.url.startsWith("https://")
                    ) {
                      offer.url = data.url;
                    }
                  }
                } catch {}

                resolve();
              }
            );

            processQueue();
          }
        );
      }
    )
  ).then(
    () => {
      if (card.isConnected) {
        card.replaceWith(
          renderCard(product)
        );
      }
    }
  );
}
