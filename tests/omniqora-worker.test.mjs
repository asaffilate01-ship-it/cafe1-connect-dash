import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorker, product } from "../workers/omniqora-whatsapp.server.mjs";
test("worker refuses an active channel, wrong binding or unknown protocol before any source or network work", async () => {
  let calls = 0;
  const port = {
    mode: "synthetic",
    protocol: "service-v1",
    product,
    live: false,
    enquire() {
      calls++;
    },
  };
  for (const patch of [
    { live: true },
    { product: "other" },
    { mode: "live" },
    { protocol: "generic" },
    { live: undefined },
  ])
    await assert.rejects(runWorker({ ...port, ...patch }), /binding/);
  assert.equal(calls, 0);
});

import { processClaim } from "../workers/omniqora-whatsapp.server.mjs";
test("verified source binding, isolation, staff takeover and STOP", async () => {
  const eventId = crypto.randomUUID();
  const binding = {
    product,
    protocol: "service-v1",
    mode: "test",
    live: false,
    tenant: "tenant",
    scope: "branch",
    phoneId: "123456",
    wabaId: "876543",
  };
  const row = {
    ...binding,
    eventId,
    session: crypto.randomUUID(),
    revision: 0,
    synthetic: true,
    sourceVerified: true,
    stopped: true,
  };
  let accepted = 0;
  const port = {
    binding,
    claim: async () => row,
    owner: {
      enquire: async (ctx, e) => {
        accepted++;
        assert.equal(ctx.eventId, eventId);
        assert.equal(e.text, "STOP");
      },
      pause: async () => "held",
    },
  };
  for (const patch of [
    { synthetic: false },
    { sourceVerified: false },
    { scope: "other" },
    { tenant: "other" },
    { wabaId: "98765" },
    { phoneId: "999999" },
    { eventId: "other" },
  ])
    await assert.rejects(
      processClaim({ ...port, claim: async () => ({ ...row, ...patch }) }, eventId),
    );
  await assert.rejects(processClaim({ ...port, binding: { ...binding, live: true } }, eventId));
  assert.equal(accepted, 0);
  await processClaim(port, eventId);
  assert.equal(accepted, 1);
  row.stopped = false;
  assert.equal(await processClaim(port, eventId), "held");
});
