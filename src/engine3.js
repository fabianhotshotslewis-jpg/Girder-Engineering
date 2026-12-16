/* GIRDER Phase 3 calculations: structural steel, site and earthworks, temporary works. */
(function (root) {
'use strict';
const GE = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./engine.js') : root.GE;
const { Result, fmt, num, RUN } = GE._;
const CODES = GE.CODES;
const E = 200000, IN = 25.4;

// ---------------------------------------------------------------- steel sections (W shapes: d, bf, tf, tw in inches)
const WSHAPES = [
  ['W6x9', 5.90, 3.94, 0.215, 0.170], ['W6x15', 5.99, 5.99, 0.260, 0.230], ['W8x10', 7.89, 3.94, 0.205, 0.170],
  ['W8x18', 8.14, 5.25, 0.330, 0.230], ['W8x31', 8.00, 8.00, 0.435, 0.285], ['W10x12', 9.87, 3.96, 0.210, 0.190],
  ['W10x22', 10.2, 5.75, 0.360, 0.240], ['W12x14', 11.9, 3.97, 0.225, 0.200], ['W12x26', 12.2, 6.49, 0.380, 0.230],
  ['W14x22', 13.7, 5.00, 0.335, 0.230], ['W16x26', 15.7, 5.50, 0.345, 0.250]
];
// Properties of a doubly symmetric I from its plates (root fillets ignored, which is slightly conservative)
function iSection(d, bf, tf, tw) {
  const hw = d - 2 * tf, ho = d - tf;
  const A = 2 * bf * tf + hw * tw;
  const Ix = (bf * d ** 3 - (bf - tw) * hw ** 3) / 12;
  const Iy = 2 * tf * bf ** 3 / 12 + hw * tw ** 3 / 12;
  const Sx = 2 * Ix / d, Zx = bf * tf * (d - tf) + tw * hw * hw / 4;
  const J = (2 * bf * tf ** 3 + ho * tw ** 3) / 3, Cw = Iy * ho * ho / 4;
  return { d, bf, tf, tw, h: hw, ho, A, Ix, Iy, Sx, Zx, J, Cw, rx: Math.sqrt(Ix / A), ry: Math.sqrt(Iy / A), rts: Math.sqrt(Math.sqrt(Iy * Cw) / Sx) };
}
function section(p) {
  if (p.section === 'custom') return Object.assign(iSection(num(p.d, 200), num(p.bf, 100), num(p.tf, 8), num(p.tw, 6)), { name: 'I ' + p.d + ' × ' + p.bf + ' × ' + p.tf + ' / ' + p.tw });
  const w = WSHAPES.find((x) => x[0] === p.section) || WSHAPES[3];
  return Object.assign(iSection(w[1] * IN, w[2] * IN, w[3] * IN, w[4] * IN), { name: w[0] });
}
function aiscOnly(R, code, what) { if (code !== 'ACI') { R.fail(what + ' for ' + CODES[code].short + ' projects is not in this version (it needs ' + (code === 'BS' ? 'BS 5950' : 'Eurocode 3') + ').'); return true; } return false; }

// Flexural strength about the major axis, AISC 360-16 F2 / F3
function flexAISC(R, S, Fy, Lb, Cb) {
  const Mp = Fy * S.Zx;
  const lam = S.bf / (2 * S.tf), lp = 0.38 * Math.sqrt(E / Fy), lr = 1.0 * Math.sqrt(E / Fy);
  const hw = S.h / S.tw, hwp = 3.76 * Math.sqrt(E / Fy);
  R.step('Flange b/2t', 'compact limit 0.38√(E/Fy) = ' + fmt(lp, 1), fmt(lam, 1), 'AISC 360-16 Table B4.1b');
  if (hw > hwp) R.warn('Web is not compact (h/tw = ' + fmt(hw, 0) + ' > ' + fmt(hwp, 0) + '): AISC F4/F5 apply and are not in this version.');
  const Lp = 1.76 * S.ry * Math.sqrt(E / Fy);
  const jc = S.J / (S.Sx * S.ho);
  const Lr = 1.95 * S.rts * E / (0.7 * Fy) * Math.sqrt(jc + Math.sqrt(jc * jc + 6.76 * Math.pow(0.7 * Fy / E, 2)));
  R.step('Lp, Lr', '1.76 ry √(E/Fy); AISC (F2-6)', fmt(Lp / 1000, 2) + ' m, ' + fmt(Lr / 1000, 2) + ' m', 'AISC 360-16 F2.2');
  let Mn;
  if (Lb <= Lp) Mn = Mp;
  else if (Lb <= Lr) Mn = Math.min(Cb * (Mp - (Mp - 0.7 * Fy * S.Sx) * (Lb - Lp) / (Lr - Lp)), Mp);
  else { const x = Lb / S.rts; const Fcr = Cb * Math.PI ** 2 * E / (x * x) * Math.sqrt(1 + 0.078 * jc * x * x); Mn = Math.min(Fcr * S.Sx, Mp); }
  R.step('Lateral-torsional buckling', 'Lb = ' + fmt(Lb / 1000, 2) + ' m, Cb = ' + fmt(Cb, 2) + (Lb <= Lp ? ' (Lb ≤ Lp: plastic)' : Lb <= Lr ? ' (inelastic)' : ' (elastic)'), 'Mn = ' + fmt(Mn / 1e6, 1) + ' kNm', 'AISC 360-16 F2.2');
  if (lam > lp) {
    if (lam > lr) R.warn('Flange is slender: AISC F3.2(b) applies and is not in this version.');
    const Mf = Mp - (Mp - 0.7 * Fy * S.Sx) * (lam - lp) / (lr - lp);
    if (Mf < Mn) { Mn = Mf; R.step('Flange local buckling', 'non-compact flange', 'Mn = ' + fmt(Mn / 1e6, 1) + ' kNm', 'AISC 360-16 F3.2'); }
  }
  return 0.9 * Mn / 1e6; // kNm
}
function shearAISC(R, S, Fy) {
  const hw = S.h / S.tw, Aw = S.d * S.tw;
  let phi = 1.0, Cv = 1;
  if (hw > 2.24 * Math.sqrt(E / Fy)) { phi = 0.9; const lim = 1.10 * Math.sqrt(5.34 * E / Fy); Cv = hw <= lim ? 1 : lim / hw; }
  const V = phi * 0.6 * Fy * Aw * Cv / 1e3;
  R.step('φVn', '0.6 Fy Aw Cv1, φ = ' + phi + ', h/tw = ' + fmt(hw, 0), fmt(V, 1) + ' kN', 'AISC 360-16 G2.1');
  return V;
}

// ---------------------------------------------------------------- STEEL BEAM (AISC 360-16 LRFD)
function steelbeam(code, p) {
  const R = Result(code, 'steelbeam');
  if (aiscOnly(R, code, 'Structural steel')) return R;
  const S = section(p), Fy = num(p.Fy, 345), L = num(p.L, 6), Lb = (p.Lb === '' || p.Lb == null ? L : num(p.Lb, L)) * 1000, Cb = num(p.Cb, 1);
  R.head('Section ' + S.name);
  R.step('Properties (from plate sizes)', 'A, Ix, Zx, Sx', fmt(S.A, 0) + ' mm², ' + fmt(S.Ix / 1e6, 1) + ' ×10⁶ mm⁴, ' + fmt(S.Zx / 1e3, 0) + ', ' + fmt(S.Sx / 1e3, 0) + ' ×10³ mm³', '');
  R.head('Loads');
  const sw = S.A / 1e6 * 77;
  const G = num(p.gk, 0) + sw, Q = num(p.qk, 0), PG = num(p.Pg, 0), PQ = num(p.Pq, 0);
  const w = Math.max(1.2 * G + 1.6 * Q, 1.4 * G), P = Math.max(1.2 * PG + 1.6 * PQ, 1.4 * PG);
  R.step('Self-weight', 'A × 77 kN/m³', fmt(sw, 3) + ' kN/m', '');
  R.step('Design loads', '1.2D + 1.6L', 'w = ' + fmt(w, 2) + ' kN/m' + (P ? ', P = ' + fmt(P, 1) + ' kN at mid-span' : ''), 'ASCE 7-16 2.3.1');
  let M, V, cant = p.support === 'cant';
  if (p.support === 'user') { M = num(p.Mu, 0); V = num(p.Vu, 0); }
  else if (cant) { M = w * L * L / 2 + P * L; V = w * L + P; }
  else { M = w * L * L / 8 + P * L / 4; V = w * L / 2 + P / 2; }
  R.step('Design moment and shear', p.support === 'user' ? 'from analysis' : cant ? 'cantilever (P at tip)' : 'simply supported', 'Mu = ' + fmt(M, 1) + ' kNm, Vu = ' + fmt(V, 1) + ' kN', '');
  R.head('Bending');
  const Mc = flexAISC(R, S, Fy, Lb, Cb);
  R.check('Bending', fmt(M, 1) + ' kNm', '≤ φMn = ' + fmt(Mc, 1) + ' kNm', M <= Mc, 'AISC 360-16 F1, φ = 0.9', M > Mc ? 'Heavier section or brace the compression flange more closely.' : '');
  R.head('Shear');
  const Vc = shearAISC(R, S, Fy);
  R.check('Shear', fmt(V, 1) + ' kN', '≤ ' + fmt(Vc, 1) + ' kN', V <= Vc, 'AISC 360-16 G1');
  if (p.support !== 'user') {
    R.head('Deflection (service loads)');
    const Lm = L * 1000, k = cant ? [8, 3] : [384 / 5, 48];
    const dQ = Q * Lm ** 4 / (k[0] * E * S.Ix) + PQ * 1e3 * Lm ** 3 / (k[1] * E * S.Ix);
    const dT = (G + Q) * Lm ** 4 / (k[0] * E * S.Ix) + (PG + PQ) * 1e3 * Lm ** 3 / (k[1] * E * S.Ix);
    const f = cant ? 2 : 1;
    R.check('Live load deflection', fmt(dQ, 1) + ' mm', '≤ L/360 = ' + fmt(f * Lm / 360, 1) + ' mm', dQ <= f * Lm / 360, 'IBC 2018 Table 1604.3' + (cant ? ' (cantilever: 2L)' : ''));
    R.check('Total deflection', fmt(dT, 1) + ' mm', '≤ L/240 = ' + fmt(f * Lm / 240, 1) + ' mm', dT <= f * Lm / 240, 'IBC 2018 Table 1604.3');
  }
  R.summary.push(S.name + ', Fy ' + Fy + ' MPa, span ' + fmt(L, 2) + ' m');
  R.summary.push('Bending ' + fmt(M / Mc * 100, 0) + '%, shear ' + fmt(V / Vc * 100, 0) + '%');
  return R;
}

// ---------------------------------------------------------------- STEEL COLUMN / BEAM-COLUMN (AISC 360-16 E3, H1, App. 8 B1)
function steelcol(code, p) {
  const R = Result(code, 'steelcol');
  if (aiscOnly(R, code, 'Structural steel')) return R;
  const S = section(p), Fy = num(p.Fy, 345), L = num(p.L, 3.5) * 1000, Kx = num(p.Kx, 1), Ky = num(p.Ky, 1);
  const Lb = (p.Lb === '' || p.Lb == null ? L / 1000 : num(p.Lb, L / 1000)) * 1000, Cb = num(p.Cb, 1);
  R.head('Section ' + S.name);
  R.step('Properties', 'A, rx, ry', fmt(S.A, 0) + ' mm², ' + fmt(S.rx, 1) + ' mm, ' + fmt(S.ry, 1) + ' mm', '');
  const bt = S.bf / (2 * S.tf), ht = S.h / S.tw, lf = 0.56 * Math.sqrt(E / Fy), lw = 1.49 * Math.sqrt(E / Fy);
  R.check('Non-slender elements in compression', 'b/2t = ' + fmt(bt, 1) + ', h/tw = ' + fmt(ht, 1), '≤ ' + fmt(lf, 1) + ', ≤ ' + fmt(lw, 1), bt <= lf && ht <= lw, 'AISC 360-16 Table B4.1a', bt <= lf && ht <= lw ? '' : 'Slender sections (AISC E7) are not in this version: choose a stockier section.');
  R.head('Loads');
  const Pu = Math.max(1.2 * num(p.Pg, 0) + 1.6 * num(p.Pq, 0), 1.4 * num(p.Pg, 0)), Mx = num(p.Mx, 0);
  R.step('Design axial load Pu', '1.2D + 1.6L', fmt(Pu, 1) + ' kN', 'ASCE 7-16 2.3.1');
  R.head('Compression');
  const sx = Kx * L / S.rx, sy = Ky * L / S.ry, sl = Math.max(sx, sy);
  R.step('Slenderness KL/r', 'x: ' + fmt(sx, 0) + ', y: ' + fmt(sy, 0), fmt(sl, 0), 'AISC 360-16 E2');
  if (sl > 200) R.warn('KL/r is above 200, the recommended limit for compression members.');
  const Fe = Math.PI ** 2 * E / (sl * sl);
  const Fcr = sl <= 4.71 * Math.sqrt(E / Fy) ? Math.pow(0.658, Fy / Fe) * Fy : 0.877 * Fe;
  const Pc = 0.9 * Fcr * S.A / 1e3;
  R.step('Fcr', sl <= 4.71 * Math.sqrt(E / Fy) ? '0.658^(Fy/Fe) Fy' : '0.877 Fe', fmt(Fcr, 1) + ' MPa', 'AISC 360-16 E3');
  R.step('φPn', '0.9 Fcr Ag', fmt(Pc, 1) + ' kN', 'AISC 360-16 E1, E3');
  let Mr = Mx, Mc = 1;
  if (Mx > 0) {
    R.head('Bending (with P-δ amplification)');
    const Pe1 = Math.PI ** 2 * E * S.Ix / Math.pow(Kx * L, 2) / 1e3;
    const B1 = Math.max(1, 1 / (1 - Pu / Pe1));
    Mr = B1 * Mx;
    R.step('B1', 'Cm / (1 − Pr/Pe1), Cm = 1.0 (conservative)', fmt(B1, 3), 'AISC 360-16 Appendix 8.2.1');
    if (Pu >= Pe1) R.fail('Axial load exceeds the elastic buckling load: section far too small.');
    Mc = flexAISC(R, S, Fy, Lb, Cb);
    R.step('Mr', 'B1 × Mx', fmt(Mr, 1) + ' kNm', '');
  }
  R.head('Interaction');
  const pr = Pu / Pc;
  const u = pr >= 0.2 ? pr + 8 / 9 * Mr / Mc : pr / 2 + Mr / Mc;
  R.check('Combined axial and bending', pr >= 0.2 ? 'Pr/Pc + 8/9 Mr/Mc' : 'Pr/2Pc + Mr/Mc', fmt(u, 3) + ' ≤ 1.0', u <= 1, 'AISC 360-16 H1.1 (' + (pr >= 0.2 ? 'H1-1a' : 'H1-1b') + ')', u > 1 ? 'Heavier section or shorter unbraced length.' : '');
  R.summary.push(S.name + ', Fy ' + Fy + ' MPa, height ' + fmt(L / 1000, 2) + ' m');
  R.summary.push('φPn = ' + fmt(Pc, 0) + ' kN' + (Mx > 0 ? ', φMn = ' + fmt(Mc, 1) + ' kNm' : ''));
  R.summary.push('Utilisation: ' + fmt(u * 100, 0) + '%');
  return R;
}

// ---------------------------------------------------------------- BOLTS AND WELDS (AISC 360-16 J2, J3)
const BOLTS = [['M16', 16], ['M20', 20], ['M22', 22], ['M24', 24], ['5/8 in', 15.9], ['3/4 in', 19.1], ['7/8 in', 22.2], ['1 in', 25.4]];
const BOLT_GRADES = [['A325N', 'A325 / F3125 — threads in the shear plane (N)', 372], ['A325X', 'A325 / F3125 — threads excluded (X)', 469], ['A490N', 'A490 — threads included (N)', 469], ['A307', 'A307 / Grade 4.6 type', 186]];
function connection(code, p) {
  const R = Result(code, 'connection');
  if (aiscOnly(R, code, 'Steel connections')) return R;
  const Vu = num(p.Vu, 0), t = num(p.t, 10), Fu = num(p.Fu, 400);
  R.step('Design load', 'factored (LRFD)', fmt(Vu, 1) + ' kN', '');
  if (p.mode !== 'weld') {
    const B = BOLTS.find((x) => x[0] === p.bolt) || BOLTS[1], d = B[1];
    const G = BOLT_GRADES.find((x) => x[0] === p.grade) || BOLT_GRADES[0];
    const n = Math.max(1, Math.round(num(p.n, 2))), m = Math.max(1, Math.round(num(p.planes, 1)));
    const le = num(p.le, 35), s = num(p.s, 70), dh = d + (/in/.test(B[0]) ? 1.6 : 2);
    R.head('Bolt shear');
    const Ab = Math.PI * d * d / 4;
    const Vb = 0.75 * G[2] * Ab * m / 1e3;
    R.step('φRn per bolt', '0.75 Fnv Ab × planes, Fnv = ' + G[2] + ' MPa', fmt(Vb, 1) + ' kN', 'AISC 360-16 J3.6, Table J3.2');
    R.check('Bolt group shear (' + n + ' bolts)', fmt(Vu, 1) + ' kN', '≤ ' + fmt(n * Vb, 1) + ' kN', Vu <= n * Vb, 'AISC 360-16 J3.6');
    R.head('Bearing and tear-out at the holes');
    const lcE = le - dh / 2, lcI = s - dh;
    const rb = (lc) => 0.75 * Math.min(1.2 * lc * t * Fu, 2.4 * d * t * Fu) / 1e3;
    const nE = Math.min(n, Math.max(1, Math.round(num(p.rowsE, 1))));
    const Rb = nE * rb(lcE) + (n - nE) * rb(lcI);
    R.step('Clear distances lc', 'edge le − dh/2; between holes s − dh (dh = ' + fmt(dh, 1) + ' mm)', fmt(lcE, 1) + ' mm, ' + fmt(lcI, 1) + ' mm', '');
    R.check('Bearing / tear-out (thinnest ply ' + t + ' mm)', fmt(Vu, 1) + ' kN', '≤ ' + fmt(Rb, 1) + ' kN', Vu <= Rb, 'AISC 360-16 J3.10 (J3-6a, J3-6c)');
    R.check('Bolt spacing', fmt(s, 0) + ' mm', '≥ 3d = ' + fmt(3 * d, 0) + ' mm (2⅔d minimum)', s >= 2.667 * d, 'AISC 360-16 J3.3');
    R.summary.push(n + ' × ' + B[0] + ' ' + G[0] + ': ' + fmt(Math.min(n * Vb, Rb), 1) + ' kN capacity');
  } else {
    const w = num(p.w, 6), L = num(p.Lw, 100), FEXX = num(p.FEXX, 482);
    R.head('Fillet weld');
    const Rw = 0.75 * 0.6 * FEXX * 0.707 * w * L / 1e3;
    R.step('φRn', '0.75 × 0.60 FEXX × 0.707 w × L', fmt(Rw, 1) + ' kN', 'AISC 360-16 J2.4 (J2-3)');
    R.check('Weld strength', fmt(Vu, 1) + ' kN', '≤ ' + fmt(Rw, 1) + ' kN', Vu <= Rw, 'AISC 360-16 J2.4');
    const wmin = t <= 6 ? 3 : t <= 13 ? 5 : t <= 19 ? 6 : 8;
    R.check('Minimum weld size for ' + t + ' mm plate', w + ' mm', '≥ ' + wmin + ' mm', w >= wmin, 'AISC 360-16 Table J2.4');
    R.check('Minimum length', fmt(L, 0) + ' mm', '≥ 4w = ' + fmt(4 * w, 0) + ' mm', L >= 4 * w, 'AISC 360-16 J2.2b');
    const Rbase = 0.75 * 0.6 * Fu * t * L / 1e3;
    R.check('Base metal shear rupture', fmt(Vu, 1) + ' kN', '≤ 0.75 × 0.6 Fu t L = ' + fmt(Rbase, 1) + ' kN', Vu <= Rbase, 'AISC 360-16 J4.2');
    R.summary.push(w + ' mm fillet weld × ' + fmt(L, 0) + ' mm: ' + fmt(Rw, 1) + ' kN');
  }
  return R;
}

// ---------------------------------------------------------------- LEVELLING (height of collimation)
function levels(code, p) {
  const R = Result(code, 'levels');
  const rows = (p.rows || []).filter((r) => r && (r.bs !== '' || r.is !== '' || r.fs !== '') && (r.bs != null || r.is != null || r.fs != null));
  let RL = num(p.start, NaN);
  if (!isFinite(RL) || !rows.length) { R.fail('Enter the starting benchmark level and the staff readings.'); return R; }
  R.head('Reduced levels');
  let HI = NaN, sBS = 0, sFS = 0, first = RL, out = [];
  rows.forEach((r, i) => {
    const bs = parseFloat(r.bs), is = parseFloat(r.is), fs = parseFloat(r.fs);
    if (i === 0) { if (!isFinite(bs)) { R.fail('The first reading must be a backsight on the benchmark.'); return; } HI = RL + bs; sBS += bs; R.step(r.pt || 'BM', 'BS ' + fmt(bs, 3) + ', HI = ' + fmt(HI, 3), fmt(RL, 3), ''); out.push([r.pt, RL]); return; }
    if (isFinite(fs)) { RL = HI - fs; sFS += fs; }
    else if (isFinite(is)) RL = HI - is;
    const note = isFinite(fs) ? 'FS ' + fmt(fs, 3) : 'IS ' + fmt(is, 3);
    if (isFinite(bs)) { HI = RL + bs; sBS += bs; }
    R.step(r.pt || 'Point ' + (i + 1), note + (isFinite(bs) ? ', change point BS ' + fmt(bs, 3) + ', HI = ' + fmt(HI, 3) : ''), fmt(RL, 3), '');
    out.push([r.pt, RL]);
  });
  R.head('Checks');
  const chk = sBS - sFS - (RL - first);
  R.check('Arithmetic check ΣBS − ΣFS = last − first', fmt(sBS - sFS, 3), '= ' + fmt(RL - first, 3), Math.abs(chk) < 0.0005, '');
  const close = parseFloat(p.close);
  if (isFinite(close)) {
    const mis = (RL - close) * 1000, K = Math.max(num(p.km, 0.1), 0.01), allow = num(p.c, 12) * Math.sqrt(K);
    R.check('Misclosure on known level', fmt(mis, 1) + ' mm', '≤ ± ' + fmt(allow, 1) + ' mm (' + num(p.c, 12) + '√K, K = ' + fmt(K, 2) + ' km)', Math.abs(mis) <= allow, 'Survey specification', Math.abs(mis) > allow ? 'Re-level the run.' : '');
    R.summary.push('Misclosure: ' + fmt(mis, 1) + ' mm');
  }
  R.summary.unshift(out.length + ' points reduced; last level ' + fmt(RL, 3) + ' m');
  return R;
}

// ---------------------------------------------------------------- CUT AND FILL (grid method)
function parseGrid(text) {
  return String(text || '').trim().split(/\n+/).map((l) => l.trim().split(/[\s,;\t]+/).map(Number).filter((x) => isFinite(x))).filter((r) => r.length);
}
function earthworks(code, p) {
  const R = Result(code, 'earthworks');
  const g = parseGrid(p.grid), dx = num(p.dx, 10), dy = num(p.dy, 10), FL = num(p.fl, NaN), strip = num(p.strip, 0) / 1000;
  if (g.length < 2 || g.some((r) => r.length !== g[0].length) || g[0].length < 2) { R.fail('Enter the existing ground levels as rows of numbers, the same count in every row (at least 2 × 2).'); return R; }
  if (!isFinite(FL)) { R.fail('Enter the formation level.'); return R; }
  R.head('Grid');
  R.step('Grid', g.length + ' rows × ' + g[0].length + ' columns at ' + dx + ' × ' + dy + ' m', fmt((g.length - 1) * dy * (g[0].length - 1) * dx, 0) + ' m²', '');
  R.step('Formation level', 'topsoil strip ' + fmt(strip * 1000, 0) + ' mm taken off first', fmt(FL, 3) + ' m', '');
  let cut = 0, fill = 0, cells = 0;
  const A = dx * dy;
  for (let i = 0; i < g.length - 1; i++) for (let j = 0; j < g[0].length - 1; j++) {
    const h = [g[i][j], g[i][j + 1], g[i + 1][j], g[i + 1][j + 1]].map((z) => z - strip - FL);
    const pos = h.filter((x) => x > 0).reduce((a, b) => a + b, 0), neg = -h.filter((x) => x < 0).reduce((a, b) => a + b, 0);
    if (!neg) cut += A * pos / 4; else if (!pos) fill += A * neg / 4;
    else { cut += A * pos * pos / (4 * (pos + neg)); fill += A * neg * neg / (4 * (pos + neg)); }
    cells++;
  }
  const topsoil = strip * (g.length - 1) * dy * (g[0].length - 1) * dx;
  const bulk = num(p.bulk, 25) / 100, shrink = num(p.shrink, 10) / 100;
  R.head('Volumes');
  if (strip) R.step('Topsoil strip', 'area × depth', fmt(topsoil, 1) + ' m³', '');
  R.step('Cut (in place)', 'four-point method, transition cells split', fmt(cut, 1) + ' m³', '');
  R.step('Fill (compacted)', '', fmt(fill, 1) + ' m³', '');
  const cutUsable = cut * (1 - shrink);
  R.step('Cut available as compacted fill', 'cut × (1 − ' + fmt(shrink * 100, 0) + '% shrinkage)', fmt(cutUsable, 1) + ' m³', '');
  const bal = cutUsable - fill;
  if (bal >= 0) R.step('Surplus to cart away (loose)', '(cut used − fill) / (1 − shrink) × (1 + ' + fmt(bulk * 100, 0) + '% bulking)', fmt(bal / (1 - shrink) * (1 + bulk), 1) + ' m³', '');
  else R.step('Fill to import (compacted)', 'fill − cut available', fmt(-bal, 1) + ' m³', '');
  R.summary.push('Cut ' + fmt(cut, 1) + ' m³, fill ' + fmt(fill, 1) + ' m³ (in place / compacted)');
  R.summary.push(bal >= 0 ? 'Surplus to cart away: ' + fmt(bal / (1 - shrink) * (1 + bulk), 1) + ' m³ loose' : 'Import: ' + fmt(-bal, 1) + ' m³ compacted fill');
  if (strip) R.summary.push('Topsoil: ' + fmt(topsoil, 1) + ' m³');
  return R;
}

// ---------------------------------------------------------------- SETTING OUT (bearing and distance from a station)
function brg(dE, dN) { let b = Math.atan2(dE, dN) * 180 / Math.PI; return b < 0 ? b + 360 : b; }
function dms(deg) { deg = ((deg % 360) + 360) % 360; let d = Math.floor(deg), m = Math.floor((deg - d) * 60), s = Math.round(((deg - d) * 60 - m) * 60); if (s === 60) { s = 0; m++; } if (m === 60) { m = 0; d++; } return d + '° ' + String(m).padStart(2, '0') + '′ ' + String(s).padStart(2, '0') + '″'; }
function setout(code, p) {
  const R = Result(code, 'setout');
  const sE = num(p.sE, NaN), sN = num(p.sN, NaN), bE = num(p.bE, NaN), bN = num(p.bN, NaN);
  if (![sE, sN, bE, bN].every(isFinite)) { R.fail('Enter the coordinates of the instrument station and the backsight.'); return R; }
  const pts = (p.pts || []).map((x) => ({ name: x.name, E: parseFloat(x.E), N: parseFloat(x.N) })).filter((x) => isFinite(x.E) && isFinite(x.N));
  const b0 = brg(bE - sE, bN - sN);
  R.head('Orientation');
  R.step('Backsight bearing', 'station → backsight', dms(b0), '');
  R.step('Backsight distance', '', fmt(Math.hypot(bE - sE, bN - sN), 3) + ' m', '');
  R.head('Points to set out');
  for (const q of pts) {
    const b = brg(q.E - sE, q.N - sN), dist = Math.hypot(q.E - sE, q.N - sN);
    R.step(q.name || 'Point', 'bearing ' + dms(b) + ', turn ' + dms(b - b0) + ' clockwise from backsight', fmt(dist, 3) + ' m', '');
  }
  if (!pts.length) R.warn('Add the points to set out with their coordinates.');
  R.summary.push('Station ' + fmt(sE, 3) + ' E, ' + fmt(sN, 3) + ' N; backsight bearing ' + dms(b0));
  R.summary.push(pts.length + ' points');
  return R;
}

// ---------------------------------------------------------------- BEARING CAPACITY (general equation, Vesic factors)
function bearing(code, p) {
  const R = Result(code, 'bearing');
  const c = num(p.c, 0), phi = num(p.phi, 30) * Math.PI / 180, gam = num(p.gamma, 18), Df = num(p.Df, 1), B = num(p.B, 1.5), Lf = p.shape === 'strip' ? Infinity : num(p.Lf, B), FS = num(p.FS, 3);
  const wt = p.water || 'deep';
  R.head('Bearing capacity factors');
  const Nq = phi > 0 ? Math.exp(Math.PI * Math.tan(phi)) * Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2) : 1;
  const Nc = phi > 0 ? (Nq - 1) / Math.tan(phi) : 5.14;
  const Ng = 2 * (Nq + 1) * Math.tan(phi);
  R.step('Nc, Nq, Nγ', 'φ = ' + fmt(num(p.phi, 30), 1) + '° (Vesic)', fmt(Nc, 2) + ', ' + fmt(Nq, 2) + ', ' + fmt(Ng, 2), '');
  const BL = isFinite(Lf) ? B / Lf : 0;
  const sc = 1 + BL * Nq / Nc, sq = 1 + BL * Math.tan(phi), sg = Math.max(1 - 0.4 * BL, 0.6);
  const k = Df / B <= 1 ? Df / B : Math.atan(Df / B);
  const dq = 1 + 2 * Math.tan(phi) * Math.pow(1 - Math.sin(phi), 2) * k, dc = phi > 0 ? dq - (1 - dq) / (Nc * Math.tan(phi)) : 1 + 0.4 * k;
  R.step('Shape factors sc, sq, sγ', 'B/L = ' + fmt(BL, 2), fmt(sc, 2) + ', ' + fmt(sq, 2) + ', ' + fmt(sg, 2), '');
  R.step('Depth factors dc, dq', 'Df/B = ' + fmt(Df / B, 2), fmt(dc, 2) + ', ' + fmt(dq, 2), '');
  const gw = 9.81;
  const q = wt === 'surface' ? (gam - gw) * Df : gam * Df;
  const gB = wt === 'deep' ? gam : gam - gw;
  R.step('Overburden q at founding level', wt === 'surface' ? '(γ − γw) Df' : 'γ Df', fmt(q, 1) + ' kPa', '');
  if (wt !== 'deep') R.step('Groundwater', wt === 'surface' ? 'at ground surface' : 'at founding level', 'submerged weight used below the footing', '');
  R.head('Capacity');
  const qu = c * Nc * sc * dc + q * Nq * sq * dq + 0.5 * gB * B * Ng * sg;
  R.step('Ultimate qult', 'c Nc sc dc + q Nq sq dq + ½ γ B Nγ sγ', fmt(qu, 0) + ' kPa', '');
  const qa = qu / FS, qnet = (qu - q) / FS;
  R.step('Allowable (gross)', 'qult / FS, FS = ' + FS, fmt(qa, 0) + ' kPa', '');
  R.step('Allowable (net)', '(qult − q) / FS', fmt(qnet, 0) + ' kPa', '');
  const app = num(p.qapp, 0);
  if (app) R.check('Applied pressure', fmt(app, 0) + ' kPa', '≤ ' + fmt(qa, 0) + ' kPa', app <= qa, '');
  R.warn('Bearing capacity from soil strength only. Settlement, and the values in the site investigation report, govern the allowable pressure used for design.');
  R.summary.push('Allowable bearing ≈ ' + fmt(qa, 0) + ' kPa gross (' + fmt(qnet, 0) + ' kPa net), FS ' + FS);
  R.summary.push('Ultimate ' + fmt(qu, 0) + ' kPa');
  return R;
}

// ---------------------------------------------------------------- FORMWORK PRESSURE (ACI 347R-14 or CIRIA Report 108)
function formwork(code, p) {
  const R = Result(code, 'formwork');
  const H = num(p.H, 3), Rr = num(p.R, 2), T = num(p.T, 30), dens = num(p.dens, 24), col = p.el === 'column';
  const hyd = dens * H;
  R.head('Concrete pressure');
  R.step('Full liquid head', 'ρ g h = ' + fmt(dens, 1) + ' × ' + fmt(H, 2), fmt(hyd, 1) + ' kPa', '');
  let pmax;
  if (p.mix === 'scc') { pmax = hyd; R.step('Self-compacting or pumped from the base', 'design for full liquid head', fmt(pmax, 1) + ' kPa', code === 'ACI' ? 'ACI 347R-14 4.2.2' : 'CIRIA Report 108'); }
  else if (code === 'ACI') {
    const w = dens / 9.81 * 1000;
    const Cw = w < 2240 ? Math.max(0.5 * (1 + w / 2320), 0.8) : w <= 2400 ? 1.0 : w / 2320;
    const Cc = num(p.Cc, 1.0);
    let pr, expr;
    if (col || (Rr <= 2.1 && H <= 4.2)) { pr = 7.2 + 785 * Rr / (T + 17.8); expr = '7.2 + 785R / (T + 17.8)'; }
    else if (Rr <= 4.5) { pr = 7.2 + 1156 / (T + 17.8) + 244 * Rr / (T + 17.8); expr = '7.2 + 1156/(T + 17.8) + 244R/(T + 17.8)'; }
    else { pr = 1e9; expr = 'rate above 4.5 m/h: full liquid head'; }
    pmax = Math.min(Math.max(Cw * Cc * pr, 30 * Cw), hyd);
    R.step('Factors Cw, Cc', 'unit weight, chemistry', fmt(Cw, 2) + ', ' + fmt(Cc, 2), 'ACI 347R-14 Tables 4.2.2.1a, b');
    R.step('Lateral pressure', 'Cw Cc [' + expr + '] ≥ 30Cw, ≤ ρgh', fmt(pmax, 1) + ' kPa', 'ACI 347R-14 4.2.2.1');
  } else {
    const C1 = col ? 1.5 : 1.0, C2 = num(p.C2, 0.3), K = Math.pow(36 / (T + 16), 2), D = dens;
    const inner = H - C1 * Math.sqrt(Rr);
    pmax = inner > 0 ? Math.min(D * (C1 * Math.sqrt(Rr) + C2 * K * Math.sqrt(inner)), hyd) : hyd;
    R.step('Coefficients', 'C1 = ' + C1 + (col ? ' (column)' : ' (wall)') + ', C2 = ' + C2 + ', K = (36/(T+16))² = ' + fmt(K, 2), '', 'CIRIA Report 108');
    R.step('Maximum pressure', 'D [C1√R + C2 K √(H − C1√R)] ≤ D h', fmt(pmax, 1) + ' kPa', 'CIRIA Report 108');
  }
  const hd = pmax / dens;
  R.step('Depth at which maximum pressure is reached', 'pmax / ρg', fmt(hd, 2) + ' m', '');
  const sh = num(p.sh, 0), sv = num(p.sv, 0), swl = num(p.tie, 0);
  if (sh && sv) {
    R.head('Ties');
    const Ft = pmax * sh * sv;
    R.step('Load on the most heavily loaded tie', 'pmax × ' + sh + ' × ' + sv + ' m', fmt(Ft, 1) + ' kN', '');
    if (swl) R.check('Tie safe working load', fmt(Ft, 1) + ' kN', '≤ ' + fmt(swl, 1) + ' kN', Ft <= swl, 'Supplier', Ft > swl ? 'Closer ties or a stronger tie.' : '');
  }
  R.summary.push('Design formwork pressure: ' + fmt(pmax, 1) + ' kPa');
  R.summary.push('Full liquid head would be ' + fmt(hyd, 1) + ' kPa');
  return R;
}

// ---------------------------------------------------------------- PROPS UNDER A SLAB POUR
function props(code, p) {
  const R = Result(code, 'props');
  const t = num(p.t, 150) / 1000, dens = num(p.dens, 24), fw = num(p.fw, 0.5), cl = num(p.cl, code === 'ACI' ? 2.4 : 1.5);
  const a = num(p.a, 1.2), b = num(p.b, 1.2), swl = num(p.swl, 0);
  R.head('Load during the pour');
  const sl = t * dens;
  R.step('Wet concrete', fmt(t * 1000, 0) + ' mm × ' + dens, fmt(sl, 2) + ' kPa', '');
  R.step('Formwork self-weight', '', fmt(fw, 2) + ' kPa', '');
  R.step('Construction load (workers, equipment, heaping)', '', fmt(cl, 2) + ' kPa', code === 'ACI' ? 'ACI 347R-14 4.1.2 (minimum 2.4 kPa)' : 'BS 5975 / BS EN 12812 (check the scheme)');
  const q = sl + fw + cl;
  R.step('Total', '', fmt(q, 2) + ' kPa', '');
  if (code === 'ACI' && sl + fw + cl < 4.8) R.step('ACI minimum for the combined dead and live load', '4.8 kPa', 'applies', 'ACI 347R-14 4.1.2');
  const qq = code === 'ACI' ? Math.max(q, 4.8) : q;
  R.head('Props');
  const P = qq * a * b;
  R.step('Load per prop', fmt(qq, 2) + ' kPa × ' + a + ' × ' + b + ' m', fmt(P, 1) + ' kN', '');
  if (swl) R.check('Prop safe working load at its extended height', fmt(P, 1) + ' kN', '≤ ' + fmt(swl, 1) + ' kN', P <= swl, 'Supplier\'s table', P > swl ? 'Closer props or a heavier prop.' : '');
  else R.warn('Enter the prop\'s safe working load at the height it will be used, from the supplier\'s table.');
  R.warn('Check the bearers and joists, the ground or slab under the props, and how long props must stay in. Back-propping of lower floors is not covered here.');
  R.summary.push('Design load ' + fmt(qq, 2) + ' kPa; ' + fmt(P, 1) + ' kN per prop at ' + a + ' × ' + b + ' m');
  return R;
}

// ---------------------------------------------------------------- SCAFFOLD LEG LOADS
const DUTY = {
  ACI: [['light', 'Light duty — 1.2 kPa (25 psf)', 1.2], ['medium', 'Medium duty — 2.4 kPa (50 psf)', 2.4], ['heavy', 'Heavy duty — 3.6 kPa (75 psf)', 3.6]],
  EU: [['1', 'Class 1 — 0.75 kPa (inspection)', 0.75], ['2', 'Class 2 — 1.5 kPa', 1.5], ['3', 'Class 3 — 2.0 kPa', 2.0], ['4', 'Class 4 — 3.0 kPa', 3.0], ['5', 'Class 5 — 4.5 kPa', 4.5], ['6', 'Class 6 — 6.0 kPa', 6.0]]
};
function scaffold(code, p) {
  const R = Result(code, 'scaffold');
  const list = code === 'ACI' ? DUTY.ACI : DUTY.EU;
  const D = list.find((x) => x[0] === p.duty) || list[1];
  const L = num(p.L, 2.0), W = num(p.W, 1.2), H = num(p.H, 6), work = Math.max(1, Math.round(num(p.work, 1))), boarded = Math.max(work, Math.round(num(p.boarded, 2)));
  const board = num(p.board, 0.3), tube = num(p.tube, 0.08), swl = num(p.swl, 0), plate = num(p.plate, 0), ground = num(p.ground, 0);
  R.head('Load on one standard (internal bay)');
  const trib = L * W / 2;
  R.step('Area carried by one standard', 'bay length × width / 2', fmt(trib, 2) + ' m²', '');
  const live = work * D[2] * trib, boards = boarded * board * trib, self = tube * H;
  R.step('Working platform load', work + ' working lift(s) × ' + D[1].split(' — ')[0] + ' ' + D[2] + ' kPa', fmt(live, 2) + ' kN', code === 'ACI' ? 'OSHA 1926.451' : 'BS EN 12811-1 Table 3');
  R.step('Boards', boarded + ' boarded lift(s) × ' + board + ' kPa', fmt(boards, 2) + ' kN', '');
  R.step('Tubes, fittings, ledgers', fmt(tube, 2) + ' kN/m × ' + H + ' m', fmt(self, 2) + ' kN', '');
  const P = live + boards + self;
  R.step('Total at the base', '', fmt(P, 2) + ' kN', '');
  if (swl) R.check('Standard capacity', fmt(P, 2) + ' kN', '≤ ' + fmt(swl, 1) + ' kN', P <= swl, 'Supplier / design guide');
  if (plate && ground) {
    const qb = P / plate;
    R.check('Ground bearing under the sole board', fmt(qb, 0) + ' kPa', '≤ ' + fmt(ground, 0) + ' kPa', qb <= ground, '', qb > ground ? 'Larger sole boards.' : '');
  }
  R.warn('Ties to the building, bracing and the scaffold design itself must follow the scaffold supplier or the scaffold designer.');
  R.summary.push('Leg load: ' + fmt(P, 2) + ' kN (' + D[1].split(' — ')[0] + ', ' + work + ' working lift)');
  return R;
}

Object.assign(RUN, { steelbeam, steelcol, connection, levels, earthworks, setout, bearing, formwork, props, scaffold });
Object.assign(GE, { WSHAPES, BOLTS, BOLT_GRADES, DUTY, steelSection: section });
})(typeof window !== 'undefined' ? window : globalThis);
