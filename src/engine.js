/* GIRDER calculation engine — pure functions, no UI.
   Units: mm, kN, kNm, MPa (N/mm²), kPa (kN/m²); spans and heights in metres. */
(function (root) {
'use strict';

const ES = 200000; // MPa

// ---------------------------------------------------------------- code library
const CODES = {
  ACI: {
    id: 'ACI', short: 'ACI 318 / ASCE 7',
    name: 'ACI 318-19 (concrete) with ASCE 7-16 (loads)',
    route: 'IBC route — the basis of the Jamaica National Building Code',
    concrete: "f'c (cylinder)", fcGrades: [[20.7, '20.7 MPa (3000 psi)'], [24.1, '24.1 MPa (3500 psi)'], [27.6, '27.6 MPa (4000 psi)'], [31.0, '31.0 MPa (4500 psi)'], [34.5, '34.5 MPa (5000 psi)']],
    fcDefault: 27.6, fyGrades: [[420, '420 MPa (Grade 60)'], [280, '280 MPa (Grade 40)']], fyDefault: 420, fyvDefault: 420,
    density: 23.6, combo: '1.2D + 1.6L (or 1.4D if larger)', comboClause: 'ASCE 7-16 2.3.1 / ACI 318-19 5.3.1',
    wind: true, seismic: true
  },
  BS: {
    id: 'BS', short: 'BS 8110',
    name: 'BS 8110-1:1997 (concrete) with BS 6399 (loads)',
    route: 'British Standards — older Caribbean and UK practice',
    concrete: 'fcu (cube)', fcGrades: [[25, 'C25 (25 MPa cube)'], [30, 'C30 (30 MPa cube)'], [35, 'C35 (35 MPa cube)'], [40, 'C40 (40 MPa cube)']],
    fcDefault: 30, fyGrades: [[500, '500 MPa'], [460, '460 MPa'], [250, '250 MPa (mild steel)']], fyDefault: 500, fyvDefault: 500,
    density: 24, combo: '1.4Gk + 1.6Qk', comboClause: 'BS 8110-1 Table 2.1',
    wind: false, seismic: false
  },
  EC: {
    id: 'EC', short: 'Eurocode 2',
    name: 'EN 1992-1-1 Eurocode 2 (concrete) with EN 1990 / EN 1991 (loads)',
    route: 'Eurocodes — UK and European practice (recommended values)',
    concrete: 'fck (cylinder)', fcGrades: [[20, 'C20/25'], [25, 'C25/30'], [28, 'C28/35'], [30, 'C30/37'], [32, 'C32/40'], [35, 'C35/45']],
    fcDefault: 25, fyGrades: [[500, '500 MPa (B500)']], fyDefault: 500, fyvDefault: 500,
    density: 25, combo: '1.35Gk + 1.5Qk', comboClause: 'EN 1990 eq. 6.10',
    wind: false, seismic: false
  }
};

// Which code governs a project. Contract wording always wins; otherwise the location decides.
function selectCode(project) {
  const c = project.contractCode;
  if (c && CODES[c]) return { code: c, reason: 'The contract documents name ' + CODES[c].name + '.' };
  const loc = project.country || '';
  if (loc === 'Jamaica') return { code: 'ACI', reason: 'Jamaica: the National Building Code is based on the International Building Code, which uses ACI 318 for concrete and ASCE 7 for loads.' };
  if (loc === 'USA') return { code: 'ACI', reason: 'United States: the International Building Code uses ACI 318 and ASCE 7.' };
  if (loc === 'UK' || loc === 'Europe') return { code: 'EC', reason: loc + ': Eurocodes are the current national standards.' };
  return { code: '', reason: 'Location has no default code. Choose the code named in the contract.' };
}

// ---------------------------------------------------------------- bars
const BARS = {
  metric: [8, 10, 12, 16, 20, 25, 32].map((d) => ({ id: String(d), label: d + ' mm', d, a: Math.PI * d * d / 4 })),
  imperial: [['#3', 9.5, 71], ['#4', 12.7, 129], ['#5', 15.9, 199], ['#6', 19.1, 284], ['#7', 22.2, 387], ['#8', 25.4, 510], ['#9', 28.7, 645]].map(([id, d, a]) => ({ id, label: id + ' (' + d + ' mm)', d, a }))
};
function bar(id) {
  const all = BARS.metric.concat(BARS.imperial);
  return all.find((b) => b.id === String(id)) || BARS.metric.find((b) => b.id === '16');
}

// ---------------------------------------------------------------- helpers
const r0 = (x) => Math.round(x);
const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
function fmt(x, dp) {
  if (x === null || x === undefined || !isFinite(x)) return '—';
  const p = dp === undefined ? (Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2) : dp;
  return Number(x).toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p });
}
function num(v, d) { const n = parseFloat(v); return isFinite(n) ? n : d; }

function Result(code, type) {
  const R = { code, type, steps: [], checks: [], warns: [], summary: [], out: {}, ok: true };
  R.head = (t) => R.steps.push({ head: t });
  R.step = (label, expr, value, clause) => R.steps.push({ label, expr: expr || '', value, clause: clause || '' });
  R.check = (label, demand, capacity, ok, clause, note) => { const c = { label, demand, capacity, ok: !!ok, clause: clause || '', note: note || '' }; R.checks.push(c); R.steps.push({ check: c }); if (!ok) R.ok = false; };
  R.warn = (t) => R.warns.push(t);
  R.fail = (t) => { R.warns.push(t); R.ok = false; };
  return R;
}

// Factored gravity load for the code
function ultimate(code, G, Q) {
  if (code === 'ACI') {
    const a = 1.4 * G, b = 1.2 * G + 1.6 * Q;
    return b >= a ? { w: b, expr: '1.2 × ' + fmt(G, 2) + ' + 1.6 × ' + fmt(Q, 2) } : { w: a, expr: '1.4 × ' + fmt(G, 2) };
  }
  if (code === 'BS') return { w: 1.4 * G + 1.6 * Q, expr: '1.4 × ' + fmt(G, 2) + ' + 1.6 × ' + fmt(Q, 2) };
  return { w: 1.35 * G + 1.5 * Q, expr: '1.35 × ' + fmt(G, 2) + ' + 1.5 × ' + fmt(Q, 2) };
}

const beta1 = (fc) => Math.max(0.65, Math.min(0.85, 0.85 - 0.05 * (fc - 28) / 7));
const fctm = (fck) => 0.3 * Math.pow(fck, 2 / 3);

// ---------------------------------------------------------------- flexure (singly reinforced rectangle)
// M in kNm, b, d, h in mm. member: 'beam' | 'slab'
function flexure(code, R, M, b, d, h, fc, fy, member, tag) {
  const Mn = M * 1e6;
  let As = 0, ok = true;
  const T = tag ? ' (' + tag + ')' : '';
  if (code === 'ACI') {
    const phi = 0.9;
    const Rn = Mn / (phi * b * d * d);
    const inner = 1 - 2 * Rn / (0.85 * fc);
    R.step('Rn' + T, 'Mu / (φ b d²), φ = 0.9', fmt(Rn, 3) + ' MPa', 'ACI 318-19 21.2.2, 22.2');
    if (inner < 0) { R.fail('Section too small for the moment' + T + ': increase depth or width.'); return { As: NaN, ok: false }; }
    const rho = 0.85 * fc / fy * (1 - Math.sqrt(inner));
    As = rho * b * d;
    R.step('ρ required' + T, '0.85f\'c/fy [1 − √(1 − 2Rn/0.85f\'c)]', fmt(rho, 5), 'ACI 318-19 22.2');
    const a = As * fy / (0.85 * fc * b), c = a / beta1(fc), et = 0.003 * (d - c) / c;
    R.step('Net tensile strain εt' + T, '0.003 (d − c) / c, c = ' + fmt(c, 1) + ' mm', fmt(et, 4), 'ACI 318-19 21.2.2');
    R.check('Tension-controlled section' + T, 'εt = ' + fmt(et, 4), '≥ 0.005', et >= 0.005, 'ACI 318-19 Table 21.2.2', et < 0.005 ? 'Increase depth (compression steel is not covered in this version).' : '');
    ok = et >= 0.005;
  } else if (code === 'BS') {
    const K = Mn / (fc * b * d * d);
    R.step('K' + T, 'M / (fcu b d²)', fmt(K, 4), 'BS 8110-1 3.4.4.4');
    if (K > 0.156) { R.check('K ≤ K′' + T, fmt(K, 3), '0.156', false, 'BS 8110-1 3.4.4.4', 'Compression steel needed: increase depth.'); return { As: NaN, ok: false }; }
    const z = Math.min(d * (0.5 + Math.sqrt(0.25 - K / 0.9)), 0.95 * d);
    As = Mn / (0.95 * fy * z);
    R.step('Lever arm z' + T, 'd [0.5 + √(0.25 − K/0.9)] ≤ 0.95d', fmt(z, 0) + ' mm', 'BS 8110-1 3.4.4.4');
    R.check('K ≤ K′ (no compression steel)' + T, fmt(K, 3), '0.156', true, 'BS 8110-1 3.4.4.4');
  } else {
    const K = Mn / (b * d * d * fc);
    R.step('K' + T, 'M / (b d² fck)', fmt(K, 4), 'EN 1992-1-1 6.1');
    if (K > 0.167) { R.check('K ≤ K′' + T, fmt(K, 3), '0.167', false, 'EN 1992-1-1 5.5', 'Compression steel needed: increase depth.'); return { As: NaN, ok: false }; }
    const z = Math.min(d / 2 * (1 + Math.sqrt(1 - 3.53 * K)), 0.95 * d);
    As = Mn / (0.87 * fy * z);
    R.step('Lever arm z' + T, 'd/2 [1 + √(1 − 3.53K)] ≤ 0.95d', fmt(z, 0) + ' mm', 'EN 1992-1-1 6.1');
    R.check('K ≤ K′ (no compression steel)' + T, fmt(K, 3), '0.167', true, 'EN 1992-1-1 5.5');
  }
  R.step('As required' + T, '', fmt(As, 0) + ' mm²', '');
  return { As, ok };
}

function asMin(code, R, b, d, h, fc, fy, member, tag) {
  let v, expr, clause;
  const T = tag ? ' (' + tag + ')' : '';
  if (code === 'ACI') {
    if (member === 'slab') { const r = fy >= 420 ? Math.max(0.0018 * 420 / fy, 0.0014) : 0.0020; v = r * b * h; expr = fmt(r, 4) + ' × b × h'; clause = 'ACI 318-19 7.6.1.1'; }
    else { v = Math.max(0.25 * Math.sqrt(fc) / fy, 1.4 / fy) * b * d; expr = 'max(0.25√f\'c, 1.4) / fy × b × d'; clause = 'ACI 318-19 9.6.1.2'; }
  } else if (code === 'BS') {
    const r = fy >= 460 ? 0.0013 : 0.0024; v = r * b * h; expr = (r * 100) + '% × b × h'; clause = 'BS 8110-1 Table 3.25';
  } else {
    v = Math.max(0.26 * fctm(fc) / fy, 0.0013) * b * d; expr = 'max(0.26 fctm/fyk, 0.0013) × b × d'; clause = 'EN 1992-1-1 9.2.1.1 (9.1N)';
  }
  R.step('As minimum' + T, expr, fmt(v, 0) + ' mm²', clause);
  return v;
}
function asMaxRatio(code, member) { return code === 'ACI' ? (member === 'column' ? 0.08 : 0.04) : (code === 'BS' ? (member === 'column' ? 0.06 : 0.04) : 0.04); }

// Pick a number of bars of the chosen size and check they fit in one layer
function provideBars(R, Asreq, b, cover, link, barId, agg, label) {
  const B = bar(barId);
  const n = Math.max(2, Math.ceil(Asreq / B.a));
  const clear = n > 1 ? (b - 2 * cover - 2 * link - n * B.d) / (n - 1) : 999;
  const minClear = Math.max(B.d, 25, (agg || 20) + 5);
  const fits = clear >= minClear;
  let note = '';
  if (!fits) {
    const fam = BARS[/^#/.test(B.id) ? 'imperial' : 'metric'];
    const alt = fam.filter((x) => x.d > B.d).find((x) => { const m = Math.max(2, Math.ceil(Asreq / x.a)); return m === 1 || (b - 2 * cover - 2 * link - m * x.d) / (m - 1) >= Math.max(x.d, 25, (agg || 20) + 5); });
    note = alt ? 'Try ' + Math.max(2, Math.ceil(Asreq / alt.a)) + ' × ' + alt.label + ', which fits in one layer, or widen the section.' : 'No bar size fits in one layer: widen the section.';
  }
  R.check(label + ': ' + n + ' × ' + B.label + ' fit in one layer', 'clear gap ' + fmt(clear, 0) + ' mm', '≥ ' + fmt(minClear, 0) + ' mm', fits, '', note);
  return { n, bar: B, As: n * B.a, text: n + ' × ' + B.label, fits };
}

// ---------------------------------------------------------------- beam shear (with links)
function beamShear(code, R, V, b, d, h, Ast, fc, fyv, legs, linkId) {
  const L = bar(linkId), Asv = legs * L.a, Vn = V * 1e3;
  let AsvS = 0, smax, ok = true;
  R.head('Shear');
  if (code === 'ACI') {
    const phi = 0.75, sf = Math.min(Math.sqrt(fc), 8.3), fyt = Math.min(fyv, 420);
    const Vc = 0.17 * sf * b * d;
    R.step('Vc', '0.17 λ √f\'c b d', fmt(Vc / 1e3, 1) + ' kN', 'ACI 318-19 Table 22.5.5.1(a)');
    const Vsmax = 0.66 * sf * b * d;
    const Vs = Math.max(0, Vn / phi - Vc);
    R.step('Vs required', 'Vu/φ − Vc, φ = 0.75', fmt(Vs / 1e3, 1) + ' kN', 'ACI 318-19 22.5.1.1');
    R.check('Section size for shear', 'Vs = ' + fmt(Vs / 1e3, 1) + ' kN', '≤ 0.66√f\'c b d = ' + fmt(Vsmax / 1e3, 1) + ' kN', Vs <= Vsmax, 'ACI 318-19 22.5.1.2', Vs > Vsmax ? 'Increase section size.' : '');
    ok = Vs <= Vsmax;
    const avmin = Math.max(0.062 * sf, 0.35) * b / fyt;
    if (Vn <= phi * Vc && h <= 250) {
      // shallow members (lintels): no minimum shear reinforcement needed where Vu ≤ φVc
      AsvS = 1e-6; smax = Math.max(d, 150);
      R.step('Shear reinforcement', 'Vu ≤ φVc and h ≤ 250 mm: not required by the code', 'nominal links to hold the bars', 'ACI 318-19 Table 9.6.3.1(b)');
    } else {
      AsvS = Math.max(Vs / (fyt * d), avmin);
      R.step('Av/s required', 'max(Vs/(fyt d), Av,min/s)', fmt(AsvS, 3) + ' mm²/mm', 'ACI 318-19 22.5.8.5, 9.6.3.4');
      smax = Vs > 0.33 * sf * b * d ? Math.min(d / 4, 300) : Math.min(d / 2, 600);
      R.step('Maximum link spacing', Vs > 0.33 * sf * b * d ? 'd/4 ≤ 300' : 'd/2 ≤ 600', fmt(smax, 0) + ' mm', 'ACI 318-19 9.7.6.2.2');
    }
    R.out.shearCap = (phi * (Vc + 0)) / 1e3;
  } else if (code === 'BS') {
    const v = Vn / (b * d), vmax = Math.min(0.8 * Math.sqrt(fc), 5);
    R.step('Shear stress v', 'V / (b d)', fmt(v, 2) + ' MPa', 'BS 8110-1 3.4.5.2');
    R.check('v ≤ maximum', fmt(v, 2) + ' MPa', fmt(vmax, 2) + ' MPa', v <= vmax, 'BS 8110-1 3.4.5.2', v > vmax ? 'Increase section size.' : '');
    ok = v <= vmax;
    const p = Math.min(100 * Ast / (b * d), 3), dd = Math.max(Math.pow(400 / d, 0.25), 1), fcf = Math.pow(Math.min(fc, 40) / 25, 1 / 3);
    const vc = 0.79 * Math.pow(p, 1 / 3) * dd / 1.25 * fcf;
    R.step('Concrete shear stress vc', '0.79 (100As/bd)^⅓ (400/d)^¼ / 1.25 × (fcu/25)^⅓', fmt(vc, 2) + ' MPa', 'BS 8110-1 Table 3.8');
    if (v <= vc + 0.4) { AsvS = 0.4 * b / (0.95 * fyv); R.step('Asv/sv (minimum links)', '0.4 b / (0.95 fyv)', fmt(AsvS, 3) + ' mm²/mm', 'BS 8110-1 Table 3.7'); }
    else { AsvS = b * (v - vc) / (0.95 * fyv); R.step('Asv/sv (design links)', 'b (v − vc) / (0.95 fyv)', fmt(AsvS, 3) + ' mm²/mm', 'BS 8110-1 Table 3.7'); }
    smax = 0.75 * d;
    R.step('Maximum link spacing', '0.75 d', fmt(smax, 0) + ' mm', 'BS 8110-1 3.4.5.5');
  } else {
    const k = Math.min(1 + Math.sqrt(200 / d), 2), rho = Math.min(Ast / (b * d), 0.02);
    const vmin = 0.035 * Math.pow(k, 1.5) * Math.sqrt(fc);
    const VRdc = Math.max(0.12 * k * Math.pow(100 * rho * fc, 1 / 3), vmin) * b * d;
    R.step('VRd,c', '[0.12 k (100 ρl fck)^⅓ ≥ vmin] b d', fmt(VRdc / 1e3, 1) + ' kN', 'EN 1992-1-1 6.2.2 (6.2)');
    const z = 0.9 * d, nu1 = 0.6 * (1 - fc / 250), fcd = 0.85 * fc / 1.5, fywd = 0.87 * fyv;
    const VmaxAt = (th) => b * z * nu1 * fcd / (1 / Math.tan(th) + Math.tan(th));
    const th25 = Math.atan(1 / 2.5);
    let cot = 2.5;
    if (Vn > VmaxAt(th25)) {
      if (Vn > VmaxAt(Math.PI / 4)) { R.check('Concrete strut capacity VRd,max', fmt(V, 1) + ' kN', fmt(VmaxAt(Math.PI / 4) / 1e3, 1) + ' kN', false, 'EN 1992-1-1 6.2.3 (6.9)', 'Increase section size.'); ok = false; cot = 1; }
      else { const th = 0.5 * Math.asin(Vn / (0.5 * b * z * nu1 * fcd)); cot = 1 / Math.tan(th); }
    }
    R.step('Strut angle', 'cot θ', fmt(cot, 2), 'EN 1992-1-1 6.2.3');
    if (ok) R.check('Concrete strut capacity VRd,max', fmt(V, 1) + ' kN', fmt(VmaxAt(Math.atan(1 / cot)) / 1e3, 1) + ' kN', true, 'EN 1992-1-1 6.2.3 (6.9)');
    const minr = 0.08 * Math.sqrt(fc) / fyv * b;
    AsvS = Math.max(Vn / (z * fywd * cot), minr);
    R.step('Asw/s required', 'max(VEd / (z fywd cot θ), 0.08√fck/fyk × bw)', fmt(AsvS, 3) + ' mm²/mm', 'EN 1992-1-1 6.2.3 (6.8), 9.2.2 (9.5N)');
    smax = 0.75 * d;
    R.step('Maximum link spacing', '0.75 d', fmt(smax, 0) + ' mm', 'EN 1992-1-1 9.2.2 (9.6N)');
  }
  let s = Math.floor(Math.min(Asv / AsvS, smax) / 25) * 25;
  if (s < 75) { R.fail('Links at ' + legs + ' legs of ' + L.label + ' would need spacing under 75 mm: use a larger link or more legs.'); s = Math.max(s, 0); ok = false; }
  R.step('Link spacing provided', legs + ' legs × ' + L.label + ' (Asv = ' + fmt(Asv, 0) + ' mm²)', s + ' mm', '');
  return { s, text: L.label + ' links, ' + legs + ' legs @ ' + s + ' mm', ok };
}

// ---------------------------------------------------------------- span / depth deflection check
// support: ss | end | int | cant
function deflection(code, R, member, support, Lm, b, d, h, fc, fy, AsReq, AsProv, Mk) {
  R.head('Deflection (span / depth)');
  const L = Lm * 1000;
  if (code === 'ACI') {
    const div = member === 'slab' ? { ss: 20, end: 24, int: 28, cant: 10 }[support] : { ss: 16, end: 18.5, int: 21, cant: 8 }[support];
    const mod = fy === 420 ? 1 : 0.4 + fy / 700;
    const hmin = L / div * mod;
    R.check('Overall depth h ≥ minimum', 'h = ' + fmt(h, 0) + ' mm', 'L/' + div + (mod !== 1 ? ' × ' + fmt(mod, 2) : '') + ' = ' + fmt(hmin, 0) + ' mm', h >= hmin, member === 'slab' ? 'ACI 318-19 Table 7.3.1.1' : 'ACI 318-19 Table 9.3.1.1', h < hmin ? 'Deeper section, or calculate deflections directly.' : '');
    return;
  }
  if (code === 'BS') {
    const basic = { ss: 20, end: 26, int: 26, cant: 7 }[support];
    const fs = 2 / 3 * fy * AsReq / AsProv;
    const Mbd = Mk * 1e6 / (b * d * d);
    const mf = Math.min(0.55 + (477 - fs) / (120 * (0.9 + Mbd)), 2);
    let allow = basic * mf; if (Lm > 10 && support !== 'cant') allow *= 10 / Lm;
    R.step('Service stress fs', '⅔ fy As,req / As,prov', fmt(fs, 0) + ' MPa', 'BS 8110-1 Table 3.10');
    R.step('Modification factor', '0.55 + (477 − fs) / (120 (0.9 + M/bd²)) ≤ 2', fmt(mf, 2), 'BS 8110-1 Table 3.10');
    R.check('Span / effective depth', fmt(L / d, 1), '≤ ' + basic + ' × ' + fmt(mf, 2) + ' = ' + fmt(allow, 1), L / d <= allow, 'BS 8110-1 3.4.6, Table 3.9');
    return;
  }
  const K = { ss: 1.0, end: 1.3, int: 1.5, cant: 0.4 }[support];
  const rho0 = Math.sqrt(fc) / 1000, rho = Math.max(AsReq / (b * d), 1e-6);
  let base = rho <= rho0 ? K * (11 + 1.5 * Math.sqrt(fc) * rho0 / rho + 3.2 * Math.sqrt(fc) * Math.pow(rho0 / rho - 1, 1.5))
                         : K * (11 + 1.5 * Math.sqrt(fc) * rho0 / rho);
  const sf = Math.min(500 / (fy * AsReq / AsProv), 1.5);
  let allow = base * sf; if (Lm > 7 && support !== 'cant') allow *= 7 / Lm;
  R.step('Basic span / depth', 'EN 1992-1-1 eq. 7.16, K = ' + K + ', ρ = ' + fmt(rho * 100, 3) + '%', fmt(base, 1), 'EN 1992-1-1 7.4.2');
  R.check('Span / effective depth', fmt(L / d, 1), '≤ ' + fmt(allow, 1), L / d <= allow, 'EN 1992-1-1 7.4.2 (7.16)');
}

// moment / shear coefficients. Returns {sag, hog, V} in kNm, kN for UDL w (kN/m) on span L (m)
function coefficients(code, R, member, support, w, L) {
  const F = w * L;
  if (support === 'ss') { R.step('Moment (simply supported)', 'w L² / 8', fmt(w * L * L / 8, 1) + ' kNm', ''); return { sag: w * L * L / 8, hog: 0, V: F / 2, vExpr: 'w L / 2' }; }
  if (support === 'cant') { R.step('Moment (cantilever)', 'w L² / 2', fmt(w * L * L / 2, 1) + ' kNm', ''); return { sag: 0, hog: w * L * L / 2, V: F, vExpr: 'w L' }; }
  if (code === 'ACI') {
    const cl = 'ACI 318-19 6.5.2';
    if (support === 'end') { R.step('Span moment', 'w Ln² / 11', fmt(w * L * L / 11, 1) + ' kNm', cl); R.step('First interior support moment', 'w Ln² / 9', fmt(w * L * L / 9, 1) + ' kNm', cl); return { sag: w * L * L / 11, hog: w * L * L / 9, V: 1.15 * F / 2, vExpr: '1.15 w Ln / 2' }; }
    R.step('Span moment', 'w Ln² / 16', fmt(w * L * L / 16, 1) + ' kNm', cl); R.step('Support moment', 'w Ln² / 11', fmt(w * L * L / 11, 1) + ' kNm', cl);
    return { sag: w * L * L / 16, hog: w * L * L / 11, V: F / 2, vExpr: 'w Ln / 2' };
  }
  if (code === 'BS') {
    const slab = member === 'slab', cl = slab ? 'BS 8110-1 Table 3.12' : 'BS 8110-1 Table 3.5';
    R.warn('Coefficient table assumes three or more roughly equal spans and characteristic imposed load not more than the dead load (beams: Qk ≤ Gk; slabs: Qk ≤ 1.25Gk).');
    if (support === 'end') {
      const a = slab ? 0.086 : 0.09, c = slab ? 0.086 : 0.11, v = 0.6;
      R.step('Span moment', a + ' F L', fmt(a * F * L, 1) + ' kNm', cl); R.step('First interior support moment', c + ' F L', fmt(c * F * L, 1) + ' kNm', cl);
      return { sag: a * F * L, hog: c * F * L, V: v * F, vExpr: v + ' F' };
    }
    const a = slab ? 0.063 : 0.07, c = slab ? 0.063 : 0.08, v = slab ? 0.5 : 0.55;
    R.step('Span moment', a + ' F L', fmt(a * F * L, 1) + ' kNm', cl); R.step('Support moment', c + ' F L', fmt(c * F * L, 1) + ' kNm', cl);
    return { sag: a * F * L, hog: c * F * L, V: v * F, vExpr: v + ' F' };
  }
  return null; // Eurocode: no coefficient table
}

// ---------------------------------------------------------------- BEAM
function beam(code, p) {
  const R = Result(code, 'beam');
  const C = CODES[code];
  const b = num(p.b, 230), h = num(p.h, 450), cover = num(p.cover, 40), L = num(p.L, 5), fc = num(p.fc, C.fcDefault), fy = num(p.fy, C.fyDefault), fyv = num(p.fyv, C.fyvDefault);
  const link = bar(p.link || '10'), main = bar(p.bar || '16'), top = bar(p.topBar || p.bar || '12');
  const dens = num(p.density, C.density), legs = num(p.legs, 2);
  R.head('Loads');
  const sw = b * h / 1e6 * dens;
  const trib = num(p.trib, 0), gkA = num(p.gkA, 0), qkA = num(p.qkA, 0);
  const G = num(p.gk, 0) + sw + trib * gkA, Q = num(p.qk, 0) + trib * qkA;
  R.step('Self-weight', fmt(b / 1000, 3) + ' × ' + fmt(h / 1000, 3) + ' × ' + dens, fmt(sw, 2) + ' kN/m', '');
  if (trib) R.step('From floor / roof', fmt(trib, 2) + ' m × (' + fmt(gkA) + ' dead, ' + fmt(qkA) + ' live) kPa', fmt(trib * gkA, 2) + ' + ' + fmt(trib * qkA, 2) + ' kN/m', '');
  R.step('Characteristic loads', 'dead G, live Q', 'G = ' + fmt(G, 2) + ', Q = ' + fmt(Q, 2) + ' kN/m', '');
  const u = ultimate(code, G, Q);
  R.step('Design load w', u.expr, fmt(u.w, 2) + ' kN/m', C.comboClause);
  R.out.w = u.w;
  R.head('Design moments and shear');
  let M;
  if (p.support === 'user') {
    M = { sag: num(p.Msag, 0), hog: num(p.Mhog, 0), V: num(p.V, 0) };
    R.step('From analysis (entered)', 'design values', 'M+ = ' + fmt(M.sag, 1) + ' kNm, M− = ' + fmt(M.hog, 1) + ' kNm, V = ' + fmt(M.V, 1) + ' kN', '');
  } else {
    M = coefficients(code, R, 'beam', p.support || 'ss', u.w, L);
    if (!M) { R.fail('Eurocode 2 has no moment coefficient table. Set Support to "From analysis" and enter the design moments and shear.'); return R; }
    R.step('Design shear V', M.vExpr, fmt(M.V, 1) + ' kN', '');
  }
  const d = h - cover - link.d - main.d / 2, dT = h - cover - link.d - top.d / 2;
  R.step('Effective depth d (bottom / top)', 'h − cover − link − bar/2', fmt(d, 0) + ' / ' + fmt(dT, 0) + ' mm', '');
  R.head('Bending — bottom steel');
  const amin = asMin(code, R, b, d, h, fc, fy, 'beam', 'bottom');
  let fb = { As: 0, ok: true };
  if (M.sag > 0) fb = flexure(code, R, M.sag, b, d, h, fc, fy, 'beam', 'span');
  const AsB = fb.ok ? Math.max(fb.As || 0, amin) : amin;
  const pb = provideBars(R, AsB, b, cover, link.d, main.id, num(p.agg, 20), 'Bottom');
  R.check('Bottom steel provided', fmt(pb.As, 0) + ' mm²', '≥ ' + fmt(AsB, 0) + ' mm²', pb.As >= AsB && fb.ok, '');
  R.head('Bending — top steel');
  let ft = { As: 0, ok: true };
  const aminT = M.hog > 0 ? asMin(code, R, b, dT, h, fc, fy, 'beam', 'top') : 0;
  if (M.hog > 0) ft = flexure(code, R, M.hog, b, dT, h, fc, fy, 'beam', 'support');
  else R.step('Top steel', 'no hogging moment — hanger bars', '2 × ' + top.label, '');
  const AsT = ft.ok ? Math.max(ft.As || 0, aminT) : aminT;
  const pt = M.hog > 0 ? provideBars(R, AsT, b, cover, link.d, top.id, num(p.agg, 20), 'Top') : { n: 2, bar: top, As: 2 * top.a, text: '2 × ' + top.label };
  if (M.hog > 0) R.check('Top steel provided', fmt(pt.As, 0) + ' mm²', '≥ ' + fmt(AsT, 0) + ' mm²', pt.As >= AsT && ft.ok, '');
  const amax = asMaxRatio(code, 'beam') * b * h;
  R.check('Maximum steel', fmt(pb.As + pt.As, 0) + ' mm²', '≤ ' + fmt(amax, 0) + ' mm²', pb.As + pt.As <= amax, code === 'ACI' ? 'ACI 318-19 (tension-controlled limit governs)' : code === 'BS' ? 'BS 8110-1 3.12.6.1' : 'EN 1992-1-1 9.2.1.1(3)');
  const support = p.support === 'user' ? (p.defl || 'ss') : (p.support || 'ss');
  const tensionAtSupport = (support === 'ss' || support === 'user') ? pb.As : pt.As;
  const sh = beamShear(code, R, M.V, b, support === 'cant' ? dT : d, h, tensionAtSupport, fc, fyv, legs, link.id);
  if (support === 'cant') deflection(code, R, 'beam', 'cant', L, b, dT, h, fc, fy, Math.max(AsT, 1), pt.As, M.hog);
  else deflection(code, R, 'beam', support, L, b, d, h, fc, fy, Math.max(AsB, 1), pb.As, M.sag);
  R.summary.push(fb.ok ? 'Bottom: ' + pb.text + ' (' + fmt(pb.As, 0) + ' mm²)' : 'Bottom: section too small for the span moment');
  R.summary.push(ft.ok ? 'Top: ' + pt.text + ' (' + fmt(pt.As, 0) + ' mm²)' : 'Top: section too small for the support moment');
  R.summary.push('Shear: ' + sh.text);
  R.out = Object.assign(R.out, { M, AsB, AsT, bottom: pb.text, top: pt.text, links: sh.text, pb: { n: pb.n, id: pb.bar.id, fits: pb.fits !== false }, pt: { n: pt.n, id: pt.bar.id, fits: pt.fits !== false }, lk: { id: link.id, s: sh.s, legs }, w: u.w });
  return R;
}

// ---------------------------------------------------------------- ONE-WAY SLAB (per metre width)
function slab(code, p) {
  const R = Result(code, 'slab');
  const C = CODES[code];
  const b = 1000, h = num(p.h, 150), cover = num(p.cover, 25), L = num(p.L, 3.5), fc = num(p.fc, C.fcDefault), fy = num(p.fy, C.fyDefault);
  const main = bar(p.bar || '12'), dist = bar(p.distBar || '10'), dens = num(p.density, C.density);
  R.head('Loads (per metre width)');
  const sw = h / 1000 * dens;
  const G = sw + num(p.gkA, 0), Q = num(p.qkA, 0);
  R.step('Self-weight', fmt(h / 1000, 3) + ' × ' + dens, fmt(sw, 2) + ' kPa', '');
  R.step('Characteristic loads', 'dead G (incl. finishes), live Q', 'G = ' + fmt(G, 2) + ', Q = ' + fmt(Q, 2) + ' kPa', '');
  const u = ultimate(code, G, Q);
  R.step('Design load w', u.expr, fmt(u.w, 2) + ' kN/m per m', C.comboClause);
  R.head('Design moments and shear');
  const support = p.support || 'ss';
  let M;
  if (support === 'user') M = { sag: num(p.Msag, 0), hog: num(p.Mhog, 0), V: num(p.V, 0) };
  else {
    M = coefficients(code, R, 'slab', support, u.w, L);
    if (!M) { R.fail('Eurocode 2 has no moment coefficient table. Set Support to "From analysis" and enter the design moments and shear per metre.'); return R; }
    if (code === 'BS' && support === 'end') M.V = 0.6 * u.w * L;
  }
  R.step('Design shear V', '', fmt(M.V, 1) + ' kN/m', '');
  const d = h - cover - main.d / 2;
  R.step('Effective depth d', 'h − cover − bar/2', fmt(d, 0) + ' mm', '');
  const amin = asMin(code, R, b, d, h, fc, fy, 'slab', '');
  const smax = code === 'ACI' ? Math.min(3 * h, 450) : code === 'BS' ? Math.min(3 * d, 750) : Math.min(3 * h, 400);
  const smaxClause = code === 'ACI' ? 'ACI 318-19 7.7.2.3' : code === 'BS' ? 'BS 8110-1 3.12.11.2.7' : 'EN 1992-1-1 9.3.1.1(3)';
  function spacing(As, B, tag) {
    let s = Math.floor(Math.min(1000 * B.a / As, smax) / 25) * 25;
    if (s < 75) { R.fail(tag + ': bars would be closer than 75 mm — use a larger bar or deeper slab.'); s = 75; }
    return { s, As: 1000 * B.a / s, text: B.label + ' @ ' + s + ' mm c/c' };
  }
  R.head('Bending — main steel (bottom, span)');
  const fb = M.sag > 0 ? flexure(code, R, M.sag, b, d, h, fc, fy, 'slab', 'span') : { As: 0, ok: true };
  const AsB = fb.ok ? Math.max(fb.As || 0, amin) : amin;
  const sb = spacing(AsB, main, 'Bottom');
  R.check('Bottom steel ' + sb.text, fmt(sb.As, 0) + ' mm²/m', '≥ ' + fmt(AsB, 0) + ' mm²/m', sb.As >= AsB && fb.ok, smaxClause, 'Maximum spacing ' + fmt(smax, 0) + ' mm');
  let st = null, AsT = 0;
  if (M.hog > 0) {
    R.head('Bending — top steel (support)');
    const ft = flexure(code, R, M.hog, b, d, h, fc, fy, 'slab', 'support');
    AsT = ft.ok ? Math.max(ft.As || 0, amin) : amin;
    st = spacing(AsT, main, 'Top');
    st.ok = ft.ok;
    R.check('Top steel ' + st.text, fmt(st.As, 0) + ' mm²/m', '≥ ' + fmt(AsT, 0) + ' mm²/m', st.As >= AsT && ft.ok, smaxClause);
  }
  R.head('Distribution steel');
  let Ad, dc;
  if (code === 'ACI') { const r = fy >= 420 ? Math.max(0.0018 * 420 / fy, 0.0014) : 0.002; Ad = r * b * h; dc = 'ACI 318-19 24.4.3.2'; }
  else if (code === 'BS') { Ad = (fy >= 460 ? 0.0013 : 0.0024) * b * h; dc = 'BS 8110-1 Table 3.25'; }
  else { Ad = Math.max(0.2 * sb.As, amin); dc = 'EN 1992-1-1 9.3.1.1(2)'; }
  const sdmax = code === 'ACI' ? Math.min(5 * h, 450) : code === 'BS' ? Math.min(3 * d, 750) : Math.min(3.5 * h, 450);
  let sd = Math.floor(Math.min(1000 * dist.a / Ad, sdmax) / 25) * 25;
  R.step('Distribution steel', fmt(Ad, 0) + ' mm²/m required', dist.label + ' @ ' + sd + ' mm c/c (' + fmt(1000 * dist.a / sd, 0) + ' mm²/m)', dc);
  R.head('Shear (no links)');
  const As = support === 'cant' ? (st ? st.As : sb.As) : (support === 'ss' ? sb.As : (st ? st.As : sb.As));
  const Vn = M.V * 1e3;
  if (code === 'ACI') {
    const lam = Math.min(Math.sqrt(2 / (1 + 0.004 * d)), 1), rw = As / (b * d);
    const Vc = Math.min(0.66 * lam * Math.pow(rw, 1 / 3) * Math.sqrt(fc), 0.42 * Math.sqrt(fc)) * b * d;
    R.step('φVc', '0.75 × 0.66 λs ρw^⅓ √f\'c b d', fmt(0.75 * Vc / 1e3, 1) + ' kN/m', 'ACI 318-19 Table 22.5.5.1(c)');
    R.check('Shear without links', fmt(M.V, 1) + ' kN/m', '≤ ' + fmt(0.75 * Vc / 1e3, 1) + ' kN/m', Vn <= 0.75 * Vc, 'ACI 318-19 7.5.3', Vn > 0.75 * Vc ? 'Thicken the slab.' : '');
  } else if (code === 'BS') {
    const pp = Math.min(100 * As / (b * d), 3), vc = 0.79 * Math.pow(pp, 1 / 3) * Math.max(Math.pow(400 / d, 0.25), 0.67) / 1.25 * Math.pow(Math.min(fc, 40) / 25, 1 / 3);
    const v = Vn / (b * d);
    R.step('vc', '0.79 (100As/bd)^⅓ (400/d)^¼ / 1.25 × (fcu/25)^⅓', fmt(vc, 2) + ' MPa', 'BS 8110-1 Table 3.8');
    R.check('Shear stress v ≤ vc', fmt(v, 2) + ' MPa', '≤ ' + fmt(vc, 2) + ' MPa', v <= vc, 'BS 8110-1 3.5.5.2', v > vc ? 'Thicken the slab.' : '');
  } else {
    const k = Math.min(1 + Math.sqrt(200 / d), 2), rho = Math.min(As / (b * d), 0.02);
    const V = Math.max(0.12 * k * Math.pow(100 * rho * fc, 1 / 3), 0.035 * Math.pow(k, 1.5) * Math.sqrt(fc)) * b * d;
    R.check('VEd ≤ VRd,c', fmt(M.V, 1) + ' kN/m', '≤ ' + fmt(V / 1e3, 1) + ' kN/m', Vn <= V, 'EN 1992-1-1 6.2.2 (6.2)', Vn > V ? 'Thicken the slab.' : '');
  }
  const ds = support === 'user' ? (p.defl || 'ss') : support;
  if (ds === 'cant') deflection(code, R, 'slab', 'cant', L, b, d, h, fc, fy, Math.max(AsT, 1), st ? st.As : sb.As, M.hog);
  else deflection(code, R, 'slab', ds, L, b, d, h, fc, fy, Math.max(AsB, 1), sb.As, M.sag);
  R.summary.push(fb.ok ? 'Bottom (main): ' + sb.text : 'Slab too thin for the span moment');
  if (st) R.summary.push(st.ok ? 'Top over supports: ' + st.text : 'Slab too thin for the support moment');
  R.summary.push('Distribution: ' + dist.label + ' @ ' + sd + ' mm c/c');
  R.out = Object.assign(R.out, { M, bottom: sb.text, top: st ? st.text : '', dist: dist.label + ' @ ' + sd, sb: { id: main.id, s: sb.s }, st: st ? { id: main.id, s: st.s } : null, sd: { id: dist.id, s: sd }, AsB, AsT, d, smax, Ad, w: u.w });
  return R;
}

// ---------------------------------------------------------------- section interaction (rectangle, bars on two faces)
function interaction(code, b, h, AsFace, d1, fc, fy) {
  let alpha, lam, ecu, fyd, phiMode = code === 'ACI';
  if (code === 'ACI') { alpha = 0.85 * fc; lam = beta1(fc); ecu = 0.003; fyd = fy; }
  else if (code === 'BS') { alpha = 0.45 * fc; lam = 0.9; ecu = 0.0035; fyd = 0.95 * fy; }
  else { alpha = 0.567 * fc; lam = 0.8; ecu = 0.0035; fyd = 0.87 * fy; }
  const layers = [{ y: d1, A: AsFace }, { y: h - d1, A: AsFace }];
  const Ast = 2 * AsFace, Ag = b * h;
  const pts = [];
  for (let i = 0; i <= 400; i++) {
    const c = h * (0.02 + i * (2.5 / 400));
    const a = Math.min(lam * c, h);
    let N = alpha * b * a, M = alpha * b * a * (h / 2 - a / 2);
    for (const L of layers) {
      const es = ecu * (c - L.y) / c;
      let s = Math.max(-fyd, Math.min(fyd, ES * es));
      if (L.y < a && s > 0) s -= alpha;
      N += s * L.A; M += s * L.A * (h / 2 - L.y);
    }
    let phi = 1;
    if (phiMode) {
      const et = ecu * ((h - d1) - c) / c, ety = fy / ES;
      phi = et <= ety ? 0.65 : et >= ety + 0.003 ? 0.9 : 0.65 + 0.25 * (et - ety) / 0.003;
    }
    pts.push({ N: phi * N / 1e3, M: phi * M / 1e6 });
  }
  let Ncap, capExpr;
  if (code === 'ACI') { const P0 = 0.85 * fc * (Ag - Ast) + fy * Ast; Ncap = 0.8 * 0.65 * P0 / 1e3; capExpr = '0.80 φ [0.85 f\'c (Ag − Ast) + fy Ast], φ = 0.65'; }
  else if (code === 'BS') { Ncap = (0.45 * fc * (Ag - Ast) + 0.95 * fy * Ast) / 1e3; capExpr = '0.45 fcu Ac + 0.95 fy Asc'; }
  else { Ncap = (0.567 * fc * (Ag - Ast) + Math.min(0.87 * fy, 0.002 * ES) * Ast) / 1e3; capExpr = '0.567 fck Ac + min(fyd, 0.002 Es) As'; }
  pts.sort((x, y) => x.N - y.N);
  return { pts, Ncap, capExpr };
}
function momentCapacityAt(I, N) {
  const p = I.pts;
  if (N > I.Ncap) return { M: 0, over: true };
  if (N <= p[0].N) return { M: p[0].M };
  for (let i = 1; i < p.length; i++) {
    if (N <= p[i].N) { const t = (N - p[i - 1].N) / (p[i].N - p[i - 1].N || 1); return { M: p[i - 1].M + t * (p[i].M - p[i - 1].M) }; }
  }
  return { M: p[p.length - 1].M };
}

// ---------------------------------------------------------------- COLUMN (short, uniaxial)
function column(code, p) {
  const R = Result(code, 'column');
  const C = CODES[code];
  const b = num(p.b, 300), h = num(p.h, 300), cover = num(p.cover, 40), fc = num(p.fc, C.fcDefault), fy = num(p.fy, C.fyDefault);
  const main = bar(p.bar || '16'), link = bar(p.link || '10');
  let n = Math.max(4, Math.round(num(p.nBars, 4))); if (n % 2) n += 1;
  const lu = num(p.lu, 3), kf = num(p.k, 1), braced = p.braced !== 'no', ends = p.ends || 'single';
  const endText = { single: 'equal end moments, single curvature (or not known)', zero: 'moment at one end only', double: 'equal end moments, double curvature' }[ends] || '';
  R.head('Loads');
  const G = num(p.Gk, 0), Q = num(p.Qk, 0);
  const u = ultimate(code, G, Q);
  R.step('Design axial load N', u.expr, fmt(u.w, 1) + ' kN', C.comboClause);
  const Med = num(p.M, 0);
  R.step('Design moment from analysis', 'entered (about the h direction)', fmt(Med, 1) + ' kNm', '');
  R.head('Slenderness');
  const le = kf * lu * 1000;
  let slender = false;
  if (code === 'ACI') {
    const r = 0.3 * h, sl = le / r, lim = braced ? Math.min(34 + 12 * ({ single: -1, zero: 0, double: 1 }[ends] ?? -1), 40) : 22;
    R.step('k lu / r', fmt(kf, 2) + ' × ' + fmt(lu * 1000, 0) + ' / (0.3 × ' + h + ')', fmt(sl, 1), 'ACI 318-19 6.2.5');
    slender = sl > lim;
    R.check('Short column (' + (braced ? 'braced: ' + endText : 'unbraced') + ')', fmt(sl, 1), '≤ ' + lim, !slender, 'ACI 318-19 6.2.5.1');
  } else if (code === 'BS') {
    const sl = le / h, lim = braced ? 15 : 10;
    R.step('le / h', fmt(le, 0) + ' / ' + h, fmt(sl, 1), 'BS 8110-1 3.8.1.3');
    slender = sl >= lim;
    R.check('Short column (' + (braced ? 'braced' : 'unbraced') + ')', fmt(sl, 1), '< ' + lim, !slender, 'BS 8110-1 3.8.1.3');
  } else {
    const rm = braced ? ({ single: 1, zero: 0, double: -1 }[ends] ?? 1) : 1, Cc = 1.7 - rm;
    const i = h / Math.sqrt(12), lamb = le / i, nn = u.w * 1e3 / (b * h * 0.567 * fc), lim = 20 * 0.7 * 1.1 * Cc / Math.sqrt(nn);
    R.step('λ = l0 / i', fmt(le, 0) + ' / ' + fmt(i, 1), fmt(lamb, 1), 'EN 1992-1-1 5.8.3.2');
    R.step('λlim', '20 A B C / √n, A = 0.7, B = 1.1, C = 1.7 − rm = ' + fmt(Cc, 1) + ', n = ' + fmt(nn, 2), fmt(lim, 1), 'EN 1992-1-1 5.8.3.1 (5.13N)');
    slender = lamb > lim;
    R.check('Second-order effects can be ignored' + (braced ? ' (' + endText + ')' : ' (unbraced)'), 'λ = ' + fmt(lamb, 1), '≤ ' + fmt(lim, 1), !slender, 'EN 1992-1-1 5.8.3.1');
  }
  if (slender) R.fail('Slender column: second-order design is needed and is not in this version. Use a larger section or a shorter effective length.');
  R.head('Design moment');
  let Mdes = Med;
  if (code === 'BS') { const e = Math.min(0.05 * h, 20); Mdes = Math.max(Med, u.w * e / 1000); R.step('Minimum moment', 'N × emin, emin = 0.05h ≤ 20 mm = ' + fmt(e, 0) + ' mm', fmt(u.w * e / 1000, 1) + ' kNm', 'BS 8110-1 3.8.2.4'); }
  if (code === 'EC') { const e = Math.max(h / 30, 20); Mdes = Math.max(Med, u.w * e / 1000); R.step('Minimum moment', 'N × e0, e0 = h/30 ≥ 20 mm = ' + fmt(e, 0) + ' mm', fmt(u.w * e / 1000, 1) + ' kNm', 'EN 1992-1-1 6.1(4)'); }
  R.step('Design moment used', '', fmt(Mdes, 1) + ' kNm', '');
  R.head('Section capacity');
  const Ast = n * main.a, d1 = cover + link.d + main.d / 2;
  R.step('Steel provided', n + ' × ' + main.label + ', half on each face', fmt(Ast, 0) + ' mm² (' + fmt(100 * Ast / (b * h), 2) + '%)', '');
  const I = interaction(code, b, h, Ast / 2, d1, fc, fy);
  R.step('Axial capacity (no moment)', I.capExpr, fmt(I.Ncap, 0) + ' kN', code === 'ACI' ? 'ACI 318-19 22.4.2' : code === 'BS' ? 'BS 8110-1 3.8.4.1' : 'EN 1992-1-1 6.1');
  R.check('Axial load', fmt(u.w, 0) + ' kN', '≤ ' + fmt(I.Ncap, 0) + ' kN', u.w <= I.Ncap, '');
  const mc = momentCapacityAt(I, u.w);
  R.check('Moment capacity at this axial load', fmt(Mdes, 1) + ' kNm', '≤ ' + fmt(mc.M, 1) + ' kNm', !mc.over && Mdes <= mc.M, code === 'ACI' ? 'ACI 318-19 22.2, 22.4 (strain compatibility)' : code === 'BS' ? 'BS 8110-1 3.8.4.1' : 'EN 1992-1-1 6.1');
  R.out.util = mc.over ? 9.99 : Mdes / Math.max(mc.M, 1e-6);
  R.out.curve = I.pts.filter((q, i) => i % 8 === 0 && q.N <= I.Ncap).map((q) => [r1(q.M), r1(q.N)]);
  R.out.point = [r1(Mdes), r1(u.w)];
  R.head('Detailing');
  const rho = Ast / (b * h);
  const lims = code === 'ACI' ? [0.01, 0.08, 'ACI 318-19 10.6.1.1'] : code === 'BS' ? [0.004, 0.06, 'BS 8110-1 Table 3.25, 3.12.6.2'] : [Math.max(0.1 * u.w * 1e3 / (0.87 * fy) / (b * h), 0.002), 0.04, 'EN 1992-1-1 9.5.2'];
  R.check('Steel ratio', fmt(rho * 100, 2) + '%', fmt(lims[0] * 100, 2) + '% to ' + fmt(lims[1] * 100, 1) + '%', rho >= lims[0] && rho <= lims[1], lims[2]);
  let lmin, smax, lc;
  if (code === 'ACI') { lmin = main.d > 32 ? 12.7 : 9.5; smax = Math.min(16 * main.d, 48 * link.d, Math.min(b, h)); lc = 'ACI 318-19 25.7.2'; }
  else if (code === 'BS') { lmin = main.d / 4; smax = 12 * main.d; lc = 'BS 8110-1 3.12.7'; }
  else { lmin = Math.max(6, main.d / 4); smax = Math.min(20 * main.d, Math.min(b, h), 400); lc = 'EN 1992-1-1 9.5.3'; }
  R.check('Link size', link.label, '≥ ' + fmt(lmin, 1) + ' mm', link.d >= lmin - 0.05, lc);
  const s = Math.floor(smax / 25) * 25;
  R.step('Maximum link spacing', '', s + ' mm', lc);
  R.out.col = { n, id: main.id, link: link.id, s };
  R.summary.push('Main bars: ' + n + ' × ' + main.label + ' (' + fmt(100 * rho, 2) + '%)');
  R.summary.push('Links: ' + link.label + ' @ ' + s + ' mm maximum');
  R.summary.push('Utilisation: ' + fmt(R.out.util * 100, 0) + '%');
  return R;
}

// ---------------------------------------------------------------- PAD FOOTING (square or rectangular, concentric)
function footing(code, p) {
  const R = Result(code, 'footing');
  const C = CODES[code];
  const c1 = num(p.cb, 300), c2 = num(p.ch, 300), G = num(p.Gk, 0), Q = num(p.Qk, 0), qa = num(p.qa, 150);
  const h = num(p.h, 450), cover = num(p.cover, 75), fc = num(p.fc, C.fcDefault), fy = num(p.fy, C.fyDefault), dens = num(p.density, C.density);
  const B1 = bar(p.bar || '16'), soil = num(p.soilDepth, 0), gs = num(p.soilDensity, 18);
  R.head('Size from allowable bearing pressure');
  const over = dens * h / 1000 + gs * soil;
  R.step('Self-weight + soil over footing', fmt(dens) + ' × ' + fmt(h / 1000, 2) + ' + ' + fmt(gs) + ' × ' + fmt(soil, 2), fmt(over, 1) + ' kPa', '');
  const Areq = (G + Q) / Math.max(qa - over, 1e-6);
  R.step('Area required', '(Gk + Qk) / (q allowable − ' + fmt(over, 1) + ')', fmt(Areq, 2) + ' m²', '');
  let Bx = num(p.B, 0), By = num(p.Lf, 0);
  if (!(Bx > 0 && By > 0)) { Bx = By = Math.ceil(Math.sqrt(Areq) * 20) / 20; R.step('Size chosen (square)', 'rounded up to 50 mm', fmt(Bx, 2) + ' × ' + fmt(By, 2) + ' m', ''); }
  else R.step('Size entered', '', fmt(Bx, 2) + ' × ' + fmt(By, 2) + ' m', '');
  const A = Bx * By;
  const qs = (G + Q) / A + over;
  R.check('Service bearing pressure', fmt(qs, 0) + ' kPa', '≤ ' + fmt(qa, 0) + ' kPa', qs <= qa + 0.01, '');
  R.head('Design pressure');
  const u = ultimate(code, G, Q);
  const qu = u.w / A;
  R.step('Design column load N', u.expr, fmt(u.w, 0) + ' kN', C.comboClause);
  R.step('Design ground pressure qu', 'N / area (self-weight causes no bending)', fmt(qu, 1) + ' kPa', '');
  const d = h - cover - B1.d; // average of two layers
  R.step('Average effective depth d', 'h − cover − one bar', fmt(d, 0) + ' mm', '');
  const dirs = [
    { tag: 'X', span: Bx, width: By, col: c1 },
    { tag: 'Y', span: By, width: Bx, col: c2 }
  ];
  const res = [];
  for (const D of dirs) {
    R.head('Bending — bars spanning ' + D.tag + ' (' + fmt(D.span, 2) + ' m)');
    const a = (D.span * 1000 - D.col) / 2; // mm cantilever
    const M = qu * D.width * Math.pow(a / 1000, 2) / 2;
    R.step('Moment at column face', 'qu × ' + fmt(D.width, 2) + ' × ' + fmt(a / 1000, 3) + '² / 2', fmt(M, 1) + ' kNm', '');
    const bw = D.width * 1000;
    const amin = asMin(code, R, bw, d, h, fc, fy, 'slab', D.tag);
    const f = flexure(code, R, M, bw, d, h, fc, fy, 'slab', D.tag);
    const As = f.ok ? Math.max(f.As || 0, amin) : amin;
    const nb = Math.max(Math.ceil(As / B1.a), 3);
    const s = Math.floor((bw - 2 * cover - B1.d) / (nb - 1) / 5) * 5;
    const smax = code === 'ACI' ? Math.min(3 * h, 450) : code === 'BS' ? 750 : Math.min(3 * h, 400);
    R.check('Bars ' + D.tag + ': ' + nb + ' × ' + B1.label + ' @ ' + s + ' mm', fmt(nb * B1.a, 0) + ' mm²', '≥ ' + fmt(As, 0) + ' mm²; spacing ≤ ' + fmt(smax, 0) + ' mm', nb * B1.a >= As && s <= smax && f.ok, '');
    // one-way shear at d from face
    const x = a - d;
    const V = x > 0 ? qu * D.width * x / 1000 : 0;
    const Ast = nb * B1.a;
    let cap, cl, expr;
    if (code === 'ACI') {
      const lam = Math.min(Math.sqrt(2 / (1 + 0.004 * d)), 1);
      cap = 0.75 * Math.min(0.66 * lam * Math.pow(Ast / (bw * d), 1 / 3) * Math.sqrt(fc), 0.42 * Math.sqrt(fc)) * bw * d / 1e3; cl = 'ACI 318-19 13.2.7.2, Table 22.5.5.1(c)'; expr = 'φ 0.66 λs ρw^⅓ √f\'c b d';
    } else if (code === 'BS') {
      const pp = Math.min(100 * Ast / (bw * d), 3);
      cap = 0.79 * Math.pow(pp, 1 / 3) * Math.max(Math.pow(400 / d, 0.25), 0.67) / 1.25 * Math.pow(Math.min(fc, 40) / 25, 1 / 3) * bw * d / 1e3; cl = 'BS 8110-1 3.11.3.4, Table 3.8'; expr = 'vc b d';
    } else {
      const k = Math.min(1 + Math.sqrt(200 / d), 2), rho = Math.min(Ast / (bw * d), 0.02);
      cap = Math.max(0.12 * k * Math.pow(100 * rho * fc, 1 / 3), 0.035 * Math.pow(k, 1.5) * Math.sqrt(fc)) * bw * d / 1e3; cl = 'EN 1992-1-1 6.2.2 (6.2)'; expr = 'VRd,c';
    }
    R.check('Beam shear at d from face (' + D.tag + ')', fmt(V, 0) + ' kN', '≤ ' + expr + ' = ' + fmt(cap, 0) + ' kN', V <= cap, cl);
    res.push({ tag: D.tag, text: nb + ' × ' + B1.label + ' @ ' + s + ' mm', Ast, bw, nb, s, bar: B1.id, req: As, ok: nb * B1.a >= As && s <= smax && f.ok });
  }
  if (code === 'ACI') { const above = h - cover - B1.d; R.check('Depth of footing above the bottom bars', fmt(above, 0) + ' mm', '≥ 150 mm', above >= 150, 'ACI 318-19 13.3.1.2', above < 150 ? 'Footing is too thin: make it thicker.' : ''); }
  R.head('Punching shear');
  const rhoAvg = Math.sqrt((res[0].Ast / (res[0].bw * d)) * (res[1].Ast / (res[1].bw * d)));
  const N = u.w * 1e3, quN = qu / 1e3; // N/mm² = MPa per mm²... qu kPa → N/mm² ×1e-3
  if (code === 'ACI') {
    const bo = 2 * (c1 + d) + 2 * (c2 + d);
    const Vu = N - quN * (c1 + d) * (c2 + d);
    const beta = Math.max(c1, c2) / Math.min(c1, c2), lam = Math.min(Math.sqrt(2 / (1 + 0.004 * d)), 1);
    const vc = Math.min(0.33, 0.17 * (1 + 2 / beta), 0.083 * (2 + 40 * d / bo)) * lam * Math.sqrt(fc);
    R.step('Critical perimeter bo (at d/2)', '2(c1 + d) + 2(c2 + d)', fmt(bo, 0) + ' mm', 'ACI 318-19 22.6.4.1');
    R.check('Punching at d/2', fmt(Vu / 1e3, 0) + ' kN', '≤ φ vc bo d = ' + fmt(0.75 * vc * bo * d / 1e3, 0) + ' kN', Vu <= 0.75 * vc * bo * d, 'ACI 318-19 Table 22.6.5.2');
  } else if (code === 'BS') {
    const u0 = 2 * (c1 + c2), v0 = N / (u0 * d), vmax = Math.min(0.8 * Math.sqrt(fc), 5);
    R.check('Shear at column face', fmt(v0, 2) + ' MPa', '≤ ' + fmt(vmax, 2) + ' MPa', v0 <= vmax, 'BS 8110-1 3.7.7.2');
    const u1 = 2 * (c1 + 3 * d) + 2 * (c2 + 3 * d), V = N - quN * (c1 + 3 * d) * (c2 + 3 * d);
    const pp = Math.min(100 * rhoAvg, 3), vc = 0.79 * Math.pow(pp, 1 / 3) * Math.max(Math.pow(400 / d, 0.25), 0.67) / 1.25 * Math.pow(Math.min(fc, 40) / 25, 1 / 3);
    const inside = (c1 + 6 * d) <= Math.min(Bx, By) * 1000;
    if (!inside) R.step('Perimeter at 1.5d', 'lies outside the footing — no punching check needed', '', 'BS 8110-1 3.7.7.6');
    else R.check('Punching at 1.5d (u = ' + fmt(u1, 0) + ' mm)', fmt(Math.max(V, 0) / (u1 * d), 2) + ' MPa', '≤ vc = ' + fmt(vc, 2) + ' MPa', V / (u1 * d) <= vc, 'BS 8110-1 3.7.7.4');
  } else {
    const u0 = 2 * (c1 + c2), nu = 0.6 * (1 - fc / 250), fcd = 0.85 * fc / 1.5;
    const v0 = N / (u0 * d);
    R.check('Shear at column face', fmt(v0, 2) + ' MPa', '≤ 0.5 ν fcd = ' + fmt(0.5 * nu * fcd, 2) + ' MPa', v0 <= 0.5 * nu * fcd, 'EN 1992-1-1 6.4.5(3)');
    const u1 = 2 * (c1 + c2) + 4 * Math.PI * d, Ain = c1 * c2 + 2 * (c1 + c2) * 2 * d + Math.PI * 4 * d * d;
    const V = N - quN * Ain;
    const k = Math.min(1 + Math.sqrt(200 / d), 2), vrd = Math.max(0.12 * k * Math.pow(100 * Math.min(rhoAvg, 0.02) * fc, 1 / 3), 0.035 * Math.pow(k, 1.5) * Math.sqrt(fc));
    const inside = (Math.max(c1, c2) + 4 * d) <= Math.min(Bx, By) * 1000;
    if (!inside) R.step('Basic control perimeter at 2d', 'lies outside the footing — check at a closer perimeter (EN 1992-1-1 6.4.4(2))', '', 'EN 1992-1-1 6.4.4');
    else R.check('Punching at 2d (u1 = ' + fmt(u1, 0) + ' mm)', fmt(Math.max(V, 0) / (u1 * d), 2) + ' MPa', '≤ vRd,c = ' + fmt(vrd, 2) + ' MPa', V / (u1 * d) <= vrd, 'EN 1992-1-1 6.4.4 (6.47)');
    R.warn('Eurocode 2 also asks for footing punching checks at perimeters closer than 2d (6.4.4(2)). This version checks the basic perimeter only.');
  }
  R.summary.push('Footing: ' + fmt(Bx, 2) + ' × ' + fmt(By, 2) + ' × ' + fmt(h / 1000, 2) + ' m');
  R.summary.push('Bars spanning X: ' + res[0].text);
  R.summary.push('Bars spanning Y: ' + res[1].text);
  R.out = Object.assign(R.out, { Bx, By, qs, res, Nu: u.w, G, Q });
  return R;
}

// ---------------------------------------------------------------- AREA LOADS
// presets: [label, ACI kPa, BS kPa, EC kPa]
const LIVE_PRESETS = [
  ['Classrooms', 1.92, 3.0, 3.0],
  ['Corridors above ground floor', 3.83, 4.0, 4.0],
  ['Offices', 2.40, 2.5, 3.0],
  ['Assembly with fixed seats', 2.87, 4.0, 4.0],
  ['Assembly without fixed seats / halls', 4.79, 5.0, 5.0],
  ['Stairs and exits', 4.79, 4.0, 3.0],
  ['Residential', 1.92, 1.5, 2.0],
  ['Roof — no access except maintenance', 0.96, 0.75, 0.4],
  ['Roof — with access', 0.96, 1.5, 1.5],
  ['Storage — light', 6.00, 5.0, 7.5]
];
const LIVE_CLAUSE = { ACI: 'ASCE 7-16 Table 4.3-1', BS: 'BS 6399-1 Table 1 / BS 6399-3', EC: 'EN 1991-1-1 Tables 6.2 / 6.10 (recommended values)' };

function areaLoads(code, p) {
  const R = Result(code, 'loads');
  const C = CODES[code];
  const dens = num(p.density, C.density), t = num(p.t, 0);
  R.head('Dead load');
  let G = 0;
  if (t > 0) { const sw = t / 1000 * dens; G += sw; R.step('Slab self-weight', fmt(t, 0) + ' mm × ' + dens + ' kN/m³', fmt(sw, 2) + ' kPa', ''); }
  for (const it of (p.items || [])) { const v = num(it.v, 0); if (!v && !it.name) continue; G += v; R.step(it.name || 'Item', '', fmt(v, 2) + ' kPa', ''); }
  R.step('Total dead load Gk', '', fmt(G, 2) + ' kPa', '');
  R.head('Live load');
  const Q = num(p.qk, 0);
  R.step('Imposed load Qk', p.use || 'entered', fmt(Q, 2) + ' kPa', LIVE_CLAUSE[code]);
  R.head('Design load');
  const u = ultimate(code, G, Q);
  R.step('Design area load', u.expr, fmt(u.w, 2) + ' kPa', C.comboClause);
  R.summary.push('Gk = ' + fmt(G, 2) + ' kPa, Qk = ' + fmt(Q, 2) + ' kPa');
  R.summary.push('Design load = ' + fmt(u.w, 2) + ' kPa (' + C.combo + ')');
  R.out = { G, Q, w: u.w };
  return R;
}

// ---------------------------------------------------------------- WIND (ASCE 7-16 velocity pressure)
const EXPOSURE = { B: { a: 7, zg: 365.76 }, C: { a: 9.5, zg: 274.32 }, D: { a: 11.5, zg: 213.36 } };
function kz(exp, z) { const E = EXPOSURE[exp] || EXPOSURE.C; const zz = Math.max(z, 4.6); return 2.01 * Math.pow(Math.min(zz, E.zg) / E.zg, 2 / E.a); }
function wind(code, p) {
  const R = Result(code, 'wind');
  if (code !== 'ACI') { R.fail('Wind loading for ' + CODES[code].short + ' is not in this version. This project uses ' + CODES[code].name + ', so ASCE 7 wind cannot be mixed in.'); return R; }
  const V = num(p.V, 0), exp = p.exposure || 'C', h = num(p.hroof, 6), Kzt = num(p.Kzt, 1), Kd = num(p.Kd, 0.85), Ke = num(p.Ke, 1);
  const GCpi = { enclosed: 0.18, partial: 0.55, open: 0 }[p.enclosure || 'enclosed'];
  if (!(V > 0)) { R.fail('Enter the basic wind speed V for the site.'); return R; }
  R.head('Velocity pressure');
  R.step('Basic wind speed V', 'from the wind map / code for the site', fmt(V, 1) + ' m/s (' + fmt(V * 2.23694, 0) + ' mph)', 'ASCE 7-16 26.5');
  const K = kz(exp, h);
  R.step('Kh (exposure ' + exp + ', h = ' + fmt(h, 1) + ' m)', '2.01 (z/zg)^(2/α)', fmt(K, 3), 'ASCE 7-16 Table 26.10-1');
  const qh = 0.613 * K * Kzt * Kd * Ke * V * V / 1000;
  R.step('qh', '0.613 Kh Kzt Kd Ke V²', fmt(qh, 3) + ' kPa', 'ASCE 7-16 26.10.2 (26.10-1)');
  R.step('Internal pressure coefficient', p.enclosure || 'enclosed', '± ' + GCpi, 'ASCE 7-16 Table 26.13-1');
  R.head('Design pressures p = qh (GCp) − qh (±GCpi)');
  const rows = [];
  for (const z of (p.zones || [])) {
    const g = num(z.gcp, NaN);
    if (!isFinite(g)) continue;
    const p1 = qh * g - qh * GCpi, p2 = qh * g + qh * GCpi;
    const worst = Math.abs(p1) > Math.abs(p2) ? p1 : p2;
    R.step(z.name || 'Zone', 'GCp = ' + g, fmt(worst, 2) + ' kPa (' + fmt(p1, 2) + ' / ' + fmt(p2, 2) + ')', 'ASCE 7-16 30.3 / 28.3');
    rows.push({ name: z.name, gcp: g, p: worst });
  }
  if (!rows.length) R.warn('Add external pressure coefficients (GCp) for each zone to get design pressures. Take them from the ASCE 7 figure for your building shape and the area of the element.');
  R.head('Pressure at other heights');
  for (const z of [3, 6, 9, 12, 15].filter((z) => z <= Math.max(h, 3) + 3)) R.step('qz at ' + z + ' m', 'Kz = ' + fmt(kz(exp, z), 3), fmt(0.613 * kz(exp, z) * Kzt * Kd * Ke * V * V / 1000, 3) + ' kPa', '');
  R.summary.push('qh = ' + fmt(qh, 3) + ' kPa at ' + fmt(h, 1) + ' m (exposure ' + exp + ')');
  for (const r of rows) R.summary.push((r.name || 'Zone') + ': ' + fmt(r.p, 2) + ' kPa');
  R.out = { qh, rows };
  return R;
}

// ---------------------------------------------------------------- SEISMIC (ASCE 7-16 equivalent lateral force)
const SYSTEMS = [
  ['Concrete special moment frame', 8, 0.0466, 0.9],
  ['Concrete intermediate moment frame', 5, 0.0466, 0.9],
  ['Concrete ordinary moment frame', 3, 0.0466, 0.9],
  ['Special reinforced concrete shear walls (bearing wall system)', 5, 0.0488, 0.75],
  ['Ordinary reinforced concrete shear walls (bearing wall system)', 4, 0.0488, 0.75],
  ['Special reinforced masonry shear walls (bearing wall system)', 5, 0.0488, 0.75],
  ['Intermediate reinforced masonry shear walls (bearing wall system)', 3.5, 0.0488, 0.75],
  ['Ordinary reinforced masonry shear walls (bearing wall system)', 2, 0.0488, 0.75],
  ['Steel ordinary moment frame', 3.5, 0.0724, 0.8]
];
function seismic(code, p) {
  const R = Result(code, 'seismic');
  if (code !== 'ACI') { R.fail('Seismic loading for ' + CODES[code].short + ' is not in this version. This project uses ' + CODES[code].name + ', so ASCE 7 seismic cannot be mixed in.'); return R; }
  const SDS = num(p.SDS, 0), SD1 = num(p.SD1, 0), TL = num(p.TL, 8), Ie = num(p.Ie, 1);
  const sys = SYSTEMS[num(p.system, 0)] || SYSTEMS[0];
  const R_ = num(p.R, sys[1]);
  const storeys = (p.storeys || []).map((s) => ({ name: s.name, z: num(s.z, 0), w: num(s.w, 0) })).filter((s) => s.z > 0 && s.w > 0).sort((a, b) => a.z - b.z);
  const hn = storeys.length ? storeys[storeys.length - 1].z : num(p.hn, 0);
  const W = storeys.reduce((s, x) => s + x.w, 0);
  if (!(SDS > 0) || !(SD1 > 0)) { R.fail('Enter SDS and SD1 for the site.'); return R; }
  R.head('Period');
  R.step('Structural system', sys[0], 'R = ' + R_ + ', Ct = ' + sys[2] + ', x = ' + sys[3], 'ASCE 7-16 Table 12.2-1, Table 12.8-2');
  const T = sys[2] * Math.pow(hn, sys[3]);
  R.step('Approximate period Ta', 'Ct hn^x, hn = ' + fmt(hn, 2) + ' m', fmt(T, 3) + ' s', 'ASCE 7-16 12.8.2.1');
  R.head('Seismic response coefficient');
  let Cs = SDS / (R_ / Ie);
  R.step('Cs', 'SDS / (R/Ie)', fmt(Cs, 4), 'ASCE 7-16 12.8.1.1 (12.8-2)');
  const cmax = T <= TL ? SD1 / (T * (R_ / Ie)) : SD1 * TL / (T * T * (R_ / Ie));
  const cmin = Math.max(0.044 * SDS * Ie, 0.01);
  R.step('Upper limit', T <= TL ? 'SD1 / (T (R/Ie))' : 'SD1 TL / (T² (R/Ie))', fmt(cmax, 4), 'ASCE 7-16 (12.8-3/4)');
  R.step('Lower limit', 'max(0.044 SDS Ie, 0.01)', fmt(cmin, 4), 'ASCE 7-16 (12.8-5)');
  Cs = Math.max(Math.min(Cs, cmax), cmin);
  R.step('Cs used', '', fmt(Cs, 4), '');
  R.head('Base shear and storey forces');
  R.step('Seismic weight W', 'sum of storey weights', fmt(W, 0) + ' kN', 'ASCE 7-16 12.7.2');
  const Vb = Cs * W;
  R.step('Base shear V', 'Cs W', fmt(Vb, 1) + ' kN', 'ASCE 7-16 12.8.1 (12.8-1)');
  const k = T <= 0.5 ? 1 : T >= 2.5 ? 2 : 1 + (T - 0.5) / 2;
  const sum = storeys.reduce((s, x) => s + x.w * Math.pow(x.z, k), 0) || 1;
  const forces = storeys.map((s) => ({ name: s.name, z: s.z, F: Vb * s.w * Math.pow(s.z, k) / sum }));
  for (const f of forces.slice().reverse()) R.step('F at ' + (f.name || fmt(f.z, 2) + ' m'), 'Cvx V, k = ' + fmt(k, 2), fmt(f.F, 1) + ' kN', 'ASCE 7-16 12.8.3');
  if (!storeys.length) R.fail('Enter at least one storey with its height above the base and its weight.');
  R.summary.push('Base shear V = ' + fmt(Vb, 1) + ' kN (Cs = ' + fmt(Cs, 4) + ')');
  R.summary.push('Period Ta = ' + fmt(T, 3) + ' s');
  R.out = { V: Vb, Cs, T, forces };
  return R;
}

const RUN = { beam, slab, column, footing, loads: areaLoads, wind, seismic };
function run(type, code, p) {
  try { return RUN[type](code, p); }
  catch (e) { const R = Result(code, type); R.fail('Calculation error: ' + (e && e.message || e)); return R; }
}

// Equivalent concrete strength in another code (for the information-only comparison)
function convertFc(fromCode, toCode, fc) {
  const cyl = fromCode === 'BS' ? fc / 1.25 : fc;
  return toCode === 'BS' ? Math.round(cyl * 1.25) : r1(cyl);
}

const API = { _: { Result, fmt, num, bar, ultimate, flexure, coefficients, asMin, provideBars, beta1, fctm, r0, r1, r2, ES, RUN }, CODES, selectCode, BARS, bar, run, ultimate, fmt, LIVE_PRESETS, LIVE_CLAUSE, SYSTEMS, EXPOSURE, convertFc, interaction, momentCapacityAt };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GE = API;
})(typeof window !== 'undefined' ? window : globalThis);
