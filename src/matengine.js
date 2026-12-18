/* GIRDER materials estimator — quantities of site materials from sizes and mix ratios. */
(function (root) {
'use strict';
const num = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
const CEM_DENSITY = 1440;          // kg/m³ loose cement
const DRY_CONC = 1.54, DRY_MORT = 1.33; // dry volume per m³ of wet concrete / mortar
const FT = 0.3048, YD3 = 0.764554857984, GAL = 3.785411784;

const CONC_MIXES = [['1:1.5:3', '1 : 1.5 : 3 — structural (about 25 MPa / 3500 psi)'], ['1:2:3', '1 : 2 : 3 — core fill and small sections'], ['1:2:4', '1 : 2 : 4 — general (about 20 MPa / 3000 psi)'], ['1:3:6', '1 : 3 : 6 — blinding and mass concrete']];
const MORT_MIXES = [['2', '1 : 2'], ['3', '1 : 3'], ['4', '1 : 4'], ['5', '1 : 5'], ['6', '1 : 6']];
const COATS = [['none', 'None', 0, 0], ['dash', 'Roughcast / spatterdash', 2, 5], ['scratch', 'Scratch (first) coat', 3, 10], ['render', 'Render / float coat', 4, 12], ['finish', 'Finish / setting coat', 5, 6], ['plaster', 'Single-coat plaster', 4, 15]];
const BLOCKS = [['100', '4 in (100 mm)', 0.006], ['150', '6 in (150 mm)', 0.013], ['200', '8 in (200 mm)', 0.019]];
const TIMBER = [['2x3', '2 × 3'], ['2x4', '2 × 4'], ['2x6', '2 × 6'], ['2x8', '2 × 8'], ['2x10', '2 × 10'], ['1x8', '1 × 8'], ['steel', 'Steel C-purlin']];
const STOCK_FT = [['12', '12 ft'], ['14', '14 ft'], ['16', '16 ft'], ['20', '20 ft']];

function ratio(mix) { const p = String(mix).split(':').map(Number); return p.length === 3 && p.every((x) => x > 0) ? p : [1, 2, 4]; }
function concrete(L, vol, mix, label) {
  const [c, s, a] = ratio(mix), t = c + s + a, dry = vol * DRY_CONC;
  const cem = dry * c / t * CEM_DENSITY;
  L.push({ k: 'cement', name: 'Cement', unit: 'kg', qty: cem, from: label });
  L.push({ k: 'sand_c', name: 'Sand — for concrete (sharp sand)', unit: 'm³', qty: dry * s / t, from: label });
  L.push({ k: 'stone', name: 'Stone / aggregate', unit: 'm³', qty: dry * a / t, from: label });
  L.push({ k: 'water', name: 'Water (about)', unit: 'litres', qty: cem * 0.5, from: label });
}
function mortar(L, vol, n, label) {
  const dry = vol * DRY_MORT;
  L.push({ k: 'cement', name: 'Cement', unit: 'kg', qty: dry / (1 + n) * CEM_DENSITY, from: label });
  L.push({ k: 'sand_m', name: 'Sand — for mortar and plaster', unit: 'm³', qty: dry * n / (1 + n), from: label });
}
const piecesFor = (len, stock, count) => { if (!(len > 0) || !(count > 0)) return 0; const per = Math.floor(stock / len); return per >= 1 ? Math.ceil(count / per) : count * Math.ceil(len / stock); };
const timberLine = (L, size, stockFt, pieces, label, what) => { if (pieces > 0) L.push({ k: 'timber_' + size + '_' + stockFt, name: size === 'steel' ? 'Steel C-purlins, ' + stockFt + ' ft lengths' : (TIMBER.find((t) => t[0] === size) || [, size])[1] + ' lumber, ' + stockFt + ' ft lengths', unit: 'pieces', qty: pieces, from: label + (what ? ' (' + what + ')' : '') }); };
const f2 = (x) => Math.round(x * 100) / 100;
const fm = (x, dp) => (isFinite(x) ? Number(x).toLocaleString('en-US', { maximumFractionDigits: dp === undefined ? 2 : dp }) : '—');

// Each kind: label, group, fields, calc(v) → { work: [[label, text]], lines: [...] }
const KINDS = {};
const mixField = (def) => ({ k: 'mix', label: 'Concrete mix (cement : sand : stone)', t: 'sel', opts: CONC_MIXES, def: def || '1:2:4' });
const wasteField = (def) => ({ k: 'waste', label: 'Waste allowance', unit: '%', t: 'num', def });

KINDS.concrete = {
  label: 'Concrete (beams, columns, slabs, any shape)', group: 'Concrete', icon: '▦',
  fields: [
    { k: 'shape', label: 'Shape', t: 'sel', opts: [['rect', 'Rectangular (beam, slab, column, wall)'], ['cyl', 'Round (column, pile)']], def: 'rect' },
    { k: 'L', label: 'Length / height', unit: 'm', t: 'num', def: 5 },
    { k: 'W', label: 'Width', unit: 'm', t: 'num', def: 0.23, show: (v) => v.shape !== 'cyl' },
    { k: 'D', label: 'Depth / thickness', unit: 'm', t: 'num', def: 0.45, show: (v) => v.shape !== 'cyl' },
    { k: 'dia', label: 'Diameter', unit: 'm', t: 'num', def: 0.3, show: (v) => v.shape === 'cyl' },
    { k: 'n', label: 'How many', t: 'num', def: 1 },
    mixField('1:1.5:3'), wasteField(5),
    { k: 'form', label: 'Formwork', t: 'sel', opts: [['none', 'None'], ['beam', 'Beam: soffit and both sides'], ['slab', 'Slab: soffit and edges'], ['col', 'Column: all four sides'], ['sides', 'Both sides only (wall, ground beam)']], def: 'none', show: (v) => v.shape !== 'cyl' }
  ],
  calc(v) {
    const n = num(v.n, 1), L = num(v.L, 0);
    const vol = (v.shape === 'cyl' ? Math.PI * num(v.dia, 0) ** 2 / 4 * L : L * num(v.W, 0) * num(v.D, 0)) * n;
    const w = 1 + num(v.waste, 0) / 100, lines = [];
    concrete(lines, vol * w, v.mix, this.label);
    const work = [['Concrete volume', fm(vol, 3) + ' m³ (' + fm(vol / YD3, 2) + ' yd³) + ' + num(v.waste, 0) + '% waste']];
    const W = num(v.W, 0), D = num(v.D, 0);
    const fa = { beam: L * (W + 2 * D), slab: L * W + 2 * (L + W) * D, col: 2 * L * (W + D), sides: 2 * L * D }[v.form];
    if (fa && v.shape !== 'cyl') { work.push(['Formwork area', fm(fa * n, 2) + ' m²']); lines.push({ k: 'ply', name: 'Formwork plywood, 4 × 8 ft sheets (one use)', unit: 'sheets', qty: Math.ceil(fa * n * 1.1 / 2.973), from: this.label }); }
    return { work, lines, vol };
  }
};
KINDS.slabgrade = {
  label: 'Floor slab on the ground', group: 'Concrete', icon: '▭',
  fields: [
    { k: 'L', label: 'Length', unit: 'm', t: 'num', def: 9 }, { k: 'W', label: 'Width', unit: 'm', t: 'num', def: 7 },
    { k: 't', label: 'Slab thickness', unit: 'mm', t: 'num', def: 100 }, mixField('1:2:4'), wasteField(5),
    { k: 'fill', label: 'Marl / fill under the slab (compacted)', unit: 'mm', t: 'num', def: 150 },
    { k: 'comp', label: 'Extra for compaction', unit: '%', t: 'num', def: 25 },
    { k: 'dpm', label: 'Damp-proof membrane', t: 'sel', opts: [['yes', 'Yes'], ['no', 'No']], def: 'yes' },
    { k: 'mesh', label: 'Mesh reinforcement', t: 'sel', opts: [['none', 'None (bars measured separately)'], ['mesh', 'Fabric mesh sheets (2.4 × 4.8 m)']], def: 'none' }
  ],
  calc(v) {
    const A = num(v.L, 0) * num(v.W, 0), vol = A * num(v.t, 0) / 1000, lines = [];
    concrete(lines, vol * (1 + num(v.waste, 0) / 100), v.mix, this.label);
    const fill = A * num(v.fill, 0) / 1000 * (1 + num(v.comp, 0) / 100);
    if (fill) lines.push({ k: 'marl', name: 'Marl / fill (loose, delivered)', unit: 'm³', qty: fill, from: this.label });
    if (v.dpm === 'yes') lines.push({ k: 'dpm', name: 'Damp-proof membrane (polythene)', unit: 'm²', qty: A * 1.15, from: this.label });
    if (v.mesh === 'mesh') lines.push({ k: 'mesh', name: 'Fabric mesh sheets 2.4 × 4.8 m', unit: 'sheets', qty: Math.ceil(A * 1.15 / 11.52), from: this.label });
    return { work: [['Floor area', fm(A, 2) + ' m²'], ['Concrete', fm(vol, 3) + ' m³ (' + fm(vol / YD3, 2) + ' yd³)'], ['Fill', fm(A * num(v.fill, 0) / 1000, 2) + ' m³ compacted']], lines };
  }
};
KINDS.strip = {
  label: 'Strip foundation (trench, footing, blocks, backfill)', group: 'Foundations', icon: '▟',
  fields: [
    { k: 'Lt', label: 'Total length of walls', unit: 'm', t: 'num', def: 40 },
    { k: 'Wt', label: 'Trench width', unit: 'm', t: 'num', def: 0.6 }, { k: 'Dt', label: 'Trench depth', unit: 'm', t: 'num', def: 0.9 },
    { k: 'Wf', label: 'Footing width', unit: 'm', t: 'num', def: 0.6 }, { k: 'tf', label: 'Footing thickness', unit: 'mm', t: 'num', def: 225 },
    { k: 'blind', label: 'Blinding under footing', unit: 'mm', t: 'num', def: 50 },
    mixField('1:2:4'),
    { k: 'blk', label: 'Foundation blocks', t: 'sel', opts: BLOCKS.map((b) => [b[0], b[1]]), def: '200' },
    { k: 'bh', label: 'Blockwork height: top of footing to floor level', unit: 'm', t: 'num', def: 1.0 },
    { k: 'core', label: 'Filled cores every', unit: 'mm', t: 'num', def: 400 },
    { k: 'mort', label: 'Mortar mix', t: 'sel', opts: MORT_MIXES, def: '4' },
    { k: 'bulk', label: 'Bulking of dug soil', unit: '%', t: 'num', def: 25 }, wasteField(5)
  ],
  calc(v) {
    const Lt = num(v.Lt, 0), exc = Lt * num(v.Wt, 0) * num(v.Dt, 0), w = 1 + num(v.waste, 0) / 100;
    const ft = Lt * num(v.Wf, 0) * num(v.tf, 0) / 1000, bl = Lt * num(v.Wf, 0) * num(v.blind, 0) / 1000;
    const B = BLOCKS.find((b) => b[0] === v.blk) || BLOCKS[2], bt = +B[0] / 1000, bh = num(v.bh, 0);
    const below = Math.max(num(v.Dt, 0) - num(v.tf, 0) / 1000 - num(v.blind, 0) / 1000, 0);
    const wallA = Lt * bh, lines = [];
    concrete(lines, ft * w, v.mix, this.label + ' — footing');
    if (bl) concrete(lines, bl * w, '1:3:6', this.label + ' — blinding');
    if (wallA) {
      lines.push({ k: 'block_' + B[0], name: 'Blocks ' + B[1], unit: 'no.', qty: Math.ceil(wallA * 12.5 * 1.05), from: this.label });
      mortar(lines, wallA * bt * (1 - 0.39 * 0.19 / 0.08) * 1.1, num(v.mort, 4), this.label + ' — mortar');
      const cs = num(v.core, 0); if (cs > 0) concrete(lines, wallA / (cs / 1000) * B[2] * w, '1:2:3', this.label + ' — core fill');
    }
    const fillBack = Math.max(exc - ft - bl - Lt * bt * Math.min(below, bh), 0), surplus = exc - fillBack;
    lines.push({ k: 'e_exc', name: 'Excavation (in the ground)', unit: 'm³', qty: exc, from: this.label, earth: true });
    lines.push({ k: 'e_back', name: 'Backfill with dug material (compacted)', unit: 'm³', qty: fillBack, from: this.label, earth: true });
    lines.push({ k: 'e_spoil', name: 'Surplus soil to cart away (loose)', unit: 'm³', qty: surplus * (1 + num(v.bulk, 25) / 100), from: this.label, earth: true });
    return { work: [['Excavation', fm(exc, 2) + ' m³'], ['Footing concrete', fm(ft, 2) + ' m³'], ['Blinding', fm(bl, 2) + ' m³'], ['Blockwork', fm(wallA, 2) + ' m²'], ['Backfill', fm(fillBack, 2) + ' m³']], lines };
  }
};
KINDS.pad = {
  label: 'Pad footings (pits, footing, column stub, backfill)', group: 'Foundations', icon: '▣',
  fields: [
    { k: 'n', label: 'Number of footings', t: 'num', def: 6 },
    { k: 'B', label: 'Footing width', unit: 'm', t: 'num', def: 1.2 }, { k: 'Lf', label: 'Footing length', unit: 'm', t: 'num', def: 1.2 },
    { k: 't', label: 'Footing thickness', unit: 'mm', t: 'num', def: 300 }, { k: 'D', label: 'Pit depth', unit: 'm', t: 'num', def: 1.2 },
    { k: 'ws', label: 'Working space round the footing', unit: 'm', t: 'num', def: 0.3 },
    { k: 'cb', label: 'Column stub width', unit: 'mm', t: 'num', def: 300 }, { k: 'ch', label: 'Column stub depth', unit: 'mm', t: 'num', def: 300 },
    { k: 'sh', label: 'Stub height: top of footing to floor level', unit: 'm', t: 'num', def: 1.2 },
    { k: 'blind', label: 'Blinding', unit: 'mm', t: 'num', def: 50 },
    mixField('1:1.5:3'), { k: 'bulk', label: 'Bulking of dug soil', unit: '%', t: 'num', def: 25 }, wasteField(5)
  ],
  calc(v) {
    const n = num(v.n, 1), B = num(v.B, 0), Lf = num(v.Lf, 0), t = num(v.t, 0) / 1000, D = num(v.D, 0), ws = num(v.ws, 0), w = 1 + num(v.waste, 0) / 100;
    const exc = n * (B + 2 * ws) * (Lf + 2 * ws) * D, foot = n * B * Lf * t, bl = n * B * Lf * num(v.blind, 0) / 1000;
    const sa = num(v.cb, 0) / 1000 * num(v.ch, 0) / 1000, stub = n * sa * num(v.sh, 0), stubBelow = n * sa * Math.max(D - t - num(v.blind, 0) / 1000, 0);
    const lines = [];
    concrete(lines, (foot + stub) * w, v.mix, this.label);
    if (bl) concrete(lines, bl * w, '1:3:6', this.label + ' — blinding');
    const back = Math.max(exc - foot - bl - stubBelow, 0);
    lines.push({ k: 'e_exc', name: 'Excavation (in the ground)', unit: 'm³', qty: exc, from: this.label, earth: true });
    lines.push({ k: 'e_back', name: 'Backfill with dug material (compacted)', unit: 'm³', qty: back, from: this.label, earth: true });
    lines.push({ k: 'e_spoil', name: 'Surplus soil to cart away (loose)', unit: 'm³', qty: (exc - back) * (1 + num(v.bulk, 25) / 100), from: this.label, earth: true });
    return { work: [['Excavation', fm(exc, 2) + ' m³'], ['Footings + stubs concrete', fm(foot + stub, 2) + ' m³'], ['Backfill', fm(back, 2) + ' m³']], lines };
  }
};
KINDS.excav = {
  label: 'Excavation and backfill (general)', group: 'Foundations', icon: '◭',
  fields: [
    { k: 'L', label: 'Length', unit: 'm', t: 'num', def: 10 }, { k: 'W', label: 'Width', unit: 'm', t: 'num', def: 1 }, { k: 'D', label: 'Depth', unit: 'm', t: 'num', def: 1 },
    { k: 'struct', label: 'Volume of what is built in it (concrete, pipes, blocks)', unit: 'm³', t: 'num', def: 2 },
    { k: 'with', label: 'Backfill with', t: 'sel', opts: [['dug', 'The dug material'], ['marl', 'Imported marl / fill (cart all dug soil away)']], def: 'dug' },
    { k: 'comp', label: 'Extra for compaction (imported fill)', unit: '%', t: 'num', def: 25, show: (v) => v.with === 'marl' },
    { k: 'bulk', label: 'Bulking of dug soil', unit: '%', t: 'num', def: 25 }
  ],
  calc(v) {
    const exc = num(v.L, 0) * num(v.W, 0) * num(v.D, 0), back = Math.max(exc - num(v.struct, 0), 0), bk = 1 + num(v.bulk, 25) / 100, lines = [];
    lines.push({ k: 'e_exc', name: 'Excavation (in the ground)', unit: 'm³', qty: exc, from: this.label, earth: true });
    if (v.with === 'marl') {
      lines.push({ k: 'marl', name: 'Marl / fill (loose, delivered)', unit: 'm³', qty: back * (1 + num(v.comp, 25) / 100), from: this.label });
      lines.push({ k: 'e_spoil', name: 'Surplus soil to cart away (loose)', unit: 'm³', qty: exc * bk, from: this.label, earth: true });
    } else {
      lines.push({ k: 'e_back', name: 'Backfill with dug material (compacted)', unit: 'm³', qty: back, from: this.label, earth: true });
      lines.push({ k: 'e_spoil', name: 'Surplus soil to cart away (loose)', unit: 'm³', qty: (exc - back) * bk, from: this.label, earth: true });
    }
    return { work: [['Excavation', fm(exc, 2) + ' m³'], ['Backfill', fm(back, 2) + ' m³ compacted']], lines };
  }
};
KINDS.walls = {
  label: 'Block walls (blocks, mortar, core fill)', group: 'Walls and finishes', icon: '▤',
  fields: [
    { k: 'L', label: 'Total wall length', unit: 'm', t: 'num', def: 30 }, { k: 'H', label: 'Wall height', unit: 'm', t: 'num', def: 3 },
    { k: 'open', label: 'Doors and windows (total area)', unit: 'm²', t: 'num', def: 8, hint: 'e.g. 2*0.9*2.1 + 4*1.2*1.2' },
    { k: 'blk', label: 'Block', t: 'sel', opts: BLOCKS.map((b) => [b[0], b[1]]), def: '150' },
    { k: 'mort', label: 'Mortar mix', t: 'sel', opts: MORT_MIXES, def: '4' },
    { k: 'core', label: 'Filled cores every', unit: 'mm', t: 'num', def: 600, hint: '0 if no cores are filled' },
    { k: 'brk', label: 'Breakage allowance on blocks', unit: '%', t: 'num', def: 5 }, wasteField(10)
  ],
  calc(v) {
    const A = Math.max(num(v.L, 0) * num(v.H, 0) - num(v.open, 0), 0), B = BLOCKS.find((b) => b[0] === v.blk) || BLOCKS[1], lines = [];
    const nb = Math.ceil(A * 12.5 * (1 + num(v.brk, 5) / 100));
    lines.push({ k: 'block_' + B[0], name: 'Blocks ' + B[1], unit: 'no.', qty: nb, from: this.label });
    const mv = A * (+B[0] / 1000) * (1 - 0.39 * 0.19 / 0.08) * (1 + num(v.waste, 10) / 100);
    mortar(lines, mv, num(v.mort, 4), this.label + ' — mortar');
    const cs = num(v.core, 0); let gv = 0;
    if (cs > 0) { gv = A / (cs / 1000) * B[2] * (1 + num(v.waste, 10) / 100); concrete(lines, gv, '1:2:3', this.label + ' — core fill'); }
    return { work: [['Wall area (less openings)', fm(A, 2) + ' m²'], ['Blocks', fm(A * 12.5, 0) + ' net (12.5 per m²)'], ['Mortar', fm(mv, 3) + ' m³'], ['Core fill', fm(gv, 3) + ' m³']], lines };
  }
};
const coatFields = [1, 2, 3].flatMap((i) => [
  { k: 'c' + i, label: 'Coat ' + i, t: 'sel', opts: COATS.map((c) => [c[0], c[1] + (c[2] ? ' (1:' + c[2] + ', ' + c[3] + ' mm)' : '')]), def: ['dash', 'render', 'none'][i - 1] },
  { k: 'c' + i + 'r', label: 'Coat ' + i + ' mix 1 :', t: 'num', def: '', hint: 'blank = usual mix', show: (v) => v['c' + i] && v['c' + i] !== 'none' },
  { k: 'c' + i + 't', label: 'Coat ' + i + ' thickness', unit: 'mm', t: 'num', def: '', hint: 'blank = usual', show: (v) => v['c' + i] && v['c' + i] !== 'none' }
]);
KINDS.render = {
  label: 'Render, roughcast and plaster', group: 'Walls and finishes', icon: '▒',
  fields: [
    { k: 'mode', label: 'Area', t: 'sel', opts: [['walls', 'From wall length and height'], ['area', 'I know the area']], def: 'walls' },
    { k: 'L', label: 'Wall length', unit: 'm', t: 'num', def: 30, show: (v) => v.mode !== 'area' }, { k: 'H', label: 'Wall height', unit: 'm', t: 'num', def: 3, show: (v) => v.mode !== 'area' },
    { k: 'open', label: 'Openings (total area)', unit: 'm²', t: 'num', def: 8, show: (v) => v.mode !== 'area' },
    { k: 'sides', label: 'Faces', t: 'sel', opts: [['1', 'One face'], ['2', 'Both faces']], def: '2', show: (v) => v.mode !== 'area' },
    { k: 'A', label: 'Area to cover', unit: 'm²', t: 'num', def: 100, show: (v) => v.mode === 'area' },
    ...coatFields, wasteField(15)
  ],
  calc(v) {
    const A = v.mode === 'area' ? num(v.A, 0) : Math.max(num(v.L, 0) * num(v.H, 0) - num(v.open, 0), 0) * num(v.sides, 1);
    const lines = [], work = [['Area', fm(A, 2) + ' m²']], w = 1 + num(v.waste, 15) / 100;
    for (const i of [1, 2, 3]) {
      const C = COATS.find((c) => c[0] === v['c' + i]); if (!C || C[0] === 'none') continue;
      const r = num(v['c' + i + 'r'], C[2]), t = num(v['c' + i + 't'], C[3]);
      const vol = A * t / 1000 * w;
      mortar(lines, vol, r, this.label + ' — ' + C[1].toLowerCase());
      work.push([C[1], '1:' + r + ', ' + t + ' mm → ' + fm(vol, 3) + ' m³ mortar']);
    }
    return { work, lines };
  }
};
KINDS.screed = {
  label: 'Floor screed', group: 'Walls and finishes', icon: '▬',
  fields: [{ k: 'A', label: 'Area', unit: 'm²', t: 'num', def: 60 }, { k: 't', label: 'Thickness', unit: 'mm', t: 'num', def: 40 }, { k: 'r', label: 'Mix', t: 'sel', opts: MORT_MIXES, def: '3' }, wasteField(10)],
  calc(v) { const vol = num(v.A, 0) * num(v.t, 0) / 1000 * (1 + num(v.waste, 10) / 100), lines = []; mortar(lines, vol, num(v.r, 3), this.label); return { work: [['Screed', fm(vol, 3) + ' m³']], lines }; }
};
KINDS.tiles = {
  label: 'Floor or wall tiles', group: 'Walls and finishes', icon: '▦',
  fields: [{ k: 'A', label: 'Area', unit: 'm²', t: 'num', def: 50 }, { k: 'waste', label: 'Cutting waste', unit: '%', t: 'num', def: 10 }, { k: 'adh', label: 'Adhesive', unit: 'kg/m²', t: 'num', def: 4 }, { k: 'bag', label: 'Adhesive bag', unit: 'kg', t: 'num', def: 20 }, { k: 'grout', label: 'Grout', unit: 'kg/m²', t: 'num', def: 0.5 }],
  calc(v) {
    const A = num(v.A, 0); return { work: [['Area', fm(A, 2) + ' m²']], lines: [
      { k: 'tiles', name: 'Tiles', unit: 'm²', qty: A * (1 + num(v.waste, 10) / 100), from: this.label },
      { k: 'adhesive', name: 'Tile adhesive (' + num(v.bag, 20) + ' kg bags)', unit: 'bags', qty: Math.ceil(A * num(v.adh, 4) / num(v.bag, 20)), from: this.label },
      { k: 'grout', name: 'Tile grout', unit: 'kg', qty: A * num(v.grout, 0.5), from: this.label }] };
  }
};
KINDS.paint = {
  label: 'Paint', group: 'Walls and finishes', icon: '🖌',
  fields: [{ k: 'A', label: 'Area to paint', unit: 'm²', t: 'num', def: 200 }, { k: 'coats', label: 'Finish coats', t: 'num', def: 2 }, { k: 'cov', label: 'Coverage per coat', unit: 'm²/litre', t: 'num', def: 10 },
    { k: 'primer', label: 'Primer / sealer coat', t: 'sel', opts: [['yes', 'Yes'], ['no', 'No']], def: 'yes' }, { k: 'pcov', label: 'Primer coverage', unit: 'm²/litre', t: 'num', def: 8, show: (v) => v.primer === 'yes' }],
  calc(v) {
    const A = num(v.A, 0), Lf = A * num(v.coats, 2) / num(v.cov, 10) * 1.05, lines = [{ k: 'paint', name: 'Paint (finish coats)', unit: 'gallons', qty: Lf / GAL, from: this.label }];
    if (v.primer === 'yes') lines.push({ k: 'primer', name: 'Primer / sealer', unit: 'gallons', qty: A / num(v.pcov, 8) * 1.05 / GAL, from: this.label });
    return { work: [['Area', fm(A, 2) + ' m²'], ['Finish paint', fm(Lf, 1) + ' litres']], lines };
  }
};
KINDS.roof = {
  label: 'Pitched roof (sheets, timber, screws, straps)', group: 'Roofs', icon: '⌂',
  fields: [
    { k: 'type', label: 'Roof shape', t: 'sel', opts: [['gable', 'Gable (two slopes)'], ['hip', 'Hip (four slopes)'], ['lean', 'Lean-to / shed (one slope)']], def: 'gable' },
    { k: 'L', label: 'Building length (wall to wall)', unit: 'm', t: 'num', def: 20 }, { k: 'W', label: 'Building width (wall to wall)', unit: 'm', t: 'num', def: 7.2 },
    { k: 'pitch', label: 'Pitch', unit: '°', t: 'num', def: 18 }, { k: 'ov', label: 'Eaves overhang', unit: 'm', t: 'num', def: 0.6 },
    { k: 'gov', label: 'Gable overhang each end', unit: 'm', t: 'num', def: 0.3, show: (v) => v.type !== 'hip' },
    { h: 'Sheeting' },
    { k: 'cover', label: 'Sheet cover width (after side lap)', unit: 'm', t: 'num', def: 0.76 },
    { k: 'maxl', label: 'Longest sheet you can get', unit: 'ft', t: 'num', def: 20 },
    { k: 'lap', label: 'End lap where sheets join', unit: 'mm', t: 'num', def: 150 },
    { k: 'cap', label: 'Ridge cap piece length', unit: 'ft', t: 'num', def: 8 },
    { k: 'under', label: 'Underlay / sarking', t: 'sel', opts: [['no', 'No'], ['yes', 'Yes']], def: 'no' },
    { h: 'Framing' },
    { k: 'rs', label: 'Rafter / truss spacing', unit: 'm', t: 'num', def: 0.6 }, { k: 'rsz', label: 'Rafter size', t: 'sel', opts: TIMBER.filter((x) => x[0] !== 'steel'), def: '2x6' },
    { k: 'ps', label: 'Purlin spacing', unit: 'm', t: 'num', def: 0.9 }, { k: 'psz', label: 'Purlin size', t: 'sel', opts: TIMBER, def: '2x4' },
    { k: 'stock', label: 'Timber lengths available', t: 'sel', opts: STOCK_FT, def: '16' },
    { k: 'fascia', label: 'Fascia board', t: 'sel', opts: [['1x8', '1 × 8'], ['2x8', '2 × 8'], ['none', 'None']], def: '1x8' },
    { k: 'plate', label: 'Wall plate', t: 'sel', opts: [['2x6', '2 × 6'], ['2x4', '2 × 4'], ['none', 'None (rafters on a ring beam)']], def: '2x6' },
    { h: 'Fixings' },
    { k: 'spm', label: 'Roofing screws per metre of purlin', t: 'num', def: 5 },
    { k: 'straps', label: 'Hurricane straps per rafter', t: 'num', def: 2, hint: 'One at the wall plate, one at the ridge' },
    { k: 'gutter', label: 'Gutters', t: 'sel', opts: [['yes', 'Yes, along the eaves'], ['no', 'No']], def: 'yes' }
  ],
  calc(v) {
    const typ = v.type || 'gable', L = num(v.L, 0), W = num(v.W, 0), p = num(v.pitch, 18) * Math.PI / 180, ov = num(v.ov, 0), gov = typ === 'hip' ? 0 : num(v.gov, 0);
    const cs = Math.cos(p), stock = num(v.stock, 16) * FT, lines = [], work = [], lab = this.label;
    const run = typ === 'lean' ? W : W / 2;
    const s = (run + (typ === 'lean' ? 2 * ov : ov)) / cs;               // slope length eave to ridge
    const Lr = L + 2 * gov;
    let area, ridge = 0, hips = 0, eaves, barge = 0;
    if (typ === 'gable') { area = 2 * s * Lr; ridge = Lr; eaves = 2 * Lr; barge = 4 * s; }
    else if (typ === 'lean') { area = s * Lr; eaves = Lr; barge = 2 * s; }
    else { const Lo = L + 2 * ov, Wo = W + 2 * ov, ro = Wo / 2; area = Lo * Wo / cs; ridge = Math.max(Lo - Wo, 0); hips = 4 * Math.sqrt(2 * ro * ro + Math.pow(ro * Math.tan(p), 2)); eaves = 2 * (Lo + Wo); }
    work.push(['Roof area (on the slope)', fm(area, 1) + ' m² (' + fm(area / (FT * FT), 0) + ' ft²)']);
    work.push(['Slope length, eaves to ridge', fm(s, 2) + ' m (' + fm(s / FT, 1) + ' ft)']);
    // sheets
    const cover = num(v.cover, 0.76), maxl = num(v.maxl, 20) * FT, lap = num(v.lap, 150) / 1000;
    if (typ !== 'hip') {
      const cols = Math.ceil(Lr / cover), pieces = s <= maxl ? 1 : Math.ceil((s - lap) / (maxl - lap));
      const pl = Math.ceil(((s + (pieces - 1) * lap) / pieces) / FT); // feet, rounded up
      const slopes = typ === 'gable' ? 2 : 1;
      lines.push({ k: 'sheet_' + pl, name: 'Roof sheets cut to ' + pl + ' ft', unit: 'sheets', qty: cols * pieces * slopes, from: lab });
      work.push(['Sheets', cols + ' across each slope × ' + pieces + ' along' + (slopes > 1 ? ' × 2 slopes' : '') + ', ' + pl + ' ft long']);
    } else {
      const lin = area / cover * 1.1;
      const pl = Math.min(Math.ceil(s / FT), Math.floor(maxl / FT));
      lines.push({ k: 'sheet_' + pl, name: 'Roof sheets, ' + pl + ' ft (hip roof, cut to fit)', unit: 'sheets', qty: Math.ceil(lin / (pl * FT)), from: lab });
      work.push(['Sheeting', fm(lin, 0) + ' m run of sheet including 10% for hip cutting']);
    }
    const capEff = num(v.cap, 8) * FT - 0.15;
    if (ridge + hips > 0) lines.push({ k: 'ridgecap', name: 'Ridge / hip cap pieces (' + num(v.cap, 8) + ' ft)', unit: 'pieces', qty: Math.ceil((ridge + hips) / capEff), from: lab });
    if (typ === 'lean') lines.push({ k: 'flash', name: 'Top flashing (' + num(v.cap, 8) + ' ft pieces)', unit: 'pieces', qty: Math.ceil(Lr / capEff), from: lab });
    if (barge > 0) lines.push({ k: 'barge', name: 'Barge / gable trim (' + num(v.cap, 8) + ' ft pieces)', unit: 'pieces', qty: Math.ceil(barge / capEff), from: lab });
    if (v.under === 'yes') lines.push({ k: 'underlay', name: 'Roof underlay / sarking', unit: 'm²', qty: area * 1.1, from: lab });
    // rafters
    const rs = num(v.rs, 0.6), sf = num(v.stock, 16);
    let nRaft, raftLen;
    if (typ === 'hip') {
      const tot = area / rs; nRaft = Math.ceil(eaves / rs); raftLen = tot / nRaft;
      timberLine(lines, v.rsz, sf, Math.ceil(tot * 1.1 / stock), lab, 'common and jack rafters');
      timberLine(lines, v.rsz === '2x6' ? '2x8' : v.rsz, sf, piecesFor(hips / 4 + 0.1, stock, 4) + (ridge > 0 ? Math.ceil(ridge * 1.1 / stock) : 0), lab, 'hip rafters and ridge board');
      work.push(['Rafters', 'about ' + nRaft + ' rafter ends at the walls, ' + fm(tot, 0) + ' m in total']);
    } else {
      nRaft = (Math.floor(Lr / rs) + 1) * (typ === 'gable' ? 2 : 1); raftLen = s + 0.1;
      timberLine(lines, v.rsz, sf, piecesFor(raftLen, stock, nRaft), lab, nRaft + ' rafters of ' + fm(raftLen / FT, 1) + ' ft');
      if (typ === 'gable') timberLine(lines, v.rsz === '2x6' ? '2x8' : v.rsz, sf, Math.ceil(Lr * 1.1 / stock), lab, 'ridge board');
      work.push(['Rafters', nRaft + ' at ' + fm(rs * 1000, 0) + ' mm, each ' + fm(raftLen, 2) + ' m']);
    }
    // purlins
    const ps = num(v.ps, 0.9);
    const purl = typ === 'hip' ? area / ps : (Math.floor(s / ps) + 1) * Lr * (typ === 'gable' ? 2 : 1);
    timberLine(lines, v.psz, sf, Math.ceil(purl * 1.1 / stock), lab, fm(purl, 0) + ' m of purlins');
    work.push(['Purlins', fm(purl, 0) + ' m at ' + fm(ps * 1000, 0) + ' mm spacing']);
    if (v.fascia !== 'none') timberLine(lines, v.fascia, sf, Math.ceil((eaves + barge) * 1.1 / stock), lab, 'fascia and barge boards');
    const plateLen = typ === 'hip' ? 2 * (L + W) : 2 * L;
    if (v.plate !== 'none') timberLine(lines, v.plate, sf, Math.ceil(plateLen * 1.1 / stock), lab, 'wall plate');
    lines.push({ k: 'screws', name: 'Roofing screws with washers', unit: 'no.', qty: Math.ceil(purl * num(v.spm, 5) * 1.1), from: lab });
    lines.push({ k: 'straps', name: 'Hurricane straps', unit: 'no.', qty: Math.ceil(nRaft * num(v.straps, 2)), from: lab });
    lines.push({ k: 'nails', name: 'Nails (framing, about)', unit: 'kg', qty: area / 10, from: lab });
    if (v.gutter === 'yes') { lines.push({ k: 'gutter', name: 'Gutter', unit: 'm', qty: eaves, from: lab }); lines.push({ k: 'downpipe', name: 'Downpipes (about one per 10 m of gutter)', unit: 'no.', qty: Math.max(2, Math.ceil(eaves / 10)), from: lab }); }
    return { work, lines };
  }
};
KINDS.flatroof = {
  label: 'Flat concrete roof (slab, screed, waterproofing)', group: 'Roofs', icon: '▔',
  fields: [
    { k: 'L', label: 'Length', unit: 'm', t: 'num', def: 20 }, { k: 'W', label: 'Width', unit: 'm', t: 'num', def: 7.5 },
    { k: 't', label: 'Slab thickness', unit: 'mm', t: 'num', def: 150 }, mixField('1:1.5:3'), wasteField(5),
    { k: 'steel', label: 'Steel estimate', unit: 'kg per m³', t: 'num', def: 100, hint: 'Use the bar schedule for an exact figure' },
    { k: 'scr', label: 'Screed to falls (average)', unit: 'mm', t: 'num', def: 40 },
    { k: 'wp', label: 'Waterproofing membrane', t: 'sel', opts: [['yes', 'Yes'], ['no', 'No']], def: 'yes' },
    { k: 'form', label: 'Formwork to the soffit', t: 'sel', opts: [['yes', 'Yes'], ['no', 'No']], def: 'yes' }
  ],
  calc(v) {
    const A = num(v.L, 0) * num(v.W, 0), vol = A * num(v.t, 0) / 1000, lines = [];
    concrete(lines, vol * (1 + num(v.waste, 0) / 100), v.mix, this.label);
    if (num(v.steel, 0)) lines.push({ k: 'steel', name: 'Reinforcing steel (estimate)', unit: 'kg', qty: vol * num(v.steel, 0), from: this.label });
    if (num(v.scr, 0)) mortar(lines, A * num(v.scr, 0) / 1000 * 1.1, 4, this.label + ' — screed');
    if (v.wp === 'yes') lines.push({ k: 'membrane', name: 'Waterproofing membrane', unit: 'm²', qty: A * 1.15, from: this.label });
    if (v.form === 'yes') lines.push({ k: 'ply', name: 'Formwork plywood, 4 × 8 ft sheets (one use)', unit: 'sheets', qty: Math.ceil(A * 1.1 / 2.973), from: this.label });
    return { work: [['Roof area', fm(A, 1) + ' m²'], ['Concrete', fm(vol, 2) + ' m³ (' + fm(vol / YD3, 2) + ' yd³)']], lines };
  }
};

// ---- stairs, drainage, ceilings, fencing, paving, doors and windows, sloped excavation
const barKg = { '10': 0.617, '12': 0.888 };
KINDS.stairs = {
  label: 'Concrete stairs (risers, treads, concrete, steel)', group: 'Stairs, paving and fencing', icon: '▟',
  fields: [
    { k: 'H', label: 'Floor to floor height', unit: 'm', t: 'num', def: 3.0 },
    { k: 'W', label: 'Stair width', unit: 'm', t: 'num', def: 1.5 },
    { k: 'flights', label: 'Layout', t: 'sel', opts: [['1', 'One straight flight'], ['2', 'Two flights with a half landing']], def: '2' },
    { k: 'rmax', label: 'Highest riser allowed', unit: 'mm', t: 'num', def: 175 },
    { k: 'tread', label: 'Tread (going of each step)', unit: 'mm', t: 'num', def: 280 },
    { k: 'waist', label: 'Waist slab thickness', unit: 'mm', t: 'num', def: 150 },
    { k: 'n', label: 'How many stairs the same', t: 'num', def: 1 },
    mixField('1:1.5:3'), wasteField(5)
  ],
  calc(v) {
    const H = num(v.H, 0) * 1000, W = num(v.W, 0), T = num(v.tread, 280), fl = v.flights === '2' ? 2 : 1, n = num(v.n, 1), ws = num(v.waist, 150) / 1000;
    const R0 = Math.max(num(v.rmax, 175), 100), nr = Math.max(Math.ceil(H / R0), 2), R = H / nr;
    const perFlight = [Math.ceil(nr / fl)]; if (fl === 2) perFlight.push(nr - perFlight[0]);
    const treads = nr - fl, going = treads * T / 1000, ang = Math.atan(R / T) * 180 / Math.PI, blondel = 2 * R + T;
    let vol = 0, soffit = 0, mainKg = 0, distKg = 0;
    for (const r of perFlight) {
      const run = (r - 1) * T / 1000, rise = r * R / 1000, slope = Math.hypot(run, rise);
      vol += W * (slope * ws + (r - 1) * (R / 1000) * (T / 1000) / 2); soffit += W * slope;
      const nm = Math.floor(W / 0.15) + 1, nd = Math.floor(slope / 0.25) + 1;
      mainKg += nm * (slope + 0.9) * barKg['12']; distKg += nd * W * barKg['10'];
    }
    const land = fl === 2 ? W * W : 0; vol += land * ws; soffit += land;
    if (land) { mainKg += (Math.floor(W / 0.15) + 1) * (W + 0.6) * barKg['12']; distKg += (Math.floor(W / 0.25) + 1) * W * barKg['10']; }
    vol *= n; soffit *= n; mainKg *= n * 1.1; distKg *= n * 1.1;
    const lines = [];
    concrete(lines, vol * (1 + num(v.waste, 5) / 100), v.mix, this.label);
    lines.push({ k: 'steel_12', name: 'Steel 12 mm (#4) — main bars @ 150', unit: 'kg', qty: mainKg, from: this.label });
    lines.push({ k: 'steel_10', name: 'Steel 10 mm (#3) — distribution bars @ 250', unit: 'kg', qty: distKg, from: this.label });
    lines.push({ k: 'ply', name: 'Formwork plywood, 4 × 8 ft sheets (one use)', unit: 'sheets', qty: Math.ceil((soffit + nr * W * R / 1000 * n) * 1.1 / 2.973), from: this.label });
    const work = [
      ['Risers', nr + ' of ' + fm(R, 0) + ' mm (' + fm(R / 25.4, 2) + ' in)' + (fl === 2 ? ' — ' + perFlight.join(' + ') + ' per flight' : '')],
      ['Treads', treads + ' of ' + fm(T, 0) + ' mm (' + fm(T / 25.4, 1) + ' in)' + (fl === 2 ? ' plus a ' + fm(W, 2) + ' m landing' : '')],
      ['Total going (plan length)', fm(going, 2) + ' m' + (fl === 2 ? ' of steps, split between the two flights' : '')],
      ['Steepness', fm(ang, 1) + '°; 2 × riser + tread = ' + fm(blondel, 0) + ' mm (comfortable is 600 to 650)'],
      ['Code limits (IBC)', (R <= 178 && T >= 279 ? 'OK — ' : 'CHECK — ') + 'risers no more than 178 mm (7 in), treads at least 279 mm (11 in), handrails 865–965 mm (34–38 in) high'],
      ['Concrete', fm(vol, 2) + ' m³ (' + fm(vol / YD3, 2) + ' yd³)']
    ];
    return { work, lines };
  }
};
const LEADER = [['2', 50.8, 2880], ['2.5', 63.5, 5220], ['3', 76.2, 8800], ['4', 101.6, 18400], ['5', 127, 34600], ['6', 152.4, 54000]];
const GUTTER = [['3', 340], ['4', 720], ['5', 1250], ['6', 1940], ['7', 2780], ['8', 3980]];
KINDS.gutters = {
  label: 'Gutters, downpipes and rainwater tank', group: 'Drainage', icon: '☔',
  fields: [
    { k: 'L', label: 'Roof length on plan (with overhangs)', unit: 'm', t: 'num', def: 20 }, { k: 'W', label: 'Roof width on plan (with overhangs)', unit: 'm', t: 'num', def: 9 },
    { k: 'runs', label: 'Eaves with gutters', t: 'sel', opts: [['2', 'Both long sides'], ['1', 'One long side'], ['4', 'All four sides (hip roof)']], def: '2' },
    { k: 'i', label: 'Design rainfall intensity', unit: 'mm/h', t: 'num', def: 150 },
    { k: 'nd', label: 'Downpipes (0 = about one every 10 m of gutter)', t: 'num', def: 0 },
    { k: 'eh', label: 'Height from gutter to ground', unit: 'm', t: 'num', def: 3 },
    { h: 'Rainwater tank (optional)' },
    { k: 'tank', label: 'Size a tank', t: 'sel', opts: [['no', 'No'], ['yes', 'Yes']], def: 'no' },
    { k: 'ppl', label: 'People using the water', t: 'num', def: 30, show: (v) => v.tank === 'yes' },
    { k: 'lpd', label: 'Litres per person per day', unit: 'L', t: 'num', def: 20, show: (v) => v.tank === 'yes' },
    { k: 'days', label: 'Dry days to cover', t: 'num', def: 30, show: (v) => v.tank === 'yes' },
    { k: 'rain', label: 'Rainfall per year', unit: 'mm', t: 'num', def: 1500, show: (v) => v.tank === 'yes' }
  ],
  calc(v) {
    const L = num(v.L, 0), W = num(v.W, 0), A = L * W, i = Math.max(num(v.i, 150), 10), runs = num(v.runs, 2);
    const glen = runs === 4 ? 2 * (L + W) : runs * L, nd = num(v.nd, 0) > 0 ? Math.round(num(v.nd, 0)) : Math.max(runs === 4 ? 4 : runs, Math.ceil(glen / 10));
    const Aper = A / nd, Q = 0.95 * i * A / 3600, k = 25.4 / i, ft2 = Aper / 0.09290304;
    const lead = LEADER.find((x) => x[2] * k >= ft2) || null, gut = GUTTER.find((x) => x[1] * k >= ft2 / 2) || null;
    const work = [
      ['Roof area on plan', fm(A, 1) + ' m² (' + fm(A / 0.09290304, 0) + ' ft²)'],
      ['Rain off the roof', fm(Q, 1) + ' litres a second at ' + fm(i, 0) + ' mm/h'],
      ['Downpipes', nd + ', each draining about ' + fm(Aper, 1) + ' m²'],
      ['Downpipe size', lead ? lead[0] + ' in (' + fm(lead[1], 0) + ' mm) round, or a square pipe of the same area' : 'more than 6 in — add downpipes'],
      ['Gutter size', gut ? gut[0] + ' in (' + fm(+gut[0] * 25.4, 0) + ' mm) half-round, with each downpipe in the middle of its length of gutter' : 'more than 8 in — add downpipes'],
      ['Basis', 'IPC tables 1106.2 and 1106.6 (gutters laid at 1/16 in per ft), scaled to your rainfall']
    ];
    const lines = [
      { k: 'gutter', name: 'Gutter' + (gut ? ' ' + gut[0] + ' in' : ''), unit: 'm', qty: glen * 1.05, from: this.label },
      { k: 'downpipe', name: 'Downpipe' + (lead ? ' ' + lead[0] + ' in' : ''), unit: 'm', qty: nd * (num(v.eh, 3) + 0.5), from: this.label },
      { k: 'gbracket', name: 'Gutter brackets (about 900 mm apart)', unit: 'no.', qty: Math.ceil(glen / 0.9) + runs, from: this.label },
      { k: 'dclip', name: 'Downpipe clips (about 1.5 m apart)', unit: 'no.', qty: nd * Math.ceil(num(v.eh, 3) / 1.5 + 1), from: this.label },
      { k: 'gout', name: 'Gutter outlets', unit: 'no.', qty: nd, from: this.label }
    ];
    if (v.tank === 'yes') {
      const need = num(v.ppl, 0) * num(v.lpd, 20) * num(v.days, 30), yearYield = A * num(v.rain, 1500) * 0.8;
      work.push(['Tank to cover ' + num(v.days, 30) + ' dry days', fm(need, 0) + ' litres = ' + fm(need / 1000, 1) + ' m³ = ' + fm(need / GAL, 0) + ' US gallons (' + fm(need / 4.54609, 0) + ' imperial)']);
      work.push(['Water the roof can collect in a year', fm(yearYield / 1000, 0) + ' m³ (80% of the rain on it); use in a year ' + fm(num(v.ppl, 0) * num(v.lpd, 20) * 365 / 1000, 0) + ' m³']);
    }
    return { work, lines };
  }
};
KINDS.ceiling = {
  label: 'Ceilings and drywall partitions', group: 'Ceilings, doors and windows', icon: '▔',
  fields: [
    { k: 'type', label: 'What', t: 'sel', opts: [['tile', 'Suspended ceiling, 2 × 4 ft tiles'], ['gyp', 'Gypsum board ceiling on metal furring'], ['wall', 'Drywall partition (metal studs)']], def: 'tile' },
    { k: 'L', label: 'Room length (wall length for a partition)', unit: 'm', t: 'num', def: 9 },
    { k: 'W', label: 'Room width', unit: 'm', t: 'num', def: 7, show: (v) => v.type !== 'wall' },
    { k: 'H', label: 'Partition height', unit: 'm', t: 'num', def: 3, show: (v) => v.type === 'wall' },
    { k: 'sides', label: 'Boarded faces', t: 'sel', opts: [['2', 'Both faces'], ['1', 'One face']], def: '2', show: (v) => v.type === 'wall' },
    { k: 'ss', label: 'Stud spacing', unit: 'mm', t: 'num', def: 400, show: (v) => v.type === 'wall' },
    { k: 'n', label: 'How many rooms or walls the same', t: 'num', def: 1 },
    wasteField(10)
  ],
  calc(v) {
    const n = num(v.n, 1), L = num(v.L, 0), w = 1 + num(v.waste, 10) / 100, lines = [], work = [];
    if (v.type === 'wall') {
      const H = num(v.H, 3), A = L * H * num(v.sides, 2) * n, studs = (Math.ceil(L * 1000 / num(v.ss, 400)) + 1) * n;
      work.push(['Board area', fm(A, 1) + ' m²'], ['Studs', studs + ' at ' + fm(H, 2) + ' m']);
      lines.push({ k: 'gypboard', name: 'Gypsum board 4 × 8 ft (1.2 × 2.4 m)', unit: 'sheets', qty: Math.ceil(A * w / 2.973), from: this.label });
      lines.push({ k: 'stud', name: 'Metal studs, ' + fm(H, 2) + ' m', unit: 'no.', qty: Math.ceil(studs * w), from: this.label });
      lines.push({ k: 'track', name: 'Metal track (top and bottom), 3 m lengths', unit: 'no.', qty: Math.ceil(2 * L * n * w / 3), from: this.label });
      lines.push({ k: 'dscrew', name: 'Drywall screws', unit: 'no.', qty: Math.ceil(A / 2.973 * 32 * w), from: this.label });
      lines.push({ k: 'dtape', name: 'Joint tape', unit: 'm', qty: A * 1.2, from: this.label });
      lines.push({ k: 'dcomp', name: 'Joint compound', unit: 'kg', qty: A * 0.5, from: this.label });
      return { work, lines };
    }
    const W = num(v.W, 0), A = L * W * n, P = 2 * (L + W) * n;
    work.push(['Ceiling area', fm(A, 1) + ' m² (' + fm(A / 0.09290304, 0) + ' ft²)'], ['Perimeter', fm(P, 1) + ' m']);
    lines.push({ k: 'wangle', name: 'Wall angle, 10 ft (3.05 m) lengths', unit: 'no.', qty: Math.ceil(P * 1.05 / 3.05), from: this.label });
    if (v.type === 'tile') {
      lines.push({ k: 'ctile', name: 'Ceiling tiles 2 × 4 ft', unit: 'no.', qty: Math.ceil(A / 0.7432 * w), from: this.label });
      lines.push({ k: 'mtee', name: 'Main tees 12 ft, at 4 ft centres', unit: 'no.', qty: Math.ceil(A / 1.2192 * w / 3.6576), from: this.label });
      lines.push({ k: 'ctee', name: 'Cross tees 4 ft, at 2 ft centres', unit: 'no.', qty: Math.ceil(A / 0.7432 * w), from: this.label });
      lines.push({ k: 'hwire', name: 'Hanger wires (every 4 ft along the mains)', unit: 'no.', qty: Math.ceil(A / 1.4864), from: this.label });
    } else {
      lines.push({ k: 'gypboard', name: 'Gypsum board 4 × 8 ft (1.2 × 2.4 m)', unit: 'sheets', qty: Math.ceil(A * w / 2.973), from: this.label });
      lines.push({ k: 'furring', name: 'Furring channel at 600 mm, 3.66 m (12 ft) lengths', unit: 'no.', qty: Math.ceil(A / 0.6 * w / 3.66), from: this.label });
      lines.push({ k: 'mrunner', name: 'Main runners at 1.2 m, 3.66 m (12 ft) lengths', unit: 'no.', qty: Math.ceil(A / 1.2 * w / 3.66), from: this.label });
      lines.push({ k: 'hwire', name: 'Hangers (every 1.2 m along the runners)', unit: 'no.', qty: Math.ceil(A / 1.44), from: this.label });
      lines.push({ k: 'dscrew', name: 'Drywall screws', unit: 'no.', qty: Math.ceil(A / 2.973 * 32 * w), from: this.label });
      lines.push({ k: 'dtape', name: 'Joint tape', unit: 'm', qty: A * 1.2, from: this.label });
      lines.push({ k: 'dcomp', name: 'Joint compound', unit: 'kg', qty: A * 0.5, from: this.label });
    }
    return { work, lines };
  }
};
KINDS.fence = {
  label: 'Chain-link fencing (posts, mesh, rails, concrete)', group: 'Stairs, paving and fencing', icon: '⋕',
  fields: [
    { k: 'L', label: 'Fence length', unit: 'm', t: 'num', def: 100 }, { k: 'H', label: 'Fence height', unit: 'm', t: 'num', def: 1.8 },
    { k: 's', label: 'Line post spacing', unit: 'm', t: 'num', def: 3 },
    { k: 'ends', label: 'End, corner and gate posts', t: 'num', def: 6 },
    { k: 'gates', label: 'Gates', t: 'num', def: 1 },
    { k: 'bw', label: 'Rows of barbed wire on top', t: 'num', def: 3 },
    { k: 'fd', label: 'Post footing: diameter', unit: 'm', t: 'num', def: 0.3 }, { k: 'fh', label: 'Post footing: depth', unit: 'm', t: 'num', def: 0.75 },
    mixField('1:2:4')
  ],
  calc(v) {
    const L = num(v.L, 0), H = num(v.H, 1.8), line = Math.max(Math.ceil(L / num(v.s, 3)) + 1 - num(v.ends, 0), 0), posts = line + num(v.ends, 0);
    const vol = posts * Math.PI * num(v.fd, 0.3) ** 2 / 4 * num(v.fh, 0.75), lines = [];
    lines.push({ k: 'clmesh', name: 'Chain-link mesh ' + fm(H, 1) + ' m high, 50 ft (15.24 m) rolls', unit: 'rolls', qty: Math.ceil(L * 1.03 / 15.24), from: this.label });
    lines.push({ k: 'lpost', name: 'Line posts (' + fm(H + num(v.fh, 0.75) + 0.1, 2) + ' m long)', unit: 'no.', qty: line, from: this.label });
    lines.push({ k: 'tpost', name: 'End, corner and gate posts (heavier)', unit: 'no.', qty: num(v.ends, 0), from: this.label });
    lines.push({ k: 'trail', name: 'Top rail, 21 ft (6.4 m) lengths', unit: 'no.', qty: Math.ceil(L * 1.05 / 6.4), from: this.label });
    lines.push({ k: 'twire', name: 'Bottom tension wire', unit: 'm', qty: L * 1.05, from: this.label });
    lines.push({ k: 'tband', name: 'Tension bars and bands (per end post: 1 bar, 1 band per 300 mm)', unit: 'sets', qty: num(v.ends, 0), from: this.label });
    lines.push({ k: 'fties', name: 'Fence ties (posts every 300 mm, rail every 600 mm)', unit: 'no.', qty: Math.ceil(line * H / 0.3 + L / 0.6), from: this.label });
    if (num(v.bw, 0)) lines.push({ k: 'barb', name: 'Barbed wire', unit: 'm', qty: L * num(v.bw, 0) * 1.05, from: this.label });
    if (num(v.gates, 0)) lines.push({ k: 'gate', name: 'Gates', unit: 'no.', qty: num(v.gates, 0), from: this.label });
    concrete(lines, vol * 1.1, v.mix, this.label + ' — post footings');
    return { work: [['Posts', posts + ' (' + line + ' line, ' + num(v.ends, 0) + ' end/corner/gate)'], ['Post footing concrete', fm(vol, 2) + ' m³']], lines };
  }
};
KINDS.paving = {
  label: 'Paving, walkways and kerbs', group: 'Stairs, paving and fencing', icon: '▩',
  fields: [
    { k: 'type', label: 'Surface', t: 'sel', opts: [['pavers', 'Interlocking pavers on sand'], ['conc', 'Concrete slab']], def: 'conc' },
    { k: 'L', label: 'Length', unit: 'm', t: 'num', def: 30 }, { k: 'W', label: 'Width', unit: 'm', t: 'num', def: 1.5 },
    { k: 't', label: 'Concrete thickness', unit: 'mm', t: 'num', def: 100, show: (v) => v.type === 'conc' },
    { k: 'mesh', label: 'Mesh in the slab', t: 'sel', opts: [['yes', 'Yes (2.4 × 4.8 m sheets)'], ['no', 'No']], def: 'yes', show: (v) => v.type === 'conc' },
    { k: 'pm2', label: 'Pavers per m²', t: 'num', def: 50, show: (v) => v.type === 'pavers' },
    { k: 'bed', label: 'Sand bedding', unit: 'mm', t: 'num', def: 40, show: (v) => v.type === 'pavers' },
    { k: 'base', label: 'Compacted marl base', unit: 'mm', t: 'num', def: 150 },
    { k: 'kerb', label: 'Kerb length', unit: 'm', t: 'num', def: 60 },
    { k: 'kw', label: 'Kerb width', unit: 'mm', t: 'num', def: 150 }, { k: 'kh', label: 'Kerb height', unit: 'mm', t: 'num', def: 300 },
    mixField('1:2:4'), wasteField(5)
  ],
  calc(v) {
    const A = num(v.L, 0) * num(v.W, 0), w = 1 + num(v.waste, 5) / 100, lines = [], work = [['Area', fm(A, 1) + ' m² (' + fm(A / 0.09290304, 0) + ' ft²)']];
    const marl = A * num(v.base, 150) / 1000; if (marl) { lines.push({ k: 'marl', name: 'Marl / fill (loose, delivered)', unit: 'm³', qty: marl * 1.25, from: this.label }); work.push(['Marl base', fm(marl, 2) + ' m³ compacted']); }
    let vol = 0;
    if (v.type === 'pavers') {
      lines.push({ k: 'pavers', name: 'Pavers', unit: 'no.', qty: Math.ceil(A * num(v.pm2, 50) * w), from: this.label });
      lines.push({ k: 'sand_b', name: 'Bedding sand', unit: 'm³', qty: A * num(v.bed, 40) / 1000 * 1.1, from: this.label });
      lines.push({ k: 'sand_j', name: 'Jointing sand (fine)', unit: 'm³', qty: A * 0.002, from: this.label });
    } else {
      vol = A * num(v.t, 100) / 1000; work.push(['Slab concrete', fm(vol, 2) + ' m³']);
      if (v.mesh === 'yes') lines.push({ k: 'mesh', name: 'Fabric mesh sheets 2.4 × 4.8 m', unit: 'sheets', qty: Math.ceil(A * 1.15 / 11.52), from: this.label });
    }
    const kv = num(v.kerb, 0) * num(v.kw, 150) / 1000 * num(v.kh, 300) / 1000; if (kv) work.push(['Kerb concrete', fm(kv, 3) + ' m³ (' + fm(num(v.kerb, 0), 1) + ' m)']);
    if (vol + kv > 0) concrete(lines, (vol + kv) * w, v.mix, this.label);
    return { work, lines };
  }
};
function parseDim(s) { // 0.9, 900, 3', 3'-6", 36"
  s = String(s).trim(); let m = s.match(/^(\d+(?:\.\d+)?)\s*'\s*-?\s*(\d+(?:\.\d+)?)?\s*"?$/); if (m) return (+m[1] * 12 + (+m[2] || 0)) * 0.0254;
  m = s.match(/^(\d+(?:\.\d+)?)\s*("|in)$/i); if (m) return +m[1] * 0.0254;
  const n = parseFloat(s); if (!isFinite(n)) return NaN; return n > 20 ? n / 1000 : n;
}
function openingRows(text) {
  return String(text || '').split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const t = /louv/i.test(l) ? 'louvre' : /win|^w\d/i.test(l) ? 'window' : 'door';
    const m = l.replace(/×/g, 'x').match(/([\d.]+\s*(?:'\s*-?\s*[\d.]*\s*"?|"|in|mm)?)\s*x\s*([\d.]+\s*(?:'\s*-?\s*[\d.]*\s*"?|"|in|mm)?)(?:\s*x\s*(\d+))?/i);
    if (!m) return null;
    return { name: l.split(/\s+/)[0], type: t, w: parseDim(m[1].replace(/mm/i, '')), h: parseDim(m[2].replace(/mm/i, '')), n: +m[3] || 1 };
  }).filter((r) => r && r.w > 0 && r.h > 0);
}
KINDS.openings = {
  label: 'Doors and windows (schedule, frames, glass, lintels)', group: 'Ceilings, doors and windows', icon: '⊞',
  fields: [
    { k: 'list', label: 'One line each: mark, width x height x how many (add "window" or "louvre")', t: 'txt', def: 'D1 0.9 x 2.1 x 6 door\nD2 1.8 x 2.1 x 2 door\nW1 1.2 x 1.2 x 12 louvre\nW2 0.6 x 0.6 x 4 window' },
    { k: 'lb', label: 'Lintel width (the wall)', unit: 'mm', t: 'num', def: 150 }, { k: 'lh', label: 'Lintel depth', unit: 'mm', t: 'num', def: 200 },
    { k: 'bear', label: 'Lintel bearing each side', unit: 'mm', t: 'num', def: 150 },
    mixField('1:2:4')
  ],
  calc(v) {
    const R = openingRows(v.list), lines = [], work = [];
    let area = 0, frame = 0, glass = 0, blades = 0, leaves = 0, lint = 0;
    for (const r of R) {
      const a = r.w * r.h * r.n; area += a; lint += (r.w + 2 * num(v.bear, 150) / 1000) * r.n;
      if (r.type === 'door') { frame += (2 * r.h + r.w) * r.n; leaves += (r.w > 1.2 ? 2 : 1) * r.n; }
      else { frame += 2 * (r.h + r.w) * r.n; if (r.type === 'louvre') blades += Math.ceil(r.h / 0.09) * Math.ceil(r.w / 0.6) * r.n; else glass += a * 0.85; }
      work.push([r.name, r.n + ' × ' + fm(r.w, 2) + ' × ' + fm(r.h, 2) + ' m ' + r.type + ' — ' + fm(a, 2) + ' m²']);
    }
    work.push(['Total opening area', fm(area, 2) + ' m² — take this off block, render and paint areas']);
    const lv = lint * num(v.lb, 150) / 1000 * num(v.lh, 200) / 1000;
    work.push(['Lintels', fm(lint, 2) + ' m long in total, ' + fm(lv, 3) + ' m³ of concrete']);
    if (frame) lines.push({ k: 'frame', name: 'Frames (length round the openings)', unit: 'm', qty: frame, from: this.label });
    if (leaves) lines.push({ k: 'dleaf', name: 'Door leaves', unit: 'no.', qty: leaves, from: this.label }, { k: 'hinge', name: 'Hinges (3 per leaf)', unit: 'no.', qty: leaves * 3, from: this.label }, { k: 'lock', name: 'Locks or latches', unit: 'no.', qty: R.filter((r) => r.type === 'door').reduce((a, r) => a + r.n, 0), from: this.label });
    if (glass) lines.push({ k: 'glass', name: 'Glass (about 85% of the window area)', unit: 'm²', qty: glass * 1.05, from: this.label });
    if (blades) lines.push({ k: 'louvre', name: 'Louvre blades (about 600 mm wide, 90 mm pitch)', unit: 'no.', qty: blades, from: this.label });
    if (lv) concrete(lines, lv * 1.05, v.mix, this.label + ' — lintels');
    return { work, lines, area };
  }
};
KINDS.slopedexc = {
  label: 'Trench or pit with sloped sides', group: 'Foundations', icon: '◿',
  fields: [
    { k: 'shape', label: 'Shape', t: 'sel', opts: [['pit', 'Pit (all four sides sloped)'], ['trench', 'Trench (the two long sides sloped)']], def: 'pit' },
    { k: 'L', label: 'Length at the bottom', unit: 'm', t: 'num', def: 3 }, { k: 'W', label: 'Width at the bottom', unit: 'm', t: 'num', def: 2 }, { k: 'D', label: 'Depth', unit: 'm', t: 'num', def: 1.5 },
    { k: 's', label: 'Side slope: horizontal for each 1 vertical', t: 'num', def: 1, hint: '0.5 for firm clay, 1 for ordinary soil, 1.5 for sand' },
    { k: 'n', label: 'How many the same', t: 'num', def: 1 },
    { k: 'struct', label: 'Volume of what is built in it', unit: 'm³', t: 'num', def: 0 },
    { k: 'bulk', label: 'Bulking of dug soil', unit: '%', t: 'num', def: 25 }
  ],
  calc(v) {
    const L = num(v.L, 0), W = num(v.W, 0), D = num(v.D, 0), s = num(v.s, 1), n = num(v.n, 1), tr = v.shape === 'trench';
    const Lt = tr ? L : L + 2 * s * D, Wt = W + 2 * s * D, Lm = tr ? L : L + s * D, Wm = W + s * D;
    const V = D / 6 * (L * W + 4 * Lm * Wm + Lt * Wt) * n, back = Math.max(V - num(v.struct, 0), 0), bk = 1 + num(v.bulk, 25) / 100;
    return { work: [['Top of the dig', fm(Lt, 2) + ' × ' + fm(Wt, 2) + ' m'], ['Excavation', fm(V, 2) + ' m³ (' + fm(V / YD3, 1) + ' yd³) — prismoidal formula'], ['Compared with straight sides', '+' + fm(V - L * W * D * n, 2) + ' m³']],
      lines: [{ k: 'e_exc', name: 'Excavation (in the ground)', unit: 'm³', qty: V, from: this.label, earth: true }, { k: 'e_back', name: 'Backfill with dug material (compacted)', unit: 'm³', qty: back, from: this.label, earth: true }, { k: 'e_spoil', name: 'Surplus soil to cart away (loose)', unit: 'm³', qty: (V - back) * bk, from: this.label, earth: true }] };
  }
};

function calcItem(it) {
  const K = KINDS[it.kind]; if (!K) return { work: [], lines: [] };
  const v = {}; K.fields.forEach((f) => { if (f.k) v[f.k] = it.v && it.v[f.k] !== undefined ? it.v[f.k] : f.def; });
  try { const r = K.calc.call(K, v); r.lines.forEach((l) => { l.from = (it.name || K.label) + (l.from && l.from !== K.label ? ' — ' + l.from.split(' — ').slice(1).join(' — ') : ''); l.from = l.from.replace(/ — $/, ''); }); return r; }
  catch (e) { return { work: [['Error', String(e.message || e)]], lines: [] }; }
}
// Combine lines across items; cement shown in bags
function totals(items, bag) {
  const map = {};
  for (const it of items) for (const l of calcItem(it).lines) {
    if (!(l.qty > 0)) continue;
    const k = l.k + '|' + l.unit;
    if (!map[k]) map[k] = { k: l.k, name: l.name, unit: l.unit, qty: 0, earth: !!l.earth, from: [] };
    const src = String(l.from).split(' — ')[0];
    map[k].qty += l.qty; if (!map[k].from.includes(src)) map[k].from.push(src);
  }
  const out = Object.values(map);
  const c = out.find((x) => x.k === 'cement');
  if (c) { c.kg = c.qty; c.qty = Math.ceil(c.kg / bag); c.unit = 'bags (' + bag + ' kg)'; c.name = 'Cement'; }
  const order = ['cement', 'sand_c', 'sand_m', 'stone', 'water', 'marl', 'block_100', 'block_150', 'block_200', 'steel', 'mesh', 'dpm', 'ply', 'e_exc', 'e_back', 'e_spoil'];
  out.sort((a, b) => (a.earth - b.earth) || ((order.indexOf(a.k) + 1 || 99) - (order.indexOf(b.k) + 1 || 99)) || a.name.localeCompare(b.name));
  return out;
}

const API = { KINDS, totals, calcItem, CONC_MIXES, MORT_MIXES, YD3, GAL, FT };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MAT = API;
})(typeof window !== 'undefined' ? window : globalThis);
