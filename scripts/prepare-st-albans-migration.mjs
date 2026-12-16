// Print reviewed SQL for the hosted Drizzle migration. No live connection.
import { readFileSync } from "node:fs";
const files = [
  "20261216094500_judicial_handover",
  "20261216094600_marketplace_receipts",
  "20261216102000_shared_kitchen_checks",
  "20261216110500_service_controls",
  "20261216123000_st_albans_operations",
];
const preflight = `do $$ begin
 if to_regclass('public.cafe1_kitchen_checks') is not null or to_regnamespace('cafe1_inbound') is not null or to_regprocedure('public.cafe1_judicial_until(uuid)') is not null then
 raise exception 'Partial or existing installation. Compare installed changes first.'; end if;
 if exists(select from public.orders where status in ('paid','preparing','ready')) then
 raise exception 'Review open tickets and coordinate all kitchen screens before cutover.'; end if;
end $$;`;
console.log(
  [
    preflight,
    ...files.map((file) =>
      readFileSync(
        new URL("../supabase/migrations/" + file + ".sql", import.meta.url),
        "utf8",
      ),
    ),
  ].join("\n--> statement-breakpoint\n"),
);
