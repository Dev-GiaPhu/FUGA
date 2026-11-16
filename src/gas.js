/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { json } from "./utils.js";

export async function gasOffers(
  env,
  source = "ALL",
  limit = 100
) {
  if (!env.GAS_URL) {
    throw new Error("Missing GAS_URL");
  }

  const url = new URL(env.GAS_URL);

  url.searchParams.set(
    "action",
    "offers"
  );

  url.searchParams.set(
    "source",
    source
  );

  url.searchParams.set(
    "limit",
    String(limit)
  );

  const response = await fetch(
    url.href,
    {
      redirect: "follow"
    }
  );

  if (!response.ok) {
    throw new Error(
      "Google Apps Script HTTP " +
      response.status
    );
  }

  const data = await response.json();

  if (
    !data.ok ||
    !Array.isArray(data.offers)
  ) {
    throw new Error(
      "Nguồn tổng hợp chưa trả danh sách ưu đãi (kiểm tra phiên bản Google Apps Script)"
    );
  }

  return data;
}

export async function touchSubscriber(
  psid,
  mode,
  preference,
  eventId,
  env
) {
  if (
    !env.GAS_URL ||
    !env.BRIDGE_SECRET
  ) {
    throw new Error(
      "Missing GAS configuration"
    );
  }

  const response = await fetch(
    env.GAS_URL,
    {
      method: "POST",
      redirect: "follow",
      headers: {
        "Content-Type":
          "text/plain;charset=UTF-8"
      },
      body: JSON.stringify({
        action: "touch",
        psid,
        mode,
        preference,
        eventId,
        secret: env.BRIDGE_SECRET
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "GAS HTTP " +
      response.status
    );
  }

  const data = await response.json();

  if (
    !data.ok ||
    typeof data.subscription?.enabled !==
      "boolean"
  ) {
    throw new Error(
      "Invalid subscriber response"
    );
  }

  return data;
}
