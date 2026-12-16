// ---------------------------------------------------------------- ENGINEERING CALCULATOR
// Safe expression parser (no eval): + - * / ^ % ( ) , functions and constants
const CALC_FN = {
  sin: (x, d) => Math.sin(d ? x * Math.PI / 180 : x), cos: (x, d) => Math.cos(d ? x * Math.PI / 180 : x), tan: (x, d) => Math.tan(d ? x * Math.PI / 180 : x),
  asin: (x, d) => Math.asin(x) * (d ? 180 / Math.PI : 1), acos: (x, d) => Math.acos(x) * (d ? 180 / Math.PI : 1), atan: (x, d) => Math.atan(x) * (d ? 180 / Math.PI : 1),
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil
};
function calcEval(src, deg, ans) {
  const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3');
  let i = 0;
  const peek = () => { while (s[i] === ' ') i++; return s[i]; };
  const fail = (m) => { throw new Error(m || 'Check the expression'); };
  function primary() {
    const c = peek();
    if (c === '(') { i++; const v = expr(); if (peek() !== ')') fail('Missing )'); i++; return v; }
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    const id = /^[a-z]+/i.exec(s.slice(i));
    if (id) {
      const n = id[0].toLowerCase(); i += id[0].length;
      if (n === 'pi') return Math.PI; if (n === 'e') return Math.E; if (n === 'ans') return ans || 0;
      if (!CALC_FN[n]) fail('Unknown: ' + n);
      if (peek() !== '(') fail(n + ' needs brackets, e.g. ' + n + '(30)');
      i++; const v = expr(); if (peek() !== ')') fail('Missing )'); i++;
      return CALC_FN[n](v, deg);
    }
    fail();
  }
  function postfix() { let v = primary(); while (peek() === '%' || peek() === '!') { if (s[i] === '%') v /= 100; else { if (v < 0 || v > 170 || v % 1) fail('n! needs a whole number'); let f = 1; for (let k = 2; k <= v; k++) f *= k; v = f; } i++; } return v; }
  function power() { const b = postfix(); if (peek() === '^') { i++; return Math.pow(b, unary()); } return b; }
  function unary() { const c = peek(); if (c === '-') { i++; return -unary(); } if (c === '+') { i++; return unary(); } return power(); }
  function term() { let v = unary(); for (;;) { const c = peek(); if (c === '*') { i++; v *= unary(); } else if (c === '/') { i++; v /= unary(); } else if (c === '(' || (c && /[a-z\d.]/i.test(c))) { v *= unary(); } else return v; } }
  function expr() { let v = term(); for (;;) { const c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v; } }
  if (!s.trim()) fail('Type a calculation');
  const v = expr();
  if (peek() !== undefined) fail('Check the expression near “' + s.slice(i, i + 6) + '”');
  if (!isFinite(v)) fail('No real answer');
  return v;
}
function nice(x, sig) {
  if (!isFinite(x)) return '—';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e9 || a < 1e-4) return x.toExponential((sig || 8) - 1).replace(/\.?0+e/, 'e');
  return Number(x.toPrecision(sig || 10)).toLocaleString('en-US', { maximumFractionDigits: 8 });
}

// Units: factor to the base unit of each category
const UNITS = {
  'Length': [['mm', 0.001], ['cm', 0.01], ['m', 1], ['km', 1000], ['in', 0.0254], ['ft', 0.3048], ['yd', 0.9144], ['mile', 1609.344]],
  'Area': [['mm²', 1e-6], ['cm²', 1e-4], ['m²', 1], ['hectare', 1e4], ['in²', 0.00064516], ['ft²', 0.09290304], ['yd²', 0.83612736], ['acre', 4046.8564224], ['square (100 ft²)', 9.290304]],
  'Volume': [['cm³', 1e-6], ['litre', 0.001], ['m³', 1], ['in³', 1.6387064e-5], ['ft³', 0.028316846592], ['yd³', 0.764554857984], ['US gallon', 0.003785411784], ['imperial gallon', 0.00454609]],
  'Mass / weight': [['g', 0.001], ['kg', 1], ['tonne', 1000], ['lb', 0.45359237], ['US ton (2000 lb)', 907.18474], ['long ton (2240 lb)', 1016.0469088]],
  'Force': [['N', 1], ['kN', 1000], ['MN', 1e6], ['kgf', 9.80665], ['tonne-force', 9806.65], ['lbf', 4.4482216152605], ['kip', 4448.2216152605]],
  'Pressure / stress': [['Pa (N/m²)', 1], ['kPa (kN/m²)', 1000], ['MPa (N/mm²)', 1e6], ['bar', 1e5], ['kg/cm²', 98066.5], ['psi', 6894.757293168], ['ksi', 6894757.293168], ['psf (lb/ft²)', 47.880258980336], ['ksf', 47880.258980336], ['tonne/m²', 9806.65]],
  'Moment': [['N·mm', 0.001], ['N·m', 1], ['kN·m', 1000], ['lb·in', 0.1129848290276167], ['lb·ft', 1.3558179483314], ['kip·in', 112.9848290276167], ['kip·ft', 1355.8179483314], ['tonne·m', 9806.65]],
  'Line load': [['N/m', 1], ['kN/m', 1000], ['N/mm', 1000], ['lb/ft', 14.593902937206], ['kip/ft', 14593.902937206], ['tonne/m', 9806.65]],
  'Unit weight / density': [['kN/m³', 1000], ['N/m³', 1], ['kg/m³ (mass)', 9.80665], ['lb/ft³ (pcf)', 157.08746384], ['tonne/m³', 9806.65]],
  'Flow': [['L/s', 0.001], ['m³/s', 1], ['m³/h', 1 / 3600], ['L/min', 1 / 60000], ['US gpm', 6.30901964e-5], ['imperial gpm', 7.57681666667e-5], ['ft³/s (cfs)', 0.028316846592]],
  'Speed': [['m/s', 1], ['km/h', 1 / 3.6], ['mph', 0.44704], ['knot', 0.514444], ['ft/s', 0.3048]],
  'Temperature': [['°C', 0], ['°F', 0], ['K', 0]]
};
function convTemp(v, from, to) {
  const c = from === '°C' ? v : from === '°F' ? (v - 32) * 5 / 9 : v - 273.15;
  return to === '°C' ? c : to === '°F' ? c * 9 / 5 + 32 : c + 273.15;
}

const CALC_TABS = [['calc', 'Calculator'], ['units', 'Units'], ['rebar', 'Rebar'], ['concrete', 'Concrete'], ['blocks', 'Blocks'], ['roof', 'Roof & slopes'], ['shapes', 'Shapes']];
function calcState() { try { return JSON.parse(localStorage.getItem('girder.calc')) || {}; } catch (e) { return {}; } }
function calcSave(st) { try { localStorage.setItem('girder.calc', JSON.stringify(st)); } catch (e) { /* storage off */ } }
const ctile = (label, val, sub) => '<div class="ctile"><span>' + esc(label) + '</span><b>' + val + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>';
const cnum = (id, label, val, unit, extra) => '<label class="f"><span>' + esc(label) + (unit ? ' <em>(' + esc(unit) + ')</em>' : '') + '</span><input id="' + id + '" inputmode="decimal" value="' + esc(val == null ? '' : val) + '"' + (extra || '') + '></label>';
const csel = (id, label, opts, val) => '<label class="f"><span>' + esc(label) + '</span><select id="' + id + '">' + opts.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
// Detach handlers from the inputs about to be replaced: removing a focused box fires its change event
function cunbind() { document.querySelectorAll('#cbody input, #cbody select, #cbody textarea').forEach((el) => { el.oninput = null; el.onchange = null; el.onkeydown = null; }); }
const vnum = (id) => { const el = $('#' + id); if (!el) return NaN; try { return el.value.trim() === '' ? NaN : calcEval(el.value, true); } catch (e) { return NaN; } };

function viewCalculator(tab) {
  cunbind();
  tab = CALC_TABS.find((t) => t[0] === tab) ? tab : (calcState().tab || 'calc');
  const st = calcState(); st.tab = tab; calcSave(st);
  let h = '<h1>Engineering calculator</h1><div class="tabs">' + CALC_TABS.map(([k, l]) => '<a href="#/calc/' + k + '" class="' + (k === tab ? 'on' : '') + '">' + l + '</a>').join('') + '</div><div id="cbody"></div>';
  shell('calc', h);
  ({ calc: calcBasic, units: calcUnits, rebar: calcRebar, concrete: calcConcrete, blocks: calcBlocks, roof: calcRoof, shapes: calcShapes })[tab]();
}

// --- scientific calculator
function calcBasic() {
  cunbind();
  const st = calcState();
  const keys = [['sin(', 'cos(', 'tan(', '√(', '^'], ['asin(', 'acos(', 'atan(', 'π', '%'], ['7', '8', '9', '(', ')'], ['4', '5', '6', '×', '÷'], ['1', '2', '3', '+', '−'], ['0', '.', 'ans', '⌫', '=']];
  $('#cbody').innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,520px) minmax(0,1fr);align-items:start" id="cgrid"><div class="card">' +
    '<div class="row" style="justify-content:space-between;margin-bottom:8px"><div class="row"><button class="btn sm ' + (st.rad ? 'light' : 'sec') + '" id="cdeg">DEG</button><button class="btn sm ' + (st.rad ? 'sec' : 'light') + '" id="crad">RAD</button></div><button class="btn light sm" id="cclr">Clear</button></div>' +
    '<input id="cexp" class="cdisplay" autocomplete="off" placeholder="e.g. 0.85*27.6*230*450/1000" value="' + esc(st.exp || '') + '">' +
    '<div id="cres" class="cresult">' + (st.last != null ? '= ' + nice(st.last) : '&nbsp;') + '</div>' +
    '<div class="ckeys">' + keys.flat().map((k) => '<button class="ckey' + ('=⌫'.includes(k) ? (k === '=' ? ' eq' : ' del') : /[\d.π]/.test(k) && k.length === 1 ? ' dig' : '') + '" data-k="' + esc(k) + '">' + esc(k.length > 1 ? k.replace('(', '') : k) + '</button>').join('') + '</div>' +
    info('What you can type', 'Use the keys or type: + − × ÷ (or * /), ^ for powers, % (50% = 0.5), brackets, and sin cos tan asin acos atan sqrt cbrt abs ln log exp round. <b>pi</b> and <b>ans</b> (the last answer) work too. Angles are in degrees unless RAD is on. Press Enter or = to work it out. A number before a bracket multiplies, so 2(3+4) = 14.') +
    '</div><div class="card"><h2>History</h2><div id="chist"></div></div></div>';
  const ex = $('#cexp');
  const paintHist = () => {
    const H = calcState().hist || [];
    $('#chist').innerHTML = H.length ? '<table>' + H.map((x, i) => '<tr class="clk" data-h="' + i + '"><td>' + esc(x[0]) + '</td><td class="v">' + esc(nice(x[1])) + '</td></tr>').join('') + '</table><button class="btn light sm" id="chclr" style="margin-top:8px">Clear history</button>' : '<p class="muted">Your calculations appear here. Tap one to use it again.</p>';
    document.querySelectorAll('[data-h]').forEach((r) => { r.onclick = () => { ex.value = H[+r.dataset.h][0]; ex.focus(); }; });
    if ($('#chclr')) $('#chclr').onclick = () => { const S = calcState(); S.hist = []; calcSave(S); paintHist(); };
  };
  paintHist();
  const run = () => {
    const S = calcState();
    try {
      const v = calcEval(ex.value, !S.rad, S.last);
      $('#cres').innerHTML = '= ' + esc(nice(v)); $('#cres').classList.remove('err');
      S.last = v; S.exp = ex.value; S.hist = [[ex.value, v]].concat((S.hist || []).filter((x) => x[0] !== ex.value)).slice(0, 20); calcSave(S); paintHist();
    } catch (e) { $('#cres').textContent = e.message; $('#cres').classList.add('err'); }
  };
  const live = () => { const S = calcState(); try { const v = calcEval(ex.value, !S.rad, S.last); $('#cres').innerHTML = '<span class="muted">= ' + esc(nice(v)) + '</span>'; $('#cres').classList.remove('err'); } catch (e) { /* wait for more typing */ } S.exp = ex.value; calcSave(S); };
  ex.oninput = live;
  ex.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } };
  document.querySelectorAll('.ckey').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.k;
      if (k === '=') return run();
      if (k === '⌫') { ex.value = ex.value.slice(0, -1); return live(); }
      const ins = { 'sin(': 'sin(', 'cos(': 'cos(', 'tan(': 'tan(', 'asin(': 'asin(', 'acos(': 'acos(', 'atan(': 'atan(', '√(': '√(', '×': '×', '÷': '÷', '−': '−' }[k] || k;
      const p = ex.selectionStart == null ? ex.value.length : ex.selectionStart, q = ex.selectionEnd == null ? p : ex.selectionEnd;
      ex.value = ex.value.slice(0, p) + ins + ex.value.slice(q);
      const np = p + ins.length; try { ex.setSelectionRange(np, np); } catch (e) { /* ignore */ }
      live();
    };
  });
  $('#cclr').onclick = () => { ex.value = ''; $('#cres').innerHTML = '&nbsp;'; const S = calcState(); S.exp = ''; calcSave(S); ex.focus(); };
  $('#cdeg').onclick = () => { const S = calcState(); S.rad = false; calcSave(S); calcBasic(); };
  $('#crad').onclick = () => { const S = calcState(); S.rad = true; calcSave(S); calcBasic(); };
}

// --- unit converter
const DIMS = ['Length', 'Width', 'Thickness', 'Depth', 'Height', 'Diameter', 'Span', 'Spacing', 'Cover', 'Distance'];
const CONV_CATS = DIMS.concat(Object.keys(UNITS).filter((k) => k !== 'Length'));
const unitsOf = (cat) => UNITS[DIMS.includes(cat) ? 'Length' : cat];
const UDEF = { Length: ['ft', 'm'], Width: ['in', 'mm'], Thickness: ['in', 'mm'], Depth: ['in', 'mm'], Height: ['ft', 'm'], Diameter: ['in', 'mm'], Span: ['ft', 'm'], Spacing: ['in', 'mm'], Cover: ['in', 'mm'], Distance: ['mile', 'km'],
  Area: ['ft²', 'm²'], Volume: ['yd³', 'm³'], 'Mass / weight': ['lb', 'kg'], Force: ['kip', 'kN'], 'Pressure / stress': ['psi', 'MPa (N/mm²)'], Moment: ['kip·ft', 'kN·m'],
  'Line load': ['lb/ft', 'kN/m'], 'Unit weight / density': ['lb/ft³ (pcf)', 'kN/m³'], Flow: ['US gpm', 'L/s'], Speed: ['mph', 'km/h'], Temperature: ['°F', '°C'] };
function calcUnits() {
  cunbind();
  const st = calcState(), cat = CONV_CATS.includes(st.ucat) ? st.ucat : 'Area';
  const U = unitsOf(cat), names = U.map((u) => u[0]), d = UDEF[cat] || [names[0], names[1]];
  const from = names.includes(st.ufrom) ? st.ufrom : d[0], to = names.includes(st.uto) ? st.uto : d[1];
  const sizes = (cat === 'Area' || cat === 'Volume') && st.umode !== 'value';
  const L = UNITS.Length.map((u) => [u[0], u[0]]);
  const dimRow = (id, label, defV, defU) => '<div class="udim">' + cnum(id, label, (st.dims || {})[id] ?? defV, '') + csel(id + 'u', 'Unit', L, (st.dims || {})[id + 'u'] || defU) + '</div>';
  let h = '<div class="card" style="max-width:640px">' + csel('ucat', 'What to convert', CONV_CATS.map((k) => [k, k]), cat);
  if (cat === 'Area' || cat === 'Volume') h += '<div class="row" style="margin-bottom:10px"><button class="btn sm ' + (sizes ? 'sec' : 'light') + '" id="umsize">Work it out from sizes</button><button class="btn sm ' + (sizes ? 'light' : 'sec') + '" id="umval">I already have the ' + cat.toLowerCase() + '</button></div>';
  if (sizes) {
    h += dimRow('dl', 'Length', 20, 'ft') + dimRow('dw', 'Width', 12, 'ft') + (cat === 'Volume' ? dimRow('dd', 'Thickness / depth', 4, 'in') : '') +
      cnum('dn', 'How many', (st.dims || {}).dn ?? 1, '') + csel('uto', 'Answer in', names.map((n) => [n, n]), to);
  } else {
    h += cnum('uval', 'Value', st.uval == null ? 1 : st.uval, '') +
      '<div class="uconv">' + csel('ufrom', 'From', names.map((n) => [n, n]), from) + '<button class="btn sec" id="uswap" title="Swap From and To">⇅ Swap</button>' + csel('uto', 'To', names.map((n) => [n, n]), to) + '</div>';
  }
  h += '<div id="uout"></div>' + info('Notes', 'For area and volume, type each size in the unit you have it in — they can be different, for example a slab 20 ft long, 12 ft wide and 4 in thick. Width, thickness, depth, height, diameter, span, spacing and cover are all lengths. Force and weight units use standard gravity (9.80665 m/s²). Any box takes a sum, for example 12+6.') + '</div>';
  $('#cbody').innerHTML = h;
  const lenF = (u) => UNITS.Length.find((x) => x[0] === u)[1];
  const paint = () => {
    const S = calcState(); S.ucat = $('#ucat').value; S.uto = $('#uto').value;
    const Ux = unitsOf(S.ucat), t = Ux.find((u) => u[0] === S.uto) || Ux[0];
    let base, lead, conv;
    if (sizes) {
      S.dims = Object.assign(S.dims || {}, { dl: $('#dl').value, dlu: $('#dlu').value, dw: $('#dw').value, dwu: $('#dwu').value, dn: $('#dn').value });
      if ($('#dd')) Object.assign(S.dims, { dd: $('#dd').value, ddu: $('#ddu').value });
      const l = vnum('dl') * lenF($('#dlu').value), w = vnum('dw') * lenF($('#dwu').value), n = isFinite(vnum('dn')) ? vnum('dn') : 1;
      const dd = $('#dd') ? vnum('dd') * lenF($('#ddu').value) : 1;
      base = l * w * dd * n; // m² or m³
      const sz = $('#dl').value + ' ' + $('#dlu').value + ' × ' + $('#dw').value + ' ' + $('#dwu').value + ($('#dd') ? ' × ' + $('#dd').value + ' ' + $('#ddu').value : '') + (n !== 1 ? ' × ' + nice(n) : '');
      lead = sz + ' =';
      conv = (u) => base / u[1];
    } else {
      S.ufrom = $('#ufrom').value; S.uval = $('#uval').value;
      const v = vnum('uval'), f = Ux.find((u) => u[0] === S.ufrom);
      base = v; lead = nice(v, 8) + ' ' + S.ufrom + ' =';
      conv = (u) => S.ucat === 'Temperature' ? convTemp(v, S.ufrom, u[0]) : v * f[1] / u[1];
    }
    calcSave(S);
    if (!isFinite(base)) { $('#uout').innerHTML = '<p class="muted">' + (sizes ? 'Enter the sizes.' : 'Enter a value.') + '</p>'; return; }
    const others = Ux.filter((u) => u[0] !== S.uto && (sizes || u[0] !== S.ufrom)).map((u) => '<tr><td class="v">' + esc(nice(conv(u), 6)) + '</td><td>' + esc(u[0]) + '</td></tr>').join('');
    $('#uout').innerHTML = '<div class="uans"><span>' + esc(S.ucat) + '</span><div>' + esc(lead) + '</div><b>' + esc(nice(conv(t), 6)) + ' ' + esc(S.uto) + '</b></div>' +
      (others ? '<details class="info"><summary>Show it in the other units</summary><div><table>' + others + '</table></div></details>' : '');
  };
  $('#ucat').onchange = () => { const S = calcState(); const was = unitsOf(S.ucat || ''); S.ucat = $('#ucat').value; if (unitsOf(S.ucat) !== was) { S.ufrom = ''; S.uto = ''; } else { const dd = UDEF[S.ucat]; if (dd) { S.ufrom = dd[0]; S.uto = dd[1]; } } calcSave(S); calcUnits(); };
  if ($('#umsize')) { $('#umsize').onclick = () => { const S = calcState(); S.umode = 'sizes'; S.ufrom = ''; calcSave(S); calcUnits(); }; $('#umval').onclick = () => { const S = calcState(); S.umode = 'value'; calcSave(S); calcUnits(); }; }
  if ($('#uswap')) $('#uswap').onclick = () => { const a = $('#ufrom').value; $('#ufrom').value = $('#uto').value; $('#uto').value = a; paint(); };
  document.querySelectorAll('#cbody input, #cbody select:not(#ucat)').forEach((el) => { el.oninput = paint; el.onchange = paint; });
  paint();
}

// --- rebar
function calcRebar() {
  cunbind();
  const st = calcState().rb || {}, sys = st.sys || DB.settings.bars || 'metric';
  const bars = E.BARS[sys === 'imperial' ? 'imperial' : 'metric'];
  $('#cbody').innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,420px) minmax(0,1fr);align-items:start"><div class="card">' +
    csel('rsys', 'Bar sizes', [['metric', 'Metric'], ['imperial', 'Imperial (#)']], sys) +
    '<h3>Bars</h3><div class="fg">' + csel('rbar', 'Bar size', bars.map((b) => [b.id, b.label]), st.bar || bars[2].id) + cnum('rn', 'Number of bars', st.n ?? 4, '') + cnum('rlen', 'Length of each bar', st.len ?? 6, 'm') + '</div>' +
    '<h3>Or bars at a spacing</h3><div class="fg">' + cnum('rs', 'Spacing', st.s ?? 200, 'mm c/c') + cnum('rw', 'Width covered', st.w ?? 1, 'm') + '</div>' +
    '<h3>Area needed</h3><div class="fg">' + cnum('rreq', 'Steel area needed', st.req ?? '', 'mm²') + '</div>' +
    '</div><div id="rout"></div></div>';
  const paint = () => {
    const S = calcState(); S.rb = { sys: $('#rsys').value, bar: $('#rbar').value, n: $('#rn').value, len: $('#rlen').value, s: $('#rs').value, w: $('#rw').value, req: $('#rreq').value }; calcSave(S);
    const B = E.bar($('#rbar').value), n = vnum('rn'), L = vnum('rlen'), s = vnum('rs'), w = vnum('rw'), req = vnum('rreq');
    const kgm = B.a * 0.00785;
    let o = '<div class="card"><h2>' + esc(B.label) + ' bar</h2><div class="ctiles">' + ctile('Area of one bar', nice(B.a, 4) + ' mm²') + ctile('Weight', nice(kgm, 4) + ' kg/m', nice(kgm / 1.48816, 4) + ' lb/ft') + ctile('Diameter', nice(B.d, 3) + ' mm') + '</div>';
    if (isFinite(n)) o += '<h3>' + nice(n) + ' bars</h3><div class="ctiles">' + ctile('Total area', nice(n * B.a, 5) + ' mm²') + (isFinite(L) ? ctile('Total length', nice(n * L, 5) + ' m') + ctile('Total weight', nice(n * L * kgm, 5) + ' kg', nice(n * L * kgm / 1000, 4) + ' tonnes') : '') + '</div>';
    if (isFinite(s) && s > 0) { const per = 1000 * B.a / s; o += '<h3>At ' + nice(s) + ' mm spacing</h3><div class="ctiles">' + ctile('Steel area', nice(per, 5) + ' mm²/m') + (isFinite(w) ? ctile('Bars across ' + nice(w) + ' m', nice(Math.floor(w * 1000 / s) + 1) + ' bars') : '') + ctile('Weight', nice(kgm * 1000 / s, 4) + ' kg/m²', 'one layer, one direction') + '</div>'; }
    if (isFinite(req) && req > 0) {
      o += '<h3>For ' + nice(req) + ' mm² needed</h3><table><tr><th>Bar</th><th>Number of bars</th><th>Or spacing for this area per metre</th></tr>' + bars.map((b) => '<tr><td>' + esc(b.label) + '</td><td>' + Math.ceil(req / b.a) + ' (' + nice(Math.ceil(req / b.a) * b.a, 5) + ' mm²)</td><td>' + (Math.floor(1000 * b.a / req / 25) * 25 >= 75 ? Math.floor(1000 * b.a / req / 25) * 25 + ' mm c/c' : '—') + '</td></tr>').join('') + '</table>';
    }
    $('#rout').innerHTML = o + '</div>';
  };
  $('#rsys').onchange = () => { const S = calcState(); S.rb = Object.assign(S.rb || {}, { sys: $('#rsys').value, bar: '' }); calcSave(S); calcRebar(); };
  ['rbar', 'rn', 'rlen', 'rs', 'rw', 'rreq'].forEach((id) => { $('#' + id).oninput = paint; $('#' + id).onchange = paint; });
  paint();
}

// --- concrete volumes
const MIXES = [['1:1.5:3', '1 : 1.5 : 3 (about 25 MPa, structural)', 400, 0.42, 0.84], ['1:2:4', '1 : 2 : 4 (about 20 MPa, general)', 320, 0.45, 0.90], ['1:3:6', '1 : 3 : 6 (blinding, mass concrete)', 220, 0.47, 0.94]];
function calcConcrete() {
  cunbind();
  const st = calcState().cc || {};
  const shape = st.shape || 'rect';
  $('#cbody').innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,420px) minmax(0,1fr);align-items:start"><div class="card">' +
    csel('cshape', 'Shape', [['rect', 'Slab, beam, wall, footing (rectangular)'], ['cyl', 'Round column or pile'], ['stair', 'Stair flight (waist slab and steps)']], shape) +
    '<div class="fg">' + (shape === 'rect' ? cnum('cl', 'Length', st.l ?? 5, 'm') + cnum('cw', 'Width', st.w ?? 0.23, 'm') + cnum('cd', 'Depth / thickness', st.d ?? 0.45, 'm')
      : shape === 'cyl' ? cnum('cdia', 'Diameter', st.dia ?? 0.3, 'm') + cnum('ch', 'Height', st.h ?? 3, 'm')
        : cnum('cgo', 'Going (tread)', st.go ?? 0.275, 'm') + cnum('cri', 'Rise', st.ri ?? 0.175, 'm') + cnum('cns', 'Number of steps', st.ns ?? 10, '') + cnum('cwd', 'Stair width', st.wd ?? 1.2, 'm') + cnum('cwt', 'Waist thickness', st.wt ?? 0.15, 'm')) +
    cnum('cn', 'How many', st.n ?? 1, '') + cnum('cwaste', 'Waste allowance', st.waste ?? 5, '%') + '</div>' +
    csel('cmix', 'Site-mixed proportions (for the materials estimate)', MIXES.map((m) => [m[0], m[1]]), st.mix || '1:2:4') +
    csel('cbag', 'Cement bag size', [['42.5', '42.5 kg'], ['50', '50 kg'], ['43.1', '94 lb (US)']], st.bag || '42.5') +
    '</div><div id="cout"></div></div>';
  const paint = () => {
    const g = (id) => ($('#' + id) ? $('#' + id).value : undefined);
    const S = calcState(); S.cc = { shape, l: g('cl'), w: g('cw'), d: g('cd'), dia: g('cdia'), h: g('ch'), go: g('cgo'), ri: g('cri'), ns: g('cns'), wd: g('cwd'), wt: g('cwt'), n: g('cn'), waste: g('cwaste'), mix: g('cmix'), bag: g('cbag') }; calcSave(S);
    let V;
    if (shape === 'rect') V = vnum('cl') * vnum('cw') * vnum('cd');
    else if (shape === 'cyl') V = Math.PI * Math.pow(vnum('cdia'), 2) / 4 * vnum('ch');
    else { const go = vnum('cgo'), ri = vnum('cri'), n = vnum('cns'), wd = vnum('cwd'), wt = vnum('cwt'); const slope = Math.hypot(go, ri) * n; V = (slope * wt + n * go * ri / 2) * wd; }
    const n = vnum('cn'), waste = vnum('cwaste') || 0;
    const net = V * (isFinite(n) ? n : 1), tot = net * (1 + waste / 100);
    if (!isFinite(net)) { $('#cout').innerHTML = '<div class="card muted">Enter the sizes.</div>'; return; }
    const M = MIXES.find((m) => m[0] === g('cmix')) || MIXES[1], bag = parseFloat(g('cbag')) || 42.5;
    const cem = tot * M[2];
    $('#cout').innerHTML = '<div class="card"><h2>Volume</h2><div class="ctiles">' + ctile('Net volume', nice(net, 4) + ' m³') + ctile('Order (with ' + nice(waste) + '% waste)', nice(tot, 4) + ' m³', nice(tot / 0.764554857984, 4) + ' yd³') + ctile('Weight of concrete', nice(tot * 2.4, 4) + ' tonnes', 'at 2.4 t/m³') + '</div>' +
      '<h3>Site-mixed materials (approximate)</h3><div class="ctiles">' + ctile('Cement', nice(Math.ceil(cem / bag)) + ' bags', nice(cem, 4) + ' kg') + ctile('Sand', nice(tot * M[3], 3) + ' m³') + ctile('Stone', nice(tot * M[4], 3) + ' m³') + '</div>' +
      info('About the materials estimate', 'Typical quantities for a cubic metre of site-mixed concrete at these proportions, for budgeting only. Actual amounts depend on the aggregates, water and the mix design; ready-mixed concrete is ordered by the cubic metre.') + '</div>';
  };
  $('#cshape').onchange = () => { const S = calcState(); S.cc = Object.assign(S.cc || {}, { shape: $('#cshape').value }); calcSave(S); calcConcrete(); };
  document.querySelectorAll('#cbody input, #cbody select:not(#cshape)').forEach((el) => { el.oninput = paint; el.onchange = paint; });
  paint();
}

// --- blocks
function calcBlocks() {
  cunbind();
  const st = calcState().bk || {};
  $('#cbody').innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,420px) minmax(0,1fr);align-items:start"><div class="card">' +
    '<h3>Wall</h3><div class="fg">' + cnum('bl', 'Total wall length', st.l ?? 20, 'm') + cnum('bh', 'Wall height', st.h ?? 3, 'm') + '</div>' +
    '<h3>Openings</h3><div class="fg">' + cnum('bdn', 'Doors', st.dn ?? 2, 'no.') + cnum('bda', 'Door size (w × h)', st.da ?? '0.9*2.1', 'm²') + cnum('bwn', 'Windows', st.wn ?? 4, 'no.') + cnum('bwa', 'Window size (w × h)', st.wa ?? '1.2*1.2', 'm²') + '</div>' +
    '<h3>Block</h3><div class="fg">' + csel('bsz', 'Block face size', [['400x200', '400 × 200 mm (16 × 8 in)'], ['450x225', '450 × 225 mm']], st.sz || '400x200') + csel('bt', 'Thickness', [['100', '100 mm (4 in)'], ['150', '150 mm (6 in)'], ['200', '200 mm (8 in)']], st.t || '150') + cnum('bj', 'Mortar joint', st.j ?? 10, 'mm') + cnum('bw', 'Breakage allowance', st.w ?? 5, '%') + cnum('bcell', 'Grouted cell spacing (0 = none)', st.cell ?? 600, 'mm') + '</div>' +
    '</div><div id="bout"></div></div>';
  const paint = () => {
    const g = (id) => $('#' + id).value;
    const S = calcState(); S.bk = { l: g('bl'), h: g('bh'), dn: g('bdn'), da: g('bda'), wn: g('bwn'), wa: g('bwa'), sz: g('bsz'), t: g('bt'), j: g('bj'), w: g('bw'), cell: g('bcell') }; calcSave(S);
    const gross = vnum('bl') * vnum('bh'), open = (vnum('bdn') || 0) * (vnum('bda') || 0) + (vnum('bwn') || 0) * (vnum('bwa') || 0);
    const area = gross - open;
    if (!isFinite(area) || area <= 0) { $('#bout').innerHTML = '<div class="card muted">Enter the wall size.</div>'; return; }
    const [bL, bH] = g('bsz').split('x').map(Number), j = vnum('bj') || 0, t = +g('bt');
    const per = 1 / ((bL + j) / 1000 * (bH + j) / 1000);
    const n = area * per, nw = Math.ceil(n * (1 + (vnum('bw') || 0) / 100));
    const mortar = area * (t / 1000) * ((bL + j) * (bH + j) - bL * bH) / ((bL + j) * (bH + j));
    const cell = vnum('bcell');
    const grout = cell > 0 ? area * (1000 / cell) * (t === 100 ? 0.004 : t === 150 ? 0.0085 : 0.013) : 0;
    $('#bout').innerHTML = '<div class="card"><h2>Blocks</h2><div class="ctiles">' + ctile('Wall area', nice(area, 4) + ' m²', 'after ' + nice(open, 3) + ' m² of openings') + ctile('Blocks per m²', nice(per, 3)) + ctile('Blocks to order', nice(nw), nice(n, 4) + ' net + breakage') + '</div>' +
      '<h3>Mortar and grout (approximate)</h3><div class="ctiles">' + ctile('Joint mortar', nice(mortar, 3) + ' m³') + (grout ? ctile('Core-fill grout', nice(grout, 3) + ' m³', 'cells at ' + nice(cell) + ' mm') : '') + '</div>' +
      info('About these figures', 'Blocks per m² come from the block face plus one mortar joint each way. Mortar is the volume of the joints only, with no allowance for waste or for mortar dropped into cells. Grout assumes one core filled for the full height at each grouted cell, with typical core sizes for hollow concrete blocks; check against the blocks supplied.') + '</div>';
  };
  document.querySelectorAll('#cbody input, #cbody select').forEach((el) => { el.oninput = paint; el.onchange = paint; });
  paint();
}

// --- roof and slopes
function calcRoof() {
  cunbind();
  const st = calcState().rf || {};
  $('#cbody').innerHTML = '<div class="grid g2" style="align-items:start"><div class="card"><h2>Roof</h2><div class="fg">' +
    csel('rft', 'Roof type', [['gable', 'Gable (two slopes)'], ['mono', 'Lean-to (one slope)']], st.t || 'gable') +
    cnum('rfs', 'Building span (wall to wall)', st.s ?? 7.2, 'm') + cnum('rfp', 'Pitch', st.p ?? 18, '°') + cnum('rfo', 'Eaves overhang', st.o ?? 0.6, 'm') + cnum('rfl', 'Building length', st.l ?? 20, 'm') + cnum('rfg', 'Gable overhang each end', st.g ?? 0.3, 'm') + '</div><div id="rfout"></div></div>' +
    '<div class="card"><h2>Slope converter</h2><p class="muted">Enter any one; the others follow.</p><div class="fg">' + cnum('sdeg', 'Angle', st.deg ?? '', '°') + cnum('spct', 'Gradient', st.pct ?? '', '%') + cnum('s1n', 'Fall 1 in', st.n ?? '', '') + cnum('srise', 'Rise per 12 (roofing pitch)', st.r12 ?? '', 'in 12') + '</div>' +
    '<h3>Fall over a distance</h3><div class="fg">' + cnum('sdist', 'Distance', st.dist ?? 10, 'm') + '</div><div id="sout"></div></div></div>';
  const paintRoof = () => {
    const S = calcState(); S.rf = Object.assign(S.rf || {}, { t: $('#rft').value, s: $('#rfs').value, p: $('#rfp').value, o: $('#rfo').value, l: $('#rfl').value, g: $('#rfg').value }); calcSave(S);
    const span = vnum('rfs'), p = vnum('rfp') * Math.PI / 180, o = vnum('rfo') || 0, L = vnum('rfl'), gO = vnum('rfg') || 0, gable = $('#rft').value === 'gable';
    const run = gable ? span / 2 : span, rise = run * Math.tan(p), raf = run / Math.cos(p), rafO = (run + o) / Math.cos(p);
    const plan = (span + 2 * o * (gable ? 1 : 0.5) + (gable ? 0 : o)) * (L + 2 * gO);
    const slopeArea = (gable ? 2 : 1) * rafO * (L + 2 * gO);
    $('#rfout').innerHTML = isFinite(raf) ? '<div class="ctiles">' + ctile('Rise to ridge', nice(rise, 4) + ' m') + ctile('Rafter (wall to ridge)', nice(raf, 4) + ' m') + ctile('Rafter with overhang', nice(rafO, 4) + ' m') + (isFinite(L) ? ctile('Roof plan area', nice(plan, 4) + ' m²') + ctile('Sheeting area (on slope)', nice(slopeArea, 4) + ' m²', 'before laps') : '') + '</div>' : '';
  };
  const conv = (src) => {
    let a;
    if (src === 'sdeg') a = vnum('sdeg') * Math.PI / 180;
    else if (src === 'spct') a = Math.atan(vnum('spct') / 100);
    else if (src === 's1n') a = Math.atan(1 / vnum('s1n'));
    else if (src === 'srise') a = Math.atan(vnum('srise') / 12);
    if (src) {
      if (!isFinite(a)) return;
      if (src !== 'sdeg') $('#sdeg').value = nice(a * 180 / Math.PI, 5).replace(/,/g, '');
      if (src !== 'spct') $('#spct').value = nice(Math.tan(a) * 100, 5).replace(/,/g, '');
      if (src !== 's1n') $('#s1n').value = Math.tan(a) ? nice(1 / Math.tan(a), 5).replace(/,/g, '') : '';
      if (src !== 'srise') $('#srise').value = nice(Math.tan(a) * 12, 4).replace(/,/g, '');
    }
    const S = calcState(); S.rf = Object.assign(S.rf || {}, { deg: $('#sdeg').value, pct: $('#spct').value, n: $('#s1n').value, r12: $('#srise').value, dist: $('#sdist').value }); calcSave(S);
    const ang = vnum('sdeg') * Math.PI / 180, d = vnum('sdist');
    $('#sout').innerHTML = isFinite(ang) && isFinite(d) ? '<div class="ctiles">' + ctile('Fall over ' + nice(d) + ' m', nice(d * Math.tan(ang) * 1000, 4) + ' mm') + ctile('Sloping length', nice(d / Math.cos(ang), 5) + ' m') + '</div>' : '';
  };
  ['rft', 'rfs', 'rfp', 'rfo', 'rfl', 'rfg'].forEach((id) => { $('#' + id).oninput = paintRoof; $('#' + id).onchange = paintRoof; });
  ['sdeg', 'spct', 's1n', 'srise'].forEach((id) => { $('#' + id).oninput = () => conv(id); });
  $('#sdist').oninput = () => conv(null);
  paintRoof(); conv(null);
}

// --- shapes
const SHAPES2 = {
  rect: ['Rectangle', [['a', 'Length'], ['b', 'Width']], (v) => ({ Area: v.a * v.b, Perimeter: 2 * (v.a + v.b), Diagonal: Math.hypot(v.a, v.b) })],
  circle: ['Circle', [['d', 'Diameter']], (v) => ({ Area: Math.PI * v.d * v.d / 4, Circumference: Math.PI * v.d })],
  tri: ['Triangle (three sides)', [['a', 'Side a'], ['b', 'Side b'], ['c', 'Side c']], (v) => { const s = (v.a + v.b + v.c) / 2; const A = Math.sqrt(s * (s - v.a) * (s - v.b) * (s - v.c)); return { Area: A, Perimeter: v.a + v.b + v.c }; }],
  right: ['Right-angled triangle', [['a', 'Side a'], ['b', 'Side b']], (v) => ({ Hypotenuse: Math.hypot(v.a, v.b), Area: v.a * v.b / 2, 'Angle opposite a (°)': Math.atan(v.a / v.b) * 180 / Math.PI })],
  trap: ['Trapezium', [['a', 'Parallel side a'], ['b', 'Parallel side b'], ['h', 'Height between them']], (v) => ({ Area: (v.a + v.b) / 2 * v.h })],
  ring: ['Ring / pipe section', [['D', 'Outside diameter'], ['d', 'Inside diameter']], (v) => ({ Area: Math.PI * (v.D * v.D - v.d * v.d) / 4, 'Wall thickness': (v.D - v.d) / 2 })],
  arc: ['Circular segment (arch)', [['c', 'Chord (span)'], ['h', 'Rise']], (v) => { const r = (v.c * v.c / 4 + v.h * v.h) / (2 * v.h), th = 2 * Math.asin(v.c / (2 * r)); return { Radius: r, 'Arc length': r * th, Area: r * r * (th - Math.sin(th)) / 2 }; }],
  sphere: ['Cone and sphere (volume)', [['d', 'Diameter'], ['h', 'Cone height']], (v) => ({ 'Sphere volume': Math.PI * Math.pow(v.d, 3) / 6, 'Cone volume': Math.PI * v.d * v.d / 4 * v.h / 3 })]
};
function calcShapes() {
  cunbind();
  const st = calcState().sh || {}, k = SHAPES2[st.k] ? st.k : 'rect', S2 = SHAPES2[k];
  $('#cbody').innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,420px) minmax(0,1fr);align-items:start"><div class="card">' + csel('shk', 'Shape', Object.entries(SHAPES2).map(([kk, v]) => [kk, v[0]]), k) +
    '<div class="fg">' + S2[1].map(([id, l]) => cnum('sh_' + id, l, (st.v || {})[id] ?? '', 'any one unit')).join('') + '</div>' + info('Units', 'Use the same unit for every length (all metres, or all millimetres). Areas come out in that unit squared and volumes in that unit cubed.') + '</div><div id="shout"></div></div>';
  const paint = () => {
    const v = {}, raw = {}; S2[1].forEach(([id]) => { v[id] = vnum('sh_' + id); raw[id] = $('#sh_' + id).value; });
    const S = calcState(); S.sh = { k, v: raw }; calcSave(S);
    if (Object.values(v).some((x) => !isFinite(x))) { $('#shout').innerHTML = '<div class="card muted">Enter the dimensions.</div>'; return; }
    const out = S2[2](v);
    $('#shout').innerHTML = '<div class="card"><h2>' + esc(S2[0]) + '</h2><div class="ctiles">' + Object.entries(out).map(([l, x]) => ctile(l, isFinite(x) ? nice(x, 6) : 'not possible')).join('') + '</div></div>';
  };
  $('#shk').onchange = () => { const S = calcState(); S.sh = { k: $('#shk').value, v: {} }; calcSave(S); calcShapes(); };
  document.querySelectorAll('#cbody input').forEach((el) => { el.oninput = paint; });
  paint();
}
