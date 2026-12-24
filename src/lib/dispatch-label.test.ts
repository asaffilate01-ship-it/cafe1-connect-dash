import { expect, it } from "vitest";
import { kitchenSnapshot } from "./market-kitchen";
import { dispatchLabel } from "./dispatch-label";
import { winterMenu } from "./cafe-season";
import { publicDish } from "./public-dish";
import { isPastCleanupThreshold } from "./order-cleanup-policy";
it("separates room and origin without guessing the court", () => {
  const web = { source: "web", pos_terminal: null };
  expect(
    dispatchLabel({
      ...web,
      jury_room: "Jury Rooms — St Albans Magistrates' Court",
    }),
  ).toBe("Jury MC");
  expect(
    dispatchLabel({
      ...web,
      jury_room: "Main Jury Lounge — St Albans Crown Court",
    }),
  ).toBe("Jury CC");
  expect(dispatchLabel({ ...web, court_location: "MAG Room 1" })).toBe("MC");
  expect(dispatchLabel({ ...web, court_location: "Judges room" })).toBe(
    "Judges",
  );
  expect(dispatchLabel({ ...web, pos_terminal: "jury" })).toBe("Jury side");
  expect(dispatchLabel({ ...web, source: "mealdeck" })).toBe(
    "MealDeck website",
  );
});
it("never abandons an unlinked account charge", () => {
  const o = { source: "counter", created_at: "2020-01-01" };
  expect(isPastCleanupThreshold({ ...o, payment_method: "account" })).toBe(
    false,
  );
  expect(isPastCleanupThreshold({ ...o, payment_status: "on_account" })).toBe(
    false,
  );
});
it("excludes deleted dishes and customer details, holds unconfirmed tickets", () => {
  const raw = {
    service_type: "delivery",
    asap: true,
    customer: { phone: "PRIVATE" },
    items: [
      { deleted: true },
      {
        product_name: "Burger",
        quantity: "2.0",
        options: [{ name: "Fries", quantity: 1 }],
      },
    ],
  };
  for (const provider of ["ubereats", "justeat", "deliveroo"]) {
    const t = kitchenSnapshot(raw, provider, "accepted");
    expect(t).toMatchObject({
      state: "review",
      items: [{ name: "Burger", qty: 2, options: ["1 × Fries"] }],
    });
    expect(JSON.stringify(t)).not.toContain("PRIVATE");
    expect(kitchenSnapshot(raw, provider, "cancelled").state).toBe("hold");
    expect(
      kitchenSnapshot({ ...raw, items: [] }, provider, "accepted").state,
    ).toBe("hold");
  }
});
it("retains all proposed options without republishing the special", () => {
  expect(winterMenu).toHaveLength(53);
  expect(winterMenu.map((i) => i.id)).toEqual(winterMenu.map((_, i) => i));
  expect(publicDish("Breakfast Special")).toBeNull();
  expect(publicDish("Mega Breakfast")).toBe("Full English Breakfast");
  expect(
    winterMenu.find((i) => i.name === "Curry box")?.groups.map((g) => g.n),
  ).toEqual(["Choose your curry", "Choose your base", "Add a drink"]);
});
import {pages} from "./access-pages";
it("includes the oldest records and fails closed on a missing page",async()=>{
 const data=Array.from({length:1014},(_,i)=>i)
 const r=await pages(async(a,b)=>({data:data.slice(a,b+1),error:null}))
 expect(r.data).toEqual(data)
 expect((await pages(async(a,b)=>a?{data:null,error:{message:"offline"}}:{data:data.slice(a,b+1),error:null})).data).toBeNull()
})
