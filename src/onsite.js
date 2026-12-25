// ---------------------------------------------------------------- ON SITE: MEASURE FROM A PHOTO, PRE-POUR REBAR CHECK
const inWebView = /; wv\)/.test(navigator.userAgent);
const mmTxt = (v) => Math.round(v) + ' mm (' + (Math.round(v / 2.54) / 10) + ' in)';
const CARD_URL = 'https://fabianhotshotslewis-jpg.github.io/Girder-Engineering/card/GIRDER-marker-card.pdf';
// sizes typed on site: 150, 150mm, 6", 6 in, 1'6" → mm
function mmIn(s) {
  s = String(s == null ? '' : s).trim().replace(/[”″]/g, '"').replace(/[’′]/g, "'"); if (!s) return null;
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:mm)?$/i); if (m) return +m[1];
  m = s.match(/^(\d+(?:\.\d+)?)\s*cm$/i); if (m) return +m[1] * 10;
  m = s.match(/^(\d+(?:\.\d+)?)\s*m$/i); if (m) return +m[1] * 1000;
  m = s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)\s*(?:"|in|inch|inches)$/i); if (m && +m[3]) return ((+m[1] || 0) + m[2] / m[3]) * 25.4;
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)$/i); if (m) return +m[1] * 25.4;
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*-?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in|inch|inches)?)?$/i); if (m) return +m[1] * 304.8 + (+m[2] || 0) * 25.4;
  return NaN;
}
function photoToCanvas(file, max) {
  return new Promise((ok, no) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c); };
    im.onerror = () => { URL.revokeObjectURL(u); no(new Error('not a picture')); };
    im.src = u;
  });
}
const canvasJpeg = (c, q) => new Promise((ok, no) => c.toBlob((b) => b ? ok(b) : no(new Error('no picture')), 'image/jpeg', q || 0.8));
const photoButtons = (id) => '<label class="btn" style="cursor:pointer">📷 Take a photo<input type="file" accept="image/*" capture="environment" data-ph="' + id + '" style="display:none"></label><label class="btn sec" style="cursor:pointer">🖼 Choose a photo<input type="file" accept="image/*" data-ph="' + id + '" style="display:none"></label>';

// ---- measure from a photo
const REFS = { card: ['GIRDER marker card', 0, 0], letter: ['Letter sheet (8½ × 11 in)', 279.4, 215.9], a4: ['A4 sheet', 297, 210], custom: ['Another rectangle I know the size of', 0, 0], line: ['A length I know (tape or ruler)', 0, 0] };
function pmCfg(o) { let c = {}; try { c = JSON.parse(localStorage.getItem('girder.pm')) || {}; } catch (e) { /* ignore */ } c = Object.assign({ ref: 'card', card: 140, cw: 400, ch: 200, len: 300 }, c, o || {}); if (o) try { localStorage.setItem('girder.pm', JSON.stringify(c)); } catch (e) { /* ignore */ } return c; }
let PMV = null; // the open photo; it is not kept unless the reading is used in a rebar check
function viewPhoto(recId, key) {
  const rec = recId ? prepours().find((x) => x.id === recId) : null, item = rec ? ppItems(rec).find((i) => i.k === key) : null;
  if (recId && !item) return go('#/prepour');
  const back = rec ? '#/prepour/' + rec.id : '#/';
  if (!PMV || PMV.ctx !== (recId || '') + (key || '')) PMV = { ctx: (recId || '') + (key || ''), mode: item && item.kind !== 'max' ? 'dist' : 'gaps', cv: null };
  const c = pmCfg();
  shell('photo', '<div class="muted"><a href="' + back + '">' + (rec ? esc(rec.name || 'Rebar check') : 'Home') + '</a></div><h1>Measure from a photo</h1>' +
    (item ? '<div class="banner navy">' + esc(item.label) + ': drawing says ' + esc(item.kind === 'max' ? 'at most' : 'at least') + ' ' + mmTxt(item.spec) + '</div>' : '') +
    '<div class="card"><div class="row">' + photoButtons('pm') + '</div>' +
    info('How to get a good reading', '<ol style="padding-left:18px;margin:6px 0"><li>Lay the marker card flat on the bars you are measuring, in the same layer. A card on the ground below the bars, or on a different layer, gives a wrong size.</li><li>Stand 1 to 1.5 m away and point the camera as square-on as you can. Use the normal 1× camera, not the wide 0.5×.</li><li>Keep the whole card and all the bars in the picture, with the card close to the bars.</li><li>Tap the middle of each bar, in order, in a straight line across them.</li></ol><p>No card with you? Use a plain Letter or A4 sheet, or anything rectangular you can measure. Check the first few readings against your tape.</p><p><a href="' + CARD_URL + '" target="_blank" rel="noopener">Marker card to print (PDF)</a>. Print it at 100% (actual size), then measure the black square and enter its size below if it is not 140 mm.</p>') +
    '<label class="f"><span>What gives the scale</span><select id="pmref">' + Object.entries(REFS).map(([k, r]) => '<option value="' + k + '"' + (k === c.ref ? ' selected' : '') + '>' + esc(r[0]) + '</option>').join('') + '</select></label><div id="pmsz" class="fg"></div></div>' +
    '<div id="pmbox"></div>');
  const sizes = () => {
    const k = pmCfg(), f = (id, l, v) => '<label class="f"><span>' + l + '</span><input data-sz="' + id + '" value="' + esc(v) + '" placeholder="mm or 6&quot;"></label>';
    $('#pmsz').innerHTML = k.ref === 'card' ? f('card', 'Black square, side to side', k.card) : k.ref === 'custom' ? f('cw', 'Long side', k.cw) + f('ch', 'Short side', k.ch) : k.ref === 'line' ? f('len', 'Length between the two marks', k.len) : '';
    document.querySelectorAll('[data-sz]').forEach((x) => { x.onchange = () => { const v = mmIn(x.value); if (!v) { toast('Type a size such as 140 or 5.5"'); return; } pmCfg({ [x.dataset.sz]: Math.round(v * 10) / 10 }); pmPaint(); }; });
  };
  sizes();
  $('#pmref').onchange = (e) => { pmCfg({ ref: e.target.value }); sizes(); if (PMV.cv) { pmSetRef(); pmLayout(rec, item); } };
  document.querySelectorAll('[data-ph="pm"]').forEach((i) => { i.onchange = async () => {
    const f = i.files[0]; if (!f) return; i.value = '';
    $('#pmbox').innerHTML = '<div class="card">Reading the photo…</div>'; await new Promise((r) => setTimeout(r, 30));
    try { PMV.cv = await photoToCanvas(f, 4096); } catch (e) { $('#pmbox').innerHTML = ''; toast('That photo could not be opened'); return; }
    PMV.gray = null; PMV.pts = []; PMV.view = null; pmSetRef(); pmLayout(rec, item);
  }; });
  if (PMV.cv) pmLayout(rec, item);
}
function pmSetRef() {
  const V = PMV, k = pmCfg().ref, W = V.cv.width, H = V.cv.height; V.auto = false; V.view = null;
  if (k === 'line') { V.ref = [[W * 0.35, H * 0.5], [W * 0.65, H * 0.5]]; V.sigma = 3; V.set = false; return; }
  if (k === 'card') {
    if (!V.gray) { const d = V.cv.getContext('2d').getImageData(0, 0, W, H).data, g = new Uint8Array(W * H); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; V.gray = g; V.found = PG.findCard(g, W, H); }
    if (V.found) { V.ref = V.found.quad.map((p) => p.slice()); V.sigma = V.found.sigma; V.auto = true; V.set = true; return; }
  }
  const a = Math.min(W, H) * 0.18, r = k === 'card' ? 1 : 1.35; V.ref = [[W / 2 - a * r, H / 2 - a], [W / 2 + a * r, H / 2 - a], [W / 2 + a * r, H / 2 + a], [W / 2 - a * r, H / 2 + a]]; V.sigma = 3; V.set = false;
}
function pmRef() {
  const c = pmCfg(), V = PMV;
  if (c.ref === 'line') return { line: V.ref, len: c.len, sigma: V.sigma };
  const [w, h] = c.ref === 'card' ? [c.card, c.card] : c.ref === 'custom' ? [c.cw, c.ch] : [REFS[c.ref][1], REFS[c.ref][2]];
  return { quad: V.ref, w, h, sigma: V.sigma };
}
const pmTap = () => Math.max(2, Math.max(PMV.cv.width, PMV.cv.height) / 1500);
function pmResult() { return PMV.set && PMV.pts.length > 1 ? PG.measure(pmRef(), PMV.pts, Math.max(PMV.cv.width, PMV.cv.height), pmTap()) : null; }
function pmLayout(rec, item) {
  const V = PMV, line = pmCfg().ref === 'line';
  $('#pmbox').innerHTML = '<div class="calc wide"><div class="card" style="padding:10px"><div id="pmmsg"></div>' +
    '<div class="row" style="gap:6px;margin-bottom:8px"><button class="btn sm ' + (V.mode === 'gaps' ? 'sec' : 'light') + '" data-md="gaps">Bar spacing</button><button class="btn sm ' + (V.mode === 'dist' ? 'sec' : 'light') + '" data-md="dist">One distance</button><span style="flex:1"></span><button class="btn light sm" id="pmun">Undo</button><button class="btn light sm" id="pmcl">Clear</button></div>' +
    '<div class="pmwrap"><canvas id="pmc"></canvas><canvas id="pmlens" width="130" height="130"></canvas></div>' +
    '<div class="row" style="gap:6px;margin-top:8px"><button class="btn light sm" id="pmzi">＋ Zoom</button><button class="btn light sm" id="pmzo">－ Zoom</button><button class="btn light sm" id="pmfit">Whole photo</button><button class="btn light sm" id="pmref2">' + (V.set ? 'Move the ' + (line ? 'marks' : 'corners') : (line ? 'Marks are set' : 'Corners are set')) + '</button></div></div>' +
    '<div class="card" id="pmres"></div></div>';
  V.rec = rec; V.item = item;
  document.querySelectorAll('[data-md]').forEach((b) => { b.onclick = () => { V.mode = b.dataset.md; V.pts = []; pmLayout(rec, item); }; });
  $('#pmun').onclick = () => { V.pts.pop(); pmPaint(); }; $('#pmcl').onclick = () => { V.pts = []; pmPaint(); };
  $('#pmref2').onclick = () => { V.set = !V.set; if (V.set && V.ref.length === 4 && !PG.convexQuad(V.ref)) { V.set = false; toast('The corners cross over. Go round the edge in order.'); return; } pmLayout(rec, item); };
  const c = $('#pmc'), dpr = Math.min(2, window.devicePixelRatio || 1), cw = c.parentElement.clientWidth, ch = Math.round(Math.min(window.innerHeight * 0.62, Math.max(300, cw * V.cv.height / V.cv.width)));
  c.width = cw * dpr; c.height = ch * dpr; c.style.height = ch + 'px'; V.dpr = dpr;
  const fit = () => { const s = Math.min(c.width / V.cv.width, c.height / V.cv.height); V.view = { s, x: (c.width - V.cv.width * s) / 2, y: (c.height - V.cv.height * s) / 2 }; };
  V.fit = Math.min(c.width / V.cv.width, c.height / V.cv.height); if (!V.view) fit();
  const zoom = (k, X, Y) => { const v = V.view, s = Math.max(V.fit * 0.8, Math.min(8, v.s * k)); v.x = X - (X - v.x) * s / v.s; v.y = Y - (Y - v.y) * s / v.s; v.s = s; pmPaint(); };
  $('#pmzi').onclick = () => zoom(1.5, c.width / 2, c.height / 2); $('#pmzo').onclick = () => zoom(1 / 1.5, c.width / 2, c.height / 2); $('#pmfit').onclick = () => { fit(); pmPaint(); };
  c.onwheel = (e) => { e.preventDefault(); const r = c.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, (e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr); };
  // one finger: tap adds a point, drag on a point moves it, drag elsewhere moves the photo; two fingers zoom
  const P = new Map(); let drag = null, moved = false, start = null, pinch = null;
  const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
  const toImg = (p) => [(p[0] - V.view.x) / V.view.s, (p[1] - V.view.y) / V.view.s];
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId); const p = pos(e); P.set(e.pointerId, p);
    if (P.size === 2) { const q = [...P.values()]; pinch = PG.dist(q[0], q[1]); drag = null; moved = true; pmLens(null); return; }
    if (P.size > 2) return;
    start = p; moved = false; const list = V.set ? V.pts : V.ref; let b = 26 * dpr, k = -1; list.forEach((q, i) => { const d = Math.hypot(q[0] * V.view.s + V.view.x - p[0], q[1] * V.view.s + V.view.y - p[1]); if (d < b) { b = d; k = i; } });
    drag = k < 0 ? null : { list, k, off: [list[k][0] - toImg(p)[0], list[k][1] - toImg(p)[1]] }; if (drag) pmLens(list[k]);
  };
  c.onpointermove = (e) => {
    if (!P.has(e.pointerId)) return; const p = pos(e), old = P.get(e.pointerId); P.set(e.pointerId, p);
    if (P.size === 2 && pinch) { const q = [...P.values()], d = PG.dist(q[0], q[1]); zoom(d / pinch, (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2); pinch = d; V.view.x += (p[0] - old[0]) / 2; V.view.y += (p[1] - old[1]) / 2; pmPaint(); return; }
    if (P.size !== 1) return;
    if (!moved && start && PG.dist(p, start) < 7 * dpr) return; moved = true;
    if (drag) { const q = toImg(p); drag.list[drag.k] = [Math.max(0, Math.min(V.cv.width, q[0] + drag.off[0])), Math.max(0, Math.min(V.cv.height, q[1] + drag.off[1]))]; if (!V.set) { V.auto = false; V.sigma = pmTap(); } pmLens(drag.list[drag.k]); pmPaint(true); } else { V.view.x += p[0] - old[0]; V.view.y += p[1] - old[1]; pmPaint(true); }
  };
  const up = (e) => {
    if (!P.has(e.pointerId)) return; const p = P.get(e.pointerId); P.delete(e.pointerId);
    if (P.size) { return; } pinch = null; pmLens(null);
    if (!moved && !drag && V.set && e.type === 'pointerup') { const q = toImg(p); if (q[0] >= 0 && q[1] >= 0 && q[0] <= V.cv.width && q[1] <= V.cv.height) { if (V.mode === 'dist' && V.pts.length >= 2) V.pts = []; V.pts.push(q); } }
    drag = null; pmPaint();
  };
  c.onpointerup = up; c.onpointercancel = up;
  pmPaint();
}
function pmLens(q) { // magnifier while a point is being moved
  const l = $('#pmlens'); if (!l) return; if (!q) { l.style.display = 'none'; return; }
  const V = PMV, x = q[0] * V.view.s + V.view.x; l.style.display = 'block'; l.style.left = x < $('#pmc').width / 2 ? 'auto' : '8px'; l.style.right = x < $('#pmc').width / 2 ? '8px' : 'auto';
  const g = l.getContext('2d'), z = Math.max(1.5, V.view.s * 2.5), r = 65 / z; g.fillStyle = '#0B2545'; g.fillRect(0, 0, 130, 130); g.drawImage(V.cv, q[0] - r, q[1] - r, 2 * r, 2 * r, 0, 0, 130, 130);
  g.strokeStyle = '#DC2626'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(65, 35); g.lineTo(65, 95); g.moveTo(35, 65); g.lineTo(95, 65); g.stroke();
}
function pmDraw(g, s, ox, oy, k, res) { // k = line thickness scale
  const V = PMV, S = (p) => [p[0] * s + ox, p[1] * s + oy];
  g.lineWidth = 2.5 * k; g.strokeStyle = V.set ? '#16A34A' : '#F59E0B'; g.beginPath(); V.ref.forEach((p, i) => { const q = S(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); if (V.ref.length === 4) g.closePath(); g.stroke();
  if (!V.set) { V.ref.forEach((p) => { const q = S(p); g.beginPath(); g.arc(q[0], q[1], 11 * k, 0, 7); g.fillStyle = '#F59E0BAA'; g.fill(); g.stroke(); });
    if (V.ref.length === 4 && pmCfg().ref !== 'card') { const a = S(V.ref[0]), b = S(V.ref[1]); pmTag(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 'long side', k, '#B45309'); } }
  g.strokeStyle = '#DC2626'; g.beginPath(); V.pts.forEach((p, i) => { const q = S(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke();
  V.pts.forEach((p) => { const q = S(p); g.beginPath(); g.arc(q[0], q[1], 5 * k, 0, 7); g.fillStyle = '#DC2626'; g.fill(); g.strokeStyle = '#fff'; g.stroke(); });
  if (res) res.gaps.forEach((x, i) => { const a = S(V.pts[i]), b = S(V.pts[i + 1]); pmTag(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 14 * k, String(Math.round(x.v)), k, '#0B2545'); });
}
function pmTag(g, x, y, t, k, col) { g.font = '700 ' + 13 * k + 'px "Segoe UI",Arial,sans-serif'; const w = g.measureText(t).width + 10 * k; g.fillStyle = col; g.fillRect(x - w / 2, y - 10 * k, w, 20 * k); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); }
function pmPaint(quick) {
  const V = PMV, c = $('#pmc'); if (!V || !V.cv || !c) return; const g = c.getContext('2d'); g.fillStyle = '#1E293B'; g.fillRect(0, 0, c.width, c.height); g.drawImage(V.cv, V.view.x, V.view.y, V.cv.width * V.view.s, V.cv.height * V.view.s);
  const res = quick ? null : pmResult(); pmDraw(g, V.view.s, V.view.x, V.view.y, V.dpr, res); if (quick) return;
  const line = pmCfg().ref === 'line', isCard = pmCfg().ref === 'card';
  $('#pmmsg').innerHTML = !V.set ? '<div class="banner warn">' + (line ? 'Drag the two marks onto the ends of the length you know' : (isCard ? 'The marker card was not found. Drag' : 'Drag') + ' the four corners onto the ' + (isCard ? 'corners of the black square' : 'corners of the sheet, with the edge marked “long side” on a long side')) + ', then tap <b>' + (line ? 'Marks are set' : 'Corners are set') + '</b>.</div>' :
    '<div class="banner ' + (V.auto ? 'ok' : 'info') + '">' + (V.auto ? 'Marker card found. ' : '') + (V.mode === 'gaps' ? 'Tap the middle of each bar, in order, straight across.' : 'Tap one end, then the other.') + '</div>';
  const R = $('#pmres'); if (!res) { R.innerHTML = '<h2>Reading</h2><p class="muted">' + (V.set && V.pts.length > 1 ? 'This point is too far outside the card’s plane to measure. Move closer or take the photo more square-on.' : 'Your sizes appear here.') + '</p>'; return; }
  const gs = res.gaps, hi = gs.reduce((a, b) => b.v > a.v ? b : a), lo = gs.reduce((a, b) => b.v < a.v ? b : a), one = gs.length === 1, use = V.item && V.item.kind !== 'max' ? lo : hi;
  let h = '<h2>Reading</h2><div class="uans"><span>' + (one ? 'Distance' : 'Average of ' + gs.length + ' gaps') + '</span><b>' + mmTxt(one ? hi.v : res.avg.v) + '</b><div>give or take ' + Math.max(1, Math.round(one ? hi.u : res.avg.u)) + ' mm</div></div>';
  if (!one) h += '<table><tr><td>Largest gap</td><td class="v">' + mmTxt(hi.v) + ' ± ' + Math.ceil(hi.u) + '</td></tr><tr><td>Smallest gap</td><td class="v">' + mmTxt(lo.v) + ' ± ' + Math.ceil(lo.u) + '</td></tr><tr><td>Each gap, mm</td><td>' + gs.map((x) => Math.round(x.v)).join(', ') + '</td></tr></table>';
  if (use.u > use.v * 0.15) h += '<div class="dmiss">The error is large for this size. Move closer, shoot more square-on, or use the tape.</div>';
  if (line) h += '<p class="muted">Scaled from one length only, so it is right only if the photo was taken square-on.</p>';
  if (V.item) { const it = V.item, vd = PG.verdict(it.kind, use.v, use.u, it.spec, it.tol); h += '<div style="margin:10px 0">' + ppPill(vd) + ' <span class="muted">against ' + mmTxt(it.spec) + (it.tol ? ', allowance ' + it.tol + ' mm' : '') + '</span></div><button class="btn" id="pmuse">Use this reading</button>'; }
  else h += '<p class="muted" style="margin:10px 0 0">To check readings against the drawing, start a <a href="#/prepour">rebar check</a>.</p>';
  R.innerHTML = h;
  if ($('#pmuse')) $('#pmuse').onclick = async () => {
    const it = V.item, rec = prepours().find((x) => x.id === V.rec.id); if (!rec) return;
    const k = Math.min(1, 1600 / Math.max(V.cv.width, V.cv.height)), o = document.createElement('canvas'); o.width = V.cv.width * k; o.height = V.cv.height * k; const og = o.getContext('2d'); og.drawImage(V.cv, 0, 0, o.width, o.height); pmDraw(og, k, 0, 0, Math.max(1, o.width / 900), res);
    const pid = 'pp:' + uid(); let kept = true; try { await DFILES.put(pid, await canvasJpeg(o)); } catch (e) { kept = false; toast('The reading was saved but the photo could not be kept'); }
    const old = rec.meas[it.k]; if (old && old.photo) DFILES.del(old.photo);
    rec.meas[it.k] = { v: Math.round(use.v), u: Math.ceil(use.u), src: 'photo', gaps: gs.length > 1 ? gs.map((x) => Math.round(x.v)) : undefined, photo: kept ? pid : '', at: new Date().toISOString() };
    ppSave(rec); PMV = null; go('#/prepour/' + rec.id);
  };
}

// ---- pre-pour rebar check
const prepours = () => (DB.prepours = DB.prepours || []);
function ppSave(rec) { // a sync may have re-read the saved data since this screen opened, so put this copy back by its id
  rec.updated = new Date().toISOString(); const a = prepours(), i = a.findIndex((x) => x.id === rec.id); if (i < 0) a.push(rec); else a[i] = rec; save();
}
// kind: max = no more than the drawing, min = no less, count = at least that many, bar = the same bar size
const PP = {
  slab: ['Slab', [['bar1', 'Bottom bar size', 'bar'], ['s1', 'Bottom bars, spacing across the main way', 'max'], ['s2', 'Bottom bars, spacing the other way', 'max'], ['s3', 'Top bars, spacing', 'max'], ['lap', 'Lap length', 'lap'], ['cov', 'Cover underneath', 'cover']]],
  beam: ['Beam', [['bar1', 'Main bar size', 'bar'], ['n1', 'Bottom bars, number', 'count'], ['n2', 'Top bars, number', 'count'], ['bar2', 'Link size', 'bar'], ['s1', 'Links near the supports, spacing', 'max'], ['s2', 'Links in the middle, spacing', 'max'], ['lap', 'Lap length', 'lap'], ['cov', 'Cover at the sides and bottom', 'cover']]],
  column: ['Column', [['bar1', 'Main bar size', 'bar'], ['n1', 'Main bars, number', 'count'], ['bar2', 'Link size', 'bar'], ['s1', 'Links near the top and bottom, spacing', 'max'], ['s2', 'Links in the middle, spacing', 'max'], ['lap', 'Lap length', 'lap'], ['cov', 'Cover', 'cover']]],
  footing: ['Footing', [['bar1', 'Bar size', 'bar'], ['s1', 'Bars one way, spacing', 'max'], ['s2', 'Bars the other way, spacing', 'max'], ['n1', 'Starter bars, number', 'count'], ['cov', 'Cover underneath', 'cover']]],
  wall: ['Wall', [['bar1', 'Vertical bar size', 'bar'], ['s1', 'Vertical bars, spacing', 'max'], ['bar2', 'Horizontal bar size', 'bar'], ['s2', 'Horizontal bars, spacing', 'max'], ['lap', 'Lap length', 'lap'], ['cov', 'Cover', 'cover']]]
};
const PPCHK = [ // key, text, only for these types
  ['clean', 'Bars are clean: no dried concrete, mud, oil or flaking rust'], ['tied', 'Bars and links are tied firmly and will not move in the pour'], ['hooks', 'Links are closed, with the hooks turned into the concrete', 'beam column'],
  ['spacers', 'Proper spacers hold the cover: no loose stones, broken block or wood'], ['laps', 'Laps are staggered, not all in one place'], ['chairs', 'Top steel is held up on chairs and will not be walked down', 'slab'], ['starters', 'Starter bars are in place, straight and fixed'],
  ['pipes', 'Pipes and conduits in the concrete are approved by the engineer'], ['forms', 'Forms are clean inside: no dirt, stones, wood or tie wire'], ['tight', 'Forms are tight, with no gaps for grout to leak'], ['props', 'Props and bracing are upright, sound and on a firm base', 'slab beam column wall'],
  ['ground', 'Ground is firm and level, with the membrane laid where the drawing shows it', 'slab footing'], ['water', 'No standing water or loose soil where the concrete goes'], ['joint', 'Old concrete at joints is roughened, clean and damp'], ['safe', 'Safe to work: edges guarded, bar ends capped, scaffold sound']
];
const ppChecks = (rec) => PPCHK.filter((c) => !c[2] || c[2].split(' ').includes(rec.type));
function ppItems(rec) { return PP[rec.type][1].map(([k, label, t]) => { const na = (rec.skip || {})[k], raw = (rec.spec || {})[k]; const spec = t === 'bar' ? raw || null : t === 'count' ? parseInt(raw, 10) || null : (mmIn(raw) || null); return { k, label, t, raw: raw || '', na, spec, kind: t === 'max' ? 'max' : 'min', tol: t === 'max' ? rec.tolS : t === 'cover' ? rec.tolC : 0, m: rec.meas[k] || null }; }); }
function ppVerdict(it) { // pass, fail, unsure, todo, nospec, na
  if (it.na) return 'na'; if (!it.spec) return 'nospec'; if (!it.m) return 'todo';
  if (it.t === 'bar') return it.m.v === it.spec ? 'pass' : 'fail'; if (it.t === 'count') return it.m.v >= it.spec ? 'pass' : 'fail';
  return PG.verdict(it.kind, it.m.v, it.m.u || 0, it.spec, it.tol);
}
const ppPill = (v) => ({ pass: '<span class="pill ok">OK</span>', fail: '<span class="pill bad">NOT TO DRAWING</span>', unsure: '<span class="pill warn">TOO CLOSE: USE THE TAPE</span>', todo: '<span class="pill">Not measured</span>', nospec: '<span class="pill">No drawing value</span>', na: '<span class="pill">Does not apply</span>' }[v]);
function ppStatus(rec) {
  const items = ppItems(rec).map((i) => [i, ppVerdict(i)]), ch = ppChecks(rec), bad = [], open = [];
  items.forEach(([i, v]) => { if (v === 'fail') bad.push(i.label + ': ' + ppVal(i, i.m.v) + (i.m.u ? ' ± ' + i.m.u + ' mm' : '') + ' found, drawing ' + ppVal(i, i.spec)); else if (v === 'unsure') open.push(i.label + ': too close to call from the photo, use the tape'); else if (v === 'todo') open.push(i.label + ': not measured'); else if (v === 'nospec') open.push(i.label + ': no drawing value entered'); });
  ch.forEach(([k, t]) => { const a = rec.chk[k]; if (a === 'bad') bad.push('Problem: “' + t + '”' + (rec.notes[k] ? ' (' + rec.notes[k] + ')' : '')); else if (!a) open.push('Not checked: ' + t); });
  return { bad, open, s: bad.length ? 'bad' : open.length ? 'open' : 'ok' };
}
const ppVal = (i, v) => i.t === 'bar' ? (E.bar(v) || {}).label || v : i.t === 'count' ? v + ' bars' : mmTxt(v);
const PPS = { bad: ['bad', 'DO NOT POUR: problems to fix'], open: ['warn', 'NOT FINISHED'], ok: ['ok', 'READY FOR THE ENGINEER TO INSPECT'] };
const ppBars = () => E.BARS.metric.concat(E.BARS.imperial);
function viewPrepour(id, sub) {
  const rec = id && id !== 'new' ? prepours().find((x) => x.id === id) : null;
  if (id === 'new') return ppNew(); if (id && !rec) return go('#/prepour'); if (rec) return sub === 'drawing' ? ppDrawing(rec) : ppView(rec);
  const list = prepours().slice().sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  shell('prepour', '<div class="muted"><a href="#/">Home</a></div><div class="row" style="justify-content:space-between"><h1>Pre-pour rebar check</h1><a class="btn" href="#/prepour/new">＋ New check</a></div>' +
    (list.length ? '<div class="card hres">' + list.map((r) => { const s = ppStatus(r); return '<a class="hr" href="#/prepour/' + r.id + '"><b>' + esc(r.name || PP[r.type][0]) + '</b><span>' + esc([r.site, PP[r.type][0], fmtDate(r.created)].filter(Boolean).join(' · ')) + '</span><span><span class="pill ' + PPS[s.s][0] + '">' + esc(PPS[s.s][1]) + '</span></span></a>'; }).join('') + '</div>' :
      '<div class="card"><p>Check the steel against the drawing before the concrete goes in. Enter what the drawing says, measure with a photo or your tape, then go through the list.</p><a class="btn" href="#/prepour/new">Start a check</a></div>'));
}
function ppNew() {
  const sites = Array.from(new Set(prepours().concat(measures()).map((x) => x.site).concat(DB.projects.map((p) => p.name)).filter(Boolean))).sort(), last = prepours().slice().sort((a, b) => String(b.created).localeCompare(String(a.created)))[0];
  shell('prepour', '<div class="muted"><a href="#/prepour">Rebar checks</a></div><h1>New rebar check</h1><div class="card" style="max-width:560px"><label class="f"><span>School or site</span><input id="ps" list="pss" value="' + esc(last ? last.site : '') + '"><datalist id="pss">' + sites.map((s) => '<option value="' + esc(s) + '">').join('') + '</datalist></label>' +
    '<label class="f"><span>What is being poured</span><select id="pt">' + Object.entries(PP).map(([k, v]) => '<option value="' + k + '">' + v[0] + '</option>').join('') + '</select></label><label class="f"><span>Name or location</span><input id="pn" placeholder="e.g. Block B first floor slab, or column C1"></label><button class="btn" id="pgo">Next: drawing values</button></div>');
  $('#pgo').onclick = () => { const n = $('#pn').value.trim(); if (!n) { toast('Give it a name or location'); return; } const now = new Date().toISOString(), r = { id: uid(), site: $('#ps').value.trim(), type: $('#pt').value, name: n, by: DB.settings.name, tolS: 15, tolC: 10, spec: {}, skip: {}, meas: {}, chk: {}, notes: {}, photos: [], created: now, updated: now }; ppSave(r); go('#/prepour/' + r.id + '/drawing'); };
}
function ppDrawing(rec) {
  const echo = (i) => { if (i.t === 'bar' || i.t === 'count' || !i.raw) return ''; const v = mmIn(i.raw); if (!v) return '<b style="color:#B91C1C">Type 150 or 6"</b>'; const low = i.t === 'max' ? 40 : i.t === 'lap' ? 100 : 10; return v < low ? '<b style="color:#B91C1C">' + mmTxt(v) + '. For inches, type ' + esc(i.raw.replace(/mm/i, '')) + '"</b>' : mmTxt(v); };
  shell('prepour', '<div class="muted"><a href="#/prepour/' + rec.id + '">' + esc(rec.name) + '</a></div><h1>What the drawing says</h1><div class="card"><p class="muted" style="margin-top:0">Plain numbers are millimetres. For inches type 6" or 6 in.</p>' + ppItems(rec).map((i) => '<div class="pprow"><label class="f" style="margin:0"><span>' + esc(i.label) + '</span>' +
    (i.t === 'bar' ? '<select data-sp="' + i.k + '"' + (i.na ? ' disabled' : '') + '><option value="">Choose…</option>' + ppBars().map((b) => '<option value="' + b.id + '"' + (b.id === i.raw ? ' selected' : '') + '>' + esc(b.label) + '</option>').join('') + '</select>' : '<input data-sp="' + i.k + '" value="' + esc(i.raw) + '"' + (i.t === 'count' ? ' inputmode="numeric"' : '') + (i.na ? ' disabled' : '') + '>') +
    '<div class="muted" data-ec="' + i.k + '">' + echo(i) + '</div></label><label class="ppna"><input type="checkbox" data-na="' + i.k + '"' + (i.na ? ' checked' : '') + '> Does not apply</label></div>').join('') +
    '<div class="fg" style="margin-top:12px"><label class="f"><span>Spacing allowance, mm</span><input id="ptS" inputmode="decimal" value="' + rec.tolS + '"></label><label class="f"><span>Cover allowance, mm</span><input id="ptC" inputmode="decimal" value="' + rec.tolC + '"></label></div>' +
    info('About the allowances', '<p>How far a reading may be off the drawing and still count as OK. 15 mm and 10 mm are starting values only. Use the tolerances in your specification, or ask the engineer. Lap lengths have no allowance.</p>') + '<a class="btn" href="#/prepour/' + rec.id + '">Go to the check</a></div>');
  document.querySelectorAll('[data-sp]').forEach((x) => { x.onchange = () => { rec.spec[x.dataset.sp] = x.value.trim(); ppSave(rec); }; x.oninput = () => { rec.spec[x.dataset.sp] = x.value.trim(); $('[data-ec="' + x.dataset.sp + '"]').innerHTML = echo(ppItems(rec).find((i) => i.k === x.dataset.sp)); }; });
  document.querySelectorAll('[data-na]').forEach((x) => { x.onchange = () => { rec.skip[x.dataset.na] = x.checked; ppSave(rec); $('[data-sp="' + x.dataset.na + '"]').disabled = x.checked; }; });
  const tol = (id, k) => { $(id).onchange = (e) => { const v = parseFloat(e.target.value); if (!(v >= 0)) { e.target.value = rec[k]; return; } rec[k] = v; ppSave(rec); }; }; tol('#ptS', 'tolS'); tol('#ptC', 'tolC');
}
function ppView(rec) {
  const st = ppStatus(rec), items = ppItems(rec), pics = (k) => rec.photos.filter((p) => p.k === k);
  const thumb = (id, del) => '<span class="ppth"><img data-img="' + id + '" alt="">' + (del ? '<button class="x" data-dp="' + id + '" title="Remove photo">✕</button>' : '') + '</span>';
  const y = window.scrollY;
  shell('prepour', '<div class="muted"><a href="#/prepour">Rebar checks</a></div><h1>' + esc(rec.name) + '</h1><p class="muted">' + esc([rec.site, PP[rec.type][0], fmtDate(rec.created), rec.by].filter(Boolean).join(' · ')) + '</p>' +
    '<div class="banner ' + PPS[st.s][0] + '">' + PPS[st.s][1] + '</div>' + (st.s === 'open' ? '<p class="muted">' + st.open.length + ' still to do.</p>' : '') +
    (st.bad.length ? '<div class="card qbad"><h2>Fix before the pour</h2><ul>' + st.bad.map((b) => '<li>' + esc(b) + '</li>').join('') + '</ul></div>' : '') +
    '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Steel against the drawing</h2><a class="btn light sm" href="#/prepour/' + rec.id + '/drawing">Drawing values</a></div>' + items.map((i) => { const v = ppVerdict(i); return '<div class="ppit"><div><b>' + esc(i.label) + '</b><div class="muted">' + (i.spec && !i.na ? 'Drawing: ' + (i.t === 'max' ? 'at ' : '') + esc(ppVal(i, i.spec)) + (i.m ? ' · ' + (i.m.gaps ? 'Widest gap: ' : 'Found: ') + esc(ppVal(i, i.m.v)) + (i.m.u ? ' ± ' + i.m.u + ' mm' : '') + (i.t === 'bar' || i.t === 'count' ? '' : ' (' + (i.m.src === 'photo' ? 'photo' : 'tape') + ')') : '') : '') + '</div></div><div>' + ppPill(v) + '</div>' +
      (v === 'na' || v === 'nospec' ? '' : '<div class="row ppact">' + (i.t === 'bar' ? '<select data-ms="' + i.k + '"><option value="">Size on site…</option>' + ppBars().map((b) => '<option value="' + b.id + '"' + (i.m && i.m.v === b.id ? ' selected' : '') + '>' + esc(b.label) + '</option>').join('') + '</select>' : '<input data-ms="' + i.k + '" placeholder="' + (i.t === 'count' ? 'Count' : 'Tape reading') + '" value="' + (i.m && i.m.src !== 'photo' ? esc(i.m.raw || i.m.v) : '') + '"' + (i.t === 'count' ? ' inputmode="numeric"' : '') + '>') + (i.t === 'bar' || i.t === 'count' ? '' : '<a class="btn sm" href="#/photo/' + rec.id + '/' + i.k + '">📷 Measure</a>') + (i.m && i.m.photo ? thumb(i.m.photo) : '') + '</div>') + '</div>'; }).join('') + '</div>' +
    '<div class="card"><h2>Look over the work</h2>' + ppChecks(rec).map(([k, t]) => { const a = rec.chk[k]; return '<div class="ppit"><div style="grid-column:1/-1">' + esc(t) + '</div><div class="row" style="grid-column:1/-1;gap:6px">' + [['ok', 'OK'], ['bad', 'Problem'], ['na', 'Does not apply']].map(([v, l]) => '<button class="ppb ' + (a === v ? v : '') + '" data-ck="' + k + '" data-v="' + v + '">' + l + '</button>').join('') + '<label class="btn light sm" style="cursor:pointer" title="Add a photo">📷<input type="file" accept="image/*" data-cp="' + k + '" style="display:none"></label></div>' + (a === 'bad' ? '<input style="grid-column:1/-1" data-nt="' + k + '" placeholder="What is wrong, and where" value="' + esc(rec.notes[k] || '') + '">' : '') + (pics(k).length ? '<div class="row" style="grid-column:1/-1">' + pics(k).map((p) => thumb(p.id, true)).join('') + '</div>' : '') + '</div>'; }).join('') + '</div>' +
    '<div class="row"><button class="btn sec" id="ppsh">Share the result</button>' + (inWebView ? '' : '<button class="btn sec" id="pppr">Print</button>') + '<button class="btn light" id="ppdel">Delete</button></div>' +
    info('What this result means', '<p>“Ready for the engineer to inspect” means everything you entered agrees with the drawing values and nothing on the list is open. It is not approval to pour. The engineer gives that.</p><p>Photos stay on the device that took them. The check itself syncs.</p>'));
  window.scrollTo(0, y);
  document.querySelectorAll('[data-img]').forEach(async (im) => { const b = await DFILES.get(im.dataset.img); if (!b) { im.replaceWith(Object.assign(document.createElement('span'), { className: 'muted', textContent: 'Photo is on another device' })); return; } im.src = URL.createObjectURL(b); im.onclick = () => modal('<img src="' + im.src + '" style="width:100%;border-radius:8px"><button class="btn light" data-n style="margin-top:10px">Close</button>', (bg, close) => { bg.querySelector('[data-n]').onclick = close; }); });
  document.querySelectorAll('[data-ms]').forEach((x) => { x.onchange = () => {
    const it = items.find((i) => i.k === x.dataset.ms), raw = x.value.trim(); let v = null;
    if (raw) { v = it.t === 'bar' ? raw : it.t === 'count' ? (/^\d+$/.test(raw) ? +raw : NaN) : mmIn(raw); if (v == null || Number.isNaN(v)) { toast(it.t === 'count' ? 'Type a whole number' : 'Type 150, 6" or 6 in'); return; } }
    if (it.m && it.m.photo) DFILES.del(it.m.photo); if (raw) rec.meas[it.k] = { v, raw, u: 0, src: 'tape', at: new Date().toISOString() }; else delete rec.meas[it.k]; ppSave(rec); ppView(rec);
  }; });
  document.querySelectorAll('[data-ck]').forEach((b) => { b.onclick = () => { const k = b.dataset.ck; if (rec.chk[k] === b.dataset.v) delete rec.chk[k]; else rec.chk[k] = b.dataset.v; ppSave(rec); ppView(rec); }; });
  document.querySelectorAll('[data-nt]').forEach((x) => { x.onchange = () => { rec.notes[x.dataset.nt] = x.value.trim(); ppSave(rec); ppView(rec); }; });
  document.querySelectorAll('[data-cp]').forEach((x) => { x.onchange = async () => { const f = x.files[0]; if (!f) return; const id = 'pp:' + uid(); try { await DFILES.put(id, await canvasJpeg(await photoToCanvas(f, 1600))); } catch (e) { toast('That photo could not be saved'); return; } rec.photos.push({ id, k: x.dataset.cp, at: new Date().toISOString() }); ppSave(rec); ppView(rec); }; });
  document.querySelectorAll('[data-dp]').forEach((x) => { x.onclick = () => confirmBox('Remove this photo?', 'Remove', () => { rec.photos = rec.photos.filter((p) => p.id !== x.dataset.dp); DFILES.del(x.dataset.dp); ppSave(rec); ppView(rec); }); });
  $('#ppsh').onclick = async () => { const s = ppStatus(rec), t = 'Pre-pour rebar check: ' + rec.name + '\n' + [rec.site, PP[rec.type][0], fmtDate(rec.updated)].filter(Boolean).join(' · ') + '\n' + PPS[s.s][1] + (s.bad.length ? '\n\nTo fix:\n' + s.bad.map((b) => '• ' + b).join('\n') : '') + (s.open.length ? '\n\nStill open:\n' + s.open.map((b) => '• ' + b).join('\n') : '') + '\n\nChecked by ' + (rec.by || DB.settings.name) + '. The engineer gives approval to pour.'; try { if (navigator.share) await navigator.share({ title: 'GIRDER', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied. Paste it into WhatsApp or email.'); } } catch (e) { if (e && e.name !== 'AbortError') toast('Could not share'); } };
  if ($('#pppr')) $('#pppr').onclick = () => ppPrint(rec);
  $('#ppdel').onclick = () => confirmBox('Delete the check <b>' + esc(rec.name) + '</b>?', 'Delete', () => { rec.photos.forEach((p) => DFILES.del(p.id)); Object.values(rec.meas).forEach((m) => { if (m.photo) DFILES.del(m.photo); }); DB.prepours = prepours().filter((x) => x.id !== rec.id); markDeleted(rec.id); save(); go('#/prepour'); });
}
async function ppPrint(rec) {
  const st = ppStatus(rec), items = ppItems(rec), W = { pass: 'OK', fail: 'NOT TO DRAWING', unsure: 'Use the tape', todo: 'Not measured', nospec: 'No drawing value', na: 'Does not apply' }, urls = [];
  const all = items.filter((i) => i.m && i.m.photo).map((i) => [i.m.photo, i.label]).concat(rec.photos.map((p) => [p.id, (PPCHK.find((c) => c[0] === p.k) || [])[1] || '']));
  for (const [id, cap] of all) { const b = await DFILES.get(id); if (b) urls.push([URL.createObjectURL(b), cap]); }
  $('#print').innerHTML = '<div style="font-size:18px;font-weight:800;letter-spacing:2px;margin-bottom:6px">GIRDER — PRE-POUR REBAR CHECK</div><div class="ph"><div><b>Site</b>' + esc(rec.site || '—') + '</div><div><b>Element</b>' + esc(rec.name) + ' (' + PP[rec.type][0] + ')</div><div><b>Date</b>' + fmtDate(rec.updated) + '</div></div><p><b>' + PPS[st.s][1] + '</b></p>' +
    '<table><tr><th>Item</th><th>Drawing</th><th>Found</th><th>Result</th></tr>' + items.map((i) => { const v = ppVerdict(i); return '<tr class="ck ' + ({ pass: 'ok', fail: 'bad' }[v] || '') + '"><td>' + esc(i.label) + '</td><td>' + (i.spec ? esc(ppVal(i, i.spec)) : '—') + '</td><td>' + (i.m ? esc(ppVal(i, i.m.v)) + (i.m.u ? ' ± ' + i.m.u + ' mm, photo' : '') : '—') + '</td><td>' + W[v] + '</td></tr>'; }).join('') + '</table><br>' +
    '<table><tr><th>Check</th><th>Result</th><th>Note</th></tr>' + ppChecks(rec).map(([k, t]) => '<tr class="ck ' + ({ ok: 'ok', bad: 'bad' }[rec.chk[k]] || '') + '"><td>' + esc(t) + '</td><td>' + ({ ok: 'OK', bad: 'PROBLEM', na: 'Does not apply' }[rec.chk[k]] || 'Not checked') + '</td><td>' + esc(rec.chk[k] === 'bad' ? rec.notes[k] || '' : '') + '</td></tr>').join('') + '</table>' +
    (urls.length ? '<div class="ppphotos">' + urls.map(([u, c]) => '<figure><img src="' + u + '"><figcaption>' + esc(c) + '</figcaption></figure>').join('') + '</div>' : '') +
    '<div class="pfoot">Spacing allowance ' + rec.tolS + ' mm, cover allowance ' + rec.tolC + ' mm. Checked by ' + esc(rec.by || DB.settings.name) + '. Printed from GIRDER ' + APP_VERSION + '. This is a site check, not approval to pour. The engineer gives approval.</div>';
  await Promise.all([...document.querySelectorAll('#print img')].map((i) => i.decode ? i.decode().catch(() => {}) : 0));
  window.print(); setTimeout(() => urls.forEach(([u]) => URL.revokeObjectURL(u)), 60000);
}
