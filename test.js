import test from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
// Never use a deployment database for tests.
delete process.env.VERCEL;
delete process.env.POSTGRES_URL;
delete process.env.DATABASE_URL;
if (process.env.TEST_DATABASE_URL)
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DB_FILE = ":memory:";
process.env.DEMO = "0";
delete process.env.PUBLIC_URL;
const { default: app } = await import("./server.js");
test("场馆入驻、二维码、预约权限与并发冲突", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (path, data, cookie = "") =>
    fetch(base + "/api/" + path, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  const home = await fetch(base + "/api/home");
  const owner = home.headers.get("set-cookie").split(";")[0];
  const { now } = await home.json();
  const day = new Date(Date.parse(now.slice(0, 10)) + 86400000)
    .toISOString()
    .slice(0, 10);
  const info = {
    name: "新场馆",
    address: "上海",
    sport: "篮球",
    courts: 3,
    price: 100,
    opens: 9,
    closes: 21,
  };
  assert.equal((await post("venues", { ...info, opens: 22 })).status, 400);
  const { id, code } = await (await post("venues", info)).json();
  assert.ok(id && code);
  const qr = PNG.sync.read(
    Buffer.from(
      await (
        await fetch(base + "/api/qr/" + id + "?origin=" + base)
      ).arrayBuffer(),
    ),
  );
  assert.equal(jsQR(qr.data, qr.width, qr.height).data, base + "/?venue=" + id);
  const booking = {
    day,
    hour: 10,
    venue: id,
    court: 2,
    guest: "用户",
    phone: "13800000000",
  };
  for (const invalid of [
    { court: 4 },
    { hour: 21 },
    { day: "2020-01-01" },
    { phone: "123" },
  ])
    assert.equal((await post("book", { ...booking, ...invalid })).status, 400);
  const responses = await Promise.all([
    post("book", booking, owner),
    post("book", booking, owner),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
  const success = await responses.find((r) => r.ok).json();
  assert.equal((await post("manage", { code: "wrong" })).status, 400);
  const managed = await (await post("manage", { code, toggle: true })).json();
  assert.equal(managed.orders[0].guest, booking.guest);
  assert.equal((await post("book", { ...booking, court: 1 })).status, 400);
  assert.equal((await post("cancel", success)).status, 400);
  assert.equal((await post("cancel", success, owner)).status, 200);
  await post("manage", { code, toggle: true });
  assert.equal((await post("book", booking)).status, 200);
});
