// ---------------------------------------------------------------- DRAWING CHECK (PDF or photo)
// Upload a structural drawing, GIRDER reads the schedules and notes, and checks every
// footing, column, beam, lintel and slab it finds with the Quick check engine.
const DFILES = { // drawing files stay on this device (IndexedDB); the check record syncs
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((ok, no) => { const r = indexedDB.open('girder-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => { this.db = r.result; ok(r.result); }; r.onerror = () => no(r.error); });
  },
  async put(id, blob) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(blob, id); t.oncomplete = ok; t.onerror = () => no(t.error); }); },
  async get(id) { try { const db = await this.open(); return await new Promise((ok) => { const r = db.transaction('files').objectStore('files').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch (e) { return null; } },
  async del(id) { try { const db = await this.open(); db.transaction('files', 'readwrite').objectStore('files').delete(id); } catch (e) { /* ignore */ } }
};
const drawings = () => (DB.drawings = DB.drawings || []);
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); }); }
async function pdfLib() {
  if (window.pdfjsLib) return window.pdfjsLib;
  let base = 'lib/';
  try { await loadScript(base + 'pdf.min.js'); } catch (e) { base = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/'; await loadScript(base + 'pdf.min.js'); }
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
  return window.pdfjsLib;
}
// Every piece of text on every page, with its position (PDF units, y up)
async function pdfTextItems(doc) {
  const items = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p), tc = await page.getTextContent();
    for (const it of tc.items) {
      const t = it.transform; if (!t || Math.abs(t[1]) > Math.abs(t[0]) * 0.3) continue; // skip turned text
      items.push({ page: p, x: t[4], y: t[5], w: it.width, h: Math.hypot(t[2], t[3]) || it.height || 8, str: it.str });
    }
  }
  return items;
}
// Reading a scanned drawing: text recognition (Tesseract), loaded when first used
async function ocrItems(canvases, progress) {
  if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
  const worker = await Tesseract.createWorker('eng', 1, { logger: (m) => { if (m.status === 'recognizing text') progress(m.progress); } });
  await worker.setParameters({ preserve_interword_spaces: '1' });
  const items = [];
  try {
    for (const { page, canvas, toPdf } of canvases) {
      const { data } = await worker.recognize(canvas);
      for (const w of data.words || []) {
        if (w.confidence < 35) continue;
        const a = toPdf(w.bbox.x0, w.bbox.y1), b = toPdf(w.bbox.x1, w.bbox.y0);
        items.push({ page, x: a[0], y: a[1], w: b[0] - a[0], h: Math.abs(b[1] - a[1]), str: w.text });
      }
    }
  } finally { await worker.terminate(); }
  return items;
}

const DV = { id: null, doc: null, img: null, page: 1, zoom: 1, open: null, hl: null, search: '' };
const D_KEY = { footing: ['B', 'Lf', 'h', 's'], column: ['b', 'h', 'nb', 's'], beam: ['L', 'b', 'h', 'nbot'], lintel: ['open', 'h', 'nbot'], slab: ['Lx', 'Ly', 't', 's'] };
const D_NAMES = { B: 'width', Lf: 'length', h: 'thickness or depth', s: 'bar or link spacing', b: 'width', nb: 'main bars', L: 'span', nbot: 'bottom bars', open: 'opening width', Lx: 'short span', Ly: 'long span', t: 'thickness' };
const D_READ = { B: 'width', Lf: 'length', h: ['thickness', 'depth'], s: ['bars', 'links', 'main bars'], b: 'width', nb: 'main bars', L: 'span', nbot: 'bottom bars', open: 'opening', Lx: 'short span', Ly: 'long span', t: 'thickness' };
function dDefaults(el) {
  const D = QEL[el], v = {}, d = {}, sys = DB.settings.bars === 'imperial' ? 'imperial' : 'metric';
  for (const [k, , u, def] of D.inputs) v[k] = u === 'bar' ? barsFor(sys, [def])[0] : String(def);
  for (const [k, , u, def] of D.drawn) d[k] = u === 'bar' ? barsFor(sys, [def])[0] : String(def);
  if (el === 'beam' || el === 'lintel') v.h = String(el === 'lintel' ? 200 : 450);
  if (el === 'slab') v.t = '150';
  return { v, d };
}
function dItem(e) {
  const def = dDefaults(e.el);
  return { id: uid(), el: e.el, mark: e.mark || QEL[e.el].label, v: Object.assign(def.v, e.v || {}), d: Object.assign(def.d, e.d || {}), read: e.read || [], conf: {}, text: e.text || '', page: e.page || 0, rect: e.rect || null, src: e.src || 'auto' };
}
// fields the check depends on that were neither read from the drawing nor entered by hand
function dMissing(it) {
  return (D_KEY[it.el] || []).filter((k) => {
    if (it.conf && it.conf[k]) return false;
    const r = [].concat(D_READ[k]); return !r.some((x) => it.read.includes(x));
  });
}
function dRun(rec, it) {
  const ctx = Object.assign({}, QDEF_CTX, rec.ctx || {});
  try { const c = qCheck(it.el, ctx, it.v, it.d); return Object.assign(c, { miss: dMissing(it), ctx }); }
  catch (e) { return { ok: false, issues: ['Could not check: ' + e.message], oks: [], miss: dMissing(it), ctx, err: true }; }
}
const bl = (id) => E.bar(id).label.replace(/ \(.*\)/, '');
const mmT = (x) => Math.round(QN(x, 0));
function dDrawnText(it) {
  const v = it.v, d = it.d;
  if (it.el === 'footing') return E.fmt(QN(v.B, 0), 2) + ' × ' + E.fmt(QN(v.Lf, 0), 2) + ' m × ' + mmT(v.h) + ' mm; ' + bl(d.bar) + ' @ ' + mmT(d.s) + ' both ways';
  if (it.el === 'column') return mmT(v.b) + ' × ' + mmT(v.h) + ' mm; ' + d.nb + ' × ' + bl(d.bar) + '; links ' + bl(d.link) + ' @ ' + mmT(d.s);
  if (it.el === 'slab') return mmT(v.t) + ' mm thick, ' + E.fmt(QN(v.Lx, 0), 2) + ' × ' + E.fmt(QN(v.Ly, 0), 2) + ' m; ' + bl(d.bar) + ' @ ' + mmT(d.s) + ', ' + bl(d.dbar) + ' @ ' + mmT(d.ds);
  const w = it.el === 'lintel' ? v.bt : v.b;
  return mmT(w) + ' × ' + mmT(v.h) + ' mm' + (it.el === 'lintel' ? ', opening ' + E.fmt(QN(v.open, 0), 2) + ' m' : ', span ' + E.fmt(QN(v.L, 0), 2) + ' m') + '; bottom ' + d.nbot + ' × ' + bl(d.bbot) + ', top ' + d.ntop + ' × ' + bl(d.btop) + '; links ' + bl(d.link) + ' @ ' + mmT(d.s);
}
// a missing span or size makes the result provisional: CHECK, not FAIL
function dStatus(c) { return c.err ? 'bad' : c.miss.length ? 'warn' : !c.ok ? 'bad' : 'ok'; }
function dSummary(rec) {
  const out = { ok: 0, bad: 0, warn: 0 };
  for (const it of rec.items || []) out[dStatus(dRun(rec, it))]++;
  return out;
}
function dSave(rec) { rec.updated = new Date().toISOString(); const s = dSummary(rec); rec.sum = s; save(); }

// ---------------------------------------------------------------- list
function viewDrawings(id, sub) {
  if (id && sub === 'report') return viewDrawingReport(id);
  if (id) return viewDrawing(id);
  const list = drawings().slice().sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  shell('drawings', '<h1>Drawing check</h1>' +
    '<div class="card"><h2>Check a drawing</h2><p>Upload the structural drawing as a PDF. GIRDER reads the footing, column, beam, lintel and slab schedules and the general notes, then checks each element for the building you describe: <b>PASS</b>, <b>FAIL</b> with the reason, or <b>CHECK</b> where something it needs is not on the drawing.</p>' +
    '<label class="btn" style="display:inline-block;cursor:pointer">📄 Upload a drawing (PDF or photo)<input type="file" id="dup" accept="application/pdf,.pdf,image/*" style="display:none"></label>' +
    info('What drawings work best', '<p>Drawings exported from CAD as PDF have real text in them, and GIRDER reads them straight away. A scanned drawing or a photo is only a picture: GIRDER can try to read it with text recognition (needs internet and takes a minute or two a page), and anything it misses you add by hand while looking at the page.</p><p>GIRDER reads marks such as F1, C1, B1, GB1, L1 and S1 with their sizes (1500 x 1500 x 300, 230x450, 12" x 12", 5\'-0" x 5\'-0"), bars (4-Y16, 3T20, 4#5, Y12@150, #4@12", R10@200 LINKS), concrete strength (3000 psi, f\'c = 25 MPa, C25/30), cover and the allowable soil bearing pressure.</p><p>Spans of beams and slabs are usually on the plans, not in the schedule, so GIRDER asks for them when it cannot find them.</p>') + '</div>' +
    (list.length ? '<div class="card"><h2>Saved drawing checks</h2><table><tr><th>Drawing</th><th>Elements</th><th>Result</th><th>Updated</th></tr>' + list.map((r) => {
      const s = r.sum || { ok: 0, bad: 0, warn: 0 };
      return '<tr class="clk" data-go="#/drawings/' + r.id + '"><td><b>' + esc(r.name) + '</b><div class="muted">' + esc((r.file && r.file.name) || '') + '</div></td><td>' + (r.items || []).length + '</td><td>' + (s.bad ? '<span class="pill bad">' + s.bad + ' fail</span> ' : '') + (s.warn ? '<span class="pill warn">' + s.warn + ' check</span> ' : '') + (s.ok ? '<span class="pill ok">' + s.ok + ' pass</span>' : '') + '</td><td>' + fmtDate(r.updated) + '</td></tr>';
    }).join('') + '</table></div>' : ''));
  document.querySelectorAll('[data-go]').forEach((x) => { x.onclick = () => go(x.dataset.go); });
  $('#dup').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const now = new Date().toISOString(), rec = { id: uid(), name: f.name.replace(/\.[^.]+$/, ''), file: { name: f.name, size: f.size, type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/*') }, created: now, updated: now, ctx: Object.assign({}, qCtx()), items: [], notes: {}, method: '', fresh: true };
    try { await DFILES.put(rec.id, f); } catch (er) { toast('Could not store the file on this device'); }
    drawings().push(rec); save(); go('#/drawings/' + rec.id);
  };
}

// ---------------------------------------------------------------- one drawing
async function dOpenFile(rec) {
  if (DV.id === rec.id && (DV.doc || DV.img)) return true;
  DV.id = rec.id; DV.doc = null; DV.img = null; DV.page = 1; DV.zoom = 1; DV.hl = null;
  const blob = await DFILES.get(rec.id); if (!blob) return false;
  if (/pdf/i.test(rec.file.type) || /\.pdf$/i.test(rec.file.name)) {
    const lib = await pdfLib();
    DV.doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    rec.pages = DV.doc.numPages;
  } else {
    DV.img = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = URL.createObjectURL(blob); });
    rec.pages = 1;
  }
  return true;
}
async function dRender() {
  const box = $('#dpage'); if (!box) return;
  const avail = Math.max(box.parentElement.clientWidth - 4, 200);
  box.innerHTML = '';
  let w, h, cv;
  if (DV.doc) {
    const page = await DV.doc.getPage(DV.page), v1 = page.getViewport({ scale: 1 });
    const scale = avail / v1.width * DV.zoom, vp = page.getViewport({ scale }), dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(dpr, 7000 / vp.width);
    cv = document.createElement('canvas'); cv.width = Math.round(vp.width * k); cv.height = Math.round(vp.height * k);
    w = vp.width; h = vp.height; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    box.appendChild(cv);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: page.getViewport({ scale: scale * k }) }).promise;
    DV.vp = vp;
  } else if (DV.img) {
    w = avail * DV.zoom; h = DV.img.naturalHeight * w / DV.img.naturalWidth;
    const im = DV.img.cloneNode(); im.style.width = w + 'px'; im.style.height = h + 'px'; box.appendChild(im);
    DV.vp = null;
  }
  box.style.width = w + 'px'; box.style.height = h + 'px';
  if ($('#dpn')) $('#dpn').textContent = 'Page ' + DV.page + ' of ' + (DV.doc ? DV.doc.numPages : 1);
  dDrawHL();
}
function dDrawHL() {
  const box = $('#dpage'); if (!box) return;
  box.querySelectorAll('.dhl').forEach((x) => x.remove());
  const r = DV.hl; if (!r || r.page !== DV.page) return;
  let L, T, W, H;
  if (DV.vp) { const q = DV.vp.convertToViewportRectangle([r.x - 2, r.y - r.h * 0.35, r.x2 + 2, r.y + r.h * 1.05]); L = Math.min(q[0], q[2]); T = Math.min(q[1], q[3]); W = Math.abs(q[2] - q[0]); H = Math.abs(q[3] - q[1]); }
  else if (DV.img) { const s = box.clientWidth / DV.img.naturalWidth; L = r.x * s; W = (r.x2 - r.x) * s; T = (DV.img.naturalHeight - r.y - r.h) * s; H = r.h * 1.4 * s; }
  else return;
  const d = document.createElement('div'); d.className = 'dhl'; Object.assign(d.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' }); box.appendChild(d);
  const sc = box.parentElement; sc.scrollTo({ left: Math.max(0, L - sc.clientWidth / 3), top: Math.max(0, T - sc.clientHeight / 3), behavior: 'smooth' });
}
async function dShow(rect) {
  if (!rect) return;
  DV.hl = rect;
  if (DV.page !== rect.page) { DV.page = rect.page; await dRender(); } else dDrawHL();
  const v = $('#dview'); if (v && window.innerWidth < 900) v.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Read the drawing: text first; scanned drawings by text recognition when asked
async function dRead(rec, ocr) {
  const st = $('#dstatus'), say = (t) => { if (st) st.innerHTML = t; };
  try {
    let items = [];
    if (!ocr) {
      if (!DV.doc) { rec.method = 'none'; say(''); return; }
      say('Reading the text on the drawing…');
      items = await pdfTextItems(DV.doc);
      rec.method = 'text';
    } else {
      const pages = [];
      if (DV.doc) {
        for (let p = 1; p <= Math.min(DV.doc.numPages, 6); p++) {
          const page = await DV.doc.getPage(p), v1 = page.getViewport({ scale: 1 }), sc = Math.min(3, 5000 / Math.max(v1.width, v1.height)), vp = page.getViewport({ scale: sc });
          const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
          await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          pages.push({ page: p, canvas: cv, toPdf: (x, y) => vp.convertToPdfPoint(x, y) });
        }
      } else if (DV.img) {
        const im = DV.img, H = im.naturalHeight; pages.push({ page: 1, canvas: im, toPdf: (x, y) => [x, H - y] });
      }
      say('Reading the scanned drawing — this can take a minute or two a page…');
      items = await ocrItems(pages, (p) => say('Reading the scanned drawing… ' + Math.round(p * 100) + '%'));
      rec.method = 'ocr';
    }
    const res = DP.read(items, (rec.ctx && rec.ctx.code) || 'ACI');
    rec.rows = res.rows.slice(0, 1500).map((r) => ({ p: r.page, x: Math.round(r.x), y: Math.round(r.y), x2: Math.round(r.x2), h: Math.round(r.h * 10) / 10, t: r.text.slice(0, 200) }));
    rec.chars = res.chars;
    rec.notes = res.notes;
    if (res.notes.qa) rec.ctx.qa = String(res.notes.qa);
    if (res.notes.code) rec.ctx.code = res.notes.code;
    const manual = (rec.items || []).filter((x) => x.src === 'manual');
    rec.items = res.elements.map(dItem).concat(manual);
    rec.fresh = false;
    dSave(rec);
    if (!ocr && res.chars < 40) say('<b>This drawing is a scanned picture, so it has no text GIRDER can read directly.</b> Tap <b>Read a scanned drawing</b> to try text recognition, or add each element by hand while you look at the page.');
    else say(res.elements.length ? 'Found ' + res.elements.length + ' element' + (res.elements.length > 1 ? 's' : '') + ' on the drawing.' : 'No footing, column, beam, lintel or slab schedules were found in the text. Use <b>Text on the drawing</b> to pick lines, or add elements by hand.');
  } catch (e) {
    say('Could not read the drawing: ' + esc(e.message) + (ocr ? ' (reading a scanned drawing needs an internet connection)' : ''));
  }
  dPaintList(rec);
}

function viewDrawing(id) {
  const rec = drawings().find((x) => x.id === id); if (!rec) return go('#/drawings');
  rec.ctx = Object.assign({}, QDEF_CTX, rec.ctx || {});
  if (DV.id !== rec.id) { DV.doc = null; DV.img = null; DV.open = null; DV.search = ''; }
  shell('drawings', '<div class="row" style="justify-content:space-between;align-items:center"><h1 style="margin:0">' + esc(rec.name) + '</h1><div class="row"><a class="btn light sm" href="#/drawings">All drawings</a><a class="btn sec sm" href="#/drawings/' + rec.id + '/report">Report</a></div></div>' +
    '<div class="muted" style="margin:4px 0 10px">' + esc(rec.file.name) + (rec.pages ? ' · ' + rec.pages + ' page' + (rec.pages > 1 ? 's' : '') : '') + '</div>' +
    '<div id="dctx">' + ctxHtml(rec.ctx) + '</div>' +
    '<div class="dwrap"><div class="card dview" id="dview"><div class="row dtools"><button class="btn light sm" id="dprev">◀</button><span id="dpn" class="muted">Page</span><button class="btn light sm" id="dnext">▶</button><button class="btn light sm" id="dzo">−</button><button class="btn light sm" id="dzi">+</button></div><div class="dscroll"><div id="dpage" class="dpage"></div></div><div id="dnofile"></div></div>' +
    '<div><div class="card"><div id="dstatus" class="muted"></div><div class="row" style="margin-top:8px"><button class="btn light sm" id="dreread">Read the drawing again</button><button class="btn light sm" id="docr">Read a scanned drawing</button><button class="btn sm" id="dadd">+ Add an element by hand</button></div></div><div id="dlist"></div>' +
    '<details class="info" id="dtext"><summary>Text on the drawing</summary><div><input id="dsearch" placeholder="Search the text, e.g. F1 or Y12" value="' + esc(DV.search) + '"><div id="drows"></div></div></details>' +
    '<div class="row" style="margin-top:10px"><button class="btn light sm" id="dren">Rename</button><button class="btn light sm" id="ddel" style="color:#B91C1C">Delete this drawing check</button></div></div></div>');
  bindCtx(() => { dSave(rec); $('#dctx').innerHTML = ctxHtml(rec.ctx); bindAgain(); dPaintList(rec); }, (k, val) => { rec.ctx[k] = val; });
  function bindAgain() { bindCtx(() => { dSave(rec); $('#dctx').innerHTML = ctxHtml(rec.ctx); bindAgain(); dPaintList(rec); }, (k, val) => { rec.ctx[k] = val; }); }
  $('#dprev').onclick = () => { if (DV.page > 1) { DV.page--; dRender(); } };
  $('#dnext').onclick = () => { if (DV.doc && DV.page < DV.doc.numPages) { DV.page++; dRender(); } };
  $('#dzi').onclick = () => { DV.zoom = Math.min(DV.zoom * 1.4, 8); dRender(); };
  $('#dzo').onclick = () => { DV.zoom = Math.max(DV.zoom / 1.4, 0.5); dRender(); };
  $('#dreread').onclick = () => dRead(rec, false);
  $('#docr').onclick = () => confirmBox('Read this drawing with text recognition? It needs an internet connection the first time and can take a minute or two a page. Elements found by text recognition should be checked against the drawing.', 'Read it', () => dRead(rec, true));
  $('#dadd').onclick = () => dAddBox(rec, null);
  $('#dren').onclick = () => { const n = prompt('Name for this drawing check', rec.name); if (n && n.trim()) { rec.name = n.trim(); dSave(rec); viewDrawing(rec.id); } };
  $('#ddel').onclick = () => confirmBox('Delete the drawing check <b>' + esc(rec.name) + '</b>?', 'Delete', () => { DB.drawings = drawings().filter((x) => x.id !== rec.id); DB.deleted = DB.deleted || []; DB.deleted.push({ id: rec.id, at: new Date().toISOString() }); DFILES.del(rec.id); save(); go('#/drawings'); });
  $('#dsearch').oninput = (e) => { DV.search = e.target.value; dPaintRows(rec); };
  $('#dtext').ontoggle = () => dPaintRows(rec);
  dPaintList(rec);
  (async () => {
    let ok = false;
    try { ok = await dOpenFile(rec); } catch (e) { $('#dnofile').innerHTML = '<p class="muted">Could not open the file: ' + esc(e.message) + '</p>'; }
    if (!ok) {
      $('#dview').querySelector('.dscroll').style.display = 'none';
      if (!$('#dnofile').innerHTML) $('#dnofile').innerHTML = '<p>The drawing file is kept on the device it was uploaded on. To see it here, attach the same file.</p><label class="btn light sm" style="display:inline-block;cursor:pointer">Attach the file<input type="file" id="dre" accept="application/pdf,.pdf,image/*" style="display:none"></label>';
      const re = $('#dre'); if (re) re.onchange = async (e) => { const f = e.target.files[0]; if (!f) return; await DFILES.put(rec.id, f); rec.file = { name: f.name, size: f.size, type: f.type || rec.file.type }; DV.id = null; dSave(rec); viewDrawing(rec.id); };
      return;
    }
    await dRender();
    if (rec.fresh) await dRead(rec, false);
    else if (!(rec.items || []).length && rec.method === 'text' && (rec.chars || 0) < 40) $('#dstatus').innerHTML = '<b>This drawing is a scanned picture with no text in it.</b> Tap <b>Read a scanned drawing</b>, or add elements by hand.';
    else if (rec.fresh === false && !$('#dstatus').innerHTML && !DV.doc && !(rec.items || []).length) $('#dstatus').innerHTML = 'A photo has no text in it. Tap <b>Read a scanned drawing</b>, or add elements by hand.';
    if (rec.fresh && DV.img) { rec.fresh = false; rec.method = 'none'; dSave(rec); $('#dstatus').innerHTML = 'A photo has no text in it. Tap <b>Read a scanned drawing</b> to have GIRDER try to read it, or add elements by hand.'; }
  })();
}
function dNotesHtml(rec) {
  const n = rec.notes || {}, bits = [];
  if (n.fc) bits.push('concrete ' + fcText(rec.ctx.code, n.fc));
  if (n.qa) bits.push('soil bearing ' + n.qa + ' kPa (used in the building details)');
  const cv = Object.entries(n.cover || {}); if (cv.length) bits.push('cover ' + cv.map(([k, v]) => (k === 'all' ? '' : k + ' ') + v + ' mm').join(', '));
  if (n.code) bits.push('design code ' + E.CODES[n.code].short);
  return bits.length ? '<div class="card dnotes"><b>From the general notes:</b> ' + esc(bits.join('; ')) + '</div>' : '';
}
function dPaintList(rec) {
  const box = $('#dlist'); if (!box) return;
  const its = rec.items || [];
  const res = its.map((it) => ({ it, c: dRun(rec, it) }));
  const s = { ok: 0, bad: 0, warn: 0 }; res.forEach((r) => s[dStatus(r.c)]++);
  const head = its.length ? '<div class="banner ' + (s.bad ? 'bad' : s.warn ? 'warn' : 'ok') + '">' + (s.bad ? '✘ ' + s.bad + ' of ' + its.length + ' elements do not pass' : s.warn ? '⚠ Nothing fails, but ' + s.warn + ' need' + (s.warn === 1 ? 's' : '') + ' details that are not on the drawing' : '✔ All ' + its.length + ' elements pass for this building') + '</div>' : '';
  const order = { bad: 0, warn: 1, ok: 2 };
  res.sort((a, b) => order[dStatus(a.c)] - order[dStatus(b.c)]);
  box.innerHTML = dNotesHtml(rec) + head + res.map(({ it, c }) => {
    const st = dStatus(c), open = DV.open === it.id;
    return '<div class="card ditem ' + st + (open ? ' open' : '') + '" data-it="' + it.id + '"><div class="dihead"><span class="pill ' + st + '">' + (st === 'ok' ? 'PASS' : st === 'bad' ? 'FAIL' : 'CHECK') + '</span><b>' + esc(it.mark) + '</b> <span class="muted">' + esc(QEL[it.el].label) + (it.src === 'manual' ? ' · added by hand' : '') + '</span></div>' +
      '<div class="didrawn">' + esc(dDrawnText(it)) + '</div>' +
      (c.issues.length && c.miss.length ? '<div class="muted" style="margin-top:4px">With the typical value it would not pass:</div>' : '') + (c.issues.length ? '<ul class="qbad">' + c.issues.slice(0, open ? 99 : 2).map((x) => '<li>' + esc(x) + '</li>').join('') + (!open && c.issues.length > 2 ? '<li>and ' + (c.issues.length - 2) + ' more</li>' : '') + '</ul>' : '') +
      (c.miss.length ? '<div class="dmiss">Not on the drawing — enter the ' + esc(c.miss.map((k) => D_NAMES[k]).join(', ')) + ' (a typical value is used until you do)</div>' : '') +
      (open ? dItemDetail(rec, it, c) : '<div class="row" style="margin-top:6px"><button class="btn light sm" data-open="' + it.id + '">Details and edit</button>' + (it.rect ? '<button class="btn light sm" data-show="' + it.id + '">Show on drawing</button>' : '') + '</div>') + '</div>';
  }).join('');
  box.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => { DV.open = b.dataset.open; dPaintList(rec); const it = its.find((x) => x.id === b.dataset.open); if (it && it.rect) dShow(it.rect); }; });
  box.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { const it = its.find((x) => x.id === b.dataset.show); if (it) dShow(it.rect); }; });
  box.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => { DV.open = null; dPaintList(rec); }; });
  box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => confirmBox('Remove <b>' + esc(its.find((x) => x.id === b.dataset.rm).mark) + '</b> from this check?', 'Remove', () => { rec.items = its.filter((x) => x.id !== b.dataset.rm); DV.open = null; dSave(rec); dPaintList(rec); }); });
  const it = its.find((x) => x.id === DV.open);
  if (it) {
    const card = box.querySelector('[data-it="' + it.id + '"]');
    dMissing(it).forEach((k) => { const x = card.querySelector('[data-q="' + k + '"],[data-d="' + k + '"]'); if (x) x.classList.add('dneed'); });
    const mk = card.querySelector('[data-mark]'); if (mk) mk.onchange = () => { it.mark = mk.value.trim() || it.mark; dSave(rec); dPaintList(rec); };
    card.querySelectorAll('[data-q],[data-d]').forEach((x) => {
      x.onchange = () => {
        const k = x.dataset.q || x.dataset.d; (x.dataset.q ? it.v : it.d)[k] = x.value; it.conf = it.conf || {}; it.conf[k] = true;
        dSave(rec); dPaintList(rec);
      };
    });
  }
  if ($('#dtext') && $('#dtext').open) dPaintRows(rec);
}
function dItemDetail(rec, it, c) {
  const D = QEL[it.el], readTag = (k) => { const r = [].concat(D_READ[k] || []); return r.some((x) => it.read.includes(x)) ? ' ✓' : ''; };
  const label = (list) => list.map((f) => { const t = readTag(f[0]); return t ? [f[0], f[1] + ' — from drawing', f[2], f[3], f[4]] : f; });
  let alt = '';
  if (!c.ok && !c.err) { try { const r = qDesign(it.el, c.ctx, it.v); alt = '<h3>What would work</h3><ul class="qwhat">' + r.what.map((w) => '<li>' + esc(w) + '</li>').join('') + '<li>Concrete: ' + esc(fcText(c.ctx.code, r.fc)) + ' minimum</li></ul>'; } catch (e) { /* ignore */ } }
  return '<div class="ddetail">' +
    (it.text ? '<div class="muted dsrc">Read from: “' + esc(it.text) + '”' + (it.page ? ' (page ' + it.page + ')' : '') + '</div>' : '') +
    '<label class="f"><span>Mark</span><input data-mark value="' + esc(it.mark) + '"></label>' +
    '<h3>Sizes and position</h3>' + qFieldsHtml(label(D.inputs), it.v, 'q') +
    '<h3>Reinforcement as drawn</h3>' + qFieldsHtml(label(D.drawn), it.d, 'd') +
    qFieldsHtml([['fc', 'Concrete strength (MPa)' + (it.read.some((x) => /concrete/.test(x)) ? ' — from drawing' : ''), '', ''], ['cover', 'Cover (mm)' + (it.read.some((x) => /cover/.test(x)) ? ' — from drawing' : ''), '', '']], it.d, 'd') +
    (c.oks && c.oks.length ? '<details class="info"><summary>What passes (' + c.oks.length + ')</summary><div><ul class="qgood">' + c.oks.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div></details>' : '') + alt +
    (c.R ? '<details class="info"><summary>Show the full calculation</summary><div style="overflow:auto">' + stepsTable(c.R) + '</div></details>' : '') +
    '<div class="row" style="margin-top:8px"><button class="btn sm" data-close="1">Done</button>' + (it.rect ? '<button class="btn light sm" data-show="' + it.id + '">Show on drawing</button>' : '') + '<button class="btn light sm" data-rm="' + it.id + '" style="color:#B91C1C">Remove</button></div></div>';
}
function dPaintRows(rec) {
  const box = $('#drows'); if (!box) return;
  const q = DV.search.trim().toLowerCase(), rows = (rec.rows || []).filter((r) => !q || r.t.toLowerCase().includes(q)).slice(0, 150);
  box.innerHTML = !(rec.rows || []).length ? '<p class="muted">No text has been read from this drawing yet.</p>' : rows.map((r, i) => '<div class="drow"><span class="drt" data-ri="' + i + '">' + esc(r.t) + ' <em class="muted">p' + r.p + '</em></span><button class="btn light sm" data-mk="' + i + '">+ Check this</button></div>').join('') + (rows.length === 150 ? '<p class="muted">Showing the first 150 lines — search to narrow it down.</p>' : '');
  const rect = (r) => ({ page: r.p, x: r.x, y: r.y, x2: r.x2, h: r.h });
  box.querySelectorAll('[data-ri]').forEach((s) => { s.onclick = () => dShow(rect(rows[+s.dataset.ri])); });
  box.querySelectorAll('[data-mk]').forEach((b) => { b.onclick = () => dAddBox(rec, rows[+b.dataset.mk]); });
}
// Add an element by hand, or from a line of text on the drawing
function dAddBox(rec, row) {
  const guess = row ? (DP.kindOf(row.t) || ((DP.markOf(row.t) || {}).el)) : null;
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = '<div class="modal"><h2>' + (row ? 'Check this line' : 'Add an element') + '</h2>' + (row ? '<p class="muted">“' + esc(row.t) + '”</p>' : '') +
    '<label class="f"><span>What is it?</span><select id="dk">' + QTABS.map(([k, l]) => '<option value="' + k + '"' + (k === guess ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Mark on the drawing</span><input id="dm" value="' + esc(row ? ((DP.markOf(row.t) || {}).mark || '') : '') + '" placeholder="e.g. F1"></label>' +
    '<div class="row" style="margin-top:12px"><button class="btn" id="dok">Add</button><button class="btn light" id="dno">Cancel</button></div></div>';
  document.body.appendChild(bg);
  bg.querySelector('#dno').onclick = () => bg.remove();
  bg.querySelector('#dok').onclick = () => {
    const el = bg.querySelector('#dk').value, mark = bg.querySelector('#dm').value.trim();
    const e = row ? DP.element(el, mark, row.t, '', rec.ctx.code) : { el, mark, v: {}, d: {}, read: [] };
    const it = dItem(Object.assign(e, { mark: mark || QEL[el].label, src: 'manual', page: row ? row.p : 0, rect: row ? { page: row.p, x: row.x, y: row.y, x2: row.x2, h: row.h } : null }));
    const n = rec.notes || {}; const cv = n.cover && (n.cover[el] || (el === 'lintel' ? n.cover.beam : null) || n.cover.all);
    if (cv && !e.d.cover) { it.d.cover = String(cv); it.read.push('cover (from notes)'); }
    if (n.fc && !e.d.fc) { it.d.fc = String(n.fc); it.read.push('concrete strength (from notes)'); }
    rec.items = rec.items || []; rec.items.push(it); DV.open = it.id; dSave(rec); bg.remove(); dPaintList(rec);
    const card = document.querySelector('[data-it="' + it.id + '"]'); if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

// ---------------------------------------------------------------- report
function dReportHtml(rec) {
  const ctx = Object.assign({}, QDEF_CTX, rec.ctx), L = qAreaLoads(ctx), res = (rec.items || []).map((it) => ({ it, c: dRun(rec, it) }));
  const s = { ok: 0, bad: 0, warn: 0 }; res.forEach((r) => s[dStatus(r.c)]++);
  const word = { ok: 'PASS', bad: 'FAIL', warn: 'CHECK' };
  return '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div style="font-size:18px;font-weight:800;letter-spacing:2px">GIRDER <span style="font-size:11px;letter-spacing:1px;font-weight:600">DRAWING CHECK REPORT</span></div><div style="font-size:13px;font-weight:700">' + fmtDate(new Date().toISOString()) + '</div></div>' +
    '<div class="ph"><div><b>Drawing</b>' + esc(rec.name) + '</div><div><b>File</b>' + esc(rec.file.name) + '</div><div><b>Checked by</b>' + esc(DB.settings.name || '') + (DB.settings.role ? ', ' + esc(DB.settings.role) : '') + '</div>' +
    '<div style="grid-column:1/-1"><b>Building (loads are worked out from this)</b>' + esc(L.useName) + '; ' + ctx.storeys + ' storey' + (ctx.storeys > 1 ? 's' : '') + '; ' + (ctx.roof === 'concrete' ? 'flat concrete roof' : 'sheet roof') + '; columns at ' + esc(ctx.a) + ' × ' + esc(ctx.b) + ' m; ' + esc(ctx.t) + ' mm slabs; soil ' + esc(ctx.qa) + ' kPa' + (ctx.coastal === 'yes' ? '; near the sea' : '') + '; ' + esc(E.CODES[ctx.code].name) + '</div></div>' +
    '<div style="border:1.5px solid #000;padding:6px 8px;margin-bottom:8px"><b>' + res.length + ' elements checked: ' + s.bad + ' fail, ' + s.warn + ' need details not on the drawing, ' + s.ok + ' pass.</b></div>' +
    '<table class="drep"><tr><th>Mark</th><th>Element</th><th>As drawn</th><th>Result</th><th>Problems and notes</th></tr>' + res.map(({ it, c }) => {
      const st = dStatus(c), notes = c.issues.concat(c.miss.length ? ['Not on the drawing: ' + c.miss.map((k) => D_NAMES[k]).join(', ') + ' (typical value used)'] : []);
      return '<tr class="' + st + '"><td><b>' + esc(it.mark) + '</b></td><td>' + esc(QEL[it.el].label) + '</td><td>' + esc(dDrawnText(it)) + (it.d.fc ? '<br>Concrete ' + esc(E.fmt(QN(it.d.fc, 0), 1)) + ' MPa' : '') + (it.d.cover ? ', cover ' + esc(it.d.cover) + ' mm' : '') + '</td><td><b>' + word[st] + '</b></td><td>' + (notes.length ? notes.map(esc).join('<br>') : 'All checks pass') + '</td></tr>';
    }).join('') + '</table>' +
    '<div class="pfoot">Prepared with GIRDER ' + APP_VERSION + '. Loads are estimated from the building details above, not taken from the engineer\'s calculations. A FAIL is a reason to ask the design engineer to show how the element was designed; it is not proof of an error. Final designs must be signed off by a registered engineer.</div>';
}
function dReportText(rec) {
  const res = (rec.items || []).map((it) => ({ it, c: dRun(rec, it) }));
  return 'GIRDER drawing check — ' + rec.name + '\n' + res.map(({ it, c }) => {
    const st = dStatus(c);
    if (st === 'warn' && c.issues.length) return it.mark + ' (' + QEL[it.el].label + '): CHECK — not on the drawing: ' + c.miss.map((k) => D_NAMES[k]).join(', ') + '; with a typical value: ' + c.issues.join('; ');
    return it.mark + ' (' + QEL[it.el].label + '): ' + (st === 'ok' ? 'PASS' : st === 'bad' ? 'FAIL — ' + c.issues.join('; ') : 'CHECK — not on the drawing: ' + c.miss.map((k) => D_NAMES[k]).join(', '));
  }).join('\n');
}
function viewDrawingReport(id) {
  const rec = drawings().find((x) => x.id === id); if (!rec) return go('#/drawings');
  shell('drawings', '<div class="row" style="justify-content:space-between;align-items:center"><h1 style="margin:0">Report</h1><div class="row"><a class="btn light sm" href="#/drawings/' + rec.id + '">Back to the drawing</a><button class="btn sm" id="dprint">Print or save as PDF</button><button class="btn sec sm" id="dshare">Share</button></div></div><div class="card drepwrap" style="margin-top:10px;overflow:auto">' + dReportHtml(rec) + '</div>');
  $('#dprint').onclick = () => { $('#print').innerHTML = dReportHtml(rec); setTimeout(() => window.print(), 50); };
  $('#dshare').onclick = async () => { const t = dReportText(rec); try { if (navigator.share) await navigator.share({ title: 'GIRDER drawing check', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied'); } } catch (e) { /* cancelled */ } };
}
