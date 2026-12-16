import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const db = new PGlite();
const id = (n) =>
  "'00000000-0000-4000-8000-" + String(n).padStart(12, "0") + "'";
const s = id(1),
  o = id(2),
  m = id(3),
  a = id(4);
const exec = (q) => db.exec(q);
const row = async (q) => (await db.query(q)).rows[0];
await exec(`create role anon; create role authenticated;create role service_role; create schema cafe1_inbound;create table cafe1_inbound.receipts(location_id text,event_id text,external_order text);
create table sites(id uuid primary key);
create table accounts(id uuid primary key);
create table account_payments(account_id uuid,method text,reference text);
create function cafe1_assert_finance_manager() returns uuid language sql as $$ select ${a}::uuid $$;
create table orders(id uuid primary key,site_id uuid,source text,type text,status text,payment_status text,total_cents int,delivery_fee_cents int,refunded_cents int,delivered_at timestamptz,created_at timestamptz,sumup_transaction_id text,operator_id uuid,inventory_posted_at timestamptz);
create table sumup_settlements(site_id uuid,transaction_code text,fee_cents int,status text,currency text,settlement_type text,amount_cents int);
create table menu_items(id uuid primary key);
create table order_items(order_id uuid,menu_item_id uuid,qty int);
create table inventory_items(id uuid primary key,site_id uuid,active bool,sku text,name text,quantity_on_hand numeric,reorder_level numeric,cost_per_unit_cents int,updated_at timestamptz);
create table stock_movements(id uuid primary key default gen_random_uuid(),site_id uuid, inventory_item_id uuid,movement_type text,quantity_delta numeric,unit_cost_cents int,reason text,reference_type text,reference_id uuid,actor_id uuid);
create table system_alerts(site_id uuid,severity text,category text,title text,detail text,fingerprint text unique,resolved_at timestamptz);
create table recipe_components(inventory_item_id uuid);
insert into sites values(${s});insert into accounts values(${a});insert into menu_items values(${m});
insert into orders values(${o},${s},'mealdeck','delivery','delivered','paid',2200,200,0,'2027-01-04','2027-01-04','test',null,null);
insert into order_items values(${o},${m},2);`);
await exec(
  readFileSync(
    new URL(
      "../supabase/migrations/20261216110500_service_controls.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const report = async () =>
  (
    await row(
      `select cafe1_mealdeck_reconciliation(${s},'2027-01-04','2027-01-04') r`,
    )
  ).r;
assert.equal((await report()).review, 1);
await exec(
  `insert into sumup_settlements values(${s},'test',50,'SUCCESSFUL','GBP','PAYOUT',2200)`,
);
assert.deepEqual(await report(), { matched: 1, review: 0, pence: 293 });
await exec("update orders set refunded_cents=1");
assert.equal((await report()).pence, 0);
await exec(
  "update orders set refunded_cents=0;insert into sumup_settlements select * from sumup_settlements",
);
assert.equal((await report()).review, 1);
await exec(`insert into account_payments values(${a},'card','TEST')`);
await assert.rejects(
  () => exec(`insert into account_payments values(${a},'card',' test ')`),
  /already recorded/,
);
for (const [n, k] of ["set", "cup", "lid"].entries())
  await exec(
    `insert into inventory_items values(${id(n + 5)},${s},true,'${k}','${k}',3,1,5,now());insert into cafe1_inbound.packaging values(${s},'${k}',${id(n + 5)})`,
  );
await exec(
  `insert into cafe1_inbound.hot_drinks values(${m});update orders set inventory_posted_at=now();update orders set inventory_posted_at=now()`,
);
assert.equal(
  Number((await row("select sum(quantity_delta) n from stock_movements")).n),
  -5,
);
assert.equal((await row("select count(*)::int n from system_alerts")).n, 2);
assert.equal(
  (await row("select count(*)::int n from cafe1_inbound.stock_events")).n,
  3,
);
console.log(
  "Passed commission, refund, duplicate, tab, packaging, alert and stock event checks",
);
await db.close();
