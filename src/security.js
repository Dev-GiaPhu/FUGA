/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */

export async function verifyMessenger(
  raw,
  signature,
  secret
) {
  if (
    !secret ||
    !/^sha256=[a-f0-9]{64}$/i.test(
      signature || ""
    )
  ) {
    return false;
  }

  const key =
    await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      {
        name: "HMAC",
        hash: "SHA-256"
      },
      false,
      ["verify"]
    );

  const bytes = new Uint8Array(
    signature
      .slice(7)
      .match(/../g)
      .map(
        item =>
          parseInt(item, 16)
      )
  );

  return crypto.subtle.verify(
    "HMAC",
    key,
    bytes,
    raw
  );
}

export function internalAuth(request, secret) {
  if (!secret) return false;

  const received =
    request.headers.get(
      "Authorization"
    ) || "";

  const expected =
    "Bearer " +
    secret;

  if (
    received.length !== expected.length
  ) {
    return false;
  }

  let difference = 0;

  for (
    let index = 0;
    index < received.length;
    index++
  ) {
    difference |=
      received.charCodeAt(index) ^
      expected.charCodeAt(index);
  }

  return difference === 0;
}
