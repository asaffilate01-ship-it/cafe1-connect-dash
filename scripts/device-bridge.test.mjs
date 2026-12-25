import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { resolve } from "node:path";
import test from "node:test";

async function availablePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  await new Promise((resolveClose) => server.close(resolveClose));
  return port;
}

async function waitForBridge(url, token) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${url}/v1/health`, {
        headers: { Authorization: `Bearer ${token}`, Origin: "https://cafe1stalbans.co.uk" },
      });
      if (response.ok) return;
    } catch {
      // The child may still be binding its local socket.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 25));
  }
  throw new Error("Device Bridge did not start");
}

test("device bridge enforces origin, bearer token and request validation", async (context) => {
  const port = await availablePort();
  const token = "test-pairing-token-at-least-20-characters";
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [resolve("device-bridge/src/server.mjs")], {
    env: {
      CAFE1_BRIDGE_HOST: "127.0.0.1",
      CAFE1_BRIDGE_PORT: String(port),
      CAFE1_BRIDGE_TOKEN: token,
      CAFE1_ALLOWED_ORIGINS: "https://cafe1stalbans.co.uk",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let childError = "";
  child.stderr.on("data", (chunk) => {
    childError += chunk.toString("utf8");
  });
  context.after(() => child.kill("SIGTERM"));

  await waitForBridge(url, token);

  const missingToken = await fetch(`${url}/v1/health`, {
    headers: { Origin: "https://cafe1stalbans.co.uk" },
  });
  assert.equal(missingToken.status, 401);
  assert.equal(missingToken.headers.get("cache-control"), "no-store");

  const invalidOrigin = await fetch(`${url}/v1/health`, {
    headers: { Authorization: `Bearer ${token}`, Origin: "https://attacker.example" },
  });
  assert.equal(invalidOrigin.status, 403);

  const health = await fetch(`${url}/v1/health`, {
    headers: { Authorization: `Bearer ${token}`, Origin: "https://cafe1stalbans.co.uk" },
  });
  assert.equal(health.status, 200, childError);
  assert.deepEqual(await health.json(), {
    ok: true,
    service: "cafe1-device-bridge",
    printer: { configured: false, transport: "unconfigured" },
  });
  assert.equal(health.headers.get("access-control-allow-origin"), "https://cafe1stalbans.co.uk");

  const invalidPrint = await fetch(`${url}/v1/print`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Origin: "https://cafe1stalbans.co.uk",
    },
    body: JSON.stringify({ jobs: [] }),
  });
  assert.equal(invalidPrint.status, 400);
  assert.match((await invalidPrint.json()).error, /between 1 and 10/);
});

const loopback = "127.0.0.1";
const origin = "http://localhost:3000";
const bridge = resolve("device-bridge/src/server.mjs");

async function listen(server) {
  server.listen(0, loopback);
  await once(server, "listening");
  return server.address().port;
}

test(
  "paired EPOS bridge validates whole batches and sends only to a loopback printer",
  {
    timeout: 15000,
  },
  async (t) => {
    const packets = [];
    const printer = createServer((socket) => {
      const chunks = [];
      socket.on("data", (data) => chunks.push(data));
      socket.on("end", () => packets.push(Buffer.concat(chunks)));
    });
    const printerPort = await listen(printer);
    t.after(() => {
      if (printer.listening) printer.close();
    });
    const port = await availablePort();
    const token = randomUUID();
    const child = spawn(process.execPath, [bridge], {
      env: {
        CAFE1_BRIDGE_HOST: loopback,
        CAFE1_BRIDGE_PORT: String(port),
        CAFE1_BRIDGE_TOKEN: token,
        CAFE1_ALLOWED_ORIGINS: origin,
        CAFE1_PRINTER_HOST: loopback,
        CAFE1_PRINTER_PORT: String(printerPort),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    t.after(() => {
      child.kill();
    });
    await once(child.stdout, "data");
    const request = (path, body, headers) =>
      fetch(`http://${loopback}:${port}/v1/${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { origin, authorization: "Bearer " + token, ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
    assert.equal((await request("drawer/open", {}, { authorization: "" })).status, 401);
    assert.equal((await request("print", {}, { origin: "https://invalid.example" })).status, 403);
    const health = await request("health");
    assert.deepEqual((await health.json()).printer, {
      configured: true,
      transport: "network-escpos",
    });
    for (const invalid of [
      "{",
      null,
      {},
      { jobs: [] },
      { jobs: [{ text: "valid" }, { text: " " }] },
      { jobs: [null] },
      { jobs: Array(11).fill({ text: "valid" }) },
    ]) {
      assert.equal((await request("print", invalid)).status, 400);
    }
    assert.equal(packets.length, 0);
    const response = await request("print", {
      jobs: [{ text: "Order £5.25" }, { text: "Kitchen" }],
    });
    assert.equal(response.status, 200);
    assert.equal((await request("drawer/open", {})).status, 200);
    assert.equal(packets.length, 3);
    assert.match(packets[0].toString("ascii"), /Order GBP 5\.25/);
    assert.match(packets[1].toString("ascii"), /Kitchen/);
    assert.deepEqual(packets[2], Buffer.from([0x1b, 0x70, 0, 0x19, 0xfa]));
    await new Promise((resolve) => printer.close(resolve));
    const offline = await request("print", { jobs: [{ text: "Offline" }] });
    assert.equal(offline.status, 503);
    assert.doesNotMatch(await offline.text(), /Offline|127\.0\.0\.1/);
  },
);
