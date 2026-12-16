// ---------------------------------------------------------------- SITE GUIDE (plain language, no AI)
// Severity: 0 cosmetic, 1 watch it, 2 act soon, 3 urgent
const SEV = [
  ['Cosmetic', '#15803D', 'Not a structural worry. Repair during finishing works.'],
  ['Watch it', '#1D4ED8', 'Not dangerous now. Record it and check it is not getting worse.'],
  ['Act soon', '#D97706', 'Needs the engineer to look at it and a proper repair. Do not just plaster over it.'],
  ['Urgent', '#DC2626', 'Possible structural danger. Keep people away from the area, prop it if there is any doubt, and get the engineer to site now.']
];

// Simple sketches: base shape + crack lines (red) + optional extras
const SK_BASE = {
  beam: '<rect x="15" y="40" width="170" height="32" fill="#CBD5E1" stroke="#475569"/><path d="M28 72 l-8 14 h16z M172 72 l-8 14 h16z" fill="#475569"/><text x="100" y="104" font-size="10" text-anchor="middle" fill="#475569">beam, seen from the side</text>',
  slab: '<rect x="25" y="8" width="150" height="96" fill="#E2E8F0" stroke="#475569"/><rect x="18" y="8" width="7" height="96" fill="#94A3B8"/><rect x="175" y="8" width="7" height="96" fill="#94A3B8"/><text x="100" y="116" font-size="10" text-anchor="middle" fill="#475569">ceiling (underside of slab)</text>',
  column: '<rect x="78" y="4" width="44" height="104" fill="#CBD5E1" stroke="#475569"/><text x="100" y="118" font-size="10" text-anchor="middle" fill="#475569">column</text>',
  wall: '<rect x="12" y="14" width="176" height="92" fill="#E2E8F0" stroke="#475569"/><rect x="12" y="6" width="176" height="8" fill="#94A3B8"/><rect x="82" y="38" width="42" height="32" fill="#fff" stroke="#475569"/><text x="100" y="118" font-size="10" text-anchor="middle" fill="#475569">block wall with window</text>',
  floor: '<path d="M30 30 h140 l20 60 h-180z" fill="#E2E8F0" stroke="#475569"/><text x="100" y="108" font-size="10" text-anchor="middle" fill="#475569">floor slab on the ground</text>',
  render: '<rect x="20" y="10" width="160" height="90" fill="#F1F5F9" stroke="#475569"/><text x="100" y="112" font-size="10" text-anchor="middle" fill="#475569">plaster / render surface</text>'
};
const crack = (d) => '<path d="' + d + '" fill="none" stroke="#DC2626" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
const rust = (pts) => pts.map(([x, y]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="6" ry="3" fill="#B45309" opacity=".8"/>').join('');
function sketch(base, extra) { return '<svg viewBox="0 0 200 120" class="sk">' + SK_BASE[base] + extra + '</svg>'; }

const CRACK_ELEMENTS = [
  ['beam', 'Concrete beam (or lintel)'], ['slab', 'Ceiling / suspended slab'], ['column', 'Concrete column'],
  ['wall', 'Block wall'], ['floor', 'Floor slab on the ground'], ['render', 'Plaster or render only']
];
// [id, element, short label, sketch extra, base severity, title, cause (plain), detail, do[], ask[]]
const PATTERNS = [
  ['b_flex', 'beam', 'Fine vertical cracks along the bottom, near the middle', crack('M80 72 L80 60 M92 72 L92 56 M104 72 L104 54 M116 72 L116 57 M128 72 L128 61'), 0,
    'Bending cracks', 'The beam bends under load and concrete is weak in tension, so fine cracks open on the bottom where the steel is working. Every reinforced concrete beam has these; they are expected when they are hairline to about 0.3 mm.',
    'They become a concern when they are wider than about 0.3 mm, getting wider, or the beam is visibly sagging. That points to overload or too little steel.',
    ['Measure the widest crack and photograph it with a ruler.', 'Check whether anything heavy has been added on top (water tanks, stored materials, extra walls).', 'If cracks are wider than 0.3 mm or the beam sags, ask the engineer to check it — GIRDER\'s Existing beam check can help.'],
    ['What was the beam designed to carry, and has the use changed?', 'What bars were put in the bottom (number and size)?']],
  ['b_shear', 'beam', 'Diagonal cracks near the supports (about 45°)', crack('M34 72 L46 60 L58 44 M166 72 L154 60 L142 44'), 2,
    'Shear cracks', 'Near the supports the beam carries the most shear (the "slicing" force). Diagonal cracks there mean the concrete and the links (stirrups) are struggling to hold it.',
    'Shear failure can happen suddenly with little warning, unlike bending. Treat diagonal cracks near supports seriously, especially if wider than about 0.3 mm or growing.',
    ['Stop any extra load going on the beam.', 'Prop under the beam near the cracked end if the crack is wide or growing.', 'Get the engineer to check the links (size and spacing) and the load.'],
    ['What links were used and at what spacing near the supports?', 'Were the links closed and properly hooked?']],
  ['b_long', 'beam', 'Crack running along the length, at the bottom corner or bar line, with rust', crack('M30 66 L170 66') + rust([[60, 69], [110, 69], [150, 69]]), 2,
    'Rusting reinforcement', 'The steel bars are rusting. Rust takes up much more space than steel, so it pushes the concrete off along the line of the bar. It is very common in coastal schools and where the concrete cover over the bars is thin.',
    'If left, the concrete falls off (spalls), the bars lose section and the beam weakens.',
    ['Tap along the beam with a hammer: a hollow sound shows loose concrete.', 'Remove loose pieces so they do not fall on anyone.', 'Repair: break out to clean concrete behind the bars, clean the bars, replace or add bars if badly rusted, treat and patch with repair mortar. Log it in a Condition survey.'],
    ['What cover (concrete over the bars) was specified, and what was achieved?', 'Will the bars be measured for loss of section before patching?']],
  ['b_top', 'beam', 'Vertical cracks at the top, over a support or column', crack('M30 40 L30 52 M170 40 L170 52 M100 40 L100 49'), 1,
    'Support (hogging) cracks', 'Where a beam runs continuously over a support, the top is in tension instead of the bottom, so fine cracks can open on the top over the support.',
    'Fine cracks are normal. Wide cracks can mean too little top steel over the support.',
    ['Measure and photograph them.', 'If wider than about 0.3 mm, ask the engineer to check the top bars over the support.'],
    ['How long were the top bars over the support (they should extend well into each span)?']],
  ['b_map', 'beam', 'Fine random "spider-web" cracks on the surface', crack('M40 50 l10 6 l8 -4 l6 8 M70 58 l12 -6 l10 6 M110 48 l6 10 l12 -4 M140 60 l10 -8 l8 6'), 0,
    'Shrinkage (crazing)', 'Concrete shrinks as it dries, especially when it dries too fast in the sun without proper curing. This leaves a shallow web of fine cracks on the surface.',
    'Cosmetic. It does not affect strength, though it shows the curing was poor.',
    ['No structural action needed.', 'Seal with paint or a coating if water can get in.'],
    ['How was the concrete cured, and for how long?']],
  ['s_beamline', 'slab', 'Straight crack along the line of a beam or wall', crack('M25 56 L175 56'), 1,
    'Joint between slab and beam', 'The slab and the beam under it move slightly differently (shrinkage, heat from the sun, deflection), so a straight crack shows along the line where they meet. Very common on roof slabs in Jamaica.',
    'Usually a serviceability problem (leaks, appearance) rather than strength.',
    ['Check the roof above for leaks along that line.', 'Seal it; on a roof slab, waterproof over the line.', 'Call the engineer if it is wide or the slab sags.'],
    ['Is the roof waterproofing intact above this line?']],
  ['s_mid', 'slab', 'Cracks across the middle of the slab, with sagging', crack('M70 40 L130 40 M62 56 L138 56 M70 72 L130 72'), 3,
    'Overload or too little steel', 'Parallel cracks through the middle of the span, especially with visible sagging, mean the slab is bending more than it should: too much load, too little bottom steel, or steel placed too high (no proper spacers).',
    'A sagging cracked slab can fail. This needs immediate attention.',
    ['Keep people out from under and on top of it.', 'Prop it from below.', 'Get the engineer to site. Remove stored loads from the slab.'],
    ['What load is on the slab (water tanks, storage, ponding water on a roof)?', 'Were spacers (chairs) used to hold the bottom bars at the right cover?']],
  ['s_corner', 'slab', 'Diagonal cracks at the corners of the slab', crack('M25 34 L50 8 M150 8 L175 34 M25 78 L50 104 M150 104 L175 78'), 1,
    'Corner cracks', 'The corners of a slab supported on all sides try to lift as it bends. Where they are held down, diagonal cracks can form unless extra corner steel was put in.',
    'Usually minor, but they can leak on a roof.',
    ['Seal on a roof slab.', 'Mention to the engineer at the next visit.'],
    ['Was corner (torsion) steel placed at the top and bottom of the corners?']],
  ['s_rust', 'slab', 'Rust lines or patches where concrete has fallen off', crack('M50 30 L150 30 M50 54 L150 54') + rust([[70, 30], [120, 54], [95, 78]]) + '<rect x="88" y="72" width="22" height="12" fill="#78716C"/>', 2,
    'Rusting reinforcement (spalling)', 'The bars in the slab are rusting, pushing the concrete off. Common on roof slabs that have leaked for years and in coastal areas.',
    'Pieces of concrete can fall on people. The slab loses strength as the bars rust away.',
    ['Remove loose concrete now so it cannot fall.', 'Stop the water coming in (roof waterproofing, gutters).', 'Repair as for rusting bars; replace bars that have lost a lot of section. Log it in a Condition survey.'],
    ['How much section have the bars lost?', 'Will the roof be waterproofed before the patch repair?']],
  ['s_punch', 'slab', 'Cracks in a ring around a column (flat slab)', '<rect x="92" y="48" width="16" height="16" fill="#475569"/>' + crack('M100 34 A22 22 0 1 1 99.9 34'), 3,
    'Punching shear', 'Where a slab sits directly on a column with no beams, the column can start to punch through the slab. A circular crack around the column is the warning sign.',
    'This kind of failure is sudden and can cause collapse.',
    ['Clear the area and prop around the column immediately.', 'Get the engineer to site now.'],
    ['Was the slab designed as a flat slab, and what shear reinforcement is at the column?']],
  ['c_horiz', 'column', 'Horizontal cracks across the column', crack('M78 30 L122 30 M78 58 L122 58 M78 86 L122 86'), 2,
    'Bending or rusting links', 'Evenly spaced horizontal cracks can follow the links (ties) when they rust, or show the column bending (frame movement, earthquake). At the top or bottom only, they often mean movement at the joint.',
    'Needs checking, especially at the top or bottom of the column.',
    ['Check for rust stains at the cracks.', 'Ask the engineer to inspect, particularly after an earthquake.'],
    ['What cover is there over the links?']],
  ['c_corner', 'column', 'Vertical cracks along the corners, with rust', crack('M83 10 L83 102 M117 10 L117 102') + rust([[83, 40], [117, 70]]), 2,
    'Rusting reinforcement', 'The corner bars are rusting and pushing the corners off. Common at the base of columns where water collects, and in coastal sites.',
    'Columns hold up everything above, so losing bar section in a column matters more than in a slab.',
    ['Remove loose concrete.', 'Get the engineer to check the bars before repair; columns may need propping during the repair.'],
    ['How will the column be supported while the concrete is broken out?']],
  ['c_split', 'column', 'Vertical cracks up the middle of the face, column bulging or crumbling', crack('M96 20 L98 92 M104 16 L102 96'), 3,
    'Crushing — overload', 'Vertical splitting cracks and crumbling concrete mean the column is being squeezed beyond its strength.',
    'This is a sign of imminent failure.',
    ['Evacuate the area. Prop the beams or slab around the column.', 'Engineer to site immediately.'],
    ['What load has been added above?']],
  ['c_x', 'column', 'Diagonal or X-shaped cracks', crack('M80 20 L120 70 M120 20 L80 70'), 3,
    'Shear — earthquake or frame movement', 'Diagonal or X cracks in a column show it was sheared sideways, usually by an earthquake or a short "captive" column between a wall and a beam.',
    'Serious; the column may have lost much of its strength.',
    ['Clear the area and prop.', 'Engineer to site now.'],
    ['Is a wall or window sill making the column act short (captive column)?']],
  ['w_opening', 'wall', 'Stepped cracks running out from the corners of a window or door', crack('M124 38 L130 38 L130 30 L138 30 L138 22 L146 22 L146 14 M82 70 L76 70 L76 78 L68 78 L68 86 L60 86 L60 94'), 1,
    'Stress at openings', 'Corners of openings concentrate stress, so movement in the wall (shrinkage, heat, slight settlement) shows up as stepped cracks through the mortar from the corners.',
    'Usually minor if fine. Wide or growing ones can point to settlement or a lintel with too little bearing.',
    ['Measure and monitor.', 'Check the lintel extends at least 150–200 mm into the wall each side of the opening.'],
    ['How far does the lintel bear on each side?', 'Is there reinforcement or a sill beam under the window?']],
  ['w_settle', 'wall', 'Stepped diagonal crack rising from near the bottom of the wall, wider at one end', crack('M30 106 L30 98 L40 98 L40 90 L50 90 L50 82 L60 82 L60 74 L70 74 L70 66'), 2,
    'Foundation settlement', 'Part of the foundation has moved down (soft or wet ground, a leaking pipe or drain, tree roots, poor fill). The wall cracks diagonally towards the part that sank. The crack is widest where the movement is greatest.',
    'Settlement can keep going, especially after rain, so it must be investigated.',
    ['Look for leaking pipes, blocked drains or ponding water near that corner.', 'Mark the crack ends with pencil and the date, and measure weekly.', 'Get the engineer to assess the foundation.'],
    ['How deep is the foundation and what was it founded on?', 'Was the ground under this part filled?']],
  ['w_vjunc', 'wall', 'Straight vertical crack where the wall meets a column or another wall', crack('M18 14 L18 106'), 1,
    'Junction crack', 'Blockwork and concrete shrink and move differently. Where a wall meets a column with no ties or dowels, a straight crack opens along the joint.',
    'Usually not structural, but a wide one means the wall is not tied in and may not be braced against hurricane wind.',
    ['Seal it.', 'Ask whether the wall is tied to the column; in a hurricane area it should be.'],
    ['Were dowels or ties cast into the column for the wall?']],
  ['w_horiztop', 'wall', 'Horizontal crack along the top, just under the roof slab or ring beam', crack('M12 20 L188 20'), 1,
    'Roof slab movement', 'A concrete roof heats up and expands in the sun and shrinks at night. The slab drags the top of the wall, leaving a horizontal crack just under it. Very common under flat concrete roofs in the Caribbean.',
    'Mainly a leak and appearance problem.',
    ['Seal it with a flexible sealant, not hard mortar.', 'Roof insulation or a reflective coating reduces the movement.'],
    ['Is there a slip joint or bearing strip between the slab and the wall?']],
  ['w_horizmid', 'wall', 'Long horizontal crack partway up, wall bulging', crack('M12 60 L188 60'), 3,
    'Wall pushed sideways', 'A horizontal crack along a bed joint with the wall bowing means something is pushing it: soil behind a retaining wall, wind on a tall unreinforced wall, or a roof spreading.',
    'A bulging wall can collapse.',
    ['Keep people away from the bulging side.', 'Prop or shore it.', 'Engineer to site now.'],
    ['Is the wall reinforced and grouted, and does it hold back soil?']],
  ['w_vmid', 'wall', 'Vertical crack in the middle of a long wall, away from openings', crack('M160 14 L158 50 L161 80 L159 106'), 1,
    'Shrinkage or temperature', 'Long walls without movement joints crack as the blocks and mortar shrink or as the wall heats and cools.',
    'Usually not structural.',
    ['Monitor; seal it.', 'Long walls should have movement joints or bond-beam reinforcement.'],
    ['Are there movement joints or horizontal joint reinforcement in this wall?']],
  ['w_lintel', 'wall', 'Cracks above a door or window, lintel sagging', crack('M82 38 L92 26 M124 38 L114 26 M92 26 L114 26'), 2,
    'Lintel problem', 'The lintel over the opening is bending too much, is too short, or has too little bearing at the ends, so the blockwork above cracks in an arch shape.',
    'If the lintel fails, the wall above can drop.',
    ['Prop the head of the opening if it is sagging.', 'Get the engineer to check the lintel size and reinforcement (use the Beam calculation).'],
    ['What lintel was used and how far does it bear on each side?']],
  ['f_random', 'floor', 'Cracks with parts of the floor sunk, sounding hollow', crack('M60 40 L80 60 L70 80 M120 45 L140 70 L160 82'), 1,
    'Poor fill under the slab', 'The ground or fill under the floor was not compacted properly, so it has settled and left the slab unsupported. Tapping finds hollow areas.',
    'Not usually a danger to the building but the floor can keep cracking and sinking.',
    ['Mark the hollow-sounding areas.', 'Options: grout under the slab, or break out and re-lay on properly compacted fill.'],
    ['How was the fill compacted, and in what layer thickness?']],
  ['f_wallline', 'floor', 'Crack along the foot of a wall', crack('M30 34 L170 34'), 1,
    'Slab settling against the wall', 'The floor slab sits on fill while the wall sits on its foundation. If the fill settles, the slab drops away from the wall.',
    'Usually minor.',
    ['Seal; monitor.'],
    ['Was the floor slab separated from the wall with a joint?']],
  ['f_map', 'floor', 'Fine random cracks on the surface', crack('M50 50 l12 6 l10 -6 l8 10 M100 60 l14 -4 l8 8 M140 50 l8 10 l10 -2'), 0,
    'Shrinkage (crazing)', 'The surface dried too quickly after placing, without proper curing.',
    'Cosmetic.',
    ['Seal or cover with the floor finish.'],
    ['How was the slab cured?']],
  ['r_craze', 'render', 'Fine map cracks in the plaster only', crack('M40 30 l14 10 l10 -8 l12 12 M90 60 l16 -6 l12 10 M130 30 l10 14 l14 -6'), 0,
    'Plaster shrinkage', 'The render was too rich in cement, too thick, or dried too fast. The blockwork behind is fine.',
    'Cosmetic.',
    ['Fill and repaint, or re-render with a weaker mix in thinner coats.'],
    ['What mix and thickness was used for the render?']],
  ['r_hollow', 'render', 'Plaster cracked and sounds hollow when tapped', '<rect x="60" y="30" width="80" height="50" fill="none" stroke="#DC2626" stroke-width="2.6" stroke-dasharray="6 4"/>', 1,
    'Render coming loose', 'The plaster has lost its bond with the wall behind (dirty or dry wall when plastered, no bonding coat).',
    'Loose plaster can fall, especially from soffits and high walls.',
    ['Hack off the loose areas and re-render with a bonding coat.'],
    ['Was a bonding coat (spatterdash) applied?']]
];
const WIDTHS = [['hair', 'Hairline — you can barely see it', 0.05], ['fine', 'Fine — up to 1 mm (a credit card edge)', 0.5], ['med', '1 to 5 mm (a coin edge)', 3], ['wide', '5 to 15 mm (a pencil fits)', 10], ['vwide', 'More than 15 mm', 20]];
const MOVING = [['no', 'Old and not changing'], ['unknown', 'Not sure'], ['yes', 'New or getting wider']];
const EXTRAS = [['sag', 'The beam, slab or lintel is sagging, or the wall or column is bulging'], ['rust', 'Rust stains or exposed bars'], ['doors', 'Doors or windows nearby are sticking'], ['water', 'Water is getting in, or there is a leaking pipe or drain nearby'], ['quake', 'It appeared after an earthquake or storm']];

function diagnose(st) {
  const P = PATTERNS.find((x) => x[0] === st.pattern); if (!P) return null;
  let sev = P[4];
  const w = (WIDTHS.find((x) => x[0] === st.width) || WIDTHS[1])[2];
  const notes = [];
  if (w >= 15) { sev += 2; notes.push('The crack is very wide (over 15 mm), which raises the concern.'); }
  else if (w >= 5) { sev += 1; notes.push('The crack is wide (5 mm or more), which raises the concern.'); }
  else if (w >= 1 && sev === 0) { sev = 1; notes.push('At over 1 mm this is wider than normal shrinkage cracking, so keep an eye on it.'); }
  if (st.moving === 'yes') { sev += 1; notes.push('A crack that is new or growing means the cause is still active.'); }
  const ex = st.extras || [];
  if (ex.includes('sag')) { sev = 3; notes.push('Sagging or bulging means the member is deforming: treat as urgent.'); }
  if (ex.includes('rust') && !/rust/i.test(P[5] + P[6])) notes.push('Rust stains also mean the bars are corroding. Plan for a concrete repair as well.');
  if (ex.includes('doors')) { sev = Math.max(sev, 2); notes.push('Sticking doors or windows nearby show the structure is moving, not just the surface.'); }
  if (ex.includes('water')) notes.push('Water makes most of these worse: settlement under foundations and rusting of bars. Stop the water first.');
  if (ex.includes('quake')) { sev = Math.max(sev, 2); notes.push('After an earthquake or storm, have the engineer inspect before the area is used again.'); }
  return { P, sev: Math.min(sev, 3), notes };
}

const GUIDE_TABS = [['crack', 'Diagnose a crack'], ['design', 'How things are designed'], ['checks', 'Site checks']];
function guideState() { try { return JSON.parse(localStorage.getItem('girder.guide')) || {}; } catch (e) { return {}; } }
function guideSave(st) { try { localStorage.setItem('girder.guide', JSON.stringify(st)); } catch (e) { /* ignore */ } }

function viewGuide(tab, sub) {
  tab = GUIDE_TABS.find((t) => t[0] === tab) ? tab : 'crack';
  shell('guide', '<h1>Site guide</h1><div class="tabs">' + GUIDE_TABS.map(([k, l]) => '<a href="#/guide/' + k + '" class="' + (k === tab ? 'on' : '') + '">' + l + '</a>').join('') + '</div><div id="gbody"></div>');
  ({ crack: guideCrack, design: () => guideDesign(sub), checks: guideChecks })[tab]();
}

// --- crack wizard
function guideCrack() {
  const st = guideState().ck || {};
  const step = (n, title, body, done) => '<div class="card gstep' + (done ? ' done' : '') + '"><div class="gnum">' + n + '</div><div style="flex:1;min-width:0"><h2>' + esc(title) + '</h2>' + body + '</div></div>';
  const choice = (name, opts, val) => '<div class="gchoices">' + opts.map(([v, l]) => '<button class="gch' + (v === val ? ' on' : '') + '" data-' + name + '="' + esc(v) + '">' + esc(l) + '</button>').join('') + '</div>';
  let h = info('How to use this', 'Answer the questions from what you can see. Pick the sketch that looks most like your crack. GIRDER gives the most likely cause, how serious it is and what to do. It is a guide to help you decide when to call the engineer — it does not replace the engineer\'s inspection.');
  h += step(1, 'Where is the crack?', choice('el', CRACK_ELEMENTS, st.el), st.el);
  if (st.el) {
    const pats = PATTERNS.filter((p) => p[1] === st.el);
    h += step(2, 'Which looks most like it?', '<div class="gpats">' + pats.map((p) => '<button class="gpat' + (p[0] === st.pattern ? ' on' : '') + '" data-pat="' + p[0] + '">' + sketch(p[1], p[3]) + '<span>' + esc(p[2]) + '</span></button>').join('') + '</div>', st.pattern);
  }
  if (st.pattern) {
    h += step(3, 'How wide is it at the widest point?', choice('w', WIDTHS.map((x) => [x[0], x[1]]), st.width) + info('How to measure', 'Hold a credit card, coin or pencil tip against the crack, or use a crack-width card. Photograph it with a ruler beside it, and write the date and width next to the crack in pencil so you can compare later.'), st.width);
    h += step(4, 'Is it moving?', choice('mv', MOVING, st.moving) + info('How to tell', 'Mark both ends of the crack with a pencil line and the date. Check again in a week or two. If it has grown past the marks, or got wider, it is moving. A strip of glass or a plastic tell-tale glued across the crack will also break or shift if it moves.'), st.moving);
    h += step(5, 'Anything else you can see? (tick any)', '<div class="gchoices">' + EXTRAS.map(([v, l]) => '<button class="gch' + ((st.extras || []).includes(v) ? ' on' : '') + '" data-ex="' + v + '">' + ((st.extras || []).includes(v) ? '☑ ' : '☐ ') + esc(l) + '</button>').join('') + '</div>', true);
  }
  h += '<div id="gres"></div>';
  $('#gbody').innerHTML = h;
  const set = (o) => { const S = guideState(); S.ck = Object.assign(S.ck || {}, o); guideSave(S); guideCrack(); };
  document.querySelectorAll('[data-el]').forEach((b) => { b.onclick = () => set({ el: b.dataset.el, pattern: '', width: '', moving: '' }); });
  document.querySelectorAll('[data-pat]').forEach((b) => { b.onclick = () => set({ pattern: b.dataset.pat }); });
  document.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => set({ width: b.dataset.w }); });
  document.querySelectorAll('[data-mv]').forEach((b) => { b.onclick = () => set({ moving: b.dataset.mv }); });
  document.querySelectorAll('[data-ex]').forEach((b) => { b.onclick = () => { const ex = (guideState().ck || {}).extras || []; set({ extras: ex.includes(b.dataset.ex) ? ex.filter((x) => x !== b.dataset.ex) : ex.concat([b.dataset.ex]) }); }; });
  if (st.pattern && st.width && st.moving) {
    const D = diagnose(st), P = D.P, S = SEV[D.sev];
    const text = 'GIRDER site guide — crack assessment\n' + (CRACK_ELEMENTS.find((x) => x[0] === st.el) || [, ''])[1] + ': ' + P[2] + '\nWidth: ' + (WIDTHS.find((x) => x[0] === st.width) || [, ''])[1] + '; ' + (MOVING.find((x) => x[0] === st.moving) || [, ''])[1] + '\nLikely cause: ' + P[5] + '\nSeriousness: ' + S[0] + ' — ' + S[2] + '\nWhat to do:\n- ' + P[8].join('\n- ') + '\nQuestions for the contractor:\n- ' + P[9].join('\n- ');
    $('#gres').innerHTML = '<div class="card gresult" style="border-top:8px solid ' + S[1] + '">' +
      '<div class="row" style="justify-content:space-between"><div><div class="muted">Most likely</div><h2 style="font-size:22px;margin:2px 0">' + esc(P[5]) + '</h2></div><span class="gsev" style="background:' + S[1] + '">' + esc(S[0]) + '</span></div>' +
      '<div class="banner" style="background:' + S[1] + ';color:#fff;font-weight:600">' + esc(S[2]) + '</div>' +
      '<h3>What is happening</h3><p>' + esc(P[6]) + '</p><p>' + esc(P[7]) + '</p>' +
      (D.notes.length ? '<h3>From your answers</h3><ul>' + D.notes.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
      '<h3>What to do</h3><ol>' + P[8].map((x) => '<li>' + esc(x) + '</li>').join('') + '</ol>' +
      '<h3>Ask the contractor or engineer</h3><ul>' + P[9].map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' +
      '<div class="row" style="margin-top:10px"><button class="btn" id="gshare">Send to the engineer</button><button class="btn light" id="greset">Start again</button></div>' +
      '<p class="muted" style="margin-top:10px">A guide to the usual causes. The engineer\'s inspection decides the cause and the repair.</p></div>';
    $('#gshare').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Crack assessment', text }); else { await navigator.clipboard.writeText(text); toast('Copied — paste it into WhatsApp or an email'); } } catch (e) { /* cancelled */ } };
    $('#greset').onclick = () => { const S2 = guideState(); S2.ck = {}; guideSave(S2); guideCrack(); window.scrollTo(0, 0); };
    if (!guideState().ckShown || guideState().ckShown !== st.pattern + st.width + st.moving) { const S2 = guideState(); S2.ckShown = st.pattern + st.width + st.moving; guideSave(S2); setTimeout(() => $('#gres').scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
  }
}

// --- design walkthroughs
const DESIGN = [
  ['beam', 'Beam', 'beam', [
    ['What a beam does', 'A beam carries the floor or roof and the walls on it across an opening, and hands the load to the columns or walls at each end. Under load it bends: the bottom stretches and the top squeezes. Concrete is strong when squeezed but cracks when stretched, so steel bars go in the bottom to take the stretching.'],
    ['1. Work out the load', 'Add up everything it holds: its own weight, the slab or roof it carries (a strip half-way to the next beam on each side), finishes, walls on top, and the people and furniture (the "live" load, set by the code for each use, such as classrooms). The engineer then multiplies these by safety factors.'],
    ['2. Choose the size', 'The depth matters most: a deeper beam is much stiffer and stronger. A rule of thumb for depth is the span ÷ 12 for a simply supported beam, or span ÷ 15 when it carries on over supports. So a 6 m beam is roughly 400–500 mm deep. The width is usually the block width (150–230 mm) or about half the depth.'],
    ['3. Bottom bars for bending', 'The bending is greatest in the middle of the span, so that is where the bottom bars do the most work. The engineer works out the steel area needed and picks the bars, for example 3 × 16 mm. The bars must run into the supports and be lapped properly — never all lapped at mid-span.'],
    ['4. Top bars over supports', 'Where a beam continues over a support, it bends the other way there, so the top needs bars over the support running well into each span (typically a quarter of the span or more).'],
    ['5. Links (stirrups) for shear', 'Near the supports the "slicing" force is highest, so links are placed closer together there (for example every 100–150 mm) and further apart in the middle. Links must be closed loops with proper hooks.'],
    ['6. Check it will not sag', 'The engineer checks deflection, which is mostly controlled by the depth. Too shallow a beam may be strong enough but sag and crack the walls under it.'],
    ['What to check on site', '• Bar sizes and numbers match the drawing. • Bottom bars sit on spacers giving the cover on the drawing (usually 40 mm; 50 mm near the sea). • Links at the right spacing, closer near supports, hooks turned in. • Laps at least about 40–50 bar diameters (650–800 mm for 16 mm bars) and not all in one place. • Formwork propped and not sagging before the pour.']
  ]],
  ['slab', 'Suspended slab', 'slab', [
    ['What a slab does', 'A slab is the floor or roof plate. It carries the load to the beams or walls around it. A slab supported on two opposite sides bends one way; one supported on all four sides, and roughly square, bends both ways and needs bars both ways.'],
    ['1. Thickness', 'Rule of thumb: span ÷ 28 to 30 for a continuous slab, ÷ 20 for a simply supported one. Most school floor and roof slabs are 125–150 mm. A thicker slab sags less and resists cracking.'],
    ['2. Bottom bars', 'The main bars go in the bottom, across the short span, because that is the direction that bends most — for example 12 mm at 200 mm centres. Distribution bars go on top of them the other way.'],
    ['3. Top bars at the supports', 'Over the beams and walls the slab bends the other way, so top bars run over the supports and out into each span. On roof slabs these top bars also control cracking along the beam lines.'],
    ['4. Corners', 'Slabs supported on all sides need extra corner bars, top and bottom, to stop diagonal corner cracks.'],
    ['What to check on site', '• Bottom bars on spacers (chairs) — usually 25 mm cover inside, more on a roof exposed to weather. • Top bars held up on chairs so workers walking on them do not push them down; bars stepped on and flattened is the most common slab fault. • Spacing matches the drawing. • Concrete compacted and cured (kept wet) for at least 7 days. • Props left in until the engineer allows removal.']
  ]],
  ['column', 'Column', 'column', [
    ['What a column does', 'A column carries the load of everything above straight down to the foundation. It is mainly squeezed, so concrete does most of the work, with steel bars helping and links holding the bars from buckling outwards.'],
    ['1. Load', 'Add up the floor and roof areas the column holds (half-way to the next column each way) and the beams and walls on them.'],
    ['2. Size', 'For one or two storeys, columns are commonly 230 × 230 mm to 300 × 300 mm. Tall, thin columns can buckle, so the height compared with the width matters.'],
    ['3. Bars and links', 'At least 4 bars (one in each corner), usually 12–16 mm, between about 1% and 4% of the area. Links of 8–10 mm hold the bars; they are closer at the top and bottom, near the beams, especially in earthquake zones.'],
    ['What to check on site', '• Bars and links as drawn, links closed with hooks turned in. • Cover about 40 mm, using spacers on all faces. • Laps in the bars at the right place (often just above the floor) and long enough. • Column formwork plumb and braced. • Concrete placed in lifts and vibrated so there is no honeycombing at the bottom.']
  ]],
  ['footing', 'Pad footing', 'footing', [
    ['What a footing does', 'The footing spreads the column load onto the ground over a big enough area that the soil can carry it without sinking.'],
    ['1. Size from the soil', 'Footing area = load ÷ allowable soil pressure from the soil report. Weak soil needs a bigger footing. For example, 500 kN on soil good for 150 kPa needs about 3.3 m², a footing about 1.85 m square.'],
    ['2. Depth below ground', 'It must sit on firm natural ground below topsoil, roots and made-up fill, usually at least 0.9–1.2 m down. The engineer or soil report sets the founding level.'],
    ['3. Thickness and bars', 'The footing bends upwards like an upside-down slab, so the bars go in the bottom, both ways. Its thickness (often 300–500 mm) is set so the column does not punch through it.'],
    ['What to check on site', '• The excavation reaches firm ground at the level on the drawing, with no soft spots, water or loose soil (ask the engineer to inspect before blinding). • 50–75 mm blinding concrete under it. • 75 mm cover to bars on the bottom and sides (use proper spacers, not stones). • Column starter bars in the right place and braced so they do not move in the pour.']
  ]],
  ['masonry', 'Reinforced block wall', 'masonry', [
    ['What the steel does', 'Concrete block walls in Jamaica are reinforced with vertical bars in grouted cores so they can resist hurricane wind and earthquakes, which push the wall sideways.'],
    ['1. Vertical bars', 'Typically 12 mm bars every 400–800 mm, plus at every corner, wall end and each side of openings. Each bar sits in a block core that is filled solid with grout or concrete.'],
    ['2. Horizontal reinforcement', 'Bond beams (reinforced courses or a ring beam) tie the walls together at the top and often at mid-height, and lintels go over openings.'],
    ['3. Ties to the frame', 'Bars from the foundation run up into the wall, and the vertical bars run into the ring beam, so the wall is tied top and bottom.'],
    ['What to check on site', '• Bars in the right cores at the drawn spacing, lapped to the starter bars. • Cores filled solid with no voids — rod or vibrate the fill; check cleanouts at the bottom. • Mortar joints full. • Blocks of the specified strength, wetted in hot weather. • Ring beam steel continuous round corners.']
  ]],
  ['lintel', 'Lintel', 'beam', [
    ['What a lintel does', 'A lintel is a small beam over a door or window that carries the wall above the opening.'],
    ['Rules of thumb', 'It must bear at least 150–200 mm into the wall on each side. Depth is often one or two block courses (200–400 mm) for openings up to about 2 m, with 2 bars at the bottom and links. Wider openings or lintels carrying a slab need an engineer\'s design — use the Beam calculation.'],
    ['What to check on site', '• Bearing length each side. • Bars at the bottom with proper cover. • Propped until the concrete has gained strength.']
  ]],
  ['roof', 'Roof and hurricane straps', 'uplift', [
    ['Why roofs fail in hurricanes', 'Wind blowing over a roof sucks it upward, much like an aircraft wing. The edges, corners and overhangs get the strongest suction. Most roof failures start when the connections pull apart, not when the rafters break.'],
    ['1. A continuous load path', 'Every part must be tied to the part below: sheeting screwed to purlins, purlins to rafters, rafters strapped to the ring beam, and the ring beam tied into the reinforced walls down to the foundation.'],
    ['2. Straps', 'Each rafter or truss gets a hurricane strap at each end. The engineer works out the uplift and picks a strap with enough capacity, sometimes two straps at corners. Use GIRDER\'s Roof uplift and straps calculation.'],
    ['3. Sheeting fixings', 'Roof screws at closer spacing at the edges, ridges and corners, with washers, into every purlin.'],
    ['What to check on site', '• A strap at every rafter end, nailed or screwed with every hole filled using the specified fixings. • Straps cast into or bolted to the ring beam, not just to a block. • Screw spacing closer at edges and corners. • Overhangs not longer than designed.']
  ]]
];
const DESIGN_CALC = { beam: 'beam', slab: 'slab', column: 'column', footing: 'footing', masonry: 'masonry', lintel: 'beam', roof: 'uplift' };
function guideDesign(sub) {
  const D = DESIGN.find((x) => x[0] === sub);
  if (!D) {
    $('#gbody').innerHTML = '<p class="muted">Plain-English explanations of how each part of a building is designed and what to check on site.</p><div class="grid g2">' + DESIGN.map((d) => '<a class="card gdcard" href="#/guide/design/' + d[0] + '"><h2>' + esc(d[1]) + '</h2><div class="muted">' + esc(d[3][0][1].slice(0, 110)) + '…</div></a>').join('') + '</div>';
    return;
  }
  const calc = DESIGN_CALC[D[0]];
  $('#gbody').innerHTML = '<div class="muted"><a href="#/guide/design">How things are designed</a> › ' + esc(D[1]) + '</div><h2 style="font-size:22px">How a ' + esc(D[1].toLowerCase()) + ' is designed</h2>' +
    D[3].map(([t, b], i) => '<div class="card' + (/site/i.test(t) ? ' gsite' : '') + '"><h3 style="margin-top:0">' + esc(t) + '</h3><p style="margin:0;white-space:pre-line">' + esc(b.replace(/ • /g, '\n• ')) + '</p></div>').join('') +
    '<div class="card" style="border-left:6px solid var(--orange)"><h3 style="margin-top:0">Try it with numbers</h3><p>Open GIRDER\'s ' + esc(TYPES[calc].label.toLowerCase()) + ' calculation to see these steps worked through with real sizes and loads.</p><button class="btn" id="gtry">Open the ' + esc(TYPES[calc].label.toLowerCase()) + ' calculation</button></div>' +
    '<p class="muted">Rules of thumb help you judge whether something looks right. The engineer\'s design and drawings always govern.</p>';
  $('#gtry').onclick = () => pickProjectThen((P) => go('#/p/' + P.id + '/new/' + calc), calc);
}
function pickProjectThen(fn, type) {
  const ps = DB.projects.filter((p) => !(TYPES[type] && TYPES[type].aciOnly && p.code !== 'ACI'));
  if (!ps.length) { toast('Create a project first'); go('#/newproject'); return; }
  if (ps.length === 1) return fn(ps[0]);
  modal('<h2>Which project?</h2><div style="display:flex;flex-direction:column;gap:8px;margin:10px 0">' + ps.map((p) => '<button class="btn sec" data-pp="' + p.id + '" style="justify-content:flex-start">' + esc(p.name) + '</button>').join('') + '</div><button class="btn light" data-n>Cancel</button>', (bg, close) => {
    bg.querySelector('[data-n]').onclick = close;
    bg.querySelectorAll('[data-pp]').forEach((b) => { b.onclick = () => { close(); fn(DB.projects.find((p) => p.id === b.dataset.pp)); }; });
  });
}

// --- site checks (concrete pour)
const CHECKS = [
  ['Before the pour', [
    'Excavation or formwork at the right levels and sizes; formwork clean, oiled, tight (no gaps for grout to leak) and well propped.',
    'Engineer has inspected the steel (and the excavation for footings) and given approval.',
    'Bar sizes, numbers and spacing match the drawings.',
    'Spacers in place so the cover is right: about 25 mm slabs, 40 mm beams and columns, 50 mm near the sea or outside, 75 mm against the ground.',
    'Laps long enough (about 40–50 × bar diameter) and staggered; links closed with hooks turned in.',
    'Starter bars, ducts, sleeves and cast-in items (straps, bolts) fixed in position.',
    'Enough labour, vibrator working (and a spare), concrete supply booked, weather checked.'
  ]],
  ['During the pour', [
    'Check delivery tickets: right grade and mix; reject a load that has been in the truck too long (often more than about 90 minutes).',
    'Do a slump test; no water added on site to make it flow.',
    'Take test cubes or cylinders (usually a set per load or per specified volume), labelled with the date and location.',
    'Concrete placed in layers and vibrated thoroughly, especially at corners and around dense steel — but not over-vibrated.',
    'Nobody walking on or flattening the top steel.',
    'Watch the props and formwork for movement or leaks while pouring.'
  ]],
  ['After the pour', [
    'Start curing as soon as the surface can take it: keep it wet (ponding, wet hessian, sprinkling) or use a curing compound, for at least 7 days. In Jamaican sun this is what prevents most cracking.',
    'Do not load the slab or strike the props until the engineer allows (often 7–14 days for slab props, longer for long spans).',
    'Check the finished surface for honeycombing, cracks and exposed bars; record any with photos.',
    'Follow up the cube results at 7 and 28 days; report any failures to the engineer.'
  ]]
];
function guideChecks() {
  const st = guideState().chk || {};
  $('#gbody').innerHTML = '<p class="muted">Tick off the checks for a concrete pour. Your ticks are kept on this device until you clear them.</p>' +
    CHECKS.map(([t, items], gi) => '<div class="card"><h2>' + esc(t) + '</h2>' + items.map((x, i) => { const k = gi + '_' + i; return '<label class="gcheck' + (st[k] ? ' on' : '') + '"><input type="checkbox" data-k="' + k + '"' + (st[k] ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '</div>').join('') +
    '<button class="btn light" id="gclr">Clear all ticks</button>';
  document.querySelectorAll('[data-k]').forEach((cb) => { cb.onchange = () => { const S = guideState(); S.chk = S.chk || {}; S.chk[cb.dataset.k] = cb.checked; guideSave(S); cb.parentElement.classList.toggle('on', cb.checked); }; });
  $('#gclr').onclick = () => { const S = guideState(); S.chk = {}; guideSave(S); guideChecks(); };
}
