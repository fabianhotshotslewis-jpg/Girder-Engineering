// ---------------------------------------------------------------- DRAWING TEXT READER
// Reads the text of a structural drawing (schedules, notes, callouts) and pulls out the
// elements GIRDER can check: pad footings, columns, beams, lintels and slabs, with their
// sizes, bars, concrete strength and cover. Pure functions: no screen code here.
const DP = (() => {
  const IN = 25.4;
  // Join text pieces that sit on the same line of a page into rows
  function rows(items) {
    const byPage = {};
    for (const it of items) { if (!it.str || !it.str.trim()) continue; (byPage[it.page] = byPage[it.page] || []).push(it); }
    const out = [];
    for (const pg of Object.keys(byPage)) {
      const list = byPage[pg].sort((a, b) => b.y - a.y || a.x - b.x), groups = [];
      for (const it of list) {
        const h = Math.max(it.h || 8, 4), g = groups.find((r) => Math.abs(r.y - it.y) < h * 0.55);
        if (g) g.items.push(it); else groups.push({ y: it.y, h, items: [it] });
      }
      for (const g of groups) {
        g.items.sort((a, b) => a.x - b.x);
        // split a line into separate rows where there is a wide gap (two notes side by side)
        let cur = [];
        const flush = () => { if (!cur.length) return; const x1 = cur[0].x, last = cur[cur.length - 1]; out.push({ page: +pg, y: g.y, h: g.h, x: x1, x2: last.x + (last.w || last.str.length * g.h * 0.5), text: cur.map((c) => c.str).join(' ').replace(/\s+/g, ' ').trim() }); cur = []; };
        for (const it of g.items) {
          if (cur.length) { const p = cur[cur.length - 1], gap = it.x - (p.x + (p.w || p.str.length * g.h * 0.5)); if (gap > g.h * 12) flush(); }
          cur.push(it);
        }
        flush();
      }
    }
    return out.sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  }

  // ---- numbers and units
  function feetIn(t) { // 5'-0", 1'-6 1/2", 12", 4 1/2"
    let m = t.match(/^(\d+)\s*'\s*-?\s*(\d+(?:\.\d+)?)?(?:\s+(\d)\/(\d))?\s*"?$/);
    if (m) return (+m[1] * 12 + (+m[2] || 0) + (m[3] ? m[3] / m[4] : 0)) * IN;
    m = t.match(/^(\d+(?:\.\d+)?)(?:\s+(\d)\/(\d))?\s*("|in\.?|inch(?:es)?)$/i);
    if (m) return (+m[1] + (m[2] ? m[2] / m[3] : 0)) * IN;
    return null;
  }
  const DIM = String.raw`(\d+\s*'\s*-?\s*\d*(?:\.\d+)?(?:\s+\d\/\d)?\s*"?|\d+(?:\.\d+)?(?:\s+\d\/\d)?\s*(?:"|in\b)|\d+(?:\.\d+)?)`;
  const X = String.raw`\s*(?:x|X|×|\*|by)\s*`;
  function toMM(raw, unitAfter, allSmall) {
    const f = feetIn(raw.trim()); if (f != null) return f;
    let n = parseFloat(raw); if (!isFinite(n)) return null;
    if (/^m\b/i.test(unitAfter || '') && !/^mm/i.test(unitAfter || '')) return n * 1000;
    if (/^(ft|')/i.test(unitAfter || '')) return n * 304.8;
    if (/^(in|")/i.test(unitAfter || '')) return n * IN;
    if (allSmall && n < 10 && /\./.test(raw)) return n * 1000; // 1.5 x 1.5 (metres)
    return n;
  }
  // all A x B (x C) size groups in a row, in mm
  function sizes(text) {
    const re = new RegExp(DIM + X + DIM + '(?:' + X + DIM + ')?\\s*(mm|m\\b|ft|in\\b|")?', 'g'), out = [];
    let m;
    while ((m = re.exec(text))) {
      const parts = [m[1], m[2], m[3]].filter(Boolean), unit = m[4] || '';
      const small = parts.every((p) => parseFloat(p) < 10 && !/['"]/.test(p));
      const mm = parts.map((p) => toMM(p, unit, small));
      if (mm.some((v) => v == null || v < 50 || v > 20000)) continue;
      out.push({ mm, at: m.index, raw: m[0] });
    }
    return out;
  }
  function thick(text) { // 150 THK, 150mm thick, 6" THK, SLAB 150, 300 DEEP
    let m = text.match(new RegExp(DIM + '\\s*(mm|in\\b|")?\\s*(?:THK|THICK|DEEP|DP|D\\b|DEPTH)', 'i'));
    if (m) return toMM(m[1], m[2] || '');
    m = text.match(/(?:THK|THICKNESS|DEPTH|h)\s*[=:]?\s*(\d+(?:\.\d+)?)\s*(mm|in\b|")?/i);
    if (m) return toMM(m[1], m[2] || '');
    return null;
  }
  function spanOf(text) {
    let m = text.match(/(?:SPAN|L)\s*[=:]\s*(\d+(?:\.\d+)?)\s*(mm|m\b|ft|')?/i);
    if (!m) return null;
    const v = toMM(m[1], m[2] || (parseFloat(m[1]) < 30 ? 'm' : 'mm'));
    return v && v > 500 && v < 20000 ? v / 1000 : null;
  }

  // ---- bars
  const METRIC = [8, 10, 12, 16, 20, 25, 32];
  function barId(prefix, n) {
    n = +n;
    if (prefix === '#') return n >= 3 && n <= 9 ? '#' + n : null;
    if (n < 6 || n > 40) return null;
    if (n === 6) return '8';
    return String(METRIC.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)));
  }
  const BP = String.raw`(#|Y|T|H|R|D|N|Ø|Φ|φ|M)\s*(\d{1,2})(?:\s*mm)?`;
  function counts(text) { // 4-Y16, 4Y16, 4 no. T12, 4#5, 3 - #6, 4 x 16mm
    const out = [], re = new RegExp(String.raw`(?:^|[^\d#.@])(\d{1,2})\s*(?:no\.?s?|nr\.?)?\s*(?:[-–x×]\s*)?` + BP + String.raw`(?!\s*(?:@|at\s))`, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const id = barId(m[2] === '#' ? '#' : 'm', m[3]); const n = +m[1];
      if (!id || n < 1 || n > 40) continue;
      if (/^m$/i.test(m[2]) && !/mm/i.test(m[0])) continue;
      out.push({ n, id, at: m.index });
    }
    const re2 = /(\d{1,2})\s*[-–x×]\s*(\d{2})\s*mm\s*(?:dia|Ø|bars?)?/gi; // 4 x 16mm bars
    while ((m = re2.exec(text))) { const id = barId('m', m[2]); if (id && !out.some((o) => Math.abs(o.at - m.index) < 3)) out.push({ n: +m[1], id, at: m.index }); }
    return out.sort((a, b) => a.at - b.at);
  }
  function spacings(text) { // Y12@150, T10 @ 200 c/c, #4@12", R10-200, 12mm @ 150
    const out = [], re = new RegExp(String.raw`(?:` + BP + String.raw`|(\d{1,2})\s*mm\s*(?:dia\.?|Ø)?)\s*(?:@|at|-|–)\s*(\d+(?:\.\d+)?)\s*(mm|"|in\b|c\/c|cc|crs|ctrs|o\.?c\.?)?`, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const imp = m[1] === '#';
      const id = m[3] ? barId('m', m[3]) : barId(imp ? '#' : 'm', m[2]);
      if (!id) continue;
      if (m[1] && /^m$/i.test(m[1])) continue;
      let s = +m[4];
      if (m[5] === '"' || /^in/i.test(m[5] || '') || (imp && s <= 24)) s = s * IN;
      if (!/[@]|\bat\b/i.test(m[0]) && !m[5] && s < 75) continue;
      if (s < 50 || s > 600) continue;
      out.push({ id, s: Math.round(s), at: m.index, raw: m[0] });
    }
    return out;
  }

  // ---- notes
  function fcOf(text, code) {
    let m = text.match(/(\d{4})\s*psi/i); if (m && +m[1] >= 2000 && +m[1] <= 8000) return +m[1] * 0.006894757;
    m = text.match(/(\d(?:\.\d)?)\s*ksi/i); if (m && /conc|f'?c|strength/i.test(text)) return +m[1] * 6.894757;
    m = text.match(/f'?\s*c\s*[=:]?\s*(\d{2}(?:\.\d)?)\s*(?:MPa|N\/mm)/i); if (m) return +m[1];
    m = text.match(/\bC\s?(\d{2})\s*\/\s*(\d{2})\b/); if (m && +m[1] >= 12 && +m[1] <= 60) return code === 'BS' ? +m[2] : +m[1];
    m = text.match(/\b(?:C|G|GRADE|CLASS)\s?(\d{2})\b/i); if (m && +m[1] >= 15 && +m[1] <= 60 && /conc|grade|class|mix|strength|\bC\d{2}\b/i.test(text)) return code === 'BS' ? +m[1] : +m[1] * 0.8;
    m = text.match(/(\d{2}(?:\.\d)?)\s*(?:MPa|N\/mm\s*2|N\/mm²)/i); if (m && /conc|strength|grade|f'?c|cylinder|cube|28/i.test(text) && +m[1] >= 15 && +m[1] <= 60) return /cube/i.test(text) && code !== 'BS' ? +m[1] * 0.8 : +m[1];
    return null;
  }
  function coverOf(text) {
    if (!/cover/i.test(text)) return null;
    let m = text.match(/cover[^0-9]{0,25}(\d{2,3})\s*(?:mm)?/i) || text.match(/(\d{2,3})\s*mm\s*(?:clear\s*)?cover/i);
    if (m && +m[1] >= 15 && +m[1] <= 100) return +m[1];
    m = text.match(/(\d(?:\.\d+)?(?:\s+\d\/\d)?)\s*("|in\b)\s*(?:clear\s*)?cover/i) || text.match(/cover[^0-9]{0,25}(\d(?:\.\d+)?(?:\s+\d\/\d)?)\s*("|in\b)/i);
    if (m) { const v = feetIn(m[1] + '"'); if (v >= 15 && v <= 100) return Math.round(v); }
    return null;
  }
  function qaOf(text) {
    if (!/bearing|soil|allowable|ground/i.test(text)) return null;
    let m = text.match(/(\d{2,3}(?:\.\d+)?)\s*(?:kPa|kN\s*\/\s*m\s*2|kN\/m²|kN\/sq\.?\s*m)/i); if (m && +m[1] >= 30 && +m[1] <= 800) return +m[1];
    m = text.match(/(\d{3,5}(?:,\d{3})?)\s*psf/i); if (m) { const v = parseFloat(m[1].replace(',', '')) * 0.04788; if (v >= 30 && v <= 800) return Math.round(v); }
    m = text.match(/(\d(?:\.\d+)?)\s*ksf/i); if (m) { const v = +m[1] * 47.88; if (v >= 30 && v <= 800) return Math.round(v); }
    m = text.match(/(\d(?:\.\d+)?)\s*(?:tons?|T)\s*\/\s*(?:sq\.?\s*ft|ft2|ft²)/i); if (m) { const v = +m[1] * 95.76; if (v >= 30 && v <= 800) return Math.round(v); }
    return null;
  }

  // ---- element marks
  const KIND = [
    [/\b(?:PAD\s*)?(?:FOOTING|FTG|BASE|PAD)\b/i, 'footing'], [/\bLINTEL\b/i, 'lintel'], [/\b(?:COLUMN|COL)\b/i, 'column'],
    [/\bSLAB\b/i, 'slab'], [/\b(?:BEAM|BM)\b/i, 'beam']
  ];
  const PFX = { F: 'footing', PF: 'footing', BF: 'footing', FT: 'footing', B: 'beam', GB: 'beam', RB: 'beam', TB: 'beam', FB: 'beam', SB: 'beam', C: 'column', COL: 'column', L: 'lintel', LT: 'lintel', LN: 'lintel', LB: 'lintel', S: 'slab', SL: 'slab', FS: 'slab', RS: 'slab' };
  const MARK = /\b(PF|BF|FT|GB|RB|TB|FB|SB|COL|LT|LN|LB|SL|FS|RS|F|B|C|L|S)\s?-?\s?(\d{1,2}[A-Z]?)\b/g;
  function markOf(text) {
    MARK.lastIndex = 0; let m;
    while ((m = MARK.exec(text))) {
      const p = m[1].toUpperCase(), num = parseInt(m[2], 10);
      if (p === 'C' && num >= 15 && /conc|grade|mpa|psi|class|mix|\//i.test(text.slice(m.index, m.index + 12) + text)) continue; // C25 is concrete
      if ((p === 'S' || p === 'B') && /^(\d{2,})$/.test(m[2]) && num > 30) continue;
      return { mark: p + num + (m[2].replace(/^\d+/, '')), el: PFX[p], at: m.index };
    }
    return null;
  }
  function kindOf(text) { for (const [re, k] of KIND) if (re.test(text)) return k; return null; }
  const hasBars = (t) => counts(t).length || spacings(t).length;

  // Build one element from its own row (and up to two rows below it, for schedules that wrap)
  function element(el, mark, text, more, code) {
    const all = text + ' ' + (more || ''), sz = sizes(text).concat(sizes(more || '')), v = {}, d = {}, read = [];
    const put = (o, k, val, lab) => { if (val == null || !isFinite(val)) return; o[k] = String(Math.round(val * 1000) / 1000); read.push(lab || k); };
    const th = thick(all), cs = counts(all), sp = spacings(all);
    const link = sp.find((x) => /link|stirr|tie|lks|lk\b|stp/i.test(all.slice(Math.max(0, x.at - 25), x.at + x.raw.length + 25))) || null;
    if (el === 'footing') {
      const s3 = sz.find((x) => x.mm.length === 3) || sz.find((x) => x.mm.length === 2 && x.mm[0] >= 500);
      if (s3) {
        put(v, 'B', s3.mm[0] / 1000, 'width'); put(v, 'Lf', s3.mm[1] / 1000, 'length');
        if (s3.mm[2]) put(v, 'h', s3.mm[2], 'thickness'); else if (th) put(v, 'h', th, 'thickness');
      } else if (th) put(v, 'h', th, 'thickness');
      const main = sp.find((x) => x !== link) || null;
      if (main) { d.bar = main.id; put(d, 's', main.s, 'bars'); }
      else if (cs.length && v.B) { d.bar = cs[0].id; put(d, 's', (+v.B * 1000 - 150) / Math.max(cs[0].n - 1, 1), 'bars'); }
    } else if (el === 'column') {
      const s2 = sz.find((x) => x.mm.length >= 2 && x.mm[0] <= 1500);
      if (s2) { put(v, 'b', s2.mm[0], 'width'); put(v, 'h', s2.mm[1], 'depth'); }
      if (cs.length) { const c = cs.reduce((a, b) => (b.n * E.bar(b.id).a > a.n * E.bar(a.id).a ? b : a)); put(d, 'nb', c.n, 'main bars'); d.bar = c.id; }
      const lk = link || sp[0]; if (lk) { d.link = lk.id; put(d, 's', lk.s, 'links'); }
    } else if (el === 'beam' || el === 'lintel') {
      const s2 = sz.find((x) => x.mm.length >= 2 && x.mm[0] <= 1500 && x.mm[1] <= 2000);
      if (s2) {
        const w = Math.min(s2.mm[0], s2.mm[1]), h = Math.max(s2.mm[0], s2.mm[1]);
        if (el === 'lintel') { v.bt = String([100, 150, 200].reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))); read.push('width'); put(v, 'h', h, 'depth'); }
        else { put(v, 'b', w, 'width'); put(v, 'h', h, 'depth'); }
      }
      const L = spanOf(all); if (L) { if (el === 'lintel') put(v, 'open', L, 'opening'); else put(v, 'L', L, 'span'); }
      // top and bottom bars: labels first, otherwise the bigger group is the bottom
      const lab = (c) => {
        const before = all.slice(Math.max(0, c.at - 12), c.at + 1), after = all.slice(c.at, c.at + 22).replace(/^\s*\d{1,2}\s*[-–x×]?\s*\S+/, '');
        const tb = (t, last) => { const re = /\b(BOT|BTM|BOTTOM|TOP)\b/gi; let m, k = ''; while ((m = re.exec(t))) { k = /TOP/i.test(m[1]) ? 't' : 'b'; if (!last) break; } return k; };
        return tb(before, true) || (/^\s*(BOT|BTM|BOTTOM|TOP)\b/i.test(after) ? tb(after, false) : '');
      };
      let bot = cs.find((c) => lab(c) === 'b'), top = cs.find((c) => lab(c) === 't' && c !== bot);
      if (!bot && cs.length) { const rest = cs.filter((c) => c !== top); bot = rest.length ? rest.reduce((a, b) => (b.n * E.bar(b.id).a > a.n * E.bar(a.id).a ? b : a)) : null; }
      if (!top && cs.length > 1) top = cs.find((c) => c !== bot);
      if (bot) { put(d, 'nbot', bot.n, 'bottom bars'); d.bbot = bot.id; }
      if (top) { put(d, 'ntop', top.n, 'top bars'); d.btop = top.id; }
      const lk = link || sp[0]; if (lk) { d.link = lk.id; put(d, 's', lk.s, 'links'); }
    } else if (el === 'slab') {
      if (th) put(v, 't', th, 'thickness');
      else { const m = all.match(/SLAB[^0-9]{0,12}(\d{3})\b/i); if (m && +m[1] >= 90 && +m[1] <= 400) put(v, 't', +m[1], 'thickness'); }
      const s2 = sz.find((x) => x.mm.length === 2 && x.mm[0] >= 1000);
      if (s2) { put(v, 'Lx', Math.min(...s2.mm) / 1000, 'short span'); put(v, 'Ly', Math.max(...s2.mm) / 1000, 'long span'); }
      const ms = sp.filter((x) => x !== link);
      if (ms[0]) { d.bar = ms[0].id; put(d, 's', ms[0].s, 'main bars'); }
      const ew = /\b(?:E\.?W\.?|EACH WAY|B\.?W\.?|BOTH WAYS)\b/i.test(all);
      const dist = ms[1] || (ew ? ms[0] : null);
      if (dist) { d.dbar = dist.id; put(d, 'ds', dist.s, 'distribution bars'); }
    }
    const fc = fcOf(all, code); if (fc) put(d, 'fc', fc, 'concrete strength');
    const cv = coverOf(all); if (cv) put(d, 'cover', cv, 'cover');
    return { el, mark, v, d, read, text: (text + (more ? ' | ' + more : '')).slice(0, 240) };
  }
  const useful = (e) => {
    const r = e.read;
    if (e.el === 'footing') return r.includes('width') || (r.includes('thickness') && r.includes('bars'));
    if (e.el === 'column') return r.includes('width') || r.includes('main bars');
    if (e.el === 'slab') return r.includes('thickness') && (r.includes('main bars') || /slab/i.test(e.text));
    return r.includes('depth') || r.includes('bottom bars');
  };

  // Read a whole drawing. items: [{page,x,y,w,h,str}]. Returns notes and elements.
  function read(items, code) {
    const R = rows(items), notes = { fc: null, cover: {}, qa: null, src: {} }, found = [];
    const coverKind = (t) => kindOf(t) || (/foot|found|base/i.test(t) ? 'footing' : /column/i.test(t) ? 'column' : /beam/i.test(t) ? 'beam' : /slab/i.test(t) ? 'slab' : 'all');
    for (const r of R) {
      const f = fcOf(r.text, code); if (f && !notes.fc && !markOf(r.text)) { notes.fc = Math.round(f * 10) / 10; notes.src.fc = r.text; }
      const q = qaOf(r.text); if (q && !notes.qa) { notes.qa = q; notes.src.qa = r.text; }
      if (!notes.code) { if (/ACI\s*318|IBC|UBC/i.test(r.text)) notes.code = 'ACI'; else if (/BS\s*8110/i.test(r.text)) notes.code = 'BS'; else if (/EN\s*1992|Eurocode/i.test(r.text)) notes.code = 'EC'; }
      if (/cover/i.test(r.text)) {
        // "COVER: FOOTINGS 75, COLUMNS 40, BEAMS 40, SLABS 25" or "75mm cover to footings"
        const parts = r.text.split(/[,;]/);
        for (const p of parts) { const v = coverOf(/cover/i.test(p) ? p : 'cover ' + p); if (v) { const k = coverKind(p); if (!notes.cover[k]) notes.cover[k] = v; } }
      }
    }
    for (let i = 0; i < R.length; i++) {
      const r = R[i], mk = markOf(r.text), kd = kindOf(r.text);
      const el = (kd && mk && kd !== mk.el && mk.el !== 'footing' ? kd : null) || (mk && mk.el) || null;
      if (!el) continue;
      // following rows on the same page that carry bars but no new mark
      let more = '';
      for (let j = i + 1; j < Math.min(R.length, i + 3); j++) {
        const n = R[j]; if (n.page !== r.page || Math.abs(n.y - r.y) > r.h * 4 || markOf(n.text)) break;
        if (hasBars(n.text) || thick(n.text)) more += ' ' + n.text; else break;
      }
      const e = element(el, mk ? mk.mark : el.toUpperCase(), r.text, more.trim(), code);
      if (!useful(e)) continue;
      e.page = r.page; e.rect = { page: r.page, x: r.x, y: r.y, x2: r.x2, h: r.h };
      const same = found.find((f) => f.mark === e.mark && f.el === e.el);
      if (same) { for (const k of Object.keys(e.v)) if (same.v[k] == null) same.v[k] = e.v[k]; for (const k of Object.keys(e.d)) if (same.d[k] == null) same.d[k] = e.d[k]; same.read = Array.from(new Set(same.read.concat(e.read))); continue; }
      found.push(e);
    }
    for (const e of found) {
      const cv = notes.cover[e.el] || (e.el === 'lintel' ? notes.cover.beam : null) || notes.cover.all;
      if (cv && e.d.cover == null) { e.d.cover = String(cv); e.read.push('cover (from notes)'); }
      if (notes.fc && e.d.fc == null) { e.d.fc = String(notes.fc); e.read.push('concrete strength (from notes)'); }
    }
    return { rows: R, notes, elements: found, chars: items.reduce((a, b) => a + (b.str || '').trim().length, 0) };
  }
  return { rows, read, element, sizes, counts, spacings, fcOf, coverOf, qaOf, markOf, kindOf, feetIn };
})();
