import { Link } from "@tanstack/react-router";
import { money } from "@/lib/format";

export function MenuCheckout({
  count,
  total,
  canBrowse,
}: {
  count: number;
  total: number;
  canBrowse: boolean;
}) {
  if (!count) return null;
  return (
    <div className="c1-quick-checkout" role="region" aria-label="Order actions">
      {canBrowse && (
        <button
          type="button"
          className="c1-jump"
          onClick={() => document.getElementById("cafe-categories")?.click()}
        >
          Categories
        </button>
      )}
      <Link
        to="/cart"
        search={{ checkout: true }}
        aria-label="Checkout"
        aria-describedby="c1-subtotal"
        className="c1-checkout-link"
      >
        Checkout
        <span id="c1-subtotal" aria-live="polite">
          {count} {count === 1 ? "item" : "items"} · {money(total)}
        </span>
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
