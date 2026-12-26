import { useEffect, useSyncExternalStore } from "react";

const KEY = "cafe1-tab";

export type TabSession = {
  judicial?: boolean;
  expiresAt?: number;
  account_id: string;
  name: string;
  code: string;
} | null;

const listeners = new Set<() => void>();
let cached: TabSession = null;
let hydrated = false;

function read(): TabSession {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as TabSession) : null;
    // Only a freshly verified server response can open a private tab.
    // Ignore handles and display names left by earlier app versions.
    if (stored?.judicial || stored?.code?.startsWith("J:")) {
      window.sessionStorage.removeItem(KEY);
      return null;
    }
    return stored;
  } catch {
    return null;
  }
}

function emit() {
  listeners.forEach((l) => l());
}

export const tab = {
  get(): TabSession {
    if (!hydrated && typeof window !== "undefined") {
      cached = read();
      hydrated = true;
    }
    return cached;
  },
  set(s: TabSession) {
    // Match the maximum lifetime of the server's HTTP-only judge cookie.
    cached = s?.judicial ? { ...s, expiresAt: Date.now() + 30 * 60_000 } : s;
    hydrated = true;
    if (typeof window !== "undefined") {
      if (s && !s.judicial) window.sessionStorage.setItem(KEY, JSON.stringify(s));
      else window.sessionStorage.removeItem(KEY);
    }
    emit();
  },
  clear() {
    this.set(null);
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

export function useTab(): TabSession {
  const current = useSyncExternalStore(
    tab.subscribe.bind(tab),
    tab.get.bind(tab),
    () => null,
  );
  useEffect(() => {
    if (!current?.judicial || !current.expiresAt) return;
    const deadline = current.expiresAt;
    const expire = async () => {
      if (Date.now() < deadline || tab.get() !== current) return;
      const { cart } = await import("./cart");
      if (tab.get() !== current) return;
      cart.clear();
      tab.clear();
    };
    const timer = window.setTimeout(expire, Math.max(0, deadline - Date.now()));
    window.addEventListener("focus", expire);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", expire);
    };
  }, [current]);
  return current;
}
