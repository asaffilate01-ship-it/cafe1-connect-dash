import { createHmac, timingSafeEqual } from "node:crypto";
export function validEntry(
  raw: string,
  time: string,
  sig: string,
  key: string,
  now = Date.now(),
) {
  if (
    key.length < 32 ||
    !/^\d{13}$/.test(time) ||
    Math.abs(now - Number(time)) > 60000 ||
    !/^[a-f0-9]{64}$/.test(sig)
  )
    return false;
  return timingSafeEqual(
    Buffer.from(sig, "hex"),
    createHmac("sha256", key)
      .update("st-albans.v2." + time + "." + raw)
      .digest(),
  );
}
