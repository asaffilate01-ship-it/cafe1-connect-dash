import { lineOffer } from "@/lib/upgrade-offer";
import { money } from "@/lib/format";
import type { CartItem } from "@/lib/cart";
import type { Modifier } from "./menu-customise";
import { ChevronRight, CirclePlus } from "lucide-react";
import { CafePrint } from "./cafe-print";
import "./counter-extras.css";

export function UpgradeButton({
  line,
  item,
  mods,
  open,
  showItem = false,
}: {
  line: CartItem;
  item: { id: string; price_cents: number };
  mods: Modifier[];
  open: (button: HTMLButtonElement) => void;
  showItem?: boolean;
}) {
  const offer = lineOffer(line, item, mods);
  if (!offer) return null;
  return (
    <button
      type="button"
      className="counter-upgrade"
      onClick={(e) => open(e.currentTarget)}
      aria-haspopup="dialog"
    >
      {offer.meal ? (
        <CafePrint section="sides" />
      ) : (
        <CirclePlus aria-hidden size={20} />
      )}
      <span>
        {showItem && (
          <b>
            {line.qty} × {line.name}
            {line.modifiers.length > 0 && (
              <small>{line.modifiers.map((m) => m.name).join(" · ")}</small>
            )}
            {line.notes && <small>{line.notes}</small>}
          </b>
        )}
        {offer.portion
          ? "Upgrade to Regular"
          : offer.meal
            ? "Make it a meal"
            : "Add extras"}
        <small>
          {!offer.portion && "From "}+{money(offer.total)}
          {line.qty > 1 && " for " + line.qty}
        </small>
      </span>
      <ChevronRight aria-hidden size={18} />
    </button>
  );
}
