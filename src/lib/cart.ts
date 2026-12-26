import { tab } from "./tab";
import { jurySession } from "./jury-session";
import { CAFE_RANGES, type CafeRangeId } from "./cafe-ranges";
import { useSyncExternalStore } from "react";
import { orderContext } from "./order-context";

export type CartModifier = {
  id: string;
  name: string;
  price_cents: number;
  /** Optional for carts saved before modifier dietary classification existed. */
  is_veg?: boolean;
};

export type CartItem = {
  /** Display only. The server resolves products and prices from their IDs. */
  kitchen?: CafeRangeId;
  /** Distinct preparations remain separate even with identical options. */
  id: string;
  menu_item_id: string;
  name: string;
  /** Base item price plus all chosen modifiers. */
  price_cents: number;
  base_price_cents: number;
  qty: number;
  modifiers: CartModifier[];
  notes?: string;
};

export function lineId(menuItemId: string, modifiers: { id: string }[]) {
  const ids = modifiers.map((m) => m.id).sort();
  return ids.length ? `${menuItemId}::${ids.join("+")}` : menuItemId;
}

function preparationId(item:string, modifiers:{id:string}[], notes?:string) {
  const base = lineId(item,modifiers);
  return notes?.trim() ? base+"::note:"+notes.trim() : base;
}

export function basketGroups(items: CartItem[]) {
  const byKitchen = new Map<CafeRangeId | undefined, CartItem[]>();
  for (const line of items) {
    const key = CAFE_RANGES.find(r=>r.id===line.kitchen)?.id;
    const group = byKitchen.get(key);
    if (group) group.push(line);
    else byKitchen.set(key,[line]);
  }
  return Array.from(byKitchen, ([id,lines])=>({
    id, lines, name: CAFE_RANGES.find(r=>r.id===id)?.name ?? "Café 1",
    subtotal: lines.reduce((sum,i)=>sum+i.qty*i.price_cents,0),
    count: lines.reduce((sum,i)=>sum+i.qty,0),
  }));
}

const KEY = "cafe1_cart_v1";
/** Carts are dropped after this much inactivity so a shared/kiosk device never
 *  shows the previous person's basket. */
const TTL_MS = 2 * 60 * 60 * 1000;
type State = { items: CartItem[] };
type Stored = State & { owner?: string | null; updated_at?: number };
/** null = guest. Set from the auth session so one person's basket never
 *  carries over to another account on the same browser. */
let owner: string | null = null;
let state: State = { items: [] };
const listeners = new Set<() => void>();

function load() {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Stored;
      const stale =
        typeof parsed.updated_at === "number" && Date.now() - parsed.updated_at > TTL_MS;
      if (stale) {
        localStorage.removeItem(KEY);
        return;
      }
      owner = parsed.owner ?? null;
      // Migrate older carts that predate modifier support.
      state = {
        items: (parsed.items ?? []).map((i) => ({
          ...i,
          id: preparationId(i.menu_item_id ?? i.id, i.modifiers ?? [], i.notes),
          menu_item_id: i.menu_item_id ?? i.id,
          modifiers: i.modifiers ?? [],
          base_price_cents: i.base_price_cents ?? i.price_cents,
        })),
      };
    }
  } catch {
    // Ignore invalid legacy cart data and start with an empty cart.
  }
}
function persist() {
  if (typeof window === "undefined") return;
  if (jurySession.get() || tab.get()?.judicial) localStorage.removeItem(KEY);
  else localStorage.setItem(
    KEY,
    JSON.stringify({ ...state, owner, updated_at: Date.now() } satisfies Stored),
  );
  // An empty basket means the order setup (dine in / pickup / delivery + time
  // slot) no longer applies — drop it so the next person starts clean.
  if (state.items.length === 0) orderContext.clear();
  listeners.forEach((l) => l());
}
load();

const EMPTY: State = { items: [] };

export const cart = {
  get: () => state,
  /**
   * Attach the basket to the current identity. If the stored basket belongs to
   * a different person (previous signed-in user, or a guest basket left on a
   * shared device before someone signs in), it is discarded.
   */
  syncOwner(userId: string | null) {
    if (owner === (userId ?? null)) return;
    // A guest basket is adopted by the person who signs in on this browser.
    // Anything else (different user, or signing out of an owned basket) is dropped.
    const adopt = owner === null && !!userId;
    owner = userId ?? null;
    if (!adopt) state = { items: [] };
    persist();
  },
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  add(
    item: {
      kitchen?: CafeRangeId;
      menu_item_id: string;
      name: string;
      base_price_cents: number;
      modifiers?: CartModifier[];
      notes?: string;
    },
    qty = 1,
    editing?: CartItem,
  ): string | undefined {
    if (jurySession.get() && item.kitchen) return "Finish your jury order before starting a public basket.";
    // Replace one preparation in a single write. Never empty the basket during an edit.
    if (editing && (!state.items.includes(editing) || editing.menu_item_id !== item.menu_item_id))
      return "Your basket changed. Reopen this item to edit it.";
    const modifiers = item.modifiers ?? [];
    if (modifiers.length > 20) return "Choose up to 20 options for this dish.";
    const id = preparationId(item.menu_item_id, modifiers, item.notes);
    const price_cents = item.base_price_cents + modifiers.reduce((s, m) => s + m.price_cents, 0);
    const remaining = state.items.filter(line => line !== editing);
    const same = remaining.find(line => line.id === id);
    if (same && same.price_cents !== price_cents)
      return "This price has changed. Review the existing item in your basket.";
    if (!Number.isInteger(qty) || qty < 1 || qty + (same?.qty ?? 0) > 50)
      return "Choose up to 50 of the same item.";
    if (!same && remaining.length >= 50) return "Your basket has reached 50 different items.";

    const updated = { ...item, id, modifiers, price_cents, qty: qty + (same?.qty ?? 0) };
    if (same) remaining[remaining.indexOf(same)] = updated;
    else remaining.splice(editing ? state.items.indexOf(editing) : remaining.length, 0, updated);
    state = { items: remaining };
    persist();
  },
  upgrade(id:string,extra:CartModifier) {
    const old=state.items.find(i=>i.id===id);
    if(!old||old.modifiers.some(m=>m.id===extra.id)||old.modifiers.length>=20)return;
    const modifiers=[...old.modifiers,{id:extra.id,name:extra.name,price_cents:extra.price_cents,is_veg:extra.is_veg}];
    const next=preparationId(old.menu_item_id,modifiers,old.notes);
    const same=state.items.find(i=>i.id===next);
    if(same&&(same.notes!==old.notes||same.qty+old.qty>20||same.price_cents!==old.price_cents+extra.price_cents))return;
    state={items:same?state.items.filter(i=>i.id!==id).map(i=>i.id===next?{...i,qty:i.qty+old.qty}:i):state.items.map(i=>i.id===id?{...old,id:next,modifiers,price_cents:old.price_cents+extra.price_cents}:i)};
    persist();
    return true;
  },
  setQty(id: string, qty: number) {
    state = {
      items: state.items.map((i) => (i.id === id ? { ...i, qty } : i)).filter((i) => i.qty > 0),
    };
    persist();
  },
  remove(id: string) {
    state = { items: state.items.filter((i) => i.id !== id) };
    persist();
  },
  clear() {
    state = { items: [] };
    persist();
  },
};

export function useCart() {
  return useSyncExternalStore(
    (cb) => cart.subscribe(cb),
    () => state,
    () => EMPTY,
  );
}
