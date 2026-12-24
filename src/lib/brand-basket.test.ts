import {afterEach,expect,it} from "vitest";
import {basketGroups,cart} from "./cart";
const burger={menu_item_id:"a",name:"Burger",base_price_cents:500,kitchen:"skorch" as const};
const coffee={menu_item_id:"b",name:"Coffee",base_price_cents:200,kitchen:"icova" as const};
afterEach(()=>cart.clear());

it("retains brand and separate instructions through upgrades and quantity changes",()=>{
  cart.add({...burger,notes:"No onions"});
  cart.add(coffee,2);
  cart.add({...burger,notes:"Extra onions"});
  cart.add({...burger,notes:"Extra onions"});
  const items=cart.get().items;
  expect(items).toHaveLength(3);
  expect(cart.upgrade(items[0].id,{id:"chips",name:"Chips",price_cents:100})).toBe(true);
  const groups=basketGroups(cart.get().items);
  expect(groups.map(g=>[g.name,g.count,g.subtotal])).toEqual([["Skorch",3,1600],["Icova",2,400]]);
  expect(groups[0].lines.map(l=>l.notes)).toEqual(["No onions","Extra onions"]);
  cart.remove(items[1].id);
  expect(basketGroups(cart.get().items)).toHaveLength(1);
});

it("keeps old items visible without guessing a brand",()=>{
  cart.add({...burger,kitchen:undefined});
  cart.add(coffee);
  const groups=basketGroups(cart.get().items);
  expect(groups[0].id).toBeUndefined();
  expect(groups.reduce((s,g)=>s+g.subtotal,0)).toBe(700);
});
