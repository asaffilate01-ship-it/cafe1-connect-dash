// Disposable PGlite database. Supply @electric-sql/pglite as an isolated test dependency.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const sql = (s) => db.exec(s),
  rows = async (s) => (await db.query(s)).rows;
const order = "'10000000-0000-4000-9000-000000000001'";
const a = "'20000000-0000-4000-9000-000000000002'";
const b = "'30000000-0000-4000-9000-000000000003'";
await sql(`create role anon; create role authenticated;create schema auth;
create function auth.uid() returns uuid language sql as $$select current_setting('app.who')::uuid$$;
grant usage on schema auth to authenticated;
create function public.has_role(uuid,text) returns boolean language sql as $$select $1=${order} and $2='staff'$$;
create type payment_status as enum ('paid','on_account','failed','refunded','pending');
create table public.orders(id uuid primary key,status text,payment_status payment_status);
create table public.order_items(id uuid primary key,order_id uuid references public.orders,menu_item_id uuid,qty int,name text,notes text,category_label text);
grant select on public.orders to authenticated;
insert into public.orders values(${order},'preparing','paid');
insert into public.order_items(id,order_id,qty,name) values (${a},${order},1,'Soup');
`);
await sql(
  readFileSync(
    new URL(
      "../supabase/migrations/20261216102000_shared_kitchen_checks.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await sql(
  `insert into public.order_items(id,order_id,qty,name) values (${b},${order},1,'Water')`,
);
const ready = "update orders set status='ready'";
const read = () =>
  rows(
    `select * from cafe1_read_kitchen_checks(array[${order}::uuid]) order by line_id`,
  );
const set = (line, revision, name, qty = 1) =>
  sql(
    `select cafe1_set_kitchen_check(${order},${line},'${revision}',true,jsonb_build_array(${line}::uuid,null,${qty},'${name}',null))`,
  );
const [x, y] = await read();
assert.equal(x.checked, false);
await assert.rejects(() => sql(ready), /every current item/);
await sql("set role anon");
await assert.rejects(() => read(), /permission denied/);
await sql(`set role authenticated;set app.who=${b}`);
assert.equal((await read()).length, 0);
await assert.rejects(() => set(a, x.revision, "Soup"), /Staff access/);
await sql(`set app.who=${order}`);
await assert.rejects(
  () => sql("update cafe1_kitchen_checks set checked=true"),
  /permission denied/,
);
await set(a, x.revision, "Soup");
await assert.rejects(() => set(a, x.revision, "Soup"), /another screen/);
await sql("reset role");
await assert.rejects(() => sql(ready), /every current item/);
await set(b, y.revision, "Water");
await sql(`update order_items set qty=2 where id=${b}`);
const next = (await read())[1];
assert.equal(next.checked, false);
await assert.rejects(() => set(b, next.revision, "Water"), /contents changed/);
await set(b, next.revision, "Water", 2);
await sql(ready);
await assert.rejects(
  () => sql("update order_items set name='Changed'"),
  /before editing/,
);
await assert.rejects(() => set(b, next.revision, "Water", 2), /no longer/);
await sql("update orders set status='preparing'");
assert.equal(
  (await read()).some((r) => r.checked),
  false,
);
await sql("delete from order_items");
await assert.rejects(() => sql(ready), /every current item/);
await db.close();
console.log(
  "Kitchen checks passed including access, stale tablets, edits, recall and empty orders",
);
