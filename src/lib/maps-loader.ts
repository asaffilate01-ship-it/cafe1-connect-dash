declare global {
  interface Window {
    google?: typeof google;
    __cafe1MapReady?: () => void;
    gm_authFailure?: () => void;
  }
}

const authFailureListeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.gm_authFailure = () => authFailureListeners.forEach((fn) => fn());
}

export function onMapsAuthFailure(listener: () => void) {
  authFailureListeners.add(listener);
  return () => {
    authFailureListeners.delete(listener);
  };
}

let loaderPromise: Promise<void> | null = null;

export function loadMaps(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.google?.maps) return Promise.resolve();
  if (loaderPromise) return loaderPromise;
  const key = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY;
  const channel = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID;
  if (!key) return Promise.reject(new Error("Maps key missing"));
  loaderPromise = new Promise<void>((resolve, reject) => {
    window.__cafe1MapReady = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${key}&loading=async&callback=__cafe1MapReady${channel ? `&channel=${channel}` : ""}`;
    s.async = true;
    s.onerror = () => {
      s.remove();
      loaderPromise = null;
      reject(new Error("Maps failed to load"));
    };
    document.head.appendChild(s);
  });
  return loaderPromise;
}
