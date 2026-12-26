import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Tag } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { callOperationsRpc } from "@/lib/ops-rpc";
import { offerText, rememberOffer, selectedOffer, type PublicOffer } from "@/lib/menu-offers";
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetTrigger } from "./ui/sheet";

export function MenuOffers({
  hasDeals,
  onSelect,
  initialOpen,
}: {
  initialOpen?: boolean;
  hasDeals: boolean;
  onSelect: () => void;
}) {
  const [open, setOpen] = useState(!!initialOpen);
  const [saved, setSaved] = useState(selectedOffer);
  const { data, isError, isFetching, isPaused } = useQuery({
    queryKey: ["cafe-menu-offers"],
    enabled: open,
    retry: false,
    refetchOnMount: "always",
    queryFn: () => callOperationsRpc<PublicOffer[]>(supabase, "cafe1_menu_offers"),
  });
  const offers = data?.filter((o) => !o.expires_at || Date.parse(o.expires_at) > Date.now()) ?? [];
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setSaved(selectedOffer());
        setOpen(next);
      }}
    >
      <SheetTrigger>
        <Tag size={15} aria-hidden /> Offers
      </SheetTrigger>
      <SheetContent side="right" className="c1-panel c1-promotions">
        <SheetTitle className="font-display text-3xl">Offers</SheetTitle>
        <SheetDescription className="my-3">
          Choose one code here, then apply it at checkout to check your saving.
        </SheetDescription>
        {hasDeals && (
          <Link
            to="/menu"
            search={{ deals: true }}
            onClick={() => {
              setOpen(false);
              onSelect();
            }}
            className="c1-order my-2"
          >
            Meals up to £6 →
          </Link>
        )}
        {isFetching ? (
          <p role="status">Checking offers…</p>
        ) : isError || isPaused ? (
          <p role="status">
            We can’t check codes right now. You can still enter a code at checkout.
          </p>
        ) : !offers.length ? (
          <p>No public codes today. You can enter a code at checkout.</p>
        ) : (
          offers.map((o) => {
            const { headline, terms } = offerText(o);
            return (
              <article key={o.code}>
                <h3>{headline}</h3>
                {terms && <p>{terms}</p>}
                <button
                  className="c1-tool"
                  aria-pressed={saved === o.code}
                  onClick={() => {
                    const code = saved === o.code ? "" : o.code;
                    if (!rememberOffer(code))
                      return toast.error("Enter the code at checkout on this device.");
                    setSaved(code);
                  }}
                >
                  {saved === o.code ? "Remove" : "Choose"} {o.code}
                </button>
              </article>
            );
          })
        )}
        <button className="c1-text mt-4" onClick={() => setOpen(false)}>
          Back to menu
        </button>
      </SheetContent>
    </Sheet>
  );
}
