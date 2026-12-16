import { randomUUID } from "node:crypto";
import {
  getCookie,
  setCookie,
  deleteCookie,
} from "@tanstack/react-start/server";
// Keep the issued secret out of JavaScript storage. A different sign-in or rotation invalidates the old handle.
const key = "__Host-cafe1-judicial";
const options = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: "/",
};
export function issueSession(code: string) {
  const handle = "J:" + randomUUID();
  setCookie(key, handle + "." + code, { ...options, maxAge: 1800 });
  return handle;
}
export function issuedCode(handle: string) {
  const [stored, code] = (getCookie(key) ?? "").split(".");
  if (!code || !handle.startsWith("J:") || stored !== handle)
    throw Error("Please enter your judge code again.");
  return code;
}
export function forgetJudge() {
  deleteCookie(key, options);
}
