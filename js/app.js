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

  // ---------------------------------------------------------------- maps
  let maps = [];
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; };
  function makeMap(el, items, { center = [22, 40], zoom = 2, fit = true } = {}) {
    if (!window.L) { el.innerHTML = '<div class="ts-map-fallback">The map needs an internet connection to load. Switch to list or grid view to browse importers offline.</div>'; return null; }
    const m = L.map(el, { worldCopyJump: true, scrollWheelZoom: true, minZoom: 1 }).setView(center, zoom);
    el.classList.toggle("ts-map--dark", isDark());
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 18 }).addTo(m);
    items.forEach((it) => {
      const mk = L.marker([it.lat, it.lng], { title: it.name, icon: L.divIcon({ className: "", html: `<div class="ts-pin${it.verified ? "" : " ts-pin--muted"}"><span>${it.score}</span></div>`, iconSize: [28, 28], iconAnchor: [14, 28], popupAnchor: [0, -26] }) }).addTo(m);
      mk.bindPopup(`<div class="un-stack" style="gap:4px;min-width:200px"><b>${esc(it.name)}</b><span class="ts-subtlest">${C(it.cc).flag} ${esc(it.city)}, ${esc(C(it.cc).name)}</span><span class="ts-subtlest">${usdM(it.importM)} imports / yr · ${it.verified ? "Verified buyer" : "Unverified"}</span><a href="#/importer/${it.id}">View importer</a></div>`);
      it._mk = mk;
    });
    let alive = true;
    m.on("unload", () => { alive = false; });
    const frame = () => {
      if (!alive || !el.isConnected) return; // map was removed by a re-render
      m.invalidateSize({ animate: false });
      if (fit && items.length > 1) m.fitBounds(L.latLngBounds(items.map((i) => [i.lat, i.lng])), { padding: [40, 40], maxZoom: 5, animate: false });
      else if (fit && items.length === 1) m.setView([items[0].lat, items[0].lng], 4, { animate: false });
    };
    frame();
    requestAnimationFrame(frame);
    maps.push(m);
    return m;
  }
  const dropMaps = () => { maps.forEach((m) => m.remove()); maps = []; };

  // ---------------------------------------------------------------- router
  let acts = {}, ins = {}, lastPath = null;
  function parse() {
    const h = location.hash.replace(/^#\/?/, "");
    const [p, qs] = h.split("?");
    return { path: (p || "").split("/").filter(Boolean), q: new URLSearchParams(qs || "") };
  }
  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  const setQuery = (path, params) => history.replaceState(null, "", hashFor(path, params));

  // Markets and the route planner are open to everyone so exporters can see the payoff before the paperwork.
  // Contacts, messaging and payments need a verified exporter.
  const GATED = ["importers", "inbox", "payments"];
  const NAV = [
    ["", "home", "Overview"],
    ["onboard", "shield", "Verification"],
    ["markets", "globe", "Markets"],
    ["routes", "route", "Route planner"],
    ["importers", "users", "Importers"],
    ["inbox", "message", "Messages"],
    ["payments", "wallet", "Payments"],
  ];
  function renderChrome(section) {
    const unread = Object.values(S.threads).filter((t) => t.unread).length;
    $("#side").innerHTML = `<div class="un-sidenav-header"><span class="un-tile un-tile--blue">${I("globe", 18)}</span><div><b>${esc(S.form.company || "Your export desk")}</b><small>${listed() ? "Listed exporter · " + esc(S.exporterId) : "Not verified yet"}</small></div></div>` +
      NAV.map(([p, icon, label]) => {
        const sel = section === p;
        let badge = "";
        if (p === "onboard" && !listed()) badge = `<span class="un-badge">${S.status === "failed" ? "Fix" : "Start"}</span>`;
        if (p === "inbox" && unread) badge = `<span class="un-badge un-badge--primary">${unread}</span>`;
        if (p === "payments" && S.payments.filter((x) => x.status === "awaiting").length) badge = `<span class="un-badge">${S.payments.filter((x) => x.status === "awaiting").length}</span>`;
        const lock = !listed() && GATED.includes(p) ? `<span style="margin-left:auto;display:flex" title="Unlocks after verification">${I("lock", 14)}<span class="ts-sr">, locked until you're verified</span></span>` : "";
        return `<a class="un-navitem${sel ? " un-navitem--selected" : ""}" href="#/${p}"${sel ? ' aria-current="page"' : ""}>${I(icon)}${label}${badge || lock}</a>`;
      }).join("") +
      `<a class="un-navitem${section === "terms" ? " un-navitem--selected" : ""}" href="#/terms" style="margin-top:auto"${section === "terms" ? ' aria-current="page"' : ""}>${I("book")}Trade terms</a>` +
      `<div class="ts-side-foot ts-subtlest" style="margin-top:0">Prototype with sample data. Licence checks and payments run in sandbox mode.</div>`;
    $("#status-pill").innerHTML = listed() ? `<a href="#/onboard" style="text-decoration:none">${loz("Listed exporter", "success")}</a>` : `<a href="#/onboard" style="text-decoration:none">${loz(S.status === "failed" ? "Verification failed" : "Not verified", S.status === "failed" ? "removed" : "moved")}</a>`;
    $("#me-avatar").textContent = B.user ? initials(S.form.company || B.user.email.split("@")[0]) || "EX" : S.form.company ? initials(S.form.company) : "EX";
    const ab = $("#account-btn");
    if (ab) { ab.disabled = !B.enabled; ab.setAttribute("aria-label", !B.enabled ? "Guest (accounts are off)" : B.user ? `Account: ${B.user.email}` : "Sign in"); ab.dataset.sync = B.user ? syncState : "guest"; }
  }

  // Phone header search: open state lives on the top bar.
  function closeSearch() { $(".ts-topnav").classList.remove("is-searching"); $("#search-btn").setAttribute("aria-expanded", "false"); }

  // Elements made inert while the phone filter sheet is open; released on close and on every render.
  let sheetInert = [];
  function releaseSheet() { sheetInert.forEach((x) => (x.inert = false)); sheetInert = []; }

  function render() {
    dropMaps();
    closeSearch();
    releaseSheet();
    acts = {}; ins = {};
    const { path, q } = parse();
    const section = path[0] === "importer" ? "importers" : path[0] || "";
    const key = path.join("/");
    let out;
    if ([...GATED, "importer"].includes(path[0]) && !listed()) out = lockedView(path[0]);
    else if (!path[0]) out = overview();
    else if (path[0] === "onboard") out = onboard();
    else if (path[0] === "markets") out = markets(q);
    else if (path[0] === "routes") out = routePlanner(q);
    else if (path[0] === "importers") out = importers(q);
    else if (path[0] === "importer") out = importerDetail(path[1]);
    else if (path[0] === "inbox") out = inbox(q);
    else if (path[0] === "payments") out = payments();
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
  function lockedView(sec) {
    const name = { markets: "Market finder", routes: "Route planner", importers: "Importer directory", importer: "Importer profiles", inbox: "Messages", payments: "Payments" }[sec];
    acts.sample = () => { useSample(); go("#/onboard"); };
    return {
      title: name,
      html: `<div class="ts-page"><div class="un-card un-card--flat"><div class="un-empty"><span class="un-tile un-tile--xl un-tile--subtle">${I("lock", 28)}</span><h1 class="un-h-m">${name} opens after verification</h1><p>Only verified exporters can contact importers, message them and request payment, so buyers know every supplier here is real. Verifying your licences (IEC, GSTIN, RCMC and AD code) takes about two minutes. Markets and the route planner are open now.</p><div class="un-row" style="justify-content:center"><a class="un-btn un-btn--primary" href="#/onboard">${I("shield")}Start verification</a><a class="un-btn un-btn--default" href="#/markets">${I("globe")}Explore markets</a></div><button class="un-btn un-btn--link" data-act="sample">Or try with a sample exporter</button></div></div></div>`,
    };
  }

  // ---------------------------------------------------------------- overview
  function overview() {
    acts.sample = () => { useSample(); go("#/onboard"); };
    if (!listed()) {
      const nCountries = new Set(D.IMPORTERS.map((i) => i.cc)).size;
      return {
        title: "Overview",
        html: `<div class="ts-page">
        <section class="ts-hero">
          <div class="un-stack-lg" style="gap:20px">
            ${loz("Exporter onboarding", "new")}
            <h1>Export from India with verified buyers and the most profitable routes</h1>
            <p>Get listed as a verified exporter, see which countries want your product, compare every port and lane by profit, then contact importers and set up payment in one place.</p>
            <div class="un-row"><a class="un-btn un-btn--primary un-btn--large" href="#/onboard">${I("shield")}${S.status === "new" ? "Start verification" : "Continue verification"}</a><a class="un-btn un-btn--default un-btn--large" href="#/markets">${I("globe")}Explore markets first</a></div>
            ${(() => { const r = T.rankMarkets("spices", "mumbai")[0]; return `<a class="ts-preview" href="${hashFor("routes", { p: "spices", cc: r.cc })}"><span class="ts-subtlest">For example</span><b>Pepper &amp; dried chilli to ${esc(r.country.name)}: about ${inrN(r.best.profit * T.FX.USD)} profit per container via ${esc(r.best.gateway.name.split(" (")[0])}</b><span class="ts-subtlest">Sample figures. See the route ${I("arrow-right", 14)}</span></a>`; })()}
            <button class="un-btn un-btn--link" style="align-self:flex-start" data-act="sample">Or try everything with a sample exporter</button>
          </div>
          <div class="un-card">
            <h3 class="un-h-s">How it works</h3>
            <ol class="ts-steps-list">
              ${[["shield", "Verify your licences", "IEC, GSTIN, RCMC and AD code are checked, then you are listed."], ["globe", "Find where to export", "Markets ranked by demand, growth, tariffs and margin."], ["route", "Pick the most profitable route", "Every Indian port and airport compared by landed profit."], ["users", "Connect and get paid", "Contact importers and send a Letter of Credit, wire, escrow or payment link."]].map(([ic, t, d], i) => `<li><span class="un-tile un-tile--s ${["un-tile--blue", "un-tile--teal", "un-tile--purple", "un-tile--green"][i]}">${I(ic, 14)}</span><div><b>${t}</b><span class="ts-muted">${d}</span></div></li>`).join("")}
            </ol>
          </div>
        </section>
        <div class="ts-cols ts-cols-3">
          <div class="un-card un-card--flat"><div class="un-kpi-label">Importers in the directory</div><div class="un-kpi-value">${D.IMPORTERS.length}</div><span class="ts-subtlest">across ${nCountries} countries</span></div>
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
      <div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:6px"><h1>${esc(S.form.company)}</h1><div class="un-row">${loz("Listed exporter", "success")}<span class="ts-subtlest">${esc(S.exporterId)} · verified ${new Date(S.verifiedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></div></div><div class="un-row"><a class="un-btn un-btn--default" href="#/markets">${I("globe")}Find markets</a><a class="un-btn un-btn--primary" href="#/importers">${I("users")}Browse importers</a></div></div></div>
      <div class="ts-cols ts-cols-4">
        <div class="un-card"><div class="un-kpi-label">Matched importers</div><div class="un-kpi-value">${matched.length}</div><span class="ts-subtlest">buying ${prods.length === 1 ? "your product" : "your " + prods.length + " products"}</span></div>
        <div class="un-card"><div class="un-kpi-label">Top market</div><div class="un-kpi-value">${best.country.flag} ${esc(best.country.name.replace("United ", "U. "))}</div><span class="ts-subtlest">${esc(P(best.pid).name)} · score ${best.score}</span></div>
        <div class="un-card"><div class="un-kpi-label">Best route margin</div><div class="un-kpi-value">${pct(best.best.margin)}</div><span class="ts-subtlest">${inrN(best.best.profit * T.FX.USD)} profit per container via ${esc(best.best.gateway.name.split(" (")[0])}</span></div>
        <div class="un-card"><div class="un-kpi-label">Payments awaiting</div><div class="un-kpi-value">${awaiting.length}</div><span class="ts-subtlest">${awaiting.length ? usd(awaiting.reduce((s, p) => s + p.amount * (T.FX[p.currency] / T.FX.USD), 0)) + " outstanding" : "No open requests"}</span></div>
      </div>
      <div class="un-card">
        <div class="ts-card-head"><h2 class="un-h-s">Best markets for your products</h2><a class="un-link" href="#/markets">See all markets</a></div>
        <div class="ts-table-wrap"><table class="un-table"><thead><tr><th>Market</th><th>Product</th><th class="un-num">Import demand</th><th class="un-num">Growth</th><th>Best route</th><th class="un-num">Margin</th><th>Score</th></tr></thead><tbody>
        ${top.slice(0, 6).map((r) => `<tr data-act="goroute" data-p="${r.pid}" data-cc="${r.cc}"><td class="ts-nowrap"><span class="ts-flag">${r.country.flag}</span> <a class="ts-rowlink" href="${hashFor("routes", { p: r.pid, cc: r.cc })}">${esc(r.country.name)}</a></td><td>${esc(P(r.pid).name)}</td><td class="un-num">${usdM(r.demand)}</td><td class="un-num">${pct(r.growth)}</td><td class="ts-nowrap"><span class="ts-inl">${r.best.mode === "sea" ? I("route", 14) : I("plane", 14)} ${esc(r.best.gateway.name)}</span></td><td class="un-num ${r.best.margin >= 0 ? "ts-pos" : "ts-neg"}">${pct(r.best.margin)}</td><td>${meter(r.score)}</td></tr>`).join("")}
        </tbody></table></div>
      </div>
      <div class="un-stack-lg"><div class="ts-card-head"><h2 class="un-h-s">Recommended importers</h2><a class="un-link" href="#/importers">Open directory</a></div><div class="ts-imp-grid">${recs.map(impCard).join("")}</div></div>
      </div>`,
      mount() { acts.goroute = (el) => go(hashFor("routes", { p: el.dataset.p, cc: el.dataset.cc })); wireImpCards(); },
    };
  }

  // ---------------------------------------------------------------- onboarding
  // Verification flow in Hindi or Marathi (js/i18n.js, draft translations). Other pages stay in English for now.
  const LANGS = [["en", "English"], ["hi", "हिन्दी"], ["mr", "मराठी"]];
  const lang = () => (S.lang === "hi" || S.lang === "mr" ? S.lang : "en");
  function t(str, v) {
    const row = (window.TS_I18N || {})[str], lg = lang();
    let out = (lg !== "en" && row && row[lg]) || str;
    if (v != null) typeof v === "object" ? Object.entries(v).forEach(([k, x]) => { out = out.split("{" + k + "}").join(x); }) : (out = out.split("{x}").join(v));
    return out;
  }

  const STEPS = ["Business details", "Licences", "Products", "Verify"];
  const DOCS = [["iec", "IEC certificate", "Download it from the DGFT portal"], ["gst", "GST registration certificate", "Form GST REG-06"], ["rcmc", "RCMC certificate", "Issued by your Export Promotion Council"], ["ad", "AD code registration letter", "From your authorised dealer bank"]];
  let tried = {};

  function useSample() {
    const pan = "AAKCS4821M", g = "27" + pan + "1Z";
    S = Object.assign(blank(), { theme: S.theme, impView: S.impView, lang: S.lang, step: 3, status: "draft" });
    S.form = { company: "Sahyadri Agro Exports Pvt Ltd", pan, iec: pan, gstin: g + T.gstChecksum(g), email: "exports@sahyadriagro.example", phone: "+91 98200 41234", dispatch: "mumbai", address: "Plot 14, MIDC Industrial Area, Vashi, Navi Mumbai 400703", epc: "Spices Board", rcmcNo: "SB/RCMC/2024/118204", rcmcValid: "2029-03-31", bank: "HDFC Bank", adcode: "51000290012345" };
    S.docs = { iec: { name: "IEC_certificate.pdf", size: 184320 }, gst: { name: "GST_REG-06.pdf", size: 251904 }, rcmc: { name: "RCMC_SpicesBoard.pdf", size: 120832 }, ad: { name: "AD_code_letter_HDFC.pdf", size: 98304 }, lic_FSSAI_licence: { name: "FSSAI_central_licence.pdf", size: 143360 } };
    S.products = ["spices", "tea", "basmati"];
    save();
  }

  function stepErrors(step) {
    const f = S.form, e = {};
    if (step === 0) {
      if (!f.company || f.company.trim().length < 3) e.company = t("Enter your registered company name.");
      if (!T.V.pan(f.pan || "")) e.pan = t("PAN has 10 characters: 5 letters, 4 digits, 1 letter (e.g. AAKCS4821M).");
      if (!T.V.iec(f.iec || "", null)) e.iec = t("IEC has 10 characters.");
      else if (T.V.pan(f.pan || "") && f.iec !== f.pan) e.iec = t("Your IEC must match your PAN. DGFT has issued PAN-based IECs since 2017.");
      if (!T.V.gstin(f.gstin || "", null)) e.gstin = t("This GSTIN is not valid. Check the 15 characters, including the last check digit.");
      else if (T.V.pan(f.pan || "") && f.gstin.slice(2, 12) !== f.pan) e.gstin = t("Characters 3 to 12 of the GSTIN must be your PAN.");
      if (!T.V.email(f.email || "")) e.email = t("Enter a valid email address.");
      if (!T.V.phone(f.phone || "")) e.phone = t("Enter a 10-digit Indian mobile number.");
    }
    if (step === 1) {
      if (!f.epc) e.epc = t("Choose the council that issued your RCMC.");
      if (!T.V.rcmc(f.rcmcNo || "")) e.rcmcNo = t("Enter your RCMC number.");
      if (!f.rcmcValid || new Date(f.rcmcValid) < new Date()) e.rcmcValid = t("The RCMC must be valid today. Renew it with your council if it has expired.");
      if (!f.bank) e.bank = t("Choose your AD bank.");
      if (!T.V.adcode(f.adcode || "")) e.adcode = t("The AD code has 14 digits.");
      DOCS.forEach(([k, n]) => { if (!S.docs[k]) e["doc_" + k] = t("Upload your {x}.", t(n)); });
    }
    if (step === 2) {
      if (!S.products.length) e.products = t("Pick at least one product you export.");
      extraLicences().forEach((l) => { if (!S.docs["lic_" + l.replace(/\W+/g, "_")]) e["lic_" + l] = t("Upload your {x}.", l); });
    }
    return e;
  }
  const extraLicences = () => [...new Set(S.products.map((p) => P(p).licence).filter(Boolean))];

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

  function upload(key, name, hint, err) {
    const d = S.docs[key];
    return `<div class="un-stack" style="gap:4px"><label class="ts-upload" data-done="${!!d}"><span class="un-tile un-tile--s ${d ? "un-tile--green" : "un-tile--subtle"}">${I(d ? "check" : "file", 14)}</span><div><b>${esc(t(name))}</b><span class="ts-subtlest">${d ? esc(d.name) + " · " + Math.max(1, Math.round(d.size / 1024)) + " KB" : esc(t(hint)) + " · " + t("PDF, JPG or PNG")}</span></div><span class="un-btn un-btn--default un-btn--compact">${d ? t("Replace") : t("Upload")}</span><input type="file" accept=".pdf,image/*" data-ch="doc" data-doc="${key}" aria-label="${esc(t("Upload"))}: ${esc(t(name))}"></label>${err ? `<span class="un-helper un-helper--error">${I("error", 14)}${esc(err)}</span>` : ""}</div>`;
  }

  function onboard() {
    if (listed()) return onboardDone();
    const step = Math.min(S.step, 3);
    const f = S.form;
    const errs = tried[step] ? stepErrors(step) : {};
    const tracker = `<ol class="un-tracker" style="list-style:none;margin:0;padding:0">${STEPS.map((s, i) => `<li class="un-step${i < step ? " un-step--done" : i === step ? " un-step--current" : ""}"${i === step ? ' aria-current="step"' : ""}><div class="un-step-line"><span></span><i></i></div>${t(s)}</li>`).join("")}</ol>`;
    let body = "";
    if (step === 0) {
      const ent = T.V.pan(f.pan || "") ? T.ENTITY[f.pan[3]] : "";
      body = `<div class="ts-form-grid">
        <div class="ts-span-2">${field({ id: "company", label: t("Registered company name"), req: true, value: f.company, ph: t("As on your GST certificate"), err: errs.company, attrs: 'data-in="f" autocomplete="organization"' })}</div>
        ${field({ id: "pan", label: `PAN ${tip("pan")}`, req: true, value: f.pan, ph: "AAKCS4821M", err: errs.pan, help: ent ? t("Entity type: {x}", ent) : t("Your business PAN"), attrs: 'data-in="f" maxlength="10" style="text-transform:uppercase"' })}
        ${field({ id: "iec", label: `${t("Importer-Exporter Code (IEC)")} ${tip("iec")}`, req: true, value: f.iec, ph: t("Same as PAN"), err: errs.iec, help: t("Since 2017 your IEC is the same as your PAN."), attrs: 'data-in="f" maxlength="10" style="text-transform:uppercase"' })}
        ${field({ id: "gstin", label: `GSTIN ${tip("gstin")}`, req: true, value: f.gstin, ph: "27AAKCS4821M1ZW", err: errs.gstin, help: f.gstin && T.V.gstin(f.gstin, null) ? t("Registered in {x}", D.STATES[f.gstin.slice(0, 2)]) : t("15 characters, from your GST certificate"), attrs: 'data-in="f" maxlength="15" style="text-transform:uppercase"' })}
        ${select({ id: "dispatch", label: t("Goods dispatched from"), value: f.dispatch || "mumbai", options: D.DISPATCH.map((d) => [d.id, d.name]), help: t("Used to cost the trip to each port."), attrs: 'data-ch="f"' })}
        ${field({ id: "email", label: t("Business email"), req: true, type: "email", value: f.email, ph: "exports@company.in", err: errs.email, attrs: 'data-in="f" autocomplete="email"' })}
        ${field({ id: "phone", label: t("Mobile number"), req: true, type: "tel", value: f.phone, ph: "+91 98200 41234", err: errs.phone, attrs: 'data-in="f" autocomplete="tel"' })}
        <div class="ts-span-2">${field({ id: "address", label: t("Registered address"), value: f.address, ph: t("Street, city, PIN code"), area: true, attrs: 'data-in="f"' })}</div>
      </div>`;
    } else if (step === 1) {
      body = `<div class="un-stack-lg" style="gap:24px">
        <div class="un-stack"><h3 class="un-h-xs">${t("Registration-cum-Membership Certificate (RCMC)")} ${tip("rcmc")}</h3>
        <div class="ts-form-grid">
          ${select({ id: "epc", label: `${t("Export Promotion Council")} ${tip("epc")}`, req: true, value: f.epc || "", options: [["", t("Choose a council")], ...D.EPCS.map((e) => [e, e])], attrs: 'data-ch="f"' })}
          ${field({ id: "rcmcNo", label: t("RCMC number"), req: true, value: f.rcmcNo, ph: "SB/RCMC/2024/118204", err: errs.rcmcNo, attrs: 'data-in="f"' })}
          ${field({ id: "rcmcValid", label: t("Valid until"), req: true, type: "date", value: f.rcmcValid, err: errs.rcmcValid, attrs: 'data-in="f"' })}
        </div>${errs.epc ? `<span class="un-helper un-helper--error">${I("error", 14)}${errs.epc}</span>` : ""}
        ${howto("rcmc")}</div>
        <div class="un-stack"><h3 class="un-h-xs">${t("Authorised Dealer (AD) bank")} ${tip("ad")}</h3>
        <div class="ts-form-grid">
          ${select({ id: "bank", label: t("AD bank"), req: true, value: f.bank || "", options: [["", t("Choose your bank")], ...D.BANKS.map((b) => [b, b])], attrs: 'data-ch="f"' })}
          ${field({ id: "adcode", label: t("AD code"), req: true, value: f.adcode, ph: t("14 digits"), err: errs.adcode, help: t("Registered with ICEGATE for your port of export."), attrs: 'data-in="f" inputmode="numeric" maxlength="14"' })}
        </div>${errs.bank ? `<span class="un-helper un-helper--error">${I("error", 14)}${errs.bank}</span>` : ""}
        ${howto("ad")}</div>
        <div class="un-stack"><h3 class="un-h-xs">${t("Documents")}</h3><div class="ts-form-grid">${DOCS.map(([k, n, h]) => upload(k, n, h, errs["doc_" + k])).join("")}</div>
        <span class="ts-subtlest">${t("Files stay on this device in the prototype. Only file names are saved.")}</span></div>
      </div>`;
    } else if (step === 2) {
      const extra = extraLicences();
      body = `<div class="un-stack-lg" style="gap:24px"><div class="un-stack"><h3 class="un-h-xs">${t("What do you export?")}</h3><span class="ts-muted">${t("We use HS codes {x} to match you with markets and importers.", tip("hs"))}</span>
        <div class="ts-pick">${D.PRODUCTS.map((p) => `<label><span class="un-check"><input type="checkbox" data-ch="prod" value="${p.id}"${S.products.includes(p.id) ? " checked" : ""}><span class="un-box">${I("check", 12)}</span></span><span><b>${esc(p.name)}</b><br><span class="ts-subtlest">HS ${p.hs} · ${esc(p.epc)}</span></span></label>`).join("")}</div>
        ${errs.products ? `<span class="un-helper un-helper--error">${I("error", 14)}${errs.products}</span>` : ""}</div>
        ${extra.length ? `<div class="un-stack"><h3 class="un-h-xs">${t("Product licences")}</h3><span class="ts-muted">${t("Your products need these licences for export.")}</span><div class="ts-form-grid">${extra.map((l) => upload("lic_" + l.replace(/\W+/g, "_"), l, t("Required for {x}", S.products.filter((p) => P(p).licence === l).map((p) => P(p).name).join(", ")), errs["lic_" + l])).join("")}</div></div>` : ""}
        ${S.products.some((p) => P(p).epc !== f.epc) && f.epc ? `<div class="un-section-msg">${I("info", 24)}<div class="un-section-msg-body"><h4>${t("Check your RCMC council")}</h4><p>${t("Your RCMC is from {a}. Some products you picked usually register with {b}. A FIEO RCMC also works for multi-product exporters.", { a: esc(f.epc), b: esc([...new Set(S.products.map((p) => P(p).epc).filter((e) => e !== f.epc))].join(t(" or "))) })}</p></div></div>` : ""}
      </div>`;
    } else {
      body = verifyBody();
    }
    const foot = step < 3 ? `<div class="un-row" style="justify-content:space-between">${step ? `<button class="un-btn un-btn--subtle" data-act="back">${I("arrow-left")}${t("Back")}</button>` : `<button class="un-btn un-btn--subtle" data-act="sample">${t("Fill with sample details")}</button>`}<button class="un-btn un-btn--primary" data-act="next">${step === 2 ? t("Review and verify") : t("Continue")}${I("arrow-right")}</button></div>` : "";
    return {
      title: "Verification",
      html: `<div class="ts-page ts-page--narrow" lang="${lang()}"><div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:4px"><h1>${t("Get listed as a verified exporter")}</h1><span class="ts-muted">${t("We check your licences against government records. Once they pass, you are listed and can reach importers.")}</span></div>
        <div class="un-stack ts-lang" style="gap:4px"><span class="ts-subtlest" id="lang-l">${t("Language")}</span><div class="un-segmented" role="radiogroup" aria-labelledby="lang-l">${LANGS.map(([k, n]) => `<button type="button" role="radio" data-act="lang" data-l="${k}" lang="${k}" aria-checked="${lang() === k}">${n}</button>`).join("")}</div></div></div></div>
      ${B.enabled && !B.user ? `<div class="un-section-msg ts-lang-note">${I("user", 20)}<div class="un-section-msg-body"><p>You're working as a guest, so this is saved in this browser only and verification is a demo. <button type="button" class="un-btn un-btn--link" data-act="signin">Sign in</button> to save it to an account and get verified by the server.</p></div></div>` : ""}
      ${lang() !== "en" ? `<div class="un-section-msg ts-lang-note">${I("info", 20)}<div class="un-section-msg-body"><p>${t("Translation in review. If anything is unclear, switch to English.")}</p></div></div>` : ""}
      <div class="un-card">${tracker}</div>
      <div class="un-card">${body}${foot}</div></div>`,
      mount() {
        ins.f = (el) => {
          let v = el.value;
          if (["pan", "iec", "gstin"].includes(el.id)) { v = v.toUpperCase().replace(/\s/g, ""); if (el.value !== v) el.value = v; }
          S.form[el.id] = v;
          if (el.id === "pan" && T.V.pan(v) && !S.form.iec) { S.form.iec = v; const iecEl = $("#iec"); iecEl && (iecEl.value = v); }
          save();
          // Once a field shows an error, re-check it as the person types so the error clears as soon as it's fixed.
          if (el.getAttribute("aria-invalid") === "true") check(el);
        };
        const okText = (id) => {
          const f = S.form;
          return { pan: t("Entity type: {x}", T.ENTITY[(f.pan || "")[3]] || ""), iec: t("Matches your PAN"), gstin: t("Registered in {x}", D.STATES[(f.gstin || "").slice(0, 2)] || ""), email: t("Looks right"), phone: t("Looks right"), adcode: t("Looks right"), rcmcNo: t("Looks right"), rcmcValid: t("Valid today") }[id];
        };
        const check = (el) => { const err = stepErrors(step)[el.id]; setFieldState(el.id, err, err ? null : okText(el.id)); };
        // Check a field when the person leaves it, but only if they typed something; empty required fields are flagged on Continue.
        ins.blur = (el) => { if (el.value.trim() && el.id in { company: 1, pan: 1, iec: 1, gstin: 1, email: 1, phone: 1, rcmcNo: 1, rcmcValid: 1, adcode: 1 }) check(el); };
        ins.prod = (el) => { S.products = el.checked ? [...new Set([...S.products, el.value])] : S.products.filter((p) => p !== el.value); save(); render(); };
        ins.doc = async (el) => {
          const file = el.files && el.files[0]; if (!file) return;
          const key = el.dataset.doc;
          if (!B.user) { S.docs[key] = { name: file.name, size: file.size }; save(); render(); toast(t("{x} attached", file.name)); return; }
          // Signed in: the file goes to private storage, because the server checks the files themselves.
          const lab = el.closest(".ts-upload"); lab && lab.setAttribute("aria-busy", "true");
          const tag = lab && lab.querySelector(".un-btn"); if (tag) tag.innerHTML = SPIN;
          try { S.docs[key] = await B.uploadDoc(key, file); save(); render(); toast(t("{x} attached", file.name)); }
          catch (err) { render(); toast(`Couldn't upload ${file.name}: ${err.message || "try again"}`, "error"); }
        };
        acts.next = () => { tried[step] = true; const e = stepErrors(step); if (Object.keys(e).length) { render(); const first = $(".un-input--invalid input, .un-helper--error", view); if (first) { first.scrollIntoView({ block: "center", behavior: "smooth" }); if (first.matches("input")) first.focus({ preventScroll: true }); } return; } S.step = step + 1; if (S.status === "new") S.status = "draft"; save(); render(); };
        acts.back = () => { S.step = Math.max(0, step - 1); save(); render(); };
        acts.sample = () => { useSample(); tried = {}; render(); toast(t("Sample exporter details filled in")); };
        acts.lang = (el) => { S.lang = el.dataset.l; save(); render(); const b = $(`[data-act=lang][data-l="${S.lang}"]`); b && b.focus(); };
        acts.edit = (el) => { S.step = +el.dataset.step; save(); render(); };
        acts.run = () => runChecks();
      },
    };
  }

  function checkList() {
    const f = S.form;
    const docsOk = DOCS.every(([k]) => S.docs[k]) && extraLicences().every((l) => S.docs["lic_" + l.replace(/\W+/g, "_")]);
    return [
      { t: t("PAN format and entity type"), src: "Income Tax Department", ok: T.V.pan(f.pan || ""), d: T.V.pan(f.pan || "") ? `${f.pan} · ${T.ENTITY[f.pan[3]]}` : t("PAN is not in a valid format"), step: 0 },
      { t: t("IEC is active and matches PAN"), src: "DGFT IEC records", ok: T.V.iec(f.iec || "", f.pan), d: T.V.iec(f.iec || "", f.pan) ? t("IEC {x} active", f.iec) : t("IEC does not match PAN"), step: 0 },
      { t: t("GSTIN check digit, state and PAN link"), src: "GSTN public search", ok: T.V.gstin(f.gstin || "", f.pan), d: T.V.gstin(f.gstin || "", f.pan) ? `${f.gstin} · ${D.STATES[f.gstin.slice(0, 2)]} · check digit ${f.gstin[14]} correct` : t("GSTIN failed validation"), step: 0 },
      { t: t("RCMC with {x}", f.epc || t("your council")), src: "Export Promotion Council", ok: !!f.epc && T.V.rcmc(f.rcmcNo || "") && new Date(f.rcmcValid) > new Date(), d: t("{a} · valid until {b}", { a: f.rcmcNo || "—", b: f.rcmcValid ? new Date(f.rcmcValid).toLocaleDateString(lang() + "-IN", { month: "short", year: "numeric" }) : "—" }), step: 1 },
      { t: t("AD code registered with {x}", f.bank || t("your bank")), src: "ICEGATE", ok: !!f.bank && T.V.adcode(f.adcode || ""), d: f.adcode ? t("AD code {x}", f.adcode) : t("Missing AD code"), step: 1 },
      { t: t("Licence documents received"), src: "Your uploads", ok: docsOk, d: t("{x} documents attached", Object.keys(S.docs).length), step: docsOk ? 1 : 2 },
      { t: t("Denied-party and sanctions screening"), src: "DGFT denied entity list, UN and OFAC lists", ok: true, d: t("No matches found"), step: 0 },
    ];
  }

  function verifyBody() {
    const f = S.form;
    const failed = S.status === "failed";
    const checks = checkList();
    return `<div class="un-stack-lg" style="gap:24px">
      <div class="ts-cols ts-cols-2">
        <div class="un-card un-card--sunken"><div class="ts-card-head"><h3 class="un-h-xs">${t("Business")}</h3><button class="un-btn un-btn--link un-btn--compact" data-act="edit" data-step="0">${t("Edit")}</button></div><dl class="ts-kv"><dt>${t("Company")}</dt><dd>${esc(f.company)}</dd><dt>PAN / IEC</dt><dd>${esc(f.pan)} / ${esc(f.iec)}</dd><dt>GSTIN</dt><dd>${esc(f.gstin)}</dd><dt>${t("Contact")}</dt><dd>${esc(f.email)}</dd></dl></div>
        <div class="un-card un-card--sunken"><div class="ts-card-head"><h3 class="un-h-xs">${t("Licences and products")}</h3><button class="un-btn un-btn--link un-btn--compact" data-act="edit" data-step="1">${t("Edit")}</button></div><dl class="ts-kv"><dt>RCMC</dt><dd>${esc(f.epc)} · ${esc(f.rcmcNo)}</dd><dt>${t("AD bank")}</dt><dd>${esc(f.bank)}</dd><dt>${t("Documents")}</dt><dd>${t("{x} uploaded", Object.keys(S.docs).length)}</dd><dt>${t("Products")}</dt><dd>${S.products.map((p) => esc(P(p).name)).join(", ")}</dd></dl></div>
      </div>
      ${failed ? `<div class="un-section-msg un-section-msg--error">${I("error", 24)}<div class="un-section-msg-body"><h4>${t("Some checks did not pass")}</h4><p>${t("Fix the details marked below, then run verification again.")}</p></div></div>` : ""}
      <ul class="ts-checks" id="checks">${checks.map((c, i) => `<li data-s="${failed ? (c.ok ? "ok" : "fail") : "wait"}" data-i="${i}"><span class="ts-check-ic">${failed ? (c.ok ? I("success", 20) : I("error", 20)) : I("clock", 18)}</span><div><b>${esc(c.t)}</b><small>${failed ? esc(c.d) : esc(c.src)}</small></div>${failed && !c.ok ? `<button class="un-btn un-btn--default un-btn--compact" data-act="edit" data-step="${c.step}">${t("Fix")}</button>` : ""}</li>`).join("")}</ul>
      <div class="un-row" style="justify-content:space-between"><button class="un-btn un-btn--subtle" data-act="edit" data-step="2">${I("arrow-left")}${t("Back")}</button><button class="un-btn un-btn--primary" data-act="run" id="run-btn">${I("shield")}${failed ? t("Run verification again") : t("Run verification")}</button></div>
      <span class="ts-subtlest">${t("Prototype: checks run on the details you entered (PAN and GSTIN rules, the GSTIN check digit, IEC and PAN match, RCMC validity and AD code format). A live build would call the DGFT, GSTN and ICEGATE services.")}</span>
    </div>`;
  }

  // Signed in, the server re-runs every check (supabase/migrations) and is the only one that can list you.
  // As a guest, the same rules run in the browser and the result stays on this device.
  const DOC_NAMES = Object.fromEntries(DOCS.map(([k, n]) => [k, n]));
  function runChecks() {
    const btn = $("#run-btn");
    if (btn) { btn.disabled = true; btn.innerHTML = SPIN + t("Verifying"); }
    let checks = checkList();
    let server = null;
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
    const step = () => {
      if (!$("#checks")) return; // user navigated away
      // Before revealing the first result, wait for the server's answer.
      if (i === 1 && server && !serverRes) {
        server.then((res) => { serverRes = res; step(); }, (err) => {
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
        if (serverRes) {
          S.status = serverRes.status === "listed" ? "listed" : "failed"; S.exporterId = serverRes.exporterId; S.verifiedAt = serverRes.verifiedAt;
        } else if (ok) {
          S.status = "listed"; S.verifiedAt = Date.now();
          let h = 0; for (const ch of S.form.gstin) h = (h * 31 + ch.charCodeAt(0)) % 100000;
          S.exporterId = "TS-EXP-" + String(h).padStart(5, "0");
        } else S.status = "failed";
        save();
        setTimeout(render, ok ? 500 : 0);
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

  function onboardDone() {
    const f = S.form;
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
          api.close(); S = Object.assign(blank(), { theme: S.theme }); tried = {}; save(); go("#/"); toast("Demo reset");
        });
      },
    });
    return {
      title: "Verification",
      html: `<div class="ts-page ts-page--narrow">
      <div class="un-card"><div class="un-empty" style="padding:32px 16px"><span class="un-tile un-tile--xl un-tile--green">${I("shield", 30)}</span><h1>${esc(f.company)} is a listed exporter</h1><p>Your licences passed every check. Importers now see you as a verified Indian supplier, and markets, routes, importer contacts and payments are unlocked.</p><div class="un-row" style="justify-content:center">${loz("Listed exporter", "success")}<span class="ts-subtlest">${esc(S.exporterId)}</span></div><div class="un-row" style="justify-content:center"><a class="un-btn un-btn--primary" href="#/markets">${I("globe")}Find where to export</a><a class="un-btn un-btn--default" href="#/importers">Browse importers</a></div></div></div>
      <div class="un-card"><h3 class="un-h-xs">Verified details</h3><dl class="ts-kv">
        <dt>IEC</dt><dd>${esc(f.iec)} ${loz("Active", "success")}</dd><dt>GSTIN</dt><dd>${esc(f.gstin)} · ${esc(D.STATES[f.gstin.slice(0, 2)])}</dd><dt>RCMC</dt><dd>${esc(f.epc)} · ${esc(f.rcmcNo)} · valid until ${esc(f.rcmcValid)}</dd><dt>AD bank</dt><dd>${esc(f.bank)} · ${esc(f.adcode)}</dd><dt>Products</dt><dd><div class="ts-tags">${S.products.map((p) => `<span class="un-tag">HS ${P(p).hs} · ${esc(P(p).name)}</span>`).join("")}</div></dd><dt>Dispatch from</dt><dd>${esc((D.DISPATCH.find((d) => d.id === f.dispatch) || D.DISPATCH[1]).name)}</dd>
      </dl></div>
      <div class="un-row"><button class="un-btn un-btn--subtle" data-act="reset">${I("refresh")}Reset demo</button></div></div>`,
    };
  }

  // ---------------------------------------------------------------- markets
  function markets(q) {
    const pid = q.get("p") || myProducts()[0];
    const from = q.get("from") || S.form.dispatch || "mumbai";
    const rows = T.rankMarkets(pid, from);
    const p = P(pid);
    const fta = rows.filter((r) => r.country.fta).length;
    const onlyShort = q.get("s") === "1";
    const mkey = (cc) => pid + ":" + cc;
    const shown = onlyShort ? rows.filter((r) => S.mshort.includes(mkey(r.cc))) : rows;
    const nShort = rows.filter((r) => S.mshort.includes(mkey(r.cc))).length;
    const mstar = (r) => { const on = S.mshort.includes(mkey(r.cc)); return `<button type="button" class="un-btn un-btn--subtle un-btn--icon un-btn--compact" data-act="mstar" data-cc="${r.cc}" aria-pressed="${on}" aria-label="Shortlist ${esc(r.country.name)}">${I(on ? "star-fill" : "star")}</button>`; };
    return {
      title: "Markets",
      html: `<div class="ts-page">
      <div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:4px"><h1>Where to export</h1><span class="ts-muted">Markets for ${esc(p.name)} (HS ${p.hs}), ranked by an opportunity score. Select a row to plan the route.</span></div></div>
      <div class="un-pageheader-bar ts-filterbar"><div class="ts-fsel ts-fsel--wide">${select({ id: "m-p", options: productOptions(), value: pid, attrs: 'data-ch="mp" aria-label="Product"' })}</div><div class="ts-fsel">${select({ id: "m-from", options: D.DISPATCH.map((d) => [d.id, "From " + d.name]), value: from, attrs: 'data-ch="mp" aria-label="Dispatch from"' })}</div><label class="un-row" style="gap:8px;cursor:pointer"><span class="un-toggle"><input type="checkbox" id="m-s" data-ch="mp"${onlyShort ? " checked" : ""}><span class="un-toggle-track"><span class="un-toggle-thumb"></span></span></span><span>Shortlisted only (<span id="m-n">${nShort}</span>)</span></label></div></div>
      ${exploreBanner()}
      <div class="ts-cols ts-cols-4">
        <div class="un-card"><div class="un-kpi-label">Top market</div><div class="un-kpi-value">${rows[0].country.flag} ${esc(rows[0].country.name.replace("United ", "U. "))}</div><span class="ts-subtlest">Score ${rows[0].score} of 100</span></div>
        <div class="un-card"><div class="un-kpi-label">Total import demand</div><div class="un-kpi-value">${usdM(rows.reduce((s, r) => s + r.demand, 0))}</div><span class="ts-subtlest">per year across these ${rows.length} markets</span></div>
        <div class="un-card"><div class="un-kpi-label">Markets with a trade deal ${tip("fta")}</div><div class="un-kpi-value">${fta}</div><span class="ts-subtlest">lower or zero duty for Indian goods</span></div>
        <div class="un-card"><div class="un-kpi-label">Highest route margin</div><div class="un-kpi-value">${pct(Math.max(...rows.map((r) => r.best.margin)))}</div><span class="ts-subtlest">${esc(rows.slice().sort((a, b) => b.best.margin - a.best.margin)[0].country.name)}</span></div>
      </div>
      <div class="ts-split">
        <div class="un-card"><div class="ts-card-head"><h2 class="un-h-xs">${rows.length} markets for ${esc(p.name.toLowerCase())}</h2><span class="ts-subtlest ts-inl">${I("info", 14)} Sample figures modelled on UN Comtrade and ITC Trade Map, 2025</span></div><div class="ts-table-wrap"><table class="un-table ts-stack"><thead><tr><th class="ts-hide-sm">#</th><th>Market</th><th class="un-num">Import demand</th><th class="un-num">3-yr growth</th><th class="un-num">Duty ${tip("tariff")}</th><th class="un-num">India's share</th><th class="un-num">Best margin</th><th>Score ${tip("oppscore")}</th><th><span class="ts-sr">Shortlist</span></th></tr></thead><tbody>
        ${shown.length ? "" : `<tr><td colspan="9"><div class="un-empty" style="padding:24px 8px"><h3>No shortlisted markets for ${esc(p.name.toLowerCase())}</h3><p>Star a market to keep it here.</p></div></td></tr>`}
        ${shown.map((r) => `<tr data-act="goroute" data-cc="${r.cc}"><td class="ts-subtlest ts-hide-sm">${rows.indexOf(r) + 1}</td><td class="ts-lead"><div class="un-stack" style="gap:2px"><span class="ts-nowrap"><span class="ts-flag">${r.country.flag}</span> <a class="ts-rowlink" href="${hashFor("routes", { p: pid, cc: r.cc, from })}"><b>${esc(r.country.name)}</b></a></span><span class="ts-subtlest">${r.country.fta ? `India ${esc(r.country.fta)} · ` : ""}${r.best.mode === "sea" ? "Sea" : "Air"} via ${esc(r.best.gateway.name.split(" (")[0])}, ${r.best.days} days</span></div></td><td class="un-num">${usdM(r.demand)}</td><td class="un-num ${r.growth >= 6 ? "ts-pos" : ""}">${pct(r.growth)}</td><td class="un-num">${r.tariff ? pct(r.tariff, 1) : loz("0%", "success")}</td><td class="un-num">${r.share}%</td><td class="un-num ${r.best.margin >= 0 ? "ts-pos" : "ts-neg"}">${pct(r.best.margin)}</td><td>${meter(r.score)}</td><td>${mstar(r)}</td></tr>`).join("")}
        </tbody></table></div></div>
        <div class="un-stack-lg">
          <div class="un-card"><h3 class="un-h-xs">How the score works ${tip("oppscore")}</h3><div class="ts-bars">${[["Import demand", 32], ["Margin on best route", 26], ["Demand growth", 22], ["Market access (tariff, trade deal)", 20]].map(([l, w]) => `<div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) 70px 36px"><span>${l}</span><div class="ts-bar-track"><div class="ts-bar-fill" style="width:${w * 3}%"></div></div><span>${w}%</span></div>`).join("")}</div><span class="ts-subtlest">Margins assume one 20ft container (18 t) at a typical price for that market, shipped from ${esc((D.DISPATCH.find((d) => d.id === from) || {}).name)}.</span></div>
          <div class="un-section-msg un-section-msg--discovery">${I("sparkle", 24)}<div class="un-section-msg-body"><h4>${esc(rows[0].country.name)} leads for ${esc(p.name.toLowerCase())}</h4><p>${usdM(rows[0].demand)} of yearly imports, growing ${pct(rows[0].growth)} a year, and India already supplies ${rows[0].share}%. Best lane: ${esc(rows[0].best.gateway.name)} to ${esc(rows[0].best.dest)}.</p><div class="un-section-msg-actions"><a href="${hashFor("importers", { p: pid, cc: rows[0].cc })}">See importers in ${esc(rows[0].country.name)}</a></div></div></div>
          <span class="ts-subtlest">Indicative sample figures for the prototype. Live data would come from ITC Trade Map, UN Comtrade and DGCI&S.</span>
        </div>
      </div></div>`,
      mount() {
        ins.mp = () => go(hashFor("markets", Object.assign({ p: $("#m-p").value, from: $("#m-from").value }, $("#m-s").checked ? { s: "1" } : {})));
        acts.mstar = (el) => {
          const k = mkey(el.dataset.cc), on = !S.mshort.includes(k);
          S.mshort = on ? [...S.mshort, k] : S.mshort.filter((x) => x !== k); save();
          toast(on ? `${C(el.dataset.cc).name} added to your shortlist` : `${C(el.dataset.cc).name} removed from your shortlist`, on ? "star-fill" : "star");
          if (onlyShort) { render(); return; }
          el.setAttribute("aria-pressed", on); el.innerHTML = I(on ? "star-fill" : "star");
          $("#m-n").textContent = rows.filter((r) => S.mshort.includes(mkey(r.cc))).length;
        };
        acts.goroute = (el) => go(hashFor("routes", { p: pid, cc: el.dataset.cc, from }));
      },
    };
  }

  const exploreBanner = () => listed() ? "" : `<div class="un-section-msg un-section-msg--discovery">${I("info", 24)}<div class="un-section-msg-body"><h4>You're exploring before verification</h4><p>Markets and routes are open to everyone. To contact importers and request payment, verify your licences first. Your progress is saved on this device, so you can stop and come back.</p><div class="un-section-msg-actions"><a href="#/onboard">${S.status === "new" ? "Start verification" : "Continue verification"}</a></div></div></div>`;

  // ---------------------------------------------------------------- route planner
  // On phones the inputs fold into a one-line summary so the answer comes first. null = default for the screen size.
  const wide = () => matchMedia("(min-width: 821px)").matches;
  let routeInputsOpen = null;
  matchMedia("(min-width: 821px)").addEventListener("change", (e) => { const d = $("#r-inputs"); if (d && e.matches) d.open = true; });
  function routePlanner(q) {
    const pid = q.get("p") || myProducts()[0];
    const p = P(pid);
    const mkts = T.rankMarkets(pid, S.form.dispatch);
    let cc = q.get("cc");
    if (!mkts.find((m) => m.cc === cc)) cc = mkts[0].cc;
    const st = {
      pid, cc,
      from: q.get("from") || S.form.dispatch || "mumbai",
      qty: +q.get("qty") || 18000,
      price: +q.get("price") || T.marketPrice(pid, cc),
      cost: +q.get("cost") || p.cost,
      sort: q.get("sort") || "profit",
      sel: null,
    };
    const params = () => ({ p: st.pid, cc: st.cc, from: st.from, qty: st.qty, price: st.price, cost: +st.cost.toFixed(4), sort: st.sort });

    // Money in the exporter's chosen view: rupees or dollars, whole shipment or per kg.
    const boxes = () => Math.max(1, Math.ceil(st.qty / T.A.containerKg));
    const mon = (v, unit = S.money.unit) => {
      const per = unit === "kg" ? v / st.qty : v, dp = unit === "kg" ? 2 : 0;
      return (S.money.cur === "INR" ? inrN(per * T.FX.USD, dp) : usd(per, dp)) + (unit === "kg" ? "/kg" : "");
    };
    const sumText = () => {
      const cost = S.money.cur === "INR" ? inrN(st.cost * T.FX.USD, 2) : usd(st.cost, 2);
      return `${p.name} · ${(D.DISPATCH.find((d) => d.id === st.from) || D.DISPATCH[1]).name} to ${C(st.cc).name} · ${(st.qty / 1000).toLocaleString("en-IN")} t · ${usd(st.price, 2)}/kg CIF · cost ${cost}/kg`;
    };
    const shipLabel = () => `${(st.qty / 1000).toLocaleString("en-IN")} t, ${boxes()} × 20ft container${boxes() > 1 ? "s" : ""}`;

    // Saved scenarios: inputs only; results are recomputed so they follow the current money view.
    const scKey = (x) => [x.p, x.cc, x.from, x.qty, x.price, x.cost].join("|");
    const cur = () => ({ p: st.pid, cc: st.cc, from: st.from, qty: st.qty, price: st.price, cost: +st.cost.toFixed(4) });
    function scenariosHTML() {
      if (!S.scenarios.length) return "";
      const rowsSc = S.scenarios.map((x) => {
        const b = T.bestRoute({ pid: x.p, cc: x.cc, qty: x.qty, price: x.price, cost: x.cost, dispatch: x.from });
        const per = S.money.unit === "kg" ? b.profit / x.qty : b.profit, dp = S.money.unit === "kg" ? 2 : 0;
        const amt = (S.money.cur === "INR" ? inrN(per * T.FX.USD, dp) : usd(per, dp)) + (S.money.unit === "kg" ? "/kg" : "");
        const here = scKey(x) === scKey(cur());
        return `<tr${here ? ' class="ts-row-sel"' : ""}><td class="ts-lead"><a class="ts-rowlink" href="${hashFor("routes", { p: x.p, cc: x.cc, from: x.from, qty: x.qty, price: x.price, cost: x.cost })}"${here ? ' aria-current="true"' : ""}><b>${esc(P(x.p).name)} to ${esc(C(x.cc).name)}</b></a><br><span class="ts-subtlest">${(x.qty / 1000).toLocaleString("en-IN")} t at ${usd(x.price, 2)}/kg${here ? " · showing now" : ""}</span></td><td>${esc(b.gateway.name.split(" (")[0])}</td><td class="un-num">${b.days}</td><td class="un-num ${b.profit >= 0 ? "ts-pos" : "ts-neg"}">${amt}</td><td class="un-num">${pct(b.margin)}</td><td><button type="button" class="un-btn un-btn--subtle un-btn--icon un-btn--compact" data-act="delsc" data-id="${x.id}" aria-label="Remove ${esc(P(x.p).name)} to ${esc(C(x.cc).name)}">${I("close")}</button></td></tr>`;
      }).join("");
      return `<div class="un-card"><div class="ts-card-head"><h2 class="un-h-xs">Saved scenarios, compared</h2><span class="ts-subtlest">Best route for each, in the money view below</span></div><div class="ts-table-wrap"><table class="un-table ts-stack"><thead><tr><th>Scenario</th><th>Best route</th><th class="un-num">Days</th><th class="un-num">Profit</th><th class="un-num">Margin</th><th><span class="ts-sr">Remove</span></th></tr></thead><tbody>${rowsSc}</tbody></table></div></div>`;
    }

    function results() {
      const list = T.routes(st);
      const usable = list.filter((r) => !r.notSuited);
      const best = usable.slice().sort((a, b) => b.profit - a.profit)[0];
      const byProfit = usable.slice().sort((a, b) => b.profit - a.profit);
      const fast = list.slice().sort((a, b) => a.days - b.days || b.profit - a.profit)[0];
      let bal = T.bestRoute(st, "balanced"), balTag = "Best balance";
      if (bal.id === best.id || bal.id === fast.id) { bal = byProfit.find((r) => r.id !== best.id && r.id !== fast.id) || bal; balTag = "Runner-up"; }
      const sorted = list.slice().sort(st.sort === "fast" ? (a, b) => a.days - b.days : st.sort === "cost" ? (a, b) => a.cost - b.cost : (a, b) => b.profit - a.profit);
      const sel = list.find((r) => r.id === st.sel) || best;
      const c = C(st.cc);
      const m = T.market(st.pid, st.cc);
      const label = (r) => `${esc(r.gateway.name)} → ${esc(r.dest)}`;
      const card = (r, tag, k) => `<button class="un-card ${r.id === sel.id ? "" : "un-card--flat"} ${k === "success" ? "ts-route-best" : ""}" data-act="pick" data-id="${r.id}" style="text-align:left;border:0;cursor:pointer;font:inherit;color:inherit">${loz(tag, k)}<div class="un-stack" style="gap:2px"><b>${label(r)}</b><span class="ts-subtlest">${r.mode === "sea" ? "Sea freight, FCL" : "Air freight"}${r.transship ? " · transships at Colombo" : ""} · ${r.days} days</span></div><div class="un-statcard-row"><div><div class="un-kpi-value ${r.profit >= 0 ? "" : "ts-neg"}">${mon(r.profit)}</div><span class="ts-subtlest">profit${S.money.unit === "kg" ? "" : " on this shipment"} · ${pct(r.margin)} margin</span></div></div></button>`;
      const scale = sel.revenue || 1;
      const bars = [[`Sales, CIF ${tip("cif")}`, sel.revenue, "pos"], ["Goods cost", -sel.goods], ["Inland haulage", -sel.inland], [sel.mode === "sea" ? "Ocean freight" : "Air freight", -sel.freight], [`Port, CHA & docs ${tip("cha")}`, -sel.portc], ["Cargo insurance", -sel.ins], ["Working capital", -sel.finance], [`Incentive ${p.incentive}% ${tip("rodtep")}`, sel.incentive, "pos"], ["Profit", sel.profit, sel.profit >= 0 ? "pos" : ""]];
      const seg = (k, opts, lab) => `<div class="un-segmented un-segmented--compact" role="radiogroup" aria-label="${lab}">${opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${S.money[k] === v}" data-act="money" data-k="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
      return `${scenariosHTML()}
      <div class="ts-moneybar"><span class="ts-muted">Show money in</span>${seg("cur", [["INR", "₹ Rupees"], ["USD", "$ Dollars"]], "Currency")}${seg("unit", [["ship", "Whole shipment"], ["kg", "Per kg"]], "Amount per")}<span class="ts-subtlest">${shipLabel()}${S.money.cur === "INR" ? ` · sample rate ₹${T.FX.USD} per $` : ""}</span></div>
      <div class="ts-cols ts-cols-3">${card(best, "Most profit", "success")}${card(fast, fast.profit < 0 ? "Fastest, but loses money" : "Fastest", fast.profit < 0 ? "removed" : "inprogress")}${card(bal, balTag, "new")}</div>
      ${st.price < T.marketPrice(st.pid, st.cc) * 0.8 || st.price > T.marketPrice(st.pid, st.cc) * 1.3 ? `<div class="un-section-msg un-section-msg--warning">${I("warning", 24)}<div class="un-section-msg-body"><h4>Price is far from the market rate</h4><p>Importers in ${esc(c.name)} typically pay about ${usd(T.marketPrice(st.pid, st.cc), 2)}/kg CIF for ${esc(p.name.toLowerCase())}.</p></div></div>` : ""}
      <div class="ts-split">
        <div class="un-card">
          <div class="ts-card-head"><h3 class="un-h-xs">All ${list.length} routes to ${esc(c.name)}</h3><div class="un-segmented un-segmented--compact" role="radiogroup" aria-label="Sort routes">${[["profit", "Profit"], ["fast", "Speed"], ["cost", "Cost"]].map(([k, l]) => `<button role="radio" aria-checked="${st.sort === k}" data-act="sort" data-k="${k}">${l}</button>`).join("")}</div></div>
          <div class="ts-table-wrap"><table class="un-table ts-stack"><thead><tr><th>Route</th><th class="un-num">Days</th><th class="un-num">Freight</th><th class="un-num">Total cost</th><th class="un-num">Profit</th><th class="un-num">Margin</th></tr></thead><tbody>
          ${sorted.map((r) => `<tr data-act="pick" data-id="${r.id}" class="${r.id === sel.id ? "ts-row-sel" : ""}"><td class="ts-lead"><div class="un-stack" style="gap:2px"><span class="ts-nowrap">${r.mode === "sea" ? I("route", 14) : I("plane", 14)} <button type="button" class="ts-rowlink" aria-pressed="${r.id === sel.id}" aria-label="Show cost breakdown for ${esc(r.gateway.name)} to ${esc(r.dest)}"><b>${esc(r.gateway.name)}</b></button></span><span class="ts-subtlest">${r.mode === "sea" ? "Sea" : "Air"} to ${esc(r.dest)}${r.transship ? ", via Colombo" : ""}${r.notSuited ? " · not typical for this cargo" : ""}</span></div></td><td class="un-num">${r.days}</td><td class="un-num">${mon(r.freight)}</td><td class="un-num">${mon(r.cost)}</td><td class="un-num ${r.profit >= 0 ? "ts-pos" : "ts-neg"}">${mon(r.profit)}</td><td class="un-num">${r.id === best.id ? loz(pct(r.margin), "success") : pct(r.margin)}</td></tr>`).join("")}
          </tbody></table></div>
        </div>
        <div class="un-stack-lg">
          <div class="un-card"><div class="un-stack" style="gap:2px"><h3 class="un-h-xs">${label(sel)}</h3><span class="ts-subtlest">${Math.round(sel.inlandKm).toLocaleString()} km by road, then ${Math.round(sel.km).toLocaleString()} km by ${sel.mode === "sea" ? "sea" : "air"} · ${sel.days} days door to port</span></div>
          <div class="ts-bars">${bars.map(([l, v, k]) => `<div class="ts-bar-row"><span>${l}</span><div class="ts-bar-track"><div class="ts-bar-fill${k === "pos" ? " ts-bar-fill--pos" : ""}" style="width:${Math.min(100, (Math.abs(v) / scale) * 100)}%"></div></div><span class="${v < 0 ? "ts-muted" : ""}">${mon(v)}</span></div>`).join("")}</div>
          <div class="un-row" style="justify-content:space-between"><span class="ts-subtlest">Importer pays ${m && m.tariff ? pct(m.tariff) + " duty" : "no duty"}${c.fta ? " (India " + esc(c.fta) + ")" : ""}</span><span class="ts-subtlest">${S.money.unit === "kg" ? mon(sel.profit, "ship") + " on this shipment" : mon(sel.profit, "kg") + " profit"}</span></div>
          <div class="un-row" style="flex-wrap:wrap"><a class="un-btn un-btn--primary" href="${hashFor("importers", { p: st.pid, cc: st.cc })}">${I("users")}Find importers in ${esc(c.name)}</a><button type="button" class="un-btn un-btn--default" data-act="savesc">${I("bookmark")}Save scenario</button></div></div>
          <details class="un-card un-card--sunken"><summary class="ts-click"><b>Assumptions</b></summary><div class="un-stack ts-muted" style="margin-top:8px;font:var(--ds-font-body-small)"><span>Sea: ${T.A.containerKg / 1000} t per 20ft box, $${T.A.seaBase} + $${T.A.seaPerKm}/km per box${st.pid === "shrimp" ? ", reefer × " + T.A.reefer : ""}. Port, CHA and customs $${T.A.portPerBox} per box plus $${T.A.docs} documents.</span><span>Road: $${T.A.truckPerKm} per box-km. Air: $${T.A.airBase}/kg + $${T.A.airPerKm}/kg-km.</span><span>Insurance ${(T.A.insSea * 100).toFixed(2)}% of CIF value. Working capital at ${T.A.finance * 100}% a year for the transit time. Export incentive is RoDTEP or RoSCTL at ${p.incentive}% of FOB value.</span><span>Indicative rates. A live build would pull quotes from freight forwarders.</span></div></details>
        </div>
      </div>`;
    }

    return {
      title: "Route planner",
      html: `<div class="ts-page">
      <div class="un-pageheader"><nav aria-label="Breadcrumb"><ol class="un-breadcrumbs"><li><a href="${hashFor("markets", { p: st.pid, from: st.from })}">Markets for ${esc(p.name.toLowerCase())}</a></li><li class="un-sep" aria-hidden="true">/</li><li aria-current="page">Route to ${esc(C(st.cc).name)}</li></ol></nav><div class="un-pageheader-main"><div class="un-stack" style="gap:4px"><h1>Most profitable route</h1><span class="ts-muted">Every Indian port and air cargo hub compared on the profit you keep after freight, port charges, insurance, financing and export incentives.</span></div></div></div>
      ${exploreBanner()}
      <details class="un-card ts-route-inputs" id="r-inputs"${wide() || routeInputsOpen ? " open" : ""}><summary class="ts-route-sum"><span class="un-stack" style="gap:0;min-width:0"><b>Your shipment</b><span class="ts-subtlest" id="r-sum">${esc(sumText())}</span></span><span class="un-btn un-btn--default un-btn--compact ts-sum-edit" aria-hidden="true"></span></summary><div class="ts-cols ts-cols-3" style="gap:16px">
        ${select({ id: "r-p", label: "Product", options: productOptions(), value: st.pid, attrs: 'data-ch="rp"' })}
        ${select({ id: "r-cc", label: "Destination", options: mkts.map((m) => [m.cc, `${m.country.flag} ${m.country.name}`]), value: st.cc, attrs: 'data-ch="rcc"' })}
        ${select({ id: "r-from", label: "Dispatch from", options: D.DISPATCH.map((d) => [d.id, d.name]), value: st.from, attrs: 'data-ch="rin"' })}
        ${field({ id: "r-qty", label: "Quantity (kg)", type: "number", value: st.qty, help: `<span id="qty-help">${shipLabel()}</span>`, attrs: 'data-in="rin" min="100" step="100"' })}
        ${field({ id: "r-price", label: `Selling price (USD/kg, CIF) ${tip("cif")}`, type: "number", value: st.price, help: `Market rate in ${esc(C(st.cc).name)}: ${usd(T.marketPrice(st.pid, st.cc), 2)}${S.money.cur === "INR" ? ` (about ${inrN(T.marketPrice(st.pid, st.cc) * T.FX.USD)}/kg)` : ""}`, attrs: 'data-in="rin" min="0" step="0.01"' })}
        ${S.money.cur === "INR"
          ? field({ id: "r-cost", label: `Your cost (₹/kg, ex-factory) ${tip("exworks")}`, type: "number", value: +(st.cost * T.FX.USD).toFixed(2), help: `About ${usd(st.cost, 2)}/kg at a sample rate`, attrs: 'data-in="rin" min="0" step="0.5"' })
          : field({ id: "r-cost", label: `Your cost (USD/kg, ex-factory) ${tip("exworks")}`, type: "number", value: st.cost, help: `About ${inrN(st.cost * T.FX.USD)}/kg at a sample rate`, attrs: 'data-in="rin" min="0" step="0.01"' })}
      </div></details>
      <div class="un-stack-lg" id="route-results">${results()}</div></div>`,
      mount() {
        const redraw = () => { setQuery("routes", params()); $("#route-results").innerHTML = results(); $("#r-sum").textContent = sumText(); };
        $("#r-inputs").addEventListener("toggle", (e) => { if (!wide()) routeInputsOpen = e.target.open; });
        ins.rp = (el) => go(hashFor("routes", { p: el.value, from: st.from, qty: st.qty }));
        ins.rcc = (el) => go(hashFor("routes", { p: st.pid, cc: el.value, from: st.from, qty: st.qty, cost: st.cost }));
        // Only read the field that changed, so a rupee cost isn't re-converted (and drifted) on every keystroke elsewhere.
        ins.rin = (el) => {
          const v = +el.value;
          if (el.id === "r-from") st.from = el.value;
          else if (el.id === "r-qty" && v > 0) { st.qty = v; const h = $("#qty-help"); h && (h.textContent = shipLabel()); }
          else if (el.id === "r-price" && v > 0) st.price = v;
          else if (el.id === "r-cost" && v > 0) st.cost = S.money.cur === "INR" ? v / T.FX.USD : v;
          redraw();
        };
        acts.money = (el) => { const { k, v } = el.dataset; S.money = { ...S.money, [k]: v }; save(); setQuery("routes", params()); render(); const b = $(`[data-act=money][data-k="${k}"][data-v="${v}"]`); b && b.focus(); };
        // Redraws replace the table, so put keyboard focus back on the control that was used.
        const refocus = (sel) => { const b = $(sel); b && b.focus(); };
        acts.savesc = () => {
          const x = cur();
          if (S.scenarios.some((y) => scKey(y) === scKey(x))) { toast("This scenario is already saved", "info"); return; }
          S.scenarios = [{ id: "sc" + Date.now(), ...x }, ...S.scenarios].slice(0, 8); save(); redraw();
          toast("Scenario saved. Compare it at the top of the results.");
          refocus("[data-act=savesc]");
        };
        acts.delsc = (el) => {
          const i = S.scenarios.findIndex((y) => y.id === el.dataset.id), gone = S.scenarios[i];
          S.scenarios = S.scenarios.filter((y) => y.id !== el.dataset.id); save(); redraw();
          toast("Scenario removed", "info", { label: "Undo", run: () => { S.scenarios.splice(i, 0, gone); save(); if (parse().path[0] === "routes") render(); } });
          refocus("[data-act=savesc]");
        };
        acts.pick = (el) => { const fromCard = el.tagName === "BUTTON"; st.sel = el.dataset.id; redraw(); refocus(fromCard ? `button.un-card[data-id="${st.sel}"]` : `tr[data-id="${st.sel}"] .ts-rowlink`); };
        acts.sort = (el) => { st.sort = el.dataset.k; redraw(); refocus(`[data-act=sort][data-k="${st.sort}"]`); };
      },
    };
  }

  // ---------------------------------------------------------------- importers
  function impCard(i) {
    const c = C(i.cc);
    const star = S.shortlist.includes(i.id);
    return `<div class="un-card ts-imp-card" data-act="openimp" data-id="${i.id}">
      <div class="ts-imp-head"><span class="un-avatar un-avatar--l un-avatar--square">${initials(i.name)}</span><div class="un-stack" style="gap:2px;flex:1;min-width:0"><h3><a class="ts-rowlink" href="#/importer/${i.id}">${esc(i.name)}</a></h3><span class="ts-subtlest">${c.flag} ${esc(i.city)}, ${esc(c.name)}</span></div><button class="un-btn un-btn--subtle un-btn--icon un-btn--compact" data-act="star" data-id="${i.id}" aria-pressed="${star}" aria-label="${star ? "Remove from" : "Add to"} shortlist">${I(star ? "star-fill" : "star")}</button></div>
      <div class="un-row">${i.verified ? loz("Verified buyer", "success") : loz("Unverified")}<span class="un-tag un-tag--plain">${esc(i.type)}</span></div>
      <div class="ts-tags">${i.products.map((p) => `<span class="un-tag${S.products.includes(p) ? "" : " un-tag--plain"}">${esc(P(p).name)}</span>`).join("")}</div>
      <div class="ts-imp-stats"><div><b>${usdM(i.importM)}</b><span>imports/yr</span></div><div><b>${i.shipments}</b><span>shipments/yr</span></div><div><b>${i.score}</b><span>trade score</span></div></div>
    </div>`;
  }
  function wireImpCards() {
    acts.openimp = (el, e) => { if (e.target.closest("[data-act=star]")) return; go("#/importer/" + el.dataset.id); };
    acts.star = (el, e) => { e.stopPropagation(); toggleStar(el.dataset.id); const on = S.shortlist.includes(el.dataset.id); el.setAttribute("aria-pressed", on); el.innerHTML = I(on ? "star-fill" : "star"); };
  }
  function toggleStar(id) {
    S.shortlist = S.shortlist.includes(id) ? S.shortlist.filter((x) => x !== id) : [...S.shortlist, id];
    save();
    toast(S.shortlist.includes(id) ? "Added to shortlist" : "Removed from shortlist", S.shortlist.includes(id) ? "star-fill" : "star");
  }

  function importers(q) {
    const F = { view: q.get("view") || S.impView || "grid", q: q.get("q") || "", p: q.get("p") || "", cc: q.get("cc") || "", v: q.get("v") === "1", s: q.get("s") === "1", sort: q.get("sort") || "score" };
    const params = () => { const o = { view: F.view }; if (F.q) o.q = F.q; if (F.p) o.p = F.p; if (F.cc) o.cc = F.cc; if (F.v) o.v = "1"; if (F.s) o.s = "1"; if (F.sort !== "score") o.sort = F.sort; return o; };
    const filtered = () => {
      const t = F.q.trim().toLowerCase();
      return D.IMPORTERS.filter((i) => (!F.p || i.products.includes(F.p)) && (!F.cc || i.cc === F.cc) && (!F.v || i.verified) && (!F.s || S.shortlist.includes(i.id)) &&
        (!t || [i.name, i.city, C(i.cc).name, i.type, ...i.products.map((p) => P(p).name + " " + P(p).hs)].join(" ").toLowerCase().includes(t)))
        .sort(F.sort === "imports" ? (a, b) => b.importM - a.importM : F.sort === "name" ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.score - a.score);
    };
    const countries = [...new Set(D.IMPORTERS.map((i) => i.cc))].sort((a, b) => C(a).name.localeCompare(C(b).name));

    function listHTML(items) {
      return `<div class="un-card"><div class="ts-table-wrap"><table class="un-table ts-stack"><thead><tr><th>Importer</th><th>Country</th><th>Buys</th><th class="un-num">Imports / yr</th><th class="un-num">Shipments</th><th>Trade score ${tip("tradescore")}</th><th>Status ${tip("verified")}</th><th><span class="ts-sr">Shortlist</span></th></tr></thead><tbody>
      ${items.map((i) => `<tr data-act="openimp" data-id="${i.id}"><td class="ts-lead"><div class="un-avatar-item"><span class="un-avatar un-avatar--s un-avatar--square">${initials(i.name)}</span><div class="un-stack" style="gap:0"><a class="ts-rowlink" href="#/importer/${i.id}"><b>${esc(i.name)}</b></a><span class="ts-subtlest">${esc(i.type)} · since ${i.since}</span></div></div></td><td class="ts-nowrap"><span class="ts-flag">${C(i.cc).flag}</span> ${esc(i.city)}</td><td><div class="ts-tags">${i.products.map((p) => `<span class="un-tag${S.products.includes(p) ? "" : " un-tag--plain"}">${esc(P(p).name)}</span>`).join("")}</div></td><td class="un-num">${usdM(i.importM)}</td><td class="un-num">${i.shipments}</td><td>${meter(i.score)}</td><td>${i.verified ? loz("Verified", "success") : loz("Unverified")}</td><td><button class="un-btn un-btn--subtle un-btn--icon un-btn--compact" data-act="star" data-id="${i.id}" aria-pressed="${S.shortlist.includes(i.id)}" aria-label="Shortlist ${esc(i.name)}">${I(S.shortlist.includes(i.id) ? "star-fill" : "star")}</button></td></tr>`).join("")}
      </tbody></table></div></div>`;
    }
    function mapHTML(items) {
      return `<div class="ts-mapwrap"><div class="ts-maplist" id="maplist">${items.map((i) => `<button data-act="focus" data-id="${i.id}"><span class="un-avatar un-avatar--s un-avatar--square">${initials(i.name)}</span><span class="un-stack" style="gap:0;min-width:0"><b>${esc(i.name)}</b><span class="ts-subtlest">${C(i.cc).flag} ${esc(i.city)} · ${usdM(i.importM)}/yr · score ${i.score}</span></span></button>`).join("")}</div><div class="ts-map" id="imp-map"></div></div>`;
    }
    function results() {
      const items = filtered();
      const head = `<div class="un-row" style="justify-content:space-between"><span class="ts-muted"><b>${items.length}</b> importer${items.length === 1 ? "" : "s"}${F.p ? " buying " + esc(P(F.p).name.toLowerCase()) : ""}${F.cc ? " in " + esc(C(F.cc).name) : ""}</span><span class="un-row" style="gap:12px"><span class="ts-subtlest ts-inl">Sample directory · ${tip("verified")} Verified buyer · ${tip("tradescore")} Trade score</span>${F.q || F.p || F.cc || F.v || F.s ? `<button class="un-btn un-btn--link un-btn--compact" data-act="clear">Clear filters</button>` : ""}</span></div>`;
      if (!items.length) return head + `<div class="un-card un-card--flat"><div class="un-empty"><span class="un-tile un-tile--xl un-tile--subtle">${I("search", 28)}</span><h3>No importers match</h3><p>Try another product or country, or turn off "Verified only".</p><button class="un-btn un-btn--default" data-act="clear">Clear filters</button></div></div>`;
      if (F.view === "list") return head + listHTML(items);
      if (F.view === "map") return head + mapHTML(items);
      return head + `<div class="ts-imp-grid">${items.map(impCard).join("")}</div>`;
    }
    let map = null;
    function draw() {
      dropMaps(); map = null;
      setQuery("importers", params());
      $("#imp-results").innerHTML = results();
      $$("[data-act=view]").forEach((b) => b.setAttribute("aria-checked", b.dataset.k === F.view));
      const n = [F.p, F.cc, F.v, F.s, F.sort !== "score"].filter(Boolean).length, fc = $("#f-count");
      fc.style.display = n ? "" : "none"; fc.textContent = n;
      const total = filtered().length;
      $("#f-done").textContent = `Show ${total} importer${total === 1 ? "" : "s"}`;
      if (F.view === "map" && $("#imp-map")) {
        const items = filtered();
        map = makeMap($("#imp-map"), items);
      }
    }
    return {
      title: "Importers",
      html: `<div class="ts-page">
      <div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:4px"><h1>Importers</h1><span class="ts-muted">Buyers around the world who import products like yours. Open a profile to see their buying history, contact them or set up payment.</span></div>
        <div class="un-segmented" role="radiogroup" aria-label="View">${[["list", "list", "List"], ["grid", "apps", "Grid"], ["map", "map", "Map"]].map(([k, ic, l]) => `<button role="radio" aria-checked="${F.view === k}" data-act="view" data-k="${k}">${I(ic, 14)}${l}</button>`).join("")}</div></div>
        <div class="un-pageheader-bar ts-filterbar">
          <div class="ts-fsearch"><div class="un-input">${I("search")}<input id="i-q" value="${esc(F.q)}" placeholder="Search by name, city or product" data-in="iq" aria-label="Search importers"></div></div>
          <button type="button" class="un-btn un-btn--default ts-filter-btn" data-act="sheet" aria-expanded="false" aria-controls="i-filters">${I("filter")}Filters<span class="un-badge un-badge--primary" id="f-count" style="display:none"></span></button>
          <div class="ts-filters" id="i-filters" role="group" aria-label="Filters">
          <div class="ts-sheet-head"><h2 class="un-h-s" id="f-title">Filters</h2><button type="button" class="un-btn un-btn--subtle un-btn--icon" data-act="sheetclose" aria-label="Close filters">${I("close")}</button></div>
          <div class="ts-fsel">${select({ id: "i-p", options: [["", "All products"], ...productOptions()], value: F.p, attrs: 'data-ch="if" aria-label="Product"' })}</div>
          <div class="ts-fsel">${select({ id: "i-cc", options: [["", "All countries"], ...countries.map((cc) => [cc, C(cc).flag + " " + C(cc).name])], value: F.cc, attrs: 'data-ch="if" aria-label="Country"' })}</div>
          <div class="ts-fsel ts-fsel--narrow">${select({ id: "i-sort", options: [["score", "Sort: trade score"], ["imports", "Sort: imports"], ["name", "Sort: name"]], value: F.sort, attrs: 'data-ch="if" aria-label="Sort"' })}</div>
          <label class="un-row" style="gap:8px;cursor:pointer"><span class="un-toggle"><input type="checkbox" id="i-v" data-ch="if"${F.v ? " checked" : ""}><span class="un-toggle-track"><span class="un-toggle-thumb"></span></span></span>Verified only</label>
          <label class="un-row" style="gap:8px;cursor:pointer"><span class="un-toggle"><input type="checkbox" id="i-s" data-ch="if"${F.s ? " checked" : ""}><span class="un-toggle-track"><span class="un-toggle-thumb"></span></span></span>Shortlist (${S.shortlist.length})</label>
          <button type="button" class="un-btn un-btn--primary un-btn--full ts-sheet-done" data-act="sheetclose" id="f-done">Show results</button>
          </div>
        </div></div>
      <div class="ts-sheet-backdrop" id="f-backdrop" data-act="sheetclose"></div>
      <div class="un-stack-lg" id="imp-results"></div></div>`,
      mount() {
        wireImpCards();
        const star = acts.star;
        acts.star = (el, e) => { star(el, e); if (F.s) draw(); };
        const sheet = (open) => {
          const fl = $("#i-filters");
          fl.classList.toggle("is-open", open); $("#f-backdrop").classList.toggle("is-open", open);
          // While open on a phone the sheet is a modal dialog: everything outside it is inert, so Tab stays inside.
          fl.setAttribute("role", open ? "dialog" : "group");
          if (open) { fl.setAttribute("aria-modal", "true"); fl.setAttribute("aria-labelledby", "f-title"); fl.toggleAttribute("aria-label", false); }
          else { fl.toggleAttribute("aria-modal", false); fl.toggleAttribute("aria-labelledby", false); fl.setAttribute("aria-label", "Filters"); }
          releaseSheet();
          if (open) for (let n = fl; n && n !== document.body; n = n.parentElement) [...n.parentElement.children].forEach((x) => { if (x !== n && x.id !== "f-backdrop" && !x.inert && x.tagName !== "SCRIPT") { x.inert = true; sheetInert.push(x); } });
          const b = $(".ts-filter-btn"); b.setAttribute("aria-expanded", open);
          if (open) { const f = $("#i-p"); f && f.focus(); } else if (getComputedStyle(b).display !== "none") b.focus();
        };
        acts.sheet = () => sheet(true);
        acts.sheetclose = () => sheet(false);
        acts.view = (el) => { F.view = el.dataset.k; S.impView = F.view; save(); draw(); };
        acts.clear = () => { Object.assign(F, { q: "", p: "", cc: "", v: false, s: false }); $("#i-q").value = ""; $("#i-p").value = ""; $("#i-cc").value = ""; $("#i-v").checked = false; $("#i-s").checked = false; draw(); };
        acts.focus = (el) => {
          const i = IMP(el.dataset.id);
          $$("#maplist button").forEach((b) => b.removeAttribute("aria-current"));
          el.setAttribute("aria-current", "true");
          if (map && i._mk) { map.setView([i.lat, i.lng], 5, { animate: true }); i._mk.openPopup(); }
        };
        let tm;
        ins.iq = (el) => { clearTimeout(tm); tm = setTimeout(() => { F.q = el.value; draw(); }, 160); };
        ins.if = () => { F.p = $("#i-p").value; F.cc = $("#i-cc").value; F.sort = $("#i-sort").value; F.v = $("#i-v").checked; F.s = $("#i-s").checked; draw(); };
        draw();
      },
    };
  }

  // ---------------------------------------------------------------- importer detail
  function importerDetail(id) {
    const i = IMP(id);
    if (!i) return { html: `<div class="ts-page"><div class="un-empty"><h1 class="un-h-m">Importer not found</h1><a class="un-btn un-btn--primary" href="#/importers">Back to importers</a></div></div>` };
    const c = C(i.cc);
    const fits = i.products.map((pid) => {
      const price = T.marketPrice(pid, i.cc);
      const best = T.bestRoute({ pid, cc: i.cc, qty: 18000, price, cost: P(pid).cost, dispatch: S.form.dispatch || "mumbai" });
      return { pid, price, best, m: T.market(pid, i.cc), mine: S.products.includes(pid) };
    }).sort((a, b) => b.mine - a.mine);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const now = new Date().getMonth();
    const maxH = Math.max(...i.hist);
    const thread = S.threads[i.id];
    const pays = S.payments.filter((p) => p.impId === i.id);
    const star = S.shortlist.includes(i.id);
    const payName = { LC: "Letter of Credit", Advance: "Advance by wire", Escrow: "Escrow" }[i.pay];
    return {
      title: i.name,
      html: `<div class="ts-page">
      <div class="un-pageheader"><nav aria-label="Breadcrumb"><ol class="un-breadcrumbs"><li><a href="#/importers">Importers</a></li><li class="un-sep">/</li><li><a href="${hashFor("importers", { cc: i.cc })}">${esc(c.name)}</a></li></ol></nav>
        <div class="un-pageheader-main"><div class="ts-imp-head"><span class="un-avatar un-avatar--xl un-avatar--square">${initials(i.name)}</span><div class="un-stack" style="gap:6px"><h1>${esc(i.name)}</h1><div class="un-row"><span>${c.flag} ${esc(i.city)}, ${esc(c.name)}</span><span class="ts-inl">${i.verified ? loz("Verified buyer", "success") : loz("Unverified")}${tip("verified")}</span><span class="un-tag un-tag--plain">${esc(i.type)}</span></div></div></div>
        <div class="un-row"><button class="un-btn un-btn--default un-btn--icon" data-act="star" aria-pressed="${star}" aria-label="${star ? "Remove from" : "Add to"} shortlist">${I(star ? "star-fill" : "star")}</button><button class="un-btn un-btn--default" data-act="pay">${I("wallet")}Set up payment</button><button class="un-btn un-btn--primary" data-act="contact">${I("mail")}Contact importer</button></div></div></div>
      ${!i.verified ? `<div class="un-section-msg un-section-msg--warning">${I("warning", 24)}<div class="un-section-msg-body"><h4>This buyer is not verified yet</h4><p>We could not confirm their trade licence. Use a Letter of Credit ${tip("lc")} or escrow rather than open credit for a first order.</p></div></div>` : ""}
      <div class="ts-cols ts-cols-4">
        <div class="un-card"><div class="un-kpi-label">Annual imports</div><div class="un-kpi-value">${usdM(i.importM)}</div><span class="ts-subtlest">all origins</span></div>
        <div class="un-card"><div class="un-kpi-label">Shipments per year</div><div class="un-kpi-value">${i.shipments}</div><span class="ts-subtlest">${i.indianSuppliers} Indian suppliers</span></div>
        <div class="un-card"><div class="un-kpi-label">Trade score ${tip("tradescore")}</div><div class="un-kpi-value">${i.score}</div>${meter(i.score)}<span class="ts-subtlest">${i.verified ? "Verified" : "Not verified"} · ${usdM(i.importM)} a year · since ${i.since}</span></div>
        <div class="un-card"><div class="un-kpi-label">Typical reply</div><div class="un-kpi-value">${i.reply} day${i.reply > 1 ? "s" : ""}</div><span class="ts-subtlest">buying since ${i.since}</span></div>
      </div>
      <div class="ts-split">
        <div class="un-stack-lg">
          <div class="un-card"><h3 class="un-h-xs">What they buy, and your margin</h3>
            <div class="ts-table-wrap"><table class="un-table"><thead><tr><th>Product</th><th class="un-num">Price paid</th><th class="un-num">Duty ${tip("tariff")}</th><th>Best route from India</th><th class="un-num">Your margin</th><th></th></tr></thead><tbody>
            ${fits.map((f) => `<tr data-act="plan" data-p="${f.pid}"><td><a class="ts-rowlink" href="${hashFor("routes", { p: f.pid, cc: i.cc })}"><b>${esc(P(f.pid).name)}</b></a>${f.mine ? " " + loz("You export this", "new") : ""}<br><span class="ts-subtlest">HS ${P(f.pid).hs}</span></td><td class="un-num">${usd(f.price, 2)}/kg</td><td class="un-num">${f.m && f.m.tariff ? pct(f.m.tariff) : "0%"}</td><td>${esc(f.best.gateway.name)}<br><span class="ts-subtlest">${f.best.days} days to ${esc(f.best.dest)}</span></td><td class="un-num ${f.best.margin >= 0 ? "ts-pos" : "ts-neg"}">${pct(f.best.margin)}</td><td aria-hidden="true">${I("chevron-right")}</td></tr>`).join("")}
            </tbody></table></div></div>
          <div class="un-card"><div class="ts-card-head"><h3 class="un-h-xs">Shipments received, last 12 months</h3><span class="ts-subtlest">${i.hist.reduce((s, v) => s + v, 0)} shipments · sample data</span></div>
            <div class="ts-hist" role="img" aria-label="Monthly shipments over the last 12 months: ${i.hist.map((v, k) => `${months[(now + 1 + k) % 12]} ${v}`).join(", ")}">${i.hist.map((v, k) => `<div><b>${v}</b><i style="height:${(v / maxH) * 100}%"></i><span>${months[(now + 1 + k) % 12].slice(0, 1)}</span></div>`).join("")}</div></div>
          <div class="un-card"><h3 class="un-h-xs">Buying profile</h3><dl class="ts-kv"><dt>Business type</dt><dd>${esc(i.type)}</dd><dt>Importing since</dt><dd>${i.since}</dd><dt>Preferred payment</dt><dd>${esc(payName)}</dd><dt>Typical order</dt><dd>${esc(i.moq)}</dd><dt>Port of entry</dt><dd>${esc(c.port)}</dd><dt>Trade agreement ${tip("fta")}</dt><dd>${c.fta ? `India–${esc(c.name)} ${esc(c.fta)}: claim lower duty with a certificate of origin` : "None. Standard (MFN) duty applies"}</dd></dl></div>
        </div>
        <div class="un-stack-lg">
          <div class="un-card"><h3 class="un-h-xs">Contact</h3><div class="un-avatar-item"><span class="un-avatar un-avatar--purple">${initials(i.contact.name)}</span><div class="un-stack" style="gap:0"><b>${esc(i.contact.name)}</b><span class="ts-subtlest">${esc(i.contact.role)}</span></div></div>
            <dl class="ts-kv" style="grid-template-columns:70px minmax(0,1fr)"><dt>Email</dt><dd>${esc(i.contact.email)}</dd><dt>Phone</dt><dd>${esc(i.contact.phone)}</dd></dl>
            <button class="un-btn un-btn--primary un-btn--full" data-act="contact">${I("send")}Send a message</button>
            ${thread ? `<a class="un-btn un-btn--subtle un-btn--full" href="#/inbox?t=${i.id}">${I("message")}Open conversation (${thread.msgs.length})</a>` : ""}
          </div>
          <div class="un-card" style="padding:0;overflow:hidden"><div class="ts-map ts-map-mini" id="mini-map"></div></div>
          ${pays.length ? `<div class="un-card"><h3 class="un-h-xs">Payment requests</h3>${pays.map((p) => `<button class="un-btn un-btn--subtle un-btn--full" style="justify-content:space-between" data-act="showpay" data-id="${p.id}"><span>${esc(p.id)} · ${money(p.amount, p.currency)}</span>${payLoz(p)}</button>`).join("")}</div>` : ""}
        </div>
      </div></div>`,
      mount() {
        makeMap($("#mini-map"), [i], { fit: true });
        acts.star = (el) => { toggleStar(i.id); const on = S.shortlist.includes(i.id); el.setAttribute("aria-pressed", on); el.innerHTML = I(on ? "star-fill" : "star"); };
        acts.contact = () => openContact(i);
        acts.pay = () => openPayment({ impId: i.id });
        acts.plan = (el) => go(hashFor("routes", { p: el.dataset.p, cc: i.cc }));
        acts.showpay = (el) => openPayDetail(el.dataset.id);
      },
    };
  }

  // ---------------------------------------------------------------- contact
  function templates(i, pid) {
    const p = P(pid), f = S.form, first = i.contact.name.split(" ")[0];
    const sign = `\n\nBest regards,\n${f.company}\nIEC ${f.iec} · TradeSetu listed exporter ${S.exporterId}\n${f.email}`;
    return {
      intro: { s: `Indian supplier of ${p.name.toLowerCase()}: introduction`, b: `Dear ${first},\n\nWe are ${f.company}, a verified exporter of ${p.name.toLowerCase()} (HS ${p.hs}) based in India. We see that ${i.name} imports this product regularly, and we would like to be considered as a supplier.\n\nWe ship from ${(D.DISPATCH.find((d) => d.id === f.dispatch) || D.DISPATCH[1]).name} with full export documentation, and our RCMC is from ${f.epc}.\n\nCould we set up a short call to understand your specifications and volumes?` + sign },
      rfq: { s: `Quotation: ${p.name} CIF ${C(i.cc).port}`, b: `Dear ${first},\n\nPlease find our indicative offer for ${p.name.toLowerCase()} (HS ${p.hs}):\n\n• Price: USD ${T.marketPrice(pid, i.cc).toFixed(2)}/kg CIF ${C(i.cc).port}\n• Minimum order: ${i.moq}\n• Lead time: 3–4 weeks from confirmed order\n• Payment: ${{ LC: "Letter of Credit at sight", Advance: "30% advance, 70% against copy of bill of lading", Escrow: "Escrow, released on delivery" }[i.pay]}\n\nThe offer is valid for 15 days. Happy to adjust to your specification.` + sign },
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
          if (["importer", "inbox"].includes(parse().path[0])) render();
        });
      },
    });
  }
  // Payment events also appear in the importer's conversation, so the deal's history lives in one place.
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
      t.unread = !(parse().path[0] === "inbox" && new URLSearchParams(location.hash.split("?")[1]).get("t") === i.id);
      t.updated = Date.now();
      save();
      const pth = parse().path[0];
      if (pth === "inbox") render(); else renderChrome(pth === "importer" ? "importers" : pth || "");
    }, 2600);
  }

  // ---------------------------------------------------------------- inbox
  function inbox(q) {
    const ids = Object.keys(S.threads).sort((a, b) => (S.threads[b].updated || 0) - (S.threads[a].updated || 0));
    if (!ids.length) return { title: "Messages", html: `<div class="ts-page"><div class="un-pageheader"><div class="un-pageheader-main"><h1>Messages</h1></div></div><div class="un-card un-card--flat"><div class="un-empty"><span class="un-tile un-tile--xl un-tile--subtle">${I("message", 28)}</span><h3>No conversations yet</h3><p>Open an importer's profile and send a message. Replies show up here.</p><a class="un-btn un-btn--primary" href="#/importers">Browse importers</a></div></div></div>` };
    const cur = ids.includes(q.get("t")) ? q.get("t") : ids[0];
    const i = IMP(cur), t = S.threads[cur];
    if (t.unread) { t.unread = false; save(); }
    return {
      title: "Messages",
      html: `<div class="ts-page"><div class="un-pageheader"><div class="un-pageheader-main"><h1>Messages</h1></div></div>
      <div class="ts-inbox"><div class="ts-threads">${ids.map((id) => { const x = IMP(id), th = S.threads[id], last = th.msgs.filter((m) => m.from !== "sys").slice(-1)[0]; return `<button data-act="thread" data-id="${id}" aria-current="${id === cur}"><b>${esc(x.name)}</b>${th.unread ? " " + loz("New", "new") : ""}<span>${last ? (last.from === "me" ? "You: " : "") + esc(last.text.slice(0, 80)) : ""}</span></button>`; }).join("")}</div>
      <div class="ts-convo"><div class="ts-convo-head"><div class="un-avatar-item"><span class="un-avatar un-avatar--square">${initials(i.name)}</span><div class="un-stack" style="gap:0"><b>${esc(i.contact.name)}</b><span class="ts-subtlest">${esc(i.contact.role)} · ${esc(i.name)}, ${C(i.cc).flag} ${esc(i.city)}</span></div></div><div class="un-row"><a class="un-btn un-btn--subtle" href="#/importer/${i.id}">Profile</a></div></div>
      <div class="ts-convo-body" id="convo">${t.msgs.map((m) => m.from === "sys" ? `<span class="ts-sys${m.payId ? " ts-sys--pay" : ""}">${I(m.payId ? "wallet" : "check", 12)} ${esc(m.text)}${m.payId && S.payments.some((x) => x.id === m.payId) ? ` <button type="button" class="un-btn un-btn--link un-btn--compact" data-act="showpay" data-id="${esc(m.payId)}">View</button>` : ""}</span>` : `<div class="ts-bubble${m.from === "me" ? " ts-bubble--me" : ""}">${m.subject ? `<b>${esc(m.subject)}</b>\n\n` : ""}${esc(m.text)}${m.attach ? `\n\n📎 Company profile.pdf, Catalogue.pdf` : ""}<small>${when(m.at)}${m.auto ? " · auto-reply (sandbox)" : ""}</small></div>`).join("")}</div>
      <div class="ts-convo-tools"><button type="button" class="un-btn un-btn--default un-btn--compact" data-act="quote">${I("file", 14)}Send a quote</button><button type="button" class="un-btn un-btn--default un-btn--compact" data-act="pay">${I("wallet", 14)}Request payment</button></div>
      <form class="ts-convo-foot" id="reply"><div class="un-input"><input id="reply-in" placeholder="Write a reply" aria-label="Reply"></div><button class="un-btn un-btn--primary">${I("send")}Send</button></form></div></div></div>`,
      mount() {
        const cv = $("#convo"); cv.scrollTop = cv.scrollHeight;
        acts.thread = (el) => go(hashFor("inbox", { t: el.dataset.id }));
        acts.pay = () => openPayment({ impId: i.id });
        acts.quote = () => openContact(i, null, "rfq");
        acts.showpay = (el) => openPayDetail(el.dataset.id);
        $("#reply").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#reply-in").value.trim(); if (!v) return; sendMessage(i, v, null, false); render(); });
      },
    };
  }

  // ---------------------------------------------------------------- payments
  const payLoz = (p) => ({ awaiting: loz("Awaiting payment", "moved"), paid: loz("Paid", "success"), cancelled: loz("Cancelled", "removed"), lc: loz("LC requested", "inprogress") }[p.status]);
  const toUSD = (amt, cur) => amt * (T.FX[cur] / T.FX.USD);

  function openPayment({ impId } = {}) {
    const imp0 = impId ? IMP(impId) : null;
    const pickable = D.IMPORTERS.slice().sort((a, b) => a.name.localeCompare(b.name));
    const st = { step: 0, impId: impId || pickable[0].id, method: imp0 ? (imp0.pay === "Advance" ? "Advance" : imp0.pay) : "LC", pid: null, currency: "USD", amount: 0, incoterm: "CIF", advance: 30, invoice: "PI-" + new Date().getFullYear() + "-" + String(100 + S.payments.length + 1).padStart(4, "0"), due: "" };
    const setDefaults = () => {
      const i = IMP(st.impId);
      const mine = i.products.filter((p) => S.products.includes(p));
      st.pid = (mine[0] || i.products[0]);
      st.amount = Math.round(T.marketPrice(st.pid, i.cc) * 18000);
      st.currency = { GB: "GBP", DE: "EUR", NL: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", AE: "AED" }[i.cc] || "USD";
      if (st.currency !== "USD") st.amount = Math.round((st.amount * T.FX.USD) / T.FX[st.currency]);
    };
    setDefaults();
    const quote = () => {
      const m = T.PAY[st.method];
      const fee = st.amount * m.fee + m.flat * (T.FX.USD / T.FX[st.currency]);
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
          body: tracker + `<div class="un-stack-lg">${impId ? `<div class="un-avatar-item"><span class="un-avatar un-avatar--s un-avatar--square">${initials(i.name)}</span><span><b>${esc(i.name)}</b> · ${C(i.cc).flag} ${esc(C(i.cc).name)} · prefers ${esc({ LC: "Letter of Credit", Advance: "advance by wire", Escrow: "escrow" }[i.pay])}</span></div>` : select({ id: "p-imp", label: "Importer", options: pickable.map((x) => [x.id, `${x.name} (${C(x.cc).name})`]), value: st.impId, attrs: 'data-p="imp"' })}
            <div class="ts-methods" role="radiogroup" aria-label="Payment method">${Object.entries(T.PAY).map(([k, m]) => `<button class="ts-method" role="radio" aria-checked="${st.method === k}" data-m="${k}"><span class="un-tile un-tile--s un-tile--subtle">${I(m.icon, 14)}</span><span><b>${esc(m.name)}${k === i.pay ? " · buyer's choice" : ""}</b><small>${esc(m.desc)}</small><br><small>Fee about ${(m.fee * 100).toFixed(m.fee < 0.01 ? 2 : 1)}%${m.flat ? " + $" + m.flat : ""} · ${esc(m.days)}</small></span></button>`).join("")}</div>
            ${!i.verified && (st.method === "Link" || st.method === "Advance") ? `<div class="un-section-msg un-section-msg--warning">${I("warning", 24)}<div class="un-section-msg-body"><h4>Unverified buyer</h4><p>For a first order with an unverified buyer, a Letter of Credit or escrow protects you better.</p></div></div>` : ""}</div>`,
          foot: `<button class="un-btn un-btn--subtle" data-close>Cancel</button><button class="un-btn un-btn--primary" data-p="next">Continue${I("arrow-right")}</button>`,
        };
        if (st.step === 1) return {
          body: tracker + `<div class="ts-form-grid">
            ${select({ id: "p-pid", label: "Product", options: i.products.map((p) => [p, P(p).name]), value: st.pid, attrs: 'data-p="pid"' })}
            ${field({ id: "p-inv", label: "Proforma invoice number", value: st.invoice })}
            ${select({ id: "p-cur", label: "Invoice currency", options: Object.keys(T.FX).map((k) => [k, k]), value: st.currency, attrs: 'data-p="f"' })}
            ${field({ id: "p-amt", label: "Invoice amount", type: "number", value: st.amount, help: `About one 20ft container at the ${C(i.cc).name} market price`, attrs: 'data-p="f" min="1" step="1"' })}
            ${select({ id: "p-inco", label: `Incoterm ${tip("incoterms")}`, options: [["FOB", "FOB: buyer arranges freight"], ["CFR", "CFR: you pay freight"], ["CIF", "CIF: you pay freight and insurance"], ["DAP", "DAP: delivered to buyer"]], value: st.incoterm, attrs: 'data-p="f"' })}
            ${st.method === "Advance" ? `<div class="un-field"><label class="un-label" for="p-adv">Advance: <span id="adv-v">${st.advance}%</span></label><input id="p-adv" type="range" min="10" max="100" step="5" value="${st.advance}" data-p="f" style="width:100%;accent-color:var(--ds-background-brand-bold)"></div>` : `<div class="un-field"><span class="un-label">Settlement account</span><div class="un-input un-input--disabled"><input value="${esc(S.form.bank)} · AD ${esc(S.form.adcode)}" disabled aria-label="Settlement account"></div></div>`}
            <div class="ts-span-2 un-card un-card--sunken" style="padding:12px 16px"><span class="ts-muted" id="p-terms">${esc(termsText())}</span></div></div>`,
          foot: `<button class="un-btn un-btn--subtle" data-p="back">${I("arrow-left")}Back</button><button class="un-btn un-btn--primary" data-p="next">Review${I("arrow-right")}</button>`,
        };
        const qd = quote();
        return {
          body: tracker + `<div class="un-stack-lg"><dl class="ts-kv"><dt>Importer</dt><dd>${esc(i.name)}, ${esc(C(i.cc).name)}</dd><dt>Method</dt><dd>${esc(qd.m.name)}</dd><dt>Invoice</dt><dd>${esc(st.invoice)} · ${esc(P(st.pid).name)} · ${esc(st.incoterm)}</dd><dt>Terms</dt><dd>${esc(termsText())}</dd></dl>
          <div class="un-card un-card--sunken"><div class="ts-bars">
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>Invoice amount</span><span><b>${money(st.amount, st.currency)}</b></span></div>
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>Estimated fees</span><span>−${money(qd.fee.toFixed(2), st.currency)}</span></div>
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>You receive</span><span><b>${money(qd.net.toFixed(2), st.currency)}</b></span></div>
            <div class="ts-bar-row" style="grid-template-columns:minmax(0,1fr) auto"><span>In rupees (sample rate ₹${T.FX[st.currency]} per ${st.currency})</span><span><b>${inr(qd.inr)}</b></span></div>
          </div></div>
          <div class="un-section-msg">${I("info", 24)}<div class="un-section-msg-body"><h4>Compliance handled</h4><p>Proceeds settle into your AD bank account under your IEC, and the e-BRC ${tip("ebrc")} is generated when the money arrives. Remember the RBI time limit for getting paid ${tip("realisation")}.</p></div></div>
          <span class="ts-subtlest">Sandbox mode: no money moves and no request is sent to the importer.</span></div>`,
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
        const pidSel = $("[data-p=pid]", el); pidSel && pidSel.addEventListener("change", () => { read(); st.pid = pidSel.value; const cur = st.currency; st.amount = Math.round((T.marketPrice(st.pid, IMP(st.impId).cc) * 18000 * T.FX.USD) / T.FX[cur]); api.update(); });
        el.querySelectorAll("[data-p=next]").forEach((b) => b.addEventListener("click", () => { read(); if (st.step === 1 && !(st.amount > 0)) { $("#p-amt", el).focus(); return; } st.step++; api.update(); }));
        el.querySelectorAll("[data-p=back]").forEach((b) => b.addEventListener("click", () => { read(); st.step--; api.update(); }));
        const cr = $("[data-p=create]", el);
        cr && cr.addEventListener("click", () => {
          const id = "PR-" + String(Date.now()).slice(-6);
          const rec = { id, impId: st.impId, method: st.method, pid: st.pid, currency: st.currency, amount: st.amount, incoterm: st.incoterm, advance: st.advance, invoice: st.invoice, terms: termsText(), status: st.method === "LC" ? "lc" : "awaiting", created: Date.now(), link: `https://pay.tradesetu.example/sandbox/${id.toLowerCase()}`, events: [{ t: "Created", at: Date.now() }, { t: st.method === "LC" ? "LC application sent to importer's bank" : "Payment request sent to importer", at: Date.now() }] };
          S.payments.unshift(rec);
          logToThread(st.impId, `${st.method === "LC" ? "LC request" : "Payment request"} ${id} sent: ${money(st.amount, st.currency)} by ${T.PAY[st.method].name}`, id);
          save();
          api.close();
          toast(st.method === "LC" ? "LC request sent" : "Payment request created");
          const pth = parse().path[0];
          if (pth === "payments" || pth === "importer" || pth === "inbox" || pth === "") render();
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
          <dl class="ts-kv"><dt>Importer</dt><dd>${esc(i.name)}, ${C(i.cc).flag} ${esc(C(i.cc).name)}</dd><dt>Invoice</dt><dd>${esc(p.invoice)} · ${esc(P(p.pid).name)} · ${esc(p.incoterm)}</dd><dt>Terms</dt><dd>${esc(p.terms)}</dd><dt>Settles to</dt><dd>${esc(S.form.bank)} · AD ${esc(S.form.adcode)}</dd></dl>
          ${p.method !== "LC" ? `<div class="un-stack" style="gap:4px"><span class="un-label">Payment link for the importer</span><div class="ts-paylink"><code>${esc(p.link)}</code><button class="un-btn un-btn--subtle un-btn--compact" data-x="copy">${I("copy", 14)}Copy</button></div></div>` : ""}
          <div class="un-stack" style="gap:4px"><span class="un-label">Activity</span><ul class="ts-checks">${p.events.map((e) => `<li data-s="ok"><span class="ts-check-ic">${I("check", 16)}</span><div><b>${esc(e.t)}</b><small>${when(e.at)}</small></div></li>`).join("")}</ul></div>
          <span class="ts-subtlest">Sandbox: use the button below to simulate the importer paying.</span></div>`,
        foot: p.status === "awaiting" || p.status === "lc" ? `<button class="un-btn un-btn--subtle" data-x="cancel">Cancel request</button><button class="un-btn un-btn--primary" data-x="paid">${I("check")}${p.status === "lc" ? "Simulate LC opened and paid" : "Simulate payment received"}</button>` : `<button class="un-btn un-btn--default" data-close>Close</button>`,
      }),
      wire(el, api) {
        const c = $("[data-x=copy]", el); c && c.addEventListener("click", () => { (navigator.clipboard ? navigator.clipboard.writeText(p.link) : Promise.reject()).then(() => toast("Link copied"), () => toast("Copy failed. Select the link and copy it.", "warning")); });
        const pd = $("[data-x=paid]", el); pd && pd.addEventListener("click", () => {
          const now = Date.now();
          if (p.status === "lc") p.events.push({ t: "LC opened by importer's bank", at: now }, { t: "Documents presented and accepted", at: now });
          p.events.push({ t: `Received ${money(p.amount, p.currency)} in ${S.form.bank}`, at: now }, { t: "e-BRC generated (sandbox)", at: now });
          p.status = "paid"; logToThread(p.impId, `${p.id} paid: ${money(p.amount, p.currency)} received in ${S.form.bank}`, p.id); save(); api.update(); toast("Payment received");
          const pth = parse().path[0]; if (["payments", "importer", "inbox", ""].includes(pth)) render();
        });
        const refresh = () => { const pth = parse().path[0]; if (["payments", "importer", "inbox", ""].includes(pth)) render(); };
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

  function payments() {
    const list = S.payments;
    const sum = (st) => list.filter((p) => st.includes(p.status)).reduce((s, p) => s + toUSD(p.amount, p.currency), 0);
    const recvINR = list.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount * (1 - T.PAY[p.method].fee) * T.FX[p.currency], 0);
    return {
      title: "Payments",
      html: `<div class="ts-page"><div class="un-pageheader"><div class="un-pageheader-main"><div class="un-stack" style="gap:4px"><h1>Payments</h1><span class="ts-muted">Letters of Credit, wire advances, escrow and payment links, all settling into your AD bank account.</span></div><button class="un-btn un-btn--primary" data-act="new">${I("plus")}New payment request</button></div></div>
      <div class="ts-cols ts-cols-3">
        <div class="un-card"><div class="un-kpi-label">Awaiting</div><div class="un-kpi-value">${usd(sum(["awaiting", "lc"]))}</div><span class="ts-subtlest">${list.filter((p) => ["awaiting", "lc"].includes(p.status)).length} open requests (USD equivalent)</span></div>
        <div class="un-card"><div class="un-kpi-label">Received</div><div class="un-kpi-value">${usd(sum(["paid"]))}</div><span class="ts-subtlest">${list.filter((p) => p.status === "paid").length} paid</span></div>
        <div class="un-card"><div class="un-kpi-label">Credited in rupees</div><div class="un-kpi-value">${inr(recvINR)}</div><span class="ts-subtlest">after fees, at sample rates</span></div>
      </div>
      ${list.length ? `<div class="un-card"><div class="ts-table-wrap"><table class="un-table"><thead><tr><th>Request</th><th>Importer</th><th>Method</th><th class="un-num">Amount</th><th>Status</th><th>Created</th></tr></thead><tbody>
        ${list.map((p) => { const i = IMP(p.impId); return `<tr data-act="open" data-id="${p.id}"><td><button type="button" class="ts-rowlink" aria-label="Open payment request ${esc(p.id)}"><b>${esc(p.id)}</b></button><br><span class="ts-subtlest">${esc(p.invoice)}</span></td><td>${C(i.cc).flag} ${esc(i.name)}</td><td>${esc(T.PAY[p.method].name)}</td><td class="un-num">${money(p.amount, p.currency)}</td><td>${payLoz(p)}</td><td class="ts-subtlest ts-nowrap">${when(p.created)}</td></tr>`; }).join("")}
      </tbody></table></div></div>` : `<div class="un-card un-card--flat"><div class="un-empty"><span class="un-tile un-tile--xl un-tile--subtle">${I("wallet", 28)}</span><h3>No payment requests yet</h3><p>Set up how an importer pays you: Letter of Credit, advance by wire, escrow or a payment link.</p><button class="un-btn un-btn--primary" data-act="new">${I("plus")}New payment request</button></div></div>`}
      </div>`,
      mount() { acts.new = () => openPayment(); acts.open = (el) => openPayDetail(el.dataset.id); },
    };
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
  // Header search: grouped suggestions (combobox + listbox). Enter with nothing highlighted searches importers, as before.
  const sIn = $("#global-search"), sList = $("#search-list");
  let sItems = [], sActive = -1;
  function suggest(raw) {
    const t = raw.trim().toLowerCase();
    if (t.length < 2) return [];
    const has = (x) => String(x).toLowerCase().includes(t), out = [];
    const first = (f) => (a, b) => String(f(b)).toLowerCase().startsWith(t) - String(f(a)).toLowerCase().startsWith(t); // prefix matches first
    [...NAV, ["terms", "book", "Trade terms"]].filter(([, , l]) => has(l)).slice(0, 2).forEach(([pth, ic, l]) => out.push({ g: "Pages", ic, label: l, href: "#/" + pth }));
    D.PRODUCTS.filter((x) => has(x.name) || x.hs.includes(t)).slice(0, 3).forEach((x) => out.push({ g: "Products", ic: "globe", label: `Markets for ${x.name}`, sub: `HS ${x.hs}`, href: hashFor("markets", { p: x.id }) }));
    Object.entries(D.COUNTRIES).filter(([, c]) => has(c.name)).sort(first(([, c]) => c.name)).slice(0, 2).forEach(([cc, c]) => {
      const pid = myProducts().find((id) => T.market(id, cc));
      if (pid) out.push({ g: "Markets", ic: "route", label: `Route to ${c.name}`, sub: `${P(pid).name}`, href: hashFor("routes", { p: pid, cc }) });
      out.push({ g: "Markets", ic: "users", label: `Importers in ${c.name}`, href: hashFor("importers", { view: S.impView || "grid", cc }) });
    });
    D.IMPORTERS.filter((i) => has(i.name) || has(i.city)).sort(first((i) => i.name)).slice(0, 4).forEach((i) => out.push({ g: "Importers", ic: "users", label: i.name, sub: `${i.city}, ${C(i.cc).name}`, href: "#/importer/" + i.id }));
    Object.entries(G).filter(([, g]) => has(g.t) || has(g.full)).slice(0, 2).forEach(([k, g]) => out.push({ g: "Trade terms", ic: "help", label: g.t, sub: g.full, term: k }));
    out.push({ g: "", ic: "search", label: `Search importers for “${raw.trim()}”`, href: hashFor("importers", { view: S.impView || "grid", q: raw.trim() }) });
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
      go(hashFor("importers", v ? { view: S.impView || "grid", q: v } : { view: S.impView || "grid" }));
      return;
    }
    if (e.key === "Escape") {
      if (!sList.hidden) { hideSuggest(); return; } // first Esc closes the list, second leaves search
      closeSearch(); sIn.blur(); if (getComputedStyle(sbtn).display !== "none") sbtn.focus();
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $("#global-search").focus(); } });
  window.addEventListener("hashchange", render);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#i-filters.is-open") && !$("#overlay-root").children.length) { const b = $("[data-act=sheetclose]"); b && b.click(); } });
  // Stacked tables on phones: give every cell its column name as a label.
  new MutationObserver(() => {
    $$(".ts-stack").forEach((t) => {
      const heads = $$("thead th", t).map((th) => th.textContent.trim());
      $$("tbody td:not([data-l])", t).forEach((td) => { td.dataset.l = heads[td.cellIndex] || ""; });
    });
  }).observe(view, { childList: true, subtree: true });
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
  function forgetLocal() { S = Object.assign(blank(), { theme: S.theme }); tried = {}; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} applyTheme(); render(); }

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
