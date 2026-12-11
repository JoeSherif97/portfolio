// Paste your Worker URL here after deploying (see worker/wrangler.toml)
const API = "https://portfolio-admin.youssefsherifwahib.workers.dev";

const KEY = "admin-token";
const URL_RE = /(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/;
const $ = id => document.getElementById(id);
const panel = $("panel");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let token = sessionStorage.getItem(KEY) || "";
let videos = [];
let fmt = "long";
let dirty = false;

async function api(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== "/api/login") {
    logout("Your session ended. Please sign in again.");
    throw new Error("Session ended.");
  }
  if (!r.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function showLogin(msg = "") {
  $("login-view").hidden = false;
  $("app-view").hidden = true;
  $("login-err").textContent = msg;
}

function logout(msg = "") {
  token = "";
  sessionStorage.removeItem(KEY);
  dirty = false;
  showLogin(msg);
}

function setStatus(msg, bad = false) {
  const s = $("status");
  s.textContent = msg;
  s.style.color = bad ? "#ff8a80" : "";
}

function markDirty() {
  dirty = true;
  $("save").disabled = false;
  setStatus("Unsaved changes");
}

async function loadVideos() {
  const r = await api("/api/content/videos");
  videos = r.content.videos || [];
  dirty = false;
  $("save").disabled = true;
}

function showApp() {
  $("login-view").hidden = true;
  $("app-view").hidden = false;
  renderVideos();
}

function renderVideos() {
  panel.innerHTML = `
    <div class="head">
      <h2>Video library</h2>
      <p class="note">Paste a YouTube link. Changes go live on the site after you publish.</p>
    </div>
    <div class="card form">
      <label class="full">YouTube link
        <input id="v-url" placeholder="https://youtu.be/...">
        <span class="note" id="v-hint">Paste a link to see the video ID</span>
      </label>
      <label>Title (English) <input id="v-ten"></label>
      <label>Title (Arabic) <input id="v-tar"></label>
      <div>
        <span class="lab">Format</span>
        <div class="seg">
          <button type="button" data-fmt="long" class="${fmt === "long" ? "on" : ""}">Long</button>
          <button type="button" data-fmt="short" class="${fmt === "short" ? "on" : ""}">Short</button>
        </div>
      </div>
      <label>Tags (comma separated) <input id="v-tags" placeholder="real estate, tour"></label>
      <label>Result (optional) <input id="v-res" placeholder="+120% watch time"></label>
      <label class="chk full"><input type="checkbox" id="v-feat"> Feature at top</label>
      <div class="full end">
        <span class="err" id="v-err"></span>
        <button class="btn" id="v-add" type="button">Add video</button>
      </div>
    </div>
    <div id="vlist"></div>`;
  renderList();
}

function renderList() {
  $("vlist").innerHTML = videos.length
    ? videos.map((v, i) => `
      <div class="row">
        <img class="vthumb" alt="" src="https://i.ytimg.com/vi/${esc(v.youtubeId)}/default.jpg">
        <div class="rinfo">
          <b>${esc(v.title && v.title.en)}</b>
          <div class="note">${v.format === "long" ? "Long" : "Short"}${v.tags && v.tags.length ? " · " + esc(v.tags.join(", ")) : ""}${v.result && v.result.en ? " · " + esc(v.result.en) : ""}</div>
        </div>
        <div class="ractions">
          <button class="ib" data-act="up" data-i="${i}" title="Move up">↑</button>
          <button class="ib" data-act="down" data-i="${i}" title="Move down">↓</button>
          <button class="ib ${v.featured ? "on" : ""}" data-act="feat" data-i="${i}" title="Feature">★</button>
          <button class="ib danger" data-act="del" data-i="${i}">Delete</button>
        </div>
      </div>`).join("")
    : `<p class="note">No videos yet. Add the first one above.</p>`;
}

function addVideo() {
  const m = $("v-url").value.match(URL_RE);
  const en = $("v-ten").value.trim();
  const err = !m ? "Paste a valid YouTube link." : !en ? "Enter an English title." : "";
  $("v-err").textContent = err;
  if (err) return;

  const res = $("v-res").value.trim();
  videos.push({
    id: "vid_" + Date.now(),
    youtubeId: m[1],
    format: fmt,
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
  markDirty();
}

async function save() {
  $("save").disabled = true;
  setStatus("Saving…");
  try {
    await api("/api/content/videos", { method: "PUT", body: { videos } });
    dirty = false;
    setStatus("Saved. Live on the site in about 1–2 minutes.");
  } catch (err) {
    $("save").disabled = false;
    setStatus(err.message, true);
  }
}

// Events
$("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  $("login-err").textContent = "";
  try {
    const r = await api("/api/login", {
      method: "POST",
      body: { email: $("email").value, password: $("password").value }
    });
    token = r.token;
    sessionStorage.setItem(KEY, token);
    await loadVideos();
    showApp();
  } catch (err) {
    $("login-err").textContent = err.message;
  }
});

$("logout").addEventListener("click", () => logout());
$("save").addEventListener("click", save);

panel.addEventListener("click", e => {
  const t = e.target;
  const fmtBtn = t.closest("[data-fmt]");
  if (fmtBtn) {
    fmt = fmtBtn.dataset.fmt;
    document.querySelectorAll("[data-fmt]").forEach(b => b.classList.toggle("on", b.dataset.fmt === fmt));
    return;
  }
  if (t.id === "v-add") return addVideo();

  const btn = t.closest("[data-act]");
  if (!btn) return;
  const i = Number(btn.dataset.i);
  const act = btn.dataset.act;
  if (act === "up" && i > 0) [videos[i - 1], videos[i]] = [videos[i], videos[i - 1]];
  else if (act === "down" && i < videos.length - 1) [videos[i + 1], videos[i]] = [videos[i], videos[i + 1]];
  else if (act === "feat") videos[i].featured = !videos[i].featured;
  else if (act === "del") {
    if (!confirm("Remove this video from the site?")) return;
    videos.splice(i, 1);
  } else return;
  renderList();
  markDirty();
});

panel.addEventListener("input", e => {
  if (e.target.id === "v-url") {
    const m = e.target.value.match(URL_RE);
    $("v-hint").textContent = m ? "Video ID: " + m[1] : "Paste a link to see the video ID";
  }
});

window.addEventListener("beforeunload", e => {
  if (dirty) { e.preventDefault(); e.returnValue = ""; }
});

// Start: reuse the session if it's still valid
(async () => {
  if (!token) return showLogin();
  try {
    await loadVideos();
    showApp();
  } catch (err) {
    showLogin(err.message);
  }
})();
