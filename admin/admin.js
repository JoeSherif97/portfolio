const API = "https://portfolio-admin.youssefsherifwahib.workers.dev";
const KEY = "admin-token";
const URL_RE = /(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/;
const SECTION_NAMES = { hero: "Hero", stats: "Stats", work: "Work", packages: "Packages", faq: "FAQ", cta: "Call to action" };
const PRESETS = [
  { id: "midnight-coral", name: "Midnight coral", bg: "#0c0c0e", accent: "#ff4d2e", text: "#f4f4f5" },
  { id: "forest-gold", name: "Forest gold", bg: "#0a1914", accent: "#e2b553", text: "#f3f1e6" },
  { id: "ocean-blue", name: "Ocean blue", bg: "#07111f", accent: "#3b82f6", text: "#eef4ff" },
  { id: "violet-night", name: "Violet night", bg: "#0f0a1a", accent: "#a855f7", text: "#f5f0ff" },
  { id: "clean-light", name: "Clean light", bg: "#fafaf9", accent: "#111827", text: "#111111" },
  { id: "warm-sand", name: "Warm sand", bg: "#f7f1e8", accent: "#c2410c", text: "#2a211a" }
];
const DEFAULT_THEME = { preset: "midnight-coral", accent: "" };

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
let videos = [], site = null, view = "videos", fmt = "long", editIndex = null;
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
  editIndex = null;
  $("save").disabled = true;
}

function showApp() { $("login-view").hidden = true; $("app-view").hidden = false; setView("videos"); }

function setView(v) {
  view = v;
  document.querySelectorAll(".it").forEach(b => b.classList.toggle("on", b.dataset.view === v));
  render();
}

function render() {
    const views = { videos: renderVideos, site: renderSite, packages: renderPackages, faq: renderFaq, colors: renderColors, social: renderSocial };
  views[view]();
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
    <div class="card form" id="vform">
      <h3 class="full" style="margin:0">${editIndex === null ? "Add a video" : "Edit video"}</h3>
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
      <div class="full end">
        <span class="err" id="v-err"></span>
        ${editIndex === null ? "" : '<button class="btn ghost" id="v-cancel" type="button">Cancel</button>'}
        <button class="btn" id="v-add" type="button">${editIndex === null ? "Add video" : "Save changes"}</button>
      </div>
    </div>
    <div id="vlist"></div>`;
  if (editIndex !== null) fillForm(videos[editIndex]);
  renderList();
}

function fillForm(v) {
  $("v-url").value = "https://youtu.be/" + v.youtubeId;
  $("v-ten").value = (v.title && v.title.en) || "";
  $("v-tar").value = (v.title && v.title.ar) || "";
  $("v-tags").value = (v.tags || []).join(", ");
  $("v-res").value = (v.result && v.result.en) || "";
  $("v-feat").checked = !!v.featured;
  $("v-hint").textContent = "Video ID: " + v.youtubeId;
}

function renderList() {
  $("vlist").innerHTML = videos.length ? videos.map((v, i) => `
    <div class="row ${i === editIndex ? "editing" : ""}">
      <img class="vthumb" alt="" src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/default.jpg">
      <div class="rinfo"><b>${esc(v.title && v.title.en)}</b>
        <div class="note">${v.format === "long" ? "Long" : "Short"}${v.tags && v.tags.length ? " · " + esc(v.tags.join(", ")) : ""}${v.result && v.result.en ? " · " + esc(v.result.en) : ""}</div></div>
      <div class="ractions">
        <button class="ib" data-act="edit" data-i="${i}" title="Edit">Edit</button>
        <button class="ib" data-act="up" data-i="${i}" title="Move up">↑</button>
        <button class="ib" data-act="down" data-i="${i}" title="Move down">↓</button>
        <button class="ib ${v.featured ? "on" : ""}" data-act="feat" data-i="${i}" title="Feature">★</button>
        <button class="ib danger" data-act="del" data-i="${i}">Delete</button>
      </div></div>`).join("") : `<p class="note">No videos yet. Add the first one above.</p>`;
}

function openEdit(i) {
  editIndex = i;
  fmt = videos[i].format;
  renderVideos();
  $("vform").scrollIntoView({ behavior: "smooth" });
}

function readVideoForm() {
  const m = $("v-url").value.match(URL_RE);
  const en = $("v-ten").value.trim();
  const err = !m ? "Paste a valid YouTube link." : !en ? "Enter an English title." : "";
  if (err) return { err };
  const res = $("v-res").value.trim();
  return {
    err: "",
    data: {
      youtubeId: m[1],
      format: fmt,
      title: { en, ar: $("v-tar").value.trim() },
      tags: $("v-tags").value.split(",").map(s => s.trim()).filter(Boolean),
      featured: $("v-feat").checked,
      result: res ? { en: res, ar: "" } : null
    }
  };
}

function submitVideo() {
  const { err, data } = readVideoForm();
  if (err) { $("v-err").textContent = err; return; }
  if (editIndex === null) {
    videos.push({ id: "vid_" + Date.now(), ...data, order: videos.length + 1 });
  } else {
    videos[editIndex] = { ...videos[editIndex], ...data };
  }
  editIndex = null;
  renderVideos();
  markDirty("videos");
}

function videoAction(a, i) {
  if (a === "edit") return openEdit(i);
  if (a === "feat") {
    videos[i].featured = !videos[i].featured;
    renderList();
    return markDirty("videos");
  }
  if (a === "del") {
    if (!confirm("Remove this video from the site?")) return;
    videos.splice(i, 1);
  } else if (a === "up") move(videos, i, -1);
  else if (a === "down") move(videos, i, 1);
  else return;
  editIndex = null; // keep the edit form in sync with the list
  renderVideos();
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

// ---- Social links (footer) ----
const SOC = [
  ["facebook", "Facebook"], ["instagram", "Instagram"], ["x", "X (Twitter)"],
  ["youtube", "YouTube"], ["tiktok", "TikTok"], ["linkedin", "LinkedIn"],
  ["behance", "Behance"], ["other", "Other (type a name)"]
];

function renderSocial() {
  const list = site.social || (site.social = []);
  panel.innerHTML = `
    <div class="head"><h2>Social links</h2>
      <p class="note">Shown in the footer. Facebook, Instagram, X, YouTube, TikTok, LinkedIn and Behance show an icon. For any other site, choose "Other" and type its name, such as Pinterest.</p></div>
    ${list.map((s, i) => `
      <div class="card form soc">
        <label>Platform
          <select data-soc="platform" data-i="${i}">
            ${SOC.map(([v, n]) => `<option value="${v}" ${s.platform === v ? "selected" : ""}>${n}</option>`).join("")}
          </select></label>
        <label>Name shown <input data-soc="label" data-i="${i}" value="${esc((s.label && s.label.en) || "")}" placeholder="e.g. Pinterest"></label>
        <label>Link (https://...) <input data-soc="url" data-i="${i}" value="${esc(s.url || "")}"></label>
        <div class="ractions">
          <button class="ib" data-act="soc-up" data-i="${i}">↑</button>
          <button class="ib" data-act="soc-down" data-i="${i}">↓</button>
          <button class="ib danger" data-act="soc-del" data-i="${i}">Delete</button>
        </div>
      </div>`).join("") || `<p class="note">No social links yet.</p>`}
    <div class="end"><button class="btn" data-act="soc-add" ${list.length >= 12 ? "disabled" : ""}>Add link</button></div>`;
}

// ---- Colors (one palette for English and Arabic) ----
function ensureTheme() {
  if (!site.theme) site.theme = { ...DEFAULT_THEME };
  return site.theme;
}

function inkFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#0c0c0e" : "#ffffff";
}

function currentPreset() {
  const t = ensureTheme();
  return PRESETS.find(p => p.id === t.preset) || PRESETS[0];
}

function renderColors() {
  const t = ensureTheme();
  const cur = currentPreset();
  panel.innerHTML = `
    <div class="head"><h2>Colors</h2>
      <p class="note">One palette for the whole site, in English and Arabic. Pick a preset, or change only the accent color.</p></div>
    <div class="presets">
      ${PRESETS.map(p => `
        <button type="button" class="preset ${p.id === cur.id ? "on" : ""}" data-preset="${p.id}" style="background:${p.bg};color:${p.text}">
          <span class="dot" style="background:${p.accent}"></span>${esc(p.name)}
        </button>`).join("")}
    </div>
    <h3>Accent color</h3>
    <div class="card form">
      <label>Accent color <input type="color" id="accent" value="${t.accent || cur.accent}"></label>
      <div class="full end">
        <span class="note">${t.accent ? "Custom accent in use" : "Using the preset accent"}</span>
        <button class="btn ghost" type="button" data-act="accent-reset">Use preset accent</button>
      </div>
    </div>
    <h3>Preview</h3>
    <div class="preview" id="preview">
      <b class="ptitle">Your headline</b>
      <span class="pnote">Sample text on this palette</span>
      <span class="pbtn">Book a call</span>
    </div>`;
  paintPreview();
}

function paintPreview() {
  const el = $("preview");
  if (!el) return;
  const t = ensureTheme();
  const cur = currentPreset();
  const accent = t.accent || cur.accent;
  el.style.background = cur.bg;
  el.style.color = cur.text;
  const btn = el.querySelector(".pbtn");
  btn.style.background = accent;
  btn.style.color = inkFor(accent);
}

function presetPick(id) {
  const t = ensureTheme();
  t.preset = id;
  t.accent = "";
  markDirty("site");
  renderColors();
}

// ---- Actions for site.json lists ----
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
    case "soc-add":
      if (!site.social) site.social = [];
      if (site.social.length < 12) site.social.push({ platform: "instagram", label: { en: "", ar: "" }, url: "" });
      break;
    case "soc-up": move(site.social, i, -1); break;
    case "soc-down": move(site.social, i, 1); break;
    case "soc-del": if (!confirm("Remove this link?")) return; site.social.splice(i, 1); break;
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
  if (t.id === "v-add") return submitVideo();
  if (t.id === "v-cancel") { editIndex = null; return renderVideos(); }
  const pb = t.closest("[data-preset]");
  if (pb) return presetPick(pb.dataset.preset);

  const btn = t.closest("[data-act]");
  if (!btn) return;
  const a = btn.dataset.act, i = Number(btn.dataset.i), p = Number(btn.dataset.p), f = Number(btn.dataset.f);
  if (["edit", "up", "down", "feat", "del"].includes(a)) return videoAction(a, i);
  if (a === "accent-reset") {
    ensureTheme().accent = "";
    markDirty("site");
    return renderColors();
  }
  siteAction(a, i, p, f);
});

panel.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "accent") {
    ensureTheme().accent = t.value;
    markDirty("site");
    return paintPreview();
  }
  if (t.dataset.path) {
    let v = t.type === "checkbox" ? t.checked : t.value;
    if (t.dataset.path.endsWith(".price")) v = v.trim() || null;
    setPath(site, t.dataset.path, v);
    return markDirty("site");
  }
  if (t.dataset.soc) {
    const s = site.social[Number(t.dataset.i)];
    if (t.dataset.soc === "label") s.label = { en: t.value, ar: "" };
    else s[t.dataset.soc] = t.value;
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