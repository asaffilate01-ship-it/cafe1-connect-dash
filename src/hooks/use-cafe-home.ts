import { useSyncExternalStore } from "react";
import { januaryPreviewHost } from "@/lib/january-host";
const subscribe = () => () => {};
export function useCafeHome() {
  const preview = useSyncExternalStore(
    subscribe,
    () => januaryPreviewHost(window.location.hostname),
    () => false,
  );
  return preview ? "/january" : "/";
}
