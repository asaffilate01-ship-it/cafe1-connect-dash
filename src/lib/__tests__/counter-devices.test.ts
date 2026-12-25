import { afterEach, describe, expect, it, vi } from "vitest";
import {
  announceDisplayPresence,
  postToDisplay,
  readCachedDisplayMessage,
  readDisplayPresence,
  subscribeToDisplay,
} from "../customer-display";
import { checkDeviceBridge, openDrawerViaDeviceBridge } from "../device-bridge";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("till and second screen", () => {
  it("keeps mirroring when local storage is blocked and ignores other display heartbeats", () => {
    const channel = { postMessage: vi.fn(), close: vi.fn(), onmessage: vi.fn() };
    class MockChannel {
      constructor() {
        return channel;
      }
    }
    vi.stubGlobal("BroadcastChannel", MockChannel);
    vi.stubGlobal("window", Object.assign(new EventTarget(), { BroadcastChannel: MockChannel }));
    const receive = vi.fn();
    const unsubscribe = subscribeToDisplay(receive);
    announceDisplayPresence(123);
    expect(readDisplayPresence()).toBeNull();
    channel.onmessage({ data: { type: "display_presence", at: 123 } });
    expect(receive).not.toHaveBeenCalled();
    postToDisplay({ type: "idle" });
    expect(channel.postMessage).toHaveBeenCalledWith({ type: "idle" });
    channel.onmessage({ data: { type: "idle" } });
    expect(receive).toHaveBeenCalledExactlyOnceWith({ type: "idle" });
    unsubscribe();
  });

  it("never persists a voucher PIN or replays an expired payment", () => {
    vi.useFakeTimers();
    const storage = new Map<string, string>();
    vi.stubGlobal(
      "window",
      Object.assign(new EventTarget(), {
        localStorage: { setItem: storage.set.bind(storage), getItem: storage.get.bind(storage) },
      }),
    );
    postToDisplay({
      type: "juror_applied",
      code: "demo",
      pin: "1234",
      remaining_cents: 0,
      allocated_cents: 0,
      opted_in: false,
    });
    expect(storage.size).toBe(0);
    const receipt = { type: "paid", method: "split", order_number: 123, total: 600 } as const;
    postToDisplay(receipt);
    expect(readCachedDisplayMessage()).toEqual(receipt);
    vi.advanceTimersByTime(15_001);
    expect(readCachedDisplayMessage()).toEqual({ type: "idle" });
  });

  it("never reports a printer or drawer as ready from a failed or unrelated response", async () => {
    vi.stubGlobal("window", {
      setTimeout,
      clearTimeout,
      localStorage: {
        getItem: () => JSON.stringify({ baseUrl: "https://bridge.invalid", token: "fixture" }),
      },
    });
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    const health = {
      ok: true,
      service: "cafe1-device-bridge",
      printer: { configured: true, transport: "network-escpos" },
    };
    for (const body of [
      { ...health, service: "other" },
      { ...health, printer: { configured: false } },
      { ...health, ok: false },
    ]) {
      request.mockResolvedValueOnce(Response.json(body));
      expect((await checkDeviceBridge()).ok).toBe(false);
    }
    request.mockResolvedValueOnce(Response.json(health));
    expect((await checkDeviceBridge()).ok).toBe(true);
    request.mockResolvedValueOnce(Response.json({ ok: false }));
    expect((await openDrawerViaDeviceBridge()).ok).toBe(false);
    expect(request).toHaveBeenCalledTimes(5);
  });
});
