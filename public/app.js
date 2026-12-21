const $ = (id) => document.getElementById(id);
const sports = [
  "全部",
  "羽毛球",
  "篮球",
  "乒乓球",
  "网球",
  "足球",
  "排球",
  "其他",
];
const paths = [
  "",
  "M7 12 4 15a3.5 3.5 0 005 5l3-3m-5-5 5 5 10-8-1-4-3-3-4 1zm2 1 8-9m-6 11 9-9",
  "M2 12h20M12 2v20M5 5q8 7 0 14M19 5q-8 7 0 14",
  "M6 12C3 5 14 -2 20 5s-1 15-8 13l-5 4-5-5zm0 0 6 6M19 18a2 2 0 100 4 2 2 0 100-4",
  "M3 8Q16 8 16 21M8 3Q8 16 21 16",
  "M12 7l5 4-2 5H9l-2-5zM12 7V2m5 9 5-2m-7 7 3 4m-9-4-3 4m1-9L2 9",
  "M12 12Q9 6 13 2M12 12Q19 11 22 16M12 12Q10 18 3 17M7 4Q4 9 8 15M16 19Q13 17 10 17M15 7Q18 6 21 10",
];
const icon = (name) => `<i data-lucide="${name}"></i>`;
function sportIcon(s) {
  const i = sports.indexOf(s);
  return !paths[i]
    ? icon(i ? "circle-dot" : "layout-grid")
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">${[2, 4, 5, 6].includes(i) ? '<circle cx="12" cy="12" r="10"/>' : ""}<path d="${paths[i]}"/></svg>`;
}
const icons = () => lucide.createIcons();
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let state,
  days,
  category = "全部",
  savedOnly = false,
  stream,
  timer;
let liked = JSON.parse(localStorage.liked || "[]");
const modal = $("modal");
function stop() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
modal.onclose = () => {
  if (!modal.open) {
    stop();
    history.replaceState(null, "", "/");
  }
};
function show(title, content) {
  stop();
  modal.innerHTML = `<div class="row between"><h2>${esc(title)}</h2><button aria-label="关闭" onclick="modal.close()">${icon("x")}</button></div><section>${content}<p class="error"></p></section>`;
  icons();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function notice(msg) {
  if (modal.open) {
    modal.querySelector(".error").textContent = msg;
    return;
  }
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 2500);
}
async function api(path, body) {
  try {
    const res = await fetch(
      "/api/" + path,
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    );
    const json = await res.json();
    if (!res.ok) throw Error(json.error || "请求失败");
    return json;
  } catch (e) {
    notice(e.message);
    throw e;
  }
}
const time = (h) => String(h).padStart(2, "0") + ":00";
const options = (items, val) =>
  items
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === val ? "selected" : ""}>${v}</option>`,
    )
    .join("");
async function load() {
  state = await api("home");
  days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.parse(state.now.slice(0, 10)) + i * 86400000),
      iso = d.toISOString().slice(0, 10);
    return [
      iso,
      (i < 2 ? ["今天", "明天"][i] : "周" + "日一二三四五六"[d.getUTCDay()]) +
        " " +
        iso.slice(5).replace("-", "/"),
    ];
  });
  $("date").innerHTML = options(
    days,
    $("date").value ||
      (state.now.slice(11) >= "22:00" ? days[1][0] : days[0][0]),
  );
  render();
}
function resetList() {
  savedOnly = false;
  category = "全部";
  $("query").value = "";
  render();
}
function favorites() {
  resetList();
  savedOnly = true;
  render();
}
function like(id) {
  liked = liked.includes(id) ? liked.filter((n) => n !== id) : [...liked, id];
  localStorage.liked = JSON.stringify(liked);
  render();
}
function available(v) {
  const day = $("date").value;
  const taken = state.used.filter(
    (u) =>
      u.venue === v.id && u.day === day && day + "T" + time(u.hour) > state.now,
  );
  let count = 0;
  for (let h = v.opens; h < v.closes; h++)
    if (day + "T" + time(h) > state.now) count += v.courts;
  return count - taken.reduce((n, u) => n + u.n, 0);
}
function render() {
  if (!state) return;
  document
    .querySelectorAll("nav button")
    .forEach((el, i) =>
      el.classList.toggle("current", i === (savedOnly ? 2 : 0)),
    );
  $("sports").innerHTML = sports
    .filter((s) => s !== "其他" || state.venues.some((v) => v.sport === s))
    .map(
      (s) =>
        `<button class="${category === s ? "selected" : ""}" onclick="category='${s}';render()">${sportIcon(s)}${s}</button>`,
    )
    .join("");
  const list = state.venues.filter(
    (v) =>
      (!savedOnly || liked.includes(v.id)) &&
      (category === "全部" || category === v.sport) &&
      (v.name + v.address + v.sport)
        .toLowerCase()
        .includes($("query").value.trim().toLowerCase()),
  );
  const order = $("sort").selectedIndex;
  if (order) list.sort((a, b) => (order === 1 ? 1 : -1) * (a.price - b.price));
  $("title").innerHTML =
    (savedOnly ? "我的收藏" : "推荐场馆") +
    ` <small>共 ${list.length} 家</small>`;
  $("list").innerHTML =
    list
      .map(
        (
          v,
        ) => `<article onclick="book(${v.id})"><div class="pic">${art(v.sport)}<div class="row badge">${sportIcon(v.sport)}${v.sport}</div><button aria-label="收藏${esc(v.name)}" class="heart ${liked.includes(v.id) ? "liked" : ""}" onclick="event.stopPropagation();like(${v.id})">${icon("heart")}</button></div>
 <div class="info"><div class="row between"><h3>${esc(v.name)}</h3><button title="场馆二维码" onclick="event.stopPropagation();qr(${v.id})">${icon("qr-code")}</button></div>
 <p class="row">${icon("map-pin")}${esc(v.address)}${v.demo ? "（示例）" : ""}</p>
 <div class="row between"><div><b class="price">¥${v.price}</b><small> / 小时</small></div><button class="primary">${available(v) > 0 ? "立即预约" : "更换日期"} ${icon("arrow-up-right")}</button></div></div></article>`,
      )
      .join("") || '<p class="empty">暂无匹配场馆</p>';
  icons();
}
function qr(id) {
  show(
    "场馆预约码",
    `<p>${esc(state.venues.find((v) => v.id === id).name)} · 手机扫码即可预约</p><img class="qr" src="/api/qr/${id}?origin=${encodeURIComponent(location.origin)}"><a class="primary" download="球约-${id}.png" href="/api/qr/${id}?origin=${encodeURIComponent(location.origin)}">下载二维码</a>`,
  );
}
async function book(id) {
  const v = state.venues.find((x) => x.id === id);
  if (!v) return notice("该场馆暂不可预约");
  show(
    v.name,
    `<p>${v.demo ? "示例场馆，请勿填写真实个人信息。<br>" : ""}${v.sport} · ${esc(v.address)} <button class="link" onclick="qr(${v.id})">查看预约码</button></p>
 <form id="reserve"><div class="row"><label>日期<select id="day">${options(days, $("date").value)}</select></label><label>场地<select id="court">${options(Array.from({ length: v.courts }, (_, i) => [i + 1, i + 1 + " 号场"]))}</select></label></div>
 <p>选择开始时间 · 每场 1 小时（北京时间）</p><div class="slots" id="slots"></div>
 <div class="row"><label>姓名<input required maxlength="25" name="guest" autocomplete="name"></label><label>手机号<input name="phone" required type="tel" pattern="1[0-9]{10}" maxlength="11" autocomplete="tel"></label></div>
 <button class="primary" id="confirm" disabled>确认预约 · 到场付 ¥${v.price}</button></form>`,
  );
  const form = $("reserve");
  let hour,
    revision = 0;
  async function refresh() {
    const version = ++revision;
    hour = null;
    $("confirm").disabled = true;
    $("slots").innerHTML = "";
    const day = $("day").value,
      court = +$("court").value;
    const used = await api("slots/" + id + "/" + day);
    if (version !== revision || !form.isConnected) return;
    for (let h = v.opens; h < v.closes; h++) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = time(h);
      b.disabled =
        day + "T" + time(h) <= state.now ||
        used.some((u) => u.hour === h && u.court === court);
      b.onclick = () => {
        form.querySelector(".selected")?.classList.remove("selected");
        b.classList.add("selected");
        hour = h;
        $("confirm").disabled = false;
      };
      $("slots").append(b);
    }
    if (!form.querySelector(".slots button:enabled"))
      notice("暂无可约时段，请换日期或场地");
    else modal.querySelector(".error").textContent = "";
  }
  $("day").onchange = $("court").onchange = refresh;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (hour === null) return;
    $("confirm").disabled = true;
    const data = {
      ...Object.fromEntries(new FormData(form)),
      venue: id,
      day: $("day").value,
      hour,
      court: +$("court").value,
    };
    try {
      await api("book", data);
    } catch (err) {
      await refresh();
      notice(err.message);
      return;
    }
    await orders("预约成功");
  };
  await refresh();
}
async function orders(title = "我的预约") {
  await load();
  show(
    title,
    "<p>仅显示当前浏览器的预约，开始前可取消。费用到场支付。</p>" +
      (state.bookings
        .map(
          (b) =>
            `<div class="box"><b>${esc(b.name)} · ${b.court} 号场</b><p>${b.day}　${time(b.hour)} – ${time(b.hour + 1)}　¥${b.price}<br>${esc(b.address)}</p>${b.day + "T" + time(b.hour) > state.now ? `<button class="link" onclick="cancelBooking(${b.id})">取消预约</button>` : "已开始或结束"}</div>`,
        )
        .join("") || "暂无预约"),
  );
}
async function cancelBooking(id) {
  if (window.confirm("确定取消本次预约？")) {
    await api("cancel", { id });
    await orders();
  }
}
function join() {
  show(
    "场馆入驻",
    `<button class="link" onclick="manage()">已入驻？进入场馆管理</button><form id="register">
 <label>场馆名称<input required name="name" maxlength="40"></label><label>详细地址（含城市）<input required name="address" maxlength="90"></label>
 <div class="row"><label>运动类型<select name="sport">${options(sports.slice(1).map((s) => [s, s]))}</select></label><label>场地数量<input required name="courts" type="number" min="1" max="50" value="1"></label><label>元 / 小时<input required name="price" type="number" min="0" max="9999"></label></div>
 <div class="row">${["opens", "closes"]
   .map(
     (name, i) =>
       `<label>${i ? "闭馆" : "开馆"}时间<select name="${name}">${options(
         Array.from({ length: 24 }, (_, h) => [h + i, time(h + i)]),
         i ? 22 : 8,
       )}</select></label>`,
   )
   .join("")}</div>
 <button class="primary">发布场馆</button></form>`,
  );
  $("register").onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    for (const k of ["courts", "price", "opens", "closes"])
      data[k] = Number(data[k]);
    const { code } = await api("venues", data);
    localStorage.manager = code;
    resetList();
    await load();
    await manage(code);
  };
}
async function manage(code = localStorage.manager, toggle = false) {
  if (!code) {
    show(
      "场馆管理",
      '<form id="access"><label>管理码<input name="code" required></label><button class="primary">进入管理</button></form>',
    );
    $("access").onsubmit = (e) => {
      e.preventDefault();
      manage(e.target.elements.code.value.trim());
    };
    return;
  }
  const { venue: v, orders: rows } = await api("manage", { code, toggle });
  localStorage.manager = code;
  if (toggle) await load();
  show(
    v.name,
    `<div class="box"><p>请单独保存管理码，凭此码可查看预约，请勿分享。</p><code>${esc(code)}</code></div>
 <div class="row between"><button class="link" onclick="manage('')">切换场馆</button><button class="outline" onclick="manage(undefined,true)">${v.active ? "暂停预约" : "恢复预约"}</button></div>
 ${v.active ? `<button class="primary" onclick="qr(${v.id})">获取场馆预约码</button>` : ""}
 <h3>预约记录（${rows.length}）</h3>${rows.map((b) => `<div class="box">${b.day}　${time(b.hour)}　${b.court} 号场<p>${esc(b.guest)}　${b.phone}</p></div>`).join("")}`,
  );
}
async function scan() {
  show(
    "扫码预约",
    '<video muted playsinline></video><p>将场馆预约码对准摄像头，或从相册选择二维码。</p><label>选择二维码图片<input type="file" accept="image/*" id="photo"></label>',
  );
  const video = modal.querySelector("video");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  function detect(source, w, h) {
    const ratio = Math.min(1, 960 / Math.max(w, h));
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const hit = jsQR(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    );
    if (!hit) return false;
    try {
      const url = new URL(hit.data),
        id = Number(url.searchParams.get("venue"));
      if (
        url.origin === location.origin &&
        state.venues.some((v) => v.id === id)
      ) {
        book(id);
        return true;
      }
    } catch {}
    notice("请使用本站有效场馆码");
    return false;
  }
  $("photo").onchange = async (e) => {
    if (!e.target.files.length) return;
    try {
      const img = await createImageBitmap(e.target.files[0]);
      if (!detect(img, img.width, img.height)) notice("未识别到有效场馆码");
    } catch {
      notice("无法读取图片");
    }
  };
  try {
    const camera = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
    });
    if (!video.isConnected || !modal.open) {
      camera.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = camera;
    video.srcObject = camera;
    await video.play();
    function tick() {
      if (stream !== camera) return;
      if (
        video.videoWidth &&
        detect(video, video.videoWidth, video.videoHeight)
      )
        return;
      setTimeout(tick, 240);
    }
    tick();
  } catch {
    if (video.isConnected) {
      stop();
      video.hidden = true;
      notice("摄像头不可用，请选择图片或用系统相机扫码。");
    }
  }
}
load()
  .then(() => {
    const id = new URLSearchParams(location.search).get("venue");
    if (id) book(+id);
  })
  .catch(() => {
    $("list").innerHTML =
      '<div class="empty"><p>暂时无法连接预约服务，请稍后重试。</p><button class="link" style="margin:auto" onclick="location.reload()">重新加载</button></div>';
  });
