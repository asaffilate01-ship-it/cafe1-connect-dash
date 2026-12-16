import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const actor = "00000000-0000-4000-8000-000000000001",
  site = "cafe1000-0000-4000-8000-000000000001",
  version = "2026-12-16T09:00:00Z";
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
await db.exec(`
create role service_role; create role authenticated;create role anon;
create schema auth;create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create function public.has_role(uuid,text) returns bool language sql as $$select $1='${actor}' and $2='admin'$$;
revoke execute on function public.has_role(uuid,text) from public,anon;
grant execute on function public.has_role(uuid,text) to authenticated;
create schema cafe1_inbound;
create table cafe1_inbound.hot_drinks(menu_id uuid primary key);
create table cafe1_inbound.packaging(site_id uuid,kind text,item_id uuid unique);
create table cafe1_inbound.stock_events(site_id uuid,sent_at timestamptz);
create table cafe1_inbound.receipts(processed_at timestamptz,location_id text,event_id text,external_order text,event_at timestamptz,review_summary jsonb);
create table public.inventory_items(id uuid primary key default gen_random_uuid(),site_id uuid,sku text,name text,unit text,quantity_on_hand numeric,reorder_level numeric,cost_per_unit_cents int,active bool,unique(site_id,sku));
create table public.recipe_components(inventory_item_id uuid);
create table menu_items(id uuid primary key default gen_random_uuid(),site_id uuid,name text,price_cents int,description text,category_id uuid,active bool,is_veg bool,is_beverage bool default false,juror_menu bool default false,updated_at timestamptz default now(),portion_note text,allergens text[],prep_type text,station_code text,prep_seconds int,needs_cooking bool);
create table menu_modifiers(item_id uuid,category_id uuid,name text,price_cents int,group_name text,group_type text,required bool,min_selections int,max_selections int,is_veg bool,active bool default true);
alter table menu_items enable row level security; alter table menu_modifiers enable row level security;
create policy public_items on menu_items for select using(active);
create policy public_mods on menu_modifiers for select using(active);
grant select on menu_items,menu_modifiers to anon,authenticated;
insert into menu_items(site_id,name,price_cents,active,updated_at,is_beverage) values ('${site}','Test food',890,true,'${version}',false),('${site}','Tea',140,true,'${version}',true);`);
await db.exec(
  readFileSync(
    new URL("../supabase/migrations/20261216123000_st_albans_operations.sql", import.meta.url),
    "utf8",
  ),
);
const setup = async (spec, who = actor) =>
  (await one("select cafe1_setup($1,$2) result", [who, JSON.stringify(spec)])).result;
const menu = {
  action: "meal",
  checked: true,
  source: (await one("select id from menu_items where not is_beverage")).id,
  price: 550,
  portion: "Small",
  version,
};
await assert.rejects(setup(menu, site));
await assert.rejects(setup({ ...menu, price: 601 }));
const draft = await setup(menu);
await assert.rejects(setup(menu));
assert.equal((await one("select active from menu_items where juror_menu")).active, false);
const publish = {
  action: "publish",
  checked: true,
  id: draft.id,
  version: (await one("select updated_at::text as v from menu_items where juror_menu")).v,
};
await setup(publish);
await assert.rejects(setup(publish));
assert.equal((await one("select count(*)::int n from menu_modifiers")).n, 2);
for (const role of ["anon", "authenticated"]) {
  await db.exec("set role " + role);
  assert.equal((await one("select count(*)::int n from menu_modifiers")).n, 0);
  assert.equal((await one("select count(*)::int n from menu_items")).n, 2);
  await assert.rejects(setup({ action: "status" }));
  await db.exec("reset role");
}
assert.equal((await setup({ action: "supplies" })).created, 7);
assert.equal((await setup({ action: "supplies" })).created, 0);
const stock = (await one("select jsonb_object_agg(lower(substr(sku,4)),id) s from inventory_items"))
  .s;
const spec = {
  ...stock,
  action: "pack",
  previous: {},
  previousHot: [],
  hot: [(await one("select id from menu_items where is_beverage")).id],
};
await assert.rejects(setup(spec));
await db.exec("update inventory_items set cost_per_unit_cents=5,quantity_on_hand=20");
await assert.rejects(setup({ ...spec, cup: stock.set }));
await assert.rejects(setup({ ...spec, hot: [menu.source] }));
await setup(spec);
await assert.rejects(setup(spec));
const status = await setup({ action: "status" });
assert.equal(status.mapping.cup, stock.cup);
assert.equal(status.history.length, 5);
console.log("Passed draft, price, duplicate, access, privacy, stock and concurrency checks");
const asset = { action: "asset", item: stock.lid, token: actor, previous: null };
await setup(asset);
await assert.rejects(setup(asset));
assert.equal((await setup({ action: "status" })).assets[stock.lid], actor);
await setup({ ...asset, previous: actor, token: null });
assert.deepEqual((await setup({ action: "status" })).assets, {});
await db.exec(
  "insert into cafe1_inbound.receipts values(null,'location','event','order',now(),'{}')",
);
const review = {
  action: "review",
  location: "location",
  event: "event",
  order: "order",
  decision: "tablet",
};
await assert.rejects(setup({ ...review, location: "wrong" }));
await setup(review);
await assert.rejects(setup(review));
assert.equal((await setup({ action: "status" })).receipts, 0);
console.log("Passed asset assignment and one-time marketplace review");
await db.close();
