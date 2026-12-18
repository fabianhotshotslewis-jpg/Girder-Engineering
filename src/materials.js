// ---------------------------------------------------------------- MATERIALS ESTIMATOR
const M = window.MAT;
const MGROUPS = ['Foundations', 'Concrete', 'Walls and finishes', 'Roofs', 'Stairs, paving and fencing', 'Ceilings, doors and windows', 'Drainage'];
const nfm = (x, dp) => (isFinite(x) ? Number(x).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: dp === undefined ? 2 : dp }) : '—');
const qfmt = (t) => /bags|sheets|pieces|no\.|^m$/.test(t.unit) ? nfm(Math.ceil(t.qty), 0) : nfm(t.qty, t.qty >= 100 ? 0 : 2);
function estimates() { DB.estimates = DB.estimates || []; return DB.estimates; }
let estTimer = null;
function estSave(E1) {
  E1.updated = new Date().toISOString();
  const L = estimates(), i = L.findIndex((x) => x.id === E1.id);
  if (i < 0) L.push(E1); else if (L[i] !== E1) L[i] = E1; // a sync may have reloaded the list while editing
  clearTimeout(estTimer); estTimer = setTimeout(() => save(), 150);
}

function viewMaterials(id) {
  if (id) { const E1 = estimates().find((e) => e.id === id); if (E1) return viewEstimate(E1); }
  const list = estimates().slice().sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  let h = '<div class="row" style="justify-content:space-between"><h1>Materials estimates</h1><button class="btn" id="mnew">＋ New materials estimate</button></div>' +
    info('What this does', 'Build a list of the work — foundations, floor slab, walls, render, roof and so on — with its sizes and mix ratios. GIRDER works out the materials for each piece and adds them into one list: cement bags, sand, stone, marl, blocks, roof sheets, timber, screws and straps, paint and tiles, plus the digging, backfill and spoil to cart away. Add your prices to cost it, export it to TALLYMARK, or send the list to a supplier.');
  if (!list.length) h += '<div class="card empty"><h2>No estimates yet</h2><p>Start one for a building or a job.</p></div>';
  h += '<div class="grid g2">' + list.map((e) => {
    const P = DB.projects.find((p) => p.id === e.projectId);
    const t = M.totals(e.items || [], e.bag || 42.5), c = t.find((x) => x.k === 'cement');
    return '<div class="card proj" data-e="' + e.id + '"><h2>' + esc(e.name) + '</h2><div class="muted">' + (P ? esc(P.name) + ' · ' : '') + (e.items || []).length + ' item' + ((e.items || []).length === 1 ? '' : 's') + ' · updated ' + fmtDate(e.updated) + '</div>' +
      (c ? '<div class="row" style="margin-top:8px"><span class="pill navy">' + nfm(c.qty, 0) + ' bags cement</span></div>' : '') + '</div>';
  }).join('') + '</div>';
  shell('materials', h);
  document.querySelectorAll('[data-e]').forEach((el) => { el.onclick = () => go('#/materials/' + el.dataset.e); });
  $('#mnew').onclick = () => {
    const P = DB.projects[0];
    const e = { id: uid(), name: 'Materials estimate ' + (estimates().length + 1), projectId: '', bag: 42.5, items: [], rates: {}, created: new Date().toISOString(), updated: new Date().toISOString() };
    estimates().push(e); save(); go('#/materials/' + e.id);
  };
}

function itemFieldsHtml(it) {
  const K = M.KINDS[it.kind], v = {};
  K.fields.forEach((f) => { if (f.k) v[f.k] = it.v[f.k] !== undefined ? it.v[f.k] : f.def; });
  let h = '<div class="fg">';
  for (const f of K.fields) {
    if (f.show && !f.show(v)) continue;
    if (f.h) { h += '</div><h3>' + esc(f.h) + '</h3><div class="fg">'; continue; }
    const lab = '<span>' + esc(f.label) + (f.unit ? ' <em>(' + esc(f.unit) + ')</em>' : '') + '</span>';
    if (f.t === 'txt') { h += '</div><label class="f">' + lab + '<textarea data-f="' + f.k + '" rows="6" style="font-family:Consolas,monospace">' + esc(v[f.k]) + '</textarea></label><div class="fg">'; continue; }
    if (f.t === 'sel') h += '<label class="f">' + lab + '<select data-f="' + f.k + '">' + f.opts.map(([o, l]) => '<option value="' + esc(o) + '"' + (String(v[f.k]) === String(o) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
    else h += '<label class="f">' + lab + '<input data-f="' + f.k + '" inputmode="decimal" value="' + esc(v[f.k]) + '"' + (f.hint ? ' placeholder="' + esc(f.hint) + '"' : '') + '></label>';
  }
  return h + '</div>';
}
function itemCard(it, open) {
  const K = M.KINDS[it.kind], r = M.calcItem(it);
  return '<div class="card mitem" data-it="' + it.id + '"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><div style="min-width:0"><div class="muted" style="font-size:12px">' + esc(K.icon + ' ' + K.label) + '</div>' +
    '<input class="mname" data-name value="' + esc(it.name || K.label.split(' (')[0]) + '"></div>' +
    '<div class="row" style="flex-wrap:nowrap"><button class="btn light sm" data-tog>' + (open ? 'Done' : 'Edit') + '</button><button class="x" data-dup title="Duplicate">⧉</button><button class="x" data-rm title="Remove">✕</button></div></div>' +
    '<div class="mwork">' + r.work.map(([a, b]) => '<div><span>' + esc(a) + '</span> ' + esc(b) + '</div>').join('') + '</div>' +
    (open ? '<div class="mfields">' + itemFieldsHtml(it) + '</div>' : '') + '</div>';
}

function viewEstimate(E1) {
  E1.items = E1.items || []; E1.rates = E1.rates || {};
  const openSet = new Set(JSON.parse(sessionStorage.getItem('girder.mopen') || '[]'));
  const pOpts = [['', 'Not linked to a project']].concat(DB.projects.map((p) => [p.id, p.name]));
  let h = '<div class="muted"><a href="#/materials">Materials estimates</a></div>' +
    '<div class="row" style="justify-content:space-between;margin:4px 0 10px"><input id="ename" class="ename" value="' + esc(E1.name) + '"><div class="row"><button class="btn" id="madd">＋ Add work</button><button class="btn red sm" id="edel">Delete</button></div></div>' +
    '<div class="fg" style="max-width:640px">' + '<label class="f"><span>Project</span><select id="eproj">' + pOpts.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === (E1.projectId || '') ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Cement bag</span><select id="ebag">' + [['42.5', '42.5 kg'], ['50', '50 kg'], ['42.6', '94 lb']].map(([v, l]) => '<option value="' + v + '"' + (String(E1.bag || 42.5) === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div>' +
    '<div class="calc mcols"><div id="mitems"></div><div id="mtot" class="res"></div></div>';
  shell('materials', h);
  const paintItems = () => {
    $('#mitems').innerHTML = E1.items.length ? E1.items.map((it) => itemCard(it, openSet.has(it.id))).join('') : '<div class="card empty"><h2>Add the work</h2><p>Start with what you are building, for example a strip foundation, the floor slab, the block walls, render and the roof.</p><button class="btn" id="madd2">＋ Add work</button></div>';
    if ($('#madd2')) $('#madd2').onclick = addWork;
    bindItems();
  };
  const paintTotals = () => {
    const T = M.totals(E1.items, +E1.bag || 42.5);
    const mats = T.filter((t) => !t.earth), earth = T.filter((t) => t.earth);
    let sum = 0, priced = 0;
    const row = (t) => {
      const key = t.k + '|' + t.unit.split(' (')[0], rate = E1.rates[key], amt = isFinite(parseFloat(rate)) ? parseFloat(rate) * (/bags|sheets|pieces|no\./.test(t.unit) ? Math.ceil(t.qty) : t.qty) : NaN;
      if (isFinite(amt)) { sum += amt; priced++; }
      return '<tr><td><b>' + esc(t.name) + '</b><div class="muted" style="font-size:11.5px">' + esc(t.from.join('; ')) + '</div></td><td class="v">' + qfmt(t) + '</td><td>' + esc(t.unit) + (t.unit === 'm³' ? '<div class="muted" style="font-size:11.5px">' + nfm(t.qty / M.YD3, 2) + ' yd³</div>' : '') + (t.kg ? '<div class="muted" style="font-size:11.5px">' + nfm(t.kg, 0) + ' kg</div>' : '') + '</td>' +
        '<td><input class="mrate" data-rate="' + esc(key) + '" inputmode="decimal" value="' + esc(rate == null ? '' : rate) + '" placeholder="rate"></td><td class="v">' + (isFinite(amt) ? 'J$' + nfm(amt, 0) : '') + '</td></tr>';
    };
    $('#mtot').innerHTML = !T.length ? '<div class="card muted">The materials list appears here.</div>' :
      '<div class="card" style="padding:0;overflow:auto"><div style="padding:14px 16px 4px"><h2 style="margin:0">Materials list</h2><div class="muted">Quantities include the waste allowances set on each item. Rates are optional (J$ per unit).</div></div>' +
      '<table class="mtable"><tr><th>Material</th><th>Quantity</th><th>Unit</th><th>Rate</th><th>Amount</th></tr>' + mats.map(row).join('') +
      (earth.length ? '<tr class="hd"><td colspan="5">Earthworks</td></tr>' + earth.map(row).join('') : '') +
      (priced ? '<tr><td colspan="4"><b>Total of priced items</b></td><td class="v" style="font-size:16px">J$' + nfm(sum, 0) + '</td></tr>' : '') + '</table>' +
      '<div class="row" style="padding:12px 16px"><button class="btn" id="mtm">Send to TALLYMARK</button><button class="btn light" id="mcsv">Export CSV</button><button class="btn sec" id="mprint">Print</button><button class="btn light" id="mshare">Send to a supplier</button></div></div>';
    document.querySelectorAll('[data-rate]').forEach((el) => { el.onchange = () => { const v = el.value.trim(); if (v === '') delete E1.rates[el.dataset.rate]; else E1.rates[el.dataset.rate] = v; estSave(E1); paintTotals(); }; });
    if (!T.length) return;
    $('#mtm').onclick = () => sendToTallymark(E1.name || 'Materials estimate', T);
    $('#mcsv').onclick = () => {
      const rows = [['Item', 'Unit', 'Quantity', 'From']].concat(T.map((t) => [t.name, t.unit.replace(/ \(.*\)/, '').replace('bags', 'bags'), /bags|sheets|pieces|no\./.test(t.unit) ? Math.ceil(t.qty) : Math.round(t.qty * 100) / 100, t.from.join('; ')]));
      download((E1.name || 'Materials').replace(/[^\w\- ]+/g, '') + ' - materials.csv', rows.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\r\n'), 'text/csv');
    };
    const text = () => E1.name + '\n' + mats.map((t) => '• ' + t.name + ': ' + qfmt(t) + ' ' + t.unit + (t.unit === 'm³' ? ' (' + nfm(t.qty / M.YD3, 1) + ' yd³)' : '')).join('\n');
    $('#mshare').onclick = async () => { try { if (navigator.share) await navigator.share({ title: E1.name, text: text() }); else { await navigator.clipboard.writeText(text()); toast('Copied — paste it into WhatsApp or an email'); } } catch (e) { /* cancelled */ } };
    $('#mprint').onclick = () => {
      const P = DB.projects.find((p) => p.id === E1.projectId);
      $('#print').innerHTML = '<div style="font-size:18px;font-weight:800;letter-spacing:2px;margin-bottom:6px">GIRDER — MATERIALS ESTIMATE</div>' +
        '<div class="ph"><div><b>Estimate</b>' + esc(E1.name) + '</div><div><b>Project</b>' + esc(P ? P.name : '—') + '</div><div><b>Prepared by</b>' + esc(DB.settings.name) + '<br>' + fmtDate(new Date().toISOString()) + '</div></div>' +
        '<h3>Work measured</h3><table><tr><th>Item</th><th>Measured</th></tr>' + E1.items.map((it) => { const r = M.calcItem(it); return '<tr><td><b>' + esc(it.name || M.KINDS[it.kind].label) + '</b></td><td>' + r.work.map(([a, b]) => esc(a) + ': ' + esc(b)).join('<br>') + '</td></tr>'; }).join('') + '</table>' +
        '<h3>Materials</h3><table><tr><th>Material</th><th>Quantity</th><th>Unit</th><th>Rate</th><th>Amount</th></tr>' + T.map((t) => { const key = t.k + '|' + t.unit.split(' (')[0], rate = parseFloat(E1.rates[key]), q = /bags|sheets|pieces|no\./.test(t.unit) ? Math.ceil(t.qty) : t.qty; return '<tr><td>' + esc(t.name) + '</td><td>' + qfmt(t) + '</td><td>' + esc(t.unit) + (t.unit === 'm³' ? ' (' + nfm(t.qty / M.YD3, 2) + ' yd³)' : '') + '</td><td>' + (isFinite(rate) ? 'J$' + nfm(rate, 2) : '') + '</td><td>' + (isFinite(rate) ? 'J$' + nfm(rate * q, 0) : '') + '</td></tr>'; }).join('') + (priced ? '<tr><td colspan="4"><b>Total of priced items</b></td><td><b>J$' + nfm(sum, 0) + '</b></td></tr>' : '') + '</table>' +
        '<div class="pfoot">Quantities are estimates from the sizes and mix ratios shown, with the waste allowances set on each item. Prepared with GIRDER ' + APP_VERSION + '.</div>';
      setTimeout(() => window.print(), 50);
    };
  };
  function bindItems() {
    document.querySelectorAll('.mitem').forEach((card) => {
      const it = E1.items.find((x) => x.id === card.dataset.it); if (!it) return;
      const refresh = (full) => { if (full) { card.outerHTML = itemCard(it, openSet.has(it.id)); bindItems(); } else { const r = M.calcItem(it); card.querySelector('.mwork').innerHTML = r.work.map(([a, b]) => '<div><span>' + esc(a) + '</span> ' + esc(b) + '</div>').join(''); } paintTotals(); };
      card.querySelector('[data-name]').onchange = (e) => { it.name = e.target.value; estSave(E1); paintTotals(); };
      card.querySelector('[data-tog]').onclick = () => { openSet.has(it.id) ? openSet.delete(it.id) : openSet.add(it.id); sessionStorage.setItem('girder.mopen', JSON.stringify([...openSet])); refresh(true); };
      card.querySelector('[data-rm]').onclick = () => confirmBox('Remove <b>' + esc(it.name || M.KINDS[it.kind].label) + '</b> from this estimate?', 'Remove', () => { E1.items = E1.items.filter((x) => x !== it); estSave(E1); paintItems(); paintTotals(); });
      card.querySelector('[data-dup]').onclick = () => { const c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.name = (it.name || M.KINDS[it.kind].label.split(' (')[0]) + ' (copy)'; E1.items.splice(E1.items.indexOf(it) + 1, 0, c); openSet.add(c.id); estSave(E1); paintItems(); paintTotals(); };
      card.querySelectorAll('[data-f]').forEach((el) => {
        const upd = (full) => { it.v[el.dataset.f] = el.value; estSave(E1); refresh(full); };
        if (el.tagName === 'SELECT') el.onchange = () => upd(true); else { el.oninput = () => upd(false); }
      });
    });
  }
  function addWork() {
    modal('<h2>Add work</h2><div class="madd">' + MGROUPS.map((g) => '<h3>' + esc(g) + '</h3>' + Object.entries(M.KINDS).filter(([, K]) => K.group === g).map(([k, K]) => '<button class="btn sec" data-k="' + k + '">' + esc(K.icon + ' ' + K.label) + '</button>').join('')).join('') + '</div><button class="btn light" data-n style="margin-top:12px">Cancel</button>', (bg, close) => {
      bg.querySelector('[data-n]').onclick = close;
      bg.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { close(); const it = { id: uid(), kind: b.dataset.k, name: M.KINDS[b.dataset.k].label.split(' (')[0], v: {} }; E1.items.push(it); openSet.add(it.id); sessionStorage.setItem('girder.mopen', JSON.stringify([...openSet])); estSave(E1); paintItems(); paintTotals(); setTimeout(() => { const c = document.querySelector('[data-it="' + it.id + '"]'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); }; });
    });
  }
  $('#madd').onclick = addWork;
  $('#ename').onchange = () => { E1.name = $('#ename').value.trim() || E1.name; estSave(E1); };
  $('#eproj').onchange = () => { E1.projectId = $('#eproj').value; estSave(E1); };
  $('#ebag').onchange = () => { E1.bag = +$('#ebag').value; estSave(E1); paintTotals(); };
  $('#edel').onclick = () => confirmBox('Delete the estimate <b>' + esc(E1.name) + '</b>?', 'Delete', () => { DB.estimates = estimates().filter((x) => x !== E1); markDeleted(E1.id); save(); go('#/materials'); });
  paintItems(); paintTotals();
}
