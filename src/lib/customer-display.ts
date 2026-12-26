export const DISPLAY_CHANNEL = "cafe1-customer-display";
export const DISPLAY_REMOTE_MESSAGE_EVENT = "cafe1:customer-display-remote-message";

const DISPLAY_STATE_KEY = "cafe1-customer-display-state-v2";
const DISPLAY_PRESENCE_KEY = "cafe1-customer-display-presence-v2";
const PAID_REPLAY_MS = 15_000;

export type DisplayLine = { id: string; name: string; price_cents: number; qty: number };

export type DisplayMessage =
  | {
      type: "order";
      lines: DisplayLine[];
      subtotal: number;
      voucher_cents: number;
      discount_cents: number;
      due: number;
      fulfilment: string;
    }
  | {
      type: "paid";
      order_number: number;
      total: number;
      method: "cash" | "card" | "split" | "voucher" | "account";
    }
  | { type: "juror"; url: string }
  | {
      /** Staff-triggered QR takeover (voucher scheme, judges menu, order online…). */
      type: "qr";
      url: string;
      title?: string;
      subtitle?: string;
    }
  | {
      type: "juror_applied";
      code: string;
      pin: string;
      remaining_cents: number;
      allocated_cents: number;
      opted_in: boolean;
    }
  | { type: "idle" };

export type DisplayPresenceMessage = {
  type: "display_presence";
  at: number;
};

export type RemoteSafeDisplayMessage = Extract<
  DisplayMessage,
  { type: "order" | "paid" | "idle" | "qr" }
>;

type CachedDisplayState = {
  saved_at: number;
  message: RemoteSafeDisplayMessage;
};

// Storage may be disabled or full on shared tills. Keep the live channel working.
function readStorage(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A stale sale must not replay if writing the new state exceeded quota.
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage is inaccessible.
    }
  }
}

function openChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) return null;
  try {
    return new BroadcastChannel(DISPLAY_CHANNEL);
  } catch {
    return null;
  }
}

export function isRemoteSafeDisplayMessage(
  message: DisplayMessage,
): message is RemoteSafeDisplayMessage {
  return (
    message.type === "order" ||
    message.type === "paid" ||
    message.type === "idle" ||
    message.type === "qr"
  );
}

function parseCachedState(raw: string | null): CachedDisplayState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CachedDisplayState>;
    if (
      !value.message ||
      typeof value.saved_at !== "number" ||
      !isRemoteSafeDisplayMessage(value.message)
    ) {
      return null;
    }
    if (value.message.type === "paid" && Date.now() - value.saved_at > PAID_REPLAY_MS) {
      return { saved_at: Date.now(), message: { type: "idle" } };
    }
    return value as CachedDisplayState;
  } catch {
    return null;
  }
}

/**
 * Mirrors a till event to the customer display. Basket snapshots are also
 * cached so a display that is opened or refreshed after the basket changed can
 * recover immediately. Voucher credentials are deliberately never persisted.
 */
export function postToDisplay(message: DisplayMessage) {
  if (typeof window === "undefined") return;
  if (isRemoteSafeDisplayMessage(message)) {
    writeStorage(
      DISPLAY_STATE_KEY,
      JSON.stringify({ saved_at: Date.now(), message } satisfies CachedDisplayState),
    );
    window.dispatchEvent(new CustomEvent(DISPLAY_REMOTE_MESSAGE_EVENT, { detail: message }));
  }
  const channel = openChannel();
  channel?.postMessage(message);
  channel?.close();
}

export function readCachedDisplayMessage(): RemoteSafeDisplayMessage | null {
  if (typeof window === "undefined") return null;
  return parseCachedState(readStorage(DISPLAY_STATE_KEY))?.message ?? null;
}

/** Listen across BroadcastChannel and the storage-event fallback. */
export function subscribeToDisplay(
  listener: (message: DisplayMessage) => void,
  options: { replay?: boolean } = {},
): () => void {
  if (typeof window === "undefined") return () => undefined;

  if (options.replay !== false) {
    const cached = parseCachedState(readStorage(DISPLAY_STATE_KEY));
    if (cached) listener(cached.message);
  }

  const channel = openChannel();
  if (channel) {
    channel.onmessage = (event: MessageEvent<DisplayMessage | DisplayPresenceMessage>) => {
      if (event.data && event.data.type !== "display_presence") listener(event.data);
    };
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== DISPLAY_STATE_KEY) return;
    const cached = parseCachedState(event.newValue);
    if (cached) listener(cached.message);
  };
  window.addEventListener("storage", onStorage);

  return () => {
    channel?.close();
    window.removeEventListener("storage", onStorage);
  };
}

/** The display calls this regularly so the till can show a truthful status. */
export function announceDisplayPresence(at = Date.now()) {
  if (typeof window === "undefined") return;
  writeStorage(DISPLAY_PRESENCE_KEY, String(at));
  const channel = openChannel();
  channel?.postMessage({ type: "display_presence", at } satisfies DisplayPresenceMessage);
  channel?.close();
}

export function readDisplayPresence(): number | null {
  if (typeof window === "undefined") return null;
  const value = Number(readStorage(DISPLAY_PRESENCE_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function subscribeToDisplayPresence(listener: (at: number) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const channel = openChannel();
  if (channel) {
    channel.onmessage = (event: MessageEvent<DisplayPresenceMessage | DisplayMessage>) => {
      if (event.data?.type === "display_presence") listener(event.data.at);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== DISPLAY_PRESENCE_KEY) return;
    const at = Number(event.newValue);
    if (Number.isFinite(at) && at > 0) listener(at);
  };
  window.addEventListener("storage", onStorage);
  return () => {
    channel?.close();
    window.removeEventListener("storage", onStorage);
  };
}
