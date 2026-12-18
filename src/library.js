// ---------------------------------------------------------------- MY LIBRARY (your own PDFs) AND WIKIPEDIA
// PDFs you upload stay on this device (IndexedDB); their text is read once and searched with
// everything else. Wikipedia is asked live when there is an internet connection.
const LIBKEY = 'girder.library';
function libList() { try { return JSON.parse(localStorage.getItem(LIBKEY)) || []; } catch (e) { return []; } }
function libSave(l) { try { localStorage.setItem(LIBKEY, JSON.stringify(l)); } catch (e) { toast('Could not save the library list'); } }
let LIBTXT = null; // { id: [page texts] } cached in memory
async function libTexts() {
  if (LIBTXT) return LIBTXT;
  LIBTXT = {};
  for (const d of libList()) { const t = await DFILES.get('libtxt:' + d.id); if (t) LIBTXT[d.id] = t; }
  return LIBTXT;
}
async function libReadText(doc, progress) {
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p), tc = await page.getTextContent();
    let last = null, line = '';
    const out = [];
    for (const it of tc.items) { const y = it.transform ? it.transform[5] : 0; if (last !== null && Math.abs(y - last) > 2) { out.push(line); line = ''; } line += (line && !line.endsWith(' ') ? ' ' : '') + it.str; last = y; }
    if (line) out.push(line);
    pages.push(out.join('\n').replace(/[ \t]+/g, ' ').trim());
    if (progress && p % 5 === 0) progress(p / doc.numPages);
  }
  return pages;
}
async function libAdd(files) {
  const lib = await pdfLib(), list = libList();
  for (const f of files) {
    if (!/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name)) { toast(f.name + ' is not a PDF — save it as PDF first'); continue; }
    const id = uid();
    const st = $('#libstatus'); if (st) st.textContent = 'Reading ' + f.name + '…';
    try {
      const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      const pages = await libReadText(doc, (x) => { if (st) st.textContent = 'Reading ' + f.name + '… ' + Math.round(x * 100) + '%'; });
      const chars = pages.reduce((a, b) => a + b.length, 0);
      await DFILES.put('lib:' + id, f); await DFILES.put('libtxt:' + id, pages);
      list.push({ id, name: f.name.replace(/\.pdf$/i, ''), file: f.name, size: f.size, pages: doc.numPages, chars, scanned: chars < doc.numPages * 40, added: new Date().toISOString() });
      libSave(list); if (LIBTXT) LIBTXT[id] = pages;
    } catch (e) { toast('Could not read ' + f.name + ': ' + e.message); }
  }
  if ($('#libstatus')) $('#libstatus').textContent = '';
}
async function libOcr(d) {
  const blob = await DFILES.get('lib:' + d.id); if (!blob) { toast('The file is not on this device'); return; }
  const lib = await pdfLib(), doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  const pages = (await DFILES.get('libtxt:' + d.id)) || [], st = $('#libstatus');
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      if ((pages[p - 1] || '').length > 40) continue;
      if (st) st.textContent = 'Reading page ' + p + ' of ' + doc.numPages + ' with text recognition…';
      const page = await doc.getPage(p), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(2.5, 3000 / Math.max(v1.width, v1.height)) });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      const items = await ocrItems([{ page: p, canvas: cv, toPdf: (x, y) => vp.convertToPdfPoint(x, y) }], () => {});
      pages[p - 1] = DP.rows(items).map((r) => r.text).join('\n');
      await DFILES.put('libtxt:' + d.id, pages);
    }
    const list = libList(), x = list.find((y) => y.id === d.id); x.chars = pages.reduce((a, b) => a + b.length, 0); x.scanned = false; x.ocr = true; libSave(list);
    if (LIBTXT) LIBTXT[d.id] = pages; toast('Text read from ' + d.name);
  } catch (e) { toast('Text recognition needs an internet connection the first time'); }
  if (st) st.textContent = '';
}
function viewLibrary(id, page) {
  if (id) return viewLibDoc(id, +page || 1);
  const list = libList();
  shell('search', '<div class="muted"><a href="#/">Home</a> › Look things up</div><h1>My library</h1>' + searchBox('') +
    '<div class="card"><p>Add PDFs you already have — Ministry of Education school standards, specifications, contract conditions, code books you own, manufacturers\' guides. GIRDER reads the text once and keeps the files <b>on this device</b>; Search then finds the right page in them along with everything else.</p>' +
    '<label class="btn" style="display:inline-block;cursor:pointer">＋ Add PDFs<input type="file" id="libup" accept="application/pdf,.pdf" multiple style="display:none"></label> <span id="libstatus" class="muted"></span>' +
    info('Scanned documents and Word files', '<p>A scanned PDF is only pictures of pages, so it has no text to search. GIRDER marks those; tap <b>Read with text recognition</b> to read them (needs internet the first time, about a minute a page). A Word document needs saving as PDF first. Files stay on the device they were added on; add them on each device you use.</p>') + '</div>' +
    (list.length ? '<div class="card"><h2>' + list.length + ' document' + (list.length > 1 ? 's' : '') + '</h2>' + list.map((d) => '<div class="libdoc"><a href="#/library/' + d.id + '/1"><b>📄 ' + esc(d.name) + '</b></a><div class="muted">' + d.pages + ' page' + (d.pages > 1 ? 's' : '') + ' · ' + (d.scanned ? '<span style="color:#B45309;font-weight:700">scanned — no text yet</span>' : (d.ocr ? 'text read by recognition' : 'text found')) + ' · ' + Math.round(d.size / 1024) + ' KB</div><div class="row" style="margin-top:6px">' + (d.scanned ? '<button class="btn sec sm" data-ocr="' + d.id + '">Read with text recognition</button>' : '') + '<button class="btn light sm" data-ren="' + d.id + '">Rename</button><button class="btn light sm" data-rm="' + d.id + '" style="color:#B91C1C">Remove</button></div></div>').join('') + '</div>' : ''));
  bindSearchBox();
  $('#libup').onchange = async (e) => { const fs = [...e.target.files]; if (!fs.length) return; await libAdd(fs); viewLibrary(); };
  document.querySelectorAll('[data-ocr]').forEach((b) => { b.onclick = () => confirmBox('Read this document with text recognition? It needs internet the first time and takes about a minute a page.', 'Read it', async () => { await libOcr(list.find((d) => d.id === b.dataset.ocr)); viewLibrary(); }); });
  document.querySelectorAll('[data-ren]').forEach((b) => { b.onclick = () => { const d = list.find((x) => x.id === b.dataset.ren), n = prompt('Name', d.name); if (n && n.trim()) { d.name = n.trim(); libSave(list); viewLibrary(); } }; });
  document.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { const d = list.find((x) => x.id === b.dataset.rm); confirmBox('Remove <b>' + esc(d.name) + '</b> from your library on this device?', 'Remove', () => { libSave(list.filter((x) => x !== d)); DFILES.del('lib:' + d.id); DFILES.del('libtxt:' + d.id); if (LIBTXT) delete LIBTXT[d.id]; viewLibrary(); }); }; });
}
let LIBV = { id: null, doc: null, zoom: 1 };
async function viewLibDoc(id, page) {
  const d = libList().find((x) => x.id === id); if (!d) return go('#/library');
  const q = sessionStorage.getItem('girder.libq') || '';
  shell('search', '<div class="muted"><a href="#/">Home</a> › <a href="#/library">My library</a></div><h1 style="margin-bottom:4px">' + esc(d.name) + '</h1>' +
    '<div class="row dtools" style="margin:8px 0"><a class="btn light sm" href="#/library/' + id + '/' + Math.max(1, page - 1) + '">◀</a><span class="muted">Page ' + page + ' of ' + d.pages + '</span><a class="btn light sm" href="#/library/' + id + '/' + Math.min(d.pages, page + 1) + '">▶</a><button class="btn light sm" id="lzo">−</button><button class="btn light sm" id="lzi">+</button><button class="btn light sm" id="ltxt">Text of this page</button></div>' +
    '<div id="libtext" class="card" style="display:none;white-space:pre-wrap;font-size:14px"></div><div class="dscroll" style="max-height:none"><div id="lpage" class="dpage"></div></div>');
  const blob = await DFILES.get('lib:' + id);
  if (!blob) { $('#lpage').innerHTML = '<p style="padding:14px">The file is not on this device. Add it again here to see it.</p>'; return; }
  if (LIBV.id !== id) { const lib = await pdfLib(); LIBV = { id, doc: await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise, zoom: LIBV.zoom || 1 }; }
  const draw = async () => {
    const box = $('#lpage'); if (!box) return; box.innerHTML = '';
    const pg = await LIBV.doc.getPage(Math.min(page, LIBV.doc.numPages)), v1 = pg.getViewport({ scale: 1 }), avail = box.parentElement.clientWidth - 4;
    const vp = pg.getViewport({ scale: avail / v1.width * LIBV.zoom }), k = Math.min(window.devicePixelRatio || 1, 2), cv = document.createElement('canvas');
    cv.width = vp.width * k; cv.height = vp.height * k; cv.style.width = vp.width + 'px'; cv.style.height = vp.height + 'px'; box.style.width = vp.width + 'px'; box.appendChild(cv);
    await pg.render({ canvasContext: cv.getContext('2d'), viewport: pg.getViewport({ scale: vp.scale * k }) }).promise;
  };
  $('#lzi').onclick = () => { LIBV.zoom = Math.min(LIBV.zoom * 1.4, 6); draw(); };
  $('#lzo').onclick = () => { LIBV.zoom = Math.max(LIBV.zoom / 1.4, 0.5); draw(); };
  $('#ltxt').onclick = async () => {
    const box = $('#libtext'); if (box.style.display !== 'none') { box.style.display = 'none'; return; }
    const t = ((await libTexts())[id] || [])[page - 1] || 'No text on this page.';
    let h = esc(t); for (const w of words(q).filter((x) => !STOP.has(x) && x.length > 2)) h = h.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
    box.innerHTML = h; box.style.display = 'block';
  };
  draw();
  if (q) $('#ltxt').click();
}
// best pages in your library for a search
async function libSearch(q) {
  const T = await libTexts(), list = libList(), ws = Array.from(new Set(words(q).filter((w) => !STOP.has(w) && w.length > 1)));
  if (!ws.length || !list.length) return [];
  const terms = ws.map((w) => [w].concat(stem(w) !== w ? [stem(w)] : [], (SYN[w] || SYN[stem(w)] || '').split(' ').filter(Boolean)));
  const out = [];
  for (const d of list) {
    (T[d.id] || []).forEach((txt, i) => {
      const low = txt.toLowerCase(); if (!low) return;
      let sc = 0, hit = 0;
      terms.forEach((alts) => { let best = 0; alts.forEach((a, ai) => { const n = low.split(a).length - 1; if (n) best = Math.max(best, (ai ? 0.6 : 1) * (1 + Math.log(n))); }); if (best) { hit++; sc += best; } });
      if (hit) out.push({ d, page: i + 1, txt, sc: sc * hit / terms.length, all: hit === terms.length, hit });
    });
  }
  out.sort((a, b) => (b.all - a.all) || (b.sc - a.sc));
  const need = terms.length <= 2 ? terms.length : Math.ceil(terms.length * 0.6);
  return out.filter((x) => x.hit >= need).slice(0, 8);
}
async function libSearchInto(sel, q) {
  const box = $(sel); if (!box || !libList().length) return;
  const res = await libSearch(q); if (!$(sel)) return;
  sessionStorage.setItem('girder.libq', q);
  box.innerHTML = res.length ? '<div class="card hres"><div class="muted" style="padding:10px 16px 0">In your library</div>' + res.map((r) => '<a class="hr" href="#/library/' + r.d.id + '/' + r.page + '"><span class="muted">' + esc(r.d.name) + ' · page ' + r.page + '</span><span>' + snippet(r.txt.replace(/\s+/g, ' '), q) + '</span></a>').join('') + '</div>' : '';
}
// Wikipedia, asked live
async function wikiInto(sel, q) {
  const box = $(sel); if (!box || !navigator.onLine) return;
  const ws = words(q).filter((w) => !STOP.has(w) && !/^\d+$/.test(w)); if (!ws.length) return;
  const kw = ws.join(' ');
  try {
    const sr = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=4&srsearch=' + encodeURIComponent(kw + (/construct|build|concrete|steel|struct|engineer/i.test(kw) ? '' : ' construction')));
    const hits = ((await sr.json()).query || {}).search || [];
    const cards = [];
    for (const h of hits.slice(0, 3)) {
      try { const r = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(h.title.replace(/ /g, '_'))); if (!r.ok) continue; const s = await r.json(); if (s.type === 'disambiguation' || !s.extract) continue; cards.push(s); } catch (e) { /* skip */ }
    }
    if (!cards.length || !$(sel)) return;
    $(sel).innerHTML = '<div class="card hres"><div class="muted" style="padding:10px 16px 0">From Wikipedia</div>' + cards.map((s) => '<a class="hr" target="_blank" rel="noopener" href="' + esc((s.content_urls && s.content_urls.desktop && s.content_urls.desktop.page) || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(s.title))) + '"><b>' + esc(s.title) + '</b><span>' + esc(s.extract.length > 320 ? s.extract.slice(0, 320).replace(/\s\S*$/, '') + '…' : s.extract) + '</span></a>').join('') + '<p class="muted" style="padding:0 16px 10px;margin:0">Wikipedia is general reference, written by volunteers — check site rules against the specification and engineer.</p></div>';
  } catch (e) { /* offline or blocked: say nothing */ }
}
