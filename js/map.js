// Plan map: land and shipping lanes on a canvas, numbered stops and market names in the DOM above it.
// Mercator, so panning and zooming are a single scale-and-shift. Sea lanes are hand-placed and approximate.
(function () {
  "use strict";
  const D = window.TS_DATA, T = window.TS, LAND = window.TS_LAND;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const box = document.createElement("div");
  box.className = "pl-map";
  const zoomBtn = (z, label, icon) => `<button type="button" class="un-btn un-btn--default un-btn--icon" data-act="mapzoom" data-z="${z}" aria-label="${label}">${window.ic(icon, 16)}</button>`;
  box.innerHTML = `<canvas aria-hidden="true"></canvas><div class="pl-tags" aria-hidden="true"></div><div class="pl-zoom">${zoomBtn(1.6, "Zoom in", "plus")}${zoomBtn(0.625, "Zoom out", "minus")}${zoomBtn(0, "Fit the route", "target")}</div>`;
  const canvas = box.firstChild, cx = canvas.getContext("2d"), tagBox = box.children[1];

  // ---------------------------------------------------------------- projection and land
  const project = ([lng, lat]) => [lng, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI];
  const land = new Path2D();
  LAND.forEach((ring) => {
    for (let i = 0; i < ring.length; i += 2) {
      const p = project([ring[i] / 20, ring[i + 1] / 20]);
      if (i) land.lineTo(...p); else land.moveTo(...p);
    }
    land.closePath();
  });

  // ---------------------------------------------------------------- sea lanes, as [lng, lat] points in open water
  const ceylonW = [[81.7, 6], [79.8, 5], [75, 6.5]], ceylonE = [[75.5, 8], [77.5, 6.2], [80, 5.1], [82.5, 5.4]];
  // From each Indian port out to open water, heading west or east.
  const OUT = {
    west: {
      JNPT: [[72.8, 18.9], [70, 17]], MUN: [[69.7, 22.7], [67.5, 21.3]], COK: [[76.2, 9.9], [74, 9.6]],
      MAA: [[80.3, 13.1], [82, 10], ...ceylonW], VTZ: [[83.3, 17.6], [84.3, 12], ...ceylonW], CCU: [[88.1, 21.5], [87.3, 14], ...ceylonW],
    },
    east: {
      JNPT: [[72.8, 18.9], [72.1, 15], ...ceylonE], MUN: [[69.7, 22.7], [68.2, 20.5], [71.3, 15], ...ceylonE],
      COK: [[76.2, 9.9], [76, 8.6], [77.5, 6.2], [80, 5.1], [82.5, 5.4]], MAA: [[80.3, 13.1], [82.5, 11.5]], VTZ: [[83.3, 17.6], [85.5, 15]], CCU: [[88.1, 21.5], [88.6, 17.5]],
    },
  };
  const suez = [[60, 14.3], [51.8, 12.6], [45.5, 12.1], [43.35, 12.7], [41, 16.2], [38, 20.8], [35.2, 26], [33.7, 28], [32.6, 29.8], [32.35, 31.5]];
  const med = [...suez, [28, 33.4], [20, 35.2], [12, 37.2], [8, 38]];
  const gibraltar = [...med, [0, 36.9], [-5.6, 35.95], [-9.6, 36.4]];
  const channel = [...gibraltar, [-10, 39], [-10, 43.6], [-6, 48.4], [-1.5, 50]];
  const cape = [[60, 2], [50, -22], [36, -33], [26, -35.6], [17, -35.5]];
  const malacca = [[95, 6.1], [98.6, 5.3], [101, 2.7]];
  const singapore = [...malacca, [103.6, 1.15]];
  const southChina = [...singapore, [105.2, 2.4]];
  // From open water in to each destination.
  const IN = {
    US: [...gibraltar, [-30, 39.5], [-60, 40.4], [-73.8, 40.4]], CA: [...gibraltar, [-32, 44], [-55, 46], [-60, 47.7], [-65, 49.4], [-69, 48.2], [-73.4, 45.6]],
    GB: [...channel, [1.6, 51.1], [1.6, 51.9]], NL: [...channel, [1.8, 51.2], [3.9, 52]], DE: [...channel, [1.8, 51.2], [4, 53.2], [8, 54.05], [9.8, 53.6]], FR: [...channel, [0, 49.6]],
    ES: [...med, [2, 38.2], [-0.2, 39.4]], IT: [...med, [7.4, 39.5], [8.8, 44.3]], EG: [...suez, [29.9, 31.3]],
    SA: [[60, 14.3], [51.8, 12.6], [45.5, 12.1], [43.35, 12.7], [41, 16.2], [39.1, 21.4]], AE: [[63, 21.6], [60.2, 23.5], [57.3, 25.2], [56.6, 26.5], [55.7, 26.1], [55, 25.1]],
    KE: [[58, 7], [46, -1], [39.8, -4.1]], ZA: [[60, 4], [52, -6], [43.2, -11.5], [41.5, -17], [36, -26], [31.1, -29.9]], NG: [...cape, [8, -22], [3, 0], [3.4, 6.3]], BR: [...cape, [-15, -32], [-46.2, -24.1]],
    MX: [...gibraltar, [-30, 33], [-74, 27.2], [-79.3, 26.3], [-80.6, 24.3], [-86, 24], [-96, 19.3]],
    BD: [[88.8, 15], [91.2, 20.8], [91.7, 22.2]], MY: [...malacca, [101.3, 2.95]], SG: singapore, VN: [...southChina, [107.6, 8], [107, 10.3]], ID: [...singapore, [105.4, 0.6], [107.6, -3], [106.9, -6]],
    JP: [...southChina, [111, 11], [120.5, 20.6], [130, 29], [138.5, 34], [139.7, 35.3]], AU: [[95, -8], [113, -35.4], [130, -38], [144.4, -39.4], [150.5, -38], [151.4, -33.9]],
  };
  // A new destination without a lane still gets a line: straight from the port.
  const seaPoints = (r, cc) => { const c = D.COUNTRIES[cc]; return [...((OUT[c.dir] || {})[r.gateway.id] || [[r.gateway.lng, r.gateway.lat]]), ...(IN[cc] || [[c.lng, c.lat]])]; };

  // Catmull-Rom, eased towards straight lines so tight turns don't swing over land.
  function smooth(p) {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
      for (let s = 1; s <= 10; s++) {
        const t = s / 10;
        const at = (k) => {
          const curve = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
          return 0.55 * curve + 0.45 * (b[k] + (c[k] - b[k]) * t);
        };
        out.push([at(0), at(1)]);
      }
    }
    return out;
  }
  // Great circle, for flights.
  function arc(a, b) {
    const r = Math.PI / 180, vec = (p) => [Math.cos(p[1] * r) * Math.cos(p[0] * r), Math.cos(p[1] * r) * Math.sin(p[0] * r), Math.sin(p[1] * r)];
    const A = vec(a), B = vec(b), w = Math.acos(A[0] * B[0] + A[1] * B[1] + A[2] * B[2]), out = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, s = Math.sin((1 - t) * w) / Math.sin(w), e = Math.sin(t * w) / Math.sin(w);
      const [x, y, z] = [0, 1, 2].map((k) => s * A[k] + e * B[k]);
      out.push([Math.atan2(y, x) / r, Math.asin(z) / r]);
    }
    return out;
  }
  const memo = {};
  function lane(r, cc) {
    const id = r.id + cc;
    if (memo[id]) return memo[id];
    const c = D.COUNTRIES[cc], sea = r.mode === "sea";
    const ll = sea ? seaPoints(r, cc) : arc([r.gateway.lng, r.gateway.lat], [c.lng, c.lat]);
    const pts = sea ? smooth(ll.map(project)) : ll.map(project);
    const path = new Path2D();
    pts.forEach((p, i) => (i ? path.lineTo(...p) : path.moveTo(...p)));
    return (memo[id] = { pts, path, mode: r.mode, end: ll[ll.length - 1] });
  }

  // Named places a sea lane passes, each with the share of the distance sailed by then.
  const PASS = [["Suez Canal", 32.35, 31.5], ["Cape of Good Hope", 17, -35.5], ["Singapore Strait", 103.6, 1.15]];
  function via(r, cc) {
    if (r.mode !== "sea") return [];
    const ll = seaPoints(r, cc), sailed = [0];
    for (let i = 1; i < ll.length; i++) sailed.push(sailed[i - 1] + T.haversine({ lng: ll[i - 1][0], lat: ll[i - 1][1] }, { lng: ll[i][0], lat: ll[i][1] }));
    const total = sailed[sailed.length - 1], out = [];
    const add = (name, note, lng, lat) => {
      const i = ll.findIndex((p) => p[0] === lng && p[1] === lat);
      if (i > 0 && i < ll.length - 1) out.push({ name, note, ll: ll[i], share: sailed[i] / total });
    };
    if (r.transship) add("Colombo", "Changes ship here", 79.8, 5);
    PASS.forEach(([name, lng, lat]) => add(name, "Passes through", lng, lat));
    return out;
  }

  // ---------------------------------------------------------------- drawing
  let W = 0, H = 0, dpr = 1, raf = 0, fresh = true, col = {};
  let V = { k: 4, x: 300, y: 150 }, goal = null, from = null, t0 = 0;
  let S = { lanes: [], sel: null, tags: [] };

  // Colours come from the theme, so the map follows light and dark mode.
  function readColours() {
    const s = getComputedStyle(box), probe = document.createElement("i");
    box.append(probe);
    ["sea", "land", "coast", "lane", "route", "halo"].forEach((k) => { probe.style.color = `var(--pl-${k})`; col[k] = getComputedStyle(probe).color || s.color; });
    probe.remove();
  }
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = box.clientWidth; H = box.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  function fitted() {
    const xs = S.sel.pts.map((p) => p[0]), ys = S.sel.pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const left = W < 420 ? 30 : 56, right = innerWidth <= 820 ? 44 : 100, top = 46, w = W - left - right, h = H - 2 * top;
    const k = Math.min(w / Math.max(x1 - x0, 5), h / Math.max(y1 - y0, 5), 26);
    return { k, x: left + w / 2 - (k * (x0 + x1)) / 2, y: top + h / 2 - (k * (y0 + y1)) / 2 };
  }
  function moveTo(view, now) {
    if (now || calm) { cancelAnimationFrame(raf); V = view; goal = null; draw(); return; }
    goal = view; from = { ...V }; t0 = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(step);
  }
  const fit = (now) => { if (W && S.sel) moveTo(fitted(), now); };
  function step(now) {
    if (!goal || !box.isConnected) return;
    const t = Math.max(0, Math.min(1, (now - t0) / 650)), q = 1 - Math.pow(1 - t, 4), X = W / 2, Y = H / 2;
    if (t === 1) { V = goal; goal = null; draw(); return; }
    const k = from.k * Math.pow(goal.k / from.k, q);
    const a = [(X - from.x) / from.k, (Y - from.y) / from.k], b = [(X - goal.x) / goal.k, (Y - goal.y) / goal.k];
    V = { k, x: X - k * (a[0] + (b[0] - a[0]) * q), y: Y - k * (a[1] + (b[1] - a[1]) * q) };
    draw();
    raf = requestAnimationFrame(step);
  }
  function draw() {
    if (!W) return;
    const { k, x, y } = V;
    const stroke = (path, width, colour) => { cx.lineWidth = width / k; cx.strokeStyle = colour; cx.stroke(path); };
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.fillStyle = col.sea; cx.fillRect(0, 0, W, H);
    cx.setTransform(k * dpr, 0, 0, k * dpr, x * dpr, y * dpr);
    cx.lineJoin = cx.lineCap = "round";
    cx.fillStyle = col.land; cx.fill(land);
    stroke(land, 1, col.coast);
    S.lanes.forEach((l) => { if (l !== S.sel) stroke(l.path, 1.5, col.lane); });
    if (S.sel) {
      stroke(S.sel.path, 7, col.halo);
      if (S.sel.mode === "air") cx.setLineDash([8 / k, 8 / k]);
      stroke(S.sel.path, 3.5, col.route);
      cx.setLineDash([]);
    }
    placeTags();
  }
  // Stops sit side by side when they would overlap; a market name hides when it has no room.
  function placeTags() {
    const used = [], { k, x, y } = V;
    S.tags.forEach((t) => {
      let px = t.p[0] * k + x, py = t.p[1] * k + y;
      const el = t.el;
      if (t.n) {
        for (let guard = 0; guard < 4; guard++) {
          const hit = used.find((u) => u.n && Math.hypot(u.c[0] - px, u.c[1] - py) < 25);
          if (!hit) break;
          const side = t.n > hit.n ? 18 : -18;
          px = hit.c[0] - side; py = hit.c[1] + side;
        }
        used.push(Object.assign([px - 14, py - 14, px + 14, py + 14], { n: t.n, c: [px, py] }));
        el.style.transform = `translate(${px}px,${py}px)`;
        return;
      }
      const label = el.lastChild;
      label.style.display = "";
      if (!t.w) t.w = label.offsetWidth + 14;
      const rect = (flip) => (flip ? [px - t.w - 4, py - 13, px + 6, py + 13] : [px - 6, py - 13, px + t.w + 4, py + 13]);
      const free = (r) => r[0] > 4 && r[2] < W - 54 && r[1] > 4 && r[3] < H - 4 && !used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]);
      const flip = !free(rect(false)) && free(rect(true)), shown = flip || free(rect(false));
      if (shown) used.push(rect(flip));
      el.classList.toggle("is-flip", flip);
      label.style.display = shown ? "" : "none";
      el.style.transform = `translate(${px}px,${py}px)${flip ? " translateX(-100%)" : ""}`;
    });
  }

  // stops: [{ ll }] in order, drawn as numbered pins. names: [{ ll, text, go }], clickable market names.
  function set({ lanes, sel, stops, names }) {
    const moved = !S.sel || S.sel !== sel;
    tagBox.innerHTML = "";
    const pins = stops.map((s, i) => ({ ll: s.ll, n: i + 1 })).reverse();
    S = { lanes, sel, tags: [...pins, ...names] };
    S.tags.forEach((t) => {
      t.p = project(t.ll);
      const el = document.createElement("div");
      if (t.n) { el.className = "pl-pin"; el.textContent = t.n; el.style.zIndex = t.n + 5; }
      else {
        el.className = "pl-tag";
        el.append(document.createElement("i"), Object.assign(document.createElement("span"), { textContent: t.text }));
        el.addEventListener("click", t.go);
      }
      tagBox.append(el);
      t.el = el;
    });
    if (!box.isConnected) return;
    if (moved) fit(fresh); else draw();
    fresh = false;
  }
  function mount(slot) { slot.append(box); size(); readColours(); fresh = true; }
  function zoom(f) {
    if (!f) return fit();
    const k = Math.min(60, Math.max(1.5, V.k * f)), X = W / 2, Y = H / 2;
    moveTo({ k, x: X - ((X - V.x) * k) / V.k, y: Y - ((Y - V.y) * k) / V.k });
  }

  // Drag to pan with a mouse. Touch keeps scrolling the page.
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    goal = null; V = { ...V, x: V.x + e.clientX - drag[0], y: V.y + e.clientY - drag[1] }; drag = [e.clientX, e.clientY]; draw();
  });
  ["pointerup", "pointercancel"].forEach((n) => canvas.addEventListener(n, () => { drag = null; }));
  new ResizeObserver(() => { if (box.isConnected && (box.clientWidth !== W || box.clientHeight !== H)) { size(); fit(true); } }).observe(box);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (box.isConnected) { readColours(); draw(); } });
  if (document.fonts) document.fonts.ready.then(() => { S.tags.forEach((t) => { t.w = 0; }); if (box.isConnected) draw(); });

  window.TSMap = { set, mount, lane, via, zoom };
})();
