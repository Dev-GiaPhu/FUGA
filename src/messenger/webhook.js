/** FG&UA V18 — webhook.js */
import { CONFIG } from "../config.js";
import { timestamp } from "../utils.js";
import { messengerHandle } from "./handlers.js";

export async function messengerWebhook(data, env) {
  const jobs = [];

  for (const entry of data.entry || []) {
    for (
      const event of entry.messaging || []
    ) {
      const psid = String(
        event.sender?.id || ""
      );

      if (
        !/^\d{5,30}$/.test(psid) ||
        psid === CONFIG.PAGE_ID ||
        event.message?.is_echo
      ) {
        continue;
      }

      const input =
        event.postback?.payload ||
        event.message?.quick_reply?.payload ||
        event.message?.text;

      if (
        typeof input !== "string" ||
        !input.trim()
      ) {
        continue;
      }

      const eventId = String(
        event.message?.mid ||
        event.postback?.mid ||
        (
          psid +
          ":" +
          event.timestamp +
          ":" +
          input
        )
      ).slice(0, 180);

      jobs.push(
        messengerHandle(
          psid,
          input,
          eventId,
          env
        )
      );
    }
  }

  const results = await Promise.allSettled(
    jobs
  );

  for (const result of results) {
    if (result.status === "rejected") {
      console.error(
        "Messenger error:",
        result.reason
      );
    }
  }
}
