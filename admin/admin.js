const API = "https://portfolio-admin.youssefsherifwahib.workers.dev";
const KEY = "admin-token";
const URL_RE = /(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/;
const SECTION_NAMES = { hero: "Hero", stats: "Stats", work: "Work", packages: "Packages", faq: "FAQ", cta: "Call to action" };
const $ = id => document.getElementById(id);
const panel = $("panel");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const get = (o, p) => p.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
const setPath = (o, p, v) => {
  const k = p.split(".");
  let x = o;
  for (let i = 0; i < k.length - 1; i++) { if (x[k[i]] == null) x[k[i]] = {}; x = x[k[i]]; }
  x[k[k.length - 1]] = v;
};
const move = (arr, i, d) => { const j = i + d; if (j >= 0 && j < arr.length) [arr[i], arr[j]] = [arr[j], arr[i]]; };

let token = sessionStorage.getItem(KEY) || "";
let videos = [], site = null, view = "videos", fmt = "long";
const dirty = { videos: false, site: false };

async function api(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/api/login") { logout("Your session ended. Please sign in again."); throw new Error("Session ended."); }
  if (!r.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function showLogin(msg = "") { $("login-view").hidden = false; $("app-view").hidden = true; $("login-err").textContent = msg; }
function logout(msg = "") { token = ""; sessionStorage.removeItem(KEY); dirty.videos = dirty.site = false; showLogin(msg); }
function setStatus(msg, bad = false) { const s = $("status"); s.textContent = msg; s.style.color = bad ? "#ff8a80" : ""; }
function markDirty(which) { dirty[which] = true; $("save").disabled = false; setStatus("Unsaved changes"); }

async function loadAll() {
  const [v, s] = await Promise.all([api("/api/content/videos"), api("/api/content/site")]);
  videos = v.content.videos || [];
  site = s.content;
  dirty.videos = dirty.site = false;
  $("save").disabled = true;
}

function showApp() { $("login-view").hidden = true; $("app-view").hidden = false; setView("videos"); }

function setView(v) {
  view = v;
  document.querySelectorAll(".it").forEach(b => b.classList.toggle("on", b.dataset.view === v));
  render();
}

function render() {
  ({ videos: renderVideos, site: renderSite, packages: renderPackages, faq: renderFaq })[view]();
}

// ---- Field helpers (bound to site.json paths) ----
const field = (path, label, area = false) => {
  const val = esc(get(site, path) ?? "");
  return area
    ? `<label class="full">${label}<textarea data-path="${path}" rows="2">${val}</textarea></label>`
    : `<label>${label}<input data-path="${path}" value="${val}"></label>`;
};
const pair = (path, label, area = false) =>
  field(path + ".en", label + " (English)", area) + field(path + ".ar", label + " (Arabic)", area);
const card = inner => `<div class="card form">${inner}</div>`;

// ---- Video library ----
function renderVideos() {
  panel.innerHTML = `
    <div class="head"><h2>Video library</h2>
      <p class="note">Paste a YouTube link. Changes go live on the site after you publish.</p></div>
    <div class="card form">
      <label class="full">YouTube link
        <input id="v-url" placeholder="https://youtu.be/...">
        <span class="note" id="v-hint">Paste a link to see the video ID</span></label>
      <label>Title (English) <input id="v-ten"></label>
      <label>Title (Arabic) <input id="v-tar"></label>
      <div><span class="lab">Format</span>
        <div class="seg">
          <button type="button" data-fmt="long" class="${fmt === "long" ? "on" : ""}">Long</button>
          <button type="button" data-fmt="short" class="${fmt === "short" ? "on" : ""}">Short</button>
        </div></div>
      <label>Tags (comma separated) <input id="v-tags" placeholder="real estate, tour"></label>
      <label>Result (optional) <input id="v-res" placeholder="+120% watch time"></label>
      <label class="chk full"><input type="checkbox" id="v-feat"> Feature at top</label>
      <div class="full end"><span class="err" id="v-err"></span>
        <button class="btn" id="v-add" type="button">Add video</button></div>
    </div>
    <div id="vlist"></div>`;
  renderList();
}

function renderList() {
  $("vlist").innerHTML = videos.length ? videos.map((v, i) => `
    <div class="row">
      <img class="vthumb" alt="" src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/default.jpg">
      <div class="rinfo"><b>${esc(v.title && v.title.en)}</b>
        <div class="note">${v.format === "long" ? "Long" : "Short"}${v.tags && v.tags.length ? " · " + esc(v.tags.join(", ")) : ""}${v.result && v.result.en ? " · " + esc(v.result.en) : ""}</div></div>
      <div class="ractions">
        <button class="ib" data-act="up" data-i="${i}" title="Move up">↑</button>
        <button class="ib" data-act="down" data-i="${i}" title="Move down">↓</button>
        <button class="ib ${v.featured ? "on" : ""}" data-act="feat" data-i="${i}" title="Feature">★</button>
        <button class="ib danger" data-act="del" data-i="${i}">Delete</button>
      </div></div>`).join("") : `<p class="note">No videos yet. Add the first one above.</p>`;
}

function addVideo() {
  const m = $("v-url").value.match(URL_RE);
  const en = $("v-ten").value.trim();
  const err = !m ? "Paste a valid YouTube link." : !en ? "Enter an English title." : "";
  $("v-err").textContent = err;
  if (err) return;
  const res = $("v-res").value.trim();
  videos.push({
    id: "vid_" + Date.now(), youtubeId: m[1], format: fmt,
    title: { en, ar: $("v-tar").value.trim() },
    tags: $("v-tags").value.split(",").map(s => s.trim()).filter(Boolean),
    featured: $("v-feat").checked,
    result: res ? { en: res, ar: "" } : null,
    order: videos.length + 1
  });
  ["v-url", "v-ten", "v-tar", "v-tags", "v-res"].forEach(id => { $(id).value = ""; });
  $("v-feat").checked = false;
  $("v-hint").textContent = "Paste a link to see the video ID";
  renderList();
  markDirty("videos");
}

// ---- Site text, stats, contact, section order ----
function renderSite() {
  const stats = site.stats.map((s, i) => `
    <div class="grid4">
      ${field(`stats.${i}.value`, "Value")}
      ${field(`stats.${i}.label.en`, "Label (English)")}
      ${field(`stats.${i}.label.ar`, "Label (Arabic)")}
      <button class="ib danger" data-act="stat-del" data-i="${i}">Remove</button>
    </div>`).join("");
  const secs = site.sections.order.map((k, i) => `
    <div class="row sec">
      <b>${SECTION_NAMES[k] || k}</b>
      <label class="chk"><input type="checkbox" data-vis="${k}" ${site.sections.visible[k] !== false ? "checked" : ""}> Show</label>
      <div class="ractions">
        <button class="ib" data-act="sec-up" data-i="${i}">↑</button>
        <button class="ib" data-act="sec-down" data-i="${i}">↓</button>
      </div></div>`).join("");
  panel.innerHTML = `
    <div class="head"><h2>Site text and contact</h2></div>
    <h3>Brand</h3>${card(pair("name", "Name"))}
    <h3>Niche</h3>${card(pair("niche", "Niche"))}
    <h3>Hero</h3>${card(
      pair("hero.headline", "Headline") + pair("hero.subheadline", "Subheadline", true) +
      pair("hero.primaryCta", "Main button") + pair("hero.secondaryCta", "Second button") +
      field("hero.showreelYoutubeId", "Showreel YouTube ID"))}
    <h3>Stats</h3>${card(`<div class="full">${stats}</div>
      <div class="full end"><button class="btn ghost" data-act="stat-add" ${site.stats.length >= 6 ? "disabled" : ""}>Add stat</button></div>`)}
    <h3>Contact</h3>${card(
      field("contact.whatsapp", "WhatsApp (digits with country code)") +
      field("contact.bookingUrl", "Booking link (https://...)") +
      field("contact.email", "Email"))}
    <h3>Section order and visibility</h3>${secs}`;
}

// ---- Packages ----
function renderPackages() {
  const cards = site.packages.map((p, i) => card(`
    ${pair(`packages.${i}.name`, "Package name")}
    ${field(`packages.${i}.price`, "Price (e.g. $250). Leave empty to show the label instead")}
    ${pair(`packages.${i}.period`, "Period")}
    ${pair(`packages.${i}.priceLabel`, "Label when no price")}
    ${pair(`packages.${i}.badge`, "Badge (optional)")}
    <label class="chk full"><input type="checkbox" data-path="packages.${i}.highlighted" ${p.highlighted ? "checked" : ""}> Highlight this package</label>
    <div class="full"><span class="lab">Features</span>
      ${(p.features || []).map((f, j) => `
        <div class="grid3">
          ${field(`packages.${i}.features.${j}.en`, "English")}
          ${field(`packages.${i}.features.${j}.ar`, "Arabic")}
          <button class="ib danger" data-act="feat-del" data-p="${i}" data-f="${j}">Remove</button>
        </div>`).join("")}
      <button class="btn ghost" data-act="feat-add" data-p="${i}" ${(p.features || []).length >= 8 ? "disabled" : ""}>Add feature</button>
    </div>
    <div class="full end">
      <button class="ib" data-act="pkg-up" data-i="${i}">↑ Move up</button>
      <button class="ib" data-act="pkg-down" data-i="${i}">↓ Move down</button>
      <button class="ib danger" data-act="pkg-del" data-i="${i}">Delete package</button>
    </div>`)).join("");
  panel.innerHTML = `
    <div class="head"><h2>Packages</h2><p class="note">Up to 4 packages, each with up to 8 features.</p></div>
    ${cards}
    <div class="end"><button class="btn" data-act="pkg-add" ${site.packages.length >= 4 ? "disabled" : ""}>Add package</button></div>`;
}

// ---- FAQ ----
function renderFaq() {
  const items = site.faq.map((f, i) => card(`
    ${pair(`faq.${i}.q`, "Question")}
    ${pair(`faq.${i}.a`, "Answer", true)}
    <div class="full end">
      <button class="ib" data-act="faq-up" data-i="${i}">↑ Move up</button>
      <button class="ib" data-act="faq-down" data-i="${i}">↓ Move down</button>
      <button class="ib danger" data-act="faq-del" data-i="${i}">Delete</button>
    </div>`)).join("");
  panel.innerHTML = `
    <div class="head"><h2>FAQ</h2><p class="note">Up to 10 questions.</p></div>
    ${items}
    <div class="end"><button class="btn" data-act="faq-add" ${site.faq.length >= 10 ? "disabled" : ""}>Add question</button></div>`;
}

// ---- Actions ----
function videoAction(a, i) {
  if (a === "up") move(videos, i, -1);
  else if (a === "down") move(videos, i, 1);
  else if (a === "feat") videos[i].featured = !videos[i].featured;
  else if (a === "del") { if (!confirm("Remove this video from the site?")) return; videos.splice(i, 1); }
  renderList();
  markDirty("videos");
}

function siteAction(a, i, p, f) {
  switch (a) {
    case "sec-up": move(site.sections.order, i, -1); break;
    case "sec-down": move(site.sections.order, i, 1); break;
    case "stat-add": if (site.stats.length < 6) site.stats.push({ value: "", label: { en: "", ar: "" } }); break;
    case "stat-del": site.stats.splice(i, 1); break;
    case "pkg-add":
      if (site.packages.length < 4) site.packages.push({
        name: { en: "New package", ar: "" }, price: null,
        period: { en: "/ month", ar: "/ شهرياً" },
        priceLabel: { en: "Quote", ar: "عرض سعر" },
        highlighted: false, badge: { en: "", ar: "" }, features: []
      });
      break;
    case "pkg-del": if (!confirm("Delete this package?")) return; site.packages.splice(i, 1); break;
    case "pkg-up": move(site.packages, i, -1); break;
    case "pkg-down": move(site.packages, i, 1); break;
    case "feat-add": if (site.packages[p].features.length < 8) site.packages[p].features.push({ en: "New feature", ar: "" }); break;
    case "feat-del": site.packages[p].features.splice(f, 1); break;
    case "faq-add": if (site.faq.length < 10) site.faq.push({ q: { en: "New question", ar: "" }, a: { en: "", ar: "" } }); break;
    case "faq-up": move(site.faq, i, -1); break;
    case "faq-down": move(site.faq, i, 1); break;
    case "faq-del": if (!confirm("Delete this question?")) return; site.faq.splice(i, 1); break;
    default: return;
  }
  markDirty("site");
  render();
}

async function save() {
  const btn = $("save");
  btn.disabled = true;
  setStatus("Saving…");
  try {
    if (dirty.videos) { await api("/api/content/videos", { method: "PUT", body: { videos } }); dirty.videos = false; }
    if (dirty.site) { await api("/api/content/site", { method: "PUT", body: site }); dirty.site = false; }
    setStatus("Saved. Live on the site in about 1–2 minutes.");
  } catch (err) {
    btn.disabled = false;
    setStatus(err.message, true);
  }
}

// ---- Events ----
$("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  $("login-err").textContent = "";
  try {
    const r = await api("/api/login", { method: "POST", body: { email: $("email").value, password: $("password").value } });
    token = r.token;
    sessionStorage.setItem(KEY, token);
    await loadAll();
    showApp();
  } catch (err) { $("login-err").textContent = err.message; }
});

$("logout").addEventListener("click", () => logout());
$("save").addEventListener("click", save);
document.querySelectorAll(".it").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));

panel.addEventListener("click", e => {
  const t = e.target;
  const fb = t.closest("[data-fmt]");
  if (fb) {
    fmt = fb.dataset.fmt;
    document.querySelectorAll("[data-fmt]").forEach(b => b.classList.toggle("on", b.dataset.fmt === fmt));
    return;
  }
  if (t.id === "v-add") return addVideo();
  const btn = t.closest("[data-act]");
  if (!btn) return;
  const a = btn.dataset.act, i = Number(btn.dataset.i), p = Number(btn.dataset.p), f = Number(btn.dataset.f);
  if (["up", "down", "feat", "del"].includes(a)) return videoAction(a, i);
  siteAction(a, i, p, f);
});

panel.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.path) {
    let v = t.type === "checkbox" ? t.checked : t.value;
    if (t.dataset.path.endsWith(".price")) v = v.trim() || null;
    setPath(site, t.dataset.path, v);
    return markDirty("site");
  }
  if (t.dataset.vis) { site.sections.visible[t.dataset.vis] = t.checked; return markDirty("site"); }
  if (t.id === "v-url") {
    const m = t.value.match(URL_RE);
    $("v-hint").textContent = m ? "Video ID: " + m[1] : "Paste a link to see the video ID";
  }
});

window.addEventListener("beforeunload", e => {
  if (dirty.videos || dirty.site) { e.preventDefault(); e.returnValue = ""; }
});

(async () => {
  if (!token) return showLogin();
  try { await loadAll(); showApp(); }
  catch (err) { showLogin(err.message); }
})();