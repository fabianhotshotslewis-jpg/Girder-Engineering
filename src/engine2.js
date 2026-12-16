/* GIRDER Phase 2 calculations: laps, bar schedules, masonry, timber roofs, uplift, drainage, assessment and repair. */
(function (root) {
'use strict';
const GE = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./engine.js') : root.GE;
const { Result, fmt, num, bar, ultimate, coefficients, beta1, fctm, ES, RUN } = GE._;
const CODES = GE.CODES;
const ksi = 0.006895; // psi -> MPa ×

// ---------------------------------------------------------------- ANCHORAGE AND LAPS (straight bars in tension)
function lap(code, p) {
  const R = Result(code, 'lap');
  const C = CODES[code];
  const B = bar(p.bar || '16'), db = B.d, fc = num(p.fc, C.fcDefault), fy = num(p.fy, C.fyDefault);
  const top = p.position === 'top', many = p.lapped !== 'half';
  let ld, lap, hook = null;
  R.head('Bar');
  R.step('Bar', B.label, 'db = ' + fmt(db, 1) + ' mm', '');
  R.head('Tension development / anchorage length');
  if (code === 'ACI') {
    const sf = Math.min(Math.sqrt(fc), 8.3);
    const pt = top ? 1.3 : 1.0, pe = p.coating === 'epoxy' ? 1.5 : 1.0, pg = fy <= 420 ? 1.0 : fy <= 550 ? 1.15 : 1.3;
    const good = p.spacing !== 'tight';
    const div = good ? (db <= 19.1 ? 2.1 : 1.7) : (db <= 19.1 ? 1.4 : 1.1);
    R.step('Modification factors', 'ψt (top bar) = ' + pt + ', ψe (coating) = ' + pe + ', ψg (grade) = ' + pg, 'ψt ψe = ' + fmt(Math.min(pt * pe, 1.7), 2) + ' (≤ 1.7)', 'ACI 318-19 Table 25.4.2.5');
    ld = Math.max(fy * Math.min(pt * pe, 1.7) * pg / (div * sf) * db, 300);
    R.step('Development length ld', 'fy ψt ψe ψg / (' + div + ' λ √f\'c) × db ≥ 300 mm', fmt(ld, 0) + ' mm (' + fmt(ld / db, 0) + ' db)', 'ACI 318-19 Table 25.4.2.3');
    if (!good) R.warn('Bars closer than the simplified-case limits use the larger development length. A detailed calculation (ACI 318-19 25.4.2.4) can give a shorter length.');
    lap = Math.max((many ? 1.3 : 1.0) * ld, 300);
    R.step('Tension lap', (many ? 'Class B: 1.3 ld' : 'Class A: 1.0 ld') + ' ≥ 300 mm', fmt(lap, 0) + ' mm', 'ACI 318-19 25.5.2');
    const pc = fc < 42 ? fc / 105 + 0.6 : 1.0;
    hook = Math.max(fy * pe * 1.6 * 1.0 * pc / (23 * sf) * Math.pow(db, 1.5), 8 * db, 150);
    R.step('Standard 90° hook ldh', 'fy ψe ψr ψo ψc / (23 λ √f\'c) × db^1.5, ψr = 1.6, ψc = ' + fmt(pc, 2), fmt(hook, 0) + ' mm', 'ACI 318-19 25.4.3.1');
  } else if (code === 'BS') {
    const fbu = 0.5 * Math.sqrt(fc);
    R.step('Ultimate bond stress fbu', 'β √fcu, β = 0.5 (deformed bars type 2, tension)', fmt(fbu, 2) + ' MPa', 'BS 8110-1 Table 3.26');
    ld = 0.95 * fy * db / (4 * fbu);
    R.step('Anchorage length', 'φ × 0.95 fy / (4 fbu)', fmt(ld, 0) + ' mm (' + fmt(ld / db, 0) + 'φ)', 'BS 8110-1 3.12.8.4');
    const f = top ? 1.4 : 1.0;
    lap = Math.max(f * ld, 15 * db, 300);
    R.step('Tension lap', (top ? '1.4 × anchorage (top bars with small cover)' : '1.0 × anchorage') + ' ≥ 15φ and 300 mm', fmt(lap, 0) + ' mm', 'BS 8110-1 3.12.8.13');
  } else {
    const fctd = 0.7 * fctm(fc) / 1.5, eta1 = top ? 0.7 : 1.0, eta2 = db <= 32 ? 1 : (132 - db) / 100;
    const fbd = 2.25 * eta1 * eta2 * fctd;
    R.step('Design bond stress fbd', '2.25 η1 η2 fctd, η1 = ' + eta1 + ' (' + (top ? 'poor bond' : 'good bond') + ')', fmt(fbd, 2) + ' MPa', 'EN 1992-1-1 8.4.2 (8.2)');
    const lbr = db / 4 * 0.87 * fy / fbd;
    R.step('Basic anchorage lb,rqd', '(φ/4)(fyd / fbd)', fmt(lbr, 0) + ' mm', 'EN 1992-1-1 8.4.3 (8.3)');
    ld = Math.max(lbr, 0.3 * lbr, 10 * db, 100);
    R.step('Design anchorage lbd (α1–α5 = 1.0)', '≥ max(0.3 lb,rqd, 10φ, 100 mm)', fmt(ld, 0) + ' mm (' + fmt(ld / db, 0) + 'φ)', 'EN 1992-1-1 8.4.4');
    const a6 = many ? 1.5 : 1.4;
    lap = Math.max(a6 * lbr, 0.3 * a6 * lbr, 15 * db, 200);
    R.step('Lap length l0', 'α6 lb,rqd, α6 = ' + a6 + (many ? ' (more than 50% lapped)' : ' (50% lapped)'), fmt(lap, 0) + ' mm', 'EN 1992-1-1 8.7.3 (8.10), Table 8.3');
  }
  R.summary.push('Anchorage / development: ' + fmt(Math.ceil(ld / 25) * 25, 0) + ' mm');
  R.summary.push('Tension lap: ' + fmt(Math.ceil(lap / 25) * 25, 0) + ' mm (' + fmt(lap / db, 0) + ' × bar diameter)');
  if (hook) R.summary.push('90° hook (ACI): ' + fmt(Math.ceil(hook / 25) * 25, 0) + ' mm');
  R.out = { ld, lap, hook };
  return R;
}

// ---------------------------------------------------------------- BAR BENDING SCHEDULE
const SHAPES = [['straight', 'Straight (A)'], ['L', 'L-bar (A + B)'], ['U', 'U-bar (A + B + C)'], ['link', 'Closed link (2A + 2B + hooks)'], ['custom', 'Cutting length entered (A)']];
function cutLength(row, B) {
  const A = num(row.A, 0), Bd = num(row.B, 0), Cd = num(row.C, 0);
  switch (row.shape) {
    case 'L': return A + Bd;
    case 'U': return A + Bd + Cd;
    case 'link': return 2 * (A + Bd) + 2 * Math.max(10 * B.d, 75);
    default: return A;
  }
}
function bbs(code, p) {
  const R = Result(code, 'bbs');
  const rows = (p.rows || []).filter((r) => r && (num(r.A, 0) > 0));
  const waste = num(p.waste, 0);
  const bySize = {};
  let total = 0;
  R.head('Schedule');
  for (const r of rows) {
    const B = bar(r.size || '12');
    const n = Math.max(0, Math.round(num(r.nMem, 1))) * Math.max(0, Math.round(num(r.nPer, 1)));
    const L = cutLength(r, B);
    const kgm = B.a * 0.00785;
    const kg = n * L / 1000 * kgm;
    total += kg;
    bySize[B.label] = (bySize[B.label] || 0) + kg;
    R.step((r.member || '') + (r.mark ? ' — ' + r.mark : ''), n + ' × ' + B.label + ', ' + (SHAPES.find((s) => s[0] === r.shape) || SHAPES[0])[1].split(' (')[0].toLowerCase() + ', ' + fmt(L, 0) + ' mm each', fmt(kg, 1) + ' kg', '');
  }
  if (!rows.length) { R.fail('Add schedule rows with the bar size, number and dimensions.'); return R; }
  R.head('Totals by bar size');
  for (const k of Object.keys(bySize)) R.step(k, '', fmt(bySize[k], 1) + ' kg', '');
  const tw = total * (1 + waste / 100);
  R.step('Total', 'with ' + fmt(waste, 1) + '% allowance for laps, waste and rolling margin', fmt(tw, 1) + ' kg (' + fmt(tw / 1000, 3) + ' t)', '');
  R.warn('Link cutting lengths include two hooks of max(10 × bar, 75 mm) and ignore bend deductions. Check bent shapes against the bending schedule standard used on the contract.');
  R.summary.push('Total steel: ' + fmt(tw, 1) + ' kg (' + fmt(tw / 1000, 3) + ' tonnes)');
  for (const k of Object.keys(bySize)) R.summary.push(k + ': ' + fmt(bySize[k] * (1 + waste / 100), 1) + ' kg');
  R.out = { total: tw, bySize };
  return R;
}

// ---------------------------------------------------------------- REINFORCED BLOCK WALL, OUT-OF-PLANE (TMS 402-16 strength design)
function masonry(code, p) {
  const R = Result(code, 'masonry');
  if (code !== 'ACI') { R.fail('Block walls for ' + CODES[code].short + ' projects are not in this version (they need BS 5628 or Eurocode 6).'); return R; }
  const H = num(p.H, 3) * 1000, t = num(p.t, 150), tfs = num(p.tfs, 32), fm = num(p.fm, 10.3), fy = num(p.fy, 420);
  const B = bar(p.bar || '12'), s = num(p.s, 600), e = num(p.e, 0);
  const W = num(p.w, 0), PD = num(p.PD, 0), PL = num(p.PL, 0), sw = num(p.sw, 2.2);
  R.head('Section (per metre length)');
  const d = t / 2;
  const As = B.a * 1000 / s;
  const bpb = Math.min(s, 6 * t, 1830);
  const b = 1000 * bpb / s;
  R.step('Steel area', B.label + ' @ ' + s + ' mm, bars central', fmt(As, 0) + ' mm²/m, d = ' + fmt(d, 0) + ' mm', '');
  R.step('Effective compression width', 'min(s, 6t, 1830 mm) per bar', fmt(b, 0) + ' mm/m', 'TMS 402-16 5.1.2');
  const Em = 900 * fm, n = ES / Em;
  R.step('Masonry modulus Em', '900 f\'m', fmt(Em, 0) + ' MPa', 'TMS 402-16 4.2.2');
  const Ag = 2 * tfs * 1000;
  const cases = [['0.9D + 1.0W', 0.9, 0, 1.0], ['1.2D + 1.0W + 0.5Lr', 1.2, 0.5, 1.0]];
  let worst = 0;
  for (const [name, fD, fL, fW] of cases) {
    R.head('Strength check: ' + name);
    const Ptop = fD * PD + fL * PL;
    const Pu = Ptop + fD * sw * H / 2000;
    const wu = fW * W;
    R.step('Axial load at mid-height Pu', 'top load + half the wall', fmt(Pu, 1) + ' kN/m', 'ASCE 7-16 2.3.1');
    const c = (As * fy + Pu * 1000) / (0.64 * fm * b);
    const a = 0.8 * c;
    const Mn = (As * fy + Pu * 1000) * (d - a / 2) / 1e6;
    const phiMn = 0.9 * Mn;
    R.step('Compression block a', '(As fy + Pu) / (0.80 f\'m b)', fmt(a, 1) + ' mm', 'TMS 402-16 9.3.2');
    if (a > tfs) R.warn(name + ': compression block is deeper than the face shell (' + fmt(a, 0) + ' > ' + tfs + ' mm). Grout every cell, or use a thicker block.');
    const Icr = n * (As + Pu * 1000 / fy) * Math.pow(d - c, 2) + b * Math.pow(c, 3) / 3;
    let Mu = wu * Math.pow(H / 1000, 2) / 8 + Ptop * e / 1000 / 2, du = 0;
    for (let i = 0; i < 30; i++) {
      du = 5 * Mu * 1e6 * H * H / (48 * Em * Icr);
      const Mn2 = wu * Math.pow(H / 1000, 2) / 8 + Ptop * e / 1000 / 2 + Pu * du / 1000;
      if (Math.abs(Mn2 - Mu) < 1e-6) { Mu = Mn2; break; }
      Mu = Mn2;
      if (Mu > 1e4) break;
    }
    R.step('Design moment with P-delta', 'wu h²/8 + Puf e/2 + Pu δu (cracked section, iterated)', fmt(Mu, 2) + ' kNm/m (δu = ' + fmt(du, 1) + ' mm)', 'TMS 402-16 9.3.5.4.2');
    R.check('Out-of-plane bending', fmt(Mu, 2) + ' kNm/m', '≤ φMn = ' + fmt(phiMn, 2) + ' kNm/m', Mu <= phiMn, 'TMS 402-16 9.3.5.4, φ = 0.9 (9.1.4)', Mu > phiMn ? 'Closer bar spacing, larger bars or a thicker block.' : '');
    const ax = Pu * 1000 / Ag;
    R.check('Axial stress Pu / Ag (face shells)', fmt(ax, 2) + ' MPa', '≤ 0.20 f\'m = ' + fmt(0.2 * fm, 2) + ' MPa', ax <= 0.2 * fm, 'TMS 402-16 9.3.5.4.1');
    if (ax > 0.05 * fm) R.check('Slenderness h / t (axial above 0.05 f\'m)', fmt(H / t, 1), '≤ 30', H / t <= 30, 'TMS 402-16 9.3.5.4.1');
    worst = Math.max(worst, Mu / phiMn);
  }
  R.head('Service deflection: D + 0.6W');
  const Ps = PD + sw * H / 2000, ws = 0.6 * W;
  const cs = (As * fy + Ps * 1000) / (0.64 * fm * b);
  const Is = n * (As + Ps * 1000 / fy) * Math.pow(d - cs, 2) + b * Math.pow(cs, 3) / 3;
  let Ms = ws * Math.pow(H / 1000, 2) / 8 + PD * e / 1000 / 2, ds = 0;
  for (let i = 0; i < 30; i++) { ds = 5 * Ms * 1e6 * H * H / (48 * Em * Is); Ms = ws * Math.pow(H / 1000, 2) / 8 + PD * e / 1000 / 2 + Ps * ds / 1000; }
  R.check('Mid-height deflection', fmt(ds, 1) + ' mm', '≤ 0.007h = ' + fmt(0.007 * H, 1) + ' mm', ds <= 0.007 * H, 'TMS 402-16 9.3.5.5', 'Cracked section used throughout (conservative).');
  R.summary.push(B.label + ' bars @ ' + s + ' mm in grouted cells, ' + t + ' mm block');
  R.summary.push('Bending utilisation: ' + fmt(worst * 100, 0) + '%');
  R.summary.push('Service deflection: ' + fmt(ds, 1) + ' mm');
  return R;
}

// ---------------------------------------------------------------- TIMBER ROOF MEMBER (NDS 2018 ASD)
const TIMBER = [
  ['SYP2x4', 'Southern Pine No.2 — 2×4 (38 × 89)', 38, 89, 1100, 175, 1400000, 510000],
  ['SYP2x6', 'Southern Pine No.2 — 2×6 (38 × 140)', 38, 140, 1000, 175, 1400000, 510000],
  ['SYP2x8', 'Southern Pine No.2 — 2×8 (38 × 184)', 38, 184, 925, 175, 1400000, 510000],
  ['SYP2x10', 'Southern Pine No.2 — 2×10 (38 × 235)', 38, 235, 800, 175, 1400000, 510000],
  ['SYP2x12', 'Southern Pine No.2 — 2×12 (38 × 286)', 38, 286, 750, 175, 1400000, 510000],
  ['custom', 'Other — enter size and values', 0, 0, 0, 0, 0, 0]
];
function timber(code, p) {
  const R = Result(code, 'timber');
  if (code !== 'ACI') { R.fail('Timber roof members for ' + CODES[code].short + ' projects are not in this version (they need BS 5268 or Eurocode 5).'); return R; }
  const T = TIMBER.find((x) => x[0] === p.species) || TIMBER[2];
  const custom = T[0] === 'custom';
  const b = custom ? num(p.b, 38) : T[2], d = custom ? num(p.d, 184) : T[3];
  const Fb = custom ? num(p.Fb, 0) : T[4] * ksi, Fv = custom ? num(p.Fv, 0) : T[5] * ksi, Ev = custom ? num(p.E, 0) : T[6] * ksi, Emin = custom ? num(p.Emin, 0) : T[7] * ksi;
  const L = num(p.L, 3), sp = num(p.spacing, 0.6);
  const D = num(p.D, 0.3), Lr = num(p.Lr, 0.96), Wd = num(p.Wdown, 0), Wu = Math.abs(num(p.Wup, 0));
  const Cr = (sp <= 0.61 && p.repetitive !== 'no') ? 1.15 : 1.0;
  R.head('Member');
  R.step('Section', b + ' × ' + d + ' mm' + (custom ? '' : ' — ' + T[1].split(' — ')[0]), 'S = ' + fmt(b * d * d / 6 / 1e3, 0) + ' × 10³ mm³', '');
  R.step('Reference values', 'Fb, Fv, E, Emin', fmt(Fb, 2) + ', ' + fmt(Fv, 2) + ', ' + fmt(Ev, 0) + ', ' + fmt(Emin, 0) + ' MPa', custom ? 'entered' : 'NDS 2018 Supplement Table 4B (check grade stamp)');
  if (!(Fb > 0 && Fv > 0 && Ev > 0)) { R.fail('Enter the design values Fb, Fv and E for the timber.'); return R; }
  R.step('Repetitive member factor Cr', sp <= 0.61 && p.repetitive !== 'no' ? 'spacing ≤ 610 mm, 3 or more members' : 'not repetitive', fmt(Cr, 2), 'NDS 2018 4.3.9');
  const S = b * d * d / 6, A = b * d, I = b * Math.pow(d, 3) / 12;
  const lu = num(p.lu, 0) * 1000;
  function CL(FbStar, luMM) {
    if (!luMM) return 1;
    const le = luMM / d < 7 ? 2.06 * luMM : 1.63 * luMM + 3 * d;
    const RB = Math.sqrt(le * d / (b * b));
    const FbE = 1.2 * Emin / (RB * RB), x = FbE / FbStar;
    return (1 + x) / 1.9 - Math.sqrt(Math.pow((1 + x) / 1.9, 2) - x / 0.95);
  }
  const combos = [
    ['D + Lr (down)', D + Lr, 1.25, 0, 'top edge held by sheeting'],
    ['D + 0.6W (down)', D + 0.6 * Wd, 1.6, 0, 'top edge held by sheeting'],
    ['0.6D + 0.6W (uplift)', 0.6 * D - 0.6 * Wu, 1.6, lu, 'bottom edge in compression']
  ];
  let worst = 0, Rup = 0;
  for (const [name, q, CD, luC, note] of combos) {
    if (name.includes('0.6W (down)') && !Wd) continue;
    if (name.includes('uplift') && !Wu) continue;
    R.head(name + ', CD = ' + CD);
    const w = q * sp; // kN/m
    const M = Math.abs(w) * L * L / 8, V = Math.abs(w) * L / 2;
    R.step('Line load', fmt(q, 2) + ' kPa × ' + fmt(sp, 2) + ' m', fmt(w, 3) + ' kN/m' + (w < 0 ? ' (net uplift)' : ''), 'ASCE 7-16 2.4.1');
    if (name.includes('uplift') && w >= 0) { R.step('Net uplift', 'dead load exceeds 0.6 × wind uplift', 'none', ''); continue; }
    const Fbs = Fb * CD * Cr, cl = CL(Fbs, luC), Fbp = Fbs * cl;
    if (luC) R.step('Beam stability CL', 'unbraced length ' + fmt(luC / 1000, 2) + ' m (' + note + ')', fmt(cl, 3), 'NDS 2018 3.3.3');
    else R.step('Beam stability CL', note, '1.00', 'NDS 2018 3.3.3');
    const fb = M * 1e6 / S, fv = 1.5 * V * 1e3 / A, Fvp = Fv * CD;
    R.check('Bending fb ≤ Fb\'', fmt(fb, 2) + ' MPa', '≤ ' + fmt(Fbp, 2) + ' MPa', fb <= Fbp, 'NDS 2018 3.3, Table 4.3.1', fb > Fbp ? 'Deeper member or closer spacing.' : '');
    R.check('Shear fv ≤ Fv\'', fmt(fv, 2) + ' MPa', '≤ ' + fmt(Fvp, 2) + ' MPa', fv <= Fvp, 'NDS 2018 3.4.2');
    worst = Math.max(worst, fb / Fbp, fv / Fvp);
    if (name.includes('uplift')) Rup = Math.abs(w) * L / 2;
  }
  if (Wu && !lu) R.warn('Uplift puts the bottom edge in compression. Enter the unbraced length of the bottom edge (ceiling, purlins or bridging spacing) to check stability.');
  R.head('Deflection');
  const lim = p.ceiling === 'yes' ? 240 : 180;
  const dl = 5 * Lr * sp * Math.pow(L * 1000, 4) / (384 * Ev * I);
  R.check('Roof live load deflection', fmt(dl, 1) + ' mm', '≤ L/' + lim + ' = ' + fmt(L * 1000 / lim, 1) + ' mm', dl <= L * 1000 / lim, 'IBC 2018 Table 1604.3');
  const dt = 5 * (D + Lr) * sp * Math.pow(L * 1000, 4) / (384 * Ev * I);
  R.check('Dead + live deflection', fmt(dt, 1) + ' mm', '≤ L/120 = ' + fmt(L * 1000 / 120, 1) + ' mm', dt <= L * 1000 / 120, 'IBC 2018 Table 1604.3');
  R.summary.push(b + ' × ' + d + ' mm @ ' + fmt(sp * 1000, 0) + ' mm, span ' + fmt(L, 2) + ' m');
  R.summary.push('Stress utilisation: ' + fmt(worst * 100, 0) + '%');
  if (Rup) R.summary.push('Uplift at each end: ' + fmt(Rup, 2) + ' kN (0.6D + 0.6W) — use for straps');
  R.out = { Rup };
  return R;
}

// ---------------------------------------------------------------- ROOF UPLIFT AND STRAPS (ASD 0.6D + 0.6W)
function uplift(code, p) {
  const R = Result(code, 'uplift');
  if (code !== 'ACI') { R.fail('This check uses ASCE 7 wind and load combinations, which do not belong to ' + CODES[code].short + ' projects.'); return R; }
  const Wu = Math.abs(num(p.Wup, 0)), D = num(p.D, 0), sp = num(p.spacing, 0.6), span = num(p.span, 3), oh = num(p.overhang, 0);
  const cap = num(p.cap, 0), per = Math.max(1, Math.round(num(p.per, 1))), Woh = Math.abs(num(p.Woh, Wu));
  if (!Wu) { R.fail('Enter the wind uplift pressure on the roof (from the wind calculation).'); return R; }
  R.head('Load at each connection');
  const A = sp * span / 2, Ao = sp * oh;
  R.step('Area to each support', fmt(sp, 2) + ' m × (' + fmt(span, 2) + ' m / 2)' + (oh ? ' + overhang ' + fmt(oh, 2) + ' m' : ''), fmt(A + Ao, 2) + ' m²', '');
  const T = 0.6 * Wu * A + 0.6 * Woh * Ao - 0.6 * D * (A + Ao);
  R.step('Net uplift T', '0.6 W × area (overhang uses its own pressure) − 0.6 D × area', fmt(T, 2) + ' kN', 'ASCE 7-16 2.4.1 (0.6D + 0.6W)');
  if (T <= 0) { R.summary.push('No net uplift: dead load holds the roof down'); return R; }
  if (cap > 0) {
    const n = Math.ceil(T / cap);
    R.check('Strap capacity (' + per + ' per connection)', fmt(T, 2) + ' kN', '≤ ' + per + ' × ' + fmt(cap, 2) + ' = ' + fmt(per * cap, 2) + ' kN', T <= per * cap, 'Manufacturer allowable load for wind', T > per * cap ? 'Use ' + n + ' straps per connection or a stronger strap.' : '');
    R.summary.push('Straps needed: ' + n + ' per connection (' + fmt(cap, 2) + ' kN each)');
  } else R.warn('Enter the strap\'s allowable uplift load from the manufacturer to check it.');
  R.step('Uplift on the wall per metre', 'T / spacing', fmt(T / sp, 2) + ' kN/m', '');
  R.warn('Carry this uplift all the way down: strap to the ring beam, ring beam to the wall reinforcement, and walls to the foundation.');
  R.summary.unshift('Net uplift: ' + fmt(T, 2) + ' kN at each support (' + fmt(T / sp, 2) + ' kN/m of wall)');
  R.out = { T };
  return R;
}

// ---------------------------------------------------------------- hydraulics helpers
function manning(Aw, P, S, n) { const Rh = Aw / P; return Aw * Math.pow(Rh, 2 / 3) * Math.sqrt(S) / n; } // m³/s
function circSeg(D, y) { // area and wetted perimeter of circle diameter D flowing at depth y
  const r = D / 2, th = 2 * Math.acos(Math.max(-1, Math.min(1, (r - y) / r)));
  return { A: r * r * (th - Math.sin(th)) / 2, P: r * th };
}
const IPC_LEADERS = [[50, '2 in (50 mm)', 1.89], [75, '3 in (75 mm)', 5.77], [100, '4 in (100 mm)', 12.1], [125, '5 in (125 mm)', 22.7], [150, '6 in (150 mm)', 35.4], [200, '8 in (200 mm)', 76.0]];

// ---------------------------------------------------------------- ROOF DRAINAGE: GUTTERS AND DOWNPIPES
function drain(code, p) {
  const R = Result(code, 'drain');
  const A = num(p.area, 0), i = num(p.i, 0), nd = Math.max(1, Math.round(num(p.ndp, 1)));
  if (!(A > 0 && i > 0)) { R.fail('Enter the roof area and the design rainfall intensity.'); return R; }
  R.head('Flow');
  const Q = i * A / 3600;
  R.step('Roof runoff Q', 'i × A / 3600 (roof runoff coefficient 1.0)', fmt(Q, 2) + ' L/s', '');
  const q1 = Q / nd;
  R.step('Flow to each downpipe', 'Q / ' + nd, fmt(q1, 2) + ' L/s', '');
  R.head('Gutter');
  const S = 1 / Math.max(num(p.fall, 200), 1), n = num(p.n, 0.011);
  const W = num(p.gw, 150) / 1000, Dg = num(p.gd, 100) / 1000, fb = num(p.free, 25) / 1000;
  const y = Math.max(Dg - fb, 0.001);
  let Aw, P;
  if (p.gshape === 'half') { const c = circSeg(W, Math.min(y, W / 2)); Aw = c.A; P = c.P; }
  else { Aw = W * y; P = W + 2 * y; }
  const Qg = manning(Aw, P, S, n) * 1000;
  R.step('Gutter flow depth', (p.gshape === 'half' ? 'half-round ' : 'box ') + fmt(W * 1000, 0) + ' mm, depth less ' + fmt(fb * 1000, 0) + ' mm freeboard', fmt(y * 1000, 0) + ' mm', '');
  R.step('Gutter capacity', 'Manning: (1/n) A R^⅔ S^½, n = ' + n + ', fall 1 in ' + fmt(1 / S, 0), fmt(Qg, 2) + ' L/s', '');
  const share = p.outlet === 'centre' ? q1 / 2 : q1;
  R.check('Gutter run to each outlet', fmt(share, 2) + ' L/s', '≤ ' + fmt(Qg, 2) + ' L/s', share <= Qg, '', share > Qg ? 'Larger gutter, more outlets or a steeper fall.' : '');
  if (p.outlet === 'centre') R.step('Outlet position', 'gutter falls both ways to the outlet', 'each side carries half', '');
  R.head('Downpipe');
  if (code === 'ACI') {
    const dpd = num(p.dp, 100);
    const L = IPC_LEADERS.find((x) => x[0] === dpd) || IPC_LEADERS[2];
    R.check('Downpipe ' + L[1], fmt(q1, 2) + ' L/s', '≤ ' + fmt(L[2], 1) + ' L/s', q1 <= L[2], 'IPC 2018 Table 1106.2 (converted to L/s)', q1 > L[2] ? 'Larger downpipe or more of them.' : '');
  } else R.warn('Downpipe sizing for ' + CODES[code].short + ' projects is not in this version; check downpipes to the drainage standard in the contract.');
  R.summary.push('Roof runoff: ' + fmt(Q, 2) + ' L/s, ' + fmt(q1, 2) + ' L/s per downpipe');
  R.summary.push('Gutter capacity: ' + fmt(Qg, 2) + ' L/s');
  return R;
}

// ---------------------------------------------------------------- SITE RUNOFF AND DRAIN SIZE (Rational method + Manning)
const RUNOFF_C = [['Roofs', 0.9], ['Concrete or asphalt paving', 0.85], ['Gravel surfaces', 0.5], ['Bare compacted earth', 0.6], ['Lawns and grass', 0.3], ['Dense vegetation', 0.2]];
function runoff(code, p) {
  const R = Result(code, 'runoff');
  const i = num(p.i, 0);
  const areas = (p.areas || []).map((a) => ({ name: a.name, A: num(a.A, 0), C: num(a.C, 0) })).filter((a) => a.A > 0);
  if (!(i > 0) || !areas.length) { R.fail('Enter the rainfall intensity and at least one area with its runoff coefficient.'); return R; }
  R.head('Peak runoff (Rational method Q = C i A)');
  let CA = 0, At = 0;
  for (const a of areas) { CA += a.C * a.A; At += a.A; R.step(a.name || 'Area', fmt(a.A, 0) + ' m² × C ' + fmt(a.C, 2), fmt(a.C * a.A, 0) + ' m²', ''); }
  const Q = CA * i / 3600 / 1000; // m³/s
  R.step('Weighted C', 'Σ C A / Σ A', fmt(CA / At, 2), '');
  R.step('Peak flow Q', 'Σ(C A) × i / 3.6 × 10⁶', fmt(Q * 1000, 1) + ' L/s (' + fmt(Q, 3) + ' m³/s)', '');
  R.head('Drain capacity (Manning, flowing full)');
  const S = num(p.slope, 1) / 100, n = num(p.n, 0.013);
  let Aw, P, label;
  if (p.dtype === 'pipe') { const D = num(p.D, 300) / 1000; Aw = Math.PI * D * D / 4; P = Math.PI * D; label = 'Pipe ' + fmt(D * 1000, 0) + ' mm'; }
  else { const W = num(p.W, 450) / 1000, H = num(p.H, 450) / 1000 - num(p.free, 75) / 1000; Aw = W * H; P = W + 2 * H; label = 'Channel ' + fmt(W * 1000, 0) + ' wide, ' + fmt(H * 1000, 0) + ' mm flow depth'; }
  const Qc = manning(Aw, P, S, n), V = Qc / Aw, Vd = Q / Aw;
  R.step(label, 'slope ' + fmt(S * 100, 2) + '%, n = ' + n, fmt(Qc * 1000, 1) + ' L/s', '');
  R.check('Drain capacity', fmt(Q * 1000, 1) + ' L/s', '≤ ' + fmt(Qc * 1000, 1) + ' L/s', Q <= Qc, '', Q > Qc ? 'Larger drain or steeper slope.' : '');
  R.check('Velocity at full flow (self-cleansing)', fmt(V, 2) + ' m/s', '≥ 0.6 m/s', V >= 0.6, 'Good practice', V < 0.6 ? 'Silt will settle: steepen the drain.' : '');
  R.check('Velocity at full flow (scour)', fmt(V, 2) + ' m/s', '≤ ' + (p.lining === 'earth' ? '1.0' : '3.0') + ' m/s', V <= (p.lining === 'earth' ? 1.0 : 3.0), 'Good practice', '');
  R.summary.push('Peak runoff: ' + fmt(Q * 1000, 1) + ' L/s from ' + fmt(At, 0) + ' m²');
  R.summary.push(label + ': ' + fmt(Qc * 1000, 1) + ' L/s capacity, ' + fmt(V, 2) + ' m/s');
  return R;
}

// ---------------------------------------------------------------- EXISTING BEAM CAPACITY
function existing(code, p) {
  const R = Result(code, 'existing');
  const C = CODES[code];
  const b = num(p.b, 230), h = num(p.h, 450), cover = num(p.cover, 40), L = num(p.L, 5);
  const fc = num(p.fc, C.fcDefault), fy = num(p.fy, C.fyDefault), fyv = num(p.fyv, C.fyvDefault);
  const loss = Math.min(Math.max(num(p.loss, 0), 0), 90) / 100;
  const mb = bar(p.bar || '16'), lk = bar(p.link || '10');
  const nB = Math.max(1, Math.round(num(p.nB, 3))), sv = num(p.sv, 200), legs = num(p.legs, 2);
  R.head('Existing section');
  const As = nB * mb.a * (1 - loss), Asv = legs * lk.a * (1 - loss);
  const d = h - cover - lk.d - mb.d / 2;
  R.step('Bottom steel after section loss', nB + ' × ' + mb.label + ' × (1 − ' + fmt(loss * 100, 0) + '%)', fmt(As, 0) + ' mm²', '');
  R.step('Links after section loss', legs + ' legs × ' + lk.label + ' @ ' + sv + ' mm', fmt(Asv, 0) + ' mm²', '');
  R.step('Effective depth d', 'h − cover − link − bar/2', fmt(d, 0) + ' mm', '');
  R.head('Loads now on the beam');
  const sw = b * h / 1e6 * C.density;
  const G = num(p.gk, 0) + sw, Q = num(p.qk, 0);
  const u = ultimate(code, G, Q);
  R.step('Design load w', u.expr + ' (self-weight ' + fmt(sw, 2) + ' kN/m included)', fmt(u.w, 2) + ' kN/m', C.comboClause);
  let M, V;
  if (p.support === 'user') { M = num(p.Msag, 0); V = num(p.V, 0); R.step('From analysis', '', 'M = ' + fmt(M, 1) + ' kNm, V = ' + fmt(V, 1) + ' kN', ''); }
  else if (p.support === 'cant') { M = u.w * L * L / 2; V = u.w * L; R.step('Cantilever', 'w L² / 2, w L', fmt(M, 1) + ' kNm, ' + fmt(V, 1) + ' kN', ''); R.warn('For a cantilever the tension steel is at the top: enter the top bars as the "bottom" bars here.'); }
  else { M = u.w * L * L / 8; V = u.w * L / 2; R.step('Simply supported', 'w L² / 8, w L / 2', fmt(M, 1) + ' kNm, ' + fmt(V, 1) + ' kN', ''); }
  R.head('Bending capacity');
  let Mcap;
  if (code === 'ACI') {
    const a = As * fy / (0.85 * fc * b), c = a / beta1(fc), et = 0.003 * (d - c) / c, ety = fy / ES;
    const phi = et >= ety + 0.003 ? 0.9 : et <= ety ? 0.65 : 0.65 + 0.25 * (et - ety) / 0.003;
    Mcap = phi * As * fy * (d - a / 2) / 1e6;
    R.step('φMn', 'φ As fy (d − a/2), a = ' + fmt(a, 1) + ' mm, εt = ' + fmt(et, 4) + ', φ = ' + fmt(phi, 2), fmt(Mcap, 1) + ' kNm', 'ACI 318-19 22.2, Table 21.2.2');
  } else if (code === 'BS') {
    let x = 0.95 * fy * As / (0.45 * fc * b * 0.9);
    let z = Math.min(d - 0.45 * x, 0.95 * d);
    Mcap = 0.95 * fy * As * z / 1e6;
    const cap = 0.156 * fc * b * d * d / 1e6;
    if (Mcap > cap) { Mcap = cap; R.warn('Section is over-reinforced: capacity limited by the concrete (0.156 fcu b d²).'); }
    R.step('Mu', '0.95 fy As z, x = ' + fmt(x, 0) + ' mm, z = ' + fmt(z, 0) + ' mm', fmt(Mcap, 1) + ' kNm', 'BS 8110-1 3.4.4.4');
  } else {
    const x = 0.87 * fy * As / (0.567 * fc * b * 0.8);
    const z = Math.min(d - 0.4 * x, 0.95 * d);
    Mcap = 0.87 * fy * As * z / 1e6;
    const cap = 0.167 * fc * b * d * d / 1e6;
    if (Mcap > cap) { Mcap = cap; R.warn('Section is over-reinforced: capacity limited by the concrete (0.167 fck b d²).'); }
    R.step('MRd', '0.87 fyk As z, x = ' + fmt(x, 0) + ' mm, z = ' + fmt(z, 0) + ' mm', fmt(Mcap, 1) + ' kNm', 'EN 1992-1-1 6.1');
  }
  R.check('Bending', fmt(M, 1) + ' kNm', '≤ ' + fmt(Mcap, 1) + ' kNm', M <= Mcap, '', M > Mcap ? 'Beam is overstressed: strengthen, add support or reduce load.' : '');
  R.head('Shear capacity');
  let Vcap;
  if (code === 'ACI') {
    const sf = Math.min(Math.sqrt(fc), 8.3), Vc = 0.17 * sf * b * d, Vs = Math.min(Asv * Math.min(fyv, 420) * d / sv, 0.66 * sf * b * d);
    Vcap = 0.75 * (Vc + Vs) / 1e3;
    R.step('φ(Vc + Vs)', '0.75 (0.17√f\'c b d + Av fyt d / s)', fmt(Vcap, 1) + ' kN', 'ACI 318-19 22.5');
    if (sv > d / 2) R.warn('Link spacing is more than d/2: the links may not cross every shear crack.');
  } else if (code === 'BS') {
    const pp = Math.min(100 * As / (b * d), 3), vc = 0.79 * Math.pow(pp, 1 / 3) * Math.max(Math.pow(400 / d, 0.25), 1) / 1.25 * Math.pow(Math.min(fc, 40) / 25, 1 / 3);
    const vs = Asv * 0.95 * fyv / (b * sv);
    Vcap = Math.min((vc + vs) * b * d, Math.min(0.8 * Math.sqrt(fc), 5) * b * d) / 1e3;
    R.step('Vcap', '(vc + 0.95 fyv Asv / (b sv)) b d', fmt(Vcap, 1) + ' kN', 'BS 8110-1 3.4.5.3');
    if (sv > 0.75 * d) R.warn('Link spacing is more than 0.75d.');
  } else {
    const z = 0.9 * d, nu1 = 0.6 * (1 - fc / 250), fcd = 0.85 * fc / 1.5;
    const Vs = Asv / sv * z * 0.87 * fyv * 2.5, Vmax = b * z * nu1 * fcd / 2.9;
    const k = Math.min(1 + Math.sqrt(200 / d), 2), Vc = Math.max(0.12 * k * Math.pow(100 * Math.min(As / (b * d), 0.02) * fc, 1 / 3), 0.035 * Math.pow(k, 1.5) * Math.sqrt(fc)) * b * d;
    Vcap = Math.max(Math.min(Vs, Vmax), Vc) / 1e3;
    R.step('VRd', 'max(VRd,s (cot θ = 2.5) ≤ VRd,max, VRd,c)', fmt(Vcap, 1) + ' kN', 'EN 1992-1-1 6.2');
  }
  R.check('Shear', fmt(V, 1) + ' kN', '≤ ' + fmt(Vcap, 1) + ' kN', V <= Vcap, '', V > Vcap ? 'Beam is overstressed in shear: strengthen or reduce load.' : '');
  R.summary.push('Bending: ' + fmt(M / Mcap * 100, 0) + '% of capacity (' + fmt(Mcap, 1) + ' kNm)');
  R.summary.push('Shear: ' + fmt(V / Vcap * 100, 0) + '% of capacity (' + fmt(Vcap, 1) + ' kN)');
  if (loss > 0) R.summary.push('Includes ' + fmt(loss * 100, 0) + '% loss of bar section');
  return R;
}

// ---------------------------------------------------------------- CONDITION SURVEY AND REPAIR
const DEFECTS = [['crack', 'Crack'], ['spall', 'Spalling'], ['rebar', 'Exposed / corroded bars'], ['stain', 'Rust staining'], ['honey', 'Honeycombing'], ['damp', 'Dampness / leaks'], ['deflect', 'Sagging / excessive deflection'], ['other', 'Other']];
const EXPOSURE = {
  ACI: [['dry', 'Dry air or protective membrane', 0.41], ['humid', 'Humidity, moist air, soil', 0.30], ['salt', 'Sea water spray, wetting and drying', 0.15], ['water', 'Water-retaining structure', 0.10]],
  BS: [['dry', 'Mild / moderate exposure', 0.3], ['humid', 'Severe exposure', 0.3], ['salt', 'Very severe / sea water', 0.3], ['water', 'Water-retaining structure', 0.2]],
  EC: [['dry', 'X0, XC1 (dry)', 0.4], ['humid', 'XC2–XC4 (wet, cyclic)', 0.3], ['salt', 'XS1–XS3 (sea water)', 0.3], ['water', 'Water-retaining structure', 0.2]]
};
const CRACK_CLAUSE = { ACI: 'ACI 224R Table 4.1 (guide)', BS: 'BS 8110-2 3.2.4 / BS 8007', EC: 'EN 1992-1-1 Table 7.1N' };
function bre(w) { return w < 0.1 ? 0 : w <= 1 ? 1 : w <= 5 ? 2 : w <= 15 ? 3 : w <= 25 ? 4 : 5; }
function defects(code, p) {
  const R = Result(code, 'defects');
  const rows = (p.rows || []).filter((r) => r && (r.location || r.defect));
  const ex = (EXPOSURE[code].find((x) => x[0] === p.exposure) || EXPOSURE[code][1]);
  const counts = { Urgent: 0, High: 0, Medium: 0, Low: 0 };
  R.head('Limits');
  R.step('Acceptable crack width in concrete', ex[1], fmt(ex[2], 2) + ' mm', CRACK_CLAUSE[code]);
  R.head('Defects and repair');
  for (const r of rows) {
    const w = num(r.width, 0), active = r.active === 'yes', mat = r.material === 'masonry' ? 'masonry' : 'concrete';
    let sev = 'Low', fix = '';
    switch (r.defect) {
      case 'crack':
        if (mat === 'masonry') {
          const cat = bre(w);
          sev = cat <= 1 ? 'Low' : cat === 2 ? 'Medium' : cat === 3 ? 'High' : 'Urgent';
          fix = 'Category ' + cat + ' (BRE Digest 251). ' + (cat <= 2 ? 'Rake out and repoint or fill; redecorate.' : cat === 3 ? 'Open up and repair; consider helical bar stitching; check lintels and supports.' : 'Structural damage: engineer to assess; partial or full rebuilding may be needed.');
        } else if (active) { sev = w > ex[2] ? 'High' : 'Medium'; fix = 'Active crack: find and treat the cause first, then rout and seal with a flexible sealant. Do not epoxy-inject a moving crack.'; }
        else if (w <= ex[2]) { sev = 'Low'; fix = 'Within the acceptable width. Monitor; seal the surface if water can reach it.'; }
        else if (w <= 6) { sev = 'Medium'; fix = 'Dormant crack wider than acceptable: epoxy injection to restore the section (or polymer/cement grout if damp).'; }
        else { sev = 'High'; fix = 'Wide crack: engineer to assess the cause and the member before repair.'; }
        if (r.active === 'unknown' && mat === 'concrete' && w > 0) fix += ' Fix tell-tales to find out if it is moving.';
        break;
      case 'spall': case 'rebar':
        sev = r.defect === 'rebar' ? 'High' : 'Medium';
        fix = 'Break out to sound concrete and about 20 mm behind the bars; clean bars to bright metal; measure section loss (add or replace bars if large — use the Existing beam check); prime the bars; reinstate with polymer-modified repair mortar; apply a protective coating.';
        break;
      case 'stain': sev = 'Medium'; fix = 'Corrosion likely under the surface: hammer-test and check cover; treat as spalling where concrete is loose.'; break;
      case 'honey': sev = w > 50 ? 'High' : 'Medium'; fix = w > 50 ? 'Deep honeycombing: engineer to assess; break out and recast or pressure-grout.' : 'Cut back to sound concrete and fill with repair mortar.'; break;
      case 'damp': sev = 'Medium'; fix = 'Find the water source (roof, gutters, plumbing, rising damp) and stop it before repairing finishes.'; break;
      case 'deflect': sev = 'Urgent'; fix = 'Prop the member if there is any doubt; engineer to assess load and capacity.'; break;
      default: sev = 'Medium'; fix = 'Engineer to inspect and specify the repair.';
    }
    counts[sev]++;
    R.step((r.location || 'Location') + ' — ' + ((DEFECTS.find((d) => d[0] === r.defect) || DEFECTS[7])[1]) + (w ? ' ' + fmt(w, 2) + ' mm' : ''), fix, sev, mat === 'masonry' && r.defect === 'crack' ? 'BRE Digest 251' : '');
  }
  if (!rows.length) { R.fail('Add each defect with its location and type.'); return R; }
  R.summary.push(rows.length + (rows.length === 1 ? ' defect: ' : ' defects: ') + Object.entries(counts).filter(([, v]) => v).map(([k, v]) => v + ' ' + k.toLowerCase()).join(', '));
  if (counts.Urgent) R.warn(counts.Urgent + ' urgent item(s): make safe and get an engineer to assess before other work.');
  R.out = { counts };
  return R;
}

Object.assign(RUN, { lap, bbs, masonry, timber, uplift, drain, runoff, existing, defects });
Object.assign(GE, { SHAPES, TIMBER, IPC_LEADERS, RUNOFF_C, DEFECTS, DEFECT_EXPOSURE: EXPOSURE, cutLength });
})(typeof window !== 'undefined' ? window : globalThis);
