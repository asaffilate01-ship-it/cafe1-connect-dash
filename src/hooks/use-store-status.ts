import { ST_ALBANS_SITE } from "@/lib/public-dish";
import { serviceWindow } from "@/lib/st-albans";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  computeStoreStatus,
  type BankHoliday,
  type BusinessSettings,
  type HourRow,
} from "@/lib/business";

export function useStoreStatus() {
  const { data } = useQuery({
    queryKey: ["store-status"],
    staleTime: 60_000,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const [s, h, bh] = await Promise.all([
        supabase.from("business_settings").select("*").eq("site_id",ST_ALBANS_SITE).maybeSingle(),
        supabase.from("business_hours").select("*").order("day_of_week"),
        supabase
          .from("bank_holidays")
          .select("holiday_date, name")
          .gte("holiday_date", today)
          .order("holiday_date"),
      ]);
      return {
        settings: (s.data ?? null) as BusinessSettings | null,
        hours: ((h.data ?? []) as HourRow[]).map((row) => ({
          ...row,
          closed: row.closed || row.day_of_week === 0 || row.day_of_week === 6,
          open_time: row.open_time < "09:00" ? "09:00:00" : row.open_time,
          close_time: row.close_time > "16:00" ? "16:00:00" : row.close_time,
        })),
        holidays: (bh.data ?? []) as BankHoliday[],
      };
    },
  });
  const status = computeStoreStatus(
    data?.hours ?? [],
    data?.settings ?? null,
    new Date(),
    data?.holidays ?? [],
  );
  if (!serviceWindow(new Date())) {
    status.open = false;
    status.nextOpenLabel = undefined;
  }
  return {
    status,
    settings: data?.settings ?? null,
    hours: data?.hours ?? [],
    holidays: data?.holidays ?? [],
  };
}
