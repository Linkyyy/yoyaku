import { chromium } from "playwright-core";
import assert from "node:assert/strict";
// Never use a deployment database for tests.
delete process.env.VERCEL;
delete process.env.POSTGRES_URL;
delete process.env.DATABASE_URL;
if (process.env.TEST_DATABASE_URL)
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DB_FILE = ":memory:";
delete process.env.PUBLIC_URL;
process.env.DEMO = "1";
const { default: app } = await import("./server.js");
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
});
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (text) => p.getByText(text, { exact: true }).first().click();
  const close = () => p.getByLabel("关闭").click();
  const origin = "http://127.0.0.1:" + server.address().port;
  await p.goto(origin);
  await click("场馆入驻");
  for (const [name, value] of Object.entries({
    name: "测试馆",
    address: "上海",
    price: "50",
  }))
    await p.fill("[name=" + name + "]", value);
  await click("发布场馆");
  await click("获取场馆预约码");
  const src = await p.locator(".qr").getAttribute("src");
  const buffer = await (await p.request.get(origin + src)).body();
  await close();
  await click("扫码预约");
  await p.setInputFiles("#photo", {
    name: "qr.png",
    mimeType: "image/png",
    buffer,
  });
  await p.locator("dialog h2").getByText("测试馆").waitFor();
  await p.selectOption("#day", { index: 1 });
  await click("10:00");
  await p.fill("[name=guest]", "小王");
  await p.fill("[name=phone]", "13800000000");
  await p.click("#confirm");
  await p.getByText("预约成功").waitFor();
  await close();
  await click("场馆管理");
  await p.getByText(/小王/).waitFor();
  await close();
  await click("我的预约");
  p.on("dialog", (d) => d.accept());
  await click("取消预约");
  await p.getByText("暂无预约").waitFor();
  const venueId = new URL(src, origin).pathname.split("/").pop();
  await p.goto(origin + "/?venue=" + venueId);
  await p.waitForSelector("#reserve");
  assert.deepEqual(errors, []);
  console.log("移动端入驻、扫码、预约、管理、取消和直达链接验证通过");
} finally {
  await b.close();
  server.close();
}
