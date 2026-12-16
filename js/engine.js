// TradeSetu engine: route costing, market scoring and licence validation.
// The cost model is deliberately simple and transparent so each number can be explained.
(function () {
  const D = window.TS_DATA;
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  function haversine(a, b) {
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const product = (id) => D.PRODUCTS.find((p) => p.id === id);
  const market = (pid, cc) => { const r = (D.MARKETS[pid] || []).find((m) => m[0] === cc); return r && { cc: r[0], demand: r[1], growth: r[2], tariff: r[3], share: r[4], pf: r[5] }; };
  const marketPrice = (pid, cc) => { const p = product(pid), m = market(pid, cc); return +(p.base * (m ? m.pf : 1)).toFixed(2); };

  // Assumptions, in USD. Shown to the user on the route planner so nothing is a black box.
  const A = {
    containerKg: 18000,          // payload per 20ft container
    seaBase: 350, seaPerKm: 0.13, // ocean freight per container
    reefer: 1.9,                 // multiplier for temperature-controlled cargo
    truckPerKm: 0.75,            // inland haulage per container-km
    portPerBox: 420, docs: 180,  // terminal handling, CHA, customs, documents
    airBase: 1.4, airPerKm: 0.00022, airHandling: 0.12, airTruckPerKgKm: 0.00005,
    insSea: 0.0035, insAir: 0.0025,
    finance: 0.1,                // cost of working capital per year
    transshipDays: 2,
  };

  function routes({ pid, cc, qty, price, cost, dispatch, from: fromId }) {
    const p = product(pid), c = D.COUNTRIES[cc], from = D.DISPATCH.find((d) => d.id === (dispatch || fromId)) || D.DISPATCH[1];
    const revenue = qty * price, goods = qty * cost;
    const out = [];
    const boxes = Math.max(1, Math.ceil(qty / A.containerKg));
    const reefer = pid === "shrimp" ? A.reefer : 1;

    D.PORTS.forEach((port) => {
      const inlandKm = Math.max(25, haversine(from, port) * 1.25);
      const seaKm = Math.max(800, c.seaKm + port.seaAdj[c.dir]);
      const transship = port.coast !== c.dir && c.dir === "west" ? A.transshipDays : 0;
      const inland = boxes * inlandKm * A.truckPerKm;
      const freight = boxes * (A.seaBase + seaKm * A.seaPerKm) * reefer;
      const portc = boxes * A.portPerBox + A.docs;
      const ins = revenue * A.insSea;
      const days = Math.round(inlandKm / 450 + 2 + seaKm / 620 + port.extraDays + transship);
      out.push(finish({ id: "sea-" + port.id, mode: "sea", gateway: port, km: seaKm, inlandKm, days, inland, freight, portc, ins, transship }));
    });
    D.AIRPORTS.forEach((ap) => {
      const inlandKm = Math.max(25, haversine(from, ap) * 1.25);
      const airKm = haversine(ap, c) * 1.1;
      const inland = qty * inlandKm * A.airTruckPerKgKm;
      const freight = qty * (A.airBase + airKm * A.airPerKm);
      const portc = qty * A.airHandling + A.docs;
      const ins = revenue * A.insAir;
      const days = Math.max(2, Math.round(inlandKm / 500 + 2.5 + airKm / 9000));
      out.push(finish({ id: "air-" + ap.id, mode: "air", gateway: ap, km: airKm, inlandKm, days, inland, freight, portc, ins, transship: 0, notSuited: !p.air }));
    });

    function finish(r) {
      const fob = revenue - r.freight - r.ins;
      r.finance = (goods + r.inland + r.portc) * A.finance * (r.days / 365);
      r.incentive = fob * (p.incentive / 100);
      r.revenue = revenue; r.goods = goods;
      r.cost = goods + r.inland + r.freight + r.portc + r.ins + r.finance;
      r.profit = revenue - r.cost + r.incentive;
      r.margin = revenue ? (r.profit / revenue) * 100 : 0;
      r.perKg = r.profit / qty;
      r.dest = c.port; r.cc = cc;
      return r;
    }
    return out;
  }

  function bestRoute(opts, by = "profit") {
    const list = routes(opts).filter((r) => !r.notSuited);
    if (by === "fast") return list.sort((a, b) => a.days - b.days || b.profit - a.profit)[0];
    if (by === "balanced") return list.sort((a, b) => b.profit / Math.sqrt(b.days) - a.profit / Math.sqrt(a.days))[0];
    return list.sort((a, b) => b.profit - a.profit)[0];
  }

  // Opportunity score: demand, growth, market access, and the margin of the best route.
  function rankMarkets(pid, dispatch = "mumbai") {
    const p = product(pid);
    const rows = (D.MARKETS[pid] || []).map((r) => {
      const m = market(pid, r[0]), c = D.COUNTRIES[r[0]];
      const price = marketPrice(pid, r[0]);
      const best = bestRoute({ pid, cc: r[0], qty: 18000, price, cost: p.cost, dispatch });
      return { ...m, country: c, price, best };
    });
    const maxD = Math.max(...rows.map((r) => Math.log10(r.demand)));
    const minD = Math.min(...rows.map((r) => Math.log10(r.demand)));
    rows.forEach((r) => {
      const demand = maxD === minD ? 1 : (Math.log10(r.demand) - minD) / (maxD - minD);
      const growth = Math.min(1, Math.max(0, r.growth / 12));
      const access = Math.max(0, 1 - r.tariff / 25) * (r.country.fta ? 1 : 0.9);
      const margin = Math.min(1, Math.max(0, r.best.margin / 30));
      r.parts = { demand, growth, access, margin };
      r.score = Math.round(100 * (0.32 * demand + 0.22 * growth + 0.2 * access + 0.26 * margin));
    });
    return rows.sort((a, b) => b.score - a.score);
  }

  // ---------------------------------------------------------------- licence validation
  const GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function gstChecksum(first14) {
    let sum = 0;
    for (let i = 0; i < 14; i++) {
      const v = GST_CHARS.indexOf(first14[i]) * (i % 2 ? 2 : 1);
      sum += Math.floor(v / 36) + (v % 36);
    }
    return GST_CHARS[(36 - (sum % 36)) % 36];
  }
  const V = {
    pan: (s) => /^[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]$/.test(s),
    iec: (s, pan) => /^[A-Z0-9]{10}$/.test(s) && (!pan || s === pan),
    gstin: (s, pan) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s) && gstChecksum(s.slice(0, 14)) === s[14] && (!pan || s.slice(2, 12) === pan) && !!D.STATES[s.slice(0, 2)],
    adcode: (s) => /^\d{14}$/.test(s),
    email: (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s),
    phone: (s) => /^(\+91[\s-]?)?[6-9]\d{9}$/.test(s.replace(/\s/g, "")),
    rcmc: (s) => /^[A-Z0-9/-]{6,}$/i.test(s),
  };
  const ENTITY = { C: "Company", P: "Individual / proprietor", F: "Partnership firm", H: "HUF", A: "Association", T: "Trust", B: "Body of individuals", L: "Local authority", J: "Artificial juridical person", G: "Government" };

  // FX and payment fees used by the payment setup (sample values, not live rates).
  const FX = { USD: 88.4, EUR: 102.6, GBP: 117.9, AED: 24.07 };
  const PAY = {
    LC: { name: "Letter of Credit", desc: "Importer's bank guarantees payment against shipping documents. Lowest risk.", fee: 0.0075, flat: 150, days: "Paid against documents", icon: "shield" },
    Advance: { name: "Advance by wire (SWIFT)", desc: "Importer pays some or all of the invoice before you ship.", fee: 0.005, flat: 25, days: "1–2 days", icon: "bolt" },
    Escrow: { name: "Escrow trade assurance", desc: "Funds held by the escrow partner and released when the buyer confirms delivery.", fee: 0.012, flat: 0, days: "Released on delivery", icon: "lock" },
    Link: { name: "Payment link (card / ACH)", desc: "Send a hosted checkout link. Best for samples and small orders.", fee: 0.029, flat: 0.3, days: "2–3 days", icon: "link" },
  };

  window.TS = { haversine, product, market, marketPrice, routes, bestRoute, rankMarkets, gstChecksum, V, ENTITY, FX, PAY, A };
})();
