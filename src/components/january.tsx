import logo0 from "@/assets/approved-logos/souvano.webp";
import logo1 from "@/assets/approved-logos/paratique.webp";
import logo2 from "@/assets/approved-logos/icova.webp";
import logo3 from "@/assets/approved-logos/tarka-box.webp";
import logo4 from "@/assets/approved-logos/nusara.webp";
import logo5 from "@/assets/approved-logos/pastarivo.webp";
import logo6 from "@/assets/approved-logos/loadd.webp";
import logo7 from "@/assets/approved-logos/skorch.webp";
import logo8 from "@/assets/approved-logos/tavo-chicken.webp";
import logo9 from "@/assets/approved-logos/vyta.webp";
import logo10 from "@/assets/approved-logos/moktl.webp";
import logo11 from "@/assets/approved-logos/rise-and-griddle.webp";
import cafe from "@/assets/cafe1-logo.webp";
const marks: Record<string, string> = {
  classics: cafe,
  dulcis:
    "https://dulciscakes.com/__l5e/assets-v1/e43c96ff-b4ae-4673-b7e4-aab8279ededd/dulcis-logo-transparent.png",
  souvano: logo0,
  paratique: logo1,
  icova: logo2,
  "tarka-box": logo3,
  nusara: logo4,
  pastarivo: logo5,
  loadd: logo6,
  skorch: logo7,
  tarvo: logo8,
  vyta: logo9,
  moktl: logo10,
  "rise-n-griddle": logo11,
};
import { useState, useRef } from "react";
import {
  ShoppingBag,
  Check,
  Minus,
  Plus,
  ArrowRight,
  Clock3,
  Flame,
  Snowflake,
} from "lucide-react";
import hero from "@/assets/cafe1-hero.webp";
import { CAFE_RANGES, rangeLabel, type CafeRangeId } from "@/lib/cafe-ranges";
import { allChecked, lineKey } from "@/lib/line-checks";
import { commissionPence, consumption } from "@/lib/st-albans";
import "./january.css";

const examples: Record<CafeRangeId, [string, number, string, boolean?]> = {
  paratique: ["Masala omelette roll", 445, "Breakfast"],
  "tarka-box": ["Chicken curry with rice", 595, "Lunch"],
  souvano: ["Grilled chicken wrap", 545, "Lunch"],
  loadd: ["Fries", 225, "Lunch"],
  skorch: ["Smash burger", 575, "Lunch"],
  dulcis: ["Chocolate cake slice", 325, "Desserts", true],
  classics: ["Cheese & tomato sandwich", 325, "Lunch", true],
  tarvo: ["Fried chicken tenders", 495, "Lunch"],
  icova: ["Flat white", 275, "Drinks"],
  moktl: ["Virgin mojito", 395, "Drinks", true],
  vyta: ["Fresh orange juice", 295, "Drinks", true],
  pastarivo: ["Tomato penne", 525, "Lunch"],
  nusara: ["Vegetable noodles", 495, "Lunch"],
  "rise-n-griddle": ["Breakfast muffin", 375, "Breakfast"],
};
const sources = ["Café 1", "MealDeck", "Jury voucher", "Judges’ tab"] as const;
type Source = (typeof sources)[number];
type Row = {
  id: string;
  menu_item_id: CafeRangeId;
  name: string;
  qty: number;
  notes: string | null;
  price: number;
  cold: boolean;
};
const money = (n: number) => "£" + (n / 100).toFixed(2);
const stages = ["Menu", "Basket", "Kitchen", "Ready"];
const rooms = [
  "Main jury lounge",
  "Crown Court jury room",
  "Magistrates’ Court jury room",
];
export function January() {
  const [source, change] = useState<Source>("Café 1");
  const [mode, setMode] = useState("Pickup");
  const [stage, go] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [checked, tick] = useState<string[]>([]);
  const [filter, choose] = useState("All");
  const [drink, setDrink] = useState("Water");
  const [room, setRoom] = useState(rooms[0]);
  const [done, finish] = useState(false);
  const [failed, fail] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  const jury = source === sources[2],
    judge = source === sources[3],
    meal = source === sources[1];
  const count = items.reduce((n, i) => n + i.qty, 0);
  const subtotal = items.reduce((n, i) => n + i.price * i.qty, 0);
  const delivery = mode === "Delivery" && !jury && !judge ? 350 : 0;
  const total = subtotal + delivery;
  const complete = allChecked(items, checked);
  const destination = jury
    ? room
    : judge
      ? "Judges room"
      : mode === "Delivery"
        ? "Uber Direct"
        : mode;
  const supplies = consumption(
    items.map((i) => ({
      qty: i.qty,
      cup: i.menu_item_id === "icova",
      recipe: {},
    })),
  );
  function move(n: number) {
    go(n);
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
  }
  function reset(s: Source) {
    change(s);
    setMode("Pickup");
    setItems([]);
    tick([]);
    choose("All");
    setDrink("Water");
    setRoom(rooms[0]);
    finish(false);
    move(0);
  }
  function adjust(id: string, delta: number) {
    setItems(
      items
        .map((i) => (i.id === id ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
    tick([]);
  }
  function add(id: CafeRangeId) {
    const [name, price, , cold] = examples[id];
    if (jury) {
      setItems([
        {
          id,
          menu_item_id: id,
          name,
          price: 550,
          qty: 1,
          notes: "Included drink · " + drink,
          cold: !!cold,
        },
      ]);
      move(1);
    } else if (items.some((i) => i.id === id)) adjust(id, 1);
    else
      setItems([
        ...items,
        {
          id,
          menu_item_id: id,
          name,
          price,
          qty: 1,
          notes: null,
          cold: !!cold,
        },
      ]);
  }
  return (
    <main className="jan">
      <div className="jan-note">
        PREVIEW &nbsp; / &nbsp; Sample menu and prices · No payments or live
        orders
      </div>
      <div className="jan-wrap">
        <header>
          <img src={cafe} alt="Café 1" />
          <span>
            ST ALBANS
            <br />
            CROWN COURT
          </span>
          <button
            className="jan-pill"
            disabled={!count || stage > 1}
            onClick={() => move(1)}
          >
            <ShoppingBag size={18} /> {count} · {money(subtotal)}
          </button>
        </header>
        <div className="jan-steps">
          {stages.map((s, i) => (
            <span key={s} aria-current={i === stage ? "step" : undefined}>
              {i + 1} &nbsp;{s}
            </span>
          ))}
        </div>
        {stage === 0 ? (
          <>
            <section className="jan-hero">
              <div>
                <small>FROM MONDAY 4 JANUARY 2027</small>
                <h1 tabIndex={-1} ref={top}>
                  {jury ? (
                    "Your jury meal."
                  ) : judge ? (
                    "Lunch in chambers."
                  ) : (
                    <>
                      Many menus.
                      <br />
                      One basket.
                    </>
                  )}
                </h1>
                <p>
                  <Clock3 size={17} /> Mon–Fri · 9am–4pm
                </p>
                <p>Closed on bank holidays</p>
              </div>
              <img src={hero} alt="A selection of Café 1 lunches" />
            </section>
            <div className="jan-select">
              {sources.map((s) => (
                <button
                  key={s}
                  aria-pressed={source === s}
                  disabled={count > 0 && source !== s}
                  onClick={() => reset(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            {count > 0 && (
              <button className="jan-link" onClick={() => reset(source)}>
                Clear basket to change service
              </button>
            )}
            {jury ? (
              <section className="jan-box">
                <b>Sample juror already verified</b>
                <p>
                  Choose one meal with water or squash. Handover is inside the
                  court only.
                </p>
                <label>
                  Included drink{" "}
                  <select
                    value={drink}
                    onChange={(e) => setDrink(e.target.value)}
                  >
                    <option>Water</option>
                    <option>Squash</option>
                  </select>
                </label>
              </section>
            ) : judge ? (
              <p>
                Sample judge code verified · Judges room only · Weekly statement
              </p>
            ) : null}
            <h2>
              {jury
                ? "Jury meal deals"
                : meal
                  ? "MealDeck St Albans"
                  : "Explore the menus"}
            </h2>
            {!jury && (
              <div className="jan-select jan-filter">
                {["All", "Breakfast", "Lunch", "Drinks", "Desserts"].map(
                  (s) => (
                    <button
                      key={s}
                      aria-pressed={s === filter}
                      onClick={() => choose(s)}
                    >
                      {s}
                    </button>
                  ),
                )}
              </div>
            )}
            <div className="jan-grid">
              {CAFE_RANGES.filter((r) =>
                jury
                  ? ["souvano", "classics", "pastarivo"].includes(r.id)
                  : (!meal || r.id !== "classics") &&
                    (filter === "All" || examples[r.id][2] === filter),
              ).map((r) => {
                const [name, price] = examples[r.id];
                const qty = items.find((i) => i.id === r.id)?.qty;
                return (
                  <article key={r.id}>
                    <div className="jan-logo">
                      {r.id === "dulcis" && failed ? (
                        <strong>Dulcis</strong>
                      ) : (
                        <img
                          src={marks[r.id]}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => {
                            if (r.id === "dulcis") fail(true);
                          }}
                        />
                      )}
                    </div>
                    <b>{meal ? r.name : rangeLabel(r)}</b>
                    <p>{name}</p>
                    <button
                      className="jan-add"
                      aria-label={"Add " + name}
                      onClick={() => add(r.id)}
                    >
                      {money(jury ? 550 : price)}
                      <span>
                        {qty ? qty + " added" : jury ? "Choose" : "Add"}{" "}
                        <Plus size={16} />
                      </span>
                    </button>
                  </article>
                );
              })}
            </div>
            {count > 0 && (
              <div className="jan-sticky">
                <span role="status">
                  {count
                    ? count +
                      (count === 1 ? " item · " : " items · ") +
                      money(subtotal)
                    : "Choose a sample item"}
                </span>
                <button
                  className="jan-pill"
                  disabled={!count}
                  onClick={() => move(1)}
                >
                  Basket <ArrowRight size={17} />
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <section className="jan-panel">
              <small>{source} · SAMPLE ORDER 104</small>
              <h1 tabIndex={-1} ref={top}>
                {stage === 1
                  ? "Your basket"
                  : stage === 2
                    ? "Kitchen checks"
                    : done
                      ? "Handed over"
                      : "Ready to serve"}
              </h1>
              {stage === 1 &&
                (!jury && !judge ? (
                  <div className="jan-select">
                    {(meal
                      ? ["Pickup", "Delivery"]
                      : ["Pickup", "Delivery", "Dine in"]
                    ).map((m) => (
                      <button
                        key={m}
                        aria-pressed={mode === m}
                        onClick={() => setMode(m)}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                ) : jury ? (
                  <label>
                    Court handover{" "}
                    <select
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                    >
                      {rooms.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                ) : null)}
              <div className="jan-box">
                <b>{destination}</b>
                <p>
                  {jury
                    ? "Jury voucher · check the included drink"
                    : judge
                      ? "House tab · weekly settlement"
                      : stage === 1
                        ? "Checkout simulation"
                        : "Payment simulated"}
                </p>
              </div>
              {items.map((i) => (
                <div key={i.id} className="jan-row">
                  <div>
                    <b>
                      {i.qty} × {i.name}
                    </b>
                    <p>
                      {CAFE_RANGES.find((r) => r.id === i.id)?.name} {i.notes}
                    </p>
                    {stage === 2 && (
                      <span className={i.cold ? "jan-cold" : "jan-hot"}>
                        {i.cold ? <Snowflake size={16} /> : <Flame size={16} />}
                        {i.cold ? "Cold prep" : "Hot prep"}
                      </span>
                    )}
                  </div>
                  {stage === 1 && !jury && (
                    <div className="jan-qty">
                      <button
                        aria-label={"Remove one " + i.name}
                        onClick={() => adjust(i.id, -1)}
                      >
                        <Minus size={16} />
                      </button>
                      <button
                        aria-label={"Add one " + i.name}
                        onClick={() => adjust(i.id, 1)}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  )}
                  {stage === 2 ? (
                    <button
                      className="jan-check"
                      aria-pressed={checked.includes(lineKey(i))}
                      onClick={() =>
                        tick((v) =>
                          v.includes(lineKey(i))
                            ? v.filter((k) => k !== lineKey(i))
                            : [...v, lineKey(i)],
                        )
                      }
                    >
                      <Check size={19} />
                      {checked.includes(lineKey(i)) ? "Checked" : "Check"}
                    </button>
                  ) : (
                    <b>{money(i.price * i.qty)}</b>
                  )}
                </div>
              ))}
              {stage === 1 && (
                <>
                  {delivery > 0 && (
                    <p>Sample delivery fee · {money(delivery)}</p>
                  )}
                  <h2>
                    {jury
                      ? "Voucher covers"
                      : judge
                        ? "Add to weekly tab"
                        : "Total"}{" "}
                    {money(total)}
                  </h2>
                  <button
                    className="jan-pill"
                    disabled={!count}
                    onClick={() => move(2)}
                  >
                    Send test ticket <ArrowRight size={18} />
                  </button>
                  <button className="jan-link" onClick={() => move(0)}>
                    {jury ? "Change meal" : "Back to menus"}
                  </button>
                </>
              )}
              {stage === 2 && (
                <>
                  <p aria-live="polite">
                    {checked.length} of {items.length} lines checked · Confirm
                    every quantity
                  </p>
                  <button
                    className="jan-pill"
                    disabled={!complete}
                    onClick={() => {
                      if (complete) move(3);
                    }}
                  >
                    Mark ready
                  </button>
                  <button
                    className="jan-link"
                    onClick={() => {
                      tick([]);
                      move(1);
                    }}
                  >
                    Edit and recheck
                  </button>
                </>
              )}
              {stage === 3 &&
                (!done ? (
                  <>
                    <button className="jan-pill" onClick={() => finish(true)}>
                      {mode === "Delivery" && !judge && !jury
                        ? "Confirm test delivery"
                        : "Confirm handover"}
                    </button>
                    <button
                      className="jan-link"
                      onClick={() => {
                        tick([]);
                        move(2);
                      }}
                    >
                      Recall ticket
                    </button>
                  </>
                ) : (
                  <>
                    <h2>Sample service summary</h2>
                    <p>
                      {source} · {money(total)}
                    </p>
                    <p>
                      Supplies ·{" "}
                      {Array.from(
                        supplies,
                        ([k, n]) => n + " × " + k.replace("-", " "),
                      ).join(", ")}
                    </p>
                    {meal && delivery > 0 && (
                      <p>
                        MealDeck commission ·{" "}
                        {money(
                          commissionPence({
                            source: "mealdeck",
                            received: total,
                            delivery,
                            cardFee: 35,
                            status: "delivered",
                          }),
                        )}{" "}
                        after delivery and a sample £0.35 card fee.
                      </p>
                    )}
                    <button className="jan-pill" onClick={() => reset(source)}>
                      Start again
                    </button>
                  </>
                ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
