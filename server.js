import express from "express";
import { randomBytes, createHash } from "node:crypto";
import QRCode from "qrcode";
import { query, insertVenue } from "./database.js";
const app = express();
app.disable("x-powered-by");
app.use(express.static("public"));
for (const [path, file] of Object.entries({
  icons: "lucide/dist/umd/lucide.min.js",
  scan: "jsqr/dist/jsQR.js",
}))
  app.get("/" + path + ".js", (req, res) =>
    res.sendFile(file, { root: "node_modules" }),
  );
const key = () => randomBytes(24).toString("hex");
const hash = (v) => createHash("sha256").update(v).digest("hex");
const bad = (res, msg) => res.status(400).json({ error: msg });
const fields = "id,name,address,sport,price,courts,opens,closes,active";
const dateAt = (offset = 0) =>
  new Date(Date.now() + 8 * 3600000 + offset * 86400000).toISOString();
const past = (day, hour) =>
  day + "T" + String(hour).padStart(2, "0") + ":00" <= dateAt().slice(0, 16);
app.use("/api", express.json({ limit: "8kb" }), (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.method !== "GET" &&
    (!req.is("application/json") || !req.body || Array.isArray(req.body))
  )
    return bad(res, "请求格式错误");
  let token = req.headers.cookie?.match(
    /(?:^|; *)court=([a-f0-9]{48})(?:;|$)/,
  )?.[1];
  if (!token) {
    token = key();
    res.cookie("court", token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 31536000000,
      secure: req.secure || req.headers["x-forwarded-proto"] === "https",
    });
  }
  req.owner = hash(token);
  next();
});
app.get("/api/home", async (req, res) => {
  const now = dateAt().slice(0, 16);
  const [venues, used, bookings] = await Promise.all([
    query(
      `SELECT ${fields}, manager IS NULL AS demo FROM venue WHERE active=1 ORDER BY manager IS NULL,id`,
    ),
    query(
      "SELECT venue,day,hour,CAST(count(*) AS INTEGER) AS n FROM booking WHERE day>=? GROUP BY venue,day,hour",
      now.slice(0, 10),
    ),
    query(
      "SELECT b.id,v.name,v.address,v.price,b.day,b.hour,b.court FROM booking b JOIN venue v ON b.venue=v.id WHERE owner=? ORDER BY day,hour",
      req.owner,
    ),
  ]);
  res.json({ venues, now, used, bookings });
});
const valid = (s, max) =>
  typeof s === "string" && s.trim() && s.length <= max && !/[<>]/.test(s);
const within = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
app.post("/api/venues", async (req, res) => {
  const { name, address, sport, price, courts, opens, closes } = req.body;
  if (
    !valid(name, 40) ||
    !valid(address, 90) ||
    !["羽毛球", "篮球", "乒乓球", "网球", "足球", "排球", "其他"].includes(
      sport,
    ) ||
    !within(price, 0, 9999) ||
    !within(courts, 1, 50) ||
    !within(opens, 0, 23) ||
    !within(closes, opens + 1, 24)
  )
    return bad(res, "请检查场馆资料和营业时间");
  const code = key();
  const [{ id }] = await query(
    insertVenue,
    name.trim(),
    address.trim(),
    sport,
    price,
    courts,
    opens,
    closes,
    hash(code),
  );
  res.json({ code, id });
});
app.post("/api/manage", async (req, res) => {
  const { code, toggle } = req.body;
  if (typeof code !== "string" || code.length !== 48)
    return bad(res, "场馆管理码无效");
  const [venue] = await query(
    toggle === true
      ? `UPDATE venue SET active=1-active WHERE manager=? RETURNING ${fields}`
      : `SELECT ${fields} FROM venue WHERE manager=?`,
    hash(code),
  );
  if (!venue) return bad(res, "场馆管理码无效");
  res.json({
    venue,
    orders: await query(
      "SELECT guest,phone,day,hour,court FROM booking WHERE venue=? ORDER BY day,hour",
      venue.id,
    ),
  });
});
app.get("/api/slots/:id/:day", async (req, res) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return bad(res, "场馆编号无效");
  res.json(
    await query(
      "SELECT hour,court FROM booking WHERE venue=? AND day=?",
      req.params.id,
      req.params.day,
    ),
  );
});
app.post("/api/book", async (req, res) => {
  const { venue, day, hour, court, guest, phone } = req.body;
  if (!within(venue, 1, 2147483647)) return bad(res, "场馆编号无效");
  const [v] = await query("SELECT * FROM venue WHERE id=? AND active=1", venue);
  if (
    !v ||
    !within(court, 1, v.courts) ||
    !within(hour, v.opens, v.closes - 1) ||
    !Array.from({ length: 7 }, (_, i) => dateAt(i).slice(0, 10)).includes(
      day,
    ) ||
    past(day, hour)
  )
    return bad(res, "该场地或时段不可预约，请重新选择");
  if (
    !valid(guest, 25) ||
    typeof phone !== "string" ||
    !/^1\d{10}$/.test(phone)
  )
    return bad(res, "请填写姓名和11位手机号");
  const [result] = await query(
    `INSERT INTO booking(venue,day,hour,court,guest,phone,owner)
     SELECT id,?,?,?,?,?,? FROM venue WHERE id=? AND active=1
     ON CONFLICT(venue,day,hour,court) DO NOTHING RETURNING id`,
    day,
    hour,
    court,
    guest,
    phone,
    req.owner,
    venue,
  );
  if (!result) return bad(res, "该时段已不可预约，请重新选择");
  res.json(result);
});
app.post("/api/cancel", async (req, res) => {
  const id = req.body.id;
  if (!within(id, 1, 2147483647)) return bad(res, "预约不存在");
  const now = dateAt();
  const [result] = await query(
    "DELETE FROM booking WHERE id=? AND owner=? AND (day>? OR (day=? AND hour>?)) RETURNING id",
    id,
    req.owner,
    now.slice(0, 10),
    now.slice(0, 10),
    Number(now.slice(11, 13)),
  );
  if (!result) return bad(res, "预约不存在或已经开始");
  res.json({ ok: true });
});
app.get("/api/qr/:id", async (req, res) => {
  const origin = process.env.PUBLIC_URL || req.query.origin;
  if (
    !/^\d+$/.test(req.params.id) ||
    typeof origin !== "string" ||
    !/^https?:\/\/[\w.\-:]+$/.test(origin)
  )
    return bad(res, "网址无效");
  res.type("png").send(
    await QRCode.toBuffer(origin + "/?venue=" + req.params.id, {
      width: 640,
    }),
  );
});
app.use((err, req, res, next) => {
  if (err.status === 400 || err.status === 413) return bad(res, "请求格式错误");
  console.error("Request failed", err.code || err.name);
  res.status(503).json({ error: "预约服务暂不可用，请检查数据库连接" });
});
export default app;
if (import.meta.main)
  app.listen(process.env.PORT || 3000, "0.0.0.0", () =>
    console.log("球场服务已启动"),
  );
