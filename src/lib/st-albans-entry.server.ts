import { createHmac, timingSafeEqual } from "node:crypto";
export function validEntry(
  value: string,
  secret: string,
  now = Date.now(),
  maxAge = 120000,
) {
  if (
    secret.length < 32 ||
    !/^st-albans\.\d{13}\.[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(value)
  )
    return false;
  const [, time, , mac] = value.split(".");
  const age = now - Number(time);
  return (
    age >= -5000 &&
    age <= maxAge &&
    timingSafeEqual(
      Buffer.from(mac, "hex"),
      createHmac("sha256", secret).update(value.slice(0, -65)).digest(),
    )
  );
}
export const entryCookie = "__Host-cafe1-entry";
