// Login gate + content writer for the portfolio admin.
// Secrets (set with `wrangler secret put`): ADMIN_EMAIL, ADMIN_PASSWORD, SESSION_SECRET, GITHUB_TOKEN
// Variables (wrangler.toml): ALLOWED_ORIGIN, GITHUB_REPO, BRANCH

const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const FILES = { videos: "content/videos.json", site: "content/site.json" };
const enc = s => new TextEncoder().encode(s);

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (err) {
      console.error(err);
      return json({ error: "Server error. Try again." }, 500, env);
    }
  }
};

async function route(req, env) {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
  if (url.pathname === "/api/login" && req.method === "POST") return login(req, env);

  const m = url.pathname.match(/^\/api\/content\/(videos|site)$/);
  if (!m) return json({ error: "Not found" }, 404, env);
  if (!(await authorized(req, env))) return json({ error: "Please sign in again." }, 401, env);

  if (req.method === "GET") return readFile(m[1], env);
  if (req.method === "PUT") return writeFile(m[1], req, env);
  return json({ error: "Method not allowed" }, 405, env);
}

// ---------- Login and sessions ----------

async function login(req, env) {
  const body = await req.json().catch(() => ({}));
  const emailOk = eq(String(body.email || "").trim().toLowerCase(), env.ADMIN_EMAIL.toLowerCase());
  const passOk = eq(String(body.password || ""), env.ADMIN_PASSWORD);
  await new Promise(r => setTimeout(r, 500)); // slows down password guessing
  if (!(emailOk && passOk)) return json({ error: "Wrong email or password." }, 401, env);

  const payload = b64u(enc(JSON.stringify({ exp: Date.now() + 12 * 3600 * 1000 })));
  const sig = await sign(payload, env.SESSION_SECRET);
  return json({ token: `${payload}.${sig}` }, 200, env);
}

async function authorized(req, env) {
  const h = req.headers.get("Authorization") || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : "";
  const [payload, sig] = tok.split(".");
  if (!payload || !sig) return false;
  if (!eq(sig, await sign(payload, env.SESSION_SECRET))) return false;
  try {
    const data = JSON.parse(new TextDecoder().decode(unb64u(payload)));
    return data.exp > Date.now();
  } catch {
    return false;
  }
}

// ---------- GitHub read and write ----------

function ghFetch(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "portfolio-admin",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers || {})
    }
  });
}

async function readFile(name, env) {
  const r = await ghFetch(env, `${FILES[name]}?ref=${env.BRANCH}`);
  if (!r.ok) return json({ error: "Could not read the content." }, 502, env);
  const f = await r.json();
  const text = new TextDecoder().decode(b64ToBytes(f.content));
  return json({ content: JSON.parse(text), sha: f.sha }, 200, env);
}

async function writeFile(name, req, env) {
  const input = await req.json().catch(() => null);
  if (!input) return json({ error: "Bad request." }, 400, env);

  let clean;
  try {
    clean = name === "videos" ? cleanVideos(input) : cleanSite(input);
  } catch (err) {
    return json({ error: err.message }, 400, env);
  }

  const cur = await ghFetch(env, `${FILES[name]}?ref=${env.BRANCH}`);
  if (!cur.ok) return json({ error: "Could not read the current file." }, 502, env);
  const { sha } = await cur.json();

  const r = await ghFetch(env, FILES[name], {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `Update ${name} from admin`,
      content: bytesToB64(enc(JSON.stringify(clean, null, 2) + "\n")),
      sha,
      branch: env.BRANCH
    })
  });
  if (r.status === 409) return json({ error: "Someone changed this file. Reload and try again." }, 409, env);
  if (!r.ok) return json({ error: "Could not save. Try again." }, 502, env);
  return json({ ok: true }, 200, env);
}

// ---------- Validation (never trust the browser) ----------

function cleanVideos(input) {
  if (!Array.isArray(input.videos)) throw new Error("Invalid data.");
  if (input.videos.length > 200) throw new Error("Too many videos.");
  const s = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");

  const videos = input.videos.map((item, i) => {
    const v = item && typeof item === "object" ? item : {};
    const n = i + 1;
    const youtubeId = s(v.youtubeId, 11);
    if (!ID_RE.test(youtubeId)) throw new Error(`Video ${n}: invalid YouTube ID.`);
    if (!["long", "short"].includes(v.format)) throw new Error(`Video ${n}: format must be long or short.`);
    const en = s(v.title && v.title.en, 120);
    if (!en) throw new Error(`Video ${n}: English title is required.`);
    const resEn = s(v.result && v.result.en, 60);
    const resAr = s(v.result && v.result.ar, 60);
    return {
      id: s(v.id, 40) || `vid_${Date.now()}_${n}`,
      youtubeId,
      format: v.format,
      title: { en, ar: s(v.title && v.title.ar, 120) },
      tags: (Array.isArray(v.tags) ? v.tags : []).map(t => s(t, 30)).filter(Boolean).slice(0, 5),
      featured: v.featured === true,
      result: resEn || resAr ? { en: resEn, ar: resAr } : null,
      order: n
    };
  });
  return { videos };
}

// ---------- Site content validation ----------

function deepClean(v, depth = 0) {
  if (depth > 8) throw new Error("Data is too deeply nested.");
  if (typeof v === "string") return v.trim().slice(0, 600);
  if (typeof v === "number" || typeof v === "boolean" || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 100).map(x => deepClean(x, depth + 1));
  if (typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v)) if (!k.startsWith("__")) o[k] = deepClean(v[k], depth + 1);
    return o;
  }
  return null;
}

function cleanSite(input) {
  const s = deepClean(input);
  if (!s || typeof s !== "object") throw new Error("Invalid data.");
  const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const bi = (o, n) => ({ en: str(o && o.en, n), ar: str(o && o.ar, n) });
  const hero = s.hero || {};
  const c = s.contact || {};

  const name = bi(s.name, 80), niche = bi(s.niche, 120);
  const headline = bi(hero.headline, 160), primary = bi(hero.primaryCta, 40);
  if (!name.en || !niche.en || !headline.en || !primary.en)
    throw new Error("Name, niche, headline and main button need an English version.");

  const stats = (Array.isArray(s.stats) ? s.stats : []).slice(0, 6)
    .map(x => ({ value: str(x && x.value, 12), label: bi(x && x.label, 40) }))
    .filter(x => x.value);

  const packages = (Array.isArray(s.packages) ? s.packages : []).slice(0, 4).map(p => {
    p = p || {};
    const pname = bi(p.name, 40);
    if (!pname.en) throw new Error("Each package needs an English name.");
    return {
      name: pname,
      price: str(p.price, 20) || null,
      period: bi(p.period, 20),
      priceLabel: bi(p.priceLabel, 40),
      highlighted: p.highlighted === true,
      badge: bi(p.badge, 30),
      features: (Array.isArray(p.features) ? p.features : []).slice(0, 8)
        .map(f => bi(f, 120)).filter(f => f.en)
    };
  });

  const faq = (Array.isArray(s.faq) ? s.faq : []).slice(0, 10).map(f => {
    f = f || {};
    const q = bi(f.q, 160);
    if (!q.en) throw new Error("Each FAQ question needs an English version.");
    return { q, a: bi(f.a, 600) };
  });

  const email = str(c.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email address looks invalid.");
  const booking = str(c.bookingUrl, 200);
  if (booking && !/^https:\/\//.test(booking)) throw new Error("Booking link must start with https://");
  const yt = str(hero.showreelYoutubeId, 11);

  const keys = ["hero", "stats", "work", "packages", "faq", "cta"];
  const given = s.sections && Array.isArray(s.sections.order) ? s.sections.order : [];
  const order = [...new Set(given.filter(k => keys.includes(k)))];
  keys.forEach(k => { if (!order.includes(k)) order.push(k); });
  const visible = {};
  keys.forEach(k => { visible[k] = !(s.sections && s.sections.visible && s.sections.visible[k] === false); });

  const SOCIAL = ["facebook", "instagram", "x", "youtube", "tiktok", "linkedin", "behance", "other"];
  const social = (Array.isArray(s.social) ? s.social : []).slice(0, 12).map(x => {
    x = x || {};
    const url = str(x.url, 300);
    if (!url) return null; // empty rows are skipped
    if (!/^https:\/\//.test(url)) throw new Error("Social links must start with https://");
    const platform = SOCIAL.includes(x.platform) ? x.platform : "other";
    const label = bi(x.label, 30);
    if (platform === "other" && !label.en) throw new Error("Give each 'Other' link a name.");
    return { platform, label, url };
  }).filter(Boolean);

  const PRESETS = ["midnight-coral", "forest-gold", "ocean-blue", "violet-night", "clean-light", "warm-sand"];const th = s.theme || {};
  const theme = {
    preset: PRESETS.includes(th.preset) ? th.preset : "midnight-coral",
    accent: /^#[0-9a-fA-F]{6}$/.test(th.accent || "") ? th.accent : ""
  };

  return {
    name, niche, theme, social,
    hero: {
      headline, subheadline: bi(hero.subheadline, 400), primaryCta: primary,
      secondaryCta: bi(hero.secondaryCta, 40),
      showreelYoutubeId: /^[A-Za-z0-9_-]{11}$/.test(yt) ? yt : ""
    },
    stats, packages, faq,
    contact: {
      whatsapp: str(c.whatsapp, 20).replace(/\D/g, ""),
      bookingUrl: booking,
      email
    },
    sections: { order, visible }
  };
}

// ---------- Helpers ----------

function cors(env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET,PUT,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Vary": "Origin"
  };
}

function json(data, status, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...cors(env) }
  });
}

async function sign(msg, secret) {
  const key = await crypto.subtle.importKey("raw", enc(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc(msg));
  return b64u(new Uint8Array(sig));
}

function eq(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function b64u(bytes) {
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64u(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  s = s.padEnd(s.length + ((4 - (s.length % 4)) % 4), "=");
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}

function b64ToBytes(b64) {
  return Uint8Array.from(atob(b64.replace(/\s/g, "")), c => c.charCodeAt(0));
}

function bytesToB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
