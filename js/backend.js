// TradeSetu backend: Supabase sign-in, sync of the app state to Postgres, server-side verification and
// licence document storage. Without js/config.js values the app runs as a guest and this file does nothing.
(function () {
  "use strict";
  const cfg = window.TS_CONFIG || {};
  const enabled = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = enabled
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" } })
    : null;
  const BUCKET = "licence-docs";

  let user = null;
  const statusFns = [];
  const setStatus = (s, err) => statusFns.forEach((fn) => fn(s, err));

  // ---------------------------------------------------------------- mapping between app state and rows
  const iso = (t) => new Date(t || Date.now()).toISOString();
  const ms = (t) => (t ? new Date(t).getTime() : Date.now());
  const nul = (v) => (v === undefined || v === "" ? null : v);
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));

  function toRows(S, uid) {
    const f = S.form || {};
    const exporter = {
      user_id: uid, company: nul(f.company), pan: nul(f.pan), iec: nul(f.iec), gstin: nul(f.gstin), email: nul(f.email), phone: nul(f.phone),
      dispatch: nul(f.dispatch), address: nul(f.address), epc: nul(f.epc), rcmc_no: nul(f.rcmcNo), rcmc_valid: nul(f.rcmcValid), bank: nul(f.bank), adcode: nul(f.adcode),
      products: S.products || [], docs: S.docs || {}, step: Math.min(Math.max(S.step || 0, 0), 3),
    };
    const prefs = {
      user_id: uid, theme: S.theme || null, lang: S.lang || "en", imp_view: S.impView || "grid", money: S.money || { cur: "INR", unit: "ship" },
      shortlist: S.shortlist || [], market_shortlist: S.mshort || [], scenarios: S.scenarios || [],
    };
    const threads = [], messages = [];
    Object.entries(S.threads || {}).forEach(([imp, t]) => {
      const msgs = t.msgs || [];
      threads.push({ user_id: uid, importer_id: imp, unread: !!t.unread, updated_at: iso(t.updated || (msgs.length ? msgs[msgs.length - 1].at : 0)) });
      msgs.forEach((m) => {
        if (!m.id) m.id = uuid(); // older local messages had no id
        messages.push({ id: m.id, user_id: uid, importer_id: imp, sender: m.from, subject: m.subject || null, body: m.text || "", attach: !!m.attach, auto_reply: !!m.auto, pay_id: m.payId || null, sent_at: iso(m.at) });
      });
    });
    const payments = (S.payments || []).map((p) => ({
      id: p.id, user_id: uid, importer_id: p.impId, method: p.method, product_id: p.pid || null, currency: p.currency, amount: Number(p.amount),
      incoterm: p.incoterm || null, advance: p.advance ?? null, invoice: p.invoice || null, terms: p.terms || null, status: p.status, link: p.link || null,
      events: p.events || [], created_at: iso(p.created),
    }));
    return { exporter, prefs, threads, messages, payments };
  }

  function fromRows({ exporter: e, prefs: p, threads, messages, payments }) {
    const out = {};
    if (e) {
      out.form = {};
      [["company"], ["pan"], ["iec"], ["gstin"], ["email"], ["phone"], ["dispatch"], ["address"], ["epc"], ["rcmcNo", "rcmc_no"], ["rcmcValid", "rcmc_valid"], ["bank"], ["adcode"]]
        .forEach(([k, col]) => { const v = e[col || k]; if (v != null) out.form[k] = v; });
      out.products = e.products || [];
      out.docs = e.docs || {};
      out.step = e.step || 0;
      out.status = e.status === "listed" ? "listed" : e.status === "failed" ? "failed" : (e.step > 0 || e.company ? "draft" : "new");
      out.exporterId = e.status === "listed" ? e.exporter_id : null;
      out.verifiedAt = e.verified_at ? ms(e.verified_at) : null;
    }
    if (p) {
      Object.assign(out, { theme: p.theme, lang: p.lang, impView: p.imp_view, money: p.money, shortlist: p.shortlist || [], mshort: p.market_shortlist || [], scenarios: p.scenarios || [] });
    }
    out.threads = {};
    (threads || []).forEach((t) => { out.threads[t.importer_id] = { msgs: [], unread: t.unread, updated: ms(t.updated_at) }; });
    (messages || []).sort((a, b) => ms(a.sent_at) - ms(b.sent_at)).forEach((m) => {
      const t = out.threads[m.importer_id] || (out.threads[m.importer_id] = { msgs: [], unread: false });
      const msg = { id: m.id, from: m.sender, text: m.body, at: ms(m.sent_at) };
      if (m.subject) msg.subject = m.subject;
      if (m.attach) msg.attach = true;
      if (m.auto_reply) msg.auto = true;
      if (m.pay_id) msg.payId = m.pay_id;
      t.msgs.push(msg);
    });
    out.payments = (payments || []).sort((a, b) => ms(b.created_at) - ms(a.created_at)).map((r) => ({
      id: r.id, impId: r.importer_id, method: r.method, pid: r.product_id, currency: r.currency, amount: Number(r.amount), incoterm: r.incoterm,
      advance: r.advance == null ? r.advance : Number(r.advance), invoice: r.invoice, terms: r.terms, status: r.status, link: r.link, events: r.events || [], created: ms(r.created_at),
    }));
    return out;
  }

  // ---------------------------------------------------------------- sync
  // `last` holds what the server has, so each save sends only changed rows and deletes removed ones.
  const emptyLast = () => ({ exporter: null, prefs: null, threads: new Map(), messages: new Map(), payments: new Map() });
  let last = emptyLast();
  const keyOf = { threads: (r) => r.importer_id, messages: (r) => r.id, payments: (r) => r.id };
  const remember = (rows) => {
    last = emptyLast();
    last.exporter = rows.exporter ? JSON.stringify(rows.exporter) : null;
    last.prefs = rows.prefs ? JSON.stringify(rows.prefs) : null;
    ["threads", "messages", "payments"].forEach((k) => rows[k].forEach((r) => last[k].set(keyOf[k](r), JSON.stringify(r))));
  };

  async function pull() {
    const uid = user.id;
    const [e, p, t, m, pay] = await Promise.all([
      sb.from("exporters").select("*").eq("user_id", uid).maybeSingle(),
      sb.from("preferences").select("*").eq("user_id", uid).maybeSingle(),
      sb.from("threads").select("*").eq("user_id", uid),
      sb.from("messages").select("*").eq("user_id", uid).order("sent_at"),
      sb.from("payment_requests").select("*").eq("user_id", uid),
    ]);
    const err = [e, p, t, m, pay].find((r) => r.error);
    if (err) throw err.error;
    const empty = !e.data && !p.data && !t.data.length && !pay.data.length;
    if (empty) return null;
    const state = fromRows({ exporter: e.data, prefs: p.data, threads: t.data, messages: m.data, payments: pay.data });
    return state;
  }

  let timer = null, pending = null, running = null;
  function queue(S) {
    if (!user) return;
    pending = S;
    clearTimeout(timer);
    timer = setTimeout(flush, 700);
  }
  async function flush() {
    clearTimeout(timer);
    if (!user || !pending) return running;
    if (running) { await running; return flush(); }
    const S = pending; pending = null;
    running = pushNow(S).finally(() => { running = null; });
    return running;
  }
  async function pushNow(S) {
    const rows = toRows(S, user.id);
    const done = [];
    const run = async (label, q, onOk) => { const { error } = await q; if (error) throw Object.assign(error, { where: label }); onOk && onOk(); done.push(label); };
    setStatus("saving");
    try {
      const ex = JSON.stringify(rows.exporter);
      if (ex !== last.exporter) await run("exporter", sb.from("exporters").upsert(rows.exporter, { onConflict: "user_id" }), () => { last.exporter = ex; });
      const pr = JSON.stringify(rows.prefs);
      if (pr !== last.prefs) await run("preferences", sb.from("preferences").upsert(rows.prefs, { onConflict: "user_id" }), () => { last.prefs = pr; });
      // Threads before their messages (foreign key); deletions last.
      for (const [k, table, conflict] of [["threads", "threads", "user_id,importer_id"], ["messages", "messages", "id"], ["payments", "payment_requests", "user_id,id"]]) {
        const changed = rows[k].filter((r) => last[k].get(keyOf[k](r)) !== JSON.stringify(r));
        if (changed.length) await run(k, sb.from(table).upsert(changed, { onConflict: conflict }), () => changed.forEach((r) => last[k].set(keyOf[k](r), JSON.stringify(r))));
      }
      for (const [k, table, col] of [["messages", "messages", "id"], ["payments", "payment_requests", "id"], ["threads", "threads", "importer_id"]]) {
        const keep = new Set(rows[k].map(keyOf[k]));
        const gone = [...last[k].keys()].filter((id) => !keep.has(id));
        if (gone.length) await run(k + " delete", sb.from(table).delete().eq("user_id", user.id).in(col, gone), () => gone.forEach((id) => last[k].delete(id)));
      }
      setStatus("saved");
    } catch (err) {
      pending = pending || S; // try again with the next change, or on the next flush
      setStatus("error", err);
    }
  }

  // ---------------------------------------------------------------- documents
  const safeName = (n) => n.normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(-120) || "file";
  async function removeFolder(prefix) {
    const { data, error } = await sb.storage.from(BUCKET).list(prefix, { limit: 100 });
    if (error) throw error;
    const files = (data || []).filter((o) => o.id).map((o) => prefix + "/" + o.name);
    if (files.length) { const r = await sb.storage.from(BUCKET).remove(files); if (r.error) throw r.error; }
  }
  async function uploadDoc(key, file) {
    if (file.size > 10 * 1024 * 1024) throw new Error("Files can be up to 10 MB.");
    const folder = `${user.id}/${key}`;
    await removeFolder(folder); // one file per document
    const path = `${folder}/${safeName(file.name)}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || "application/octet-stream", upsert: true });
    if (error) throw error;
    return { name: file.name, size: file.size, path };
  }
  async function openDoc(path) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 60);
    if (error) throw error;
    return data.signedUrl;
  }

  // ---------------------------------------------------------------- verification and account
  async function verify() {
    await flush(); // the server checks what is saved, so save first
    if (pending) await flush();
    const { data, error } = await sb.rpc("verify_exporter");
    if (error) throw error;
    const { data: e, error: e2 } = await sb.from("exporters").select("status, exporter_id, verified_at").eq("user_id", user.id).single();
    if (e2) throw e2;
    return { checks: data, status: e.status, exporterId: e.exporter_id, verifiedAt: e.verified_at ? ms(e.verified_at) : null };
  }

  async function resetAll() {
    await flush();
    const { data: dirs } = await sb.storage.from(BUCKET).list(user.id, { limit: 100 });
    for (const d of dirs || []) await removeFolder(`${user.id}/${d.name}`);
    const { error } = await sb.rpc("reset_my_data");
    if (error) throw error;
    last = emptyLast();
  }

  async function signIn(email) {
    const redirect = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
    if (error) throw error;
  }
  async function signOut() {
    await flush().catch(() => {});
    await sb.auth.signOut();
    user = null; last = emptyLast();
  }

  // Resolves once the session (including one arriving from a magic link) is known.
  async function init(onChange) {
    if (!enabled) return null;
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    sb.auth.onAuthStateChange((evt, session) => {
      const next = session ? session.user : null;
      if ((next && next.id) === (user && user.id)) { user = next; return; }
      user = next; last = emptyLast();
      onChange && onChange(evt, user);
    });
    window.addEventListener("pagehide", () => { flush(); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    return user;
  }

  window.TSB = {
    enabled,
    get user() { return user; },
    init, signIn, signOut, pull, queue, flush, verify, uploadDoc, openDoc, resetAll,
    remember: (S) => remember(toRows(S, user.id)),
    onStatus: (fn) => statusFns.push(fn),
    _map: { toRows, fromRows }, // exposed for tests
  };
})();
