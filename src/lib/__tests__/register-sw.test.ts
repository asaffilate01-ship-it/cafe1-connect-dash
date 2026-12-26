import { afterEach, expect, it, vi } from "vitest";
import { registerServiceWorker } from "../register-sw";

function browser(readyState: DocumentReadyState, search = "") {
  const page = new EventTarget();
  const register = vi.fn().mockResolvedValue({});
  const getRegistrations = vi.fn().mockResolvedValue([]);
  vi.stubEnv("PROD", true);
  vi.stubGlobal("navigator", { serviceWorker: { register, getRegistrations } });
  vi.stubGlobal("document", { readyState });
  vi.stubGlobal(
    "window",
    Object.assign(page, {
      self: page,
      top: page,
      location: { hostname: "local.example", search },
    }),
  );
  return { page, register, getRegistrations };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("registers if the page finished loading before hydration", () => {
  const { register } = browser("complete");
  registerServiceWorker();
  expect(register).toHaveBeenCalledExactlyOnceWith("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
});

it("defers registration until load and handles the event once", () => {
  const { page, register } = browser("interactive");
  registerServiceWorker();
  expect(register).not.toHaveBeenCalled();
  page.dispatchEvent(new Event("load"));
  page.dispatchEvent(new Event("load"));
  expect(register).toHaveBeenCalledTimes(1);
});

it("honours the worker opt-out after hydration", () => {
  const { register, getRegistrations } = browser("complete", "?sw=off");
  registerServiceWorker();
  expect(register).not.toHaveBeenCalled();
  expect(getRegistrations).toHaveBeenCalledTimes(1);
});
