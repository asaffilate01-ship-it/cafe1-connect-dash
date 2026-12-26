import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { checkDeliveryPostcode, type DeliveryResult } from "@/lib/delivery.functions";
import { ukPostcode } from "@/lib/partner-coverage";

export function useDeliveryCheck() {
  const run = useServerFn(checkDeliveryPostcode);
  const [area, update] = useState<DeliveryResult | null>(null);
  const [areaBusy, pending] = useState(false);
  const version = useRef(0);
  useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  const setArea = useCallback((result: DeliveryResult | null) => {
    version.current++;
    pending(false);
    update(result);
  }, []);
  async function verifyPostcode(value: string) {
    if (areaBusy) return;
    const postcode = ukPostcode(value);
    if (!postcode) {
      setArea({
        ok: false,
        postcode: "",
        message: "Enter a full UK postcode, for example AL1 3JU.",
      });
      return;
    }
    const id = ++version.current;
    pending(true);
    update(null);
    try {
      const result = await run({ data: { postcode } });
      if (id === version.current) update(result);
    } catch {
      if (id === version.current)
        update({
          ok: false,
          postcode,
          message: "Couldn’t check delivery. Try again or choose another option.",
        });
    } finally {
      if (id === version.current) pending(false);
    }
  }
  return { area, areaBusy, setArea, verifyPostcode };
}
