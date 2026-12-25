// ---------------------------------------------------------------- HOME, SEARCH AND LOOK-UP
// GIRDER as a construction calculator: calculators, conversions, materials, and a search
// across the tools, the reference library, the site guide and the web.
const engOn = () => !!DB.settings.eng;
function hubTools() {
  const T = [
    ['#/photo', '📷', 'Measure from a photo', 'Bar spacing, laps and distances', 'photo picture camera measure bar spacing rebar links lap distance marker card', 'On site'],
    ['#/prepour', '🧾', 'Pre-pour rebar check', 'Steel against the drawing before a pour', 'pre-pour prepour rebar steel check inspection drawing spacing cover lap links pour concrete', 'On site'],
    ['#/calc/calc', '🧮', 'Calculator', 'Scientific calculator, works with feet and inches', 'calculator maths math add multiply scientific sin cos tan square root', 'Calculators'],
    ['#/calc/concrete', '▦', 'Concrete', 'Volume, bags of cement, sand and stone', 'concrete volume cement bags sand stone mix yards cubic', 'Calculators'],
    ['#/calc/blocks', '▤', 'Blocks', 'Blocks, mortar and core fill for a wall', 'blocks wall mortar core fill openings how many blocks', 'Calculators'],
    ['#/calc/rebar', '⫼', 'Rebar', 'Bars, cut lengths and weight for a member', 'rebar steel bars weight cut length bar schedule slab beam column footing lintel', 'Calculators'],
    ['#/calc/roof', '⌂', 'Roof & slopes', 'Pitch, angle, slope length, roof area', 'roof pitch slope angle degrees rise run rafter length area', 'Calculators'],
    ['#/calc/shapes', '◯', 'Shapes', 'Areas and volumes of any shape', 'area volume circle triangle trapezium cylinder cone shape', 'Calculators'],
    ['#/log', '📏', 'Measure log', 'Site measurements that fill in the calculators', 'measure measurements log site dimensions room sizes tape', 'Calculators'],
    ['#/calc/units', '⇄', 'Unit converter', 'Length, area, volume, weight, pressure and more', 'convert conversion units length area volume weight pressure psi mpa feet metres inches', 'Conversions'],
    ['#/calc/table', '⇅', 'Imperial ↔ metric tables', 'Fractions, common sizes and bars at a glance', 'imperial metric table fractions inches mm', 'Conversions']
  ];
  for (const [k, K] of Object.entries(M.KINDS)) T.push(['#/m/' + k, K.icon, K.label.split(' (')[0], 'Materials' + (K.label.includes('(') ? ': ' + K.label.split(' (')[1].replace(')', '') : ''), K.label + ' ' + K.group + ' materials quantity how much', 'Materials']);
  T.push(['#/library', '🗂', 'My library', 'Your own PDFs, searchable', 'library my documents pdf standards specification ministry upload', 'Look things up']);
  T.push(['#/materials', '📋', 'Materials estimates', 'A full materials list for a whole job', 'materials estimate list job building takeoff', 'Materials']);
  T.push(['#/guide/crack', '🔍', 'Diagnose a crack', 'What a crack means and what to do', 'crack cracks cracking diagnose cause wall beam slab column', 'Site guide']);
  T.push(['#/guide/design', '📘', 'How things are designed', 'Beams, slabs, columns, footings in plain English', 'design how designed beam slab column footing wall roof explained', 'Site guide']);
  T.push(['#/guide/checks', '✅', 'Site checks', 'Before, during and after a concrete pour', 'checks pour concrete inspection checklist', 'Site guide']);
  if (engOn()) {
    T.push(['#/projects', '📁', 'Projects and calculations', 'Design calculations to the code', 'projects calculations design register', 'Engineering tools']);
    T.push(['#/quick/footing/design', '🛠', 'Quick design', 'Footings, columns, beams, lintels, slabs', 'quick design footing column beam lintel slab', 'Engineering tools']);
    T.push(['#/drawings', '📄', 'Drawing check', 'Check a structural drawing (PDF)', 'drawing check pdf schedule', 'Engineering tools']);
    T.push(['#/codes', '📚', 'Code library', 'Design codes and clauses', 'code library aci bs eurocode clause', 'Engineering tools']);
  }
  return T;
}
const HUB_GROUPS = ['On site', 'Calculators', 'Conversions', 'Materials', 'Site guide', 'Engineering tools'];
const tileHtml = ([href, icon, title, sub]) => '<a class="htile" href="' + href + '"><i>' + esc(icon) + '</i><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></a>';
function searchBox(q) { return '<form class="hsearch" id="hsf"><input id="hsq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search or convert, e.g. 3000 psi to MPa" value="' + esc(q || '') + '"><button class="btn" type="submit">Search</button></form>'; }
function bindSearchBox() { const f = $('#hsf'); if (f) f.onsubmit = (e) => { e.preventDefault(); const q = $('#hsq').value.trim(); if (q) go('#/search/' + encodeURIComponent(q)); }; }

function viewHub() {
  const T = hubTools();
  let h = '<h1>' + esc(greet()) + '</h1>' + searchBox('');
  const rec = hubRecent();
  if (rec.length) h += '<div class="hrecent">Recent: ' + rec.map((q) => '<a href="#/search/' + encodeURIComponent(q) + '">' + esc(q) + '</a>').join('') + '</div>';
  for (const g of HUB_GROUPS) {
    const list = T.filter((t) => t[5] === g); if (!list.length) continue;
    h += '<h2 class="hgroup">' + esc(g) + '</h2><div class="htiles">' + list.map(tileHtml).join('') + '</div>';
    if (g === 'Materials') h += '<h2 class="hgroup">Look things up</h2><div class="htiles">' + tileHtml(['#/library', '🗂', 'My library', libList().length ? libList().length + ' of your own documents' : 'Add your own PDFs to search']) + REF_CATS.map((c, i) => tileHtml(['#/ref/cat/' + i, /OSHA/.test(c) ? '⛑' : /FEMA/.test(c) ? '🌀' : '📖', c, REF.filter((r) => r[1] === c).length + ' topics'])).join('') + '</div>';
  }
  shell('home', h);
  bindSearchBox();
}
function hubRecent(add) {
  let r = []; try { r = JSON.parse(localStorage.getItem('girder.recent')) || []; } catch (e) { /* ignore */ }
  if (add) { r = [add].concat(r.filter((x) => x.toLowerCase() !== add.toLowerCase())).slice(0, 8); try { localStorage.setItem('girder.recent', JSON.stringify(r)); } catch (e) { /* ignore */ } }
  return r;
}

// ---- direct answers: unit conversions and sums typed into search
const UA = (() => {
  const a = {}, add = (cat, unit, names) => names.forEach((n) => { a[n] = [cat, unit]; });
  add('Length', 'mm', ['mm', 'millimetre', 'millimetres', 'millimeter', 'millimeters']); add('Length', 'cm', ['cm', 'centimetre', 'centimetres', 'centimeters']);
  add('Length', 'm', ['m', 'metre', 'metres', 'meter', 'meters', 'mtr']); add('Length', 'km', ['km', 'kilometre', 'kilometres', 'kilometers']);
  add('Length', 'in', ['in', 'inch', 'inches', '"', 'in.']); add('Length', 'ft', ['ft', 'foot', 'feet', "'", 'ft.']); add('Length', 'yd', ['yd', 'yard', 'yards']); add('Length', 'mile', ['mile', 'miles', 'mi']);
  add('Area', 'm²', ['m2', 'm²', 'sq m', 'sqm', 'square metre', 'square metres', 'square meter', 'square meters']); add('Area', 'ft²', ['ft2', 'ft²', 'sq ft', 'sqft', 'sf', 'square foot', 'square feet']);
  add('Area', 'yd²', ['yd2', 'yd²', 'sq yd', 'square yard', 'square yards']); add('Area', 'in²', ['in2', 'in²', 'sq in', 'square inch', 'square inches']); add('Area', 'mm²', ['mm2', 'mm²']); add('Area', 'cm²', ['cm2', 'cm²']);
  add('Area', 'acre', ['acre', 'acres', 'ac']); add('Area', 'hectare', ['hectare', 'hectares', 'ha']);
  add('Volume', 'm³', ['m3', 'm³', 'cu m', 'cubic metre', 'cubic metres', 'cubic meter', 'cubic meters', 'cum']); add('Volume', 'yd³', ['yd3', 'yd³', 'cu yd', 'cy', 'cubic yard', 'cubic yards', 'yards3']);
  add('Volume', 'ft³', ['ft3', 'ft³', 'cu ft', 'cf', 'cubic foot', 'cubic feet']); add('Volume', 'in³', ['in3', 'in³', 'cubic inch', 'cubic inches']); add('Volume', 'litre', ['l', 'litre', 'litres', 'liter', 'liters', 'ltr']);
  add('Volume', 'US gallon', ['gal', 'gallon', 'gallons', 'us gal', 'us gallon', 'us gallons', 'usg']); add('Volume', 'imperial gallon', ['imp gal', 'imperial gallon', 'imperial gallons', 'uk gallon']); add('Volume', 'cm³', ['cm3', 'cm³', 'cc']);
  add('Mass / weight', 'kg', ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms']); add('Mass / weight', 'g', ['g', 'gram', 'grams']); add('Mass / weight', 'lb', ['lb', 'lbs', 'pound', 'pounds']);
  add('Mass / weight', 'tonne', ['tonne', 'tonnes', 't', 'metric ton', 'metric tons']); add('Mass / weight', 'US ton (2000 lb)', ['ton', 'tons', 'short ton', 'us ton']); add('Mass / weight', 'long ton (2240 lb)', ['long ton', 'long tons']);
  add('Force', 'N', ['n', 'newton', 'newtons']); add('Force', 'kN', ['kn', 'kilonewton', 'kilonewtons']); add('Force', 'lbf', ['lbf']); add('Force', 'kip', ['kip', 'kips']); add('Force', 'kgf', ['kgf']);
  add('Pressure / stress', 'MPa (N/mm²)', ['mpa', 'n/mm2', 'n/mm²', 'megapascal']); add('Pressure / stress', 'kPa (kN/m²)', ['kpa', 'kn/m2', 'kn/m²']); add('Pressure / stress', 'Pa (N/m²)', ['pa', 'pascal']);
  add('Pressure / stress', 'psi', ['psi']); add('Pressure / stress', 'ksi', ['ksi']); add('Pressure / stress', 'psf (lb/ft²)', ['psf']); add('Pressure / stress', 'ksf', ['ksf']); add('Pressure / stress', 'bar', ['bar']); add('Pressure / stress', 'kg/cm²', ['kg/cm2', 'kg/cm²']);
  add('Line load', 'kN/m', ['kn/m']); add('Line load', 'lb/ft', ['lb/ft', 'plf']); add('Line load', 'kip/ft', ['kip/ft', 'klf']);
  add('Moment', 'kN·m', ['knm', 'kn.m', 'kn-m', 'kn·m']); add('Moment', 'kip·ft', ['kip-ft', 'kipft', 'k-ft']); add('Moment', 'lb·ft', ['lb-ft', 'ft-lb', 'lbft']);
  add('Unit weight / density', 'kN/m³', ['kn/m3', 'kn/m³']); add('Unit weight / density', 'kg/m³ (mass)', ['kg/m3', 'kg/m³']); add('Unit weight / density', 'lb/ft³ (pcf)', ['pcf', 'lb/ft3', 'lb/ft³']);
  add('Flow', 'L/s', ['l/s', 'lps']); add('Flow', 'US gpm', ['gpm']); add('Flow', 'm³/h', ['m3/h', 'm³/h']);
  add('Speed', 'km/h', ['km/h', 'kph', 'kmh']); add('Speed', 'mph', ['mph']); add('Speed', 'm/s', ['m/s']);
  add('Temperature', '°C', ['c', '°c', 'celsius', 'deg c', 'centigrade']); add('Temperature', '°F', ['f', '°f', 'fahrenheit', 'deg f']);
  return a;
})();
const uKey = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
function uFind(s) { const k = uKey(s); return UA[k] || UA[k.replace(/\.$/, '')] || UA[k.replace(/s$/, '')] || null; }
function hubAnswer(q) {
  const s = q.trim();
  // feet and inches: 5 ft 6 in, 5'6", 5' 6 1/2"
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet|foot)\s*-?\s*(\d+(?:\.\d+)?)?(?:\s+(\d+)\/(\d+))?\s*(?:"|in|inch|inches)?\s*(?:(?:to|in|into|=|->|as)\s+(.+))?$/i);
  if (m && (m[2] || m[5])) {
    const inches = +m[1] * 12 + (+m[2] || 0) + (m[3] ? m[3] / m[4] : 0), mm = inches * 25.4;
    const target = m[5] ? uFind(m[5]) : null;
    if (m[5] && !(target && target[0] === 'Length')) return null;
    const rows = target ? [[target[1], conv('Length', mm / 1000, 'm', target[1])]] : [['mm', mm], ['m', mm / 1000], ['in', inches], ['ft', inches / 12]];
    return { title: s, lines: rows.map(([u, v]) => nice(v, 6) + ' ' + u), href: '#/calc/units' };
  }
  m = s.match(/^(-?\d+(?:[.,]\d+)*(?:\s+\d+\/\d+)?|\d+\/\d+)\s*([^\d\s][^]*?)(?:\s+(?:to|in|into|=|->|as)\s+([^\d][^]*))?$/i);
  if (m && uFind(m[2])) {
    let v = m[1].replace(/,/g, ''); const fr = v.match(/^(\d+)?\s*(\d+)\/(\d+)$/); v = fr ? (+(fr[1] || 0) + fr[2] / fr[3]) : parseFloat(v);
    const from = uFind(m[2]); if (!from || !isFinite(v)) return null;
    const to = m[3] ? uFind(m[3]) : null;
    if (m[3] && (!to || to[0] !== from[0])) return null;
    const cat = from[0], list = UNITS[cat].map((u) => u[0]).filter((u) => u !== from[1]);
    const targets = to ? [to[1]] : list.slice(0, 8);
    return { title: nice(v, 8) + ' ' + from[1], lines: targets.map((u) => nice(conv(cat, v, from[1], u), 6) + ' ' + u), href: '#/calc/units' };
  }
  if (/\d/.test(s) && /^[\d\s.+\-*/×÷^()%,π√²³episqrtcostanlogx]+$/i.test(s) && /[+\-*/×÷^√²³]|\d\s*x\s*\d|sqrt|sin|cos|tan|log/i.test(s)) {
    try { const r = calcEval(s.replace(/(\d),(\d{3})/g, '$1$2').replace(/(\d)\s*x\s*(\d)/gi, '$1*$2'), true); if (isFinite(r)) return { title: s, lines: ['= ' + nice(r, 10)], href: '#/calc/calc' }; } catch (e) { /* not a sum */ }
  }
  return null;
}
function conv(cat, v, from, to) {
  if (cat === 'Temperature') return convTemp(v, from, to);
  const U = UNITS[cat], f = U.find((u) => u[0] === from)[1], t = U.find((u) => u[0] === to)[1];
  return v * f / t;
}

// ---- search across tools, reference, site guide
const words = (s) => s.toLowerCase().replace(/[^a-z0-9#°/.:\s-]/g, ' ').split(/\s+/).filter((w) => w.length > 1 || /\d/.test(w));
const STOP = new Set(['the', 'and', 'for', 'how', 'what', 'is', 'of', 'to', 'in', 'a', 'do', 'does', 'much', 'many', 'i', 'my', 'on', 'with', 'are', 'can', 'could', 'would', 'need', 'should', 'when', 'why', 'which', 'it', 'its', 'be', 'per', 'an', 'or', 'from', 'about', 'we', 'you', 'your', 'our', 'me', 'there', 'this', 'that', 'these', 'those', 'will', 'shall', 'must', 'at', 'after', 'before', 'under', 'over', 'into', 'up', 'out', 'off', 'get', 'got', 'put', 'use', 'used', 'using', 'go', 'take', 'make', 'have', 'has', 'is it', 'ok', 'okay', 'safe', 'way', 'best', 'right', 'good', 'any', 'some', 'if', 'than', 'then', 'by', 'as', 'was', 'were', 'been', 'am', 'yes', 'no', 'not', 'too', 'very', 'long', 'enough', 'need', 'doing', 'done', 'tell', 'know', 'there', 'please']);
// site words people use for the same thing, so a question finds the topic
const SYN = {
  shoring: 'props falsework striking', shore: 'props striking', shores: 'props striking', prop: 'props', propping: 'props striking', backprop: 'props', backpropping: 'props',
  remove: 'striking strip', removing: 'striking strip', strip: 'striking', stripping: 'striking', strike: 'striking', down: 'striking', dismantle: 'striking', release: 'striking',
  shuttering: 'formwork', forms: 'formwork', form: 'formwork', boxing: 'formwork', scaffold: 'falsework props',
  rebar: 'steel bars reinforcement', steel: 'rebar reinforcement', bars: 'rebar', bar: 'rebar', iron: 'rebar steel', reinforcement: 'rebar steel',
  zinc: 'roof sheets', sheeting: 'roof sheets', galvanize: 'roof sheets', roofing: 'roof', truss: 'rafters purlin', trusses: 'rafters purlin',
  block: 'blocks', blockwork: 'blocks', blocking: 'blocks', wall: 'blocks walls', walls: 'blocks walls', bricks: 'blocks',
  plaster: 'render', plastering: 'render', rendering: 'render', roughcasting: 'roughcast', stucco: 'render',
  footing: 'foundation footings', footings: 'foundation', foundation: 'footing', base: 'footing', pad: 'footing',
  dig: 'excavation trench', digging: 'excavation', trench: 'excavation', fill: 'marl backfill', backfilling: 'backfill',
  pour: 'concrete pour', pouring: 'concrete pour', cast: 'concrete pour', casting: 'concrete pour', mix: 'mixes', mixing: 'mixes',
  strength: 'psi mpa gain', strong: 'strength gain', cure: 'curing', wet: 'curing water', water: 'curing water', watering: 'curing',
  wire: 'electrical cable', cable: 'wire', wiring: 'wire', breaker: 'wire breaker', ac: 'wire breaker 30', heater: 'wire breaker 30', socket: 'outlet conduit', outlet: 'conduit',
  pipe: 'pipes plumbing', pipes: 'plumbing', toilet: 'wc pipes', drain: 'falls pipes', sewer: 'pipes falls', tank: 'water tank gallons',
  crack: 'cracks', cracking: 'cracks', cracked: 'cracks', cracks: 'crack',
  window: 'windows glass', windows: 'glass louvre', door: 'doors', glass: 'glass', louver: 'louvre', jalousie: 'louvre',
  load: 'loads', loading: 'loads', weight: 'weights density', weigh: 'weights', heavy: 'weights',
  days: 'striking gain curing', day: 'striking gain', week: 'striking', weeks: 'striking', time: 'striking gain', soon: 'striking gain', early: 'striking gain',
  slope: 'pitch falls batter', angle: 'pitch', fall: 'falls', gradient: 'falls',
  width: 'wide', wide: 'width', height: 'high', high: 'height', toilets: 'wc urinal', wc: 'toilet', urinal: 'toilet', students: 'pupils', pupils: 'students', children: 'pupils students', classroom: 'classrooms', minimum: 'min least', size: 'sizes', sizes: 'size',
  stair: 'stairs', steps: 'stairs riser', step: 'stairs riser', ceiling: 'ceilings', gutter: 'gutters', downpipe: 'gutters', fence: 'fencing', paving: 'paving pavers'
};
const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
let SIDX = null;
function searchIndex() {
  if (SIDX) return SIDX;
  const out = [];
  for (const r of REF) out.push({ kind: 'Reference · ' + r[1], title: r[2], keys: r[3], body: strip(r[4]), href: '#/ref/' + r[0] });
  for (const d of DESIGN) out.push({ kind: 'Site guide · How it is designed', title: 'How a ' + d[1].toLowerCase() + ' is designed', keys: d[1] + ' design', body: d[3].map((x) => x[0] + ' ' + x[1]).join(' '), href: '#/guide/design/' + d[0] });
  for (const c of CHECKS) out.push({ kind: 'Site guide · Checks', title: 'Site checks: ' + c[0].toLowerCase(), keys: 'check checklist inspection pour', body: c[1].join(' '), href: '#/guide/checks' });
  for (const p of PATTERNS) out.push({ kind: 'Site guide · Cracks', title: p[5] + ' — ' + p[2].toLowerCase(), keys: 'crack cracks cracking ' + p[1], body: strip(p[6] + ' ' + p[7]), href: '#/guide/crack' });
  SIDX = out; return out;
}
const stem = (w) => w.length > 4 ? w.replace(/(ings|ing|ies|es|ed|s)$/, '') : w;
function hubSearch(q) {
  const ws = Array.from(new Set(words(q).filter((w) => !STOP.has(w) && !/^\d+(\.\d+)?[a-z]*$/.test(w)))); if (!ws.length) return [];
  const items = hubTools().map(([href, icon, title, sub, keys, g]) => ({ kind: g, title, keys, body: sub, href, icon })).concat(searchIndex());
  const low = items.map((it) => ({ t: it.title.toLowerCase(), k: it.keys.toLowerCase(), b: it.body.toLowerCase() }));
  const inIt = (L, w) => L.t.includes(w) || L.k.includes(w) || L.b.includes(w);
  // each word of the question, with its site synonyms; rarer words count for more
  const terms = ws.map((w) => { const alts = [w].concat(stem(w) !== w ? [stem(w)] : [], (SYN[w] || SYN[stem(w)] || '').split(' ').filter(Boolean)); const df = low.filter((L) => alts.some((a) => inIt(L, a))).length; return { w, alts, idf: Math.log((items.length + 1) / (df + 1)) + 0.3 }; }).filter((t) => t.idf > 0.35 || ws.length === 1);
  if (!terms.length) return [];
  const scored = [];
  items.forEach((it, n) => {
    const L = low[n]; let sc = 0, hit = 0;
    for (const T of terms) {
      let s = 0;
      T.alts.forEach((a, ai) => { const f = ai === 0 ? 1 : 0.7; if (L.t.includes(a)) s = Math.max(s, 6 * f); else if (L.k.includes(a)) s = Math.max(s, 4 * f); else if (L.b.includes(a)) s = Math.max(s, 1.5 * f); });
      if (s) { hit++; sc += s * T.idf; }
    }
    if (!hit) return;
    sc *= 0.5 + 0.5 * hit / terms.length; if (/^(Calculators|Conversions|Materials)$/.test(it.kind)) sc *= 1.1;
    scored.push({ it: Object.assign({}, it, { full: hit === terms.length }), sc });
  });
  scored.sort((a, b) => b.sc - a.sc);
  const top = scored[0] ? scored[0].sc : 0;
  return scored.filter((x) => x.sc >= top * 0.12).slice(0, 20).map((x) => x.it);
}
function snippet(body, q) {
  const ws = words(q).filter((w) => !STOP.has(w)), low = body.toLowerCase();
  let at = -1; for (const w of ws) { at = low.indexOf(w); if (at >= 0) break; }
  const s = Math.max(0, at - 60), t = body.slice(s, s + 170);
  let h = esc((s ? '…' : '') + t + (s + 170 < body.length ? '…' : ''));
  for (const w of ws) if (w.length > 1) h = h.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
  return h;
}
function webLinks(q) {
  const qq = /construct|building|concrete|steel|block|roof|site|civil/i.test(q) ? q : q + ' construction';
  const u = encodeURIComponent(qq);
  return '<div class="card"><h2>Search the web</h2><div class="row"><a class="btn sec" target="_blank" rel="noopener" href="https://www.google.com/search?q=' + u + '">Google</a><a class="btn light" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=' + u + '">YouTube videos</a><a class="btn light" target="_blank" rel="noopener" href="https://www.google.com/search?tbm=isch&q=' + u + '">Pictures</a><a class="btn light" target="_blank" rel="noopener" href="https://www.google.com/search?q=' + encodeURIComponent(qq + ' Jamaica') + '">In Jamaica</a></div><p class="muted" style="margin:8px 0 0">Opens your web browser. Needs an internet connection.</p></div>';
}
function viewSearch(raw) {
  const q = decodeURIComponent(raw || '').trim();
  if (q) hubRecent(q);
  const ans = q ? hubAnswer(q) : null, res = q && !ans ? hubSearch(q) : [];
  let h = '<h1>Search</h1>' + searchBox(q);
  if (ans) h += '<div class="card hans"><div class="muted">' + esc(ans.title) + '</div>' + ans.lines.map((l, i) => '<div class="' + (i ? 'hal' : 'ha1') + '">' + esc(l) + '</div>').join('') + '<a class="btn light sm" href="' + ans.href + '" style="margin-top:8px">Open the ' + (ans.href.includes('units') ? 'unit converter' : 'calculator') + '</a></div>';
  if (q) {
    if (!ans) h += '<div id="hgem"></div>';
    const r0 = res[0] && res[0].full && res[0].href.startsWith('#/ref/') ? REF.find((r) => '#/ref/' + r[0] === res[0].href) : null;
    if (r0) h += '<div class="card hbest"><div class="muted">Best match · ' + esc(r0[1]) + '</div><h2>' + esc(r0[2]) + '</h2><div class="refbody">' + r0[4] + '</div><p class="muted" style="margin:8px 0 0">Rules of thumb for site use. The drawings, specification and engineer govern on a real job.</p></div>';
    if (!ans) h += '<div id="hlib"></div>';
    h += res.length > (r0 ? 1 : 0) ? '<div class="card hres">' + (r0 ? '<div class="muted" style="padding:10px 16px 0">More results</div>' : '') + res.slice(r0 ? 1 : 0).map((r) => '<a class="hr" href="' + r.href + '"><span class="muted">' + esc(r.kind) + '</span><b>' + esc(r.title) + '</b><span>' + snippet(r.body, q) + '</span></a>').join('') + '</div>' : (ans || r0 ? '' : '<div class="card"><p>Nothing in GIRDER matches <b>' + esc(q) + '</b>. Try other words, or search the web below.</p></div>');
    if (!ans) h += '<div id="hwiki"></div>' + webLinks(q);
  } else h += '<div class="card"><p>Search the calculators, the reference library and the site guide. You can also type a conversion (<b>3000 psi to MPa</b>, <b>5 ft 6 in to mm</b>, <b>20 yd3 to m3</b>) or a sum (<b>12 x 3.5 x 0.15</b>).</p></div>';
  shell('search', h);
  bindSearchBox();
  if (!q) $('#hsq').focus();
  if (q && !ans) {
    libSearchInto('#hlib', q); wikiInto('#hwiki', q);
    const gc = gemCfg();
    if (gc.key || looksLikeQuestion(q)) gemAnswerInto('#hgem', q, !!gc.key && gc.auto && looksLikeQuestion(q));
  }
}

// ---- reference library pages
function viewRef(a, b) {
  if (a === 'cat') {
    const c = REF_CATS[+b]; if (!c) return go('#/');
    shell('search', '<div class="muted"><a href="#/">Home</a> › Look things up</div><h1>' + esc(c) + '</h1>' + searchBox('') + '<div class="card hres">' + REF.filter((r) => r[1] === c).map((r) => '<a class="hr" href="#/ref/' + r[0] + '"><b>' + esc(r[2]) + '</b><span>' + esc(strip(r[4]).slice(0, 140)) + '…</span></a>').join('') + '</div>');
    return bindSearchBox();
  }
  const r = REF.find((x) => x[0] === a); if (!r) return go('#/');
  const ci = REF_CATS.indexOf(r[1]), more = REF.filter((x) => x[1] === r[1] && x !== r);
  shell('search', '<div class="muted"><a href="#/">Home</a> › <a href="#/ref/cat/' + ci + '">' + esc(r[1]) + '</a></div><h1>' + esc(r[2]) + '</h1><div class="card refbody">' + r[4] + '<p class="muted" style="margin-top:12px">Rules of thumb for site use. The drawings, specification and engineer govern on a real job.</p></div>' +
    '<div class="card"><h2>More on ' + esc(r[1].toLowerCase()) + '</h2><div class="hlinks">' + more.map((x) => '<a href="#/ref/' + x[0] + '">' + esc(x[2]) + '</a>').join('') + '</div></div>' + webLinks(r[2]));
}

// ---- one materials calculator on its own (no estimate needed)
function mcState() { try { return JSON.parse(localStorage.getItem('girder.mcalc')) || {}; } catch (e) { return {}; } }
function viewMCalc(kind) {
  const K = M.KINDS[kind]; if (!K) return go('#/');
  const st = mcState(), it = { id: 'mc', kind, name: K.label.split(' (')[0], v: Object.assign({}, st[kind] || {}) };
  shell('materials', '<div class="muted"><a href="#/">Home</a> › Materials</div><h1>' + esc(K.icon + ' ' + K.label) + '</h1><div class="calc"><div class="card" id="mcf"></div><div class="res"><div class="card" id="mcr"></div></div></div>');
  const paint = () => {
    const r = M.calcItem(it), tot = M.totals([it], 42.5);
    $('#mcr').innerHTML = '<h2>Materials</h2>' + (tot.length ? '<table>' + tot.map((t) => '<tr><td>' + esc(t.name) + '</td><td style="text-align:right"><b>' + qfmt(t) + '</b> ' + esc(t.unit) + '</td></tr>').join('') + '</table>' : '<p class="muted">Enter the sizes.</p>') +
      '<h3>Working</h3><div class="mwork">' + r.work.map(([a, b]) => '<div><span>' + esc(a) + '</span> ' + esc(b) + '</div>').join('') + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="btn sec sm" id="mcadd">Add to a materials estimate</button><button class="btn sm" id="mctm">Send to TALLYMARK</button><button class="btn light sm" id="mcsh">Share</button><button class="btn light sm" id="mcrs">Reset</button></div>';
    $('#mcadd').onclick = () => mcAdd(it);
    $('#mctm').onclick = () => sendToTallymark(K.label.split(' (')[0], tot);
    $('#mcsh').onclick = async () => { const t = K.label + '\n' + tot.map((x) => x.name + ': ' + qfmt(x) + ' ' + x.unit).join('\n'); try { if (navigator.share) await navigator.share({ title: 'GIRDER', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied'); } } catch (e) { /* cancelled */ } };
    $('#mcrs').onclick = () => { const s = mcState(); delete s[kind]; try { localStorage.setItem('girder.mcalc', JSON.stringify(s)); } catch (e) { /* ignore */ } viewMCalc(kind); };
  };
  const fields = () => {
    $('#mcf').innerHTML = '<h2>Sizes</h2>' + itemFieldsHtml(it);
    $('#mcf').querySelectorAll('[data-f]').forEach((x) => {
      const upd = () => { it.v[x.dataset.f] = x.value; const s = mcState(); s[kind] = it.v; try { localStorage.setItem('girder.mcalc', JSON.stringify(s)); } catch (e) { /* ignore */ } paint(); };
      x.oninput = upd; x.onchange = () => { upd(); if (x.tagName === 'SELECT') fields(); };
    });
  };
  fields(); paint();
}
function mcAdd(it) {
  const list = estimates(), now = new Date().toISOString();
  const addTo = (E1) => { E1.items.push({ id: uid(), kind: it.kind, name: it.name, v: Object.assign({}, it.v) }); E1.updated = new Date().toISOString(); save(); toast('Added to ' + E1.name); go('#/materials/' + E1.id); };
  if (!list.length) { const e = { id: uid(), name: 'Materials estimate 1', projectId: '', bag: 42.5, items: [], rates: {}, created: now, updated: now }; list.push(e); return addTo(e); }
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = '<div class="modal"><h2>Add to which estimate?</h2><div style="display:flex;flex-direction:column;gap:8px;margin:10px 0">' + list.map((e) => '<button class="btn sec" data-ee="' + e.id + '" style="justify-content:flex-start">' + esc(e.name) + '</button>').join('') + '<button class="btn light" data-new>＋ A new estimate</button></div><button class="btn light" data-n>Cancel</button></div>';
  document.body.appendChild(bg);
  bg.querySelector('[data-n]').onclick = () => bg.remove();
  bg.querySelector('[data-new]').onclick = () => { bg.remove(); const e = { id: uid(), name: 'Materials estimate ' + (list.length + 1), projectId: '', bag: 42.5, items: [], rates: {}, created: now, updated: now }; list.push(e); addTo(e); };
  bg.querySelectorAll('[data-ee]').forEach((b) => { b.onclick = () => { bg.remove(); addTo(list.find((e) => e.id === b.dataset.ee)); }; });
}

// ---------------------------------------------------------------- send quantities to TALLYMARK
// GIRDER puts the materials list in a cloud "outbox" under a link code; TALLYMARK's
// "From GIRDER" reads it with the same code and adds each send as a section to price.
function tmCode() {
  let c = ''; try { c = localStorage.getItem('girder.tmcode') || ''; } catch (e) { /* ignore */ }
  if (!c) { c = syncCfg().code || newSyncCode(); try { localStorage.setItem('girder.tmcode', c); } catch (e) { /* ignore */ } }
  return c;
}
async function outboxGet(code) {
  const r = await fetch(SB_URL + '/rest/v1/' + SB_TABLE + '?select=data&code=eq.' + encodeURIComponent('girder-out:' + code), { headers: { apikey: SB_KEY, Accept: 'application/json' }, cache: 'no-store' });
  if (!r.ok) throw new Error('cloud ' + r.status); const a = await r.json(); return (a && a[0] && a[0].data) || { app: 'GIRDER', items: [] };
}
async function outboxPut(code, data) {
  const r = await fetch(SB_URL + '/rest/v1/' + SB_TABLE + '?on_conflict=code', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ code: 'girder-out:' + code, data, updated_at: new Date().toISOString() }]) });
  if (!r.ok) throw new Error('cloud ' + r.status);
}
const tmUnit = (u) => /^bags/.test(u) ? 'bag' : u.replace(' (one use)', '').replace('³', '3').replace('²', '2');
async function sendToTallymark(title, totals) {
  const lines = totals.filter((t) => t.qty > 0).map((t) => ({ desc: t.name, unit: tmUnit(t.unit), qty: /bags|sheets|pieces|no\.|rolls|sets/.test(t.unit) ? Math.ceil(t.qty) : Math.round(t.qty * 100) / 100 }));
  if (!lines.length) { toast('Nothing to send yet'); return; }
  const code = tmCode();
  try {
    toast('Sending…');
    const box = await outboxGet(code); box.app = 'GIRDER'; box.items = (box.items || []).slice(-49);
    box.items.push({ id: uid(), at: new Date().toISOString(), title, from: DB.settings.name || '', lines });
    await outboxPut(code, box);
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal"><h2>Sent to TALLYMARK</h2><p><b>' + esc(title) + '</b> — ' + lines.length + ' line' + (lines.length > 1 ? 's' : '') + ' are waiting in TALLYMARK.</p><p>In TALLYMARK open the estimate, go to the bills and tap <b>From GIRDER</b>. The first time it asks for this link code:</p><div class="tmcode">' + esc(code) + '</div><p class="muted">Each send arrives as its own section, ready to price.</p><button class="btn" data-ok>OK</button></div>';
    document.body.appendChild(bg); bg.querySelector('[data-ok]').onclick = () => bg.remove();
  } catch (e) { toast('Could not reach the cloud. Check the internet connection.'); }
}

// ---------------------------------------------------------------- measure log
// Measurements taken on site, fed into the materials calculators.
const measures = () => (DB.measures = DB.measures || []);
const MEAS = { // [length, width, height/depth, count] field keys; A = area field (length × width)
  concrete: ['L', 'W', 'D', 'n'], slabgrade: ['L', 'W'], strip: ['Lt'], pad: ['B', 'Lf', 'D'], excav: ['L', 'W', 'D'], walls: ['L', null, 'H'], render: ['L', null, 'H'],
  screed: 'A', tiles: 'A', paint: 'A', roof: ['L', 'W'], flatroof: ['L', 'W'], stairs: [null, 'W', 'H', 'n'], gutters: ['L', 'W'], ceiling: ['L', 'W', 'H', 'n'],
  fence: ['L', null, 'H'], paving: ['L', 'W'], openings: 'list', slopedexc: ['L', 'W', 'D', 'n']
};
const SUMMABLE = { strip: 1, walls: 1, render: 1, fence: 1, screed: 1, tiles: 1, paint: 1, openings: 1 };
function logDim(s) {
  s = String(s || '').trim(); if (!s) return null;
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft)\s*-?\s*(\d+(?:\.\d+)?)?(?:\s+(\d+)\/(\d+))?\s*(?:"|in)?$/i); if (m) return (+m[1] * 12 + (+m[2] || 0) + (m[3] ? m[3] / m[4] : 0)) * 0.0254;
  m = s.match(/^(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?\s*(?:"|in)$/i); if (m) return (+m[1] + (m[2] ? m[2] / m[3] : 0)) * 0.0254;
  m = s.match(/^(\d+(?:\.\d+)?)\s*mm$/i); if (m) return +m[1] / 1000;
  m = s.match(/^(\d+(?:\.\d+)?)\s*m?$/i); if (m) return +m[1] > 30 ? +m[1] / 1000 : +m[1];
  return NaN;
}
const dimTxt = (m) => m == null ? '' : fmLen(m);
function fmLen(m) { const inch = m / 0.0254, ft = Math.floor(inch / 12 + 1e-9), i = Math.round((inch - ft * 12) * 4) / 4; return nice(m, 4) + ' m (' + (i === 12 ? (ft + 1) + "'-0\"" : ft + "'-" + i + '"') + ')'; }
function viewLog() {
  const list = measures();
  const sites = Array.from(new Set(list.map((x) => x.site).filter(Boolean))).sort();
  const st = (() => { try { return JSON.parse(sessionStorage.getItem('girder.logf')) || {}; } catch (e) { return {}; } })();
  const sel = new Set(st.sel || []), site = st.site || '';
  const shown = list.filter((x) => !site || x.site === site).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  shell('calc', '<div class="muted"><a href="#/">Home</a></div><h1>Measure log</h1>' +
    '<div class="card"><h2>Add a measurement</h2><div class="fg">' +
    '<label class="f"><span>School or site</span><input id="lsite" list="lsites" value="' + esc(st.lastSite || '') + '" placeholder="e.g. Grants High"><datalist id="lsites">' + sites.map((s) => '<option value="' + esc(s) + '">').join('') + '</datalist></label>' +
    '<label class="f"><span>What it is</span><input id="lname" placeholder="e.g. Classroom 3 floor"></label>' +
    '<label class="f"><span>Length</span><input id="lL" placeholder="m, mm or 12\'6&quot;"></label><label class="f"><span>Width</span><input id="lW" placeholder="optional"></label>' +
    '<label class="f"><span>Height or depth</span><input id="lH" placeholder="optional"></label><label class="f"><span>How many</span><input id="ln" inputmode="decimal" value="1"></label>' +
    '<label class="f"><span>Note</span><input id="lnote" placeholder="optional"></label></div><button class="btn" id="ladd">Add to the log</button>' +
    info('How to type sizes', '<p>Type metres (3.6), millimetres (3600 or 3600mm) or feet and inches (12\'6", 12 ft 6 in, 150"). Numbers over 30 are taken as millimetres. Tick measurements below and tap <b>Use in a calculator</b> to fill the sizes in for you.</p>') + '</div>' +
    '<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Measurements</h2><select id="lsf"><option value="">All sites</option>' + sites.map((s) => '<option' + (s === site ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select></div>' +
    (shown.length ? '<div class="lrows">' + shown.map((x) => '<label class="lrow"><input type="checkbox" data-sel="' + x.id + '"' + (sel.has(x.id) ? ' checked' : '') + '><div><b>' + esc(x.name || 'Measurement') + '</b>' + (x.n > 1 ? ' × ' + x.n : '') + '<div class="muted">' + esc([x.site, x.L != null ? 'L ' + dimTxt(x.L) : '', x.W != null ? 'W ' + dimTxt(x.W) : '', x.H != null ? 'H ' + dimTxt(x.H) : '', x.L != null && x.W != null ? 'area ' + nice(x.L * x.W * (x.n || 1), 4) + ' m²' : '', x.note].filter(Boolean).join(' · ')) + '</div></div><button class="x" data-del="' + x.id + '" title="Delete">✕</button></label>').join('') + '</div>' +
      '<div class="row" style="margin-top:10px"><button class="btn sec" id="luse">Use in a calculator (' + sel.size + ' ticked)</button><button class="btn light" id="lshare">Share the list</button></div>' : '<p class="muted">No measurements yet.</p>') + '</div>');
  const keep = (o) => { try { sessionStorage.setItem('girder.logf', JSON.stringify(Object.assign(st, o))); } catch (e) { /* ignore */ } };
  $('#lsf').onchange = (e) => { keep({ site: e.target.value }); viewLog(); };
  $('#ladd').onclick = () => {
    const vals = ['L', 'W', 'H'].map((k) => logDim($('#l' + k).value));
    if (vals.some((v) => Number.isNaN(v))) { toast('A size could not be read — try 3.6, 3600 or 12\'6"'); return; }
    if (vals.every((v) => v == null)) { toast('Enter at least one size'); return; }
    const now = new Date().toISOString(), s = $('#lsite').value.trim();
    measures().push({ id: uid(), site: s, name: $('#lname').value.trim(), L: vals[0], W: vals[1], H: vals[2], n: parseFloat($('#ln').value) || 1, note: $('#lnote').value.trim(), created: now, updated: now });
    save(); keep({ lastSite: s }); toast('Added'); viewLog();
  };
  document.querySelectorAll('[data-sel]').forEach((c) => { c.onchange = () => { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); keep({ sel: [...sel] }); $('#luse').textContent = 'Use in a calculator (' + sel.size + ' ticked)'; }; });
  document.querySelectorAll('[data-del]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); const x = list.find((y) => y.id === b.dataset.del); confirmBox('Delete <b>' + esc(x.name || 'this measurement') + '</b>?', 'Delete', () => { DB.measures = list.filter((y) => y !== x); DB.deleted = DB.deleted || []; DB.deleted.push({ id: x.id, at: new Date().toISOString() }); sel.delete(x.id); keep({ sel: [...sel] }); save(); viewLog(); }); }; });
  if ($('#lshare')) $('#lshare').onclick = async () => { const t = 'Measurements' + (site ? ' — ' + site : '') + '\n' + shown.map((x) => '• ' + (x.name || 'Measurement') + (x.n > 1 ? ' × ' + x.n : '') + ': ' + ['L', 'W', 'H'].filter((k) => x[k] != null).map((k) => k + ' ' + dimTxt(x[k])).join(', ')).join('\n'); try { if (navigator.share) await navigator.share({ title: 'GIRDER', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied'); } } catch (e) { /* cancelled */ } };
  if ($('#luse')) $('#luse').onclick = () => {
    const picked = list.filter((x) => sel.has(x.id)); if (!picked.length) { toast('Tick one or more measurements first'); return; }
    const kinds = Object.entries(M.KINDS).filter(([k]) => MEAS[k] && (picked.length === 1 || SUMMABLE[k]));
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal" style="max-height:85vh;overflow:auto"><h2>Use ' + (picked.length > 1 ? picked.length + ' measurements' : '"' + esc(picked[0].name || 'measurement') + '"') + ' in…</h2>' + (picked.length > 1 ? '<p class="muted">Several measurements are added together, so only calculators that use a total length or area are listed.</p>' : '') + '<div style="display:flex;flex-direction:column;gap:6px;margin:10px 0">' + kinds.map(([k, K]) => '<button class="btn light" data-k="' + k + '" style="justify-content:flex-start">' + esc(K.icon + ' ' + K.label) + '</button>').join('') + '</div><button class="btn light" data-n>Cancel</button></div>';
    document.body.appendChild(bg); bg.querySelector('[data-n]').onclick = () => bg.remove();
    bg.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { bg.remove(); logToCalc(b.dataset.k, picked); }; });
  };
}
function logToCalc(kind, picked) {
  const map = MEAS[kind], v = {}, r3 = (x) => String(Math.round(x * 1000) / 1000), area = (x) => (x.L || 0) * (x.W != null ? x.W : (x.H || 0)) * (x.n || 1);
  if (map === 'A') { v.A = r3(picked.reduce((a, x) => a + area(x), 0)); if (kind === 'render') v.mode = 'area'; }
  else if (map === 'list') v.list = picked.map((x, i) => (x.name || 'O' + (i + 1)).replace(/\s+/g, '-') + ' ' + r3(x.L || 0) + ' x ' + r3(x.H != null ? x.H : x.W || 0) + ' x ' + (x.n || 1) + (/win|louv/i.test(x.name || '') ? (/louv/i.test(x.name) ? ' louvre' : ' window') : ' door')).join('\n');
  else {
    const [kL, kW, kH, kN] = map, one = picked[0];
    if (kL) v[kL] = r3(picked.length > 1 ? picked.reduce((a, x) => a + (x.L || 0) * (x.n || 1), 0) : (one.L || 0));
    if (kW && one.W != null) v[kW] = r3(one.W);
    if (kH && one.H != null) v[kH] = r3(one.H);
    if (kN && picked.length === 1 && one.n > 1) v[kN] = String(one.n);
    if (kind === 'render' || kind === 'walls') v.mode = 'walls';
  }
  const s = mcState(); s[kind] = Object.assign({}, s[kind] || {}, v); try { localStorage.setItem('girder.mcalc', JSON.stringify(s)); } catch (e) { /* ignore */ }
  toast('Sizes filled in — check them'); go('#/m/' + kind);
}
