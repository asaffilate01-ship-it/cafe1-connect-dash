import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  juryOperators,
  designateOperator,
} from "@/lib/jury-operators.functions";
import { londonDay } from "@/lib/judicial";
import { toast } from "sonner";

export function JuryOperators() {
  const list = useServerFn(juryOperators);
  const update = useServerFn(designateOperator);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const staff = useQuery({
    queryKey: ["jury-operators"],
    enabled: open,
    gcTime: 0,
    queryFn: () => list(),
  });
  return (
    <details
      className="mt-6 rounded-2xl border bg-card p-4"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer py-2 font-bold">
        Who can enter deliberation orders?
      </summary>
      <p className="my-3 text-sm">
        Managers and designated staff need their own open Jury shift, confirmed
        attendance and a verified court slip for each handover.
      </p>
      {open &&
        (staff.isError ? (
          <p role="alert">Unable to check staff access.</p>
        ) : staff.isPending ? (
          <p>Checking staff…</p>
        ) : staff.data?.length ? (
          staff.data.map((person) => (
            <form
              key={person.id + "-" + person.until}
              className="flex flex-wrap items-center gap-3 border-t py-3"
              onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const revoke =
                  (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) === "revoke";
                if (busy) return;
                setBusy(true);
                try {
                  await update({
                    data: {
                      id: person.id,
                      until: revoke
                        ? null
                        : String(new FormData(form).get("until")),
                    },
                  });
                  await staff.refetch();
                  toast.success(revoke ? "Access removed" : "Access updated");
                } catch {
                  toast.error(
                    "Could not update access. Check the staff role and expiry.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <span className="mr-auto font-semibold">
                {person.name}
                <small className="block font-normal">
                  {person.until && person.until >= londonDay()
                    ? "Designated until " + person.until
                    : "No delegation"}
                </small>
              </span>
              <label>
                End date{" "}
                <input
                  className="min-h-11 rounded-xl border p-2"
                  type="date"
                  name="until"
                  min={londonDay()}
                  required
                  defaultValue={person.until ?? ""}
                />
              </label>
              <button
                disabled={busy}
                className="min-h-11 rounded-full bg-primary px-4 text-primary-foreground"
              >
                Designate
              </button>
              {person.until && (
                <button
                  value="revoke"
                  formNoValidate
                  disabled={busy}
                  className="min-h-11 rounded-full border px-4"
                >
                  Revoke
                </button>
              )}
            </form>
          ))
        ) : (
          <p>No eligible till staff.</p>
        ))}
    </details>
  );
}
