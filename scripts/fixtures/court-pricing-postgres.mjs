// Optional fixture: run with PGLITE_MODULE pointing to a local PGlite module
// installed OUTSIDE this repository. Never connects to an external database.
const { PGlite } = await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = (x) => db.exec(x);
const get = async (x) => (await db.query(x)).rows[0];
const actor = "11111111-1111-4111-8111-111111111111",
  shift = "22222222-2222-4222-8222-222222222222",
  food = "33333333-3333-4333-8333-333333333333",
  drink = "44444444-4444-4444-8444-444444444444",
  deal = "55555555-5555-4555-8555-555555555555",
  water = "66666666-6666-4666-8666-666666666666",
  squash = "77777777-7777-4777-8777-777777777777";
const k = (i) => "aaaaaaaa-aaaa-4aaa-8aaa-" + String(i).padStart(12, "0");
await sql(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''test.actor'',true),'''')::uuid';
create function public.has_role(uuid,text) returns boolean language sql stable as 'select $1 is not null';
create type payment_status as enum ('pending','paid','failed','refunded','on_account');
create type order_status as enum ('pending_payment','paid','preparing','ready','completed','cancelled','refunded');
create type order_type as enum ('delivery','collection','dine_in');
create table orders(id uuid primary key default gen_random_uuid(), order_number integer generated always as identity, idempotency_key uuid unique,
  till_shift_id uuid, customer_id uuid, customer_name text, customer_phone text, customer_email text, type order_type default 'collection', table_number text,
  subtotal_cents int default 0, delivery_fee_cents int default 0, discount_cents int default 0, juror_discount_cents int default 0, voucher_cents int default 0, voucher_holder_id uuid,
  total_cents int default 0, status order_status default 'pending_payment', payment_status payment_status default 'pending', payment_method text default 'card',
  pos_terminal text, source text default 'web', schedule_mode text, sumup_transaction_id text, account_id uuid, refunded_cents int default 0,
  points_redeemed int default 0, loyalty_free_drinks_used int default 0, promo_code text);
create table profiles(id uuid primary key, loyalty_points int default 0, free_drinks_available int default 0, free_drinks_redeemed int default 0);
create table promo_codes(code text primary key, discount_type text, discount_value int, first_order_only boolean default false, uses int default 0, max_uses int, active boolean default true);
create function validate_promo_code(text,integer,text,text) returns table(valid boolean) language sql as 'select active and (not first_order_only or $4 is not null) from promo_codes where code=$1';
create function consume_promo_use(text) returns boolean language plpgsql as $$begin update promo_codes set uses=uses+1 where code=$1 and active and (max_uses is null or uses<max_uses);return found;end$$;
create table accounts(id uuid primary key,active boolean default true,credit_limit_cents int);
create table account_payments(account_id uuid,amount_cents int,settled_at timestamptz);
create table till_shifts(id uuid primary key,terminal text,staff_id uuid,closed_at timestamptz);
create table menu_items(id uuid primary key,category_id uuid,name text,price_cents int,active boolean default true,is_beverage boolean default false);
create table menu_modifiers(id uuid primary key,item_id uuid,category_id uuid,name text,price_cents int,active boolean default true,group_name text,group_type text,required boolean,min_selections int,max_selections int,is_exclusive boolean default false);
create table order_items(order_id uuid,menu_item_id uuid,name text,qty int,unit_price_cents int,notes text);
create table order_payments(order_id uuid,method text,amount_cents int,provider text,provider_transaction_id text,received_by uuid);
create table till_cash_events(shift_id uuid,actor_id uuid,order_id uuid,event_type text,amount_cents int,reason text);
create table audit_events(actor_id uuid,action text,entity_type text,entity_id uuid,terminal text,detail jsonb);
-- Synthetic voucher service: real migration invokes this same signature;
-- fixture simulates a locked 571p balance, and zero already-settled use.
create table voucher_holds(token uuid primary key,amount int,order_id uuid);
create table voucher_holders(id uuid primary key,code text);
create table voucher_redemptions(holder_id uuid,amount_cents int,order_id uuid);
create table voucher_events(holder_id uuid,code text,event text,amount_cents int,order_id uuid,detail text);
insert into voucher_holders values ('99999999-9999-4999-8999-999999999999','SYNTHETIC');

create function reserve_juror_voucher(text,text,integer,uuid,text) returns table(holder_id uuid,voucher_code text,reserved_cents int) language plpgsql as $$
begin
 if $2 <> '123456' then raise exception 'bad PIN'; end if;
 insert into voucher_holds(token,amount) values($4,least($3,case when $1='USED' then 0 else 571 end));
 return query select '99999999-9999-4999-8999-999999999999'::uuid,$1,least($3,case when $1='USED' then 0 else 571 end);
end $$;
create function attach_juror_voucher_reservation(uuid,uuid) returns boolean language plpgsql as $$begin update voucher_holds set order_id=$2 where token=$1;
if not found then return false; end if;
insert into voucher_redemptions select '99999999-9999-4999-8999-999999999999'::uuid,amount,$2 from voucher_holds where token=$1;
return true;end$$;
insert into auth.users values ('${actor}','synthetic@example.invalid',now());
insert into profiles values ('${actor}',200,2,0);
insert into till_shifts values ('${shift}','public','${actor}',null);
insert into menu_items(id,name,price_cents,is_beverage) values ('${food}','Food',800,false),('${drink}','Drink',200,true),('${deal}','Deal',600,false);
insert into menu_modifiers(id,item_id,name,price_cents,group_name,group_type,required,min_selections,max_selections)
values ('${water}','${deal}','Water',0,'Included drink','single',true,1,1),('${squash}','${deal}','Squash',0,'Included drink','single',true,1,1);
select set_config('test.actor','${actor}',false);
`);
await sql(
  readFileSync(
    new URL(
      "../../supabase/migrations/20261216120000_court_pricing_reconciliation.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
let checks = 0;
function eq(ob, expected) {
  assert.deepEqual(ob, expected);
  checks++;
}
async function rejects(q, re) {
  await assert.rejects(() => sql(q), re);
  checks++;
}
const items = JSON.stringify([
  { menu_item_id: food, qty: 1 },
  { menu_item_id: drink, qty: 1 },
]);
const offer = JSON.stringify([
  { menu_item_id: deal, qty: 1, modifier_ids: [water] },
  { menu_item_id: drink, qty: 1 },
]);
const order = (i, v, pin, manual, expected, body = items) =>
  `select * from prepare_counter_order_priced('${k(i)}','${shift}','Synthetic','collection','','public','${v}','${pin}','reader','','${body}',${manual ? "'percent',10,'synthetic'" : "null,0,null"},${expected ?? "null"})`;
eq((await get("select cafe1_food_first_discount(800,571) as d")).d, 23);
eq((await get("select cafe1_food_first_discount(500,571) as d")).d, 0);
eq((await get("select cafe1_food_first_discount(1500,1217) as d")).d, 28);
const q = await get(order(1, "JURY", "123456", false, 406));
eq([q.total_cents, q.voucher_cents, q.juror_discount_cents], [406, 571, 23]);
eq((await get(order(1, "JURY", "123456", false, 406))).order_id, q.order_id);
eq((await get("select count(*)::int as n from voucher_holds")).n, 1);
await rejects(order(2, "JURY", "123456", true, null), /cannot combine/);
await rejects(order(3, "JURY", "123456", false, 405), /price or allowance changed/);
eq((await get("select count(*)::int as n from voucher_holds")).n, 1);
await rejects(order(4, "JURY", "999999", false, null), /bad PIN/);
const dq = await get(order(5, "", "", true, 780, offer));
eq(dq.total_cents, 780);
await rejects(
  order(6, "", "", false, null, JSON.stringify([{ menu_item_id: deal, qty: 1 }])),
  /add-on selection/,
);
const zq = await get(order(7, "USED", "123456", false, 920));
eq([zq.voucher_cents, zq.juror_discount_cents, zq.total_cents], [0, 80, 920]);
await sql(`insert into accounts values ('${k(100)}',true,500),('${k(101)}',true,0)`);
await sql(
  `insert into orders(account_id,total_cents,payment_status) values ('${k(100)}',500,'on_account')`,
);
await rejects(
  `insert into orders(account_id,total_cents,payment_status) values ('${k(100)}',1,'on_account')`,
  /credit limit/,
);
await rejects(
  `insert into orders(account_id,total_cents,payment_status) values ('${k(101)}',1,'on_account')`,
  /credit limit/,
);
await rejects(
  `update orders set account_id='${k(100)}',payment_status='on_account' where id='${q.order_id}'`,
  /cannot be moved/,
);
const snapshot = JSON.stringify({
  version: "court-pricing-v1",
  promoTerms: { type: "percent", value: 10 },
});
await sql(`insert into promo_codes values ('ONE','percent',10,true,0,2,true)`);
const reward = (
  i,
  points,
  free,
  promo = "null",
) => `insert into orders(id,customer_id,subtotal_cents,total_cents,points_redeemed,loyalty_free_drinks_used,promo_code,pricing_snapshot)
 values ('${k(i)}','${actor}',1000,750,${points},${free},${promo},'${snapshot}')`;
await sql(reward(10, 200, 0));
eq((await get(`select loyalty_points as p from profiles where id='${actor}'`)).p, 0);
await rejects(reward(11, 50, 0), /balance changed/);
await sql(`update orders set payment_status='failed' where id='${k(10)}'`);
await sql(`update orders set payment_status='failed' where id='${k(10)}'`);
eq((await get(`select loyalty_points as p from profiles where id='${actor}'`)).p, 200);
await sql(reward(12, 0, 2));
eq((await get(`select free_drinks_available as f from profiles where id='${actor}'`)).f, 0);
await rejects(reward(13, 0, 1), /balance changed/);
await sql(`update orders set payment_status='failed' where id='${k(12)}'`);
eq((await get(`select free_drinks_available as f from profiles where id='${actor}'`)).f, 2);
await sql(reward(14, 0, 0, "'ONE'"));
eq((await get("select uses from promo_codes where code='ONE'")).uses, 1);
await rejects(reward(15, 0, 0, "'ONE'"), /First-order/);
await sql(`update orders set payment_status='failed' where id='${k(14)}'`);
eq((await get("select uses from promo_codes where code='ONE'")).uses, 0);
const stored = (await get(`select pricing_snapshot as p from orders where id='${q.order_id}'`)).p;
eq(
  stored.lines.reduce((x, l) => x + l.personalCents, 0),
  406,
);
eq(
  stored.lines.reduce((x, l) => x + l.voucherCents, 0),
  571,
);
eq(
  stored.lines.reduce((x, l) => x + l.jurorDiscountCents, 0),
  23,
);
await rejects(
  `update orders set pricing_snapshot='{}' where id='${q.order_id}'`,
  /snapshot cannot be changed/,
);
const token = k(500),
  wid = k(501);
await sql(`insert into voucher_holds values ('${token}',571,null)`);
await sql(`insert into orders(id,subtotal_cents,total_cents,voucher_cents,voucher_holder_id,pricing_snapshot,pricing_voucher_reservation_token)
values ('${wid}',800,229,571,'99999999-9999-4999-8999-999999999999','{"version":"court-pricing-v1"}','${token}')`);
eq((await get(`select count(*)::int as n from voucher_redemptions where order_id='${wid}'`)).n, 1);
await sql(`update orders set payment_status='failed' where id='${wid}'`);
await sql(`update orders set payment_status='failed' where id='${wid}'`);
eq((await get(`select count(*)::int as n from voucher_redemptions where order_id='${wid}'`)).n, 0);
eq((await get(`select count(*)::int as n from voucher_events where order_id='${wid}'`)).n, 1);
console.log(
  `PASS: ${checks} synthetic SQL assertions; actual forward migration, mocked external/previous schema boundaries, no hosted DB.`,
);
await db.close();
