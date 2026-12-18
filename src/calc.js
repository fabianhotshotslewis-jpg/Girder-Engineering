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

const CALC_TABS = [['calc', 'Calculator'], ['units', 'Units'], ['table', 'Imperial ↔ metric'], ['rebar', 'Rebar'], ['concrete', 'Concrete'], ['blocks', 'Blocks'], ['roof', 'Roof & slopes'], ['shapes', 'Shapes']];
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
  let h = '<h1>' + (tab === 'units' || tab === 'table' ? 'Conversions' : 'Calculators') + '</h1><div class="tabs">' + CALC_TABS.map(([k, l]) => '<a href="#/calc/' + k + '" class="' + (k === tab ? 'on' : '') + '">' + l + '</a>').join('') + '</div><div id="cbody"></div>';
  shell(tab === 'units' || tab === 'table' ? 'conv' : 'calc', h);
  ({ calc: calcBasic, units: calcUnits, table: calcTable, rebar: calcRebar, concrete: calcConcrete, blocks: calcBlocks, roof: calcRoof, shapes: calcShapes })[tab]();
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

// --- imperial / metric reference tables
const r2 = (x, d) => Number(x.toFixed(d === undefined ? 2 : d)).toLocaleString('en-US', { maximumFractionDigits: d === undefined ? 2 : d });
function convTables() {
  const T = [];
  T.push(['Basic factors', ['Imperial', 'Metric'], [
    ['1 inch', '25.4 mm'], ['1 foot', '304.8 mm = 0.3048 m'], ['1 yard', '0.9144 m'], ['1 mile', '1.609 km'],
    ['1 ft²', '0.0929 m²'], ['1 yd²', '0.8361 m²'], ['1 acre', '4,047 m² = 0.405 ha'], ['1 square (roofing, 100 ft²)', '9.29 m²'],
    ['1 ft³', '0.02832 m³'], ['1 yd³ (cubic yard)', '0.7646 m³'], ['1 US gallon', '3.785 litres'], ['1 imperial gallon', '4.546 litres'],
    ['1 lb', '0.4536 kg'], ['1 US ton (2,000 lb)', '907.2 kg'], ['1 long ton (2,240 lb)', '1,016 kg'],
    ['1 lbf', '4.448 N'], ['1 kip (1,000 lbf)', '4.448 kN'], ['1 psi', '6.895 kPa'], ['1,000 psi', '6.895 MPa'], ['1 psf (lb/ft²)', '47.88 Pa'],
    ['1 pcf (lb/ft³)', '0.1571 kN/m³'], ['1 lb/ft', '14.59 N/m'], ['1 kip·ft', '1.356 kN·m'], ['1 mph', '1.609 km/h = 0.447 m/s'], ['°F', '(°F − 32) × 5/9 = °C']]]);
  T.push(['Metric to imperial', ['Metric', 'Imperial'], [
    ['1 mm', '0.03937 in'], ['1 m', '3.281 ft = 39.37 in'], ['1 km', '0.6214 mile'], ['1 m²', '10.76 ft²'], ['1 hectare', '2.471 acres'],
    ['1 m³', '35.31 ft³ = 1.308 yd³'], ['1 litre', '0.2642 US gal'], ['1 kg', '2.205 lb'], ['1 tonne', '2,205 lb = 1.102 US tons'],
    ['1 kN', '224.8 lbf = 0.2248 kip'], ['1 MPa', '145 psi'], ['1 kPa', '20.89 psf'], ['1 kN/m', '68.52 lb/ft'], ['1 kN/m³', '6.366 pcf'], ['1 kN·m', '0.7376 kip·ft']]]);
  T.push(['Inch fractions', ['Inches', 'mm'], ['1/16', '1/8', '3/16', '1/4', '5/16', '3/8', '7/16', '1/2', '5/8', '3/4', '7/8', '1', '1 1/4', '1 1/2', '2', '3', '4', '6', '8', '10', '12'].map((f) => {
    const v = f.split(' ').reduce((a, x) => a + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : +x), 0); return [f + ' in', r2(v * 25.4, 1) + ' mm']; })]);
  T.push(['Feet to metres', ['Feet', 'Metres'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 24, 30, 40, 50, 100].map((f) => [f + ' ft', r2(f * 0.3048, 3) + ' m'])]);
  T.push(['Metres to feet and inches', ['Metres', 'Feet and inches'], [0.5, 1, 1.2, 1.5, 2, 2.4, 2.5, 3, 3.6, 4, 4.5, 5, 6, 7, 7.2, 8, 9, 10, 12, 15].map((m) => { const ti = m / 0.0254; let ft = Math.floor(ti / 12), inch = Math.round((ti - ft * 12) * 4) / 4; if (inch >= 12) { ft++; inch -= 12; } return [m + ' m', ft + ' ft ' + inch + ' in']; })]);
  T.push(['Square feet to square metres', ['ft²', 'm²'], [10, 25, 50, 100, 200, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 10000].map((a) => [a.toLocaleString() + ' ft²', r2(a * 0.09290304, 2) + ' m²'])]);
  T.push(['Cubic yards to cubic metres (concrete, sand, marl)', ['yd³', 'm³'], [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((y) => [y + ' yd³', r2(y * 0.764554857984, 3) + ' m³'])]);
  T.push(['Concrete strength', ['psi', 'MPa (cylinder)'], [2500, 3000, 3500, 4000, 4500, 5000, 6000].map((p) => [p.toLocaleString() + ' psi', r2(p * 0.006894757, 1) + ' MPa'])]);
  T.push(['Reinforcing bars', ['US bar', 'Diameter, area, weight'], [['#3', 9.5, 71, 0.560], ['#4', 12.7, 129, 0.994], ['#5', 15.9, 199, 1.552], ['#6', 19.1, 284, 2.235], ['#7', 22.2, 387, 3.042], ['#8', 25.4, 510, 3.973], ['#9', 28.7, 645, 5.060]].map((b) => [b[0] + ' (' + b[1] + ' mm, about ' + Math.round(b[1] / 2) * 2 + ' mm metric)', b[2] + ' mm² · ' + b[3] + ' kg/m · ' + r2(b[3] / 1.48816, 3) + ' lb/ft'])]);
  T.push(['Metric bars', ['Bar', 'Area and weight'], [10, 12, 16, 20, 25, 32].map((d) => { const a = Math.PI * d * d / 4; return [d + ' mm', r2(a, 0) + ' mm² · ' + r2(a * 0.00785, 3) + ' kg/m · nearest US: ' + ({ 10: '#3', 12: '#4', 16: '#5', 20: '#6', 25: '#8', 32: '#10' }[d])]; })]);
  T.push(['Lumber (nominal and actual size)', ['Nominal', 'Actual (dressed)'], [['1 × 4', '¾ × 3½ in', '19 × 89 mm'], ['1 × 6', '¾ × 5½ in', '19 × 140 mm'], ['1 × 8', '¾ × 7¼ in', '19 × 184 mm'], ['2 × 3', '1½ × 2½ in', '38 × 64 mm'], ['2 × 4', '1½ × 3½ in', '38 × 89 mm'], ['2 × 6', '1½ × 5½ in', '38 × 140 mm'], ['2 × 8', '1½ × 7¼ in', '38 × 184 mm'], ['2 × 10', '1½ × 9¼ in', '38 × 235 mm'], ['2 × 12', '1½ × 11¼ in', '38 × 286 mm'], ['4 × 4', '3½ × 3½ in', '89 × 89 mm']].map((x) => [x[0] + ' in', x[1] + ' = ' + x[2]]).concat([12, 14, 16, 20].map((f) => [f + ' ft length', r2(f * 0.3048, 2) + ' m']))]);
  T.push(['Blocks and sheets', ['Imperial', 'Metric'], [['4 in block (16 × 8 face)', '100 mm, 400 × 200 mm face'], ['6 in block', '150 mm'], ['8 in block', '200 mm'], ['Blocks per 100 ft²', 'about 113 (12.5 per m²)'], ['Plywood 4 × 8 ft', '1.22 × 2.44 m = 2.97 m²'], ['Plywood ½ in / ¾ in', '12 mm / 18 mm'],
    ['26 gauge steel sheet', 'about 0.45 mm'], ['24 gauge', 'about 0.61 mm'], ['28 gauge', 'about 0.38 mm'], ['94 lb bag of cement', '42.6 kg'], ['42.5 kg bag of cement', '93.7 lb']]]);
  T.push(['Pipe sizes', ['Nominal (in)', 'Metric (DN)'], [['½', 'DN 15'], ['¾', 'DN 20'], ['1', 'DN 25'], ['1¼', 'DN 32'], ['1½', 'DN 40'], ['2', 'DN 50'], ['3', 'DN 80'], ['4', 'DN 100'], ['6', 'DN 150'], ['8', 'DN 200']].map((x) => [x[0] + ' in', x[1]])]);
  T.push(['Loads and pressures', ['Imperial', 'Metric'], [['20 psf (roof live load)', '0.96 kPa'], ['40 psf (classrooms)', '1.92 kPa'], ['50 psf (offices)', '2.39 kPa'], ['100 psf (corridors, stairs)', '4.79 kPa'], ['150 pcf (concrete)', '23.6 kN/m³'], ['120 pcf (soil, about)', '18.9 kN/m³'], ['1,000 psf bearing', '47.9 kPa'], ['2,000 psf bearing', '95.8 kPa'], ['3,000 psf bearing', '144 kPa'], ['130 mph wind', '58 m/s'], ['150 mph wind', '67 m/s'], ['180 mph wind', '80.5 m/s']]]);
  return T;
}
function calcTable() {
  cunbind();
  const T = convTables(), q = (calcState().tq || '');
  $('#cbody').innerHTML = '<div class="card" style="max-width:900px"><input id="tq" placeholder="Search, for example 3/4, yd, psi, 2 x 6, #5" value="' + esc(q) + '" style="font-size:16px;margin-bottom:10px"><div id="tout"></div>' +
    info('Notes', 'Values are rounded. For an exact conversion of any number use the <b>Units</b> tab. Lumber sizes are the usual dressed sizes; check the timber delivered. Gauge thicknesses are approximate and vary by manufacturer.') + '</div>';
  const paint = () => {
    const term = $('#tq').value.trim().toLowerCase().replace(/×/g, 'x'), S = calcState(); S.tq = $('#tq').value; calcSave(S);
    const norm = (x) => String(x).toLowerCase().replace(/×/g, 'x').replace(/½/g, ' 1/2').replace(/¾/g, ' 3/4').replace(/¼/g, ' 1/4').replace(/\s+/g, ' ');
    let h = '', any = false;
    for (const [title, head, rows] of T) {
      const R = term ? rows.filter((r) => norm(r.join(' ') + ' ' + title).includes(term.replace(/\s+/g, ' '))) : rows;
      if (!R.length) continue; any = true;
      h += '<h3>' + esc(title) + '</h3><table class="ctable"><tr><th>' + esc(head[0]) + '</th><th>' + esc(head[1]) + '</th></tr>' + R.map((r) => '<tr><td>' + esc(r[0]) + '</td><td class="v">' + esc(r[1]) + '</td></tr>').join('') + '</table>';
    }
    $('#tout').innerHTML = any ? h : '<p class="muted">Nothing matches. Try the Units tab for any value.</p>';
  };
  $('#tq').oninput = paint; paint();
}

// --- rebar take-off by member
const MEMBERS = {
  beam: ['Beam', 'beam'], lintel: ['Lintel', 'beam'], ring: ['Ring beam / bond beam', 'beam'], column: ['Column', 'column'],
  slab: ['Slab', 'slab'], pad: ['Pad footing', 'pad'], strip: ['Strip footing', 'strip'], wall: ['Block wall', 'wall']
};
const MDEF = {
  beam: { L: 5, b: 230, h: 450, cover: 40, n: 1, nb: 3, bb: '16', nt: 2, tb: '12', lk: '10', s: 150, ends: 'bend' },
  lintel: { L: 1.5, b: 150, h: 200, cover: 25, n: 1, nb: 2, bb: '12', nt: 2, tb: '10', lk: '10', s: 200, ends: 'bend' },
  ring: { L: 40, b: 150, h: 200, cover: 25, n: 1, nb: 2, bb: '12', nt: 2, tb: '12', lk: '10', s: 200, ends: 'none' },
  column: { H: 3, b: 300, h: 300, cover: 40, n: 1, nm: 4, mb: '16', lk: '10', s: 150, lap: 'yes', foot: 300 },
  slab: { Lx: 4, Ly: 6, t: 150, cover: 25, n: 1, xb: '12', xs: 200, yb: '10', ys: 250, top: 'edge', tb: '10', ts: 200 },
  pad: { B: 1.5, Lp: 1.5, t: 450, cover: 75, n: 1, xb: '16', xs: 200, yb: '16', ys: 200, ends: 'bend' },
  strip: { L: 20, W: 0.6, t: 300, cover: 75, n: 1, nl: 4, lb: '12', cb: '10', cs: 300 },
  wall: { L: 10, H: 3, n: 1, vb: '12', vs: 600, extra: 4, lap: 'yes', bond: 1, bb: '12', nbb: 2 }
};
function calcRebar() {
  cunbind();
  const S0 = calcState(), sys = (S0.rb2 && S0.rb2.sys) || DB.settings.bars || 'metric';
  const mem = (S0.rb2 && MEMBERS[S0.rb2.mem]) ? S0.rb2.mem : 'beam';
  const v = Object.assign({}, MDEF[mem], ((S0.rb2 || {}).vals || {})[mem] || {});
  const bars = E.BARS[sys === 'imperial' ? 'imperial' : 'metric'], BO = bars.map((b) => [b.id, b.label]);
  const fixBar = (id, def) => (bars.find((b) => b.id === String(id)) ? id : (sys === 'imperial' ? ({ '10': '#3', '12': '#4', '16': '#5', '20': '#6', '25': '#8' }[def] || '#4') : def));
  const bs = (id, label, k, def) => csel(id, label, BO, fixBar(v[k], def));
  const num = (id, label, k, unit) => cnum(id, label, v[k], unit);
  const type = MEMBERS[mem][1];
  let f = '';
  if (type === 'beam') f = '<h3>Size</h3><div class="fg">' + num('mL', mem === 'ring' ? 'Total length round the building' : 'Length (overall, including bearings)', 'L', 'm') + num('mb', 'Width', 'b', 'mm') + num('mh', 'Depth', 'h', 'mm') + num('mc', 'Cover', 'cover', 'mm') + num('mn', 'How many the same', 'n', '') + '</div>' +
    '<h3>Main bars</h3><div class="fg">' + num('mnb', 'Bottom bars', 'nb', 'no.') + bs('mbb', 'Bottom bar size', 'bb', '16') + num('mnt', 'Top bars', 'nt', 'no.') + bs('mtb', 'Top bar size', 'tb', '12') +
    csel('mends', 'Bar ends', [['bend', 'Bent down / up into the support (L-ends)'], ['none', 'Straight']], v.ends) + '</div>' +
    '<h3>Links (stirrups)</h3><div class="fg">' + bs('mlk', 'Link size', 'lk', '10') + num('ms', 'Link spacing', 's', 'mm') + '</div>';
  else if (type === 'column') f = '<h3>Size</h3><div class="fg">' + num('mH', 'Height (floor to floor)', 'H', 'm') + num('mb', 'Width', 'b', 'mm') + num('mh', 'Depth', 'h', 'mm') + num('mc', 'Cover', 'cover', 'mm') + num('mn', 'How many the same', 'n', '') + '</div>' +
    '<h3>Main bars</h3><div class="fg">' + num('mnm', 'Number of bars', 'nm', 'no.') + bs('mmb', 'Bar size', 'mb', '16') + csel('mlap', 'Lap at the top for the next storey', [['yes', 'Yes'], ['no', 'No (top storey)']], v.lap) + num('mfoot', 'Bend at the foot into the footing', 'foot', 'mm') + '</div>' +
    '<h3>Links</h3><div class="fg">' + bs('mlk', 'Link size', 'lk', '10') + num('ms', 'Link spacing', 's', 'mm') + '</div>';
  else if (type === 'slab') f = '<h3>Size</h3><div class="fg">' + num('mLx', 'Short span (between supports)', 'Lx', 'm') + num('mLy', 'Long span', 'Ly', 'm') + num('mt', 'Thickness', 't', 'mm') + num('mc', 'Cover', 'cover', 'mm') + num('mn', 'How many panels the same', 'n', '') + '</div>' +
    '<h3>Bottom bars</h3><div class="fg">' + bs('mxb', 'Main bars (across the short span)', 'xb', '12') + num('mxs', 'Spacing', 'xs', 'mm') + bs('myb', 'Distribution bars (the other way)', 'yb', '10') + num('mys', 'Spacing', 'ys', 'mm') + '</div>' +
    '<h3>Top bars</h3><div class="fg">' + csel('mtop', 'Top steel', [['edge', 'Over the supports all round (¼ of the span out)'], ['full', 'Full top mesh'], ['none', 'None']], v.top) + bs('mtb', 'Top bar size', 'tb', '10') + num('mts', 'Spacing', 'ts', 'mm') + '</div>';
  else if (type === 'pad') f = '<h3>Size</h3><div class="fg">' + num('mB', 'Width', 'B', 'm') + num('mLp', 'Length', 'Lp', 'm') + num('mt', 'Thickness', 't', 'mm') + num('mc', 'Cover', 'cover', 'mm') + num('mn', 'How many the same', 'n', '') + '</div>' +
    '<h3>Bars (bottom mat)</h3><div class="fg">' + bs('mxb', 'Bars across the width', 'xb', '16') + num('mxs', 'Spacing', 'xs', 'mm') + bs('myb', 'Bars along the length', 'yb', '16') + num('mys', 'Spacing', 'ys', 'mm') + csel('mends', 'Bar ends', [['bend', 'Bent up at both ends'], ['none', 'Straight']], v.ends) + '</div>';
  else if (type === 'strip') f = '<h3>Size</h3><div class="fg">' + num('mL', 'Total length', 'L', 'm') + num('mW', 'Width', 'W', 'm') + num('mt', 'Thickness', 't', 'mm') + num('mc', 'Cover', 'cover', 'mm') + '</div>' +
    '<h3>Bars</h3><div class="fg">' + num('mnl', 'Bars along the length', 'nl', 'no.') + bs('mlb', 'Size', 'lb', '12') + bs('mcb', 'Cross bars', 'cb', '10') + num('mcs', 'Cross bar spacing', 'cs', 'mm') + '</div>';
  else f = '<h3>Size</h3><div class="fg">' + num('mL', 'Wall length', 'L', 'm') + num('mH', 'Wall height', 'H', 'm') + num('mn', 'How many walls the same', 'n', '') + '</div>' +
    '<h3>Vertical bars (in grouted cores)</h3><div class="fg">' + bs('mvb', 'Bar size', 'vb', '12') + num('mvs', 'Spacing', 'vs', 'mm') + num('mextra', 'Extra bars at corners, ends and openings', 'extra', 'no.') + csel('mlap', 'Lap onto starter bars', [['yes', 'Yes'], ['no', 'No']], v.lap) + '</div>' +
    '<h3>Horizontal bond beams</h3><div class="fg">' + num('mbond', 'Bond beams up the wall', 'bond', 'no.') + num('mnbb', 'Bars in each', 'nbb', 'no.') + bs('mbb', 'Bar size', 'bb', '12') + '</div>';
  $('#cbody').innerHTML = '<div class="grid" style="grid-template-columns:minmax(0,440px) minmax(0,1fr);align-items:start"><div class="card">' +
    '<div class="fg">' + csel('rmem', 'What is the steel going into?', Object.entries(MEMBERS).map(([k, x]) => [k, x[0]]), mem) + csel('rsys', 'Bar sizes', [['metric', 'Metric (mm)'], ['imperial', 'Imperial (#)']], sys) + '</div>' + f +
    '<h3>Allowances</h3><div class="fg">' + cnum('rstock', 'Stock bar length', (S0.rb2 || {}).stock ?? 12, 'm') + cnum('rlap', 'Lap length', (S0.rb2 || {}).lapd ?? 50, '× bar dia') + cnum('rwaste', 'Waste', (S0.rb2 || {}).waste ?? 5, '%') + '</div>' +
    info('How the lengths are worked out', 'Bars are measured inside the cover. L-ends and bent-up ends add 12 × the bar diameter each end. Links are closed loops with two hooks of 10 × the bar diameter (at least 75 mm). Bars longer than the stock length get laps at the lap length you set. Column bars add a lap at the top for the next storey and a bend at the foot. The figures are for ordering and estimating; the engineer\'s drawings and bending schedule govern.') +
    '</div><div id="rout"></div></div>';
  const g = (id) => { const el = $('#' + id); return el ? el.value : undefined; };
  const paint = () => {
    const S = calcState(); S.rb2 = S.rb2 || {}; S.rb2.mem = mem; S.rb2.sys = g('rsys'); S.rb2.stock = g('rstock'); S.rb2.lapd = g('rlap'); S.rb2.waste = g('rwaste');
    const keys = Object.keys(MDEF[mem]); const vals = {};
    document.querySelectorAll('#cbody [id^="m"]').forEach((el) => { const k = { mL: 'L', mb: 'b', mh: 'h', mc: 'cover', mn: 'n', mnb: 'nb', mbb: 'bb', mnt: 'nt', mtb: 'tb', mends: 'ends', mlk: 'lk', ms: 's', mH: 'H', mnm: 'nm', mmb: 'mb', mlap: 'lap', mfoot: 'foot', mLx: 'Lx', mLy: 'Ly', mt: 't', mxb: 'xb', mxs: 'xs', myb: 'yb', mys: 'ys', mtop: 'top', mts: 'ts', mB: 'B', mLp: 'Lp', mW: 'W', mnl: 'nl', mlb: 'lb', mcb: 'cb', mcs: 'cs', mvb: 'vb', mvs: 'vs', mextra: 'extra', mbond: 'bond', mnbb: 'nbb' }[el.id]; if (k && keys.includes(k)) vals[k] = el.value; });
    S.rb2.vals = Object.assign(S.rb2.vals || {}, { [mem]: vals }); calcSave(S);
    const N = (id) => vnum(id);
    const stock = (N('rstock') || 12) * 1000, lapF = N('rlap') || 50, waste = N('rwaste') || 0;
    const rows = [], warn = [];
    // add a bar line: length in mm of one bar before laps
    const add = (mark, desc, id, count, len, shape) => {
      const B = E.bar(id); if (!(count > 0) || !(len > 0)) return;
      let L = len; const laps = L > stock ? Math.ceil((L - stock) / (stock - lapF * B.d)) : 0; L += laps * lapF * B.d;
      rows.push({ mark, desc, B, count: Math.round(count), len: L, laps, shape });
    };
    const spc = (val, label) => { if (val > 0 && val < 50) warn.push(label + ' spacing of ' + nice(val) + ' mm is too close to build — check the number (spacings are usually 100–300 mm).'); return val; };
    const n = Math.max(1, Math.round(N('mn') || 1));
    let conc = 0;
    if (type === 'beam') {
      const L = N('mL') * 1000, b = N('mb'), h = N('mh'), c = N('mc'), s = spc(N('ms'), 'Link');
      const end = (id) => g('mends') === 'bend' ? 2 * 12 * E.bar(id).d : 0;
      add('01', 'Bottom bars', g('mbb'), N('mnb') * n, L - 2 * c + end(g('mbb')), g('mends') === 'bend' ? 'L-ends' : 'straight');
      add('02', 'Top bars', g('mtb'), N('mnt') * n, L - 2 * c + end(g('mtb')), g('mends') === 'bend' ? 'L-ends' : 'straight');
      const LK = E.bar(g('mlk'));
      if (s > 0) add('03', 'Links ' + nice(b - 2 * c) + ' × ' + nice(h - 2 * c) + ' mm @ ' + nice(s), g('mlk'), (Math.floor((L - 2 * c) / s) + 1) * n, 2 * ((b - 2 * c) + (h - 2 * c)) + 2 * Math.max(10 * LK.d, 75), 'closed link');
      conc = L / 1000 * b / 1000 * h / 1000 * n;
    } else if (type === 'column') {
      const H = N('mH') * 1000, b = N('mb'), h = N('mh'), c = N('mc'), s = spc(N('ms'), 'Link'), MB = E.bar(g('mmb'));
      add('01', 'Main bars', g('mmb'), N('mnm') * n, H + (g('mlap') === 'yes' ? lapF * MB.d : 0) + (N('mfoot') || 0), (N('mfoot') ? 'L at foot' : 'straight'));
      const LK = E.bar(g('mlk'));
      if (s > 0) add('02', 'Links ' + nice(b - 2 * c) + ' × ' + nice(h - 2 * c) + ' mm @ ' + nice(s), g('mlk'), (Math.floor(H / s) + 1) * n, 2 * ((b - 2 * c) + (h - 2 * c)) + 2 * Math.max(10 * LK.d, 75), 'closed link');
      conc = H / 1000 * b / 1000 * h / 1000 * n;
    } else if (type === 'slab') {
      const Lx = N('mLx') * 1000, Ly = N('mLy') * 1000, c = N('mc'), t = N('mt');
      const xs = spc(N('mxs'), 'Main bar'), ys = spc(N('mys'), 'Distribution bar');
      if (xs > 0) add('01', 'Bottom main bars, across the short span @ ' + nice(xs), g('mxb'), (Math.floor((Ly - 2 * c) / xs) + 1) * n, Lx - 2 * c, 'straight');
      if (ys > 0) add('02', 'Bottom distribution bars @ ' + nice(ys), g('myb'), (Math.floor((Lx - 2 * c) / ys) + 1) * n, Ly - 2 * c, 'straight');
      const top = g('mtop'), ts = spc(N('mts'), 'Top bar');
      if (top === 'full' && ts > 0) { add('03', 'Top bars, short way @ ' + nice(ts), g('mtb'), (Math.floor((Ly - 2 * c) / ts) + 1) * n, Lx - 2 * c, 'straight'); add('04', 'Top bars, long way @ ' + nice(ts), g('mtb'), (Math.floor((Lx - 2 * c) / ts) + 1) * n, Ly - 2 * c, 'straight'); }
      if (top === 'edge' && ts > 0) {
        const TB = E.bar(g('mtb')), ext = Lx / 4, hk = 2 * 12 * TB.d;
        add('03', 'Top bars over long edges (¼ span out) @ ' + nice(ts), g('mtb'), 2 * (Math.floor((Ly - 2 * c) / ts) + 1) * n, ext + 300 + hk, 'L-end');
        add('04', 'Top bars over short edges (¼ span out) @ ' + nice(ts), g('mtb'), 2 * (Math.floor((Lx - 2 * c) / ts) + 1) * n, ext + 300 + hk, 'L-end');
      }
      conc = Lx / 1000 * Ly / 1000 * t / 1000 * n;
    } else if (type === 'pad') {
      const B = N('mB') * 1000, Lp = N('mLp') * 1000, t = N('mt'), c = N('mc');
      const xs = spc(N('mxs'), 'Bar'), ys = spc(N('mys'), 'Bar'), up = g('mends') === 'bend' ? 2 * (t - 2 * c) : 0;
      if (xs > 0) add('01', 'Bars across the width @ ' + nice(xs), g('mxb'), (Math.floor((Lp - 2 * c) / xs) + 1) * n, B - 2 * c + up, up ? 'U (bent up)' : 'straight');
      if (ys > 0) add('02', 'Bars along the length @ ' + nice(ys), g('myb'), (Math.floor((B - 2 * c) / ys) + 1) * n, Lp - 2 * c + up, up ? 'U (bent up)' : 'straight');
      conc = B / 1000 * Lp / 1000 * t / 1000 * n;
    } else if (type === 'strip') {
      const L = N('mL') * 1000, W = N('mW') * 1000, t = N('mt'), c = N('mc'), cs = spc(N('mcs'), 'Cross bar');
      add('01', 'Bars along the footing', g('mlb'), N('mnl'), L - 2 * c, 'straight');
      if (cs > 0) add('02', 'Cross bars @ ' + nice(cs), g('mcb'), Math.floor((L - 2 * c) / cs) + 1, W - 2 * c, 'straight');
      conc = L / 1000 * W / 1000 * t / 1000;
    } else {
      const L = N('mL') * 1000, H = N('mH') * 1000, vs = spc(N('mvs'), 'Vertical bar'), VB = E.bar(g('mvb'));
      if (vs > 0) add('01', 'Vertical bars @ ' + nice(vs) + ' plus extras', g('mvb'), ((Math.floor(L / vs) + 1) + (N('mextra') || 0)) * n, H + (g('mlap') === 'yes' ? lapF * VB.d : 0), 'straight');
      add('02', 'Bond beam bars', g('mbb'), (N('mbond') || 0) * (N('mnbb') || 0) * n, L, 'straight');
    }
    if (!rows.length) { $('#rout').innerHTML = '<div class="card muted">Enter the sizes and bars.</div>'; return; }
    const by = {}; let tot = 0;
    rows.forEach((r) => { r.tl = r.count * r.len / 1000; r.kg = r.tl * r.B.a * 0.00785; tot += r.kg; by[r.B.label] = (by[r.B.label] || 0) + r.kg; });
    const tw = tot * (1 + waste / 100);
    const stockN = (lbl) => { const B = bars.concat(E.BARS.metric, E.BARS.imperial).find((x) => x.label === lbl); return Math.ceil(by[lbl] * (1 + waste / 100) / (B.a * 0.00785 * stock / 1000)); };
    $('#rout').innerHTML = (warn.length ? '<div class="banner warn">' + warn.map(esc).join('<br>') + '</div>' : '') +
      '<div class="card"><h2>' + esc(MEMBERS[mem][0]) + (n > 1 ? ' × ' + n : '') + '</h2><div class="ctiles">' + ctile('Total steel', nice(tw, 5) + ' kg', nice(tw / 1000, 4) + ' tonnes, with ' + nice(waste) + '% waste') + Object.keys(by).map((k) => ctile(k, nice(by[k] * (1 + waste / 100), 4) + ' kg', '≈ ' + stockN(k) + ' stock bars of ' + nice(stock / 1000) + ' m')).join('') + (conc ? ctile('Concrete', nice(conc, 4) + ' m³', nice(conc / 0.764554857984, 3) + ' yd³') : '') + '</div>' +
      '<div style="overflow-x:auto"><table><tr><th>Mark</th><th>Bars</th><th>Size</th><th>No.</th><th>Cut length</th><th>Total length</th><th>Weight</th></tr>' +
      rows.map((r) => '<tr><td><b>' + r.mark + '</b></td><td>' + esc(r.desc) + '<div class="muted" style="font-size:12px">' + esc(r.shape) + (r.laps ? ' · includes ' + r.laps + ' lap' + (r.laps > 1 ? 's' : '') : '') + '</div></td><td>' + esc(r.B.label) + '</td><td>' + nice(r.count) + '</td><td class="v">' + nice(Math.round(r.len)) + ' mm</td><td>' + nice(r.tl, 4) + ' m</td><td class="v">' + nice(r.kg, 4) + ' kg</td></tr>').join('') + '</table></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn" id="rtoproj">Add to a project\'s bar schedule</button><button class="btn light" id="rcopy">Copy</button></div></div>';
    $('#rcopy').onclick = () => { const t = MEMBERS[mem][0] + (n > 1 ? ' × ' + n : '') + '\n' + rows.map((r) => r.mark + ' ' + r.desc + ': ' + r.count + ' × ' + r.B.label + ' @ ' + Math.round(r.len) + ' mm = ' + nice(r.kg, 4) + ' kg').join('\n') + '\nTotal ' + nice(tw, 5) + ' kg incl. ' + waste + '% waste'; try { navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { toast('Could not copy'); } };
    $('#rtoproj').onclick = () => pickProjectThen((P) => {
      const label = MEMBERS[mem][0] + (n > 1 ? ' × ' + n : '');
      let c = P.calcs.find((x) => x.type === 'bbs' && x.status === 'Draft' && x.fromCalc);
      const now = new Date().toISOString();
      if (!c) { P.seq = P.seq || {}; P.seq.BBS = (P.seq.BBS || 0) + 1; c = { id: uid(), type: 'bbs', code: P.code, ref: 'BBS-' + String(P.seq.BBS).padStart(3, '0'), status: 'Draft', created: now, preparedBy: DB.settings.name, preparedRole: DB.settings.role, fromCalc: true, name: 'Steel from the calculator', inputs: { name: 'Steel from the calculator', waste: String(waste), rows: [] } }; P.calcs.push(c); P.codeLocked = true; }
      rows.forEach((r) => c.inputs.rows.push({ member: label, mark: r.mark, size: r.B.id, nMem: 1, nPer: r.count, shape: 'custom', A: Math.round(r.len), B: '', C: '' }));
      const R = E.run('bbs', c.code, c.inputs); c.ok = R.ok; c.summary = R.summary; c.updated = now; P.updated = now; save();
      toast('Added to ' + c.ref + ' in ' + P.name); go('#/p/' + P.id + '/c/' + c.id);
    }, 'bbs');
  };
  $('#rmem').onchange = () => { const S = calcState(); S.rb2 = Object.assign(S.rb2 || {}, { mem: $('#rmem').value }); calcSave(S); calcRebar(); };
  $('#rsys').onchange = () => { const S = calcState(); S.rb2 = Object.assign(S.rb2 || {}, { sys: $('#rsys').value }); calcSave(S); calcRebar(); };
  document.querySelectorAll('#cbody input, #cbody select:not(#rmem):not(#rsys)').forEach((el) => { el.oninput = paint; el.onchange = paint; });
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
