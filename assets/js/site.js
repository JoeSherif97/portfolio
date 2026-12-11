(() => {
  const LANG_KEY = "portfolio-lang";

  const UI = {
    en: {
      navWork: "Work", navPackages: "Packages", navFaq: "FAQ", langBtn: "العربية",
      selected: "Selected work", long: "Long form", shorts: "Shorts",
      packagesTitle: "Packages", choose: "Choose", faq: "Questions",
      ctaTitle: "Ready to get more views and clients?", ctaBtn: "Message on WhatsApp",
      rights: "All rights reserved.", showreel: "Play showreel"
    },
    ar: {
      navWork: "الأعمال", navPackages: "الباقات", navFaq: "الأسئلة", langBtn: "English",
      selected: "أعمال مختارة", long: "فيديوهات طويلة", shorts: "شورتس",
      packagesTitle: "الباقات", choose: "اختار", faq: "الأسئلة الشائعة",
      ctaTitle: "جاهز تزود المشاهدات والعملاء؟", ctaBtn: "راسلني على واتساب",
      rights: "جميع الحقوق محفوظة.", showreel: "شغّل الشورريل"
    }
  };

  let lang = localStorage.getItem(LANG_KEY) === "ar" ? "ar" : "en";
  let site = null;
  let videos = [];

  const $ = id => document.getElementById(id);
  const t = o => (o ? (o[lang] || o.en || "") : "");
  const ui = k => UI[lang][k] || UI.en[k] || "";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeId = id => (/^[A-Za-z0-9_-]{11}$/.test(id || "") ? id : "");
  const extAttr = href => (href.startsWith("#") ? "" : ' target="_blank" rel="noopener"');

  // Primary contact target: booking link, else WhatsApp, else the CTA section (placeholder)
  function ctaHref() {
    if (site.contact.bookingUrl) return site.contact.bookingUrl;
    const digits = (site.contact.whatsapp || "").replace(/\D/g, "");
    return digits ? `https://wa.me/${digits}` : "#cta";
  }

  // Thumbnail only. The iframe is created on click, so the page stays light.
  function thumb(youtubeId, cls = "") {
    const id = safeId(youtubeId);
    const img = id
      ? `<img class="thumb-img" loading="lazy" alt="" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" onerror="this.remove()">`
      : "";
    return `<div class="thumb ${cls}" ${id ? `data-yt="${id}" role="button" tabindex="0"` : ""}>${img}<span class="play-ico"></span></div>`;
  }

  function renderHero() {
    const h = site.hero;
    const href = ctaHref();
    $("hero-body").innerHTML = `
      <div class="hero-grid">
        <div>
          <span class="niche">${esc(t(site.niche))}</span>
          <h1>${esc(t(h.headline))}</h1>
          <p class="sub">${esc(t(h.subheadline))}</p>
          <div class="ctas">
            <a class="btn" href="${href}"${extAttr(href)}>${esc(t(h.primaryCta))}</a>
            <a class="btn ghost" href="#work">${esc(t(h.secondaryCta))}</a>
          </div>
        </div>
        ${thumb(h.showreelYoutubeId, "reel")}
      </div>`;
  }

  function renderStats() {
    $("stats-body").innerHTML = `<div class="stats">${site.stats.map(s =>
      `<div class="stat"><div class="n">${esc(s.value)}</div><div class="l">${esc(t(s.label))}</div></div>`
    ).join("")}</div>`;
  }

  function renderWork() {
    const sorted = videos.slice().sort((a, b) =>
      (Number(b.featured) - Number(a.featured)) || (a.order - b.order));
    const longs = sorted.filter(v => v.format === "long");
    const shorts = sorted.filter(v => v.format === "short");
    const card = v => `
      <article class="card">
        ${thumb(v.youtubeId, v.format === "short" ? "s" : "")}
        <div class="meta">
          <div class="t">${esc(t(v.title))}</div>
          ${v.result ? `<div class="r">${esc(t(v.result))}</div>` : ""}
        </div>
      </article>`;
    $("work-body").innerHTML = `
      <h2>${esc(ui("selected"))}</h2>
      ${longs.length ? `<h3 class="group-title">${esc(ui("long"))}</h3><div class="grid-long">${longs.map(card).join("")}</div>` : ""}
      ${shorts.length ? `<h3 class="group-title">${esc(ui("shorts"))}</h3><div class="grid-short">${shorts.map(card).join("")}</div>` : ""}`;
  }

  function renderPackages() {
    const href = ctaHref();
    $("packages-body").innerHTML = `
      <h2>${esc(ui("packagesTitle"))}</h2>
      <div class="pkgs">${site.packages.map(p => {
        const price = p.price
          ? `<div class="price">${esc(p.price)}${p.period ? `<span class="per">${esc(t(p.period))}</span>` : ""}</div>`
          : `<div class="price">${esc(t(p.priceLabel))}</div>`;
        return `
          <div class="pkg${p.highlighted ? " hot" : ""}">
            ${p.badge ? `<div class="badge">${esc(t(p.badge))}</div>` : ""}
            <div class="name">${esc(t(p.name))}</div>
            ${price}
            <ul>${p.features.map(f => `<li>${esc(t(f))}</li>`).join("")}</ul>
            <a class="btn${p.highlighted ? "" : " ghost"} full" href="${href}"${extAttr(href)}>${esc(ui("choose"))}</a>
          </div>`;
      }).join("")}</div>`;
  }

  function renderFaq() {
    $("faq-body").innerHTML = `
      <div class="faq-wrap">
        <h2>${esc(ui("faq"))}</h2>
        ${site.faq.map(f => `<details><summary>${esc(t(f.q))}</summary><p>${esc(t(f.a))}</p></details>`).join("")}
      </div>`;
  }

  function renderCta() {
    const href = ctaHref();
    $("cta-body").innerHTML = `
      <div class="cta-box">
        <h2>${esc(ui("ctaTitle"))}</h2>
        <a class="btn" href="${href}"${extAttr(href)}>${esc(ui("ctaBtn"))}</a>
      </div>`;
  }

  // Reorder and hide sections as configured in site.json
  function applySections() {
    const main = document.querySelector("main");
    site.sections.order.forEach(key => {
      const el = $(key);
      if (!el) return;
      main.appendChild(el);
      el.hidden = site.sections.visible[key] === false;
    });
  }

  function applyStatic() {
    document.querySelectorAll("[data-ui]").forEach(el => { el.textContent = ui(el.dataset.ui); });
    $("year").textContent = new Date().getFullYear();
    if (!site) return;
    $("brand").textContent = t(site.name);
    $("foot-name").textContent = t(site.name);
    document.title = `${t(site.name)} · ${t(site.niche)}`;
  }

  // Accent color: pick white or black text, whichever reads better on it
  function inkFor(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#0c0c0e" : "#ffffff";
  }

  function applyTheme() {
    const t = site.theme || {};
    const root = document.documentElement;
    root.dataset.theme = t.preset || "midnight-coral";
    if (t.accent) {
      root.style.setProperty("--accent", t.accent);
      root.style.setProperty("--accent-ink", inkFor(t.accent));
    } else {
      root.style.removeProperty("--accent");
      root.style.removeProperty("--accent-ink");
    }
  }

    const SOCIAL_ICONS = {
    facebook: "fa-brands fa-facebook-f", instagram: "fa-brands fa-instagram",
    x: "fa-brands fa-x-twitter", youtube: "fa-brands fa-youtube",
    tiktok: "fa-brands fa-tiktok", linkedin: "fa-brands fa-linkedin-in",
    behance: "fa-brands fa-behance"
  };
  const SOCIAL_NAMES = {
    facebook: "Facebook", instagram: "Instagram", x: "X", youtube: "YouTube",
    tiktok: "TikTok", linkedin: "LinkedIn", behance: "Behance"
  };

  function renderSocial() {
    const el = $("social");
    if (!el) return;
    const items = (site.social || []).filter(s => s.url);
    el.innerHTML = items.map(s => {
      const name = esc(t(s.label) || SOCIAL_NAMES[s.platform] || "");
      const icon = SOCIAL_ICONS[s.platform];
      return `<a href="${esc(s.url)}" target="_blank" rel="noopener">${icon ? `<i class="${icon}" aria-hidden="true"></i>` : ""}<span>${name}</span></a>`;
    }).join("");
    el.hidden = items.length === 0;
  }

  function renderAll() {
    applyTheme();
    renderHero();
    renderStats();
    renderWork();
    renderPackages();
    renderFaq();
    renderCta();
    renderSocial();
    applySections();
    applyStatic();
  }

  function setLang(next) {
    lang = next;
    localStorage.setItem(LANG_KEY, next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.lang = next;
    if (site) renderAll(); else applyStatic();
  }

  // Click or Enter on a thumbnail swaps it for the YouTube player
  function mountPlayer(el) {
    const id = el.dataset.yt;
    if (!id) return;
    el.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0"
      title="Video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
    el.removeAttribute("data-yt");
    el.classList.add("playing");
  }
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-yt]");
    if (el) mountPlayer(el);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    const el = e.target.closest && e.target.closest("[data-yt]");
    if (el) mountPlayer(el);
  });

  async function init() {
    $("langToggle").addEventListener("click", () => setLang(lang === "en" ? "ar" : "en"));
    setLang(lang);
    try {
      const [s, v] = await Promise.all([
        fetch("content/site.json?v=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("site.json " + r.status); return r.json(); }),
fetch("content/videos.json?v=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("videos.json " + r.status); return r.json(); })
      ]);
      site = s;
      videos = v.videos || [];
      renderAll();
    } catch (err) {
      console.error(err);
      document.querySelector("main").innerHTML =
        `<div class="container" style="padding-top:60px">Could not load the content. If you opened index.html directly, run it from a local server (see the README).</div>`;
    }
  }

  init();
})();
