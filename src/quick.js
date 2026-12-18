// ---------------------------------------------------------------- QUICK DESIGN AND AS-DRAWN CHECKS
// Building details shared by every element: used to work out the loads in plain terms.
const QDEF_CTX = { code: 'ACI', use: '0', storeys: 1, roof: 'light', a: 4, b: 6, t: 150, walls: 'half', coastal: 'no', qa: 100, fc: '' };
const QUSE = () => E.LIVE_PRESETS.map((p, i) => [String(i), p[0]]).filter((x) => !/^Roof/.test(x[1]));
function qCtx() { try { return Object.assign({}, QDEF_CTX, (JSON.parse(localStorage.getItem('girder.quick')) || {}).ctx || {}); } catch (e) { return Object.assign({}, QDEF_CTX); } }
function qStore() { try { return JSON.parse(localStorage.getItem('girder.quick')) || {}; } catch (e) { return {}; } }
function qSave(o) { const s = Object.assign(qStore(), o); try { localStorage.setItem('girder.quick', JSON.stringify(s)); } catch (e) { /* ignore */ } }
const QN = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
const ci = { ACI: 1, BS: 2, EC: 3 };
function qFc(ctx) {
  const C = E.CODES[ctx.code];
  if (ctx.fc) return parseFloat(ctx.fc);
  const cyl = ctx.coastal === 'yes' ? 27.6 : 20.7;
  return ctx.code === 'BS' ? (ctx.coastal === 'yes' ? 35 : 25) : ctx.code === 'EC' ? (ctx.coastal === 'yes' ? 28 : 20) : cyl;
}
function fcText(code, fc) { return code === 'ACI' ? E.fmt(fc, 1) + ' MPa (' + Math.round(fc / 0.006894757 / 500) * 500 + ' psi)' : code === 'BS' ? 'C' + fc + ' (' + fc + ' MPa cube)' : 'C' + fc + '/' + Math.round(fc * 1.25) + ' (' + fc + ' MPa cylinder)'; }
const qCover = (ctx, el) => el === 'footing' ? 75 : ctx.coastal === 'yes' ? 50 : (el === 'slab' ? 25 : 40);

// Area loads in kPa from the building details
function qAreaLoads(ctx) {
  const C = ci[ctx.code] || 1, use = E.LIVE_PRESETS[+ctx.use] || E.LIVE_PRESETS[0];
  const slabD = QN(ctx.t, 150) / 1000 * E.CODES[ctx.code].density + 1.5;
  const roofD = ctx.roof === 'concrete' ? slabD : 0.6;
  const roofL = E.LIVE_PRESETS.find((p) => /no access/.test(p[0]))[C];
  return { floorD: slabD, floorL: use[C], roofD, roofL: ctx.roof === 'concrete' ? E.LIVE_PRESETS.find((p) => /with access/.test(p[0]))[C] : roofL, useName: use[0] };
}
// Load on one column (and its footing) from the building details
function qColumnLoad(ctx, pos, forFooting) {
  const L = qAreaLoads(ctx), a = QN(ctx.a, 4), b = QN(ctx.b, 6), fr = { interior: 1, edge: 0.5, corner: 0.25 }[pos] || 1;
  const A = a * b * fr, ns = Math.max(1, Math.round(QN(ctx.storeys, 1))), floors = ns - 1;
  const beam = E.CODES[ctx.code].density * 0.23 * 0.45 * (a + b) * Math.sqrt(fr) / 1; // beams framing into the column
  const wf = { none: 0, half: 0.5, all: 1 }[ctx.walls] || 0;
  const wall = 2.2 * 3 * (a + b) / 2 * wf * Math.sqrt(fr);
  const col = 0.3 * 0.3 * 3 * E.CODES[ctx.code].density;
  const parts = [];
  let G = 0, Q = 0;
  if (floors > 0) { G += floors * (L.floorD * A + beam + wall); Q += floors * L.floorL * A; parts.push([floors + ' suspended floor' + (floors > 1 ? 's' : ''), floors + ' × (' + E.fmt(L.floorD, 2) + ' kPa dead + ' + E.fmt(L.floorL, 2) + ' kPa live) × ' + E.fmt(A, 1) + ' m², with beams and walls']); }
  G += L.roofD * A + beam * (ctx.roof === 'concrete' ? 1 : 0.5); Q += L.roofL * A;
  parts.push(['Roof', (ctx.roof === 'concrete' ? 'concrete roof ' : 'light sheet roof ') + E.fmt(L.roofD, 2) + ' kPa dead + ' + E.fmt(L.roofL, 2) + ' kPa live over ' + E.fmt(A, 1) + ' m²']);
  G += ns * col; parts.push(['Column self-weight', ns + ' storey' + (ns > 1 ? 's' : '') + ' of 300 × 300 column']);
  if (forFooting && wf > 0) { G += wall + beam; parts.push(['Ground beams and walls', 'walls on ' + (wf === 1 ? 'all' : 'half the') + ' grid lines at ground floor']); }
  return { G, Q, A, parts };
}
const r50 = (x) => Math.ceil(x / 50) * 50, r25 = (x) => Math.ceil(x / 25) * 25;
function barsFor(sys, ids) { return ids.map((id) => sys === 'imperial' ? ({ '10': '#3', '12': '#4', '16': '#5', '20': '#6', '25': '#8' }[id] || id) : id); }
const kgOf = (id, lenM, n) => E.bar(id).a * 0.00785 * lenM * n;

// ---- element definitions: inputs (sizes), drawn (reinforcement as drawn), design(), check()
const QEL = {
  footing: {
    label: 'Pad footing', calc: 'footing',
    inputs: [['B', 'Width', 'm', 1.5], ['Lf', 'Length', 'm', 1.5], ['h', 'Thickness', 'mm', 300], ['cb', 'Column width', 'mm', 300], ['ch', 'Column depth', 'mm', 300], ['pos', 'Column position', 'sel', 'interior', [['interior', 'Inside the building'], ['edge', 'On an outside wall'], ['corner', 'At a corner']]], ['n', 'How many the same', '', 1]],
    drawn: [['bar', 'Bar size', 'bar', '12'], ['s', 'Bar spacing (both ways)', 'mm', 150]],
    load(ctx, v) { return qColumnLoad(ctx, v.pos, true); }
  },
  column: {
    label: 'Column', calc: 'column',
    inputs: [['b', 'Width', 'mm', 300], ['h', 'Depth', 'mm', 300], ['H', 'Height (floor to floor)', 'm', 3], ['pos', 'Position', 'sel', 'interior', [['interior', 'Inside the building'], ['edge', 'On an outside wall'], ['corner', 'At a corner']]], ['n', 'How many the same', '', 1]],
    drawn: [['nb', 'Number of main bars', '', 4], ['bar', 'Main bar size', 'bar', '16'], ['link', 'Link size', 'bar', '10'], ['s', 'Link spacing', 'mm', 200]],
    load(ctx, v) { return qColumnLoad(ctx, v.pos, false); }
  },
  beam: {
    label: 'Beam', calc: 'beam',
    inputs: [['L', 'Span (centre to centre of supports)', 'm', 6], ['support', 'Supports', 'sel', 'ss', [['ss', 'Simply supported (one span)'], ['end', 'Continuous — end span'], ['int', 'Continuous — interior span']]], ['b', 'Width', 'mm', 230], ['h', 'Depth (blank = suggest)', 'mm', ''],
      ['level', 'Carries', 'sel', 'floor', [['floor', 'A floor'], ['roof', 'The roof']]], ['sl', 'Slab span on one side (0 if none)', 'm', 3], ['sr', 'Slab span on the other side', 'm', 3], ['wall', 'Height of block wall on top (0 if none)', 'm', 0], ['n', 'How many the same', '', 1]],
    drawn: [['nbot', 'Bottom bars', '', 3], ['bbot', 'Bottom bar size', 'bar', '16'], ['ntop', 'Top bars', '', 2], ['btop', 'Top bar size', 'bar', '12'], ['link', 'Link size', 'bar', '10'], ['s', 'Link spacing', 'mm', 150]]
  },
  lintel: {
    label: 'Lintel', calc: 'beam',
    inputs: [['open', 'Opening width', 'm', 1.8], ['bt', 'Wall thickness', 'sel', '150', [['100', '100 mm (4 in)'], ['150', '150 mm (6 in)'], ['200', '200 mm (8 in)']]], ['h', 'Lintel depth (blank = suggest)', 'mm', ''], ['wall', 'Height of wall above the lintel', 'm', 1.2], ['slab', 'Slab or roof span resting on it (0 if none)', 'm', 0], ['n', 'How many the same', '', 1]],
    drawn: [['nbot', 'Bottom bars', '', 2], ['bbot', 'Bottom bar size', 'bar', '12'], ['ntop', 'Top bars', '', 2], ['btop', 'Top bar size', 'bar', '10'], ['link', 'Link size', 'bar', '10'], ['s', 'Link spacing', 'mm', 200]]
  },
  slab: {
    label: 'Suspended slab', calc: 'slab',
    inputs: [['Lx', 'Short span', 'm', 4], ['Ly', 'Long span', 'm', 6], ['t', 'Thickness (blank = suggest)', 'mm', ''], ['support', 'Edges', 'sel', 'ss', [['ss', 'Simply supported on its edges'], ['end', 'Continuous on one side'], ['int', 'Continuous on both sides']]], ['level', 'This slab is', 'sel', 'floor', [['floor', 'A floor'], ['roof', 'The roof']]], ['n', 'How many panels the same', '', 1]],
    drawn: [['bar', 'Main bottom bars (short way)', 'bar', '12'], ['s', 'Spacing', 'mm', 200], ['dbar', 'Distribution bars', 'bar', '10'], ['ds', 'Spacing', 'mm', 250]]
  }
};
const SLAB_DIV = { ss: 20, end: 24, int: 28 };

function qBeamLoads(ctx, el, v) {
  const L = qAreaLoads(ctx), C = E.CODES[ctx.code];
  if (el === 'lintel') {
    const wkpa = { 100: 1.6, 150: 2.2, 200: 2.8 }[v.bt] || 2.2, slab = QN(v.slab, 0) / 2;
    return { gk: wkpa * QN(v.wall, 0) + slab * L.roofD, qk: slab * L.roofL, note: 'Wall above ' + E.fmt(QN(v.wall, 0), 2) + ' m high at ' + wkpa + ' kPa' + (slab ? ', plus half of a ' + E.fmt(QN(v.slab, 0), 2) + ' m slab or roof span' : '') };
  }
  const trib = QN(v.sl, 0) / 2 + QN(v.sr, 0) / 2, roof = v.level === 'roof';
  const D = roof ? L.roofD : L.floorD, Q = roof ? L.roofL : L.floorL;
  return { gk: 2.2 * QN(v.wall, 0), trib, gkA: D, qkA: Q, qk: 0, note: 'Carries ' + E.fmt(trib, 2) + ' m width of ' + (roof ? 'roof' : 'floor') + ' (' + E.fmt(D, 2) + ' kPa dead + ' + E.fmt(Q, 2) + ' kPa live)' + (QN(v.wall, 0) ? ' and a ' + E.fmt(QN(v.wall, 0), 2) + ' m block wall' : '') };
}
// Slab supported on all four edges and less than 2:1 spans both ways: Rankine-Grashof load share,
// and for ACI the two-way minimum thickness for slabs with beams (ACI 318-19 Table 8.3.1.2)
function slabRun(code, inp, Lx, Ly, sup) {
  const two = Ly / Lx < 2;
  if (!two) return { R: E.run('slab', code, inp), two };
  const C = E.CODES[code], t = QN(inp.h, 150), G = t / 1000 * C.density + QN(inp.gkA, 1.5), Q = QN(inp.qkA, 2);
  const w = E.ultimate(code, G, Q).w, ax = Math.pow(Ly, 4) / (Math.pow(Lx, 4) + Math.pow(Ly, 4)), ay = 1 - ax;
  const k = { ss: [8, 0], end: [11, 9], int: [16, 11] }[sup] || [8, 0];
  const R = E.run('slab', code, Object.assign({}, inp, { support: 'user', defl: sup, Msag: String(ax * w * Lx * Lx / k[0]), Mhog: String(k[1] ? ax * w * Lx * Lx / k[1] : 0), V: String(w * Lx / 2) }));
  const Ry = E.run('slab', code, Object.assign({}, inp, { support: 'user', defl: sup, bar: inp.distBar, Msag: String(ay * w * Ly * Ly / k[0]), Mhog: '0', V: String(w * Ly / 4) }));
  R.steps.unshift({ label: 'Two-way slab', expr: 'Ly/Lx = ' + E.fmt(Ly / Lx, 2) + ' < 2; short span takes Ly⁴/(Lx⁴+Ly⁴) = ' + E.fmt(ax * 100, 0) + '% of the load', value: 'w = ' + E.fmt(w, 2) + ' kN/m²', clause: 'Rankine–Grashof' });
  if (code === 'ACI') {
    const i = R.checks.findIndex((c) => /Overall depth/.test(c.label));
    const ln = Ly * 1000 - 230, beta = Ly / Lx, hmin = Math.max(ln * (0.8 + QN(inp.fy, 420) / 1400) / (36 + 9 * beta), 90);
    const c2 = { label: 'Two-way slab thickness h ≥ minimum', demand: 'h = ' + t + ' mm', capacity: 'ln(0.8 + fy/1400)/(36 + 9β) = ' + E.fmt(hmin, 0) + ' mm', ok: t >= hmin, clause: 'ACI 318-19 Table 8.3.1.2', note: t >= hmin ? '' : 'Make the slab thicker.' };
    if (i >= 0) { const old = R.checks[i]; R.checks[i] = c2; const si = R.steps.findIndex((x) => x.check === old); if (si >= 0) R.steps[si] = { check: c2 }; }
    R.ok = R.checks.every((c) => c.ok);
  }
  R.out.AsY = Ry.out ? Ry.out.AsB : 0; R.out.ay = ay;
  return { R, two };
}
const failed = (R) => R.checks.filter((c) => !c.ok).map((c) => c.label + (c.note ? ' — ' + c.note : ''));

// Design (sizes may be enlarged) — returns { R, inp, changes[], what[], qty }
function qDesign(el, ctx, v) {
  const code = ctx.code, fc = qFc(ctx), fy = E.CODES[code].fyDefault, sys = DB.settings.bars === 'imperial' ? 'imperial' : 'metric', changes = [];
  if (el === 'footing') {
    const ld = qColumnLoad(ctx, v.pos, true);
    let B = QN(v.B, 1.5), Lf = QN(v.Lf, B), h = QN(v.h, 300), R, inp;
    const run = (bar) => { inp = { cb: v.cb, ch: v.ch, Gk: ld.G, Qk: ld.Q, qa: ctx.qa, h, cover: 75, fc, fy, bar, B, Lf, soilDepth: 0.6 }; return E.run('footing', code, inp); };
    const bars = barsFor(sys, ['12', '16', '20']);
    for (let k = 0; k < 40; k++) {
      R = run(bars[0]);
      if (R.checks.some((c) => /bearing pressure/i.test(c.label) && !c.ok)) { B = Math.round((B + 0.15) * 100) / 100; Lf = Math.round((Lf + 0.15) * 100) / 100; continue; }
      let good = null;
      for (const bar of bars) { const r2 = run(bar); if (r2.ok && r2.out.res.every((x) => x.s >= 100)) { good = r2; break; } }
      if (good) { R = good; break; }
      if (h >= 1200) break; h += 50;
    }
    if (B !== QN(v.B, 1.5) || Lf !== QN(v.Lf, QN(v.B, 1.5))) changes.push('Size increased to ' + E.fmt(B, 2) + ' × ' + E.fmt(Lf, 2) + ' m so the ground can carry the load (' + E.fmt(ctx.qa, 0) + ' kPa allowable).');
    if (h !== QN(v.h, 300)) changes.push('Thickness increased from ' + QN(v.h, 300) + ' mm to ' + h + ' mm — ' + (QN(v.h, 300) < 250 ? 'the code needs at least 150 mm of concrete above the bars, and ' : '') + 'the column must not punch through and the footing must not crack in shear.');
    const res = (R.out.res || []).map((x) => { if (x.s > 200) { const nb = Math.ceil((x.bw - 2 * 75 - E.bar(x.bar).d) / 200) + 1; return Object.assign({}, x, { nb, s: Math.floor((x.bw - 2 * 75 - E.bar(x.bar).d) / (nb - 1) / 5) * 5, text: nb + ' × ' + E.bar(x.bar).label + ' @ ' + Math.floor((x.bw - 2 * 75 - E.bar(x.bar).d) / (nb - 1) / 5) * 5 + ' mm' }); } return x; });
    if ((R.out.res || []).some((x) => x.s > 200)) changes.push('Bars set at 200 mm spacing or closer, which is good practice for footings even where the code would allow wider.');
    const c = 75, bend = 2 * (h - 2 * c);
    const what = ['Size: ' + E.fmt(B, 2) + ' × ' + E.fmt(Lf, 2) + ' m, ' + h + ' mm thick', 'Bottom bars: ' + res.map((x) => x.text + ' (' + (x.tag === 'X' ? 'across' : 'along') + ')').join('; ') + ', bent up at the ends', 'Cover: 75 mm to the bottom and sides, on 50 mm of blinding (1:3:6)', 'Column starter bars: same as the column bars, with 300 mm L-bends sitting on the bottom mat', 'Found on firm natural ground, at least 900 mm below ground level'];
    const n = QN(v.n, 1), conc = B * Lf * h / 1000 * n;
    const steel = res.reduce((a, x) => a + kgOf(x.bar, ((x.tag === 'X' ? B : Lf) * 1000 - 2 * c + bend) / 1000, x.nb) * n, 0);
    return { R, inp, changes, what, conc, blind: B * Lf * 0.05 * n, steel, ld, fc, sizes: { B, Lf, h } };
  }
  if (el === 'column') {
    const ld = qColumnLoad(ctx, v.pos, false);
    let b = QN(v.b, 300), hh = QN(v.h, 300), R, inp;
    const opts = [[4, '12'], [4, '16'], [6, '16'], [8, '16'], [8, '20'], [12, '20']].map(([n, id]) => [n, barsFor(sys, [id])[0]]);
    outer: for (let k = 0; k < 8; k++) {
      for (const [nb, bar] of opts) {
        inp = { b, h: hh, cover: qCover(ctx, 'column'), lu: QN(v.H, 3), k: 1, braced: 'yes', ends: 'zero', Gk: ld.G, Qk: ld.Q, M: 0, fc, fy, bar, nBars: nb, link: barsFor(sys, ['10'])[0] };
        R = E.run('column', code, inp); if (R.ok) break outer;
      }
      b += 50; hh += 50;
    }
    if (b !== QN(v.b, 300)) changes.push('Column enlarged to ' + b + ' × ' + hh + ' mm to carry the load and stay stocky enough not to buckle.');
    const col = R.out.col || {}, n = QN(v.n, 1), H = QN(v.H, 3), MB = E.bar(col.id || '16');
    const what = ['Size: ' + b + ' × ' + hh + ' mm', 'Main bars: ' + col.n + ' × ' + MB.label + ', lapped 50 bar diameters (' + Math.round(50 * MB.d) + ' mm) at each floor', 'Links: ' + E.bar(col.link).label + ' at ' + col.s + ' mm maximum, closer (about half) for 450 mm above and below each beam', 'Cover: ' + qCover(ctx, 'column') + ' mm'];
    const conc = b * hh / 1e6 * H * n, linkLen = 2 * (b + hh - 4 * qCover(ctx, 'column')) / 1000 + 0.2;
    const steel = (kgOf(col.id, H + 50 * MB.d / 1000, col.n) + kgOf(col.link, linkLen, Math.ceil(H * 1000 / (col.s || 200)) + 1)) * n;
    return { R, inp, changes, what, conc, steel, ld, fc, sizes: { b, h: hh } };
  }
  if (el === 'beam' || el === 'lintel') {
    const lt = el === 'lintel', L = lt ? QN(v.open, 1.8) + 0.15 : QN(v.L, 6), sup = lt ? 'ss' : v.support || 'ss';
    const b = lt ? QN(v.bt, 150) : QN(v.b, 230), lo = qBeamLoads(ctx, el, v);
    const sugg = lt ? 200 : Math.max(r50(L * 1000 / ({ ss: 12, end: 14, int: 16 }[sup])), 300);
    let h = QN(v.h, 0) || sugg, R, inp;
    const sizes = barsFor(sys, lt ? ['10', '12', '16'] : ['12', '16', '20', '25']);
    for (let k = 0; k < 20; k++) {
      let good = null;
      for (const bar of sizes) {
        inp = { L, support: sup, b, h, cover: lt ? 25 : qCover(ctx, 'beam'), gk: lo.gk, qk: lo.qk, trib: lo.trib || 0, gkA: lo.gkA || 0, qkA: lo.qkA || 0, fc, fy, fyv: fy, bar, topBar: sizes[0], link: barsFor(sys, ['10'])[0], legs: 2 };
        const r2 = E.run('beam', code, inp); if (r2.ok) { good = r2; break; } R = r2;
      }
      if (good) { R = good; break; }
      h += 50;
    }
    if (QN(v.h, 0) && h !== QN(v.h, 0)) changes.push('Depth increased from ' + QN(v.h, 0) + ' mm to ' + h + ' mm — a deeper section is the way to carry this load without too much steel or sag.');
    else if (!QN(v.h, 0)) changes.push('Depth chosen: ' + h + ' mm (about span ÷ ' + Math.round(L * 1000 / h) + ').');
    const o = R.out, n = QN(v.n, 1), c = lt ? 25 : qCover(ctx, 'beam');
    const what = ['Size: ' + b + ' wide × ' + h + ' mm deep' + (lt ? ', bearing at least 150 mm into the wall each side' : ''), 'Bottom bars: ' + o.bottom, 'Top bars: ' + o.top + (sup !== 'ss' ? ' (over the supports, running a quarter of the span into each side)' : ''), 'Links: ' + o.links + ', closed with hooks', 'Cover: ' + c + ' mm'];
    const len = L + 0.3, linkLen = 2 * (b + h - 4 * c) / 1000 + 0.2;
    const steel = (kgOf(o.pb.id, len, o.pb.n) + kgOf(o.pt.id, len, o.pt.n) + kgOf(o.lk.id, linkLen, Math.ceil(L * 1000 / Math.max(o.lk.s, 75)) + 1)) * n;
    return { R, inp, changes, what, conc: b * h / 1e6 * len * n, steel, lo, fc, sizes: { b, h } };
  }
  if (el === 'slab') {
    const Lx = QN(v.Lx, 4), Ly = QN(v.Ly, 6), sup = v.support || 'ss', L = qAreaLoads(ctx), roof = v.level === 'roof';
    const two = Ly / Lx < 2;
    const sugg = two ? Math.max(r25((Ly * 1000 - 230) * 1.1 / (36 + 9 * Ly / Lx)), 125) : Math.max(r25(Lx * 1000 / SLAB_DIV[sup]), 125);
    let t = QN(v.t, 0) || sugg, R, inp;
    const sizes = barsFor(sys, ['10', '12', '16']);
    for (let k = 0; k < 20; k++) {
      let good = null;
      for (const bar of sizes) {
        inp = { L: Lx, support: sup, h: t, cover: qCover(ctx, 'slab'), gkA: 1.5, qkA: roof ? L.roofL : L.floorL, fc, fy, bar, distBar: sizes[0] };
        const r2 = slabRun(code, inp, Lx, Ly, sup).R; if (r2.ok && r2.out.sb.s >= 125) { good = r2; break; } R = r2;
      }
      if (good) { R = good; break; }
      t += 25;
    }
    if (QN(v.t, 0) && t !== QN(v.t, 0)) changes.push('Thickness increased from ' + QN(v.t, 0) + ' mm to ' + t + ' mm.');
    else if (!QN(v.t, 0)) changes.push('Thickness chosen: ' + t + ' mm.');
    const o = R.out, n = QN(v.n, 1), c = qCover(ctx, 'slab');
    if (two && o.AsY) { const DB2 = E.bar(o.sd.id); const sy = Math.min(Math.floor(1000 * DB2.a / Math.max(o.AsY, o.Ad || 0) / 25) * 25, o.smax || 300); if (sy < o.sd.s) { o.sd.s = Math.max(sy, 100); o.dist = DB2.label + ' @ ' + o.sd.s; } changes.push('Supported on all four sides and less than twice as long as it is wide, so it spans both ways: the short span takes ' + E.fmt((1 - o.ay) * 100, 0) + '% of the load and the long span the rest. Bars both ways are sized for that.'); }
    const what = ['Thickness: ' + t + ' mm', 'Bottom bars across the short span: ' + o.bottom, 'Bottom bars the other way: ' + o.dist + ' mm c/c', (o.top ? 'Top bars over the supports: ' + o.top + ', running a quarter of the span out' : 'Top bars over the edges: ' + o.dist + ' mm c/c, a quarter of the span out, to control cracking'), 'Cover: ' + c + ' mm, on chairs so the bars stay at the right level'];
    const nx = Math.floor((Ly * 1000 - 2 * c) / o.sb.s) + 1, ny = Math.floor((Lx * 1000 - 2 * c) / o.sd.s) + 1;
    const steel = (kgOf(o.sb.id, Lx, nx) + kgOf(o.sd.id, Ly, ny) + (o.st ? kgOf(o.st.id, Lx / 2 + 0.6, 2 * (Math.floor(Ly * 1000 / o.st.s) + 1)) : kgOf(o.sd.id, Lx / 4 + 0.3, 2 * (nx + ny)))) * n;
    return { R, inp, changes, what, conc: Lx * Ly * t / 1000 * n, steel, fc, sizes: { t } };
  }
}

// Check an element exactly as drawn
function qCheck(el, ctx, v, d) {
  const code = ctx.code, fc = QN(d.fc, 0) || qFc(ctx), fy = E.CODES[code].fyDefault, issues = [], oks = [];
  const add = (ok, text) => (ok ? oks : issues).push(text);
  let R;
  if (el === 'footing') {
    const ld = qColumnLoad(ctx, v.pos, true), B = QN(v.B, 1.5), Lf = QN(v.Lf, B), h = QN(v.h, 300), bar = d.bar || '12', s = QN(d.s, 150), Bb = E.bar(bar);
    R = E.run('footing', code, { cb: v.cb, ch: v.ch, Gk: ld.G, Qk: ld.Q, qa: ctx.qa, h, cover: QN(d.cover, 75), fc, fy, bar, B, Lf, soilDepth: 0.6 });
    for (const c of R.checks) { if (/^Bars [XY]:/.test(c.label)) continue; add(c.ok, c.label + ': ' + c.demand + ' against ' + c.capacity + (c.note && !c.ok ? ' — ' + c.note : '')); }
    for (const x of (R.out.res || [])) {
      const prov = x.bw * Bb.a / s;
      add(prov >= x.req, 'Bars ' + (x.tag === 'X' ? 'across' : 'along') + ': ' + Bb.label + ' @ ' + s + ' gives ' + Math.round(prov) + ' mm², needs ' + Math.round(x.req) + ' mm²');
    }
    add(s <= (code === 'ACI' ? Math.min(3 * h, 450) : 400), 'Bar spacing ' + s + ' mm within the maximum');
  } else if (el === 'column') {
    const ld = qColumnLoad(ctx, v.pos, false);
    R = E.run('column', code, { b: v.b, h: v.h, cover: QN(d.cover, qCover(ctx, 'column')), lu: QN(v.H, 3), k: 1, braced: 'yes', ends: 'zero', Gk: ld.G, Qk: ld.Q, M: 0, fc, fy, bar: d.bar, nBars: d.nb, link: d.link });
    for (const c of R.checks) add(c.ok, c.label + ': ' + c.demand + ' against ' + c.capacity + (c.note && !c.ok ? ' — ' + c.note : ''));
    const smax = R.out.col ? R.out.col.s : 200;
    add(QN(d.s, 200) <= smax, 'Link spacing ' + QN(d.s, 200) + ' mm (maximum ' + smax + ' mm)');
  } else if (el === 'beam' || el === 'lintel') {
    const lt = el === 'lintel', L = lt ? QN(v.open, 1.8) + 0.15 : QN(v.L, 6), lo = qBeamLoads(ctx, el, v), h = QN(v.h, 0) || (lt ? 200 : 450), b = lt ? QN(v.bt, 150) : QN(v.b, 230);
    R = E.run('beam', code, { L, support: lt ? 'ss' : v.support, b, h, cover: QN(d.cover, lt ? 25 : qCover(ctx, 'beam')), gk: lo.gk, qk: lo.qk, trib: lo.trib || 0, gkA: lo.gkA || 0, qkA: lo.qkA || 0, fc, fy, fyv: fy, bar: d.bbot, topBar: d.btop, link: d.link, legs: 2 });
    for (const c of R.checks) { if (/^(Bottom|Top)( steel provided|:)/.test(c.label)) continue; add(c.ok, c.label + ': ' + c.demand + ' against ' + c.capacity + (c.note && !c.ok ? ' — ' + c.note : '')); }
    const o = R.out || {};
    if (o.AsB != null) {
      const pb = QN(d.nbot, 0) * E.bar(d.bbot).a, pt = QN(d.ntop, 0) * E.bar(d.btop).a;
      add(pb >= o.AsB, 'Bottom bars ' + d.nbot + ' × ' + E.bar(d.bbot).label + ' give ' + Math.round(pb) + ' mm², needs ' + Math.round(o.AsB) + ' mm²');
      if (o.AsT) add(pt >= o.AsT, 'Top bars ' + d.ntop + ' × ' + E.bar(d.btop).label + ' give ' + Math.round(pt) + ' mm², needs ' + Math.round(o.AsT) + ' mm²');
      if (o.lk) add(QN(d.s, 150) <= o.lk.s, 'Link spacing ' + QN(d.s, 150) + ' mm (' + E.bar(d.link).label + ', 2 legs: maximum ' + o.lk.s + ' mm)');
      const clear = (b - 2 * (lt ? 25 : 40) - 2 * E.bar(d.link).d - QN(d.nbot, 0) * E.bar(d.bbot).d) / Math.max(QN(d.nbot, 1) - 1, 1);
      add(clear >= Math.max(25, E.bar(d.bbot).d), 'Bottom bars fit in the width (clear gap ' + Math.round(clear) + ' mm)');
    }
  } else if (el === 'slab') {
    const L = qAreaLoads(ctx), t = QN(v.t, 0) || 150, roof = v.level === 'roof', Bb = E.bar(d.bar), Db = E.bar(d.dbar), s = QN(d.s, 200), ds = QN(d.ds, 250);
    R = slabRun(code, { L: QN(v.Lx, 4), support: v.support, h: t, cover: QN(d.cover, qCover(ctx, 'slab')), gkA: 1.5, qkA: roof ? L.roofL : L.floorL, fc, fy, bar: d.bar, distBar: d.dbar }, QN(v.Lx, 4), QN(v.Ly, 6), v.support || 'ss').R;
    for (const c of R.checks) { if (/^(Bottom|Top) steel/.test(c.label)) continue; add(c.ok, c.label + ': ' + c.demand + ' against ' + c.capacity + (c.note && !c.ok ? ' — ' + c.note : '')); }
    const o = R.out || {};
    if (o.AsB != null) {
      add(1000 * Bb.a / s >= o.AsB, 'Main bars ' + Bb.label + ' @ ' + s + ' give ' + Math.round(1000 * Bb.a / s) + ' mm²/m, needs ' + Math.round(o.AsB) + ' mm²/m');
      add(s <= o.smax, 'Main bar spacing ' + s + ' mm (maximum ' + Math.round(o.smax) + ' mm)');
      const needY = Math.max(o.Ad || 0, o.AsY || 0);
      add(1000 * Db.a / ds >= needY, (o.AsY ? 'Long-span bars ' : 'Distribution bars ') + Db.label + ' @ ' + ds + ' give ' + Math.round(1000 * Db.a / ds) + ' mm²/m, needs ' + Math.round(needY) + ' mm²/m');
    }
  }
  return { R, issues, oks, ok: !issues.length, fc };
}

// ---------------------------------------------------------------- Quick design screen
function qFieldsHtml(list, vals, prefix) {
  const sys = DB.settings.bars === 'imperial' ? 'imperial' : 'metric', BO = E.BARS[sys].map((b) => [b.id, b.label]);
  return '<div class="fg">' + list.map(([k, label, unit, def, opts]) => {
    const val = vals[k] !== undefined ? vals[k] : (unit === 'bar' ? barsFor(sys, [def])[0] : def);
    if (unit === 'sel' || unit === 'bar') { const o = unit === 'bar' ? (BO.some((x) => x[0] === String(val)) ? BO : [[String(val), E.bar(val).label]].concat(BO)) : opts; return '<label class="f"><span>' + esc(label) + '</span><select data-' + prefix + '="' + k + '">' + o.map(([a, l]) => '<option value="' + esc(a) + '"' + (String(val) === String(a) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>'; }
    return '<label class="f"><span>' + esc(label) + (unit ? ' <em>(' + esc(unit) + ')</em>' : '') + '</span><input data-' + prefix + '="' + k + '" inputmode="decimal" value="' + esc(val) + '"></label>';
  }).join('') + '</div>';
}
function ctxHtml(ctx) {
  const L = qAreaLoads(ctx);
  return '<details class="info qctx"' + (qStore().ctxOpen ? ' open' : '') + '><summary>Building: ' + esc(L.useName.toLowerCase()) + ', ' + ctx.storeys + ' storey' + (ctx.storeys > 1 ? 's' : '') + ', ' + (ctx.roof === 'concrete' ? 'concrete roof' : 'sheet roof') + ', soil ' + ctx.qa + ' kPa' + (ctx.coastal === 'yes' ? ', near the sea' : '') + ' — tap to change</summary><div>' +
    '<div class="fg">' +
    '<label class="f"><span>Design code</span><select data-c="code">' + Object.values(E.CODES).map((c) => '<option value="' + c.id + '"' + (c.id === ctx.code ? ' selected' : '') + '>' + esc(c.short) + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Use of the building</span><select data-c="use">' + QUSE().map(([v, l]) => '<option value="' + v + '"' + (v === String(ctx.use) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Storeys</span><select data-c="storeys">' + [1, 2, 3].map((n) => '<option' + (n === +ctx.storeys ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Roof</span><select data-c="roof"><option value="light"' + (ctx.roof !== 'concrete' ? ' selected' : '') + '>Sheet roof on timber or steel</option><option value="concrete"' + (ctx.roof === 'concrete' ? ' selected' : '') + '>Flat concrete roof</option></select></label>' +
    '<label class="f"><span>Column spacing one way <em>(m)</em></span><input data-c="a" inputmode="decimal" value="' + esc(ctx.a) + '"></label>' +
    '<label class="f"><span>Column spacing other way <em>(m)</em></span><input data-c="b" inputmode="decimal" value="' + esc(ctx.b) + '"></label>' +
    '<label class="f"><span>Floor / roof slab thickness <em>(mm)</em></span><input data-c="t" inputmode="decimal" value="' + esc(ctx.t) + '"></label>' +
    '<label class="f"><span>Block walls on the beams</span><select data-c="walls">' + [['none', 'None'], ['half', 'On about half the grid lines'], ['all', 'On all grid lines']].map(([v, l]) => '<option value="' + v + '"' + (v === ctx.walls ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Allowable soil bearing <em>(kPa)</em></span><input data-c="qa" inputmode="decimal" value="' + esc(ctx.qa) + '"></label>' +
    '<label class="f"><span>Near the sea (within about 1 km)</span><select data-c="coastal"><option value="no"' + (ctx.coastal !== 'yes' ? ' selected' : '') + '>No</option><option value="yes"' + (ctx.coastal === 'yes' ? ' selected' : '') + '>Yes</option></select></label>' +
    '</div><p class="muted" style="margin:4px 0 0">Loads used: floors ' + E.fmt(L.floorD, 2) + ' kPa dead + ' + E.fmt(L.floorL, 2) + ' kPa live; roof ' + E.fmt(L.roofD, 2) + ' kPa dead + ' + E.fmt(L.roofL, 2) + ' kPa live. Soil bearing ' + ctx.qa + ' kPa is an assumption unless it comes from the soil report.</p></div></details>';
}
function bindCtx(after, set) {
  document.querySelectorAll('[data-c]').forEach((el) => { el.onchange = () => { if (set) { set(el.dataset.c, el.value); after(); return; } const s = qStore(); s.ctx = Object.assign(qCtx(), { [el.dataset.c]: el.value }); s.ctxOpen = true; qSave(s); after(); }; });
  const det = document.querySelector('.qctx'); if (det) det.ontoggle = () => qSave({ ctxOpen: det.open });
}
const QTABS = [['footing', 'Pad footing'], ['column', 'Column'], ['beam', 'Beam'], ['lintel', 'Lintel'], ['slab', 'Slab']];
function viewQuick(el, mode) {
  el = QEL[el] ? el : 'footing'; mode = mode === 'check' ? 'check' : 'design';
  const st = qStore(), v = Object.assign({}, ((st.v || {})[el]) || {}), d = Object.assign({}, ((st.d || {})[el]) || {}), ctx = qCtx(), D = QEL[el];
  shell('quick', '<h1>Quick design</h1>' +
    '<div class="tabs">' + QTABS.map(([k, l]) => '<a href="#/quick/' + k + '/' + mode + '" class="' + (k === el ? 'on' : '') + '">' + l + '</a>').join('') + '</div>' +
    '<div class="row" style="margin-bottom:10px"><a class="btn ' + (mode === 'design' ? 'sec' : 'light') + ' sm" href="#/quick/' + el + '/design">Design it for me</a><a class="btn ' + (mode === 'check' ? 'sec' : 'light') + ' sm" href="#/quick/' + el + '/check">Check what is drawn</a></div>' +
    ctxHtml(ctx) +
    '<div class="calc"><div><div class="card"><h2>' + esc(D.label) + '</h2>' + qFieldsHtml(D.inputs, v, 'q') +
    (mode === 'check' ? '<h3>Reinforcement as drawn</h3>' + qFieldsHtml(D.drawn, d, 'd') + qFieldsHtml([['fc', 'Concrete strength on the drawing (blank = default)', 'MPa', ''], ['cover', 'Cover on the drawing (blank = usual)', 'mm', '']], d, 'd') : '') +
    '</div>' + info('How this works', mode === 'design' ? 'GIRDER works out the load from the building details, designs the ' + esc(D.label.toLowerCase()) + ' to ' + esc(E.CODES[ctx.code].name) + ', and changes the sizes you entered if they do not work, telling you why. It gives the concrete strength, the steel and the materials. It is a design aid for checking and budgeting: the engineer\'s drawings govern what is built.' : 'Enter the sizes and the reinforcement shown on the drawing. GIRDER works out the load from the building details and checks each part of the design as drawn: PASS or FAIL, with the reason, and what would work instead. Loads are estimated from typical values, so a FAIL is a reason to ask the engineer, not proof of an error.') + '</div><div id="qres" class="res"></div></div>');
  const paint = () => {
    const S = qStore(); S.v = S.v || {}; S.d = S.d || {};
    document.querySelectorAll('[data-q]').forEach((x) => { v[x.dataset.q] = x.value; });
    document.querySelectorAll('[data-d]').forEach((x) => { d[x.dataset.d] = x.value; });
    S.v[el] = v; S.d[el] = d; qSave(S);
    try { $('#qres').innerHTML = mode === 'design' ? qDesignHtml(el, ctx, v) : qCheckHtml(el, ctx, v, d); bindQRes(el, ctx, v, d, mode); }
    catch (e) { $('#qres').innerHTML = '<div class="card">Could not work this out: ' + esc(e.message) + '</div>'; }
  };
  document.querySelectorAll('[data-q],[data-d]').forEach((x) => { x.oninput = paint; x.onchange = paint; });
  bindCtx(() => viewQuick(el, mode));
  paint();
}
let QLAST = null;
function qMaterials(conc, fc, extra) {
  const mix = fc <= 22 ? '1:2:4' : '1:1.5:3';
  const r = M.calcItem({ kind: 'concrete', v: { shape: 'rect', L: conc, W: 1, D: 1, n: 1, mix, waste: 5 } });
  const c = r.lines.find((l) => l.k === 'cement'), s = r.lines.find((l) => l.k === 'sand_c'), g = r.lines.find((l) => l.k === 'stone');
  return { mix, bags: Math.ceil(c.qty / 42.5), sand: s.qty, stone: g.qty };
}
function qDesignHtml(el, ctx, v) {
  const r = qDesign(el, ctx, v); QLAST = { el, r };
  const code = ctx.code, mat = qMaterials(r.conc + (r.blind || 0) * 0, r.fc);
  const load = r.ld ? '<div class="muted" style="margin-top:6px">Load on it: ' + E.fmt(r.ld.G, 0) + ' kN dead + ' + E.fmt(r.ld.Q, 0) + ' kN live (' + E.fmt(r.ld.A, 1) + ' m² of building per column)</div>' : (r.lo ? '<div class="muted" style="margin-top:6px">' + esc(r.lo.note) + '</div>' : '');
  return '<div class="card" style="border-top:8px solid ' + (r.R.ok ? '#15803D' : '#DC2626') + '">' +
    '<div class="banner ' + (r.R.ok ? 'ok' : 'bad') + '">' + (r.R.ok ? (r.changes.some((c) => /increased|enlarged/.test(c)) ? '✔ Designed — sizes changed to work (see below)' : '✔ Designed — your sizes work') : '✘ Could not find a design within the limits — ask the engineer') + '</div>' +
    '<h2>What to build</h2><ul class="qwhat">' + r.what.map((w) => '<li>' + esc(w) + '</li>').join('') + '<li>Concrete: ' + esc(fcText(code, r.fc)) + ' minimum' + (ctx.coastal === 'yes' ? ' (higher strength and cover because it is near the sea)' : '') + '</li></ul>' +
    (r.changes.length ? '<h3>Why it changed</h3><ul>' + r.changes.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul>' : '') + load +
    '<h3>Quantities' + (QN(v.n, 1) > 1 ? ' for ' + QN(v.n, 1) : '') + '</h3><div class="ctiles">' + ctile('Concrete', E.fmt(r.conc, 2) + ' m³', E.fmt(r.conc / M.YD3, 2) + ' yd³') + ctile('Steel', E.fmt(r.steel, 1) + ' kg', 'about, including laps') + (r.blind ? ctile('Blinding', E.fmt(r.blind, 2) + ' m³', '1:3:6, 50 mm') : '') + ctile('If mixed on site (' + mat.mix + ')', mat.bags + ' bags cement', E.fmt(mat.sand, 2) + ' m³ sand, ' + E.fmt(mat.stone, 2) + ' m³ stone') + '</div>' +
    '<details class="info"><summary>Checks (' + r.R.checks.filter((c) => c.ok).length + ' of ' + r.R.checks.length + ' pass)</summary><div><ul>' + r.R.checks.map((c) => '<li style="color:' + (c.ok ? '#15803D' : '#DC2626') + '">' + (c.ok ? '✔ ' : '✘ ') + esc(c.label) + ': ' + esc(c.demand) + ' / ' + esc(c.capacity) + '</li>').join('') + '</ul></div></details>' +
    '<details class="info"><summary>Show the full calculation</summary><div style="overflow:auto">' + stepsTable(r.R) + '</div></details>' +
    '<div class="row"><button class="btn" id="qsave">Save to a project</button><button class="btn sec" id="qmat">Add to a materials estimate</button><button class="btn light" id="qshare">Share</button></div>' +
    '<p class="muted" style="margin-top:8px">A design aid based on typical loads for the building you described. The engineer\'s drawings govern what is built.</p></div>';
}
function qCheckHtml(el, ctx, v, d) {
  const c = qCheck(el, ctx, v, d); QLAST = { el, c };
  let alt = '';
  if (!c.ok) { try { const r = qDesign(el, ctx, v); alt = '<h3>What would work</h3><ul>' + r.what.map((w) => '<li>' + esc(w) + '</li>').join('') + '</ul>' + (r.changes.length ? '<p class="muted">' + r.changes.map(esc).join(' ') + '</p>' : ''); } catch (e) { /* ignore */ } }
  return '<div class="card" style="border-top:8px solid ' + (c.ok ? '#15803D' : '#DC2626') + '">' +
    '<div class="banner ' + (c.ok ? 'ok' : 'bad') + '">' + (c.ok ? '✔ PASSES — the ' + esc(QEL[el].label.toLowerCase()) + ' as drawn works for this building' : '✘ DOES NOT PASS — ' + c.issues.length + ' problem' + (c.issues.length > 1 ? 's' : '') + ' found') + '</div>' +
    (c.issues.length ? '<h3>Problems</h3><ul class="qbad">' + c.issues.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') +
    '<details class="info"' + (c.ok ? ' open' : '') + '><summary>What passes (' + c.oks.length + ')</summary><div><ul class="qgood">' + c.oks.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div></details>' + alt +
    '<details class="info"><summary>Show the full calculation</summary><div style="overflow:auto">' + stepsTable(c.R) + '</div></details>' +
    '<div class="row"><button class="btn light" id="qshare">Share</button></div>' +
    '<p class="muted" style="margin-top:8px">Loads are estimated from the building details. A FAIL means: ask the engineer to show how this element was designed.</p></div>';
}
function qShareText(el, ctx, v, d, mode) {
  if (mode === 'check' && QLAST && QLAST.c) return 'GIRDER check — ' + QEL[el].label + '\n' + (QLAST.c.ok ? 'PASSES as drawn' : 'DOES NOT PASS:\n- ' + QLAST.c.issues.join('\n- '));
  if (QLAST && QLAST.r) return 'GIRDER quick design — ' + QEL[el].label + '\n- ' + QLAST.r.what.join('\n- ') + '\nConcrete ' + fcText(ctx.code, QLAST.r.fc) + '; ' + E.fmt(QLAST.r.conc, 2) + ' m³; steel about ' + E.fmt(QLAST.r.steel, 0) + ' kg';
  return '';
}
function bindQRes(el, ctx, v, d, mode) {
  if ($('#qshare')) $('#qshare').onclick = async () => { const t = qShareText(el, ctx, v, d, mode); try { if (navigator.share) await navigator.share({ title: 'GIRDER', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied'); } } catch (e) { /* cancelled */ } };
  if ($('#qsave')) $('#qsave').onclick = () => pickProjectThen((P) => {
    const r = QLAST.r, type = QEL[el].calc, now = new Date().toISOString();
    P.seq = P.seq || {}; const pre = TYPES[type].prefix; P.seq[pre] = (P.seq[pre] || 0) + 1;
    const inputs = Object.assign(defaults(type, P.code), r.inp, { name: QEL[el].label + ' (quick design)' });
    Object.keys(inputs).forEach((k) => { if (typeof inputs[k] === 'number') inputs[k] = String(Math.round(inputs[k] * 1000) / 1000); });
    const R = E.run(type, P.code, inputs);
    const c = { id: uid(), type, code: P.code, ref: pre + '-' + String(P.seq[pre]).padStart(3, '0'), status: 'Draft', created: now, updated: now, preparedBy: DB.settings.name, preparedRole: DB.settings.role, name: inputs.name, inputs, ok: R.ok, summary: R.summary };
    P.calcs.push(c); P.codeLocked = true; P.updated = now; save(); toast('Saved as ' + c.ref); go('#/p/' + P.id + '/c/' + c.id);
  }, QEL[el].calc);
  if ($('#qmat')) $('#qmat').onclick = () => {
    const r = QLAST.r, list = estimates();
    const addTo = (E1) => {
      const it = { id: uid(), kind: 'concrete', name: QEL[el].label + ' (quick design)', v: { shape: 'rect', L: String(Math.round(r.conc * 1000) / 1000), W: '1', D: '1', n: '1', mix: r.fc <= 22 ? '1:2:4' : '1:1.5:3', waste: '5', form: 'none' } };
      E1.items.push(it); E1.updated = new Date().toISOString(); save(); toast('Added to ' + E1.name); go('#/materials/' + E1.id);
    };
    if (!list.length) { const e = { id: uid(), name: 'Materials estimate 1', projectId: '', bag: 42.5, items: [], rates: {}, created: new Date().toISOString(), updated: new Date().toISOString() }; list.push(e); return addTo(e); }
    modal('<h2>Which estimate?</h2><div style="display:flex;flex-direction:column;gap:8px;margin:10px 0">' + list.map((e) => '<button class="btn sec" data-ee="' + e.id + '" style="justify-content:flex-start">' + esc(e.name) + '</button>').join('') + '</div><button class="btn light" data-n>Cancel</button>', (bg, close) => {
      bg.querySelector('[data-n]').onclick = close; bg.querySelectorAll('[data-ee]').forEach((b) => { b.onclick = () => { close(); addTo(list.find((e) => e.id === b.dataset.ee)); }; });
    });
  };
}
