import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { ChevronRight, X } from "lucide-react";
import { money } from "@/lib/format";
import type { PublicMenu } from "@/lib/public-menu";
import type { CartItem } from "@/lib/cart";
import type { checkoutOffers } from "@/lib/basket-suggestions";
import { DishPrint } from "./dish-print";

type Item = PublicMenu["items"][number];
export function BeforeCheckout({
  offers,
  subtotal,
  close,
  select,
}: {
  offers: ReturnType<typeof checkoutOffers>;
  subtotal: number;
  close: () => void;
  select: (item: Item, line?: CartItem) => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-[71] mx-auto flex max-h-[94dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-xl sm:inset-y-0 sm:my-auto sm:h-fit sm:rounded-3xl">
          <div className="flex items-center justify-between gap-2 border-b p-4">
            <Dialog.Title className="font-display text-2xl font-bold">
              Complete your order
            </Dialog.Title>
            <Dialog.Close
              className="grid size-11 shrink-0 place-items-center rounded-full border"
              aria-label="Back to basket"
            >
              <X size={18} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-4">
            <Dialog.Description className="mb-4 text-sm">
              Optional extras for your basket. Review choices and allergens
              before adding.
            </Dialog.Description>
            {offers.map(({ item, line, custom, price, meal, portion }) => (
              <button
                type="button"
                key={line?.id ?? item.id}
                aria-haspopup="dialog"
                onClick={() => select(item, line)}
                className="mb-2 flex min-h-16 w-full items-center gap-3 rounded-xl border bg-background p-3 text-left hover:border-primary focus-visible:outline-primary"
              >
                <DishPrint
                  photo={item.image_url}
                  category={item.sourceCategory}
                  name={item.name}
                  variant="small"
                />
                <span className="min-w-0 flex-1 break-words text-sm">
                  <strong className="block text-base">
                    {line
                      ? portion
                        ? "Upgrade to Regular"
                        : meal
                          ? "Make it a meal"
                          : "Add extras"
                      : item.name}
                  </strong>
                  {line && (
                    <span className="block">
                      {line.qty} × {line.name}
                      {line.modifiers.map((m) => " · " + m.name)}
                      {line.notes && " · " + line.notes}
                    </span>
                  )}
                  <span className="font-semibold text-primary">
                    {custom ? "From " : ""}+{money(price)}
                    {line && line.qty > 1 && " for " + line.qty}
                  </span>
                </span>
                <ChevronRight size={18} aria-hidden />
              </button>
            ))}
          </div>
          <div
            className="border-t p-4"
            style={{
              paddingBottom: "calc(1rem + env(safe-area-inset-bottom))",
            }}
          >
            <Link
              to="/checkout"
              className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-primary px-3 font-bold text-primary-foreground"
            >
              Continue without extras <span>{money(subtotal)}</span>
            </Link>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Basket subtotal before delivery and discounts
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
