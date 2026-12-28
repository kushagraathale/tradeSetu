// TradeSetu app: router, store and views. Plain JS on Sutra markup.
(function () {
  "use strict";
  const D = window.TS_DATA, T = window.TS;
  const I = (n, s = 16) => window.ic(n, s);
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const view = $("#view");

  // ---------------------------------------------------------------- store
  const KEY = "tradesetu:v1";
  const blank = () => ({ status: "new", step: 0, form: {}, docs: {}, products: [], exporterId: null, verifiedAt: null, shortlist: [], threads: {}, payments: [], theme: null, impView: "grid", money: { cur: "INR", unit: "ship" }, mshort: [], scenarios: [] });
  let S = (() => { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { return blank(); } })();
  const B = window.TSB || { enabled: false, user: null, queue() {} }; // js/backend.js; guest-only when not configured
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: app still works for this visit */ }
    B.queue(S);
  };
  const listed = () => S.status === "listed";

  // ---------------------------------------------------------------- helpers
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const usd = (v, dp = 0) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: dp, minimumFractionDigits: dp });
  const usdM = (v) => (v >= 1000 ? "$" + (v / 1000).toFixed(1) + "B" : "$" + v + "M");
  const inr = (v) => "₹" + Math.round(v).toLocaleString("en-IN");
  const inrN = (v, dp = 0) => (v < 0 ? "−" : "") + "₹" + Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const money = (v, cur) => { const n = Number(v); return ({ USD: "$", EUR: "€", GBP: "£", AED: "AED " }[cur] || "") + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  const pct = (v, dp = 1) => (v < 0 ? "−" : "") + Math.abs(v).toFixed(dp) + "%";
  const C = (cc) => D.COUNTRIES[cc];
  const P = (id) => T.product(id);
  const IMP = (id) => D.IMPORTERS.find((i) => i.id === id);
  const initials = (n) => n.split(/\s+/).filter((w) => /^[A-Za-zÀ-ž]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const when = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const SPIN = '<svg class="un-spin" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-opacity=".25" stroke-width="2"/><path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const loz = (t, k = "") => `<span class="un-lozenge${k ? " un-lozenge--" + k : ""}">${esc(t)}</span>`;
  const meter = (s) => `<div class="ts-score" title="Score ${s} of 100"><div class="ts-score-track"><div class="ts-score-fill ${s >= 70 ? "ts-score-fill--hi" : s < 45 ? "ts-score-fill--lo" : ""}" style="width:${s}%"></div></div><b>${s}</b></div>`;
  const G = window.TS_GLOSS || {};
  // "?" button that opens a plain-language explanation of a trade term.
  const tip = (k) => (G[k] ? `<button type="button" class="ts-term" data-term="${k}" aria-label="What is ${esc(G[k].t)}?">${I("help", 14)}</button>` : "");
  const myProducts = () => (S.products.length ? S.products : D.PRODUCTS.map((p) => p.id));
  const hashFor = (path, params) => "#/" + path + (params && Object.keys(params).length ? "?" + new URLSearchParams(params) : "");

  function field({ id, label, req, type = "text", value = "", ph = "", help = "", err = "", attrs = "", area = false }) {
    const desc = ` aria-describedby="${id}-h"`;
    const ctl = area ? `<textarea id="${id}" data-f="${id}" rows="3" placeholder="${esc(ph)}"${desc} ${attrs}>${esc(value)}</textarea>` : `<input id="${id}" data-f="${id}" type="${type}" value="${esc(value)}" placeholder="${esc(ph)}"${desc} ${attrs}${err ? ' aria-invalid="true"' : ""}>`;
    // The helper is always rendered (hidden when empty) so checks can update it in place; data-help keeps the original hint.
    return `<div class="un-field"><label class="un-label" for="${id}">${label}${req ? '<span class="un-req" aria-hidden="true">*</span>' : ""}</label><div class="un-input${area ? " un-input--area" : ""}${err ? " un-input--invalid" : ""}">${ctl}</div><span class="un-helper${err ? " un-helper--error" : ""}" id="${id}-h" data-help="${esc(help)}" aria-live="polite">${err ? I("error", 14) + esc(err) : help}</span></div>`;
  }
  // Update one field's error or confirmation without re-rendering (so focus and clicks aren't disturbed).
  function setFieldState(id, err, ok) {
    const el = $("#" + id), h = $("#" + id + "-h");
    if (!el || !h) return;
    el.closest(".un-input").classList.toggle("un-input--invalid", !!err);
    if (err) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
    h.className = "un-helper" + (err ? " un-helper--error" : ok ? " ts-helper--ok" : "");
    h.innerHTML = err ? I("error", 14) + esc(err) : ok ? I("success", 14) + esc(ok) : h.dataset.help;
  }

  function select({ id, label, options, value, req, help = "", attrs = "" }) {
    const opts = options.map((o) => (o.group ? `<optgroup label="${esc(o.group)}">${o.items.map((x) => `<option value="${esc(x[0])}"${String(x[0]) === String(value) ? " selected" : ""}>${esc(x[1])}</option>`).join("")}</optgroup>` : `<option value="${esc(o[0])}"${String(o[0]) === String(value) ? " selected" : ""}>${esc(o[1])}</option>`)).join("");
    return `<div class="un-field">${label ? `<label class="un-label" for="${id}">${label}${req ? '<span class="un-req" aria-hidden="true">*</span>' : ""}</label>` : ""}<div class="un-input"><select id="${id}" data-f="${id}" ${attrs}>${opts}</select><span>${I("chevron-down")}</span></div>${help ? `<span class="un-helper">${help}</span>` : ""}</div>`;
  }
  const productOptions = () => {
    const mine = S.products.map((id) => [id, `${P(id).name} · HS ${P(id).hs}`]);
    const rest = D.PRODUCTS.filter((p) => !S.products.includes(p.id)).map((p) => [p.id, `${p.name} · HS ${p.hs}`]);
    return mine.length ? [{ group: "Your products", items: mine }, ...(rest.length ? [{ group: "Other products", items: rest }] : [])] : rest;
  };

  // action: optional { label, run } shown as a button (e.g. Undo); the toast then stays up longer.
  function toast(msg, icon = "success", action) {
    const t = $("#toast");
    t.innerHTML = I(icon) + `<span>${esc(msg)}</span>` + (action ? `<button type="button" class="ts-toast-act">${esc(action.label)}</button>` : "");
    t.classList.add("is-on");
    t.classList.toggle("has-act", !!action);
    clearTimeout(toast._t);
    const hide = () => t.classList.remove("is-on", "has-act");
    if (action) t.querySelector(".ts-toast-act").addEventListener("click", () => { clearTimeout(toast._t); hide(); action.run(); });
    toast._t = setTimeout(hide, action ? 7000 : 2600);
  }

  // ---------------------------------------------------------------- modal
  // dirty: optional () => bool. While it returns true, Close, Cancel, Esc and outside clicks ask before discarding.
  function openModal({ title, size = "m", render, wire, icon, dirty }) {
    const root = $("#overlay-root");
    const wrap = document.createElement("div");
    wrap.className = "ts-overlay";
    const last = document.activeElement;
    const api = {
      el: wrap,
      update() {
        const r = render(api);
        wrap.innerHTML = `<div class="un-modal${size === "m" ? " un-modal--m" : ""}" role="dialog" aria-modal="true" aria-labelledby="mdl-t"><div class="un-modal-header">${icon ? `<span>${I(icon, 24)}</span>` : ""}<h3 id="mdl-t">${esc(r.title || title)}</h3><button class="un-btn un-btn--subtle un-btn--icon" data-close aria-label="Close">${I("close")}</button></div><div class="un-modal-body">${r.body}</div>${r.foot ? `<div class="un-modal-footer">${r.foot}</div>` : ""}</div>`;
        wire && wire(wrap, api);
      },
      close() {
        wrap.remove(); document.removeEventListener("keydown", onKey);
        // Re-enable whatever is now on top: the previous modal, or the page.
        const under = root.lastElementChild;
        if (under) under.inert = false; else $(".ts-app").inert = false;
        last && last.isConnected && last.focus && last.focus();
      },
      // Close unless there is unsaved input; then ask first.
      request() {
        if (!(dirty && dirty())) return api.close();
        const m = $(".un-modal", wrap);
        const open = $(".ts-discard", m);
        if (open) return $("[data-keep]", open).focus();
        const bar = document.createElement("div");
        bar.className = "ts-discard";
        bar.setAttribute("role", "alertdialog");
        bar.setAttribute("aria-labelledby", "discard-t");
        bar.innerHTML = `<span class="ts-discard-ic">${I("warning", 20)}</span><div><b id="discard-t">Discard this draft?</b><span class="ts-subtlest">What you entered here will be lost.</span></div><button type="button" class="un-btn un-btn--subtle" data-keep>Keep editing</button><button type="button" class="un-btn un-btn--danger" data-discard>Discard</button>`;
        m.appendChild(bar);
        $("[data-keep]", bar).focus();
      },
    };
    const onKey = (e) => {
      if (e.key !== "Escape" || root.lastElementChild !== wrap) return;
      const bar = $(".ts-discard", wrap);
      if (bar) { bar.remove(); const f = $("textarea, input:not([type=hidden]):not([disabled]), select", wrap); f && f.focus(); } else api.request();
    };
    wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) api.request(); });
    wrap.addEventListener("click", (e) => {
      if (e.target.closest("[data-discard]")) return api.close();
      if (e.target.closest("[data-keep]")) return e.target.closest(".ts-discard").remove();
      if (e.target.closest("[data-close]")) api.request();
    });
    document.addEventListener("keydown", onKey);
    // Everything behind the modal is inert: no Tab stops, no clicks, hidden from screen readers.
    $(".ts-app").inert = true;
    if (root.lastElementChild) root.lastElementChild.inert = true;
    root.appendChild(wrap);
    api.update();
    const f = $("input:not([type=hidden]), select, textarea, button.un-btn--primary", wrap);
    f && f.focus();
    return api;
  }

  function openTerm(k) {
    const g = G[k];
    if (!g) return;
    openModal({
      title: g.t,
      icon: "help",
      render: () => ({
        body: `<div class="un-stack-lg"><span class="ts-muted">${esc(g.full)}</span><p style="margin:0">${esc(g.d)}</p>${g.src ? `<a class="un-link ts-inl" href="${esc(g.src[1])}" target="_blank" rel="noopener">${esc(g.src[0])} ${I("external", 14)}</a>` : ""}</div>`,
        foot: `<a class="un-btn un-btn--subtle" href="#/terms" data-close-nav>All trade terms</a><button class="un-btn un-btn--primary" data-close>Got it</button>`,
      }),
      wire(el, api) { $("[data-close-nav]", el).addEventListener("click", () => api.close()); },
    });
  }

  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };

  // ---------------------------------------------------------------- router
  // live: repaints the screen in place. Screens that paint in parts set it; the others are rendered again.
  let acts = {}, ins = {}, lastPath = null, live = null;
  const refresh = () => (live ? live() : render());
  function parse() {
    const h = location.hash.replace(/^#\/?/, "");
    const [p, qs] = h.split("?");
    return { path: (p || "").split("/").filter(Boolean), q: new URLSearchParams(qs || "") };
  }
  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  const setQuery = (path, params) => history.replaceState(null, "", hashFor(path, params));

  // Planning and buyer previews are open to everyone, so exporters see the payoff before the paperwork.
  // Names, messages and payments need a verified exporter.
  const NAV = [
    ["", "home", "Overview"],
    ["plan", "route", "Plan"],
    ["buyers", "users", "Buyers"],
    ["deals", "message", "Deals"],
    ["licences", "shield", "Licences"],
  ];
  // Earlier addresses, so old links and bookmarks keep working.
  const MOVED = { markets: "plan", routes: "plan", importers: "buyers", importer: "buyers", inbox: "deals", payments: "deals", onboard: "licences" };
  function forward() {
    const { path, q } = parse(), to = MOVED[path[0]];
    if (!to) return;
    const o = Object.fromEntries(q), old = byRef(path[0] === "importer" ? path[1] : o.t);
    if (to === "buyers" && o.sort === "imports") o.m = "size";
    if (old) o[to === "deals" ? "d" : "b"] = buyerRef(old);
    ["sort", "view", "t"].forEach((k) => delete o[k]);
    setQuery(to, o);
  }
  function renderChrome(section) {
    const unread = Object.values(S.threads).filter((t) => t.unread).length, waiting = S.payments.filter((x) => x.status === "awaiting").length;
    $("#side").innerHTML = `<div class="un-sidenav-header"><span class="un-tile un-tile--blue">${I("globe", 18)}</span><div><b>${esc(S.form.company || "Your export desk")}</b><small>${listed() ? "Listed exporter · " + esc(S.exporterId) : "Not verified yet"}</small></div></div>` +
      NAV.map(([p, icon, label]) => {
        const sel = section === p;
        let badge = "";
        if (p === "licences" && !listed()) badge = `<span class="un-badge ts-navdot">${S.status === "failed" ? "Fix" : "Start"}</span>`;
        if (p === "deals" && unread) badge = `<span class="un-badge un-badge--primary">${unread}<span class="ts-sr"> new</span></span>`;
        else if (p === "deals" && waiting) badge = `<span class="un-badge">${waiting}<span class="ts-sr"> waiting for payment</span></span>`;
        const lock = p === "deals" && !listed() ? `<span class="ts-navlock" title="Opens after verification">${I("lock", 14)}<span class="ts-sr">, locked until you're verified</span></span>` : "";
        return `<a class="un-navitem${sel ? " un-navitem--selected" : ""}" href="#/${p}"${sel ? ' aria-current="page"' : ""}>${I(icon)}${label}${badge || lock}</a>`;
      }).join("") +
      `<a class="un-navitem${section === "terms" ? " un-navitem--selected" : ""}" href="#/terms" style="margin-top:auto"${section === "terms" ? ' aria-current="page"' : ""}>${I("book")}Trade terms</a>` +
      `<div class="ts-side-foot ts-subtlest" style="margin-top:0">Prototype with sample data.<span class="ts-side-more"> Licence checks and payments run in sandbox mode.</span></div>`;
    $("#status-pill").innerHTML = listed() ? `<a href="#/licences" style="text-decoration:none">${loz("Listed exporter", "success")}</a>` : `<a href="#/licences" style="text-decoration:none">${loz(S.status === "failed" ? "Verification failed" : "Not verified", S.status === "failed" ? "removed" : "moved")}</a>`;
    $("#me-avatar").textContent = B.user ? initials(S.form.company || B.user.email.split("@")[0]) || "EX" : S.form.company ? initials(S.form.company) : "EX";
    const ab = $("#account-btn");
    if (ab) { ab.disabled = !B.enabled; ab.setAttribute("aria-label", !B.enabled ? "Guest (accounts are off)" : B.user ? `Account: ${B.user.email}` : "Sign in"); ab.dataset.sync = B.user ? syncState : "guest"; }
  }

  // Phone header search: open state lives on the top bar.
  function closeSearch() { $(".ts-topnav").classList.remove("is-searching"); $("#search-btn").setAttribute("aria-expanded", "false"); }

  function render() {
    closeSearch();
    acts = {}; ins = {}; live = null; openDeal = null;
    forward();
    const { path, q } = parse();
    const section = path[0] || "";
    const key = path.join("/");
    let out;
    if (!path[0]) out = overview();
    else if (path[0] === "plan") out = plan(q);
    else if (path[0] === "buyers") out = buyers(q);
    else if (path[0] === "deals") out = listed() ? deals(q) : lockedDeals();
    else if (path[0] === "licences") out = licences();
    else if (path[0] === "terms") out = terms();
    else out = { html: `<div class="ts-page"><div class="un-empty"><h1 class="un-h-m">Page not found</h1><a class="un-btn un-btn--primary" href="#/">Go to overview</a></div></div>` };
    view.innerHTML = out.html;
    renderChrome(section);
    out.mount && out.mount();
    if (key !== lastPath) {
      view.scrollTop = 0;
      // Move focus to the new page's heading so keyboard and screen-reader users start there (not on first load).
      const h = $("h1", view);
      if (lastPath !== null && h && !$("#overlay-root").children.length) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
      lastPath = key;
    }
    $("#side").classList.remove("is-open");
    document.title = (out.title ? out.title + " · " : "") + "TradeSetu";
  }

  // delegated events
  document.addEventListener("click", (e) => {
    const term = e.target.closest("[data-term]");
    if (term) { e.preventDefault(); e.stopPropagation(); openTerm(term.dataset.term); return; }
    const a = e.target.closest("[data-act]");
    const fn = a && (acts[a.dataset.act] || (a.dataset.act === "signin" ? openAccount : null)); // signin works on every page
    // Links belong to the app's hash router. Sutra's demo script (sutra.js) cancels clicks on .un-navitem and
    // other nav patterns to fake a selection, so keep it away from real links and let the browser follow them.
    if (!fn && e.target.closest("a[href]")) { e.stopImmediatePropagation(); return; }
    if (fn) {
      e.preventDefault(); fn(a, e);
      // The app owns these buttons' pressed/checked state; stop Sutra's generic toggle (sutra.js) from flipping it back.
      e.stopImmediatePropagation();
    }
  });
  view.addEventListener("input", (e) => { const n = e.target.closest("[data-in]"); if (n && ins[n.dataset.in]) ins[n.dataset.in](n, e); });
  view.addEventListener("focusout", (e) => { const n = e.target.closest("[data-in]"); if (n && ins.blur) ins.blur(n, e); });
  view.addEventListener("change", (e) => { const n = e.target.closest("[data-ch]"); if (n && ins[n.dataset.ch]) ins[n.dataset.ch](n, e); });

  // ---------------------------------------------------------------- locked
  function lockedDeals() {
    acts.sample = () => { useSample(); go("#/licences"); };
    return {
      title: "Deals",
      html: `<div class="pl pl--one"><div class="pl-top"><h1>Deals</h1></div><div class="pl-card pl-empty"><h2>Your deals will be here</h2><p class="ts-muted">Each buyer gets one deal, with your messages, payment and route together. Deals open once your GSTIN, IEC, RCMC and AD code are checked.</p><div class="pl-btns"><a class="un-btn un-btn--primary pl-btn" href="#/licences">${I("shield")}${S.status === "new" ? "Start verification" : "Continue verification"}</a><a class="un-btn un-btn--default pl-btn" href="#/buyers">${I("users")}Look at buyers</a></div><button type="button" class="un-btn un-btn--link" data-act="sample">Or try with a sample exporter</button></div></div>`,
    };
  }

  // ---------------------------------------------------------------- overview
  function overview() {
    acts.sample = () => { useSample(); go("#/licences"); };
    if (!listed()) {
      const nCountries = new Set(D.IMPORTERS.map((i) => i.cc)).size;
      return {
        title: "Overview",
        html: `<div class="ts-page">
        <section class="ts-hero">
          <div class="un-stack-lg" style="gap:20px">
            ${loz("Exporter onboarding", "new")}
            <h1>Export from India with verified buyers and the most profitable routes</h1>
            <p>Get listed as a verified exporter, see which countries want your product, compare every port and lane by profit, then write to buyers and set up payment in one place.</p>
            <div class="un-row"><a class="un-btn un-btn--primary un-btn--large" href="#/licences">${I("shield")}${S.status === "new" ? "Start verification" : "Continue verification"}</a><a class="un-btn un-btn--default un-btn--large" href="#/plan">${I("route")}Plan a shipment first</a></div>
            ${(() => { const r = T.rankMarkets("spices", "mumbai")[0]; return `<a class="ts-preview" href="${hashFor("plan", { p: "spices", cc: r.cc })}"><span class="ts-subtlest">For example</span><b>Pepper &amp; dried chilli to ${esc(r.country.name)}: about ${inrN(r.best.profit * T.FX.USD)} profit per container via ${esc(r.best.gateway.name.split(" (")[0])}</b><span class="ts-subtlest">Sample figures. See the route ${I("arrow-right", 14)}</span></a>`; })()}
            <button class="un-btn un-btn--link" style="align-self:flex-start" data-act="sample">Or try everything with a sample exporter</button>
          </div>
          <div class="un-card">
            <h3 class="un-h-s">How it works</h3>
            <ol class="ts-steps-list">
              ${[["shield", "Verify your licences", "IEC, GSTIN, RCMC and AD code are checked, then you are listed."], ["globe", "Find where to export", "Markets ranked by demand, growth, tariffs and margin."], ["route", "Pick the most profitable route", "Every Indian port and airport compared by landed profit."], ["users", "Connect and get paid", "Write to buyers and send a Letter of Credit, wire, escrow or payment link."]].map(([ic, t, d], i) => `<li><span class="un-tile un-tile--s ${["un-tile--blue", "un-tile--teal", "un-tile--purple", "un-tile--green"][i]}">${I(ic, 14)}</span><div><b>${t}</b><span class="ts-muted">${d}</span></div></li>`).join("")}
            </ol>
          </div>
        </section>
        <div class="ts-cols ts-cols-3">
          <div class="un-card un-card--flat"><div class="un-kpi-label">Buyers in the directory</div><div class="un-kpi-value">${D.IMPORTERS.length}</div><span class="ts-subtlest">across ${nCountries} countries</span></div>
          <div class="un-card un-card--flat"><div class="un-kpi-label">Product categories</div><div class="un-kpi-value">${D.PRODUCTS.length}</div><span class="ts-subtlest">mapped to HS codes and export councils</span></div>
          <div class="un-card un-card--flat"><div class="un-kpi-label">Routes compared per shipment</div><div class="un-kpi-value">${D.PORTS.length + D.AIRPORTS.length}</div><span class="ts-subtlest">${D.PORTS.length} sea ports, ${D.AIRPORTS.length} air cargo hubs</span></div>
        </div></div>`,
      };
    }
    const prods = myProducts();
    const top = prods.flatMap((pid) => T.rankMarkets(pid, S.form.dispatch).slice(0, 3).map((r) => ({ ...r, pid }))).sort((a, b) => b.score - a.score);
    const best = top[0];
    const matched = D.IMPORTERS.filter((i) => i.products.some((p) => prods.includes(p)));
    const recs = matched.slice().sort((a, b) => b.score - a.score).slice(0, 3);
    const awaiting = S.payments.filter((p) => p.status === "awaiting");
    return {
      title: "Overview",
      html: `<div class="ts-page">
      <div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:6px"><h1>${esc(S.form.company)}</h1><div class="un-row">${loz("Listed exporter", "success")}<span class="ts-subtlest">${esc(S.exporterId)} · verified ${new Date(S.verifiedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></div></div><div class="un-row"><a class="un-btn un-btn--default" href="#/plan">${I("route")}Plan a shipment</a><a class="un-btn un-btn--primary" href="#/buyers">${I("users")}See buyers</a></div></div></div>
      <div class="ts-cols ts-cols-4">
        <div class="un-card"><div class="un-kpi-label">Matched buyers</div><div class="un-kpi-value">${matched.length}</div><span class="ts-subtlest">buying ${prods.length === 1 ? "your product" : "your " + prods.length + " products"}</span></div>
        <div class="un-card"><div class="un-kpi-label">Top market</div><div class="un-kpi-value">${best.country.flag} ${esc(best.country.name.replace("United ", "U. "))}</div><span class="ts-subtlest">${esc(P(best.pid).name)} · score ${best.score}</span></div>
        <div class="un-card"><div class="un-kpi-label">Best route margin</div><div class="un-kpi-value">${pct(best.best.margin)}</div><span class="ts-subtlest">${inrN(best.best.profit * T.FX.USD)} profit per container via ${esc(best.best.gateway.name.split(" (")[0])}</span></div>
        <div class="un-card"><div class="un-kpi-label">Payments awaiting</div><div class="un-kpi-value">${awaiting.length}</div><span class="ts-subtlest">${awaiting.length ? usd(awaiting.reduce((s, p) => s + p.amount * (T.FX[p.currency] / T.FX.USD), 0)) + " outstanding" : "No open requests"}</span></div>
      </div>
      <div class="un-card">
        <div class="ts-card-head"><h2 class="un-h-s">Best markets for your products</h2><a class="un-link" href="#/plan">See all markets</a></div>
        <div class="ts-table-wrap"><table class="un-table"><thead><tr><th>Market</th><th>Product</th><th class="un-num">Import demand</th><th class="un-num">Growth</th><th>Best route</th><th class="un-num">Margin</th><th>Score</th></tr></thead><tbody>
        ${top.slice(0, 6).map((r) => `<tr data-act="goroute" data-p="${r.pid}" data-cc="${r.cc}"><td class="ts-nowrap"><span class="ts-flag">${r.country.flag}</span> <a class="ts-rowlink" href="${hashFor("plan", { p: r.pid, cc: r.cc })}">${esc(r.country.name)}</a></td><td>${esc(P(r.pid).name)}</td><td class="un-num">${usdM(r.demand)}</td><td class="un-num">${pct(r.growth)}</td><td class="ts-nowrap"><span class="ts-inl">${r.best.mode === "sea" ? I("route", 14) : I("plane", 14)} ${esc(r.best.gateway.name)}</span></td><td class="un-num ${r.best.margin >= 0 ? "ts-pos" : "ts-neg"}">${pct(r.best.margin)}</td><td>${meter(r.score)}</td></tr>`).join("")}
        </tbody></table></div>
      </div>
      <div class="un-stack-lg"><div class="ts-card-head"><h2 class="un-h-s">Recommended buyers</h2><a class="un-link" href="#/buyers">See all buyers</a></div><div class="ts-imp-grid">${recs.map(buyerCard).join("")}</div></div>
      </div>`,
      mount() { acts.goroute = (el) => go(hashFor("plan", { p: el.dataset.p, cc: el.dataset.cc })); wireBuyerCards(); },
    };
  }

  // ---------------------------------------------------------------- licences
  // Verification flow in Hindi or Marathi (js/i18n.js, draft translations). Other pages stay in English for now.
  const LANGS = [["en", "English"], ["hi", "हिन्दी"], ["mr", "मराठी"]];
  const lang = () => (S.lang === "hi" || S.lang === "mr" ? S.lang : "en");
  function t(str, v) {
    const row = (window.TS_I18N || {})[str], lg = lang();
    let out = (lg !== "en" && row && row[lg]) || str;
    if (v != null) typeof v === "object" ? Object.entries(v).forEach(([k, x]) => { out = out.split("{" + k + "}").join(x); }) : (out = out.split("{x}").join(v));
    return out;
  }

  const DOCS = [["iec", "IEC certificate", "Download it from the DGFT portal"], ["gst", "GST registration certificate", "Form GST REG-06"], ["rcmc", "RCMC certificate", "Issued by your Export Promotion Council"], ["ad", "AD code registration letter", "From your authorised dealer bank"]];
  let tried = {}; // fields whose missing or wrong value should show

  function useSample() {
    const pan = "AAKCS4821M", g = "27" + pan + "1Z";
    S = Object.assign(blank(), { theme: S.theme, impView: S.impView, lang: S.lang, step: 3, status: "draft" });
    S.form = { company: "Sahyadri Agro Exports Pvt Ltd", pan, iec: pan, gstin: g + T.gstChecksum(g), email: "exports@sahyadriagro.example", phone: "+91 98200 41234", dispatch: "mumbai", address: "Plot 14, MIDC Industrial Area, Vashi, Navi Mumbai 400703", epc: "Spices Board", rcmcNo: "SB/RCMC/2024/118204", rcmcValid: "2029-03-31", bank: "HDFC Bank", adcode: "51000290012345" };
    S.docs = { iec: { name: "IEC_certificate.pdf", size: 184320 }, gst: { name: "GST_REG-06.pdf", size: 251904 }, rcmc: { name: "RCMC_SpicesBoard.pdf", size: 120832 }, ad: { name: "AD_code_letter_HDFC.pdf", size: 98304 }, lic_FSSAI_licence: { name: "FSSAI_central_licence.pdf", size: 143360 } };
    S.products = ["spices", "tea", "basmati"];
    save();
  }

  // Everything still missing or wrong, by field id.
  function licErrors() {
    const f = S.form, e = {};
    if (!f.company || f.company.trim().length < 3) e.company = t("Enter your registered company name.");
    if (!T.V.gstin(f.gstin || "", null)) e.gstin = t("This GSTIN is not valid. Check the 15 characters, including the last check digit.");
    else if (!T.V.pan(f.pan || "") || f.iec !== f.pan) e.gstin = t("The PAN inside this GSTIN is not valid. Check characters 3 to 12.");
    if (!T.V.email(f.email || "")) e.email = t("Enter a valid email address.");
    if (!T.V.phone(f.phone || "")) e.phone = t("Enter a 10-digit Indian mobile number.");
    if (!f.epc) e.epc = t("Choose the council that issued your RCMC.");
    if (!T.V.rcmc(f.rcmcNo || "")) e.rcmcNo = t("Enter your RCMC number.");
    if (!f.rcmcValid || !(new Date(f.rcmcValid) > new Date())) e.rcmcValid = t("The RCMC must be valid today. Renew it with your council if it has expired.");
    if (!f.bank) e.bank = t("Choose your AD bank.");
    if (!T.V.adcode(f.adcode || "")) e.adcode = t("The AD code has 14 digits.");
    DOCS.forEach(([k, n]) => { if (!S.docs[k]) e["doc_" + k] = t("Upload your {x}.", t(n)); });
    if (!S.products.length) e.products = t("Pick at least one product you export.");
    extraLicences().forEach((l) => { if (!S.docs[licKey(l)]) e["doc_" + licKey(l)] = t("Upload your {x}.", l); });
    return e;
  }
  const extraLicences = () => [...new Set(S.products.map((p) => P(p).licence).filter(Boolean))];
  const licKey = (l) => "lic_" + l.replace(/\W+/g, "_");
  // The checklist: each line is done when none of its fields has an error.
  function licItems() {
    const e = licErrors();
    return [
      { k: "biz", name: t("Your business"), ids: ["gstin", "company", "email", "phone"] },
      { k: "prod", name: t("What do you export?"), ids: ["products"] },
      ...DOCS.map(([k, n]) => ({ k, name: t(n), ids: { rcmc: ["epc", "rcmcNo", "rcmcValid", "doc_rcmc"], ad: ["bank", "adcode", "doc_ad"] }[k] || ["doc_" + k] })),
      ...extraLicences().map((l) => ({ k: licKey(l), name: l, ids: ["doc_" + licKey(l)] })),
    ].map((x) => ({ ...x, done: !x.ids.some((id) => e[id]) }));
  }

  // Help for exporters who don't have a licence yet: who issues it, what to send, roughly how long.
  const HOWTO = {
    rcmc: { q: "I don't have an RCMC yet, or mine has expired", steps: [
      "Pick the council for your main product (for spices, the Spices Board). If you export many kinds of goods, FIEO can register you instead.",
      "Apply, or renew, online through DGFT's e-RCMC service, choosing that council. Have your IEC, GST certificate, a bank certificate and the council's membership fee ready.",
      "Approval time varies by council, from a few days to a few weeks. Ask the council if you need it sooner."],
      links: [["DGFT e-RCMC", "https://www.dgft.gov.in"], ["Spices Board", "https://www.indianspices.com"], ["FIEO", "https://www.fieo.org"]] },
    ad: { q: "I don't have an AD code yet", steps: [
      "Ask the bank that will receive your export payments for an AD code letter. Banks usually want your IEC, GST certificate and a cancelled cheque or account details.",
      "Register the AD code on ICEGATE for each port you'll ship from. Your customs agent (CHA) can do this for you.",
      "It often takes a few working days. You need it before your first shipping bill, not before you start talking to buyers."],
      links: [["ICEGATE", "https://www.icegate.gov.in"]] },
  };
  const howto = (k) => { const h = HOWTO[k]; return `<details class="ts-howto"><summary>${I("help", 16)}${esc(t(h.q))}</summary><ol>${h.steps.map((x) => `<li>${esc(t(x))}</li>`).join("")}</ol><p class="ts-subtlest">${h.links.map(([l, u]) => `<a class="un-link" href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join(" · ")} · ${t("Your details so far are saved on this device; come back when you have it.")}</p></details>`; };

  let licOpen = null, lastChecks = null, verifying = false; // the open paper, the latest results, and whether checks are running

  function licences() {
    if (listed()) return licencesDone();
    const f = S.form;
    // The PAN sits inside the GSTIN, and an IEC issued since 2017 is the PAN, so one number fills in all three.
    const fromGstin = () => { if (T.V.gstin(f.gstin || "", null)) f.pan = f.iec = f.gstin.slice(2, 12); };
    fromGstin();
    let checksHtml = "";
    const errText = (id) => (tried[id] && licErrors()[id]) || "";
    const errLine = (id) => (errText(id) ? `<span class="un-helper un-helper--error">${I("error", 14)}${esc(errText(id))}</span>` : "");
    const fileBtn = (k, name) => `<label class="un-btn un-btn--default pl-btn pl-file">${S.docs[k] ? t("Replace") : t("Upload")}<input type="file" id="up-${k}" accept=".pdf,image/*" data-ch="doc" data-doc="${k}" aria-label="${esc(S.docs[k] ? t("Replace") : t("Upload"))}: ${esc(name)}"></label>`;
    const fileLine = (k, hint) => { const d = S.docs[k]; return d ? `${esc(d.name)}, ${Math.max(1, Math.round(d.size / 1024))} KB` : `${esc(hint)}. ${t("PDF, JPG or PNG")}`; };
    const FIELDS = {
      rcmc: () => `${select({ id: "epc", label: `${t("Export Promotion Council")} ${tip("epc")}`, req: true, value: f.epc || "", options: [["", t("Choose a council")], ...D.EPCS.map((e) => [e, e])], attrs: 'data-ch="f"' })}
        ${field({ id: "rcmcNo", label: t("RCMC number"), req: true, value: f.rcmcNo, ph: "SB/RCMC/2024/118204", err: errText("rcmcNo"), attrs: 'data-in="f"' })}
        ${field({ id: "rcmcValid", label: t("Valid until"), req: true, type: "date", value: f.rcmcValid, err: errText("rcmcValid"), attrs: 'data-in="f"' })}`,
      ad: () => `${select({ id: "bank", label: t("AD bank"), req: true, value: f.bank || "", options: [["", t("Choose your bank")], ...D.BANKS.map((b) => [b, b])], attrs: 'data-ch="f"' })}
        ${field({ id: "adcode", label: t("AD code"), req: true, value: f.adcode, ph: t("14 digits"), err: errText("adcode"), help: t("Registered with ICEGATE for your port of export."), attrs: 'data-in="f" inputmode="numeric" maxlength="14"' })}`,
    };
    const summary = { rcmc: () => `${esc(f.epc)}, ${esc(f.rcmcNo)}`, ad: () => `${esc(f.bank)}, ${esc(f.adcode)}` };
    // A paper that needs only its file has the upload button on the line. RCMC and AD code open to show their fields.
    function paper(item, hint, term) {
      const { k, name, done } = item, long = !!FIELDS[k], open = long && licOpen === k;
      return `<li class="pl-box pl-paper" id="item-${k}"><span class="un-tile ${done ? "un-tile--green" : "un-tile--blue"}" aria-hidden="true">${I(done ? "check" : "file", 18)}</span>
        <div class="pl-paper-t"><h3>${esc(name)}${term ? " " + tip(term) : ""}</h3><span class="ts-muted">${long ? (done ? summary[k]() : esc(hint)) : fileLine(k, hint)}</span>${done ? `<span class="ts-sr">${t("Done")}</span>` : ""}${long ? "" : errLine("doc_" + k)}</div>
        ${long ? `<button type="button" class="un-btn un-btn--default pl-btn" data-act="open" data-k="${k}" aria-expanded="${open}" aria-label="${open ? t("Close") : done ? t("Edit") : t("Add")}: ${esc(name)}">${open ? t("Close") : done ? t("Edit") : t("Add")}</button>` : fileBtn(k, name)}
        ${open ? `<div class="pl-paper-more"><div class="ts-form-grid">${FIELDS[k]()}</div>${k === "rcmc" ? errLine("epc") : errLine("bank")}
          <div class="pl-row pl-fileline"><div><b>${t("The certificate or letter itself")}</b><span class="ts-subtlest">${fileLine(k, hint)}</span>${errLine("doc_" + k)}</div>${fileBtn(k, name)}</div>
          <button type="button" class="un-btn un-btn--primary pl-btn" data-act="saved" data-k="${k}">${t("Done")}</button></div>` : ""}
        ${long && !done ? howto(k) : ""}</li>`;
    }
    const model = () => { const items = licItems(); return { items, n: items.filter((x) => x.done).length, next: items.find((x) => !x.done) }; };
    const parts = {
      progress: ({ items, n, next }) => `<h2 class="un-h-xs">${next ? t("{a} of {b} done", { a: n, b: items.length }) : t("Everything is in place")}</h2><div class="pl-prog" aria-hidden="true">${items.map((x) => `<i class="${x.done ? "is-on" : ""}"></i>`).join("")}</div><p class="ts-muted">${next ? t("Add these in any order. We keep your place.") : t("Run the checks to get listed.")}</p>
        ${n || S.form.gstin ? "" : `<button type="button" class="un-btn un-btn--link" data-act="sample">${t("Fill with sample details")}</button>`}<button type="button" class="un-btn un-btn--primary pl-btn un-btn--full" data-act="next">${next ? t("Next: {x}", esc(next.name)) : t("Run verification")}</button>`,
      derived: () => `<h2 class="un-h-xs">${t("From your GSTIN")}</h2>${T.V.gstin(f.gstin || "", null) ? `<dl class="pl-kv"><div><dt>PAN</dt><dd>${esc(f.pan)}</dd></div><div><dt>IEC ${tip("iec")}</dt><dd>${esc(f.iec)}</dd></div><div><dt>${t("Entity type")}</dt><dd>${esc(T.ENTITY[f.pan[3]] || "—")}</dd></div><div><dt>${t("State")}</dt><dd>${esc(D.STATES[f.gstin.slice(0, 2)])}</dd></div></dl>` : `<p class="ts-muted">${t("Your PAN, IEC, entity type and state are all inside it. Type one number and check the rest.")}</p>`}`,
      bizstate: ({ items }) => (items[0].done ? loz(t("Done"), "success") : ""),
      prodstate: ({ items }) => (items[1].done ? loz(t("Done"), "success") : ""),
      proderr: () => errLine("products"),
      papers: ({ items }) => items.slice(2).map((x) => {
        const doc = DOCS.find(([k]) => k === x.k);
        return paper(x, doc ? t(doc[2]) : t("Required for {x}", S.products.filter((p) => licKey(P(p).licence || "") === x.k).map((p) => P(p).name).join(", ")), { rcmc: "rcmc", ad: "ad" }[x.k]);
      }).join(""),
      council: () => { const other = [...new Set(S.products.map((p) => P(p).epc))].filter((e) => e !== f.epc); return f.epc && f.epc !== "FIEO" && other.length ? `<p class="pl-tip">${t("Your RCMC is from {a}. Some products you picked usually register with {b}. A FIEO RCMC also works for multi-product exporters.", { a: esc(f.epc), b: esc(other.join(t(" or "))) })}</p>` : ""; },
      checks: ({ next }) => {
        if (verifying) return checksHtml; // runChecks is writing here
        const failed = S.status === "failed";
        if (next && !failed) return (checksHtml = `<p class="ts-muted">${t("The checks open when every line above is done.")}</p>`);
        const checks = (failed && lastChecks) || checkList();
        return (checksHtml = `${failed ? `<div class="un-section-msg un-section-msg--error">${I("error", 24)}<div class="un-section-msg-body"><h4>${t("Some checks did not pass")}</h4><p>${t("Fix the details marked below, then run verification again.")}</p></div></div>` : ""}
        <ul class="ts-checks" id="checks">${checks.map((c) => `<li data-s="${failed ? (c.ok ? "ok" : "fail") : "wait"}"><span class="ts-check-ic">${failed ? I(c.ok ? "success" : "error", 20) : I("clock", 18)}</span><div><b>${esc(c.t)}</b><small>${esc(failed ? c.d : c.src)}</small></div>${failed && !c.ok ? `<button type="button" class="un-btn un-btn--default un-btn--compact" data-act="fix" data-k="${c.k}">${t("Fix")}</button>` : ""}</li>`).join("")}</ul>
        <button type="button" class="un-btn un-btn--primary pl-btn" data-act="run" id="run-btn"${next ? " disabled" : ""}>${I("shield")}${failed ? t("Run verification again") : t("Run verification")}</button>`);
      },
    };
    return {
      title: "Licences",
      html: `<div class="pl pl-lic" id="licences" lang="${lang()}">
      <div class="pl-top"><h1>${t("Licences")}</h1><div class="pl-actions"><div class="un-segmented" role="radiogroup" aria-label="${t("Language")}">${LANGS.map(([k, n]) => `<button type="button" role="radio" data-act="lang" data-l="${k}" lang="${k}" aria-checked="${lang() === k}">${n}</button>`).join("")}</div></div></div>
      <div class="pl-side pl-side--cards">
        ${part("progress", "section", "pl-card pl-pad pl-stack")}
        ${part("derived", "section", "pl-card pl-pad pl-stack")}
        <section class="pl-card pl-pad pl-stack"><h2 class="un-h-xs">${t("What we check today")}</h2><p class="ts-muted">${t("The format and match of your numbers, and that each file is there. We do not yet look them up with DGFT, GSTN or ICEGATE.")}</p></section>
      </div>
      <div class="pl-main pl-main--one">
        ${B.enabled && !B.user ? `<div class="un-section-msg">${I("user", 20)}<div class="un-section-msg-body"><p>You're working as a guest, so this is saved in this browser only and verification is a demo. <button type="button" class="un-btn un-btn--link" data-act="signin">Sign in</button> to save it to an account and get verified by the server.</p></div></div>` : ""}
        ${lang() !== "en" ? `<div class="un-section-msg">${I("info", 20)}<div class="un-section-msg-body"><p>${t("Translation in review. If anything is unclear, switch to English.")}</p></div></div>` : ""}
        <section class="pl-sec" id="item-biz"><div class="pl-row"><h2 class="un-h-xs">${t("Your business")}</h2>${part("bizstate", "span")}</div><div class="pl-box ts-form-grid">
          <div class="ts-span-2">${field({ id: "gstin", label: `GSTIN ${tip("gstin")}`, req: true, value: f.gstin, ph: "27AAKCS4821M1ZW", help: t("15 characters, from your GST certificate"), attrs: 'data-in="f" maxlength="15" autocomplete="off" spellcheck="false" style="text-transform:uppercase"' })}</div>
          <div class="ts-span-2">${field({ id: "company", label: t("Registered company name"), req: true, value: f.company, ph: t("As on your GST certificate"), attrs: 'data-in="f" maxlength="200" autocomplete="organization"' })}</div>
          ${field({ id: "email", label: t("Business email"), req: true, type: "email", value: f.email, ph: "exports@company.in", attrs: 'data-in="f" maxlength="254" autocomplete="email"' })}
          ${field({ id: "phone", label: t("Mobile number"), req: true, type: "tel", value: f.phone, ph: "+91 98200 41234", attrs: 'data-in="f" maxlength="20" autocomplete="tel"' })}
          ${select({ id: "dispatch", label: t("Goods dispatched from"), value: f.dispatch || "mumbai", options: D.DISPATCH.map((d) => [d.id, d.name]), help: t("Used to cost the trip to each port."), attrs: 'data-ch="f"' })}
          ${field({ id: "address", label: t("Registered address"), value: f.address, ph: t("Street, city, PIN code"), attrs: 'data-in="f" maxlength="500" autocomplete="street-address"' })}
        </div></section>
        <section class="pl-sec" id="item-prod"><div class="pl-row"><h2 class="un-h-xs">${t("What do you export?")} ${tip("hs")}</h2>${part("prodstate", "span")}</div><div class="ts-pick" role="group" aria-label="${t("What do you export?")}">${D.PRODUCTS.map((p) => `<label><span class="un-check"><input type="checkbox" data-ch="prod" value="${p.id}"${S.products.includes(p.id) ? " checked" : ""}><span class="un-box">${I("check", 12)}</span></span><span><b>${esc(p.name)}</b><br><span class="ts-subtlest">HS ${p.hs}, ${esc(p.epc)}</span></span></label>`).join("")}</div>${part("proderr")}</section>
        <section class="pl-sec"><h2 class="un-h-xs">${t("Your papers")}</h2>${part("papers", "ul", "pl-papers")}${part("council")}${B.user ? "" : `<span class="ts-subtlest">${t("Files stay on this device in the prototype. Only file names are saved.")}</span>`}</section>
        <section class="pl-sec" id="item-checks"><h2 class="un-h-xs">${t("Check and get listed")}</h2>${part("checks", "div", "pl-box pl-stack")}</section>
      </div></div>`,
      mount() {
        const root = $("#licences"), paintParts = painter(root, parts);
        const keep = () => { const n = licItems().filter((x) => x.done).length; S.step = Math.min(3, n); if (S.status === "new") S.status = "draft"; save(); };
        const paint = (skip) => paintParts(model(), skip);
        live = paint;
        const inPapers = (el) => (el.tagName === "INPUT" && el.closest("[data-part=papers]") ? "papers" : "");
        const okText = (id) => ({ gstin: t("Looks right. We filled in the rest."), email: t("Looks right"), phone: t("Looks right"), adcode: t("Looks right"), rcmcNo: t("Looks right"), rcmcValid: t("Valid today") }[id]);
        const check = (el) => { const err = licErrors()[el.id]; setFieldState(el.id, err, err ? null : okText(el.id)); };
        ins.f = (el) => {
          let v = el.value;
          if (el.id === "gstin") { v = v.toUpperCase().replace(/\s/g, ""); if (el.value !== v) el.value = v; }
          f[el.id] = v;
          if (el.id === "gstin") fromGstin();
          keep();
          // A GSTIN is confirmed as soon as it is complete. Other fields clear their error as soon as it is fixed.
          if (el.getAttribute("aria-invalid") === "true" || (el.id === "gstin" && v.length === 15)) check(el);
          paint(inPapers(el));
        };
        // Check a field when the person leaves it, but only if they typed something; empty ones are flagged on Next or Done.
        // Not when a button is being pressed: the new text would move the button from under the pointer.
        ins.blur = (el, e) => { if (el.id !== "address" && el.isConnected && el.value.trim() && !(e.relatedTarget && e.relatedTarget.closest("button, label"))) check(el); };
        ins.prod = (el) => { S.products = el.checked ? [...new Set([...S.products, el.value])] : S.products.filter((p) => p !== el.value); keep(); paint(); };
        ins.doc = async (el) => {
          const file = el.files && el.files[0]; if (!file) return;
          const key = el.dataset.doc;
          if (!B.user) { S.docs[key] = { name: file.name, size: file.size }; keep(); paint(); toast(t("{x} attached", file.name)); return; }
          // Signed in: the file goes to private storage, because the server checks the files themselves.
          const lab = el.closest("label"); lab.setAttribute("aria-busy", "true"); lab.firstChild.textContent = "…"; el.disabled = true;
          let err = null;
          try { S.docs[key] = await B.uploadDoc(key, file); keep(); toast(t("{x} attached", file.name)); } catch (e) { err = e; }
          if (err) toast(`Couldn't upload ${file.name}: ${err.message || "try again"}`, "error");
          if (parse().path[0] === "licences" && live) { live("papers"); live(); }
        };
        // The first press takes the person to the line; pressing again while it is still incomplete shows what is missing.
        const goTo = (k, show) => {
          const item = licItems().find((x) => x.k === k);
          if (["rcmc", "ad"].includes(k)) licOpen = k;
          if (show) item.ids.forEach((id) => { tried[id] = true; });
          paint();
          const box = $("#item-" + k);
          if (show && k === "biz") item.ids.forEach((id) => { const err = licErrors()[id]; if (err) setFieldState(id, err); });
          box.scrollIntoView({ block: "start", behavior: "smooth" });
          const errs = licErrors(), ids = item.ids.filter((id) => errs[id]);
          const first = ids.map((id) => $("#" + id) || $("#up-" + id.replace("doc_", ""))).find(Boolean) || $("input, select, button", box);
          first && first.focus({ preventScroll: true });
        };
        let went = null;
        acts.next = () => {
          const next = licItems().find((x) => !x.done);
          if (!next) { $("#item-checks").scrollIntoView({ block: "start", behavior: "smooth" }); runChecks(); return; }
          goTo(next.k, went === next.k); went = next.k;
        };
        acts.open = (el) => { const k = el.dataset.k; licOpen = licOpen === k ? null : k; paint(); };
        acts.saved = (el) => {
          const k = el.dataset.k, item = licItems().find((x) => x.k === k);
          if (!item.done) return goTo(k, true);
          licOpen = null; paint();
          const b = $(`[data-act=open][data-k="${k}"]`); b && b.focus();
        };
        acts.sample = () => { useSample(); tried = {}; licOpen = null; render(); toast(t("Sample exporter details filled in")); };
        acts.lang = (el) => { S.lang = el.dataset.l; save(); render(); const b = $(`[data-act=lang][data-l="${S.lang}"]`); b && b.focus(); };
        acts.fix = (el) => goTo(el.dataset.k, true);
        acts.run = () => runChecks();
        paint();
        if (T.V.gstin(f.gstin || "", null)) setFieldState("gstin", null, okText("gstin"));
      },
    };
  }

  function checkList() {
    const f = S.form;
    const lacking = licItems().find((x) => ["gst", "iec", "rcmc", "ad"].includes(x.k) || /^lic_/.test(x.k) ? !S.docs[x.k] : false);
    return [
      { t: t("PAN format and entity type"), src: "Income Tax Department", ok: T.V.pan(f.pan || ""), d: T.V.pan(f.pan || "") ? `${f.pan} · ${T.ENTITY[f.pan[3]]}` : t("PAN is not in a valid format"), k: "biz" },
      { t: t("IEC is active and matches PAN"), src: "DGFT IEC records", ok: T.V.iec(f.iec || "", f.pan), d: T.V.iec(f.iec || "", f.pan) ? t("IEC {x} active", f.iec) : t("IEC does not match PAN"), k: "biz" },
      { t: t("GSTIN check digit, state and PAN link"), src: "GSTN public search", ok: T.V.gstin(f.gstin || "", f.pan), d: T.V.gstin(f.gstin || "", f.pan) ? `${f.gstin} · ${D.STATES[f.gstin.slice(0, 2)]} · check digit ${f.gstin[14]} correct` : t("GSTIN failed validation"), k: "biz" },
      { t: t("RCMC with {x}", f.epc || t("your council")), src: "Export Promotion Council", ok: !!f.epc && T.V.rcmc(f.rcmcNo || "") && new Date(f.rcmcValid) > new Date(), d: t("{a} · valid until {b}", { a: f.rcmcNo || "—", b: f.rcmcValid ? new Date(f.rcmcValid).toLocaleDateString(lang() + "-IN", { month: "short", year: "numeric" }) : "—" }), k: "rcmc" },
      { t: t("AD code registered with {x}", f.bank || t("your bank")), src: "ICEGATE", ok: !!f.bank && T.V.adcode(f.adcode || ""), d: f.adcode ? t("AD code {x}", f.adcode) : t("Missing AD code"), k: "ad" },
      { t: t("Licence documents received"), src: "Your uploads", ok: !lacking && !!S.products.length, d: lacking ? t("Upload your {x}.", lacking.name) : t("{x} documents attached", Object.keys(S.docs).length), k: lacking ? lacking.k : "gst" },
      { t: t("Denied-party and sanctions screening"), src: "DGFT denied entity list, UN and OFAC lists", ok: true, d: t("No matches found"), k: "biz" },
    ];
  }

  // Signed in, the server re-runs every check (supabase/migrations) and is the only one that can list you.
  // As a guest, the same rules run in the browser and the result stays on this device.
  const DOC_NAMES = Object.fromEntries(DOCS.map(([k, n]) => [k, n]));
  function runChecks() {
    const btn = $("#run-btn");
    if (btn) { btn.disabled = true; btn.innerHTML = SPIN + t("Verifying"); }
    let checks = checkList();
    let server = null;
    verifying = true;
    if (B.user) {
      server = B.verify().then((res) => {
        checks = checks.map((c, n) => {
          const r = res.checks[n] || {};
          const d = r.key === "docs" && !r.ok && /^Missing: /.test(r.detail)
            ? "Missing: " + r.detail.slice(9).split(", ").map((k) => t(DOC_NAMES[k] || k.replace(/^lic_/, "").replace(/_/g, " "))).join(", ")
            : r.detail;
          return Object.assign({}, c, { ok: !!r.ok, d });
        });
        return res;
      });
      server.catch(() => {}); // handled where it's awaited
    }
    const items = $$("#checks li");
    items.forEach((li) => { li.dataset.s = "wait"; li.querySelector(".ts-check-ic").innerHTML = I("clock", 18); const b = li.querySelector("button"); b && b.remove(); });
    let i = 0, serverRes = null;
    const take = (res) => { S.status = res.status === "listed" ? "listed" : "failed"; S.exporterId = res.exporterId; S.verifiedAt = res.verifiedAt; save(); };
    const step = () => {
      if (!items[0].isConnected) { // the person left the page: keep what the server decided
        verifying = false;
        if (server) server.then((res) => { take(res); if (parse().path[0] === "licences") render(); else renderChrome(parse().path[0] || ""); }, () => {});
        return;
      }
      // Before revealing the first result, wait for the server's answer.
      if (i === 1 && server && !serverRes) {
        server.then((res) => { serverRes = res; step(); }, (err) => {
          verifying = false;
          if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = I("shield") + t("Run verification"); }
          items.forEach((li) => { li.dataset.s = "wait"; li.querySelector(".ts-check-ic").innerHTML = I("clock", 18); });
          toast(`Verification didn't run: ${err.message || "connection problem"}. Your details are saved; try again.`, "error");
        });
        return;
      }
      if (i > 0) {
        const li = items[i - 1], c = checks[i - 1];
        li.dataset.s = c.ok ? "ok" : "fail";
        li.querySelector(".ts-check-ic").innerHTML = c.ok ? I("success", 20) : I("error", 20);
        li.querySelector("small").textContent = c.d;
      }
      if (i === items.length) {
        const ok = checks.every((c) => c.ok);
        verifying = false; lastChecks = checks;
        if (serverRes) take(serverRes);
        else if (ok) {
          S.status = "listed"; S.verifiedAt = Date.now();
          let h = 0; for (const ch of S.form.gstin) h = (h * 31 + ch.charCodeAt(0)) % 100000;
          S.exporterId = "TS-EXP-" + String(h).padStart(5, "0");
        } else S.status = "failed";
        save();
        setTimeout(() => { if (parse().path[0] === "licences") render(); else renderChrome(parse().path[0] || ""); if (!ok) { const box = $("#item-checks"); box && box.scrollIntoView({ block: "start" }); } }, ok ? 500 : 0);
        if (ok) toast(t("Verified. You are now a listed exporter."));
        return;
      }
      items[i].dataset.s = "run";
      items[i].querySelector(".ts-check-ic").innerHTML = SPIN;
      items[i].querySelector("small").textContent = t("Checking {x}…", checks[i].src);
      i++;
      setTimeout(step, 550 + Math.random() * 450);
    };
    step();
  }

  function licencesDone() {
    const f = S.form, back = lastBuyer || D.IMPORTERS.find((i) => S.shortlist.includes(i.id));
    acts.reset = () => openModal({
      title: "Reset the demo?",
      icon: "refresh",
      render: () => ({
        body: `<p>This clears everything saved ${B.user ? "on this device and in your account (" + esc(B.user.email) + "), including uploaded licence documents" : "on this device"}: your exporter profile and verification, ${Object.keys(S.threads).length} conversation${Object.keys(S.threads).length === 1 ? "" : "s"}, ${S.payments.length} payment request${S.payments.length === 1 ? "" : "s"} and your shortlist. It can't be undone.</p>`,
        foot: `<button class="un-btn un-btn--subtle" data-close>Cancel</button><button class="un-btn un-btn--danger" data-x="reset">${I("refresh")}Reset demo</button>`,
      }),
      wire(el, api) {
        $("[data-x=reset]", el).addEventListener("click", async (ev) => {
          if (B.user) {
            const b = ev.currentTarget; b.disabled = true; b.innerHTML = SPIN + "Resetting";
            try { await B.resetAll(); } catch (err) { b.disabled = false; b.innerHTML = I("refresh") + "Reset demo"; toast(`Couldn't clear your account: ${err.message || "try again"}`, "error"); return; }
          }
          api.close(); S = Object.assign(blank(), { theme: S.theme }); tried = {}; licOpen = lastChecks = lastBuyer = null; save(); go("#/"); toast("Demo reset");
        });
      },
    });
    const row = (a, b, c) => `<li class="pl-box pl-paper"><span class="un-tile un-tile--green" aria-hidden="true">${I("check", 18)}</span><div class="pl-paper-t"><h3>${a}</h3><span class="ts-muted">${b}</span></div>${c || ""}</li>`;
    return {
      title: "Licences",
      html: `<div class="pl pl-lic">
      <div class="pl-top"><h1>Licences</h1></div>
      <div class="pl-side pl-side--cards">
        <section class="pl-card pl-pad pl-stack"><h2 class="un-h-xs">${esc(f.company)} is a listed exporter</h2><div class="un-row">${loz("Listed exporter", "success")}<span class="ts-subtlest">${esc(S.exporterId)}</span></div><p class="ts-muted">Your licences passed every check. You can now see buyer names, write to them and request payment.</p>
          <a class="un-btn un-btn--primary pl-btn un-btn--full" href="${back ? buyerHref(back) : "#/buyers"}">${back ? `Write to ${esc(back.name)}` : "Choose a buyer"}</a><a class="un-btn un-btn--default pl-btn un-btn--full" href="#/plan">Plan a shipment</a></section>
        <section class="pl-card pl-pad pl-stack"><h2 class="un-h-xs">From your GSTIN</h2><dl class="pl-kv"><div><dt>PAN</dt><dd>${esc(f.pan)}</dd></div><div><dt>IEC</dt><dd>${esc(f.iec)}</dd></div><div><dt>State</dt><dd>${esc(D.STATES[f.gstin.slice(0, 2)] || "—")}</dd></div></dl></section>
        <button type="button" class="un-btn un-btn--subtle pl-btn" data-act="reset">${I("refresh")}Reset demo</button>
      </div>
      <div class="pl-main pl-main--one"><section class="pl-sec"><h2 class="un-h-xs">Checked details</h2><ul class="pl-papers">
        ${row("GSTIN", `${esc(f.gstin)}, ${esc(f.company)}`)}
        ${row("RCMC", `${esc(f.epc)}, ${esc(f.rcmcNo)}, valid until ${f.rcmcValid ? new Date(f.rcmcValid).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "—"}`)}
        ${row("AD bank", `${esc(f.bank)}, AD code ${esc(f.adcode)}`)}
        ${row("Papers", Object.values(S.docs).map((d) => esc(d.name)).join(", ") || "None")}
        ${row("Products", S.products.map((p) => `${esc(P(p).name)} (HS ${P(p).hs})`).join(", "))}
        ${row("Goods leave from", esc(dispatchFrom(f.dispatch).name))}
      </ul></section></div></div>`,
    };
  }

  // ---------------------------------------------------------------- shared by Plan, Buyers, Deals and Licences
  const shortName = (g) => g.name.split(" (")[0].replace(" air cargo", "");
  const dispatchFrom = (id) => D.DISPATCH.find((d) => d.id === id) || D.DISPATCH[1];
  // Money: large sums read in lakh and crore, or in dollars.
  const inRupees = () => S.money.cur === "INR";
  const cash = (usdValue) => {
    const sign = usdValue < 0 ? "−" : "";
    if (!inRupees()) { const d = Math.abs(usdValue); return sign + "$" + (d >= 1e6 ? (d / 1e6).toFixed(1) + "M" : d >= 1e5 ? Math.round(d / 1e3) + "k" : d >= 1e3 ? (d / 1e3).toFixed(1) + "k" : Math.round(d)); }
    const r = Math.abs(usdValue) * T.FX.USD;
    return sign + "₹" + (r >= 1e7 ? (r / 1e7).toFixed(1) + " crore" : r >= 1e5 ? (r / 1e5).toFixed(1) + " lakh" : Math.round(r).toLocaleString("en-IN"));
  };
  const perKg = (v) => (inRupees() ? inrN(v * T.FX.USD, 2) : usd(v, 2)) + " per kg";
  const tonnes = (kg) => (kg / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 }) + " t";
  const marginLoz = (m) => (m < 0 ? loz("Loses money", "removed") : m < 8 ? loz(`${pct(m)}, thin`, "moved") : loz(`${pct(m)} margin`, "success"));
  const seg = (act, label, opts, on) => `<div class="un-segmented" role="radiogroup" aria-label="${label}">${opts.map(([v, l, full]) => `<button type="button" role="radio" aria-checked="${on === v}" data-act="${act}" data-v="${v}"${full ? ` aria-label="${full}"` : ""}>${l}</button>`).join("")}</div>`;
  const currencySeg = () => seg("cur", "Currency", [["INR", "₹", "Rupees"], ["USD", "$", "US dollars"]], S.money.cur);

  // The cost engine gives total days and road distance; points in between are placed by their share of the sailing.
  function routeStops(r, cc, from) {
    const c = C(cc), sea = r.mode === "sea", o = dispatchFrom(from);
    const out = Math.min(r.days, Math.round(r.inlandKm / (sea ? 450 : 500) + 2 + (sea ? r.gateway.extraDays : 0)));
    return [
      { name: o.name, note: "Goods leave the factory", ll: [o.lng, o.lat] },
      { name: shortName(r.gateway), note: `Day ${out}, cleared and loaded`, ll: [r.gateway.lng, r.gateway.lat] },
      ...window.TSMap.via(r, cc).map((v) => ({ name: v.name, note: `${v.note}, about day ${Math.round(out + v.share * (r.days - out))}`, ll: v.ll })),
      { name: sea ? c.port : c.name, note: `Day ${r.days}, arrives by ${r.mode}`, ll: window.TSMap.lane(r, cc).end },
    ];
  }
  const stopList = (stops) => `<ol class="pl-stops">${stops.map((x, i) => `<li><i aria-hidden="true">${i + 1}</i><b>${esc(x.name)}</b><span>${esc(x.note)}</span></li>`).join("")}</ol>`;

  // What the Plan screen last used, so a buyer's numbers, quote and payment request match the plan.
  const priceEdits = {}; // selling prices typed this visit, by product and country
  let planned = null; // { p, from, qty, cost }
  function loadFor(pid, cc) {
    const mine = planned && planned.p === pid ? planned : { qty: T.A.containerKg, cost: P(pid).cost };
    return { pid, cc, qty: mine.qty, cost: mine.cost, price: priceEdits[pid + ":" + cc] || T.marketPrice(pid, cc), dispatch: planned ? planned.from : S.form.dispatch || "mumbai" };
  }

  // Screens are made of [data-part] regions. Painting rewrites only the regions whose content changed, so typing
  // never replaces the field being typed in and scroll positions stay put. skip: the region being typed in.
  const part = (k, tag = "div", cls = "", attrs = "") => `<${tag} data-part="${k}"${cls ? ` class="${cls}"` : ""}${attrs ? " " + attrs : ""}></${tag}>`;
  const keyOf = (el) => (!el || !el.dataset ? "" : el.id ? "#" + CSS.escape(el.id) : el.dataset.act ? (el.tagName === "BUTTON" ? "button" : "") + ["act", "cc", "id", "k", "p", "v", "by"].filter((k) => el.dataset[k] !== undefined).map((k) => `[data-${k}="${el.dataset[k]}"]`).join("") : "");
  function painter(root, parts) {
    const shown = {};
    return (x, skip) => {
      const key = root.contains(document.activeElement) ? keyOf(document.activeElement) : "";
      Object.keys(parts).forEach((k) => {
        const html = parts[k](x);
        if (k === skip || shown[k] === html) return;
        shown[k] = html;
        const el = $(`[data-part="${k}"]`, root);
        if (k === "say") el.textContent = html; else el.innerHTML = html;
      });
      if (skip) delete shown[skip];
      // Repainting replaces buttons, so keyboard focus goes back to the one that was used.
      if (key && !root.contains(document.activeElement)) { const b = $(key, root); b && b.focus({ preventScroll: true }); }
    };
  }

  // ---------------------------------------------------------------- plan
  // One screen for "where should I sell" and "how should it get there": load, markets, map, route, profit and price.

  function plan(q) {
    const pid = P(q.get("p")) ? q.get("p") : myProducts()[0];
    const p = P(pid);
    const home = S.form.dispatch || "mumbai";
    const num = (k) => (+q.get(k) > 0 && isFinite(+q.get(k)) ? +q.get(k) : 0);
    const st = {
      pid, cc: q.get("cc"),
      from: D.DISPATCH.some((d) => d.id === q.get("from")) ? q.get("from") : home,
      qty: num("qty") || T.A.containerKg,
      cost: num("cost") || p.cost,
      sort: ["profit", "days"].includes(q.get("m")) ? q.get("m") : "score",
      only: q.get("s") === "1",
      route: q.get("r"), all: false,
    };
    const mkey = (cc) => pid + ":" + cc;
    const priceIn = (cc) => priceEdits[mkey(cc)] || T.marketPrice(pid, cc);
    const load = (cc) => ({ pid, cc, qty: st.qty, price: priceIn(cc), cost: st.cost, dispatch: st.from });
    const ranked = () => {
      const rows = T.rankMarkets(pid, st.from).map((m) => ({ ...m, best: T.bestRoute(load(m.cc)) }));
      if (st.sort === "profit") rows.sort((a, b) => b.best.profit - a.best.profit);
      if (st.sort === "days") rows.sort((a, b) => a.best.days - b.best.days || b.best.profit - a.best.profit);
      return rows;
    };
    if (!T.market(pid, st.cc)) { st.cc = ranked()[0].cc; st.route = null; }
    else if (num("price")) priceEdits[mkey(st.cc)] = num("price");

    const costShown = () => +(inRupees() ? st.cost * T.FX.USD : st.cost).toFixed(2);
    const boxes = () => Math.max(1, Math.ceil(st.qty / T.A.containerKg));
    const duty = (m) => (m.tariff ? `${pct(m.tariff)} duty` : "no duty");
    const cap = (s) => s[0].toUpperCase() + s.slice(1);

    const cur = () => ({ p: pid, cc: st.cc, from: st.from, qty: st.qty, price: priceIn(st.cc), cost: +st.cost.toFixed(4) });
    const params = () => Object.assign(cur(), st.sort !== "score" ? { m: st.sort } : {}, st.only ? { s: "1" } : {}, st.route ? { r: st.route } : {});
    const scKey = (x) => [x.p, x.cc, x.from, x.qty, x.price, x.cost].join("|");
    const savedNow = () => S.scenarios.find((x) => scKey(x) === scKey(cur()));

    // Everything on the screen that depends on the numbers.
    function model() {
      const rows = ranked();
      const list = T.routes(load(st.cc)).sort((a, b) => b.profit - a.profit);
      const r = list.find((x) => x.id === st.route) || list.find((x) => !x.notSuited);
      const at = (price) => T.routes({ ...load(st.cc), price }).find((x) => x.id === r.id).profit;
      const m = rows.find((x) => x.cc === st.cc);
      return { rows, list, r, m, c: C(st.cc), stops: routeStops(r, st.cc, st.from), breakEven: 1 - at(1) / (at(2) - at(1)) };
    }

    function findLink(c, cls) {
      const n = D.IMPORTERS.filter((i) => i.cc === st.cc && i.products.includes(pid)).length;
      const text = n ? `See ${n} buyer${n > 1 ? "s" : ""}` : "Find buyers";
      return `<a class="un-btn un-btn--primary pl-btn ${cls}" href="${hashFor("buyers", n ? { p: pid, cc: st.cc } : { p: pid })}" aria-label="${text}${n ? ` in ${esc(c.name)}` : ` of ${esc(p.name.toLowerCase())}`}">${I("users")}${text}</a>`;
    }
    const parts = {
      actions: ({ c }) => `${currencySeg()}<button type="button" class="un-btn un-btn--default pl-btn" data-act="savesc" aria-pressed="${!!savedNow()}">${I("bookmark")}<span>${savedNow() ? "Saved" : "Save plan"}</span></button>${findLink(c, "pl-cta-top")}`,
      load: () => `${boxes()} container${boxes() > 1 ? "s" : ""} of 20 ft`,
      count: ({ rows }) => {
        const n = rows.filter((r) => S.mshort.includes(mkey(r.cc))).length;
        return `<h2 class="un-h-xs">${rows.length} markets</h2>${tip("oppscore")}${n || st.only ? `<button type="button" class="un-chip pl-only" data-act="only" aria-pressed="${st.only}">${I(st.only ? "star-fill" : "star", 14)}Shortlist (${n})</button>` : ""}`;
      },
      saved: () => (S.scenarios.length ? `<h2 class="un-h-xs">Saved plans</h2><ul class="pl-saved">${S.scenarios.map((x) => {
        const b = T.bestRoute({ pid: x.p, cc: x.cc, qty: x.qty, price: x.price, cost: x.cost, dispatch: x.from }), here = scKey(x) === scKey(cur());
        const name = `${P(x.p).name} to ${C(x.cc).name}`;
        return `<li><a href="${hashFor("plan", { p: x.p, cc: x.cc, from: x.from, qty: x.qty, price: x.price, cost: x.cost })}"${here ? ' aria-current="true"' : ""}><b>${esc(name)}</b><span class="ts-subtlest">${(x.qty / 1000).toLocaleString("en-IN")} t at ${usd(x.price, 2)} per kg</span><span><span class="${b.profit < 0 ? "ts-neg" : ""}">${b.profit < 0 ? cash(b.profit) : "Keep " + cash(b.profit)}</span>, ${b.days} days</span></a><button type="button" class="un-btn un-btn--subtle un-btn--icon" data-act="delsc" data-id="${x.id}" aria-label="Remove saved plan: ${esc(name)}">${I("close")}</button></li>`;
      }).join("")}</ul>` : ""),
      markets: ({ rows, r }) => {
        const shown = st.only ? rows.filter((x) => S.mshort.includes(mkey(x.cc))) : rows;
        if (!shown.length) return `<li class="pl-none"><b>No shortlisted markets for ${esc(p.name.toLowerCase())}</b><span class="ts-subtlest">Star a market to keep it here.</span><button type="button" class="un-btn un-btn--default" data-act="only">Show all markets</button></li>`;
        return shown.map((m) => {
          const on = m.cc === st.cc, b = on ? r : m.best, star = S.mshort.includes(mkey(m.cc));
          const body = on
            ? `<ol class="pl-stops pl-stops--mini"><li><i></i><b>${esc(shortName(b.gateway))}</b><span>${b.days} days by ${b.mode}</span></li><li><i></i><b>${esc(b.mode === "sea" ? m.country.port : m.country.name)}</b><span>${cap(duty(m))}, demand up ${pct(m.growth)} a year</span></li></ol><span class="pl-foot"><span class="ts-subtlest">You keep</span><b class="${b.profit < 0 ? "ts-neg" : ""}">${cash(b.profit)}</b></span>`
            : `<span class="pl-sum"><span class="${b.profit < 0 ? "ts-neg" : ""}">${b.profit < 0 ? cash(b.profit) : "Keep " + cash(b.profit)}</span>, ${b.days} days, ${duty(m)}</span>`;
          return `<li><button type="button" class="pl-item" data-act="market" data-cc="${m.cc}" aria-pressed="${on}"><span class="pl-item-head"><b>${esc(m.country.name)}</b>${marginLoz(b.margin)}</span>${body}</button><button type="button" class="un-btn un-btn--subtle un-btn--icon pl-star" data-act="mstar" data-cc="${m.cc}" aria-pressed="${star}" aria-label="Shortlist ${esc(m.country.name)}">${I(star ? "star-fill" : "star")}</button></li>`;
        }).join("");
      },
      route: ({ c, stops: s }) => `<h2 class="un-h-xs">Route to ${esc(c.name)}</h2><div class="pl-box">${stopList(s)}</div>`,
      keep: ({ r, c }) => {
        const fees = r.cost - r.goods, loss = r.profit < 0;
        return `<div class="pl-big${loss ? " ts-neg" : ""}"><b>${cash(r.profit)}</b>${marginLoz(r.margin)}</div><span class="ts-muted">on ${st.qty < T.A.containerKg ? "this shipment" : boxes() === 1 ? "this container" : `these ${boxes()} containers`}, ${perKg(r.perKg)}, by ${r.mode} from ${esc(shortName(r.gateway))}. Includes ${cash(r.incentive)} of export incentive.</span>
        <div class="pl-bar${loss ? " is-loss" : ""}" aria-hidden="true"><i style="flex:${r.goods}"></i><i style="flex:${fees}"></i>${loss ? "" : `<i style="flex:${r.profit}"></i>`}</div>
        <dl class="pl-key${loss ? " is-loss" : ""}"><div><dt>Goods</dt><dd>${cash(r.goods)}</dd></div><div><dt>Shipping and fees</dt><dd>${cash(fees)}</dd></div><div><dt>${loss ? "You lose" : "You keep"}</dt><dd>${cash(Math.abs(r.profit))}</dd></div></dl>${findLink(c, "pl-cta-low")}`;
      },
      costs: ({ r }) => {
        const rows = [[`Sales, CIF ${tip("cif")}`, r.revenue, 1], [`Goods, ex-factory ${tip("exworks")}`, -r.goods], ["Road to the port", -r.inland], [r.mode === "sea" ? "Ocean freight" : "Air freight", -r.freight], [`Port, customs agent and papers ${tip("cha")}`, -r.portc], ["Cargo insurance", -r.ins], ["Interest while in transit", -r.finance], [`Export incentive, ${p.incentive}% ${tip("rodtep")}`, r.incentive, 1], [r.profit < 0 ? "You lose" : "You keep", r.profit, r.profit >= 0]];
        return `<div class="ts-bars">${rows.map(([l, v, plus]) => `<div class="ts-bar-row"><span>${l}</span><div class="ts-bar-track"><div class="ts-bar-fill${plus ? " ts-bar-fill--pos" : ""}" style="width:${Math.min(100, (Math.abs(v) / (r.revenue || 1)) * 100)}%"></div></div><span>${cash(v)}</span></div>`).join("")}</div>
        <p class="ts-subtlest">${Math.round(r.inlandKm).toLocaleString("en-IN")} km by road, then ${Math.round(r.km).toLocaleString("en-IN")} km by ${r.mode}. Sea: $${T.A.seaBase} plus $${T.A.seaPerKm} a km for each ${T.A.containerKg / 1000} t container${pid === "shrimp" ? `, times ${T.A.reefer} for cold storage` : ""}. Port and customs: $${T.A.portPerBox} a container plus $${T.A.docs} for papers. Road: $${T.A.truckPerKm} a container-km. Air: $${T.A.airBase} a kg plus $${T.A.airPerKm} a kg-km. Insurance: ${(T.A.insSea * 100).toFixed(2)}% by sea, ${(T.A.insAir * 100).toFixed(2)}% by air. Interest: ${T.A.finance * 100}% a year. Dollars are converted at a sample rate of ₹${T.FX.USD}.</p>`;
      },
      price: () => {
        const step = (id, label, value, stepBy, noun) => `<div class="un-field"><label class="un-label" for="${id}">${label}</label><div class="un-input pl-step"><button type="button" data-act="step" data-id="${id}" data-by="${-stepBy}" aria-label="Lower ${noun}">${I("minus", 14)}</button><input id="${id}" data-in="num" type="number" inputmode="decimal" min="0.01" step="any" value="${value}"><button type="button" data-act="step" data-id="${id}" data-by="${stepBy}" aria-label="Raise ${noun}">${I("plus", 14)}</button></div></div>`;
        const price = priceIn(st.cc), cost = costShown();
        return step("pl-price", "Sell, $ per kg", price.toFixed(2), price > 10 ? 0.5 : 0.05, "price") + step("pl-cost", `Cost, ${inRupees() ? "₹" : "$"} per kg`, cost, inRupees() ? (cost > 500 ? 10 : 2) : 0.05, "cost");
      },
      advice: ({ c, breakEven }) => {
        const price = priceIn(st.cc), market = T.marketPrice(pid, st.cc), far = price < market * 0.8 || price > market * 1.3;
        return `<p class="pl-tip${far ? " is-warn" : ""}">You break even at <b>${usd(breakEven, 2)}</b>. Buyers in ${esc(c.name)} pay about <b>${usd(market, 2)}</b>${far ? `, so this price is far ${price < market ? "below" : "above"} the market` : ""}.</p>`;
      },
      ports: ({ list, r }) => {
        const usual = list.filter((x) => !x.notSuited), shown = st.all ? [...usual, ...list.filter((x) => x.notSuited)] : usual.slice(0, 4);
        if (!shown.includes(r)) shown.push(r);
        return `<div class="ts-card-head"><h2 class="un-h-xs">Leave India from</h2><button type="button" class="un-btn un-btn--link" data-act="allports" aria-expanded="${st.all}">${st.all ? "Show the best 4" : `Compare all ${list.length}`}</button></div>
        <table class="un-table pl-ports"><thead><tr><th>Port or airport</th><th class="un-num">Days</th><th class="un-num pl-wide">Freight</th><th class="un-num pl-wide">Total cost</th><th class="un-num">You keep</th></tr></thead><tbody>${shown.map((x) => `<tr data-act="port" data-id="${x.id}"${x === r ? ' class="ts-row-sel"' : ""}><td><button type="button" class="ts-rowlink" data-act="port" data-id="${x.id}" aria-pressed="${x === r}"><b>${esc(shortName(x.gateway))}</b> <span class="ts-subtlest">${x.mode === "sea" ? "Sea" : "Air"}${x.transship ? ", via Colombo" : ""}${x.notSuited ? ", not usual for this" : ""}</span></button></td><td class="un-num">${x.days}</td><td class="un-num pl-wide">${cash(x.freight)}</td><td class="un-num pl-wide">${cash(x.cost)}</td><td class="un-num"><b class="${x.profit < 0 ? "ts-neg" : ""}">${cash(x.profit)}</b></td></tr>`).join("")}</tbody></table>`;
      },
      about: ({ m, c }) => `<h2 class="un-h-xs">About this market</h2><dl class="pl-facts"><div><dt>Opportunity score ${tip("oppscore")}</dt><dd>${m.score} of 100</dd></div><div><dt>Buys a year</dt><dd>${usdM(m.demand)}</dd></div><div><dt>Growth a year</dt><dd>${pct(m.growth)}</dd></div><div><dt>India supplies</dt><dd>${m.share}%</dd></div><div><dt>Import duty ${tip("tariff")}</dt><dd>${m.tariff ? pct(m.tariff) : "None"}</dd></div><div><dt>Trade deal ${tip("fta")}</dt><dd>${c.fta ? "India " + esc(c.fta) : "None"}</dd></div></dl>`,
      say: ({ c, r }) => `${c.name}, ${shortName(r.gateway)}, ${r.days} days by ${r.mode}. ${r.profit < 0 ? "You lose" : "You keep"} ${cash(Math.abs(r.profit))}.`,
    };

    let paintParts;
    function paint(skip) {
      const x = model();
      setQuery("plan", params());
      planned = { p: pid, from: st.from, qty: st.qty, cost: st.cost };
      paintParts(x, skip);
      window.TSMap.set({
        sel: window.TSMap.lane(x.r, st.cc),
        lanes: x.rows.map((m) => window.TSMap.lane(m.best, m.cc)),
        stops: x.stops,
        names: x.rows.filter((m) => m.cc !== st.cc).map((m) => ({ ll: window.TSMap.lane(m.best, m.cc).end, text: m.country.name, go: () => pick(m.cc) })),
      });
    }
    function pick(cc) {
      st.cc = cc; st.route = null; paint();
      const el = $(`.pl-item[data-cc="${cc}"]`);
      el && el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    return {
      title: "Plan a shipment",
      html: `<div class="pl" id="plan">
      <div class="pl-top"><h1>Plan a shipment</h1>${part("actions", "div", "pl-actions")}</div>
      <p class="ts-sr" role="status" data-part="say"></p>
      <div class="pl-side">
        <section class="pl-card pl-load" aria-label="Your load">
          <div class="pl-span">${select({ id: "pl-p", label: "Product", options: productOptions(), value: pid, attrs: 'data-ch="product"' })}</div>
          <div class="un-field"><label class="un-label" for="pl-qty">Weight, kg</label><div class="un-input"><input id="pl-qty" data-in="num" type="number" inputmode="numeric" min="1" step="any" value="${st.qty}" aria-describedby="pl-qty-h"></div></div>
          ${select({ id: "pl-from", label: "Leaves from", options: D.DISPATCH.map((d) => [d.id, d.name]), value: st.from, attrs: 'data-ch="from"' })}
          ${part("load", "span", "un-helper pl-span", 'id="pl-qty-h"')}
        </section>
        <div class="pl-head">${part("count", "div", "pl-count")}${seg("sort", "Sort markets", [["score", "Best"], ["profit", "Profit"], ["days", "Fastest"]], st.sort)}</div>
        <div class="pl-scroll">${part("markets", "ul", "pl-list")}${part("saved", "section", "pl-savedwrap", 'aria-label="Saved plans"')}</div>
      </div>
      <div class="pl-main">
        <section class="pl-sec"><h2 class="un-h-xs">Map overview</h2><div class="pl-slot"></div></section>
        ${part("route", "section", "pl-sec")}
        <section class="pl-sec pl-keep"><h2 class="un-h-xs">What you keep</h2><div class="pl-box">${part("keep")}<details class="pl-more"><summary>See every cost</summary>${part("costs")}</details></div></section>
        <section class="pl-sec"><h2 class="un-h-xs">Price and cost ${tip("cif")}</h2><div class="pl-box">${part("price", "div", "pl-nums")}${part("advice")}</div></section>
        ${part("ports", "section", "pl-sec pl-all")}
        ${part("about", "section", "pl-sec pl-all")}
        <p class="ts-subtlest pl-all">Sample figures modelled on UN Comtrade and ITC Trade Map, 2025. Freight rates, sea lanes and the days at points in between are approximate.${listed() ? "" : ` Planning is open to everyone. To write to buyers, <a href="#/licences">${S.status === "new" ? "verify your licences" : "finish your verification"}</a> first.`}</p>
      </div></div>`,
      mount() {
        window.TSMap.mount($(".pl-slot"));
        paintParts = painter($("#plan"), parts);
        // A new product has its own markets, price and cost, so start from its defaults and keep the load.
        ins.product = (el) => { setQuery("plan", { p: el.value, from: st.from, qty: st.qty, ...(st.sort !== "score" ? { m: st.sort } : {}) }); render(); const f = $("#pl-p"); f && f.focus(); };
        ins.from = (el) => { st.from = el.value; st.route = null; paint(); };
        const setNum = (id, v) => {
          if (!(v > 0) || !isFinite(v)) return false;
          if (id === "pl-qty") st.qty = v;
          else if (id === "pl-price") priceEdits[mkey(st.cc)] = v;
          else st.cost = inRupees() ? v / T.FX.USD : v;
          return true;
        };
        ins.num = (el) => { if (setNum(el.id, +el.value)) paint(el.id === "pl-qty" ? "" : "price"); };
        // An empty or zero field goes back to the number the plan is using.
        ins.blur = (el) => { if (!(+el.value > 0)) el.value = { "pl-qty": st.qty, "pl-price": priceIn(st.cc).toFixed(2), "pl-cost": costShown() }[el.id]; };
        acts.step = (el) => { const id = el.dataset.id, now = +$("#" + id).value; setNum(id, Math.max(0.01, +(now + +el.dataset.by).toFixed(2))); paint(); };
        acts.market = (el) => pick(el.dataset.cc);
        acts.port = (el) => { st.route = el.dataset.id; paint(); };
        acts.allports = () => { st.all = !st.all; paint(); };
        acts.sort = (el) => { st.sort = el.dataset.v; $$("[data-act=sort]").forEach((b) => b.setAttribute("aria-checked", b === el)); paint(); $(".pl-scroll").scrollTo(0, 0); };
        acts.only = () => { st.only = !st.only; paint(); };
        acts.cur = (el) => { S.money = { ...S.money, cur: el.dataset.v }; save(); paint(); };
        acts.mapzoom = (el) => window.TSMap.zoom(+el.dataset.z);
        acts.mstar = (el) => {
          const k = mkey(el.dataset.cc), on = !S.mshort.includes(k);
          S.mshort = on ? [...S.mshort, k] : S.mshort.filter((x) => x !== k); save(); paint();
          toast(on ? `${C(el.dataset.cc).name} added to your shortlist` : `${C(el.dataset.cc).name} removed from your shortlist`, on ? "star-fill" : "star");
        };
        const drop = (id) => {
          const i = S.scenarios.findIndex((x) => x.id === id), gone = S.scenarios[i];
          S.scenarios = S.scenarios.filter((x) => x.id !== id); save(); paint();
          toast("Plan removed", "info", { label: "Undo", run: () => { S.scenarios.splice(i, 0, gone); save(); if (parse().path[0] === "plan") render(); } });
        };
        acts.savesc = () => {
          const old = savedNow();
          if (old) return drop(old.id);
          const full = S.scenarios.length >= 8;
          S.scenarios = [{ id: "sc" + Date.now(), ...cur() }, ...S.scenarios].slice(0, 8); save(); paint();
          toast(full ? "Plan saved. You can keep 8, so the oldest was removed." : "Plan saved. Find it below your markets.");
        };
        acts.delsc = (el) => { drop(el.dataset.id); const f = $("[data-act=savesc]"); f && f.focus(); };
        paint();
        const on = $(".pl-item[aria-pressed=true]");
        on && on.scrollIntoView({ block: "nearest", inline: "nearest" });
      },
    };
  }

  // ---------------------------------------------------------------- buyers
  // Anyone may see what kind of buyer it is, the city and the volume. The name, contact and terms need verification.
  // An importer's id is made from its name, so links use a number instead.
  // The sample data ships with the page; a real directory must keep names on the server until the exporter is listed.
  const buyerRef = (i) => "b" + (D.IMPORTERS.indexOf(i) + 1);
  const byRef = (x) => D.IMPORTERS.find((i) => i.id === x || buyerRef(i) === x);
  const buyerName = (i) => (listed() ? i.name : `${i.type} in ${i.city}`);
  const buyerHref = (i, more) => hashFor("buyers", { ...more, b: buyerRef(i) });
  const payName = (k) => T.PAY[k].name.split(" (")[0];
  let lastBuyer = null; // the buyer looked at before verification, to come back to
  function toggleStar(i) {
    const on = !S.shortlist.includes(i.id);
    S.shortlist = on ? [...S.shortlist, i.id] : S.shortlist.filter((x) => x !== i.id);
    save();
    toast(on ? "Added to your shortlist" : "Removed from your shortlist", on ? "star-fill" : "star");
  }
  const starBtn = (i, cls) => { const on = S.shortlist.includes(i.id); return `<button type="button" class="un-btn un-btn--subtle un-btn--icon ${cls}" data-act="star" data-id="${buyerRef(i)}" aria-pressed="${on}" aria-label="Shortlist ${esc(buyerName(i))}">${I(on ? "star-fill" : "star")}</button>`; };

  function buyers(q) {
    const st = { p: P(q.get("p")) ? q.get("p") : "", cc: C(q.get("cc")) ? q.get("cc") : "", q: q.get("q") || "", v: q.get("v") === "1", s: q.get("s") === "1", sort: q.get("m") === "size" ? "size" : "best", b: byRef(q.get("b")), deal: null };
    const fits = (i) => i.products.some((p) => S.products.includes(p));
    const found = () => {
      const t = st.q.trim().toLowerCase();
      const text = (i) => [listed() ? i.name : "", i.city, C(i.cc).name, i.type, ...i.products.map((p) => P(p).name + " " + P(p).hs)].join(" ").toLowerCase();
      const best = (a, b) => (st.p ? 0 : fits(b) - fits(a)) || b.score - a.score;
      return D.IMPORTERS.filter((i) => (!st.p || i.products.includes(st.p)) && (!st.cc || i.cc === st.cc) && (!st.v || i.verified) && (!st.s || S.shortlist.includes(i.id)) && (!t || text(i).includes(t)))
        .sort(st.sort === "size" ? (a, b) => b.importM - a.importM : best);
    };
    const params = () => ({ ...(st.p ? { p: st.p } : {}), ...(st.cc ? { cc: st.cc } : {}), ...(st.q ? { q: st.q } : {}), ...(st.v ? { v: "1" } : {}), ...(st.s ? { s: "1" } : {}), ...(st.sort === "size" ? { m: "size" } : {}), ...(st.b ? { b: buyerRef(st.b) } : {}) });
    const filtered = () => st.p || st.cc || st.q || st.v || st.s;

    function model() {
      const list = found();
      if (!list.includes(st.b)) { st.b = list[0] || null; st.deal = null; }
      const b = st.b;
      if (!b) return { list, b };
      const pid = [st.deal, st.p, ...S.products, b.products[0]].find((p) => b.products.includes(p));
      const load = loadFor(pid, b.cc), r = T.bestRoute(load);
      return { list, b, pid, load, r, c: C(b.cc), open: S.threads[b.id] || S.payments.some((p) => p.impId === b.id) };
    }
    const row = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
    const planHref = ({ load: l }) => hashFor("plan", { p: l.pid, cc: l.cc, from: l.dispatch, qty: l.qty, price: l.price, cost: +l.cost.toFixed(4) });
    const parts = {
      actions: ({ b }) => currencySeg() + (!listed() ? `<a class="un-btn un-btn--primary pl-btn pl-cta-top" href="#/licences">${I("shield")}Get verified</a>` : b ? `<button type="button" class="un-btn un-btn--primary pl-btn pl-cta-top" data-act="write" data-k="rfq">${I("send")}Write a quote</button>` : ""),
      chips: () => [["v", "Verified only"], ["s", `Shortlist (${S.shortlist.length})`]].map(([k, l]) => `<button type="button" class="un-chip" data-act="chip" data-k="${k}" aria-pressed="${st[k]}">${I(k === "s" ? (st.s ? "star-fill" : "star") : "check", 14)}${l}</button>`).join("") + tip("verified"),
      count: ({ list }) => `<h2 class="un-h-xs">${list.length} buyer${list.length === 1 ? "" : "s"}</h2>${tip("tradescore")}`,
      list: ({ list, b }) => list.map((i) => `<li><button type="button" class="pl-item" data-act="buyer" data-id="${buyerRef(i)}" aria-pressed="${i === b}"><span class="pl-item-head"><b>${esc(buyerName(i))}</b></span><span class="pl-sum">${listed() ? esc(i.city) + ", " : ""}${esc(C(i.cc).name)}</span><span class="pl-sum">${usdM(i.importM)} a year, ${i.shipments} shipments</span>${i.verified ? loz("Verified buyer", "success") : loz("Not verified")}</button>${starBtn(i, "pl-star")}</li>`).join("") +
        (list.length ? (filtered() && list.length < 4 ? `<li class="pl-none"><button type="button" class="un-btn un-btn--link" data-act="clear">See all ${D.IMPORTERS.length} buyers</button></li>` : "") : `<li class="pl-none"><b>No buyers match</b><span class="ts-subtlest">Try another product or country${st.v ? `, or turn off "Verified only"` : ""}.</span><button type="button" class="un-btn un-btn--default" data-act="clear">Show all buyers</button></li>`),
      who: ({ b, c }) => (!b ? "" : `<div class="pl-who"><span class="un-avatar un-avatar--l un-avatar--square" aria-hidden="true">${listed() ? initials(b.name) : I("lock", 20)}</span><div><h2>${esc(buyerName(b))}</h2><span class="ts-muted">${esc(b.city)}, ${esc(c.name)}</span></div>${b.verified ? loz("Verified buyer", "success") : loz("Not verified")}</div>
        <dl class="pl-kv">${row("Buys", b.products.map((p) => esc(P(p).name)).join(", "))}${row("Imports a year", `${usdM(b.importM)} in ${b.shipments} shipments`)}${listed()
          ? row(`Trade score ${tip("tradescore")}`, `${b.score} of 100`) + row("Buying since", `${b.since}, from ${b.indianSuppliers} Indian suppliers now`) + row("Usual order", esc(b.moq)) + row("Usually pays by", `${payName(b.pay)}`) + row("Contact", `${esc(b.contact.name)}, ${esc(b.contact.role)}`) + row("Email", esc(b.contact.email)) + row("Phone", esc(b.contact.phone))
          : row("Name, contact and terms", "Open once you are verified")}</dl>${listed() && !b.verified ? `<p class="pl-tip is-warn">We could not confirm this buyer's trade licence. For a first order, a Letter of Credit or escrow protects you better.</p>` : ""}`),
      deal: (x) => { if (!x.b) return ""; const { r, load, b, pid } = x; return `<div class="pl-big${r.profit < 0 ? " ts-neg" : ""}"><b>${cash(r.profit)}</b>${marginLoz(r.margin)}</div><dl class="pl-kv">${b.products.length > 1 ? row("Product", esc(P(pid).name)) : ""}${row("Your price", `${usd(load.price, 2)} per kg`)}${row("Load", tonnes(load.qty))}${row("Best route", `${esc(shortName(r.gateway))}, ${r.days} days`)}</dl>${T.market(pid, b.cc) ? `<a class="un-link" href="${planHref(x)}">Change the plan</a>` : `<span class="ts-subtlest">We have no market figures for this product here yet, so the price is its usual export price.</span>`}`; },
      routehead: ({ c }) => (c ? `Route to ${esc(c.name)}` : ""),
      ships: ({ b }) => {
        if (!b) return "";
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], now = new Date().getMonth(), max = Math.max(...b.hist), name = (k) => months[(now + 1 + k) % 12];
        return `<div class="ts-hist" role="img" aria-label="Monthly shipments over the last 12 months: ${b.hist.map((v, k) => `${name(k)} ${v}`).join(", ")}">${b.hist.map((v, k) => `<div><b>${v}</b><i style="height:${Math.round((v / max) * 72)}px"></i><span>${name(k)[0]}</span></div>`).join("")}</div><p class="ts-subtlest">${b.hist.reduce((s, v) => s + v, 0)} in the last 12 months, sample data</p>`;
      },
      products: ({ b, pid }) => (!b || b.products.length < 2 ? "" : `<h2 class="un-h-xs">What they buy, and what you would keep</h2><table class="un-table pl-ports"><thead><tr><th>Product</th><th class="un-num">They pay per kg</th><th class="un-num pl-wide">Days</th><th class="un-num">You keep</th></tr></thead><tbody>${b.products.map((p) => { const l = loadFor(p, b.cc), r = T.bestRoute(l); return `<tr data-act="product" data-p="${p}"${p === pid ? ' class="ts-row-sel"' : ""}><td><button type="button" class="ts-rowlink" data-act="product" data-p="${p}" aria-pressed="${p === pid}"><b>${esc(P(p).name)}</b>${S.products.includes(p) ? ` <span class="ts-subtlest">You export this</span>` : ""}</button></td><td class="un-num">${usd(l.price, 2)}</td><td class="un-num pl-wide">${r.days}</td><td class="un-num"><b class="${r.profit < 0 ? "ts-neg" : ""}">${cash(r.profit)}</b></td></tr>`; }).join("")}</tbody></table>`),
      write: ({ b, open }) => {
        if (!b) return "";
        if (!listed()) return `<h2 class="un-h-xs">The name and contact are locked</h2><p class="ts-muted">Buyers here only hear from checked exporters. Star this buyer, add your licences, then write to them.</p><div class="pl-btns"><a class="un-btn un-btn--primary pl-btn" href="#/licences">${I("shield")}Get verified to write</a></div>`;
        return `<h2 class="un-h-xs">Write to ${esc(b.contact.name)}</h2><p class="ts-muted">They usually reply in ${b.reply} day${b.reply > 1 ? "s" : ""}. Each message starts filled in from your plan, and you can change anything.</p><div class="pl-btns"><button type="button" class="un-btn un-btn--primary pl-btn" data-act="write" data-k="rfq">Write a quote</button><button type="button" class="un-btn un-btn--default pl-btn" data-act="write" data-k="intro">Introduce yourself</button><button type="button" class="un-btn un-btn--default pl-btn" data-act="write" data-k="sample">Offer samples</button>${open ? `<a class="un-btn un-btn--subtle pl-btn" href="${hashFor("deals", { d: buyerRef(b) })}">${I("message")}Open your deal</a>` : `<button type="button" class="un-btn un-btn--subtle pl-btn" data-act="pay">${I("wallet")}Set up payment</button>`}</div>`;
      },
      say: ({ list, b }) => `${list.length} buyer${list.length === 1 ? "" : "s"}.${b ? ` Showing ${buyerName(b)}.` : ""}`,
    };
    const countries = [...new Set(D.IMPORTERS.map((i) => i.cc))].sort((a, b) => C(a).name.localeCompare(C(b).name));
    return {
      title: "Buyers",
      html: `<div class="pl" id="buyers">
      <div class="pl-top"><h1>Buyers</h1>${part("actions", "div", "pl-actions")}</div>
      <p class="ts-sr" role="status" data-part="say"></p>
      <div class="pl-side">
        <section class="pl-card pl-load" aria-label="Filter buyers">
          <div class="pl-span">${select({ id: "b-p", label: "Product", options: [["", "Every product"], ...productOptions()], value: st.p, attrs: 'data-ch="pick"' })}</div>
          ${select({ id: "b-cc", label: "Country", options: [["", "Every country"], ...countries.map((cc) => [cc, C(cc).name])], value: st.cc, attrs: 'data-ch="pick"' })}
          <div class="un-field"><label class="un-label" for="b-q">Search</label><div class="un-input"><input id="b-q" type="search" data-in="find" value="${esc(st.q)}" placeholder="${listed() ? "Name or city" : "City or type"}"></div></div>
          ${part("chips", "div", "pl-span pl-chips")}
        </section>
        <div class="pl-head">${part("count", "div", "pl-count")}${seg("sort", "Sort buyers", [["best", "Best match"], ["size", "Largest"]], st.sort)}</div>
        <div class="pl-scroll">${part("list", "ul", "pl-list")}</div>
      </div>
      <div class="pl-main">
        <section class="pl-sec">${part("who", "div", "pl-box")}</section>
        <section class="pl-sec"><div class="pl-box"><h2 class="un-h-xs">Your deal with them</h2>${part("deal", "div", "pl-stack")}</div></section>
        <section class="pl-sec"><h2 class="un-h-xs" data-part="routehead"></h2><div class="pl-slot"></div></section>
        <section class="pl-sec"><h2 class="un-h-xs">Shipments a month</h2>${part("ships", "div", "pl-box")}</section>
        ${part("products", "section", "pl-sec pl-all")}
        <section class="pl-sec pl-all">${part("write", "div", "pl-box")}</section>
        <p class="ts-subtlest pl-all">Sample directory. Buyers, volumes and prices are made up, and sea lanes are approximate.</p>
      </div></div>`,
      mount() {
        window.TSMap.mount($(".pl-slot"));
        const paintParts = painter($("#buyers"), parts);
        const paint = () => {
          const x = model(), { list, b, r, load } = x;
          setQuery("buyers", params());
          $(".pl-main").hidden = !b;
          paintParts(x);
          if (!b) return;
          lastBuyer = b;
          const cities = new Set([b.city]);
          window.TSMap.set({
            sel: window.TSMap.lane(r, b.cc), lanes: [], stops: routeStops(r, b.cc, load.dispatch),
            names: list.filter((i) => !cities.has(i.city) && cities.add(i.city)).map((i) => ({ ll: [i.lng, i.lat], text: i.city, go: () => pick(i) })),
          });
        };
        const show = () => { const on = $(".pl-item[aria-pressed=true]"); on && on.scrollIntoView({ block: "nearest", inline: "nearest" }); };
        const pick = (i) => { st.b = i; st.deal = null; paint(); $(".pl-main").scrollTo(0, 0); show(); };
        live = paint;
        ins.pick = () => { st.p = $("#b-p").value; st.cc = $("#b-cc").value; st.deal = null; paint(); show(); };
        ins.find = (el) => { st.q = el.value; paint(); };
        acts.chip = (el) => { st[el.dataset.k] = !st[el.dataset.k]; paint(); };
        acts.sort = (el) => { st.sort = el.dataset.v; $$("[data-act=sort]").forEach((b) => b.setAttribute("aria-checked", b === el)); paint(); $(".pl-scroll").scrollTo(0, 0); };
        acts.clear = () => { Object.assign(st, { p: "", cc: "", q: "", v: false, s: false }); ["b-p", "b-cc", "b-q"].forEach((id) => { $("#" + id).value = ""; }); paint(); $("#b-p").focus(); };
        acts.buyer = (el) => pick(byRef(el.dataset.id));
        acts.star = (el) => { toggleStar(byRef(el.dataset.id)); paint(); };
        acts.product = (el) => { st.deal = el.dataset.p; paint(); };
        acts.cur = (el) => { S.money = { ...S.money, cur: el.dataset.v }; save(); paint(); };
        acts.mapzoom = (el) => window.TSMap.zoom(+el.dataset.z);
        acts.write = (el) => openContact(st.b, model().pid, el.dataset.k);
        acts.pay = () => openPayment({ impId: st.b.id, pid: model().pid });
        paint(); show();
      },
    };
  }

  // Recommended buyers on the overview, for listed exporters.
  function buyerCard(i) {
    return `<div class="un-card ts-imp-card" data-act="openbuyer" data-id="${buyerRef(i)}">
      <div class="ts-imp-head"><span class="un-avatar un-avatar--l un-avatar--square" aria-hidden="true">${initials(i.name)}</span><div class="un-stack" style="gap:2px;flex:1;min-width:0"><h3><a class="ts-rowlink" href="${buyerHref(i)}">${esc(i.name)}</a></h3><span class="ts-subtlest">${esc(i.city)}, ${esc(C(i.cc).name)}</span></div>${starBtn(i, "un-btn--compact")}</div>
      <div class="un-row">${i.verified ? loz("Verified buyer", "success") : loz("Not verified")}<span class="un-tag un-tag--plain">${esc(i.type)}</span></div>
      <div class="ts-tags">${i.products.map((p) => `<span class="un-tag${S.products.includes(p) ? "" : " un-tag--plain"}">${esc(P(p).name)}</span>`).join("")}</div>
      <div class="ts-imp-stats"><div><b>${usdM(i.importM)}</b><span>imports a year</span></div><div><b>${i.shipments}</b><span>shipments a year</span></div><div><b>${i.score}</b><span>trade score</span></div></div>
    </div>`;
  }
  function wireBuyerCards() {
    acts.openbuyer = (el, e) => { if (!e.target.closest("[data-act=star]")) go(buyerHref(byRef(el.dataset.id))); };
    acts.star = (el) => { const i = byRef(el.dataset.id); toggleStar(i); const on = S.shortlist.includes(i.id); el.setAttribute("aria-pressed", on); el.innerHTML = I(on ? "star-fill" : "star"); };
  }

  // ---------------------------------------------------------------- contact
  function templates(i, pid) {
    const p = P(pid), f = S.form, l = loadFor(pid, i.cc), r = T.bestRoute(l), first = i.contact.name.split(" ")[0];
    const sign = `\n\nBest regards,\n${f.company}\nIEC ${f.iec} · TradeSetu listed exporter ${S.exporterId}\n${f.email}`;
    return {
      intro: { s: `Indian supplier of ${p.name.toLowerCase()}: introduction`, b: `Dear ${first},\n\nWe are ${f.company}, a verified exporter of ${p.name.toLowerCase()} (HS ${p.hs}) based in India. We see that ${i.name} imports this product regularly, and we would like to be considered as a supplier.\n\nWe ship from ${dispatchFrom(l.dispatch).name} with full export documentation, and our RCMC is from ${f.epc}.\n\nCould we set up a short call to understand your specifications and volumes?` + sign },
      rfq: { s: `Quotation: ${p.name} CIF ${C(i.cc).port}`, b: `Dear ${first},\n\nPlease find our indicative offer for ${p.name.toLowerCase()} (HS ${p.hs}):\n\n• Quantity: ${tonnes(l.qty)}\n• Price: USD ${l.price.toFixed(2)}/kg CIF ${C(i.cc).port}\n• Transit: about ${r.days} days from our factory, by ${r.mode} via ${shortName(r.gateway)}\n• Payment: ${{ LC: "Letter of Credit at sight", Advance: "30% advance, 70% against copy of bill of lading", Escrow: "Escrow, released on delivery" }[i.pay]}\n\nThe offer is valid for 15 days. Happy to adjust to your specification.` + sign },
      sample: { s: `Free samples of our ${p.name.toLowerCase()}`, b: `Dear ${first},\n\nWe would like to send ${i.name} free samples of our ${p.name.toLowerCase()} so your quality team can evaluate them. We cover the courier cost.\n\nPlease confirm the delivery address and the person who should receive them.` + sign },
    };
  }
  function openContact(i, presetPid, presetTpl) {
    const pids = i.products.slice().sort((a, b) => S.products.includes(b) - S.products.includes(a));
    const TPL = { intro: "Introduction", rfq: "Quotation", sample: "Sample offer" };
    const st = { pid: presetPid || pids[0], tpl: presetTpl || "intro", attach: true, pending: null };
    // base: the template the current text came from; s/b: what is in the fields now.
    st.base = templates(i, st.pid)[st.tpl];
    st.s = st.base.s; st.b = st.base.b;
    const edited = () => st.s !== st.base.s || st.b !== st.base.b;
    const fill = (tp) => { st.base = tp; st.s = tp.s; st.b = tp.b; st.pending = null; };
    openModal({
      title: `Message ${i.contact.name}`,
      icon: "mail",
      dirty: edited,
      render: () => ({
        body: `<div class="un-stack-lg"><div class="un-avatar-item"><span class="un-avatar un-avatar--s un-avatar--purple">${initials(i.contact.name)}</span><span><b>${esc(i.contact.name)}</b> · ${esc(i.contact.role)}, ${esc(i.name)}</span></div>
          <div class="ts-form-grid">${select({ id: "c-p", label: "Product", options: pids.map((p) => [p, P(p).name]), value: st.pid, attrs: 'data-c="p"' })}${select({ id: "c-t", label: "Start from", options: Object.entries(TPL), value: st.tpl, attrs: 'data-c="t"' })}</div>
          ${st.pending ? `<div class="un-section-msg">${I("info", 24)}<div class="un-section-msg-body"><h4>Your edits are kept</h4><p>Your message wasn't changed. Replace it with the ${esc(TPL[st.tpl])} template for ${esc(P(st.pid).name.toLowerCase())}?</p><div class="un-section-msg-actions"><button type="button" class="un-btn un-btn--default un-btn--compact" data-x="use">Replace my message</button><button type="button" class="un-btn un-btn--subtle un-btn--compact" data-x="keep">Keep mine</button></div></div></div>` : ""}
          ${field({ id: "c-s", label: "Subject", value: st.s })}
          <div class="un-field"><label class="un-label" for="c-b">Message</label><div class="un-input un-input--area"><textarea id="c-b" rows="11">${esc(st.b)}</textarea></div></div>
          <label class="un-check"><input type="checkbox" id="c-a"${st.attach ? " checked" : ""}><span class="un-box">${I("check", 12)}</span>Attach company profile and product catalogue</label></div>`,
        foot: `<span class="ts-subtlest" style="margin-right:auto">They usually reply in ${i.reply} day${i.reply > 1 ? "s" : ""}</span><button class="un-btn un-btn--subtle" data-close>Cancel</button><button class="un-btn un-btn--primary" id="c-send">${I("send")}Send message</button>`,
      }),
      wire(el, api) {
        $("#c-s", el).addEventListener("input", (e) => { st.s = e.target.value; });
        $("#c-b", el).addEventListener("input", (e) => { st.b = e.target.value; });
        $("#c-a", el).addEventListener("change", (e) => { st.attach = e.target.checked; });
        $$("[data-c]", el).forEach((s) => s.addEventListener("change", () => {
          st.pid = $("#c-p", el).value; st.tpl = $("#c-t", el).value;
          const next = templates(i, st.pid)[st.tpl];
          if (edited()) st.pending = next; else fill(next);
          api.update();
          if (st.pending) $("[data-x=use]", el).focus();
        }));
        const use = $("[data-x=use]", el);
        use && use.addEventListener("click", () => { fill(st.pending); api.update(); $("#c-b", el).focus(); });
        const keep = $("[data-x=keep]", el);
        keep && keep.addEventListener("click", () => { st.pending = null; api.update(); $("#c-b", el).focus(); });
        $("#c-send", el).addEventListener("click", () => {
          const s = $("#c-s", el).value.trim(), b = $("#c-b", el).value.trim();
          if (!b) { $("#c-b", el).focus(); return; }
          sendMessage(i, b, s, $("#c-a", el).checked);
          api.close();
          toast(`Message sent to ${i.contact.name}`);
          refresh();
        });
      },
    });
  }
  // Payment events also appear in the buyer's conversation, so the deal's history stays in one place.
  function logToThread(impId, text, payId) {
    const t = S.threads[impId] || (S.threads[impId] = { msgs: [], unread: false });
    const m = { from: "sys", text, payId, at: Date.now() };
    t.msgs.push(m); t.updated = Date.now(); save();
    return m;
  }

  function sendMessage(i, text, subject, attach) {
    const t = S.threads[i.id] || (S.threads[i.id] = { msgs: [], unread: false });
    t.msgs.push({ from: "me", text, subject: subject || null, attach: !!attach, at: Date.now() });
    t.msgs.push({ from: "sys", text: `Delivered to ${i.contact.email}`, at: Date.now() });
    t.updated = Date.now();
    save();
    // Sandbox: an automatic acknowledgement so the conversation feels real in the demo.
    setTimeout(() => {
      const first = i.contact.name.split(" ")[0];
      t.msgs.push({ from: "them", text: `Hello, and thank you for reaching out. I've shared your ${attach ? "profile and catalogue" : "message"} with our sourcing team. We review new Indian suppliers every week and I'll come back to you within ${i.reply} business day${i.reply > 1 ? "s" : ""}.\n\nRegards,\n${first}`, at: Date.now(), auto: true });
      t.unread = openDeal !== i.id;
      t.updated = Date.now();
      save();
      refresh(); renderChrome(parse().path[0] || "");
    }, 2600);
  }

  // ---------------------------------------------------------------- deals
  // One deal per buyer. It is worked out from the messages and payment requests already stored, so there is
  // nothing extra to keep in step: a stage is reached when the message or request that proves it exists.
  let openDeal = null; // the buyer whose deal is on screen
  const feeOf = (p) => { const m = T.PAY[p.method]; return p.amount * m.fee + m.flat * (T.FX.USD / T.FX[p.currency]); };
  function dealOf(id) {
    const i = IMP(id), th = S.threads[id] || { msgs: [] }, pays = S.payments.filter((p) => p.impId === id), active = pays.find((p) => p.status !== "cancelled");
    const said = th.msgs.filter((m) => m.from !== "sys"), last = said[said.length - 1];
    // The product of the newest request, or the one named in the newest subject line, or one you both trade.
    const subjects = said.filter((m) => m.from === "me" && m.subject).map((m) => m.subject.toLowerCase()).reverse();
    const pid = (active && active.pid) || subjects.map((s) => i.products.find((p) => s.includes(P(p).name.toLowerCase()))).find(Boolean) || i.products.find((p) => S.products.includes(p)) || i.products[0];
    const open = active && active.status !== "paid";
    const state = th.unread ? ["New reply", "new"] : open ? (active.status === "lc" ? ["With their bank", "inprogress"] : ["Payment requested", "moved"]) : active ? ["Paid", "success"] : last && last.from === "them" ? ["Replied", ""] : ["Waiting for reply", ""];
    return {
      i, th, pays, active, open, pid, state, updated: Math.max(th.updated || 0, ...pays.map((p) => p.created)),
      stages: [["Message sent", said.some((m) => m.from === "me")], ["Buyer replied", said.some((m) => m.from === "them")], ["Payment requested", !!active], ["Paid", !!active && active.status === "paid"]],
    };
  }
  const allDeals = () => [...new Set([...Object.keys(S.threads), ...S.payments.map((p) => p.impId)])].filter(IMP).map(dealOf).sort((a, b) => !!b.th.unread - !!a.th.unread || b.updated - a.updated);

  function deals(q) {
    if (!allDeals().length) return {
      title: "Deals",
      html: `<div class="pl pl--one"><div class="pl-top"><h1>Deals</h1></div><div class="pl-card pl-empty"><h2>Your first deal starts with a quote</h2><p class="ts-muted">Each buyer gets one deal. Messages, payment and the route stay together, so you never look for them on separate pages.</p><a class="un-btn un-btn--primary pl-btn" href="#/buyers">${I("users")}Choose a buyer</a></div></div>`,
    };
    const first = byRef(q.get("d"));
    const st = { id: first && allDeals().some((x) => x.i === first) ? first.id : allDeals()[0].i.id };
    const sum = (status) => S.payments.filter((p) => status.includes(p.status)).reduce((s, p) => s + toUSD(p.amount, p.currency), 0);
    const parts = {
      actions: ({ d }) => currencySeg() + (d.open ? "" : `<button type="button" class="un-btn un-btn--primary pl-btn pl-cta-top" data-act="pay">${I("wallet")}Request payment</button>`),
      totals: () => `<div><dt>Waiting to be paid</dt><dd>${cash(sum(["awaiting", "lc"]))}</dd></div><div><dt>Received</dt><dd>${cash(sum(["paid"]))}</dd></div>`,
      count: ({ all }) => `<h2 class="un-h-xs">${all.length} deal${all.length === 1 ? "" : "s"}</h2><span class="ts-subtlest">New replies first</span>`,
      list: ({ all, d }) => all.map((x) => `<li><button type="button" class="pl-item" data-act="deal" data-id="${buyerRef(x.i)}" aria-pressed="${x.i === d.i}"><span class="pl-item-head pl-item-head--full"><b>${esc(x.i.name)}</b>${loz(...x.state)}</span><span class="pl-sum">${esc(P(x.pid).name)}, ${esc(C(x.i.cc).name)}</span>${x.active ? `<span class="pl-sum"><b>${money(x.active.amount, x.active.currency)}</b></span>` : ""}</button></li>`).join(""),
      head: ({ d }) => `<div class="pl-who"><span class="un-avatar un-avatar--l un-avatar--square" aria-hidden="true">${initials(d.i.name)}</span><div><h2>${esc(d.i.name)}</h2><span class="ts-muted">${esc(P(d.pid).name)} to ${esc(d.i.city)}. <a class="un-link" href="${buyerHref(d.i)}">See buyer</a></span></div>${d.active ? `<div class="pl-big"><b>${money(d.active.amount, d.active.currency)}</b></div>` : ""}</div>
        <ol class="pl-steps">${d.stages.map(([l, on]) => `<li class="${on ? "is-on" : ""}">${l}<span class="ts-sr">${on ? ", done" : ", not yet"}</span></li>`).join("")}</ol>`,
      msghead: ({ d }) => `Messages with ${esc(d.i.contact.name)}`,
      convo: ({ d }) => (d.th.msgs.length ? d.th.msgs.map((m) => m.from === "sys" ? `<span class="ts-sys${m.payId ? " ts-sys--pay" : ""}">${I(m.payId ? "wallet" : "check", 12)} ${esc(m.text)}${m.payId && S.payments.some((x) => x.id === m.payId) ? ` <button type="button" class="un-btn un-btn--link un-btn--compact" data-act="showpay" data-id="${esc(m.payId)}">View</button>` : ""}</span>` : `<div class="ts-bubble${m.from === "me" ? " ts-bubble--me" : ""}">${m.subject ? `<b>${esc(m.subject)}</b>\n\n` : ""}${esc(m.text)}${m.attach ? `\n\nAttached: Company profile.pdf, Catalogue.pdf` : ""}<small>${when(m.at)}${m.auto ? ", automatic reply (sandbox)" : ""}</small></div>`).join("") : `<span class="ts-sys">No messages yet</span>`),
      pay: ({ d }) => {
        const p = d.active, rest = d.pays.filter((x) => x !== p), row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
        const other = rest.length ? `<h3 class="un-h-xs">Other requests</h3>${rest.map((x) => `<button type="button" class="un-btn un-btn--subtle un-btn--full pl-row" data-act="showpay" data-id="${esc(x.id)}"><span>${esc(x.id)}, ${money(x.amount, x.currency)}</span>${payLoz(x)}</button>`).join("")}` : "";
        if (!p) return `<b>${esc(payName(d.i.pay))}</b><p class="ts-muted">This buyer usually pays this way. ${esc(T.PAY[d.i.pay].desc)}</p><button type="button" class="un-btn un-btn--primary pl-btn un-btn--full" data-act="pay">Request payment</button>${other}`;
        return `<div class="pl-row"><b>${esc(payName(p.method))}</b>${payLoz(p)}</div><dl class="pl-kv">${row("Request", esc(p.id))}${row("Invoice", esc(p.invoice))}${row("Estimated fees", money(feeOf(p).toFixed(2), p.currency))}${row(p.status === "paid" ? "You received" : "You receive", money((p.amount - feeOf(p)).toFixed(2), p.currency))}${row("In rupees", inr((p.amount - feeOf(p)) * T.FX[p.currency]))}</dl><button type="button" class="un-btn ${d.open ? "un-btn--primary" : "un-btn--default"} pl-btn un-btn--full" data-act="showpay" data-id="${esc(p.id)}">Open the request</button>${d.open ? "" : `<button type="button" class="un-btn un-btn--subtle pl-btn un-btn--full" data-act="pay">Request another payment</button>`}${other}`;
      },
      route: ({ stops }) => stopList(stops),
      note: ({ r, load }) => `Best route for ${tonnes(load.qty)}: ${r.days} days by ${r.mode}. Shipment tracking is not part of TradeSetu yet.`,
      say: ({ d }) => `Deal with ${d.i.name}. ${d.state[0]}.`,
    };
    return {
      title: "Deals",
      html: `<div class="pl" id="deals">
      <div class="pl-top"><h1>Deals</h1>${part("actions", "div", "pl-actions")}</div>
      <p class="ts-sr" role="status" data-part="say"></p>
      <div class="pl-side">
        <section class="pl-card" aria-label="Payments">${part("totals", "dl", "pl-totals")}</section>
        <div class="pl-head">${part("count", "div", "pl-count pl-count--wide")}</div>
        <div class="pl-scroll">${part("list", "ul", "pl-list")}</div>
      </div>
      <div class="pl-main">
        <section class="pl-sec pl-all">${part("head", "div", "pl-box")}</section>
        <section class="pl-sec"><h2 class="un-h-xs" data-part="msghead"></h2><div class="pl-box pl-chat">${part("convo", "div", "pl-convo", 'id="convo" role="log" tabindex="0" aria-label="Messages"')}
          <form class="pl-reply" id="reply"><div class="un-input"><input id="reply-in" placeholder="Write a reply" aria-label="Reply" autocomplete="off" maxlength="9000"></div><button class="un-btn un-btn--primary">${I("send")}Send</button></form>
          <button type="button" class="un-btn un-btn--link" data-act="quote">Send a full quote instead</button></div></section>
        <section class="pl-sec"><h2 class="un-h-xs">Payment</h2>${part("pay", "div", "pl-box pl-stack")}</section>
        <section class="pl-sec"><h2 class="un-h-xs">Map overview</h2><div class="pl-slot"></div></section>
        <section class="pl-sec"><h2 class="un-h-xs">Route</h2><div class="pl-box pl-stack">${part("route")}${part("note", "p", "ts-subtlest")}</div></section>
        <p class="ts-subtlest pl-all">Sandbox: replies are automatic, no money moves and no request reaches the buyer.</p>
      </div></div>`,
      mount() {
        window.TSMap.mount($(".pl-slot"));
        const paintParts = painter($("#deals"), parts), drafts = {};
        let seen = "";
        const paint = () => {
          if (!allDeals().length) return render();
          openDeal = st.id;
          const th = S.threads[st.id];
          if (th && th.unread) { th.unread = false; save(); renderChrome("deals"); }
          const all = allDeals(), d = all.find((x) => x.i.id === st.id) || all[0];
          st.id = d.i.id;
          const load = loadFor(d.pid, d.i.cc), r = T.bestRoute(load), stops = routeStops(r, d.i.cc, load.dispatch);
          setQuery("deals", { d: buyerRef(d.i) });
          paintParts({ all, d, r, load, stops });
          window.TSMap.set({ sel: window.TSMap.lane(r, d.i.cc), lanes: [], stops, names: [] });
          const now = st.id + d.th.msgs.length;
          if (now !== seen) { const cv = $("#convo"); cv.scrollTop = cv.scrollHeight; seen = now; }
        };
        live = paint;
        const box = $("#reply-in");
        acts.deal = (el) => { drafts[st.id] = box.value; st.id = byRef(el.dataset.id).id; box.value = drafts[st.id] || ""; paint(); $(".pl-main").scrollTo(0, 0); };
        acts.pay = () => openPayment({ impId: st.id, pid: dealOf(st.id).pid });
        acts.quote = () => openContact(IMP(st.id), dealOf(st.id).pid, "rfq");
        acts.showpay = (el) => openPayDetail(el.dataset.id);
        acts.cur = (el) => { S.money = { ...S.money, cur: el.dataset.v }; save(); paint(); };
        acts.mapzoom = (el) => window.TSMap.zoom(+el.dataset.z);
        $("#reply").addEventListener("submit", (e) => { e.preventDefault(); const v = box.value.trim(); if (!v) return; box.value = ""; sendMessage(IMP(st.id), v, null, false); paint(); box.focus(); });
        paint();
      },
    };
  }

  // ---------------------------------------------------------------- payments
  const payLoz = (p) => ({ awaiting: loz("Awaiting payment", "moved"), paid: loz("Paid", "success"), cancelled: loz("Cancelled", "removed"), lc: loz("LC requested", "inprogress") }[p.status]);
  const toUSD = (amt, cur) => amt * (T.FX[cur] / T.FX.USD);

  function openPayment({ impId, pid } = {}) {
    const imp0 = impId ? IMP(impId) : null;
    const pickable = D.IMPORTERS.slice().sort((a, b) => a.name.localeCompare(b.name));
    const st = { step: 0, impId: impId || pickable[0].id, method: imp0 ? (imp0.pay === "Advance" ? "Advance" : imp0.pay) : "LC", pid: null, currency: "USD", amount: 0, incoterm: "CIF", advance: 30, invoice: "PI-" + new Date().getFullYear() + "-" + String(100 + S.payments.length + 1).padStart(4, "0"), due: "" };
    const setDefaults = () => {
      const i = IMP(st.impId);
      const mine = i.products.filter((p) => S.products.includes(p));
      st.pid = i.products.includes(pid) ? pid : mine[0] || i.products[0];
      const l = loadFor(st.pid, i.cc);
      st.amount = Math.round(l.price * l.qty);
      st.currency = { GB: "GBP", DE: "EUR", NL: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", AE: "AED" }[i.cc] || "USD";
      if (st.currency !== "USD") st.amount = Math.round((st.amount * T.FX.USD) / T.FX[st.currency]);
    };
    setDefaults();
    const quote = () => {
      const m = T.PAY[st.method], fee = feeOf(st);
      const net = st.amount - fee;
      return { m, fee, net, inr: net * T.FX[st.currency] };
    };
    const termsText = () => ({ LC: `Irrevocable Letter of Credit at sight, opened by ${IMP(st.impId).name}'s bank and advised through ${S.form.bank}.`, Advance: `${st.advance}% advance by wire before shipment, ${100 - st.advance}% against a copy of the bill of lading.`, Escrow: "Full amount paid into escrow before shipment. Released to you when the buyer confirms delivery, or automatically 10 days after arrival.", Link: "Paid in full by card or ACH through a hosted checkout link before dispatch." }[st.method]);

    openModal({
      title: "Set up payment",
      icon: "wallet",
      dirty: () => st.step > 0,
      render: () => {
        const i = IMP(st.impId);
        const tracker = `<ol class="un-tracker" style="list-style:none;margin:0 0 16px;padding:0">${["Method", "Details", "Review"].map((s, k) => `<li class="un-step${k < st.step ? " un-step--done" : k === st.step ? " un-step--current" : ""}"><div class="un-step-line"><span></span><i></i></div>${s}</li>`).join("")}</ol>`;
        if (st.step === 0) return {
          body: tracker + `<div class="un-stack-lg">${impId ? `<div class="un-avatar-item"><span class="un-avatar un-avatar--s un-avatar--square">${initials(i.name)}</span><span><b>${esc(i.name)}</b> · ${C(i.cc).flag} ${esc(C(i.cc).name)} · prefers ${esc({ LC: "Letter of Credit", Advance: "advance by wire", Escrow: "escrow" }[i.pay])}</span></div>` : select({ id: "p-imp", label: "Buyer", options: pickable.map((x) => [x.id, `${x.name} (${C(x.cc).name})`]), value: st.impId, attrs: 'data-p="imp"' })}
            <div class="ts-methods" role="radiogroup" aria-label="Payment method">${Object.entries(T.PAY).map(([k, m]) => `<button class="ts-method" role="radio" aria-checked="${st.method === k}" data-m="${k}"><span class="un-tile un-tile--s un-tile--subtle">${I(m.icon, 14)}</span><span><b>${esc(m.name)}${k === i.pay ? " · buyer's choice" : ""}</b><small>${esc(m.desc)}</small><br><small>Fee about ${(m.fee * 100).toFixed(m.fee < 0.01 ? 2 : 1)}%${m.flat ? " + $" + m.flat : ""} · ${esc(m.days)}</small></span></button>`).join("")}</div>
            ${!i.verified && (st.method === "Link" || st.method === "Advance") ? `<div class="un-section-msg un-section-msg--warning">${I("warning", 24)}<div class="un-section-msg-body"><h4>Unverified buyer</h4><p>For a first order with an unverified buyer, a Letter of Credit or escrow protects you better.</p></div></div>` : ""}</div>`,
          foot: `<button class="un-btn un-btn--subtle" data-close>Cancel</button><button class="un-btn un-btn--primary" data-p="next">Continue${I("arrow-right")}</button>`,
        };
        if (st.step === 1) return {
          body: tracker + `<div class="ts-form-grid">
            ${select({ id: "p-pid", label: "Product", options: i.products.map((p) => [p, P(p).name]), value: st.pid, attrs: 'data-p="pid"' })}
            ${field({ id: "p-inv", label: "Proforma invoice number", value: st.invoice })}
            ${select({ id: "p-cur", label: "Invoice currency", options: Object.keys(T.FX).map((k) => [k, k]), value: st.currency, attrs: 'data-p="f"' })}
            ${field({ id: "p-amt", label: "Invoice amount", type: "number", value: st.amount, help: `Filled in from ${tonnes(loadFor(st.pid, i.cc).qty)} at ${usd(loadFor(st.pid, i.cc).price, 2)} per kg`, attrs: 'data-p="f" min="1" step="1"' })}
            ${select({ id: "p-inco", label: `Incoterm ${tip("incoterms")}`, options: [["FOB", "FOB: buyer arranges freight"], ["CFR", "CFR: you pay freight"], ["CIF", "CIF: you pay freight and insurance"], ["DAP", "DAP: delivered to buyer"]], value: st.incoterm, attrs: 'data-p="f"' })}
            ${st.method === "Advance" ? `<div class="un-field"><label class="un-label" for="p-adv">Advance: <span id="adv-v">${st.advance}%</span></label><input id="p-adv" type="range" min="10" max="100" step="5" value="${st.advance}" data-p="f" style="width:100%;accent-color:var(--ds-background-brand-bold)"></div>` : `<div class="un-field"><span class="un-label">Settlement account</span><div class="un-input un-input--disabled"><input value="${esc(S.form.bank)} · AD ${esc(S.form.adcode)}" disabled aria-label="Settlement account"></div></div>`}
            <div class="ts-span-2 un-card un-card--sunken" style="padding:12px 16px"><span class="ts-muted" id="p-terms">${esc(termsText())}</span></div></div>`,
          foot: `<button class="un-btn un-btn--subtle" data-p="back">${I("arrow-left")}Back</button><button class="un-btn un-btn--primary" data-p="next">Review${I("arrow-right")}</button>`,
        };
        const qd = quote();
        return {
          body: tracker + `<div class="un-stack-lg"><dl class="ts-kv"><dt>Buyer</dt><dd>${esc(i.name)}, ${esc(C(i.cc).name)}</dd><dt>Method</dt><dd>${esc(qd.m.name)}</dd><dt>Invoice</dt><dd>${esc(st.invoice)} · ${esc(P(st.pid).name)} · ${esc(st.incoterm)}</dd><dt>Terms</dt><dd>${esc(termsText())}</dd></dl>
          <div class="un-card un-card--sunken"><div class="ts-bars">
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>Invoice amount</span><span><b>${money(st.amount, st.currency)}</b></span></div>
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>Estimated fees</span><span>−${money(qd.fee.toFixed(2), st.currency)}</span></div>
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>You receive</span><span><b>${money(qd.net.toFixed(2), st.currency)}</b></span></div>
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>In rupees (sample rate ₹${T.FX[st.currency]} per ${st.currency})</span><span><b>${inr(qd.inr)}</b></span></div>
          </div></div>
          <div class="un-section-msg">${I("info", 24)}<div class="un-section-msg-body"><h4>Compliance handled</h4><p>Proceeds settle into your AD bank account under your IEC, and the e-BRC ${tip("ebrc")} is generated when the money arrives. Remember the RBI time limit for getting paid ${tip("realisation")}.</p></div></div>
          <span class="ts-subtlest">Sandbox mode: no money moves and no request is sent to the buyer.</span></div>`,
          foot: `<button class="un-btn un-btn--subtle" data-p="back">${I("arrow-left")}Back</button><button class="un-btn un-btn--primary" data-p="create">${I("check")}${st.method === "LC" ? "Send LC request" : "Create payment request"}</button>`,
        };
      },
      wire(el, api) {
        const read = () => {
          const g = (id) => $("#" + id, el);
          if (g("p-inv")) st.invoice = g("p-inv").value.trim() || st.invoice;
          if (g("p-cur")) { const nc = g("p-cur").value; if (nc !== st.currency) { st.amount = Math.round((+g("p-amt").value * T.FX[st.currency]) / T.FX[nc]); st.currency = nc; g("p-amt").value = st.amount; } else st.amount = Math.max(0, +g("p-amt").value); }
          if (g("p-inco")) st.incoterm = g("p-inco").value;
          if (g("p-adv")) { st.advance = +g("p-adv").value; g("adv-v").textContent = st.advance + "%"; }
          if (g("p-terms")) g("p-terms").textContent = termsText();
        };
        $$("[data-m]", el).forEach((b) => b.addEventListener("click", () => { st.method = b.dataset.m; api.update(); }));
        $$("[data-p=f]", el).forEach((n) => n.addEventListener("input", read));
        const imp = $("[data-p=imp]", el); imp && imp.addEventListener("change", () => { st.impId = imp.value; const x = IMP(st.impId); st.method = x.pay; setDefaults(); api.update(); });
        const pidSel = $("[data-p=pid]", el); pidSel && pidSel.addEventListener("change", () => { read(); st.pid = pidSel.value; const cur = st.currency; st.amount = Math.round((loadFor(st.pid, IMP(st.impId).cc).price * loadFor(st.pid, IMP(st.impId).cc).qty * T.FX.USD) / T.FX[cur]); api.update(); });
        el.querySelectorAll("[data-p=next]").forEach((b) => b.addEventListener("click", () => { read(); if (st.step === 1 && !(st.amount > 0)) { $("#p-amt", el).focus(); return; } st.step++; api.update(); }));
        el.querySelectorAll("[data-p=back]").forEach((b) => b.addEventListener("click", () => { read(); st.step--; api.update(); }));
        const cr = $("[data-p=create]", el);
        cr && cr.addEventListener("click", () => {
          const id = "PR-" + String(Date.now()).slice(-6);
          const rec = { id, impId: st.impId, method: st.method, pid: st.pid, currency: st.currency, amount: st.amount, incoterm: st.incoterm, advance: st.advance, invoice: st.invoice, terms: termsText(), status: st.method === "LC" ? "lc" : "awaiting", created: Date.now(), link: `https://pay.tradesetu.example/sandbox/${id.toLowerCase()}`, events: [{ t: "Created", at: Date.now() }, { t: st.method === "LC" ? "LC application sent to buyer's bank" : "Payment request sent to buyer", at: Date.now() }] };
          S.payments.unshift(rec);
          logToThread(st.impId, `${st.method === "LC" ? "LC request" : "Payment request"} ${id} sent: ${money(st.amount, st.currency)} by ${T.PAY[st.method].name}`, id);
          save();
          api.close();
          toast(st.method === "LC" ? "LC request sent" : "Payment request created");
          refresh();
          openPayDetail(id);
        });
      },
    });
  }

  function openPayDetail(id) {
    const p = S.payments.find((x) => x.id === id);
    if (!p) return;
    const i = IMP(p.impId);
    openModal({
      title: p.id,
      icon: "receipt",
      render: () => ({
        title: `${p.id} · ${money(p.amount, p.currency)}`,
        body: `<div class="un-stack-lg"><div class="un-row" style="justify-content:space-between">${payLoz(p)}<span class="ts-subtlest">${esc(T.PAY[p.method].name)}</span></div>
          <dl class="ts-kv"><dt>Buyer</dt><dd>${esc(i.name)}, ${C(i.cc).flag} ${esc(C(i.cc).name)}</dd><dt>Invoice</dt><dd>${esc(p.invoice)} · ${esc(P(p.pid).name)} · ${esc(p.incoterm)}</dd><dt>Terms</dt><dd>${esc(p.terms)}</dd><dt>Settles to</dt><dd>${esc(S.form.bank)} · AD ${esc(S.form.adcode)}</dd></dl>
          ${p.method !== "LC" ? `<div class="un-stack" style="gap:4px"><span class="un-label">Payment link for the buyer</span><div class="ts-paylink"><code>${esc(p.link)}</code><button class="un-btn un-btn--subtle un-btn--compact" data-x="copy">${I("copy", 14)}Copy</button></div></div>` : ""}
          <div class="un-stack" style="gap:4px"><span class="un-label">Activity</span><ul class="ts-checks">${p.events.map((e) => `<li data-s="ok"><span class="ts-check-ic">${I("check", 16)}</span><div><b>${esc(e.t)}</b><small>${when(e.at)}</small></div></li>`).join("")}</ul></div>
          <span class="ts-subtlest">Sandbox: use the button below to simulate the buyer paying.</span></div>`,
        foot: p.status === "awaiting" || p.status === "lc" ? `<button class="un-btn un-btn--subtle" data-x="cancel">Cancel request</button><button class="un-btn un-btn--primary" data-x="paid">${I("check")}${p.status === "lc" ? "Simulate LC opened and paid" : "Simulate payment received"}</button>` : `<button class="un-btn un-btn--default" data-close>Close</button>`,
      }),
      wire(el, api) {
        const c = $("[data-x=copy]", el); c && c.addEventListener("click", () => { (navigator.clipboard ? navigator.clipboard.writeText(p.link) : Promise.reject()).then(() => toast("Link copied"), () => toast("Copy failed. Select the link and copy it.", "warning")); });
        const pd = $("[data-x=paid]", el); pd && pd.addEventListener("click", () => {
          const now = Date.now();
          if (p.status === "lc") p.events.push({ t: "LC opened by buyer's bank", at: now }, { t: "Documents presented and accepted", at: now });
          p.events.push({ t: `Received ${money(p.amount, p.currency)} in ${S.form.bank}`, at: now }, { t: "e-BRC generated (sandbox)", at: now });
          p.status = "paid"; logToThread(p.impId, `${p.id} paid: ${money(p.amount, p.currency)} received in ${S.form.bank}`, p.id); save(); api.update(); toast("Payment received");
          refresh();
        });
        const cn = $("[data-x=cancel]", el); cn && cn.addEventListener("click", () => {
          const prev = p.status;
          p.status = "cancelled"; p.events.push({ t: "Request cancelled", at: Date.now() });
          const note = logToThread(p.impId, `${p.id} cancelled`, p.id); save(); api.update(); refresh();
          toast(`${p.id} cancelled`, "info", { label: "Undo", run: () => {
            p.status = prev; p.events.pop();
            const th = S.threads[p.impId]; if (th) th.msgs = th.msgs.filter((m) => m !== note);
            save(); refresh();
            if (el.isConnected) api.update();
            toast(`${p.id} restored`);
          } });
        });
      },
    });
  }

  // ---------------------------------------------------------------- trade terms
  function terms() {
    const groups = [...new Set(Object.values(G).map((g) => g.g))];
    return {
      title: "Trade terms",
      html: `<div class="ts-page ts-page--narrow"><div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:4px"><h1>Trade terms, in plain words</h1><span class="ts-muted">What each term on TradeSetu means for you, with the official source. Look for the ${I("help", 14)} button next to a term anywhere in the app.</span></div></div></div>
      ${groups.map((gr) => `<div class="un-card"><h2 class="un-h-s">${esc(gr)}</h2><dl class="ts-terms">${Object.entries(G).filter(([, g]) => g.g === gr).map(([k, g]) => `<div id="term-${k}"><dt><b>${esc(g.t)}</b> <span class="ts-subtlest">${esc(g.full)}</span></dt><dd>${esc(g.d)}${g.src ? ` <a class="un-link" href="${esc(g.src[1])}" target="_blank" rel="noopener">${esc(g.src[0])}</a>` : ""}</dd></div>`).join("")}</dl></div>`).join("")}
      </div>`,
    };
  }

  // ---------------------------------------------------------------- chrome wiring
  function applyTheme() {
    if (S.theme) document.documentElement.dataset.theme = S.theme; else delete document.documentElement.dataset.theme;
    $("#theme-btn").innerHTML = I(isDark() ? "sun" : "moon");
  }
  $("#theme-btn").addEventListener("click", () => { S.theme = isDark() ? "light" : "dark"; save(); applyTheme(); render(); });
  $("#menu-btn").innerHTML = I("menu");
  $("#menu-btn").addEventListener("click", () => $("#side").classList.toggle("is-open"));
  $("#logo-mark").innerHTML = I("globe");
  $("#search-ic").innerHTML = I("search");
  const sbtn = $("#search-btn");
  sbtn.innerHTML = I("search");
  sbtn.addEventListener("click", () => { $(".ts-topnav").classList.add("is-searching"); sbtn.setAttribute("aria-expanded", "true"); $("#global-search").focus(); });
  // Header search: grouped suggestions (combobox + listbox). Enter with nothing highlighted searches buyers.
  const sIn = $("#global-search"), sList = $("#search-list");
  let sItems = [], sActive = -1;
  function suggest(raw) {
    const t = raw.trim().toLowerCase();
    if (t.length < 2) return [];
    const has = (x) => String(x).toLowerCase().includes(t), out = [];
    const first = (f) => (a, b) => String(f(b)).toLowerCase().startsWith(t) - String(f(a)).toLowerCase().startsWith(t); // prefix matches first
    [...NAV, ["terms", "book", "Trade terms"]].filter(([p, , l]) => has(l) || (has({ plan: "markets route planner", buyers: "importers", deals: "messages payments", licences: "verification" }[p] || ""))).slice(0, 2).forEach(([pth, ic, l]) => out.push({ g: "Pages", ic, label: l, href: "#/" + pth }));
    D.PRODUCTS.filter((x) => has(x.name) || x.hs.includes(t)).slice(0, 3).forEach((x) => out.push({ g: "Products", ic: "globe", label: `Markets for ${x.name}`, sub: `HS ${x.hs}`, href: hashFor("plan", { p: x.id }) }));
    Object.entries(D.COUNTRIES).filter(([, c]) => has(c.name)).sort(first(([, c]) => c.name)).slice(0, 2).forEach(([cc, c]) => {
      const pid = myProducts().find((id) => T.market(id, cc));
      if (pid) out.push({ g: "Markets", ic: "route", label: `Route to ${c.name}`, sub: `${P(pid).name}`, href: hashFor("plan", { p: pid, cc }) });
      out.push({ g: "Markets", ic: "users", label: `Buyers in ${c.name}`, href: hashFor("buyers", { cc }) });
    });
    // Before verification a search must not confirm a buyer's name either.
    D.IMPORTERS.filter((i) => has(buyerName(i)) || has(i.city)).sort(first(buyerName)).slice(0, 4).forEach((i) => out.push({ g: "Buyers", ic: "users", label: buyerName(i), sub: listed() ? `${i.city}, ${C(i.cc).name}` : C(i.cc).name, href: buyerHref(i) }));
    Object.entries(G).filter(([, g]) => has(g.t) || has(g.full)).slice(0, 2).forEach(([k, g]) => out.push({ g: "Trade terms", ic: "help", label: g.t, sub: g.full, term: k }));
    out.push({ g: "", ic: "search", label: `Search buyers for “${raw.trim()}”`, href: hashFor("buyers", { q: raw.trim() }) });
    return out;
  }
  function hideSuggest() { sList.hidden = true; sList.innerHTML = ""; sIn.setAttribute("aria-expanded", "false"); sIn.removeAttribute("aria-activedescendant"); sItems = []; sActive = -1; }
  function showSuggest() {
    sItems = suggest(sIn.value); sActive = -1; sIn.removeAttribute("aria-activedescendant");
    if (!sItems.length) return hideSuggest();
    let last = null;
    sList.innerHTML = sItems.map((it, i) => { const head = it.g && it.g !== last ? `<li role="presentation" class="ts-sg-head">${esc(it.g)}</li>` : ""; last = it.g; return head + `<li role="option" id="sg-${i}" aria-selected="false" data-i="${i}">${I(it.ic, 14)}<span><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span></li>`; }).join("");
    sList.hidden = false; sIn.setAttribute("aria-expanded", "true");
  }
  function moveSuggest(d) {
    if (!sItems.length) return;
    sActive = (sActive + d + sItems.length) % sItems.length;
    $$("[role=option]", sList).forEach((li) => li.setAttribute("aria-selected", +li.dataset.i === sActive));
    const li = $("#sg-" + sActive); sIn.setAttribute("aria-activedescendant", "sg-" + sActive); li.scrollIntoView({ block: "nearest" });
  }
  function pickSuggest(i) {
    const it = sItems[i]; hideSuggest(); sIn.value = ""; sIn.blur(); closeSearch();
    if (it.term) openTerm(it.term); else go(it.href);
  }
  sIn.addEventListener("input", showSuggest);
  sIn.addEventListener("focus", () => { if (sIn.value.trim()) showSuggest(); });
  sList.addEventListener("mousedown", (e) => { const li = e.target.closest("[data-i]"); e.preventDefault(); if (li) pickSuggest(+li.dataset.i); });
  sIn.addEventListener("blur", () => { hideSuggest(); closeSearch(); });
  sIn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (sList.hidden) showSuggest(); moveSuggest(e.key === "ArrowDown" ? 1 : -1); return; }
    if (e.key === "Enter") {
      e.preventDefault();
      if (sActive >= 0) return pickSuggest(sActive);
      const v = sIn.value.trim(); hideSuggest(); sIn.value = ""; sIn.blur(); closeSearch();
      go(hashFor("buyers", v ? { q: v } : {}));
      return;
    }
    if (e.key === "Escape") {
      if (!sList.hidden) { hideSuggest(); return; } // first Esc closes the list, second leaves search
      closeSearch(); sIn.blur(); if (getComputedStyle(sbtn).display !== "none") sbtn.focus();
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $("#global-search").focus(); } });
  window.addEventListener("hashchange", render);
  // ---------------------------------------------------------------- account and sync
  let syncState = "saved";
  const SYNC_TEXT = { saving: "Saving to your account…", saved: "All changes saved to your account", error: "Not saved yet. Changes are kept on this device and will retry." };
  let lastSyncToast = 0;
  if (B.enabled) B.onStatus((st, err) => {
    syncState = st;
    const ab = $("#account-btn"); if (ab && B.user) ab.dataset.sync = st;
    const live = $("#sync-text"); if (live) live.textContent = SYNC_TEXT[st];
    if (st === "error" && Date.now() - lastSyncToast > 30000) { lastSyncToast = Date.now(); toast("Couldn't save to your account. Your changes are kept here and will retry.", "error"); console.warn("TradeSetu sync", err); }
  });

  function openAccount() {
    if (B.user) {
      openModal({
        title: "Your account", icon: "user",
        render: () => ({
          body: `<div class="un-stack" style="gap:12px"><p>Signed in as <b>${esc(B.user.email)}</b>.</p><p class="ts-muted" id="sync-text" role="status">${SYNC_TEXT[syncState]}</p><p class="ts-subtlest">Your verification, licence documents, messages, payment requests and saved views are stored in your account, so you can pick up on any device.</p></div>`,
          foot: `<button class="un-btn un-btn--subtle" data-close>Close</button><button class="un-btn un-btn--default" data-x="out">${I("logout")}Sign out</button>`,
        }),
        wire(el, api) {
          $("[data-x=out]", el).addEventListener("click", async (ev) => {
            const b = ev.currentTarget; b.disabled = true; b.innerHTML = SPIN + "Signing out";
            await B.signOut(); api.close(); forgetLocal(); toast("Signed out. Your account's data was removed from this device.");
          });
        },
      });
      return;
    }
    const st = { sent: null, busy: false, err: "" };
    openModal({
      title: "Sign in to TradeSetu", icon: "user",
      render: () => st.sent ? {
        body: `<div class="un-stack" style="gap:12px"><p>We sent a sign-in link to <b>${esc(st.sent)}</b>.</p><p class="ts-muted">Open it in this browser to finish. You can close this window; the link brings you back here.</p></div>`,
        foot: `<button class="un-btn un-btn--subtle" data-x="back">Use another email</button><button class="un-btn un-btn--primary" data-close>Done</button>`,
      } : {
        body: `<form id="signin-f" class="un-stack" style="gap:12px" novalidate><p class="ts-muted">Save your verification, documents, messages and payments to an account and use them on any device. No password: we email you a link.</p>
          ${field({ id: "si-email", label: "Work email", type: "email", req: true, value: st.email || S.form.email || "", ph: "exports@company.in", err: st.err, attrs: 'autocomplete="email" required' })}
          ${S.form.company || S.payments.length || Object.keys(S.threads).length ? `<p class="ts-subtlest">If this account is new, what you've done on this device is copied into it. If it already has data, that data is used instead.</p>` : ""}</form>`,
        foot: `<button class="un-btn un-btn--subtle" data-close>Cancel</button><button class="un-btn un-btn--primary" type="submit" form="signin-f"${st.busy ? " disabled" : ""}>${st.busy ? SPIN : I("mail")}Email me a link</button>`,
      },
      wire(el, api) {
        const f = $("#signin-f", el);
        f && f.addEventListener("submit", async (e) => {
          e.preventDefault();
          const v = $("#si-email", el).value.trim();
          st.email = v;
          if (!T.V.email(v)) { st.err = "Enter a valid email address."; api.update(); $("#si-email", el).focus(); return; }
          st.err = ""; st.busy = true; api.update();
          try { await B.signIn(v); st.sent = v; } catch (err) { st.err = err.message || "Couldn't send the link. Try again."; }
          st.busy = false; api.update();
          const fo = st.sent ? $("[data-close]:last-child", el) : $("#si-email", el); fo && fo.focus();
        });
        const back = $("[data-x=back]", el);
        back && back.addEventListener("click", () => { st.sent = null; api.update(); const i = $("#si-email", el); i && i.focus(); });
      },
    });
  }
  $("#account-btn").addEventListener("click", openAccount);

  // On sign-out, nothing from the account stays in this browser.
  function forgetLocal() { S = Object.assign(blank(), { theme: S.theme }); tried = {}; licOpen = lastChecks = lastBuyer = planned = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} applyTheme(); render(); }

  // After sign-in: use the account's data, or copy this device's work into a new account.
  async function adopt(fromLink) {
    try {
      const remote = await B.pull();
      if (remote) {
        S = Object.assign(blank(), remote, { theme: remote.theme || S.theme });
        try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
        B.remember(S);
        if (fromLink) toast("Signed in. Your saved work is loaded.");
      } else {
        // Guest results don't carry over: the server verifies for itself, and needs the real files.
        const hadListing = S.status === "listed" || S.status === "failed";
        const dropped = Object.keys(S.docs).filter((k) => !S.docs[k].path);
        dropped.forEach((k) => delete S.docs[k]);
        if (hadListing) { S.status = "draft"; S.exporterId = null; S.verifiedAt = null; S.step = Math.min(S.step, 3); }
        save(); B.flush();
        toast(hadListing || dropped.length ? "Signed in and saved. Upload your licence files again and run verification to get listed on your account." : "Signed in. Your work is now saved to your account.");
      }
    } catch (err) {
      toast(`Signed in, but your account didn't load: ${err.message || "connection problem"}. Working from this device for now.`, "error");
    }
    applyTheme(); render();
  }

  (async function boot() {
    applyTheme();
    render();
    if (!B.enabled) return;
    const fromLink = /[?&]code=/.test(location.search);
    const u = await B.init((evt, user) => { if (user) adopt(true); else forgetLocal(); }).catch(() => null);
    if (fromLink) history.replaceState(null, "", location.pathname + location.hash);
    if (u) await adopt(fromLink); else render();
  })();
})();
