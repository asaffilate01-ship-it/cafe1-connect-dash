import { useEffect, useState } from "react";
import { weeklySpecialAt, type WeeklySpecial } from "@/lib/weekly-specials";

/** Resolve after hydration to avoid server/browser timezone or cache mismatch.
 * Refresh while a menu screen stays open across midnight. */
export function useWeeklySpecial() {
  const [special, setSpecial] = useState<WeeklySpecial | null>(null);
  useEffect(() => {
    const refresh = () => setSpecial(weeklySpecialAt(new Date()));
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return special;
}
