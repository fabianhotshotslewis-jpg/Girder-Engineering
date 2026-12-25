/* GIRDER photo measuring: finds the marker card, corrects perspective, measures on the plane of the card.
   No page code here, so it can be tested on its own. */
(function (root) {
'use strict';
// ---- plane geometry
function solve(A, b) { // Gaussian elimination
  const n = b.length, M = A.map((r, i) => r.concat(b[i]));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function homography(from, to) {
  // scale both sides to about 1 so the sums stay accurate
  const norm = (P) => { const cx = P.reduce((a, p) => a + p[0], 0) / 4, cy = P.reduce((a, p) => a + p[1], 0) / 4, s = P.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cy), 0) / 4 || 1; return { cx, cy, s, p: P.map((p) => [(p[0] - cx) / s, (p[1] - cy) / s]) }; };
  const F = norm(from), T = norm(to), A = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = F.p[i], [u, v] = T.p[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  const h = solve(A, b); if (!h) return null;
  return (p) => { const x = (p[0] - F.cx) / F.s, y = (p[1] - F.cy) / F.s, w = h[6] * x + h[7] * y + 1; if (w <= 1e-6) return null; return [(h[0] * x + h[1] * y + h[2]) / w * T.s + T.cx, (h[3] * x + h[4] * y + h[5]) / w * T.s + T.cy]; };
}
function convexQuad(q) {
  let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (!z) return false; if (!s) s = Math.sign(z); else if (Math.sign(z) !== s) return false; }
  return true;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function rng(seed) { let s = seed >>> 0; const u = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(6.283185307 * u()); }

/* measure(ref, pts): ref = { quad:[4 px points], w, h (mm), sigma (px) } or { line:[2 px points], len (mm), sigma }
   Returns the gap between each tapped point and the next, each with a likely error (about 95 in 100). */
function measure(ref, pts, imgLong, tapSigma) {
  const make = (R) => {
    if (R.quad) { if (!convexQuad(R.quad)) return null; return homography(R.quad, [[0, 0], [R.w, 0], [R.w, R.h], [0, R.h]]); }
    const k = R.len / (dist(R.line[0], R.line[1]) || 1); return (p) => [p[0] * k, p[1] * k];
  };
  const f = make(ref); if (!f || pts.length < 2) return null;
  const run = (g, P) => { const q = P.map(g); const out = []; for (let i = 1; i < q.length; i++) { if (!q[i] || !q[i - 1]) return null; out.push(dist(q[i], q[i - 1])); } return out; };
  const v = run(f, pts); if (!v) return null;
  const n = rng(12345), jit = (p, s) => [p[0] + n() * s, p[1] + n() * s], S = 240;
  const ss = v.map(() => 0); let avg2 = 0, k = 0; const mean = v.reduce((a, b) => a + b, 0) / v.length;
  for (let t = 0; t < S; t++) {
    const R = Object.assign({}, ref); if (ref.quad) R.quad = ref.quad.map((p) => jit(p, ref.sigma)); else R.line = ref.line.map((p) => jit(p, ref.sigma));
    const g = make(R); const o = g && run(g, pts.map((p) => jit(p, tapSigma))); if (!o) continue;
    k++; o.forEach((x, i) => { ss[i] += (x - v[i]) ** 2; }); avg2 += (o.reduce((a, b) => a + b, 0) / o.length - mean) ** 2;
  }
  if (k < S / 2) return null;
  // bars sit slightly above or below the card: allow 6 mm of depth at the distance the photo was taken from
  const px = ref.quad ? (dist(ref.quad[0], ref.quad[1]) + dist(ref.quad[1], ref.quad[2]) + dist(ref.quad[2], ref.quad[3]) + dist(ref.quad[3], ref.quad[0])) / 4 : dist(ref.line[0], ref.line[1]);
  const mm = ref.quad ? (ref.w + ref.h) / 2 : ref.len, D = 0.72 * imgLong * mm / px;
  const rel = Math.hypot(6 / D, ref.quad ? 0 : 0.03);
  const err = (x, varr) => 2 * Math.sqrt(varr / k + (x * rel) ** 2);
  return { gaps: v.map((x, i) => ({ v: x, u: err(x, ss[i]) })), avg: { v: mean, u: err(mean, avg2) }, distance: D };
}

// ---- finding the marker card (square ring with a solid square inside, proportions 1:1:3:1:1)
const PAT = []; for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) { const ring = r === 0 || r === 6 || c === 0 || c === 6, mid = r > 1 && r < 5 && c > 1 && c < 5; PAT.push([c + 0.5, r + 0.5, ring || mid]); }
function shrink(g, w, h, k) { // area average
  if (k === 1) return { g, w, h };
  const W = Math.floor(w / k), H = Math.floor(h / k), o = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.floor((y + 1) * k)); for (let x = 0; x < W; x++) { const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.floor((x + 1) * k)); let s = 0, n = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { s += g[j * w + i]; n++; } o[y * W + x] = s / n; } }
  return { g: o, w: W, h: H };
}
function patternScore(I, q) {
  const f = homography([[0, 0], [7, 0], [7, 7], [0, 7]], q); if (!f) return 0;
  const val = PAT.map(([x, y]) => { const p = f([x, y]); if (!p) return -1; const X = Math.round(p[0]), Y = Math.round(p[1]); return X < 0 || Y < 0 || X >= I.w || Y >= I.h ? -1 : I.g[Y * I.w + X]; });
  if (val.some((v) => v < 0)) return 0;
  let d = 0, l = 0, nd = 0, nl = 0; PAT.forEach((p, i) => { if (p[2]) { d += val[i]; nd++; } else { l += val[i]; nl++; } });
  d /= nd; l /= nl; if (l - d < 25) return 0;
  // the paper outside the ring must be light too
  // try the middle level and the levels between, so a hard shadow across the card still reads
  let t = (d + l) / 2, top = 0; for (const T of [t, d + (l - d) * 0.35, d + (l - d) * 0.25, d + (l - d) * 0.18]) { const n = PAT.filter((p, i) => (val[i] < T) === p[2]).length; if (n > top) { top = n; t = T; } }
  let out = 0; for (const p0 of [[-0.6, 3.5], [7.6, 3.5], [3.5, -0.6], [3.5, 7.6]]) { const p = f(p0); if (!p) continue; const X = Math.round(p[0]), Y = Math.round(p[1]); if (X >= 0 && Y >= 0 && X < I.w && Y < I.h && I.g[Y * I.w + X] > t) out++; }
  if (out < 3) return 0;
  return top / 49;
}
function candidates(I, win) { // win > 0: compare with the surroundings; win < 0: one fixed level (copes with a hard shadow across the card)
  const { g, w, h } = I, N = w * h, S = new Float64Array(win > 0 ? (w + 1) * (h + 1) : 1);
  if (win > 0) for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r; } }
  const dark = new Uint8Array(N), R = win >> 1;
  if (win < 0) for (let i = 0; i < N; i++) dark[i] = g[i] < -win ? 1 : 0;
  else for (let y = 0; y < h; y++) { const a = Math.max(0, y - R), b = Math.min(h, y + R + 1); for (let x = 0; x < w; x++) { const c = Math.max(0, x - R), d = Math.min(w, x + R + 1), m = (S[b * (w + 1) + d] - S[a * (w + 1) + d] - S[b * (w + 1) + c] + S[a * (w + 1) + c]) / ((b - a) * (d - c)); dark[y * w + x] = g[y * w + x] < m - 6 ? 1 : 0; } }
  const st = new Int32Array(N), out = [];
  for (let s = 0; s < N; s++) {
    if (dark[s] !== 1) continue;
    let n = 0, top = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; st[top++] = s; dark[s] = 2; const px = [];
    while (top) { const p = st[--top], x = p % w, y = (p - x) / w; n++; px.push(p); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && dark[p - 1] === 1) { dark[p - 1] = 2; st[top++] = p - 1; } if (x < w - 1 && dark[p + 1] === 1) { dark[p + 1] = 2; st[top++] = p + 1; } if (y > 0 && dark[p - w] === 1) { dark[p - w] = 2; st[top++] = p - w; } if (y < h - 1 && dark[p + w] === 1) { dark[p + w] = 2; st[top++] = p + w; } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (bw < 18 || bh < 18 || bw / bh > 5 || bh / bw > 5 || n < 60 || n > N * 0.5) continue;
    // four corners of the component: farthest points
    const P = (i) => [px[i] % w, Math.floor(px[i] / w)]; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const far = (fn) => { let b = -1e9, k = 0; for (let i = 0; i < px.length; i++) { const x = px[i] % w, y = (px[i] - x) / w, v = fn(x, y); if (v > b) { b = v; k = i; } } return [P(k), b]; };
    const a = far((x, y) => (x - cx) ** 2 + (y - cy) ** 2)[0], c = far((x, y) => (x - a[0]) ** 2 + (y - a[1]) ** 2)[0];
    const L = dist(a, c) || 1, side = (x, y) => ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / L;
    const b1 = far((x, y) => side(x, y)), d1 = far((x, y) => -side(x, y)); if (b1[1] < L * 0.12 || d1[1] < L * 0.12) continue;
    const q = [a, b1[0], c, d1[0]]; if (!convexQuad(q)) continue;
    const m = q.reduce((s0, p) => [s0[0] + p[0] / 4, s0[1] + p[1] / 4], [0, 0]);
    out.push(q.map((p) => [p[0] + Math.sign(p[0] - m[0]) * 0.4, p[1] + Math.sign(p[1] - m[1]) * 0.4]));
  }
  return out;
}
function refine(I, q) { // straight-line fit to each outer edge at full size, then intersect
  const at = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); if (X < 0 || Y < 0 || X >= I.w - 1 || Y >= I.h - 1) return null; const a = x - X, b = y - Y, i = Y * I.w + X, g = I.g; return (g[i] * (1 - a) + g[i + 1] * a) * (1 - b) + (g[i + I.w] * (1 - a) + g[i + I.w + 1] * a) * b; };
  const m = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]), lines = []; let rms = 0;
  for (let e = 0; e < 4; e++) {
    const a = q[e], b = q[(e + 1) % 4], L = dist(a, b); let nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; if ((a[0] - m[0]) * nx + (a[1] - m[1]) * ny < 0) { nx = -nx; ny = -ny; }
    const reach = Math.max(4, L * 0.055), step = Math.max(0.5, reach / 24); let pts = [];
    for (let i = 0; i < 48; i++) {
      const t = 0.1 + 0.8 * i / 47, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, prof = [];
      for (let d = -reach; d <= reach; d += step) { const v = at(x + nx * d, y + ny * d); if (v == null) { prof.length = 0; break; } prof.push([d, v]); }
      if (prof.length < 5) continue;
      let best = 0, k = -1; for (let j = 1; j < prof.length - 1; j++) { const gr = prof[j + 1][1] - prof[j - 1][1]; if (gr > best) { best = gr; k = j; } }
      if (k < 0 || best < 12) continue;
      const G = (j) => j > 0 && j < prof.length - 1 ? prof[j + 1][1] - prof[j - 1][1] : 0, g0 = G(k - 1), g1 = G(k), g2 = G(k + 1), den = g0 - 2 * g1 + g2, off = den ? Math.max(-1, Math.min(1, 0.5 * (g0 - g2) / den)) : 0, d = prof[k][0] + off * step;
      pts.push([x + nx * d, y + ny * d]);
    }
    if (pts.length < 14) return null;
    let line; for (let it = 0; it < 4; it++) {
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length; let xx = 0, xy = 0, yy = 0; for (const p of pts) { const u = p[0] - mx, v = p[1] - my; xx += u * u; xy += u * v; yy += v * v; }
      const th = 0.5 * Math.atan2(2 * xy, xx - yy), dx = Math.cos(th), dy = Math.sin(th); line = [mx, my, dx, dy];
      const r = pts.map((p) => Math.abs((p[0] - mx) * dy - (p[1] - my) * dx)), s = r.slice().sort((x, y) => x - y)[Math.floor(r.length / 2)] * 1.48, keep = pts.filter((p, i) => r[i] <= Math.max(0.6, 2.5 * s)); if (keep.length < 12) break; line.rms = Math.sqrt(r.reduce((z, x) => z + x * x, 0) / r.length); if (keep.length === pts.length) break; pts = keep;
    }
    rms = Math.max(rms, line.rms || 1); lines.push(line);
  }
  const X = (l, k) => { const d = l[2] * k[3] - l[3] * k[2]; if (Math.abs(d) < 1e-6) return null; const t = ((k[0] - l[0]) * k[3] - (k[1] - l[1]) * k[2]) / d; return [l[0] + l[2] * t, l[1] + l[3] * t]; };
  const c = [0, 1, 2, 3].map((i) => X(lines[(i + 3) % 4], lines[i])); if (c.some((p) => !p)) return null;
  const L = dist(q[0], q[2]); if (c.some((p, i) => dist(p, q[i]) > L * 0.12)) return null;
  return { quad: c, rms };
}
function findCard(gray, w, h) {
  const I0 = { g: gray, w, h }, big = Math.max(w, h); let best = null;
  for (const size of [1600, 900, 450]) {
    const k = Math.max(1, big / size); if (size !== 1600 && big / size <= 1) continue;
    const I = shrink(gray, w, h, k);
    for (const win of [75, 35, -60, -85, -110, -140]) for (const q of candidates(I, win)) {
      if (patternScore(I, q) < 0.9) continue;
      const full = q.map((p) => [(p[0] + 0.5) * k - 0.5, (p[1] + 0.5) * k - 0.5]), r = refine(I0, full); if (!r) continue;
      const sc = patternScore(I0, r.quad); if (sc < 0.93) continue;
      const area = dist(r.quad[0], r.quad[2]) * dist(r.quad[1], r.quad[3]); if (!best || area > best.area) best = { quad: r.quad, area, sigma: Math.max(0.5, Math.min(3, r.rms)) };
    }
    if (best) break;
  }
  return best;
}
function verdict(kind, x, u, spec, tol) { // 'pass' | 'fail' | 'unsure'
  if (kind === 'max') return x + u <= spec + tol ? 'pass' : x - u > spec + tol ? 'fail' : 'unsure';
  return x - u >= spec - tol ? 'pass' : x + u < spec - tol ? 'fail' : 'unsure';
}
root.PG = { homography, convexQuad, measure, findCard, verdict, dist };
})(typeof window !== 'undefined' ? window : globalThis);
