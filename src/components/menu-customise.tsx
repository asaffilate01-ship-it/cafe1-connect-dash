import { examplePhoto } from "@/lib/dish-photos";
import { DishPrint } from "@/components/dish-print";
import { mealSteps, stepFor, mealCombos } from "@/lib/meal-steps";
import { type CafeRangeId } from "@/lib/cafe-ranges";
import * as Dialog from "@radix-ui/react-dialog";
import { useMemo, useState, useRef } from "react";
import "./counter-extras.css";
import { CafePrint } from "./cafe-print";
import { Leaf, X, Plus, Minus, ShieldCheck, Utensils } from "lucide-react";
import { toast } from "sonner";
import { cart, type CartItem, type CartModifier } from "@/lib/cart";
import { money } from "@/lib/format";
import { groupModifierOptions, selectionInstruction, toggleModifierSelection, validateModifierSelection, type ModifierRule } from "@/lib/modifier-rules";

type CustomiseItem = {
  sourceCategory?: string;
  image_url?: string | null;
  kitchen?: CafeRangeId;
  allergens?: string[] | null;
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  is_veg: boolean;
};
export type Modifier = ModifierRule & {
  description: string | null;
  price_cents: number;
  is_veg: boolean;
};

function DishPhoto({ item }: { item: CustomiseItem }) {
  const own = item.image_url?.trim();
  const example = examplePhoto(item.sourceCategory, item.name);
  const [failed, setFailed] = useState<string[]>([]);
  const src = [own, example].find(url => url && !failed.includes(url));
  if (!src) return null;
  const illustrative = src === example;
  return (
    <figure className="mb-4">
      <img
        key={src}
        src={src}
        alt={illustrative ? `Example of ${item.name}` : item.name}
        className="block max-h-[min(32dvh,280px)] w-full rounded-2xl bg-muted object-contain"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(previous => [...previous, src])}
      />
      {illustrative && (
        <figcaption className="mt-1 text-xs text-muted-foreground">
          Illustrative photo. Portions and sides may vary. Check the description for what’s included.
        </figcaption>
      )}
    </figure>
  );
}

export function CustomiseSheet({
  item,
  mods,
  editing,
  preview,
  onAdded,
  onClose,
}: {
  item: CustomiseItem;
  mods: Modifier[];
  editing?: CartItem;
  preview?: {priced:boolean};
  onAdded?: () => void;
  onClose: () => void;
}) {

  const retiredOptions = editing?.modifiers.filter(old => !mods.some(m => m.id === old.id)) ?? [];
  const [chosen, setChosen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((editing?.modifiers ?? []).filter(option => mods.some(m => m.id === option.id)).map(option => [option.id, true])),
  );
  const [note, setNote] = useState(editing?.notes ?? "");
  const [qty, setQty] = useState(editing?.qty ?? 1);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);

  const groups = useMemo(() => groupModifierOptions(mods), [mods]);
  const steps = mealSteps(groups, item.name);
  const meal = item.kitchen && groups.find(g=>mealCombos(g));
  const sides = meal ? mealCombos(meal) : undefined;
  const [side,setSide] = useState(()=>sides?.find(s=>s.drinks.some(d=>chosen[d.option.id]))?.name);
  const drinks = sides?.find(s=>s.name===side)?.drinks;
  const needsDrink = !!side && !!sides && !drinks?.some(d=>chosen[d.option.id]);
  const [page, setPage] = useState(editing ? steps.length : 0);
  const active = steps[page];
  const content = useRef<HTMLDivElement>(null);
  function move(next: number) {
    setPage(next);
    requestAnimationFrame(() => {
      if (content.current) {
        content.current.scrollTop = 0;
        content.current.focus({preventScroll:true});
      }
    });
  }
  const visible = active ? [active] : groups.filter(g=>!steps.includes(g));
  const selectedIds = useMemo(() => Object.keys(chosen).filter((id) => chosen[id]), [chosen]);
  const selectionErrors = validateModifierSelection(mods, selectedIds);
  if (needsDrink) selectionErrors.push("Choose your drink");

  function pick(group: (typeof groups)[number], modifier: Modifier, on: boolean) {
    setProblem("");
    setChosen((c) => {
      const current = Object.keys(c).filter((id) => c[id]);
      const result = on
        ? toggleModifierSelection(current, group, modifier)
        : { selected: new Set(current.filter((id) => id !== modifier.id)) };
      if (result.error) toast.error(result.error);
      const next: Record<string, boolean> = {};
      for (const id of result.selected) next[id] = true;
      return next;
    });
  }

  const selected: CartModifier[] = mods
    .filter((m) => chosen[m.id])
    .map((m) => ({
      id: m.id,
      name: m.name,
      price_cents: m.price_cents,
      is_veg: m.is_veg,
    }));
  const unit = item.price_cents + selected.reduce((s, m) => s + m.price_cents, 0);
  const optional=groups.filter(g=>!g.required).flatMap(g=>g.modifiers).filter(m=>chosen[m.id]);
  const optionalCost=optional.reduce((sum,m)=>sum+m.price_cents,0);
  const delta=editing?unit*qty-editing.price_cents*editing.qty:0;
  function clearExtras(){
    setProblem("");
    setSide(undefined);
    const removable=new Set(optional.map(m=>m.id));
    setChosen(current=>Object.fromEntries(Object.entries(current).filter(([id])=>!removable.has(id))));
  }
  const changesVegetarianItem = item.is_veg && selected.some((modifier) => !modifier.is_veg);

  function add() {
    if (preview) return;
    if (selectionErrors.length) {
      toast.error(selectionErrors[0]);
      return;
    }
    if (saved) return;
    const error = cart.add(
      {
        kitchen: item.kitchen,
        menu_item_id: item.id,
        name: item.name,
        base_price_cents: item.price_cents,
        modifiers: selected,
        notes: note.trim() || undefined,
      },
      qty,
      editing,
    );
    if (error) { setProblem(error); return; }
    setSaved(true);
    // Public menu cards confirm inline so a floating toast cannot cover View basket.
    if (onAdded) onAdded();
    else toast.success(editing ? "Basket updated" : `Added ${qty} × ${item.name}`);
    onClose();
  }

  return (
    <Dialog.Root open onOpenChange={open=>{if(!open)onClose()}}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/50"/>
        <Dialog.Content aria-modal="true" className="cafe-choices fixed inset-x-0 bottom-0 z-[71] mx-auto flex max-h-[94dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-card shadow-2xl sm:inset-y-0 sm:my-auto sm:h-fit sm:max-h-[88dvh] sm:rounded-3xl">
        <div className="flex items-start gap-3 border-b border-border bg-[oklch(.957_.048_85)] p-4 text-[oklch(.255_.039_179)]">
          <div className="min-w-0 flex-1">

            {preview && <p className="text-xs font-bold uppercase text-primary">Private preview · Allergen review pending</p>}
            <Dialog.Title className="flex items-center gap-2 break-words font-display text-2xl font-bold">
              <DishPrint variant="small" category={item.sourceCategory} name={item.name}/><span className="min-w-0">{item.name}</span>
            </Dialog.Title>
            {!preview && <p aria-live="polite" className="mt-1 text-sm font-medium">
              {money(item.price_cents)} base · {selectionErrors.length ? "Choose required options for total" : money(unit)+" each"}
            </p>}
            {item.description && (
              <p className="mt-1 max-h-[12dvh] overflow-auto text-sm text-muted-foreground">{item.description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-muted"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={content} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {page === 0 && <DishPhoto key={item.id} item={item} />}
          {!!steps.length && <div className="mb-4">
            <div className="flex gap-1.5" aria-hidden>{[...steps,null].map((_,index)=>
              <span key={index} className={`h-1 flex-1 rounded-full ${index<=page?"bg-primary":"bg-muted"}`} />)}</div>
            <p className="mt-3 text-xs font-bold text-primary" aria-live="polite">Step {page+1} of {steps.length+1}</p>
            <h3 className="mt-1 font-display text-xl font-bold">{active ? "Choose your "+stepFor(active.name)?.toLowerCase() : "Review your meal"}</h3>
            {steps.slice(0,page).map((step,index)=>
              <button key={step.name} type="button" onClick={()=>move(index)}
                className="flex min-h-11 w-full items-center justify-between gap-2 border-b text-left text-sm">
                <span>{stepFor(step.name)} · <b>{step.modifiers.find(m=>chosen[m.id])?.name ?? "Choose"}</b></span>
                <span className="font-semibold text-primary">Change</span>
              </button>)}
          </div>}
          {editing && <div className="counter-diff">
            <span>{editing.qty} × in basket <b>{money(editing.price_cents * editing.qty)}</b></span>
            {!selectionErrors.length && <span aria-live="polite">{delta===0 ? "Price unchanged" : money(Math.abs(delta))+(delta>0?" more":" less")}</span>}
          </div>}
          {retiredOptions.length > 0 && (
            <p className="mb-3 text-sm font-semibold text-red-800" role="alert">
              No longer available — {retiredOptions.map(m => m.name).join(", ")}. Updating will remove these options.
            </p>
          )}
          <Dialog.Description className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
            <strong className="block">
              {item.allergens?.length ? `Contains ${item.allergens.join(", ")}` : "Allergen information unavailable"}
            </strong>
            Options may change allergens. For allergies or cross-contact advice, call{" "}
            <a href="tel:+441727753228" className="font-semibold underline">01727 753228</a> before ordering.
          </Dialog.Description>
          {!active && optional.length>0 && !preview && <div className="counter-picked" role="group" aria-label="Selected extras">
            <div><strong>Extras · {money(optionalCost*qty)}{qty>1?" for "+qty:""}</strong>
            <button type="button" onClick={clearExtras}>Clear extras</button></div>
            <p>{optional.map(m=>m.name).join(" · ")}</p>
          </div>}
          {!active && visible.length>0 && !!steps.length && <h3 className="mb-3 font-display text-xl font-bold">Upgrades & extras</h3>}
          {visible.map((g) => {
            if(g===meal && sides) return <fieldset key={g.name} className="mb-5">
              <legend className="font-display text-xl font-bold">Make it a meal</legend>
              <p className="mb-3 text-sm text-muted-foreground">Choose a side and a drink, or keep your dish on its own.</p>
              <div className="counter-sides" style={{gridTemplateColumns:"repeat("+(1+sides.length)+", minmax(0,1fr))"}}>
                {[{name:"On its own",price:0},...sides].map(s=>
                  <button key={s.name} type="button" className="min-h-16 rounded-xl border px-1 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
                    aria-pressed={s.price===0?!side:side===s.name}
                    onClick={()=>{
                      if(s.name===side)return;
                      const old=g.modifiers.find(m=>chosen[m.id]);
                      if(old) pick(g,old,false);
                      setSide(s.price===0?undefined:s.name);
                    }}>
                    {s.name==="Chips"?<CafePrint section="sides"/>:s.name==="Crisps"?<DishPrint variant="tab" name="Crisps"/>:<Utensils size={24} aria-hidden/>}
                    <b>{s.name}</b><span>{s.price?"+"+money(s.price):"No extra"}</span>
                  </button>)}
              </div>
              {drinks && <label className="mt-3 block text-sm font-semibold">
                <span className="counter-drink"><CafePrint section="juice"/>Choose your drink <small>Included</small></span>
                <select aria-label="Choose your drink" required className="mt-1 min-h-12 w-full rounded-xl border bg-card px-3 text-base"
                  value={drinks.find(d=>chosen[d.option.id])?.option.id??""}
                  onChange={e=>{
                    const selected=drinks.find(d=>d.option.id===e.target.value);
                    if(selected)pick(g,selected.option,true);
                  }}>
                  <option value="" disabled>Select a drink</option>
                  {drinks.map(({option,label})=><option key={option.id} value={option.id}>{label}{option.description?" · "+option.description:""}</option>)}
                </select>
              </label>}
            </fieldset>;
            const chosenCount = g.modifiers.filter((m) => chosen[m.id]).length;
            const needs = chosenCount < g.min;
            return (
              <section key={g.name} className="mb-5 counter-options" role="group" aria-label={g.name}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                    {g.name}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                      g.required
                        ? needs
                          ? "bg-primary text-primary-foreground"
                          : "bg-primary-soft text-primary"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {needs ? "Required" : chosenCount ? "Selected" : "Optional"}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">{selectionInstruction(g)}{chosenCount>0 && !g.single && " · "+chosenCount+" selected"}</p>
                <ul className="mt-2 overflow-hidden divide-y divide-border rounded-2xl border border-border">
                  {g.modifiers.map((m) => {
                    const on = !!chosen[m.id];
                    return (
                      <li key={m.id} className={on ? "bg-primary-soft/60" : undefined}>
                        <label className="flex min-h-12 cursor-pointer items-center gap-3 p-3">
                          <input
                            type={g.single ? "radio" : "checkbox"}
                            name={g.single ? `${item.id}-${g.name}` : undefined}
                            checked={on}
                            onChange={(e) => pick(g, m, e.target.checked)}
                            onClick={() => {
                              // Radios in an optional group can be unpicked by re-clicking.
                              if (g.single && !g.required && chosen[m.id]) pick(g, m, false);
                            }}
                            className="h-5 w-5 accent-[var(--color-primary,red)]"
                          />
                          {stepFor(g.name)==="Side" && <DishPrint variant="tab" name={m.name}/>}
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5 font-medium">
                              {m.name}
                              {m.is_veg && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                                  <Leaf className="h-3 w-3" /> Veg
                                </span>
                              )}
                            </span>
                            {m.description && (
                              <span className="block text-xs text-muted-foreground">
                                {m.description}
                              </span>
                            )}
                          </span>
                          <span className="text-sm font-semibold text-primary">
                            {preview && !preview.priced ? "TBC" : g.name.toLowerCase() === "portion" ? money(item.price_cents + m.price_cents) : m.price_cents ? `+${money(m.price_cents)}` : "Included"}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {changesVegetarianItem && (
            <div
              role="status"
              className="mb-4 flex gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950"
            >
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />A selected add-on is not marked
              vegetarian, so this customised item will not be labelled vegetarian.
            </div>
          )}

          {!active && <label className="mt-4 block">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Special instructions
            </span>
            <textarea
              value={note}
              onChange={(e) => { setProblem(""); setNote(e.target.value); }}
              maxLength={200}
              placeholder="e.g. no butter, extra crispy"
              className="mt-2 min-h-16 w-full rounded-xl border border-border bg-background p-3 text-sm"
            />
          </label>}
        </div>

        {problem && <p role="alert" className="px-4 py-2 text-sm font-medium text-red-800">{problem}</p>}
        <div
          className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-border bg-card p-4"
          style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
        >
          {!preview && !active && qty>1 && !selectionErrors.length && <p className="counter-math">{qty} × {money(unit)}{optionalCost>0?" · Extras included "+money(optionalCost*qty):""}</p>}
          {active ? <>
            {page>0 && <button type="button" className="min-h-12 px-2 font-bold" onClick={()=>move(page-1)}>Back</button>}
            <button type="button" disabled={!active.modifiers.some(m=>chosen[m.id])} onClick={()=>move(page+1)}
              className="min-h-12 flex-1 rounded-2xl bg-primary px-3 py-2 font-bold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground">
              {page+1===steps.length?"Review":"Next"} · {preview && !preview.priced ? "Price pending" : money(unit * qty)}
            </button>
          </> : preview ? <button type="button" className="min-h-12 w-full rounded-2xl bg-primary font-bold text-primary-foreground" onClick={onClose}>Close preview · {preview.priced ? money(unit) : "Price pending"}</button> : <>
          <div className="flex items-center gap-1 rounded-full border border-border">
            <button
              disabled={qty <= 1} onClick={() => { setProblem(""); setQty(q => q - 1); }}
              className="grid h-11 w-11 place-items-center rounded-full hover:bg-muted"
              aria-label="Decrease quantity"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-6 text-center font-bold">{qty}</span>
            <button
              disabled={qty >= 50} onClick={() => { setProblem(""); setQty(q => q + 1); }}
              className="grid h-11 w-11 place-items-center rounded-full hover:bg-muted"
              aria-label="Increase quantity"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <button
            onClick={add}
            disabled={saved || selectionErrors.length > 0}
            aria-live="polite"
            className={`min-h-12 min-w-36 flex-1 rounded-2xl px-3 py-2 text-sm font-semibold shadow-brand transition ${
              selectionErrors.length
                ? "cursor-not-allowed bg-muted text-muted-foreground"
                : "bg-primary text-primary-foreground hover:bg-primary-hover"
            }`}
          >
            {selectionErrors.length ? selectionErrors[0] : `${editing ? "Update basket" : "Add to basket"} · ${money(unit * qty)}`}
          </button>
          </>}
        </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
