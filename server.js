import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import QRCode from "qrcode";
mkdirSync("data", { recursive: true });
const db = new DatabaseSync(process.env.DB_FILE || "data/court.db");
db.exec(`
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS venue(id INTEGER PRIMARY KEY,name TEXT,address TEXT,sport TEXT,price INTEGER,courts INTEGER,opens INTEGER,closes INTEGER,manager TEXT,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS booking(id INTEGER PRIMARY KEY,venue INTEGER,day TEXT,hour INTEGER,court INTEGER,guest TEXT,phone TEXT,owner TEXT, UNIQUE(venue,day,hour,court));
`);
const insert = db.prepare(
  "INSERT INTO venue(name,address,sport,price,courts,opens,closes,manager) VALUES (?,?,?,?,?,?,?,?)",
);
if (
  process.env.DEMO !== "0" &&
  !db.prepare("SELECT id FROM venue LIMIT 1").get()
) {
  for (const row of [
    ["飞羽羽毛球中心", "上海 · 徐汇区 漕溪北路88号", "羽毛球", 68, 8],
    ["燃点篮球公园", "上海 · 杨浦区 大学路108号", "篮球", 120, 4],
    ["旋风乒乓球馆", "上海 · 静安区 南京西路268号", "乒乓球", 35, 12],
    ["绿洲网球俱乐部", "上海 · 浦东新区 锦绣路98号", "网球", 90, 6],
    ["星野足球场", "上海 · 闵行区 申长路66号", "足球", 180, 3],
    ["云端羽毛球馆", "上海 · 长宁区 仙霞路56号", "羽毛球", 55, 10],
  ])
    insert.run(...row, 7, 23, null);
}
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
app.get("/api/home", (req, res) => {
  res.json({
    venues: db
      .prepare(
        "SELECT " +
          fields +
          ", manager IS NULL AS demo FROM venue WHERE active=1 ORDER BY manager IS NULL,id",
      )
      .all(),
    now: dateAt().slice(0, 16),
    used: db
      .prepare(
        "SELECT venue,day,hour,count(*) AS n FROM booking WHERE day>=? GROUP BY venue,day,hour",
      )
      .all(dateAt().slice(0, 10)),
    bookings: db
      .prepare(
        "SELECT b.id,v.name,v.address,v.price,b.day,b.hour,b.court FROM booking b JOIN venue v ON b.venue=v.id WHERE owner=? ORDER BY day,hour",
      )
      .all(req.owner),
  });
});
const valid = (s, max) =>
  typeof s === "string" && s.trim() && s.length <= max && !/[<>]/.test(s);
const within = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
app.post("/api/venues", (req, res) => {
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
  const id = insert.run(
    name.trim(),
    address.trim(),
    sport,
    price,
    courts,
    opens,
    closes,
    hash(code),
  ).lastInsertRowid;
  res.json({ code, id });
});
app.post("/api/manage", (req, res) => {
  const { code, toggle } = req.body;
  const venue =
    typeof code === "string" &&
    db
      .prepare("SELECT " + fields + " FROM venue WHERE manager=?")
      .get(hash(code));
  if (!venue) return bad(res, "场馆管理码无效");
  if (toggle === true) {
    venue.active = 1 - venue.active;
    db.prepare("UPDATE venue SET active=? WHERE id=?").run(
      venue.active,
      venue.id,
    );
  }
  res.json({
    venue,
    orders: db
      .prepare(
        "SELECT guest,phone,day,hour,court FROM booking WHERE venue=? ORDER BY day,hour",
      )
      .all(venue.id),
  });
});
app.get("/api/slots/:id/:day", (req, res) => {
  res.json(
    db
      .prepare("SELECT hour,court FROM booking WHERE venue=? AND day=?")
      .all(req.params.id, req.params.day),
  );
});
app.post("/api/book", (req, res) => {
  const { venue, day, hour, court, guest, phone } = req.body;
  const v =
    Number.isInteger(venue) &&
    db.prepare("SELECT * FROM venue WHERE id=? AND active=1").get(venue);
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
  const result = db
    .prepare(
      "INSERT OR IGNORE INTO booking(venue,day,hour,court,guest,phone,owner) VALUES(?,?,?,?,?,?,?)",
    )
    .run(venue, day, hour, court, guest, phone, req.owner);
  if (!result.changes) return bad(res, "该时段已被预约，请重新选择");
  res.json({ id: result.lastInsertRowid });
});
app.post("/api/cancel", (req, res) => {
  const id = req.body.id;
  const b =
    Number.isInteger(id) &&
    db
      .prepare("SELECT * FROM booking WHERE id=? AND owner=?")
      .get(id, req.owner);
  if (!b || past(b.day, b.hour)) return bad(res, "预约不存在或已经开始");
  db.prepare("DELETE FROM booking WHERE id=?").run(id);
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
  res
    .type("png")
    .send(
      await QRCode.toBuffer(origin + "/?venue=" + req.params.id, {
        width: 640,
      }),
    );
});
app.use((err, req, res, next) => {
  res.status(400).json({ error: "请求处理失败" });
});
export default app;
if (import.meta.main)
  app.listen(process.env.PORT || 3000, "0.0.0.0", () =>
    console.log("球场服务已启动"),
  );
