/** FG&UA V18 — api.js */
import { CONFIG } from "../config.js";
import { json } from "../utils.js";

export async function messengerSend(
  psid,
  message,
  env,
  type = "RESPONSE"
) {
  if (!env.PAGE_ACCESS_TOKEN) {
    throw new Error(
      "Missing PAGE_ACCESS_TOKEN"
    );
  }

  const response = await fetch(
    CONFIG.GRAPH +
      "/" +
      CONFIG.PAGE_ID +
      "/messages",
    {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " +
          env.PAGE_ACCESS_TOKEN,
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify({
        recipient: {
          id: psid
        },
        messaging_type: type,
        message
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "Messenger HTTP " +
      response.status +
      ": " +
      (await response.text()).slice(0, 150)
    );
  }

  return true;
}

export function messengerText(
  psid,
  text,
  env,
  quick
) {
  const message = {
    text: String(text).slice(0, 1900)
  };

  if (quick?.length) {
    message.quick_replies = quick;
  }

  return messengerSend(
    psid,
    message,
    env
  );
}
