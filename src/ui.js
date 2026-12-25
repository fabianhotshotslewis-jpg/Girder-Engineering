/* GIRDER user interface */
(function () {
'use strict';
const APP_VERSION = '2.4.0';
const KEY = 'girder.v1';
const E = window.GE;
const $ = (s, r) => (r || document).querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };

// ---------------------------------------------------------------- storage
let DB;
function load() {
  try { DB = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { DB = null; }
  if (!DB) DB = { version: 1, settings: { name: '', role: '', bars: 'metric' }, projects: [] };
  DB.settings = Object.assign({ name: '', role: '', bars: 'metric' }, DB.settings || {});
}
let backupTimer = null;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('Could not save: storage is full.'); }
  if (window.girderDesktop) { clearTimeout(backupTimer); backupTimer = setTimeout(() => autoBackup(), 20000); }
  syncSoon();
}
function markDeleted(id) { DB.deleted = (DB.deleted || []).filter((x) => x.id !== id).concat([{ id, at: new Date().toISOString() }]).slice(-2000); }

// ---------------------------------------------------------------- cloud sync (shared PROMETHEUS cloud database, own key)
const SB_URL = 'https://pzpebnbnuqfoyvdxsikt.supabase.co', SB_KEY = 'sb_publishable_A_JDa9bNOb2Taqx7F0OHlA_pDlfMwU6', SB_TABLE = 'prometheus_workspaces';
const SYNC_KEY = 'girder.sync';
function syncCfg() { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } }
function syncSet(o) { const c = Object.assign(syncCfg(), o); try { localStorage.setItem(SYNC_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ } return c; }
function newSyncCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const r = new Uint32Array(8); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(r) : r.forEach((x, i) => { r[i] = Math.random() * 1e9; }); r.forEach((x) => { s += A[x % A.length]; }); return s.slice(0, 4) + '-' + s.slice(4); }
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.{4}).*$/, '$1-$2');
let syncState = { status: 'off', at: null, busy: false, err: '' }, syncTimer = null, syncAgain = false;
function syncSoon() { if (!syncCfg().code) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), 2500); }
async function sbGet(code) {
  const r = await fetch(SB_URL + '/rest/v1/' + SB_TABLE + '?select=data,updated_at&code=eq.' + encodeURIComponent('girder:' + code), { headers: { apikey: SB_KEY, Accept: 'application/json' }, cache: 'no-store' });
  if (!r.ok) throw new Error('cloud ' + r.status);
  const a = await r.json(); return a && a[0] ? a[0].data : null;
}
async function sbPut(code, data) {
  const r = await fetch(SB_URL + '/rest/v1/' + SB_TABLE + '?on_conflict=code', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ code: 'girder:' + code, data, updated_at: new Date().toISOString() }]) });
  if (!r.ok) throw new Error('cloud ' + r.status);
}
const newer = (a, b) => String(a || '') >= String(b || '');
// Merge two copies: projects and calculations by id, newest edit wins; deletions win over older edits
function mergeDB(local, remote) {
  if (!remote || !Array.isArray(remote.projects)) return local;
  const del = {};
  (local.deleted || []).concat(remote.deleted || []).forEach((d) => { if (!del[d.id] || d.at > del[d.id]) del[d.id] = d.at; });
  const alive = (x) => !(del[x.id] && del[x.id] >= String(x.updated || x.created || ''));
  const byId = {};
  for (const p of (remote.projects || []).concat(local.projects || [])) {
    const q = byId[p.id];
    if (!q) { byId[p.id] = JSON.parse(JSON.stringify(p)); continue; }
    const base = newer(p.updated, q.updated) ? JSON.parse(JSON.stringify(p)) : q;
    const other = base === q ? p : q;
    const cs = {};
    for (const c of (other.calcs || []).concat(base.calcs || [])) { if (!cs[c.id] || newer(c.updated, cs[c.id].updated)) cs[c.id] = c; }
    base.calcs = Object.values(cs);
    base.seq = base.seq || {};
    for (const [k, v] of Object.entries(other.seq || {})) base.seq[k] = Math.max(base.seq[k] || 0, v);
    byId[p.id] = base;
  }
  const projects = Object.values(byId).filter(alive).map((p) => Object.assign(p, { calcs: (p.calcs || []).filter(alive) }));
  const es = {};
  for (const e of (remote.estimates || []).concat(local.estimates || [])) { if (!es[e.id] || newer(e.updated, es[e.id].updated)) es[e.id] = e; }
  const estimates = Object.values(es).filter(alive);
  const ds = {};
  for (const e of (remote.drawings || []).concat(local.drawings || [])) { if (!ds[e.id] || newer(e.updated, ds[e.id].updated)) ds[e.id] = e; }
  const drawings = Object.values(ds).filter(alive);
  const ms = {};
  for (const e of (remote.measures || []).concat(local.measures || [])) { if (!ms[e.id] || newer(e.updated, ms[e.id].updated)) ms[e.id] = e; }
  const measures = Object.values(ms).filter(alive);
  const pp = {};
  for (const e of (remote.prepours || []).concat(local.prepours || [])) { if (!pp[e.id] || newer(e.updated, pp[e.id].updated)) pp[e.id] = e; }
  const prepours = Object.values(pp).filter(alive);
  return Object.assign({}, local, { projects, estimates, drawings, measures, prepours, deleted: Object.entries(del).map(([id, at]) => ({ id, at })).slice(-2000) });
}
async function syncNow(manual) {
  const code = syncCfg().code;
  if (!code) return;
  if (syncState.busy) { syncAgain = true; return; }
  if (!navigator.onLine) { syncState.status = 'offline'; paintSync(); return; }
  syncState.busy = true; syncState.status = 'syncing'; paintSync();
  try {
    load();
    const remote = await sbGet(code);
    const before = JSON.stringify(DB.projects) + JSON.stringify(DB.estimates || []) + JSON.stringify(DB.drawings || []) + JSON.stringify(DB.measures || []) + JSON.stringify(DB.prepours || []) + JSON.stringify(DB.deleted || []);
    const merged = mergeDB(DB, remote);
    const changedHere = before !== JSON.stringify(merged.projects) + JSON.stringify(merged.estimates || []) + JSON.stringify(merged.drawings || []) + JSON.stringify(merged.measures || []) + JSON.stringify(merged.prepours || []) + JSON.stringify(merged.deleted || []);
    DB = merged;
    try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { /* full */ }
    const out = { app: 'GIRDER', version: APP_VERSION, projects: DB.projects, estimates: DB.estimates || [], drawings: DB.drawings || [], measures: DB.measures || [], prepours: DB.prepours || [], deleted: DB.deleted || [] };
    if (!remote || JSON.stringify(remote.projects) !== JSON.stringify(out.projects) || JSON.stringify(remote.estimates || []) !== JSON.stringify(out.estimates) || JSON.stringify(remote.drawings || []) !== JSON.stringify(out.drawings) || JSON.stringify(remote.measures || []) !== JSON.stringify(out.measures) || JSON.stringify(remote.prepours || []) !== JSON.stringify(out.prepours) || JSON.stringify(remote.deleted || []) !== JSON.stringify(out.deleted)) await sbPut(code, out);
    syncState = { status: 'ok', at: new Date(), busy: false, err: '' };
    syncSet({ last: new Date().toISOString() });
    if (changedHere && canRerender()) render(); else paintSync();
    if (manual) toast('Synced');
  } catch (e) {
    syncState = { status: 'error', at: syncState.at, busy: false, err: String(e && e.message || e) };
    paintSync();
    if (manual) toast('Could not reach the cloud — your work is safe on this device');
  }
  if (syncAgain) { syncAgain = false; syncSoon(); }
}
function canRerender() { const a = document.activeElement; return !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) && !document.querySelector('.modal-bg'); }
function paintSync() {
  const el = document.getElementById('syncpill'); if (!el) return;
  const c = syncCfg();
  if (!c.code) { el.style.display = 'none'; return; }
  el.style.display = '';
  const t = syncState.at ? syncState.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const m = { syncing: ['☁ Syncing…', '#1D4ED8'], ok: ['☁ Synced ' + t, '#15803D'], offline: ['☁ Offline — saved here', '#64748B'], error: ['☁ Sync failed — saved here', '#DC2626'], off: ['☁ Sync on', '#15803D'] }[syncState.status] || ['☁', '#64748B'];
  el.textContent = m[0]; el.style.background = m[1];
}
window.addEventListener('online', () => syncSoon());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);
async function autoBackup() {
  if (!window.girderDesktop) return null;
  try { const info = await window.girderDesktop.getBackupInfo(); if (!info.folder) return null; return await window.girderDesktop.writeBackup(JSON.stringify(DB, null, 1)); } catch (e) { return null; }
}
window.__girderBackupOnClose = autoBackup;

function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function modal(html, onReady) {
  const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.innerHTML = '<div class="modal">' + html + '</div>';
  document.body.appendChild(bg); const close = () => bg.remove(); if (onReady) onReady(bg, close); return close;
}
function confirmBox(msg, yes, onYes) {
  modal('<p style="margin-top:0">' + msg + '</p><div class="row" style="justify-content:flex-end"><button class="btn light" data-n>Cancel</button><button class="btn red" data-y>' + esc(yes) + '</button></div>', (bg, close) => {
    bg.querySelector('[data-n]').onclick = close; bg.querySelector('[data-y]').onclick = () => { close(); onYes(); };
  });
}
const info = (title, body) => '<details class="info"><summary>' + esc(title) + '</summary><div>' + body + '</div></details>';

// ---------------------------------------------------------------- reference data
const COUNTRIES = ['Jamaica', 'Other Caribbean', 'USA', 'UK', 'Europe', 'Other'];
const PARISHES = ['Kingston', 'St Andrew', 'St Thomas', 'Portland', 'St Mary', 'St Ann', 'Trelawny', 'St James', 'Hanover', 'Westmoreland', 'St Elizabeth', 'Manchester', 'Clarendon', 'St Catherine'];
const PTYPES = ['School', 'Health facility', 'Office / public building', 'Housing', 'Commercial', 'Road / drainage', 'Other'];
const TYPES = {
  loads: { label: 'Area loads', prefix: 'L', icon: '▤' },
  wind: { label: 'Wind', prefix: 'W', icon: '≋' },
  seismic: { label: 'Seismic', prefix: 'E', icon: '∿' },
  beam: { label: 'Beam', prefix: 'B', icon: '━' },
  slab: { label: 'Slab', prefix: 'S', icon: '▭' },
  column: { label: 'Column', prefix: 'C', icon: '┃' },
  footing: { label: 'Pad footing', prefix: 'F', icon: '▟' },
  lap: { label: 'Laps and anchorage', prefix: 'LP', icon: '⇋' },
  bbs: { label: 'Bar schedule', prefix: 'BBS', icon: '☰' },
  masonry: { label: 'Block wall', prefix: 'M', icon: '▦', aciOnly: true },
  timber: { label: 'Timber roof member', prefix: 'T', icon: '⟋', aciOnly: true },
  uplift: { label: 'Roof uplift and straps', prefix: 'U', icon: '⇡', aciOnly: true },
  drain: { label: 'Gutters and downpipes', prefix: 'D', icon: '⌄' },
  runoff: { label: 'Site runoff and drains', prefix: 'R', icon: '≈' },
  existing: { label: 'Existing beam check', prefix: 'X', icon: '⌕' },
  defects: { label: 'Condition survey', prefix: 'CS', icon: '⚑' },
  steelbeam: { label: 'Steel beam', prefix: 'SB', icon: 'Ɪ', aciOnly: true },
  steelcol: { label: 'Steel column', prefix: 'SC', icon: 'Ɪ', aciOnly: true },
  connection: { label: 'Bolts and welds', prefix: 'J', icon: '⊕', aciOnly: true },
  levels: { label: 'Levelling', prefix: 'LV', icon: '⊼' },
  earthworks: { label: 'Cut and fill', prefix: 'EW', icon: '◭' },
  setout: { label: 'Setting out', prefix: 'SO', icon: '⌖' },
  bearing: { label: 'Soil bearing capacity', prefix: 'G', icon: '▁' },
  formwork: { label: 'Formwork pressure', prefix: 'FW', icon: '▯' },
  props: { label: 'Props under a pour', prefix: 'P', icon: '╥' },
  scaffold: { label: 'Scaffold leg load', prefix: 'SF', icon: '╫' }
};
const COMPARABLE = ['beam', 'slab', 'column', 'footing', 'loads', 'lap', 'existing'];
const STATUS = ['Draft', 'Checked', 'Signed off', 'Superseded'];
const statusPill = (s) => '<span class="pill ' + ({ Draft: '', Checked: 'blue', 'Signed off': 'ok', Superseded: 'warn' }[s] || '') + '">' + esc(s) + '</span>';
const resultPill = (ok) => ok ? '<span class="pill ok">PASS</span>' : '<span class="pill bad">DOES NOT PASS</span>';

function barOpts() { return E.BARS[DB.settings.bars === 'imperial' ? 'imperial' : 'metric'].map((b) => [b.id, b.label]); }
function barDef(metric) { if (DB.settings.bars !== 'imperial') return metric; return { '10': '#3', '12': '#4', '16': '#5', '20': '#6', '25': '#8' }[metric] || '#5'; }
function supportOpts(code, member) {
  const o = [['ss', 'Simply supported'], ['end', 'Continuous — end span'], ['int', 'Continuous — interior span'], ['cant', 'Cantilever'], ['user', 'From analysis (enter moments)']];
  return code === 'EC' ? o.filter((x) => ['ss', 'cant', 'user'].includes(x[0])) : o;
}
const deflOpts = [['ss', 'Simply supported'], ['end', 'End span'], ['int', 'Interior span'], ['cant', 'Cantilever']];

// ---------------------------------------------------------------- form definitions
// field: {k,label,unit,t:'num'|'sel'|'text'|'list',opts,def,show(v),hint}
function fields(type, code) {
  const C = E.CODES[code];
  const mat = [
    { h: 'Materials' },
    { k: 'fc', label: 'Concrete ' + C.concrete, t: 'sel', opts: C.fcGrades.map(([v, l]) => [String(v), l]), def: String(C.fcDefault) },
    { k: 'fy', label: 'Main steel yield strength', t: 'sel', opts: C.fyGrades.map(([v, l]) => [String(v), l]), def: String(C.fyDefault) }
  ];
  const user = (v) => v.support === 'user';
  if (type === 'beam') return [
    { k: 'name', label: 'Element mark / location', t: 'text', def: 'Beam B1', wide: true },
    { h: 'Span and section' },
    { k: 'L', label: 'Span', unit: 'm', t: 'num', def: 5 },
    { k: 'support', label: 'Support condition', t: 'sel', opts: supportOpts(code), def: 'ss' },
    { k: 'b', label: 'Width b', unit: 'mm', t: 'num', def: 230 },
    { k: 'h', label: 'Overall depth h', unit: 'mm', t: 'num', def: 450 },
    { k: 'cover', label: 'Cover to links', unit: 'mm', t: 'num', def: 40 },
    { h: 'Loads (characteristic, not factored)' },
    { k: 'gk', label: 'Dead line load (walls, etc.)', unit: 'kN/m', t: 'num', def: 0, hint: 'Self-weight is added for you' },
    { k: 'qk', label: 'Live line load', unit: 'kN/m', t: 'num', def: 0 },
    { k: 'trib', label: 'Floor / roof width carried', unit: 'm', t: 'num', def: 0 },
    { k: 'gkA', label: 'Floor / roof dead load', unit: 'kPa', t: 'num', def: 0 },
    { k: 'qkA', label: 'Floor / roof live load', unit: 'kPa', t: 'num', def: 0 },
    { h: 'Design values from analysis', show: user },
    { k: 'Msag', label: 'Span moment M+ (design)', unit: 'kNm', t: 'num', def: 0, show: user },
    { k: 'Mhog', label: 'Support moment M− (design)', unit: 'kNm', t: 'num', def: 0, show: user },
    { k: 'V', label: 'Shear V (design)', unit: 'kN', t: 'num', def: 0, show: user },
    { k: 'defl', label: 'Span type for deflection', t: 'sel', opts: deflOpts, def: 'ss', show: user },
    ...mat,
    { k: 'fyv', label: 'Link yield strength', t: 'sel', opts: C.fyGrades.map(([v, l]) => [String(v), l]), def: String(C.fyvDefault) },
    { h: 'Bars' },
    { k: 'bar', label: 'Bottom bar size', t: 'sel', opts: barOpts(), def: barDef('16') },
    { k: 'topBar', label: 'Top bar size', t: 'sel', opts: barOpts(), def: barDef('12') },
    { k: 'link', label: 'Link size', t: 'sel', opts: barOpts(), def: barDef('10') },
    { k: 'legs', label: 'Link legs', t: 'sel', opts: [['2', '2 legs'], ['3', '3 legs'], ['4', '4 legs']], def: '2' },
    { k: 'agg', label: 'Max. aggregate size', unit: 'mm', t: 'num', def: 20 }
  ];
  if (type === 'slab') return [
    { k: 'name', label: 'Element mark / location', t: 'text', def: 'Slab S1', wide: true },
    { h: 'Span and thickness (one-way, per metre width)' },
    { k: 'L', label: 'Span', unit: 'm', t: 'num', def: 3.5 },
    { k: 'support', label: 'Support condition', t: 'sel', opts: supportOpts(code), def: 'ss' },
    { k: 'h', label: 'Thickness h', unit: 'mm', t: 'num', def: 150 },
    { k: 'cover', label: 'Cover', unit: 'mm', t: 'num', def: 25 },
    { h: 'Loads (characteristic, not factored)' },
    { k: 'gkA', label: 'Finishes, services, partitions', unit: 'kPa', t: 'num', def: 1.5, hint: 'Self-weight is added for you' },
    { k: 'qkA', label: 'Live load', unit: 'kPa', t: 'num', def: code === 'ACI' ? 1.92 : 3 },
    { h: 'Design values from analysis (per metre)', show: user },
    { k: 'Msag', label: 'Span moment M+ (design)', unit: 'kNm/m', t: 'num', def: 0, show: user },
    { k: 'Mhog', label: 'Support moment M− (design)', unit: 'kNm/m', t: 'num', def: 0, show: user },
    { k: 'V', label: 'Shear V (design)', unit: 'kN/m', t: 'num', def: 0, show: user },
    { k: 'defl', label: 'Span type for deflection', t: 'sel', opts: deflOpts, def: 'ss', show: user },
    ...mat,
    { h: 'Bars' },
    { k: 'bar', label: 'Main bar size', t: 'sel', opts: barOpts(), def: barDef('12') },
    { k: 'distBar', label: 'Distribution bar size', t: 'sel', opts: barOpts(), def: barDef('10') }
  ];
  if (type === 'column') return [
    { k: 'name', label: 'Element mark / location', t: 'text', def: 'Column C1', wide: true },
    { h: 'Section and height' },
    { k: 'b', label: 'Width b', unit: 'mm', t: 'num', def: 300 },
    { k: 'h', label: 'Depth h (direction of bending)', unit: 'mm', t: 'num', def: 300 },
    { k: 'cover', label: 'Cover to links', unit: 'mm', t: 'num', def: 40 },
    { k: 'lu', label: 'Clear height', unit: 'm', t: 'num', def: 3 },
    { k: 'k', label: 'Effective length factor', t: 'num', def: 1, hint: 'Braced frames: 1.0 or less' },
    { k: 'braced', label: 'Frame', t: 'sel', opts: [['yes', 'Braced (walls or bracing take sideways load)'], ['no', 'Unbraced (sway frame)']], def: 'yes' },
    { k: 'ends', label: 'End moments', t: 'sel', opts: [['single', 'Equal, single curvature / not known'], ['zero', 'Moment at one end only'], ['double', 'Equal, double curvature']], def: 'single', show: (v) => v.braced !== 'no' },
    { h: 'Loads' },
    { k: 'Gk', label: 'Dead axial load', unit: 'kN', t: 'num', def: 400 },
    { k: 'Qk', label: 'Live axial load', unit: 'kN', t: 'num', def: 150 },
    { k: 'M', label: 'Design moment from analysis', unit: 'kNm', t: 'num', def: 0 },
    ...mat,
    { h: 'Bars' },
    { k: 'bar', label: 'Main bar size', t: 'sel', opts: barOpts(), def: barDef('16') },
    { k: 'nBars', label: 'Number of main bars', t: 'num', def: 4, hint: 'Even number, half on each face' },
    { k: 'link', label: 'Link size', t: 'sel', opts: barOpts(), def: barDef('10') }
  ];
  if (type === 'footing') return [
    { k: 'name', label: 'Element mark / location', t: 'text', def: 'Footing F1', wide: true },
    { h: 'Column and loads (characteristic, not factored)' },
    { k: 'cb', label: 'Column size (X)', unit: 'mm', t: 'num', def: 300 },
    { k: 'ch', label: 'Column size (Y)', unit: 'mm', t: 'num', def: 300 },
    { k: 'Gk', label: 'Dead load from column', unit: 'kN', t: 'num', def: 400 },
    { k: 'Qk', label: 'Live load from column', unit: 'kN', t: 'num', def: 150 },
    { h: 'Ground' },
    { k: 'qa', label: 'Allowable bearing pressure', unit: 'kPa', t: 'num', def: 150, hint: 'From the soil report' },
    { k: 'soilDepth', label: 'Soil over footing', unit: 'm', t: 'num', def: 0.6 },
    { k: 'soilDensity', label: 'Soil unit weight', unit: 'kN/m³', t: 'num', def: 18 },
    { h: 'Footing' },
    { k: 'h', label: 'Thickness h', unit: 'mm', t: 'num', def: 450 },
    { k: 'cover', label: 'Cover (cast against ground)', unit: 'mm', t: 'num', def: 75 },
    { k: 'B', label: 'Size X (blank = size for me)', unit: 'm', t: 'num', def: '' },
    { k: 'Lf', label: 'Size Y (blank = size for me)', unit: 'm', t: 'num', def: '' },
    ...mat,
    { h: 'Bars' },
    { k: 'bar', label: 'Bar size (both ways)', t: 'sel', opts: barOpts(), def: barDef('16') }
  ];
  if (type === 'loads') {
    const presets = E.LIVE_PRESETS.map((p, i) => [String(i), p[0] + ' — ' + E.fmt(p[{ ACI: 1, BS: 2, EC: 3 }[code]], 2) + ' kPa']);
    return [
      { k: 'name', label: 'Floor / roof name', t: 'text', def: 'First floor — classrooms', wide: true },
      { h: 'Dead load build-up' },
      { k: 't', label: 'Concrete slab thickness (0 if none)', unit: 'mm', t: 'num', def: 150 },
      { k: 'items', label: 'Other dead loads', t: 'list', cols: [['name', 'Item'], ['v', 'kPa']], def: [{ name: 'Screed and floor finish', v: 1.2 }, { name: 'Ceiling and services', v: 0.3 }] },
      { h: 'Live load' },
      { k: 'preset', label: 'Use', t: 'sel', opts: [['', 'Enter my own value']].concat(presets), def: '0' },
      { k: 'qk', label: 'Live load Qk', unit: 'kPa', t: 'num', def: E.LIVE_PRESETS[0][{ ACI: 1, BS: 2, EC: 3 }[code]] }
    ];
  }
  if (type === 'wind') return [
    { k: 'name', label: 'Building / element', t: 'text', def: 'Block A roof', wide: true },
    { h: 'Site and building' },
    { k: 'V', label: 'Basic wind speed V', unit: 'm/s', t: 'num', def: '', hint: 'From the code wind map for the site and risk category' },
    { k: 'exposure', label: 'Exposure', t: 'sel', opts: [['B', 'B — towns, wooded areas'], ['C', 'C — open terrain'], ['D', 'D — flat, facing open sea']], def: 'C' },
    { k: 'hroof', label: 'Mean roof height', unit: 'm', t: 'num', def: 6 },
    { k: 'Kzt', label: 'Topographic factor Kzt', t: 'num', def: 1, hint: 'Above 1 on hills and escarpments' },
    { k: 'Kd', label: 'Directionality factor Kd', t: 'num', def: 0.85 },
    { k: 'enclosure', label: 'Enclosure', t: 'sel', opts: [['enclosed', 'Enclosed (GCpi ±0.18)'], ['partial', 'Partially enclosed (GCpi ±0.55)'], ['open', 'Open (GCpi 0)']], def: 'enclosed' },
    { h: 'Zones' },
    { k: 'zones', label: 'External pressure coefficients GCp', t: 'list', cols: [['name', 'Zone'], ['gcp', 'GCp']], def: [{ name: 'Roof — interior', gcp: '' }, { name: 'Roof — edge', gcp: '' }, { name: 'Roof — corner', gcp: '' }, { name: 'Wall', gcp: '' }] }
  ];
  if (type === 'seismic') return [
    { k: 'name', label: 'Building', t: 'text', def: 'Block A', wide: true },
    { h: 'Site' },
    { k: 'SDS', label: 'SDS', t: 'num', def: '', hint: 'Design spectral acceleration, short period' },
    { k: 'SD1', label: 'SD1', t: 'num', def: '', hint: 'Design spectral acceleration, 1 second' },
    { k: 'TL', label: 'Long-period transition TL', unit: 's', t: 'num', def: 8 },
    { k: 'Ie', label: 'Importance factor Ie', t: 'sel', opts: [['1', '1.00 — Risk category I / II'], ['1.25', '1.25 — Risk category III (e.g. many schools)'], ['1.5', '1.50 — Risk category IV (essential facilities)']], def: '1.25' },
    { h: 'Structure' },
    { k: 'system', label: 'Lateral system', t: 'sel', opts: E.SYSTEMS.map((s, i) => [String(i), s[0] + ' (R = ' + s[1] + ')']), def: '2' },
    { k: 'R', label: 'R (blank = from system)', t: 'num', def: '' },
    { k: 'storeys', label: 'Storeys (top to bottom is fine)', t: 'list', cols: [['name', 'Level'], ['z', 'Height m'], ['w', 'Weight kN']], def: [{ name: 'Roof', z: 6.6, w: '' }, { name: 'First floor', z: 3.3, w: '' }] }
  ];
  if (type === 'lap') return [
    { k: 'name', label: 'Where it applies', t: 'text', def: 'Beam bottom bars', wide: true },
    { h: 'Bar' },
    { k: 'bar', label: 'Bar size', t: 'sel', opts: barOpts(), def: barDef('16') },
    { k: 'position', label: 'Position', t: 'sel', opts: [['bottom', 'Bottom or vertical bars'], ['top', 'Top bars (deep pour below)']], def: 'bottom' },
    { k: 'lapped', label: 'Bars lapped at one place', t: 'sel', opts: [['more', 'More than half'], ['half', 'Half or fewer']], def: 'more' },
    { k: 'coating', label: 'Coating', t: 'sel', opts: [['none', 'Plain (uncoated)'], ['epoxy', 'Epoxy-coated']], def: 'none', show: () => code === 'ACI' },
    { k: 'spacing', label: 'Cover and spacing', t: 'sel', opts: [['normal', 'Cover and clear spacing at least one bar diameter, with links'], ['tight', 'Tighter than that']], def: 'normal', show: () => code === 'ACI' },
    ...mat
  ];
  if (type === 'bbs') return [
    { k: 'name', label: 'Schedule name', t: 'text', def: 'Block A — ground floor beams', wide: true },
    { k: 'waste', label: 'Allowance for laps and waste', unit: '%', t: 'num', def: 5 },
    { h: 'Bars' },
    { k: 'rows', label: 'Schedule (dimensions in mm)', t: 'list', wideList: true, cols: [['member', 'Member'], ['mark', 'Mark'], ['size', 'Size', barOpts()], ['nMem', 'No. of members'], ['nPer', 'Bars in each'], ['shape', 'Shape', E.SHAPES], ['A', 'A'], ['B', 'B'], ['C', 'C']],
      def: [{ member: 'Beam B1', mark: '01', size: barDef('16'), nMem: 1, nPer: 3, shape: 'straight', A: 6000, B: '', C: '' }, { member: 'Beam B1', mark: '02', size: barDef('10'), nMem: 1, nPer: 30, shape: 'link', A: 170, B: 390, C: '' }] }
  ];
  if (type === 'masonry') return [
    { k: 'name', label: 'Wall', t: 'text', def: 'Classroom wall, grid A', wide: true },
    { h: 'Wall' },
    { k: 'H', label: 'Height between supports', unit: 'm', t: 'num', def: 3 },
    { k: 't', label: 'Block thickness', t: 'sel', opts: [['100', '100 mm (4 in)'], ['150', '150 mm (6 in)'], ['200', '200 mm (8 in)']], def: '150' },
    { k: 'tfs', label: 'Face shell thickness', unit: 'mm', t: 'num', def: 32 },
    { k: 'fm', label: 'Masonry strength f\'m', unit: 'MPa', t: 'num', def: 10.3, hint: '10.3 MPa = 1500 psi' },
    { k: 'sw', label: 'Wall weight', unit: 'kPa', t: 'num', def: 2.2, hint: 'Per m² of wall face' },
    { h: 'Reinforcement (vertical bars in grouted cells)' },
    { k: 'bar', label: 'Bar size', t: 'sel', opts: barOpts(), def: barDef('12') },
    { k: 's', label: 'Bar spacing', unit: 'mm', t: 'num', def: 600 },
    { k: 'fy', label: 'Bar yield strength', t: 'sel', opts: [['420', '420 MPa (Grade 60)'], ['280', '280 MPa (Grade 40)']], def: '420' },
    { h: 'Loads' },
    { k: 'w', label: 'Wind pressure on the wall', unit: 'kPa', t: 'num', def: 1.5, hint: 'Strength level, from the wind calculation' },
    { k: 'PD', label: 'Dead load on top of wall', unit: 'kN/m', t: 'num', def: 5 },
    { k: 'PL', label: 'Roof live load on top', unit: 'kN/m', t: 'num', def: 2 },
    { k: 'e', label: 'Eccentricity of the top load', unit: 'mm', t: 'num', def: 0 }
  ];
  if (type === 'timber') {
    const cu = (v) => v.species === 'custom';
    return [
      { k: 'name', label: 'Member', t: 'text', def: 'Rafter R1', wide: true },
      { h: 'Timber' },
      { k: 'species', label: 'Size and grade', t: 'sel', opts: E.TIMBER.map((x) => [x[0], x[1]]), def: 'SYP2x8' },
      { k: 'b', label: 'Breadth', unit: 'mm', t: 'num', def: 38, show: cu },
      { k: 'd', label: 'Depth', unit: 'mm', t: 'num', def: 184, show: cu },
      { k: 'Fb', label: 'Bending Fb', unit: 'MPa', t: 'num', def: '', show: cu },
      { k: 'Fv', label: 'Shear Fv', unit: 'MPa', t: 'num', def: '', show: cu },
      { k: 'E', label: 'Modulus E', unit: 'MPa', t: 'num', def: '', show: cu },
      { k: 'Emin', label: 'Emin', unit: 'MPa', t: 'num', def: '', show: cu },
      { h: 'Layout' },
      { k: 'L', label: 'Span', unit: 'm', t: 'num', def: 3.6 },
      { k: 'spacing', label: 'Spacing', unit: 'm', t: 'num', def: 0.6 },
      { k: 'repetitive', label: 'Three or more members side by side', t: 'sel', opts: [['yes', 'Yes'], ['no', 'No']], def: 'yes' },
      { k: 'lu', label: 'Unbraced length of bottom edge', unit: 'm', t: 'num', def: '', hint: 'Ceiling joists, bridging or purlin spacing' },
      { k: 'ceiling', label: 'Ceiling fixed to it', t: 'sel', opts: [['no', 'No ceiling (L/180)'], ['yes', 'Ceiling (L/240)']], def: 'no' },
      { h: 'Loads (service level, kPa)' },
      { k: 'D', label: 'Dead load (sheeting, purlins)', unit: 'kPa', t: 'num', def: 0.3 },
      { k: 'Lr', label: 'Roof live load', unit: 'kPa', t: 'num', def: 0.96 },
      { k: 'Wup', label: 'Wind uplift pressure', unit: 'kPa', t: 'num', def: '', hint: 'Net uplift, from the wind calculation' },
      { k: 'Wdown', label: 'Wind downward pressure', unit: 'kPa', t: 'num', def: '' }
    ];
  }
  if (type === 'uplift') return [
    { k: 'name', label: 'Connection', t: 'text', def: 'Rafter to ring beam', wide: true },
    { h: 'Wind and dead load' },
    { k: 'Wup', label: 'Wind uplift on the roof', unit: 'kPa', t: 'num', def: '', hint: 'From the wind calculation (strength level)' },
    { k: 'Woh', label: 'Wind uplift on the overhang', unit: 'kPa', t: 'num', def: '', hint: 'Blank = same as the roof' },
    { k: 'D', label: 'Roof dead load', unit: 'kPa', t: 'num', def: 0.3 },
    { h: 'Roof layout' },
    { k: 'spacing', label: 'Rafter / truss spacing', unit: 'm', t: 'num', def: 0.6 },
    { k: 'span', label: 'Rafter / truss span', unit: 'm', t: 'num', def: 6 },
    { k: 'overhang', label: 'Eaves overhang', unit: 'm', t: 'num', def: 0.6 },
    { h: 'Strap' },
    { k: 'cap', label: 'Allowable uplift per strap', unit: 'kN', t: 'num', def: '', hint: 'From the manufacturer, for wind' },
    { k: 'per', label: 'Straps at each connection', t: 'num', def: 1 }
  ];
  if (type === 'drain') return [
    { k: 'name', label: 'Roof', t: 'text', def: 'Block A roof — front slope', wide: true },
    { h: 'Rain and roof' },
    { k: 'area', label: 'Roof plan area draining to the gutter', unit: 'm²', t: 'num', def: 200 },
    { k: 'i', label: 'Design rainfall intensity', unit: 'mm/h', t: 'num', def: '', hint: 'From local rainfall data' },
    { k: 'ndp', label: 'Number of downpipes', t: 'num', def: 2 },
    { h: 'Gutter' },
    { k: 'gshape', label: 'Shape', t: 'sel', opts: [['box', 'Box / square'], ['half', 'Half-round']], def: 'box' },
    { k: 'gw', label: 'Width', unit: 'mm', t: 'num', def: 150 },
    { k: 'gd', label: 'Depth', unit: 'mm', t: 'num', def: 100, show: (v) => v.gshape !== 'half' },
    { k: 'free', label: 'Freeboard', unit: 'mm', t: 'num', def: 25 },
    { k: 'fall', label: 'Fall: 1 in', t: 'num', def: 200 },
    { k: 'n', label: 'Manning n', t: 'num', def: 0.011, hint: 'Metal 0.011, PVC 0.010' },
    { k: 'outlet', label: 'Outlet position', t: 'sel', opts: [['end', 'At one end of each run'], ['centre', 'In the middle of each run']], def: 'end' },
    { h: 'Downpipe', show: () => code === 'ACI' },
    { k: 'dp', label: 'Downpipe diameter', t: 'sel', opts: E.IPC_LEADERS.map((x) => [String(x[0]), x[1]]), def: '100', show: () => code === 'ACI' }
  ];
  if (type === 'runoff') return [
    { k: 'name', label: 'Catchment', t: 'text', def: 'School compound — north drain', wide: true },
    { h: 'Rain and catchment' },
    { k: 'i', label: 'Design rainfall intensity', unit: 'mm/h', t: 'num', def: '', hint: 'For the storm duration and return period' },
    { k: 'areas', label: 'Areas draining to the drain', t: 'list', cols: [['name', 'Surface'], ['A', 'Area m²'], ['C', 'Runoff C']], def: [{ name: 'Roofs', A: '', C: 0.9 }, { name: 'Paved yard', A: '', C: 0.85 }, { name: 'Grass', A: '', C: 0.3 }] },
    { h: 'Drain' },
    { k: 'dtype', label: 'Drain type', t: 'sel', opts: [['channel', 'Open channel (rectangular)'], ['pipe', 'Pipe']], def: 'channel' },
    { k: 'D', label: 'Pipe diameter', unit: 'mm', t: 'num', def: 300, show: (v) => v.dtype === 'pipe' },
    { k: 'W', label: 'Channel width', unit: 'mm', t: 'num', def: 450, show: (v) => v.dtype !== 'pipe' },
    { k: 'H', label: 'Channel depth', unit: 'mm', t: 'num', def: 450, show: (v) => v.dtype !== 'pipe' },
    { k: 'free', label: 'Freeboard', unit: 'mm', t: 'num', def: 75, show: (v) => v.dtype !== 'pipe' },
    { k: 'slope', label: 'Slope', unit: '%', t: 'num', def: 0.5 },
    { k: 'n', label: 'Manning n', t: 'num', def: 0.013, hint: 'Concrete 0.013, PVC 0.010, earth 0.025' },
    { k: 'lining', label: 'Lining', t: 'sel', opts: [['concrete', 'Concrete or pipe'], ['earth', 'Unlined earth']], def: 'concrete' }
  ];
  if (type === 'existing') return [
    { k: 'name', label: 'Beam', t: 'text', def: 'Existing beam B2, Block B', wide: true },
    { h: 'Span and section (as measured)' },
    { k: 'L', label: 'Span', unit: 'm', t: 'num', def: 5 },
    { k: 'support', label: 'Support condition', t: 'sel', opts: [['ss', 'Simply supported'], ['cant', 'Cantilever'], ['user', 'From analysis (enter moment and shear)']], def: 'ss' },
    { k: 'b', label: 'Width b', unit: 'mm', t: 'num', def: 230 },
    { k: 'h', label: 'Overall depth h', unit: 'mm', t: 'num', def: 450 },
    { k: 'cover', label: 'Cover to links (measured)', unit: 'mm', t: 'num', def: 40 },
    { h: 'Loads (characteristic)' },
    { k: 'gk', label: 'Dead line load', unit: 'kN/m', t: 'num', def: 10, hint: 'Self-weight is added for you' },
    { k: 'qk', label: 'Live line load', unit: 'kN/m', t: 'num', def: 5 },
    { k: 'Msag', label: 'Design moment', unit: 'kNm', t: 'num', def: 0, show: user },
    { k: 'V', label: 'Design shear', unit: 'kN', t: 'num', def: 0, show: user },
    ...mat,
    { k: 'fyv', label: 'Link yield strength', t: 'sel', opts: C.fyGrades.map(([v, l]) => [String(v), l]), def: String(C.fyvDefault) },
    { h: 'Bars found' },
    { k: 'nB', label: 'Number of tension bars', t: 'num', def: 3 },
    { k: 'bar', label: 'Tension bar size', t: 'sel', opts: barOpts(), def: barDef('16') },
    { k: 'link', label: 'Link size', t: 'sel', opts: barOpts(), def: barDef('10') },
    { k: 'legs', label: 'Link legs', t: 'sel', opts: [['2', '2 legs'], ['3', '3 legs'], ['4', '4 legs']], def: '2' },
    { k: 'sv', label: 'Link spacing', unit: 'mm', t: 'num', def: 200 },
    { k: 'loss', label: 'Loss of bar section from corrosion', unit: '%', t: 'num', def: 0 }
  ];
  if (type === 'defects') return [
    { k: 'name', label: 'Survey', t: 'text', def: 'Condition survey — Block A', wide: true },
    { k: 'exposure', label: 'Exposure of the concrete', t: 'sel', opts: E.DEFECT_EXPOSURE[code].map((x) => [x[0], x[1] + ' (' + x[2] + ' mm)']), def: 'humid' },
    { h: 'Defects' },
    { k: 'rows', label: 'Defects found', t: 'list', wideList: true, cols: [['location', 'Location'], ['material', 'Material', [['concrete', 'Concrete'], ['masonry', 'Blockwork']]], ['defect', 'Defect', E.DEFECTS], ['width', 'Width / depth mm'], ['active', 'Moving?', [['unknown', 'Not known'], ['no', 'No'], ['yes', 'Yes']]]],
      def: [{ location: '', material: 'concrete', defect: 'crack', width: '', active: 'unknown' }] }
  ];
  const steelSec = [
    { k: 'section', label: 'Section', t: 'sel', opts: E.WSHAPES.map((w) => [w[0], w[0]]).concat([['custom', 'Other I-section — enter plate sizes']]), def: 'W12x26' },
    { k: 'd', label: 'Depth d', unit: 'mm', t: 'num', def: 200, show: (v) => v.section === 'custom' },
    { k: 'bf', label: 'Flange width bf', unit: 'mm', t: 'num', def: 100, show: (v) => v.section === 'custom' },
    { k: 'tf', label: 'Flange thickness tf', unit: 'mm', t: 'num', def: 8, show: (v) => v.section === 'custom' },
    { k: 'tw', label: 'Web thickness tw', unit: 'mm', t: 'num', def: 6, show: (v) => v.section === 'custom' },
    { k: 'Fy', label: 'Steel grade', t: 'sel', opts: [['345', 'A992 / A572 Gr 50 — 345 MPa'], ['250', 'A36 — 250 MPa']], def: '345' }
  ];
  if (type === 'steelbeam') return [
    { k: 'name', label: 'Member', t: 'text', def: 'Steel beam SB1', wide: true },
    { h: 'Section' }, ...steelSec,
    { h: 'Span and bracing' },
    { k: 'L', label: 'Span', unit: 'm', t: 'num', def: 6 },
    { k: 'support', label: 'Support condition', t: 'sel', opts: [['ss', 'Simply supported'], ['cant', 'Cantilever'], ['user', 'From analysis (enter Mu and Vu)']], def: 'ss' },
    { k: 'Lb', label: 'Unbraced length of compression flange', unit: 'm', t: 'num', def: '', hint: 'Blank = full span; 0 if a deck holds it' },
    { k: 'Cb', label: 'Moment gradient factor Cb', t: 'num', def: 1.14, hint: '1.14 for a simply supported beam with even load' },
    { h: 'Loads (characteristic)' },
    { k: 'gk', label: 'Dead line load', unit: 'kN/m', t: 'num', def: 3, hint: 'Self-weight is added for you' },
    { k: 'qk', label: 'Live line load', unit: 'kN/m', t: 'num', def: 4 },
    { k: 'Pg', label: 'Dead point load (mid-span / tip)', unit: 'kN', t: 'num', def: 0 },
    { k: 'Pq', label: 'Live point load (mid-span / tip)', unit: 'kN', t: 'num', def: 0 },
    { k: 'Mu', label: 'Design moment Mu', unit: 'kNm', t: 'num', def: 0, show: user },
    { k: 'Vu', label: 'Design shear Vu', unit: 'kN', t: 'num', def: 0, show: user }
  ];
  if (type === 'steelcol') return [
    { k: 'name', label: 'Member', t: 'text', def: 'Steel column SC1', wide: true },
    { h: 'Section' }, ...steelSec,
    { h: 'Height and bracing' },
    { k: 'L', label: 'Height between braces', unit: 'm', t: 'num', def: 3.5 },
    { k: 'Kx', label: 'Effective length factor Kx', t: 'num', def: 1 },
    { k: 'Ky', label: 'Effective length factor Ky', t: 'num', def: 1 },
    { k: 'Lb', label: 'Unbraced length for bending', unit: 'm', t: 'num', def: '', hint: 'Blank = full height' },
    { k: 'Cb', label: 'Cb', t: 'num', def: 1 },
    { h: 'Loads' },
    { k: 'Pg', label: 'Dead axial load', unit: 'kN', t: 'num', def: 200 },
    { k: 'Pq', label: 'Live axial load', unit: 'kN', t: 'num', def: 100 },
    { k: 'Mx', label: 'Design moment about the major axis', unit: 'kNm', t: 'num', def: 0, hint: 'Factored, from analysis' }
  ];
  if (type === 'connection') {
    const bolt = (v) => v.mode !== 'weld', weld = (v) => v.mode === 'weld';
    return [
      { k: 'name', label: 'Connection', t: 'text', def: 'Beam SB1 to column — fin plate', wide: true },
      { k: 'mode', label: 'Type', t: 'sel', opts: [['bolts', 'Bolts in shear'], ['weld', 'Fillet weld']], def: 'bolts' },
      { k: 'Vu', label: 'Design load (factored)', unit: 'kN', t: 'num', def: 100 },
      { k: 't', label: 'Thinnest plate joined', unit: 'mm', t: 'num', def: 10 },
      { k: 'Fu', label: 'Plate tensile strength Fu', t: 'sel', opts: [['400', '400 MPa (A36)'], ['450', '450 MPa (A992 / A572-50)']], def: '400' },
      { h: 'Bolts', show: bolt },
      { k: 'bolt', label: 'Bolt size', t: 'sel', opts: E.BOLTS.map((b) => [b[0], b[0]]), def: 'M20', show: bolt },
      { k: 'grade', label: 'Bolt grade', t: 'sel', opts: E.BOLT_GRADES.map((g) => [g[0], g[1]]), def: 'A325N', show: bolt },
      { k: 'n', label: 'Number of bolts', t: 'num', def: 3, show: bolt },
      { k: 'planes', label: 'Shear planes', t: 'sel', opts: [['1', 'Single shear'], ['2', 'Double shear']], def: '1', show: bolt },
      { k: 'le', label: 'Edge distance (in line of force)', unit: 'mm', t: 'num', def: 35, show: bolt },
      { k: 's', label: 'Bolt spacing', unit: 'mm', t: 'num', def: 70, show: bolt },
      { k: 'rowsE', label: 'Bolts next to the loaded edge', t: 'num', def: 1, show: bolt },
      { h: 'Weld', show: weld },
      { k: 'w', label: 'Fillet weld leg size', unit: 'mm', t: 'num', def: 6, show: weld },
      { k: 'Lw', label: 'Total weld length', unit: 'mm', t: 'num', def: 200, show: weld },
      { k: 'FEXX', label: 'Electrode', t: 'sel', opts: [['482', 'E70 (482 MPa)'], ['414', 'E60 (414 MPa)']], def: '482', show: weld }
    ];
  }
  if (type === 'levels') return [
    { k: 'name', label: 'Level run', t: 'text', def: 'Site levels — BM1 to BM2', wide: true },
    { k: 'start', label: 'Starting benchmark level', unit: 'm', t: 'num', def: 100 },
    { k: 'close', label: 'Known level of the closing benchmark', unit: 'm', t: 'num', def: '', hint: 'Blank if the run does not close' },
    { k: 'km', label: 'Length of the run', unit: 'km', t: 'num', def: 0.2 },
    { k: 'c', label: 'Allowed misclosure constant', unit: 'mm√km', t: 'num', def: 12 },
    { h: 'Staff readings (m)' },
    { k: 'rows', label: 'Readings', t: 'list', cols: [['pt', 'Point'], ['bs', 'BS'], ['is', 'IS'], ['fs', 'FS']], def: [{ pt: 'BM1', bs: '', is: '', fs: '' }, { pt: '', bs: '', is: '', fs: '' }] }
  ];
  if (type === 'earthworks') return [
    { k: 'name', label: 'Area', t: 'text', def: 'Building platform', wide: true },
    { h: 'Grid' },
    { k: 'dx', label: 'Grid spacing across', unit: 'm', t: 'num', def: 10 },
    { k: 'dy', label: 'Grid spacing down', unit: 'm', t: 'num', def: 10 },
    { k: 'grid', label: 'Existing ground levels — one grid row per line', t: 'area', def: '101.20 101.00 100.80\n100.90 100.60 100.40\n100.50 100.20 99.90' },
    { h: 'Formation and soil' },
    { k: 'fl', label: 'Formation level', unit: 'm', t: 'num', def: 100.5 },
    { k: 'strip', label: 'Topsoil strip', unit: 'mm', t: 'num', def: 150 },
    { k: 'bulk', label: 'Bulking when dug', unit: '%', t: 'num', def: 25 },
    { k: 'shrink', label: 'Shrinkage when compacted', unit: '%', t: 'num', def: 10 }
  ];
  if (type === 'setout') return [
    { k: 'name', label: 'Setting out', t: 'text', def: 'Column grid — Block A', wide: true },
    { h: 'Instrument station and backsight' },
    { k: 'sE', label: 'Station Easting', unit: 'm', t: 'num', def: '' },
    { k: 'sN', label: 'Station Northing', unit: 'm', t: 'num', def: '' },
    { k: 'bE', label: 'Backsight Easting', unit: 'm', t: 'num', def: '' },
    { k: 'bN', label: 'Backsight Northing', unit: 'm', t: 'num', def: '' },
    { h: 'Points' },
    { k: 'pts', label: 'Points to set out', t: 'list', cols: [['name', 'Point'], ['E', 'Easting'], ['N', 'Northing']], def: [{ name: '', E: '', N: '' }] }
  ];
  if (type === 'bearing') return [
    { k: 'name', label: 'Location', t: 'text', def: 'Trial pit TP1', wide: true },
    { h: 'Soil (from the site investigation)' },
    { k: 'c', label: 'Cohesion c', unit: 'kPa', t: 'num', def: 0 },
    { k: 'phi', label: 'Friction angle φ', unit: '°', t: 'num', def: 30 },
    { k: 'gamma', label: 'Unit weight γ', unit: 'kN/m³', t: 'num', def: 18 },
    { k: 'water', label: 'Groundwater', t: 'sel', opts: [['deep', 'Deep (below influence)'], ['base', 'At founding level'], ['surface', 'At ground surface']], def: 'deep' },
    { h: 'Footing' },
    { k: 'shape', label: 'Shape', t: 'sel', opts: [['square', 'Pad (square or rectangular)'], ['strip', 'Strip']], def: 'square' },
    { k: 'B', label: 'Width B', unit: 'm', t: 'num', def: 1.5 },
    { k: 'Lf', label: 'Length L', unit: 'm', t: 'num', def: 1.5, show: (v) => v.shape !== 'strip' },
    { k: 'Df', label: 'Depth to founding level', unit: 'm', t: 'num', def: 1 },
    { k: 'FS', label: 'Factor of safety', t: 'num', def: 3 },
    { k: 'qapp', label: 'Applied pressure to check', unit: 'kPa', t: 'num', def: '' }
  ];
  if (type === 'formwork') return [
    { k: 'name', label: 'Pour', t: 'text', def: 'Ground floor walls', wide: true },
    { h: 'Pour' },
    { k: 'el', label: 'Element', t: 'sel', opts: [['wall', 'Wall'], ['column', 'Column']], def: 'wall' },
    { k: 'H', label: 'Height of the pour', unit: 'm', t: 'num', def: 3 },
    { k: 'R', label: 'Rate of rise', unit: 'm/h', t: 'num', def: 2 },
    { k: 'T', label: 'Concrete temperature', unit: '°C', t: 'num', def: 30 },
    { k: 'dens', label: 'Concrete unit weight', unit: 'kN/m³', t: 'num', def: code === 'ACI' ? 23.6 : 25 },
    { k: 'mix', label: 'Placing', t: 'sel', opts: [['normal', 'Normal concrete, placed from the top and vibrated'], ['scc', 'Self-compacting, or pumped from the base']], def: 'normal' },
    code === 'ACI' ? { k: 'Cc', label: 'Cement and admixtures', t: 'sel', opts: [['1', 'Type I, II or III cement, no retarder (Cc 1.0)'], ['1.2', 'With a retarder (Cc 1.2)'], ['1.4', 'Blended cement with a retarder (Cc 1.4)']], def: '1' }
      : { k: 'C2', label: 'Cement and admixtures', t: 'sel', opts: [['0.3', 'Ordinary Portland cement (C2 0.3)'], ['0.45', 'Blended cement, or OPC with a retarder (C2 0.45)'], ['0.6', 'Blended cement with a retarder (C2 0.6)']], def: '0.3' },
    { h: 'Ties (optional)' },
    { k: 'sh', label: 'Tie spacing across', unit: 'm', t: 'num', def: 0.6 },
    { k: 'sv', label: 'Tie spacing up', unit: 'm', t: 'num', def: 0.6 },
    { k: 'tie', label: 'Tie safe working load', unit: 'kN', t: 'num', def: '' }
  ];
  if (type === 'props') return [
    { k: 'name', label: 'Pour', t: 'text', def: 'First floor slab — bay 1', wide: true },
    { h: 'Slab and loads' },
    { k: 't', label: 'Slab thickness', unit: 'mm', t: 'num', def: 150 },
    { k: 'dens', label: 'Wet concrete unit weight', unit: 'kN/m³', t: 'num', def: 24 },
    { k: 'fw', label: 'Formwork self-weight', unit: 'kPa', t: 'num', def: 0.5 },
    { k: 'cl', label: 'Construction load', unit: 'kPa', t: 'num', def: code === 'ACI' ? 2.4 : 1.5 },
    { h: 'Props' },
    { k: 'a', label: 'Prop spacing one way', unit: 'm', t: 'num', def: 1.2 },
    { k: 'b', label: 'Prop spacing other way', unit: 'm', t: 'num', def: 1.2 },
    { k: 'swl', label: 'Prop safe working load at its height', unit: 'kN', t: 'num', def: '' }
  ];
  if (type === 'scaffold') {
    const duty = code === 'ACI' ? E.DUTY.ACI : E.DUTY.EU;
    return [
      { k: 'name', label: 'Scaffold', t: 'text', def: 'Block A front elevation', wide: true },
      { h: 'Scaffold' },
      { k: 'duty', label: 'Duty', t: 'sel', opts: duty.map((d) => [d[0], d[1]]), def: code === 'ACI' ? 'medium' : '3' },
      { k: 'L', label: 'Bay length', unit: 'm', t: 'num', def: 2.0 },
      { k: 'W', label: 'Width', unit: 'm', t: 'num', def: 1.2 },
      { k: 'H', label: 'Height', unit: 'm', t: 'num', def: 8 },
      { k: 'work', label: 'Working lifts loaded at once', t: 'num', def: 1 },
      { k: 'boarded', label: 'Boarded lifts', t: 'num', def: 2 },
      { k: 'board', label: 'Board weight', unit: 'kPa', t: 'num', def: 0.3 },
      { k: 'tube', label: 'Tube and fitting weight per standard', unit: 'kN/m', t: 'num', def: 0.08 },
      { h: 'Capacity and ground' },
      { k: 'swl', label: 'Standard capacity', unit: 'kN', t: 'num', def: '' },
      { k: 'plate', label: 'Sole board area under one standard', unit: 'm²', t: 'num', def: 0.1 },
      { k: 'ground', label: 'Allowable ground pressure', unit: 'kPa', t: 'num', def: 100 }
    ];
  }
  return [];
}
const flat = (fs) => fs.filter((f) => f.k);
function defaults(type, code) { const o = {}; for (const f of flat(fields(type, code))) o[f.k] = Array.isArray(f.def) ? JSON.parse(JSON.stringify(f.def)) : f.def; return o; }

// ---------------------------------------------------------------- router
function go(h) { location.hash = h; }
window.addEventListener('hashchange', render);
function route() { return (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean); }
function proj(id) { return DB.projects.find((p) => p.id === id); }

function shell(active, body) {
  $('#app').innerHTML =
    '<header class="top"><a class="brand" href="#/">' + LOGO + '<span>GIRDER<small>CONSTRUCTION CALCULATOR</small></span></a>' +
    '<nav><a href="#/settings" id="syncpill" class="syncpill" style="display:none" title="Cloud sync — open Settings"></a>' + [['home', '#/', 'Home'], ['calc', '#/calc/calc', 'Calculators'], ['conv', '#/calc/units', 'Conversions'], ['materials', '#/materials', 'Materials'], ['search', '#/search', 'Search']].concat(DB.settings.eng ? [['projects', '#/projects', 'Projects'], ['quick', '#/quick', 'Quick design'], ['drawings', '#/drawings', 'Drawing check'], ['guide', '#/guide', 'Site guide'], ['codes', '#/codes', 'Code library']] : []).concat([['settings', '#/settings', 'Settings']]).map(([k, h, l]) => '<a href="' + h + '" class="' + (active === k ? 'on' : '') + '">' + l + '</a>').join('') + '</nav></header>' +
    '<main class="wrap">' + body + '</main>';
  paintSync();
}
const LOGO = '<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#EA580C"/><path d="M14 14h36v8H37v20h13v8H14v-8h13V22H14z" fill="#fff"/></svg>';

function render() {
  load();
  const r = route();
  window.scrollTo(0, 0);
  if (!DB.settings.name) return firstRun();
  if (r[0] === 'codes') return viewCodes();
  if (r[0] === 'calc') return viewCalculator(r[1]);
  if (r[0] === 'guide') return viewGuide(r[1], r[2]);
  if (r[0] === 'materials') return viewMaterials(r[1]);
  if (r[0] === 'quick') return viewQuick(r[1], r[2]);
  if (r[0] === 'drawings') return viewDrawings(r[1], r[2]);
  if (r[0] === 'search') return viewSearch(r.slice(1).join('/'));
  if (r[0] === 'ref') return viewRef(r[1], r[2]);
  if (r[0] === 'm') return viewMCalc(r[1]);
  if (r[0] === 'log') return viewLog();
  if (r[0] === 'photo') return viewPhoto(r[1], r[2]);
  if (r[0] === 'prepour') return viewPrepour(r[1], r[2]);
  if (r[0] === 'library') return viewLibrary(r[1], r[2]);
  if (r[0] === 'projects') return viewHome();
  if (r[0] === 'settings') return viewSettings();
  if (r[0] === 'p' && proj(r[1])) {
    const P = proj(r[1]);
    if (r[2] === 'new' && TYPES[r[3]]) return viewCalc(P, null, r[3]);
    if (r[2] === 'c') { const c = P.calcs.find((x) => x.id === r[3]); if (c) return r[4] === 'compare' ? viewCompare(P, c) : viewCalc(P, c, c.type); }
    if (r[2] === 'register') return viewRegister(P);
    if (r[2] === 'edit') return viewProjectForm(P);
    return viewProject(P);
  }
  if (r[0] === 'newproject') return viewProjectForm(null);
  return viewHub();
}

// ---------------------------------------------------------------- first run
function firstRun() {
  shell('', '<div class="card" style="max-width:520px;margin:40px auto"><h1>Welcome to GIRDER</h1><p class="muted">Tell GIRDER who you are. Your name goes on every calculation sheet you prepare.</p>' +
    '<label class="f"><span>Your name</span><input id="fn" placeholder="e.g. Fabian Lewis"></label>' +
    '<label class="f"><span>Your role</span><input id="fr" placeholder="e.g. Project Manager"></label>' +
    '<label class="f"><span>Bar sizes</span><select id="fb"><option value="metric">Metric (10, 12, 16 mm …)</option><option value="imperial">Imperial (#3, #4, #5 …)</option></select></label>' +
    '<button class="btn" id="go">Start</button>' +
    '<div style="border-top:1px solid #CBD5E1;margin-top:18px;padding-top:14px"><b>Already use GIRDER on another device?</b><p class="muted" style="margin:4px 0 8px">Enter the sync code from Settings on that device to bring your projects here.</p><div class="row"><input id="fsc" placeholder="e.g. K7QM-3XPA" style="max-width:200px;text-transform:uppercase"><button class="btn sec" id="fcon">Connect</button></div></div></div>');
  $('#fcon').onclick = async () => {
    const code = normCode($('#fsc').value); if (code.length !== 9) { toast('Enter the 8-character sync code'); return; }
    try { toast('Connecting…'); const remote = await sbGet(code); if (!remote) { toast('No projects found for that code'); return; } syncSet({ code }); DB = mergeDB(DB, remote); if (!DB.settings.name) { DB.settings.name = $('#fn').value.trim() || 'GIRDER user'; DB.settings.role = $('#fr').value.trim(); } localStorage.setItem(KEY, JSON.stringify(DB)); syncState.status = 'ok'; syncState.at = new Date(); toast('Connected — ' + DB.projects.length + ' projects'); render(); }
    catch (e) { toast('Could not reach the cloud. Check the internet connection.'); }
  };
  $('#go').onclick = () => {
    const n = $('#fn').value.trim(); if (!n) { toast('Enter your name'); return; }
    DB.settings.name = n; DB.settings.role = $('#fr').value.trim(); DB.settings.bars = $('#fb').value; save(); render();
  };
}

// ---------------------------------------------------------------- home
function greet() { const h = new Date().getHours(); return (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') + ', ' + DB.settings.name.split(' ')[0]; }
function viewHome() {
  const ps = DB.projects.slice().sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  let h = '<div class="row" style="justify-content:space-between"><h1>Projects</h1><a class="btn" href="#/newproject">＋ New project</a></div>';
  h += '<div class="ghome"><a href="#/quick/footing/design" class="ghbtn"><b>🛠 Design it for me</b><span>Footings, columns, beams, lintels and slabs: sizes, steel, concrete</span></a><a href="#/drawings" class="ghbtn"><b>📄 Check a drawing (PDF)</b><span>Upload the structural drawing — GIRDER reads the schedules and checks every element</span></a><a href="#/quick/footing/check" class="ghbtn"><b>📐 Check a design</b><span>Enter what the drawing shows — PASS or FAIL and why</span></a><a href="#/guide/crack" class="ghbtn"><b>🔍 Diagnose a crack</b><span>Tell GIRDER what you see — get the likely cause and what to do</span></a><a href="#/guide/design" class="ghbtn"><b>📘 How is it designed?</b><span>Beams, slabs, columns, footings, walls and roofs in plain English</span></a><a href="#/guide/checks" class="ghbtn"><b>✅ Concrete pour checks</b><span>What to check before, during and after a pour</span></a><a href="#/materials" class="ghbtn"><b>🧱 Materials estimate</b><span>Cement, sand, stone, blocks, roof sheets, timber and backfill for a job</span></a><a href="#/calc" class="ghbtn"><b>🧮 Calculator</b><span>Areas, volumes, blocks, rebar and unit conversions</span></a></div>';
  if (!ps.length) h += '<div class="card empty"><h2>No projects yet</h2><p>Create a project first. GIRDER picks the design code from its location and contract, and every calculation in it uses that one code.</p><a class="btn" href="#/newproject">＋ Create your first project</a></div>';
  h += '<div class="grid g2">';
  for (const p of ps) {
    const n = p.calcs.filter((c) => c.status !== 'Superseded').length, bad = p.calcs.filter((c) => c.status !== 'Superseded' && !c.ok).length, so = p.calcs.filter((c) => c.status === 'Signed off').length;
    h += '<div class="card proj" data-p="' + p.id + '"><h2>' + esc(p.name) + '</h2><div class="muted">' + esc([p.location, p.country].filter(Boolean).join(', ')) + (p.client ? ' · ' + esc(p.client) : '') + '</div>' +
      '<div class="row" style="margin-top:10px"><span class="pill navy">' + esc(p.code ? E.CODES[p.code].short : 'No code chosen') + '</span><span class="pill">' + n + ' calculation' + (n === 1 ? '' : 's') + '</span>' +
      (bad ? '<span class="pill bad">' + bad + ' not passing</span>' : '') + (so ? '<span class="pill ok">' + so + ' signed off</span>' : '') + '</div></div>';
  }
  shell('projects', h + '</div>');
  document.querySelectorAll('[data-p]').forEach((el) => { el.onclick = () => go('#/p/' + el.dataset.p); });
}

// ---------------------------------------------------------------- project form
function viewProjectForm(P) {
  const p = P || { name: '', client: '', location: '', country: 'Jamaica', ptype: 'School', contractCode: '', ref: '' };
  const opt = (arr, v) => arr.map((x) => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
  shell('projects', '<h1>' + (P ? 'Edit project' : 'New project') + '</h1><div class="card" style="max-width:640px">' +
    '<label class="f"><span>Project name</span><input id="pn" value="' + esc(p.name) + '" placeholder="e.g. Carisbrook Primary and Infant — repairs"></label>' +
    '<div class="fg"><label class="f"><span>Project / contract no.</span><input id="pref" value="' + esc(p.ref || '') + '"></label>' +
    '<label class="f"><span>Client</span><input id="pc" value="' + esc(p.client) + '"></label>' +
    '<label class="f"><span>Project type</span><select id="pt">' + opt(PTYPES, p.ptype) + '</select></label></div>' +
    '<div class="fg"><label class="f"><span>Country</span><select id="pco">' + opt(COUNTRIES, p.country) + '</select></label>' +
    '<label class="f"><span>Parish / town</span><input id="pl" list="parishes" value="' + esc(p.location) + '"><datalist id="parishes">' + PARISHES.map((x) => '<option>' + x + '</option>').join('') + '</datalist></label></div>' +
    '<label class="f"><span>Design code named in the contract</span><select id="pcc"><option value="">Not stated — choose from the location</option>' +
    Object.values(E.CODES).map((c) => '<option value="' + c.id + '"' + (p.contractCode === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>' +
    '<div id="codepick"></div>' +
    info('How the code is chosen', 'If the contract documents name a design code, GIRDER uses it. If they do not, GIRDER uses the code that applies where the project is built. For Jamaica that is ACI 318 with ASCE 7, because the National Building Code is based on the International Building Code. Once the first calculation is saved the code is locked, so every calculation in the project is done to the same code.') +
    '<div class="row"><button class="btn" id="sv">' + (P ? 'Save changes' : 'Create project') + '</button><a class="btn light" href="' + (P ? '#/p/' + P.id : '#/') + '">Cancel</a>' +
    (P ? '<button class="btn red" id="del" style="margin-left:auto">Delete project</button>' : '') + '</div></div>');
  const upd = () => {
    const sel = E.selectCode({ contractCode: $('#pcc').value, country: $('#pco').value });
    const locked = P && P.codeLocked;
    $('#codepick').innerHTML = '<div class="banner ' + (sel.code ? 'navy' : 'warn') + '">' + (sel.code ? 'Governing code: ' + esc(E.CODES[sel.code].name) : 'Choose the code named in the contract') + '<div style="font-weight:500;font-size:13px;margin-top:3px">' + esc(sel.reason) + '</div></div>' +
      (locked && P.code !== sel.code && sel.code ? '<div class="banner warn">This project is locked to ' + esc(E.CODES[P.code].short) + '. Saving will change the code and mark the existing calculations as Superseded.</div>' : '');
  };
  ['#pcc', '#pco'].forEach((s) => { $(s).onchange = upd; }); upd();
  $('#sv').onclick = () => {
    const name = $('#pn').value.trim(); if (!name) { toast('Enter a project name'); return; }
    const sel = E.selectCode({ contractCode: $('#pcc').value, country: $('#pco').value });
    if (!sel.code) { toast('Choose the design code named in the contract'); return; }
    const doSave = () => {
      const t = P || { id: uid(), calcs: [], created: new Date().toISOString(), seq: {} };
      Object.assign(t, { name, ref: $('#pref').value.trim(), client: $('#pc').value.trim(), ptype: $('#pt').value, country: $('#pco').value, location: $('#pl').value.trim(), contractCode: $('#pcc').value, code: sel.code, codeReason: sel.reason, updated: new Date().toISOString() });
      if (!P) DB.projects.push(t);
      save(); go('#/p/' + t.id);
    };
    if (P && P.codeLocked && P.code !== sel.code) {
      confirmBox('Change the design code from ' + esc(E.CODES[P.code].short) + ' to ' + esc(E.CODES[sel.code].short) + '? All ' + P.calcs.length + ' existing calculations will be marked Superseded and kept for the record.', 'Change code', () => {
        P.calcs.forEach((c) => { c.status = 'Superseded'; }); P.codeLocked = false; doSave();
      });
    } else doSave();
  };
  if (P) $('#del').onclick = () => confirmBox('Delete <b>' + esc(P.name) + '</b> and all ' + P.calcs.length + ' calculations? This cannot be undone.', 'Delete', () => { DB.projects = DB.projects.filter((x) => x !== P); markDeleted(P.id); save(); go('#/projects'); });
}

// ---------------------------------------------------------------- project overview
function projTabs(P, on) {
  return '<div class="tabs"><a href="#/p/' + P.id + '" class="' + (on === 'ov' ? 'on' : '') + '">Overview</a><a href="#/p/' + P.id + '/register" class="' + (on === 'reg' ? 'on' : '') + '">Calculation register</a></div>';
}
function viewProject(P) {
  const C = E.CODES[P.code];
  const live = P.calcs.filter((c) => c.status !== 'Superseded');
  let h = '<div class="row" style="justify-content:space-between"><div><h1 style="margin-bottom:2px">' + esc(P.name) + '</h1><div class="muted">' + esc([P.ref, P.ptype, P.location, P.country, P.client].filter(Boolean).join(' · ')) + '</div></div><div class="row"><button class="btn light sm" id="exj">Export summary</button><button class="btn light sm" id="exq">Export quantities</button><a class="btn light sm" href="#/p/' + P.id + '/edit">Edit project</a></div></div><div style="height:12px"></div>' + projTabs(P, 'ov');
  h += '<div class="card codebox"><div class="row" style="justify-content:space-between"><div><div class="muted">Governing design code</div><h2 style="margin:2px 0">' + esc(C.name) + '</h2><div class="muted">' + esc(P.codeReason || '') + '</div></div>' +
    '<div class="lock">' + (P.codeLocked ? '🔒 Locked' : 'Locks when the first calculation is saved') + '</div></div>' +
    info('Why one code per project', 'Each code sets its load factors and its strength factors to work together. Taking loads from one code and member strengths from another can give a design that looks right but is not safe. GIRDER keeps every calculation in a project on the same code. To see how another code would treat the same element, open the calculation and use Compare — those results are for information only.') + '</div>';
  h += '<h3>New calculation</h3><div class="grid g2">';
  const groups = [['Loads', ['loads', 'wind', 'seismic', 'uplift']], ['Reinforced concrete', ['beam', 'slab', 'column', 'footing']], ['Reinforcement', ['lap', 'bbs']], ['Masonry and roofs', ['masonry', 'timber']], ['Steel', ['steelbeam', 'steelcol', 'connection']], ['Drainage', ['drain', 'runoff']], ['Site and earthworks', ['levels', 'earthworks', 'setout', 'bearing']], ['Temporary works', ['formwork', 'props', 'scaffold']], ['Assessment and repair', ['existing', 'defects']]];
  for (const [g, ts] of groups) {
    h += '<div class="card"><h2>' + g + '</h2><div class="row">';
    for (const t of ts) {
      const avail = !((t === 'wind' && !C.wind) || (t === 'seismic' && !C.seismic) || (TYPES[t].aciOnly && P.code !== 'ACI'));
      h += avail ? '<a class="btn sec" href="#/p/' + P.id + '/new/' + t + '">' + TYPES[t].icon + ' ' + TYPES[t].label + '</a>' : '<span class="btn light" title="Not in this version for ' + esc(C.short) + '">' + TYPES[t].label + ' — later phase</span>';
    }
    h += '</div></div>';
  }
  h += '</div>';
  h += '<h3>Recent calculations</h3>' + registerTable(P, live.slice().sort((a, b) => (b.updated || '').localeCompare(a.updated || '')).slice(0, 8));
  shell('projects', h); bindRegister(P);
  $('#exj').onclick = () => download(P.name.replace(/[^\w\- ]+/g, '') + ' - GIRDER summary.json', JSON.stringify(projectSummary(P), null, 1));
  $('#exq').onclick = () => {
    const q = projectSummary(P).quantities;
    const rows = [['Item', 'Unit', 'Quantity', 'From']];
    for (const [k, v] of Object.entries(q.rebarKg)) rows.push(['Reinforcement ' + k, 'kg', v.toFixed(1), 'Bar schedules']);
    if (q.cutM3 || q.fillM3) { rows.push(['Excavation (cut, in place)', 'm³', q.cutM3.toFixed(1), 'Cut and fill']); rows.push(['Filling (compacted)', 'm³', q.fillM3.toFixed(1), 'Cut and fill']); }
    if (q.topsoilM3) rows.push(['Topsoil strip', 'm³', q.topsoilM3.toFixed(1), 'Cut and fill']);
    if (rows.length === 1) { toast('No bar schedules or cut-and-fill calculations in this project yet'); return; }
    download(P.name.replace(/[^\w\- ]+/g, '') + ' - quantities.csv', rows.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\r\n'), 'text/csv');
  };
}
// Project summary for PROMETHEUS / TALLYMARK / KEYSTONE
function projectSummary(P) {
  const live = P.calcs.filter((c) => c.status !== 'Superseded');
  const q = { rebarKg: {}, cutM3: 0, fillM3: 0, topsoilM3: 0 };
  for (const c of live) {
    if (c.type === 'bbs') { const R = E.run('bbs', c.code, c.inputs); for (const [k, v] of Object.entries((R.out && R.out.bySize) || {})) q.rebarKg[k] = (q.rebarKg[k] || 0) + v * (1 + (parseFloat(c.inputs.waste) || 0) / 100); }
    if (c.type === 'earthworks') {
      const R = E.run('earthworks', c.code, c.inputs);
      const num = (re) => { const st = R.steps.find((x) => x.label && re.test(x.label)); return st ? parseFloat(String(st.value).replace(/,/g, '')) || 0 : 0; };
      q.cutM3 += num(/^Cut \(in place\)/); q.fillM3 += num(/^Fill \(compacted\)/); q.topsoilM3 += num(/^Topsoil strip/);
    }
  }
  return {
    app: 'GIRDER', version: APP_VERSION, exported: new Date().toISOString(),
    project: { name: P.name, ref: P.ref || '', client: P.client || '', location: [P.location, P.country].filter(Boolean).join(', '), code: E.CODES[P.code].name },
    calculations: live.map((c) => ({ ref: c.ref, type: TYPES[c.type].label, element: c.name, result: c.ok ? 'PASS' : 'DOES NOT PASS', status: c.status, summary: c.summary || [], preparedBy: c.preparedBy || '', checkedBy: c.checkedBy || '', signedOffBy: c.signedBy || '', signedOffDate: c.signedDate || '', updated: c.updated })),
    quantities: q
  };
}

// ---------------------------------------------------------------- register
function registerTable(P, list) {
  if (!list.length) return '<div class="card empty">No calculations yet.</div>';
  let h = '<div class="card" style="padding:0;overflow:auto"><table><tr><th>Ref</th><th>Element</th><th>Type</th><th>Result</th><th>Status</th><th>Updated</th></tr>';
  for (const c of list) h += '<tr class="clk" data-c="' + c.id + '"><td><b>' + esc(c.ref) + '</b></td><td>' + esc(c.name) + '<div class="muted">' + esc((c.summary || []).slice(0, 2).join(' · ')) + '</div></td><td>' + esc(TYPES[c.type].label) + '</td><td>' + resultPill(c.ok) + '</td><td>' + statusPill(c.status) + '</td><td>' + fmtDate(c.updated) + '</td></tr>';
  return h + '</table></div>';
}
function bindRegister(P) { document.querySelectorAll('[data-c]').forEach((el) => { el.onclick = () => go('#/p/' + P.id + '/c/' + el.dataset.c); }); }
function viewRegister(P) {
  const filt = sessionStorage.getItem('girder.regfilter') || 'all';
  let list = P.calcs.slice().sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }));
  if (filt !== 'all') list = list.filter((c) => filt === 'open' ? c.status !== 'Signed off' && c.status !== 'Superseded' : c.status === filt);
  let h = '<h1 style="margin-bottom:2px">' + esc(P.name) + '</h1><div class="muted" style="margin-bottom:12px">' + esc(E.CODES[P.code].name) + '</div>' + projTabs(P, 'reg');
  h += '<div class="row" style="margin-bottom:12px"><select id="rf" style="width:auto">' + [['all', 'All calculations'], ['open', 'Not yet signed off'], ['Signed off', 'Signed off'], ['Superseded', 'Superseded']].map(([v, l]) => '<option value="' + v + '"' + (v === filt ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
    '<button class="btn light" id="prr">Print register</button><button class="btn light" id="csv">Export CSV</button></div>';
  shell('projects', h + registerTable(P, list));
  bindRegister(P);
  $('#rf').onchange = () => { sessionStorage.setItem('girder.regfilter', $('#rf').value); render(); };
  $('#prr').onclick = () => printRegister(P, list);
  $('#csv').onclick = () => {
    const rows = [['Ref', 'Element', 'Type', 'Code', 'Result', 'Status', 'Prepared by', 'Checked by', 'Signed off by', 'Updated', 'Summary']].concat(list.map((c) => [c.ref, c.name, TYPES[c.type].label, E.CODES[c.code].short, c.ok ? 'PASS' : 'DOES NOT PASS', c.status, c.preparedBy || '', c.checkedBy || '', c.signedBy || '', fmtDate(c.updated), (c.summary || []).join('; ')]));
    download(P.name.replace(/[^\w\- ]+/g, '') + ' - calculation register.csv', rows.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\r\n'), 'text/csv');
  };
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

// ---------------------------------------------------------------- calculation view
function fieldHtml(f, v, locked) {
  const val = v[f.k];
  const lab = '<span>' + esc(f.label) + (f.unit ? ' <em>(' + esc(f.unit) + ')</em>' : '') + '</span>';
  const dis = locked ? ' disabled' : '';
  if (f.t === 'sel') return '<label class="f" data-k="' + f.k + '">' + lab + '<select name="' + f.k + '"' + dis + '>' + f.opts.map(([o, l]) => '<option value="' + esc(o) + '"' + (String(val) === String(o) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
  if (f.t === 'list') {
    const rows = (val || []);
    const gc = 'grid-template-columns:' + f.cols.map((c, j) => j === 0 ? 'minmax(110px,2fr)' : c[2] ? 'minmax(90px,1.3fr)' : 'minmax(58px,1fr)').join(' ') + ' 34px';
    let h = '<div class="f" data-k="' + f.k + '" style="grid-column:1/-1;margin-bottom:10px">' + lab.replace('<span>', '<span style="display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:4px">');
    h += '<div style="overflow-x:auto"><div style="min-width:' + (f.wideList ? f.cols.length * 78 + 40 : 0) + 'px">';
    h += '<div class="list-row muted" style="font-weight:700;' + gc + '">' + f.cols.map((c) => '<div>' + esc(c[1]) + '</div>').join('') + '<div></div></div>';
    rows.forEach((r, i) => {
      h += '<div class="list-row" style="' + gc + '">' + f.cols.map((c, j) => c[2]
        ? '<select data-list="' + f.k + '" data-i="' + i + '" data-c="' + c[0] + '"' + dis + '>' + c[2].map(([o, l]) => '<option value="' + esc(o) + '"' + (String(r[c[0]]) === String(o) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>'
        : '<input data-list="' + f.k + '" data-i="' + i + '" data-c="' + c[0] + '" value="' + esc(r[c[0]]) + '"' + (j > 0 && !['mark', 'location'].includes(c[0]) ? ' inputmode="decimal"' : '') + dis + '>').join('') + (locked ? '<div></div>' : '<button class="x" data-del="' + f.k + '" data-i="' + i + '" title="Remove">✕</button>') + '</div>';
    });
    h += '</div></div>';
    if (!locked) h += '<button class="btn light sm" data-add="' + f.k + '">＋ Add row</button>';
    return h + '</div>';
  }
  if (f.t === 'area') return '<label class="f" data-k="' + f.k + '" style="grid-column:1/-1">' + lab + '<textarea name="' + f.k + '" rows="6" style="font-family:Consolas,monospace"' + dis + '>' + esc(val) + '</textarea></label>';
  return '<label class="f" data-k="' + f.k + '"' + (f.wide ? ' style="grid-column:1/-1"' : '') + '>' + lab + '<input name="' + f.k + '" value="' + esc(val) + '"' + (f.t === 'num' ? ' inputmode="decimal"' : '') + dis + (f.hint ? ' placeholder="' + esc(f.hint) + '"' : '') + '>' + (f.hint && f.t === 'num' ? '<div class="muted" style="font-size:11.5px;margin-top:2px">' + esc(f.hint) + '</div>' : '') + '</label>';
}
function formHtml(type, code, v, locked) {
  const fs = fields(type, code);
  let h = '', open = false;
  for (const f of fs) {
    if (f.show && !f.show(v)) continue;
    if (f.h) { if (open) h += '</div>'; h += '<h3>' + esc(f.h) + '</h3><div class="fg">'; open = true; continue; }
    if (!open) { h += '<div class="fg">'; open = true; }
    h += fieldHtml(f, v, locked);
  }
  return h + (open ? '</div>' : '');
}
function stepsTable(R) {
  let h = '<table><tr><th>Item</th><th>Formula / basis</th><th>Value</th><th>Clause</th></tr>';
  for (const s of R.steps) {
    if (s.head) { h += '<tr class="hd"><td colspan="4">' + esc(s.head) + '</td></tr>'; continue; }
    if (s.check) { const c = s.check; h += '<tr class="ck ' + (c.ok ? 'ok' : 'bad') + '"><td><b>' + (c.ok ? '✔ ' : '✘ ') + esc(c.label) + '</b>' + (c.note ? '<div style="font-size:12px">' + esc(c.note) + '</div>' : '') + '</td><td>' + esc(c.demand) + '</td><td class="v">' + esc(c.capacity) + '<div>' + (c.ok ? 'OK' : 'NOT OK') + '</div></td><td class="cl">' + esc(c.clause) + '</td></tr>'; continue; }
    h += '<tr><td>' + esc(s.label) + '</td><td>' + esc(s.expr) + '</td><td class="v">' + esc(s.value) + '</td><td class="cl">' + esc(s.clause) + '</td></tr>';
  }
  return h + '</table>';
}
function interactionSvg(R) {
  if (!R.out || !R.out.curve || !R.out.curve.length) return '';
  const pts = R.out.curve, P = R.out.point;
  const mx = Math.max(...pts.map((p) => p[0]), P[0]) * 1.15 || 1, nmax = Math.max(...pts.map((p) => p[1]), P[1]) * 1.1 || 1, nmin = Math.min(0, ...pts.map((p) => p[1]));
  const W = 400, H = 260, L = 46, B = 30;
  const x = (m) => L + (W - L - 10) * m / mx, y = (n) => H - B - (H - B - 10) * (n - nmin) / (nmax - nmin);
  const line = pts.filter((p) => p[0] >= 0).map((p) => x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1)).join(' ');
  return '<h3>Interaction diagram</h3><svg class="ia" viewBox="0 0 ' + W + ' ' + H + '"><line x1="' + L + '" y1="' + y(0) + '" x2="' + (W - 10) + '" y2="' + y(0) + '" stroke="#94A3B8"/><line x1="' + L + '" y1="10" x2="' + L + '" y2="' + (H - B) + '" stroke="#94A3B8"/>' +
    '<polyline points="' + line + '" fill="none" stroke="#0B2545" stroke-width="2.5"/>' +
    '<circle cx="' + x(P[0]) + '" cy="' + y(P[1]) + '" r="6" fill="' + (R.out.util <= 1 ? '#15803D' : '#DC2626') + '"/>' +
    '<text x="' + (W / 2) + '" y="' + (H - 6) + '" font-size="12" text-anchor="middle" fill="#334155">Moment kNm (max ' + Math.round(mx / 1.15) + ')</text>' +
    '<text x="12" y="' + (H / 2) + '" font-size="12" fill="#334155" transform="rotate(-90 12 ' + (H / 2) + ')" text-anchor="middle">Axial kN</text></svg>';
}
function resultHtml(R, P) {
  let h = '<div class="banner ' + (R.ok ? 'ok' : 'bad') + '">' + (R.ok ? (R.checks.length ? '✔ All checks pass' : '✔ Calculated') : (R.checks.length ? '✘ Not all checks pass — see the red rows and notes' : '✘ Cannot calculate yet — see the note below')) + '</div>';
  if (R.summary.length) h += '<div class="sum">' + R.summary.map((s) => '<div>' + esc(s) + '</div>').join('') + '</div>';
  for (const w of R.warns) h += '<div class="banner warn" style="font-weight:600">' + esc(w) + '</div>';
  h += '<div class="muted" style="margin-bottom:6px">Code: ' + esc(E.CODES[R.code].name) + '</div>';
  h += '<div class="card" style="padding:0;overflow:auto">' + stepsTable(R) + '</div>';
  h += interactionSvg(R);
  return h;
}
function readForm(type, code, v) {
  const fs = flat(fields(type, code));
  for (const f of fs) {
    if (f.t === 'list') continue;
    const el = document.querySelector('[name="' + f.k + '"]');
    if (el) v[f.k] = el.value;
  }
  document.querySelectorAll('[data-list]').forEach((el) => {
    const L = v[el.dataset.list] || (v[el.dataset.list] = []);
    if (L[+el.dataset.i]) L[+el.dataset.i][el.dataset.c] = el.value;
  });
  return v;
}
function viewCalc(P, c, type) {
  const code = c ? c.code : P.code;
  const C = E.CODES[code];
  const isNew = !c;
  let v = c ? JSON.parse(JSON.stringify(c.inputs)) : defaults(type, code);
  const locked = c && (c.status === 'Signed off' || c.status === 'Superseded');
  const title = isNew ? 'New ' + TYPES[type].label.toLowerCase() + ' calculation' : c.ref + ' — ' + c.name;
  let h = '<div class="row" style="justify-content:space-between"><div><div class="muted"><a href="#/p/' + P.id + '">' + esc(P.name) + '</a> › ' + esc(TYPES[type].label) + '</div><h1 style="margin:2px 0 4px">' + esc(title) + '</h1>' +
    '<span class="pill navy">' + esc(C.short) + '</span> ' + (c ? statusPill(c.status) : '') + '</div><div class="row">' +
    (locked ? '' : '<button class="btn" id="sv">' + (isNew ? 'Save to register' : 'Save changes') + '</button>') +
    (c ? '<button class="btn sec" id="pr">Print calc sheet</button>' + (COMPARABLE.includes(type) ? '<a class="btn light" href="#/p/' + P.id + '/c/' + c.id + '/compare">Compare codes</a>' : '') + (type === 'bbs' ? '<button class="btn light" id="bcsv">Export schedule CSV</button>' : '') + '<button class="btn light" id="dup">Duplicate</button>' : '') + '</div></div>';
  if (locked) h += '<div class="banner ' + (c.status === 'Superseded' ? 'warn' : 'ok') + '" style="margin-top:12px">' + (c.status === 'Superseded' ? 'Superseded — kept for the record. Duplicate it to make a current calculation.' : 'Signed off by ' + esc(c.signedBy || '') + ' — inputs are locked. Set the status back to Draft to change it.') + '</div>';
  const wide = fields(type, code).some((f) => f.wideList);
  h += '<div style="height:12px"></div><div class="calc' + (wide ? ' wide' : '') + '"><div><div class="card" id="form">' + formHtml(type, code, v, locked) + '</div>' + infoFor(type, code) + (c ? signoffHtml(c) : '') + '</div><div class="res" id="res"></div></div>';
  shell('projects', h);
  let R;
  const calc = () => { if (!locked) readForm(type, code, v); R = E.run(type, code, normalise(type, code, v)); $('#res').innerHTML = resultHtml(R, P); };
  let t = null;
  const rebind = () => {
    const form = $('#form');
    form.oninput = (e) => {
      if (['preset', 'system', 'support', 'braced', 'species', 'gshape', 'dtype', 'section', 'mode', 'shape'].includes(e.target.name)) return;
      clearTimeout(t); t = setTimeout(calc, 250);
    };
    form.onchange = (e) => {
      const n = e.target.name;
      readForm(type, code, v);
      if (type === 'loads' && n === 'preset' && v.preset !== '') { v.qk = E.LIVE_PRESETS[+v.preset][{ ACI: 1, BS: 2, EC: 3 }[code]]; v.use = E.LIVE_PRESETS[+v.preset][0]; }
      if (type === 'loads' && n === 'qk') { v.preset = ''; v.use = 'entered'; }
      if (['support', 'braced', 'preset', 'qk', 'species', 'gshape', 'dtype', 'section', 'mode', 'shape'].includes(n)) { form.innerHTML = formHtml(type, code, v, locked); }
      calc();
    };
    form.onclick = (e) => {
      const a = e.target.dataset.add, d = e.target.dataset.del;
      if (a) { readForm(type, code, v); const f = flat(fields(type, code)).find((x) => x.k === a); const prev = (v[a] || [])[(v[a] || []).length - 1] || {}; const row = {}; f.cols.forEach((cc) => { row[cc[0]] = cc[2] ? (prev[cc[0]] || cc[2][0][0]) : (['member', 'size', 'shape', 'material'].includes(cc[0]) ? (prev[cc[0]] || '') : ['nMem', 'nPer'].includes(cc[0]) ? (prev[cc[0]] || 1) : ''); }); (v[a] = v[a] || []).push(row); form.innerHTML = formHtml(type, code, v, locked); calc(); }
      if (d) { readForm(type, code, v); v[d].splice(+e.target.dataset.i, 1); form.innerHTML = formHtml(type, code, v, locked); calc(); }
    };
  };
  rebind(); calc();
  if ($('#sv')) $('#sv').onclick = () => {
    readForm(type, code, v);
    R = E.run(type, code, normalise(type, code, v));
    const now = new Date().toISOString();
    let target = c;
    if (!target) {
      P.seq = P.seq || {};
      const pre = TYPES[type].prefix; P.seq[pre] = (P.seq[pre] || 0) + 1;
      target = { id: uid(), type, code, ref: pre + '-' + String(P.seq[pre]).padStart(3, '0'), status: 'Draft', created: now, preparedBy: DB.settings.name, preparedRole: DB.settings.role };
      P.calcs.push(target); P.codeLocked = true;
    } else if (target.status === 'Checked') { target.status = 'Draft'; target.checkedBy = ''; toast('Changed after checking — status back to Draft'); }
    Object.assign(target, { name: v.name || TYPES[type].label, inputs: JSON.parse(JSON.stringify(v)), ok: R.ok, summary: R.summary.slice(), updated: now });
    P.updated = now; save(); toast('Saved as ' + target.ref);
    if (isNew) go('#/p/' + P.id + '/c/' + target.id); else render();
  };
  if (c) {
    $('#pr').onclick = () => { if (!locked) readForm(type, code, v); printCalc(P, c, E.run(type, code, normalise(type, code, v)), v); };
    $('#dup').onclick = () => {
      P.seq = P.seq || {}; const pre = TYPES[type].prefix; P.seq[pre] = (P.seq[pre] || 0) + 1;
      if (!locked) readForm(type, code, v);
      const code2 = P.code;
      if (code2 !== c.code && v.fc !== undefined) {
        const t2 = E.convertFc(c.code, code2, parseFloat(v.fc));
        v.fc = String(E.CODES[code2].fcGrades.map((g) => g[0]).reduce((a, b) => Math.abs(b - t2) < Math.abs(a - t2) ? b : a));
        const fyg = E.CODES[code2].fyGrades.map((g) => g[0]);
        if (!fyg.includes(+v.fy)) v.fy = String(fyg[0]);
        if (v.fyv !== undefined && !fyg.includes(+v.fyv)) v.fyv = String(fyg[0]);
        if (code2 === 'EC' && (v.support === 'end' || v.support === 'int')) v.support = 'user';
      }
      const n = { id: uid(), type, code: code2, ref: pre + '-' + String(P.seq[pre]).padStart(3, '0'), status: 'Draft', created: new Date().toISOString(), updated: new Date().toISOString(), preparedBy: DB.settings.name, preparedRole: DB.settings.role, name: (v.name || '') + ' (copy)', inputs: JSON.parse(JSON.stringify(Object.assign({}, v, { name: (v.name || '') + ' (copy)' }))) };
      const R2 = E.run(type, code2, normalise(type, code2, n.inputs)); n.ok = R2.ok; n.summary = R2.summary;
      P.calcs.push(n); save(); toast('Duplicated as ' + n.ref); go('#/p/' + P.id + '/c/' + n.id);
    };
    bindSignoff(P, c);
    if ($('#bcsv')) $('#bcsv').onclick = () => {
      const rows = [['Member', 'Bar mark', 'Size', 'No. of members', 'Bars in each', 'Total no.', 'Shape', 'A', 'B', 'C', 'Cutting length mm', 'Total length m', 'Weight kg']];
      for (const r of (v.rows || [])) {
        if (!(parseFloat(r.A) > 0)) continue;
        const B = E.bar(r.size), n = Math.round(parseFloat(r.nMem) || 1) * Math.round(parseFloat(r.nPer) || 1), L = E.cutLength(r, B);
        rows.push([r.member, r.mark, B.label, r.nMem, r.nPer, n, (E.SHAPES.find((x) => x[0] === r.shape) || E.SHAPES[0])[1], r.A, r.B, r.C, Math.round(L), (n * L / 1000).toFixed(2), (n * L / 1000 * B.a * 0.00785).toFixed(1)]);
      }
      download((v.name || 'Bar schedule').replace(/[^\w\- ]+/g, '') + '.csv', rows.map((r) => r.map((x) => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\r\n'), 'text/csv');
    };
  }
}
function normalise(type, code, v) {
  const o = Object.assign({}, v);
  if (type === 'seismic' && (o.R === '' || o.R == null)) delete o.R;
  if (type === 'loads') o.use = v.preset !== '' && v.preset != null ? E.LIVE_PRESETS[+v.preset][0] : 'entered';
  return o;
}
function infoFor(type, code) {
  const t = {
    beam: 'Enter loads as characteristic (working) values — GIRDER applies the load factors for the project code. The beam is designed as a rectangle with tension steel only. For spans that are continuous, the code\'s moment coefficients are used where the code gives them; otherwise choose "From analysis" and enter design moments and shear from your frame analysis. Shear is checked at the support face.',
    slab: 'One-way slab designed as a 1 metre wide strip. Self-weight is added from the thickness. Shear is checked without links. Two-way slabs come in a later phase.',
    column: 'Short braced or unbraced column, bending about one axis. Bars are taken as half on each of the two faces at right angles to the bending direction. Capacity comes from the strain-compatibility interaction diagram for the project code. If the column is slender, GIRDER says so — second-order design is not in this version.',
    footing: 'Concentric pad footing under one column. The size comes from the allowable bearing pressure with the footing and soil weight included; the reinforcement and shear checks use the design ground pressure without self-weight, which causes no bending. Leave the size blank to size a square footing automatically.',
    loads: 'Build up the dead load of a floor or roof from its layers and pick the live load for its use. The live-load list shows values from the loading code that goes with the project code. Check the values against the contract specification.',
    wind: 'ASCE 7-16 velocity pressure with the pressure coefficients you enter. Take the basic wind speed from the wind map the code adopts for the site, and GCp from the ASCE 7 figures for the building shape, zone and element area.',
    seismic: 'ASCE 7-16 equivalent lateral force method for regular buildings. Take SDS and SD1 from the site hazard data the code adopts. Enter each level with its height above the base and its seismic weight.',
    lap: 'Tension anchorage (development) length and lap length for straight deformed bars, to the project code. Top bars are those with a deep pour of concrete below them, which bond less well.',
    bbs: 'List each bar mark with its size, how many members it is in, how many bars in each member, its shape and its dimensions in mm. GIRDER works out the cutting length, the total length and the weight, and totals the steel by bar size. Export the schedule to a spreadsheet, or send the tonnage to pricing.',
    masonry: 'Reinforced concrete block wall spanning vertically between floor and ring beam, under wind (out-of-plane) and the load on top. Strength design to TMS 402-16 with the slender-wall P-delta moment. The cracked section is used for all deflections, which is conservative. Bars are taken as central in grouted cells.',
    timber: 'Simply supported rafter or purlin to the NDS (allowable stress design) with ASCE 7 load combinations. Wind uplift puts the bottom edge in compression, so enter how far apart the bottom edge is held. The tabulated Southern Pine values already include the size factor; check them against the grade stamp on the timber supplied.',
    uplift: 'Net uplift at each rafter or truss support from 0.6 × dead load + 0.6 × wind (ASCE 7 allowable stress combination), compared with the strap manufacturer\'s allowable load for wind. Take the uplift pressure from the wind calculation for the roof zone the connection is in; edges and corners have higher uplift.',
    drain: 'Roof runoff from the rainfall intensity and roof plan area, gutter capacity from Manning\'s formula, and downpipe size from the plumbing code table. Use the rainfall intensity required by the authority for roof drainage.',
    runoff: 'Peak runoff from the Rational method (Q = C i A) and the full-flow capacity of a pipe or open channel from Manning\'s formula, with velocity checks for silting and scour. Runoff coefficients: roofs 0.9, paving 0.85, gravel 0.5, bare earth 0.6, grass 0.3. Use the storm intensity for the time of concentration and return period the authority requires.',
    existing: 'Capacity of an existing reinforced concrete beam from what was found on site: the bars, the links, the measured concrete strength and any loss of bar section from corrosion. Compares the load on the beam now with its bending and shear capacity to the project code.',
    steelbeam: 'Hot-rolled steel beam to AISC 360-16 (LRFD) with ASCE 7 load factors: bending with lateral-torsional buckling and flange local buckling, shear, and deflection. Section properties are worked out from the plate sizes, ignoring the root fillets, which is slightly conservative. Enter the unbraced length of the compression flange; a deck fixed to the top flange braces it fully.',
    steelcol: 'Steel column or beam-column to AISC 360-16: flexural buckling about both axes, bending with the P-δ amplifier B1 (Cm taken as 1.0), and the H1-1 interaction. Sway (P-Δ) effects must be in the moment you enter from the frame analysis.',
    connection: 'Bolts in shear with bearing and tear-out at the holes, or a fillet weld, to AISC 360-16 Chapter J. Enter the factored load the connection carries.',
    levels: 'Height of collimation booking. Enter each staff reading on its own row: a backsight (BS), intermediate sight (IS) or foresight (FS). At a change point enter the foresight and the next backsight on the same row. GIRDER reduces the levels, does the arithmetic check and, if the run closes on a known level, checks the misclosure.',
    earthworks: 'Grid method. Type the existing ground levels as rows of numbers, one grid row per line, with the same number of levels on every line. GIRDER takes off the topsoil strip, compares each grid square with the formation level and adds up the cut and fill; squares that are part cut and part fill are split. Bulking and shrinkage turn the volumes into loads to cart away or fill to import.',
    setout: 'Bearing and distance from an instrument station to each point, with the angle to turn clockwise from the backsight. Enter coordinates as Easting and Northing in metres.',
    bearing: 'Ultimate bearing capacity from the general bearing capacity equation (Vesic factors) with shape and depth factors, divided by a factor of safety. Use it to check the soil report or a trial pit result; settlement and the soil report govern the allowable pressure.',
    formwork: 'Lateral pressure of fresh concrete on wall or column forms: ACI 347R-14 on ACI projects, CIRIA Report 108 on BS and Eurocode projects. Self-compacting concrete, or concrete pumped in from the base, is taken as full liquid head. Enter the tie spacing and the tie\'s safe working load to check the ties.',
    props: 'Load on each prop while a slab is poured: wet concrete, formwork and the construction load, compared with the prop\'s safe working load at the height it is used.',
    scaffold: 'Load at the foot of one standard in an internal bay from the working platforms, boards and the scaffold\'s own weight, with a check on the ground under the sole board.',
    defects: 'Record each defect found on site. GIRDER rates it Low, Medium, High or Urgent and gives the usual repair method. Concrete cracks are compared with the acceptable width for the exposure; blockwork cracks are put in the BRE Digest 251 damage categories. The repair methods are guidance: the engineer specifies the final repair.'
  }[type];
  return info('How this calculation works', esc(t) + '<br><br>Results are a calculation aid. Final designs must be signed off by a registered engineer.');
}
function signoffHtml(c) {
  return '<div class="card"><h2>Sign-off</h2>' +
    '<div class="muted" style="margin-bottom:8px">Prepared by ' + esc(c.preparedBy || '') + (c.preparedRole ? ' (' + esc(c.preparedRole) + ')' : '') + ' on ' + fmtDate(c.created) + '</div>' +
    '<div class="fg"><label class="f"><span>Status</span><select id="st">' + STATUS.map((s) => '<option' + (s === c.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label>' +
    '<label class="f"><span>Checked by</span><input id="cb" value="' + esc(c.checkedBy || '') + '"></label>' +
    '<label class="f"><span>Signed off by (registered engineer)</span><input id="sb" value="' + esc(c.signedBy || '') + '"></label>' +
    '<label class="f"><span>Registration no.</span><input id="rn" value="' + esc(c.regNo || '') + '"></label>' +
    '<label class="f"><span>Date signed off</span><input id="sd" type="date" value="' + esc(c.signedDate || '') + '"></label></div>' +
    '<label class="f"><span>Notes</span><textarea id="nt" rows="2">' + esc(c.notes || '') + '</textarea></label>' +
    '<div class="row"><button class="btn sec sm" id="sso">Save sign-off</button><button class="btn red sm" id="dl" style="margin-left:auto">Delete calculation</button></div></div>';
}
function bindSignoff(P, c) {
  $('#sso').onclick = () => {
    const st = $('#st').value;
    if (st === 'Signed off' && !$('#sb').value.trim()) { toast('Enter the engineer who signed it off'); return; }
    if (st === 'Signed off' && !c.ok) { toast('This calculation does not pass all checks'); return; }
    if (st === 'Checked' && !$('#cb').value.trim()) { toast('Enter who checked it'); return; }
    Object.assign(c, { status: st, checkedBy: $('#cb').value.trim(), signedBy: $('#sb').value.trim(), regNo: $('#rn').value.trim(), signedDate: $('#sd').value || (st === 'Signed off' ? today() : ''), notes: $('#nt').value.trim(), updated: new Date().toISOString() });
    save(); toast('Sign-off saved'); render();
  };
  $('#dl').onclick = () => confirmBox('Delete ' + esc(c.ref) + ' — ' + esc(c.name) + '?', 'Delete', () => { P.calcs = P.calcs.filter((x) => x !== c); markDeleted(c.id); P.updated = new Date().toISOString(); save(); go('#/p/' + P.id); });
}

// ---------------------------------------------------------------- compare (information only)
function viewCompare(P, c) {
  const codes = ['ACI', 'BS', 'EC'];
  let h = '<div class="muted"><a href="#/p/' + P.id + '">' + esc(P.name) + '</a> › <a href="#/p/' + P.id + '/c/' + c.id + '">' + esc(c.ref) + '</a></div><h1>Compare codes — ' + esc(c.name) + '</h1>';
  h += '<div class="banner warn">FOR INFORMATION ONLY — NOT THE DESIGN. This project is designed to ' + esc(E.CODES[c.code].name) + '. Nothing on this page is saved to the register.</div>';
  h += info('How the comparison is set up', 'The same geometry and characteristic loads are run through each code. Concrete strength is converted to the nearest equivalent: cylinder strength is used as-is between ACI and Eurocode, and taken as 1.25 times for a BS cube strength. Steel strength is kept the same. Differences come from each code\'s load factors, material factors and design rules.');
  h += '<div class="card" style="padding:0;overflow:auto"><table><tr><th>Code</th><th>Concrete</th><th>Result</th><th>Main results</th><th>Checks not passing</th></tr>';
  const runs = {};
  for (const k of codes) {
    const v = Object.assign({}, c.inputs);
    if (v.fc !== undefined) v.fc = String(E.convertFc(c.code, k, parseFloat(v.fc)));
    if (c.type === 'loads' && v.preset !== '' && v.preset != null) v.qk = E.LIVE_PRESETS[+v.preset][{ ACI: 1, BS: 2, EC: 3 }[k]];
    if (k === 'EC' && c.type !== 'existing' && (v.support === 'end' || v.support === 'int')) { runs[k] = null; h += '<tr><td><b>' + esc(E.CODES[k].short) + '</b></td><td>—</td><td><span class="pill">Not run</span></td><td colspan="2">Eurocode 2 has no moment coefficient table, so continuous spans need moments from analysis.</td></tr>'; continue; }
    const R = E.run(c.type, k, normalise(c.type, k, v)); runs[k] = R;
    const fails = R.checks.filter((x) => !x.ok).map((x) => x.label);
    h += '<tr' + (k === c.code ? ' style="background:#E0E7FF"' : '') + '><td><b>' + esc(E.CODES[k].short) + '</b>' + (k === c.code ? '<div><span class="pill navy" style="margin-top:4px">Project code</span></div>' : '') + '</td><td>' + (v.fc ? esc(v.fc) + ' MPa ' + esc(E.CODES[k].concrete) : '—') + '</td><td>' + resultPill(R.ok) + '</td><td>' + R.summary.map(esc).join('<br>') + '</td><td>' + (fails.length ? fails.map(esc).join('<br>') : (R.warns.length && !R.checks.length ? esc(R.warns[0]) : '—')) + '</td></tr>';
  }
  h += '</table></div>';
  shell('projects', h);
}

// ---------------------------------------------------------------- printing
function inputsTable(type, code, v) {
  let h = '<table><tr><th>Input</th><th>Value</th></tr>';
  for (const f of fields(type, code)) {
    if (!f.k || f.k === 'name' || (f.show && !f.show(v))) continue;
    let val = v[f.k];
    if (f.t === 'sel') { const o = f.opts.find((x) => String(x[0]) === String(val)); val = o ? o[1] : val; }
    if (f.t === 'list') {
      if (f.wideList) continue;
      val = (val || []).filter((r) => Object.values(r).some((x) => x !== '' && x != null)).map((r) => f.cols.map((cc) => { const o = cc[2] && cc[2].find((x) => String(x[0]) === String(r[cc[0]])); return o ? o[1] : r[cc[0]]; }).join(' — ')).join('; ');
    }
    if (val === '' || val == null) continue;
    h += '<tr><td>' + esc(f.label) + (f.unit ? ' (' + esc(f.unit) + ')' : '') + '</td><td>' + esc(val) + '</td></tr>';
  }
  return h + '</table>';
}
function printCalc(P, c, R, v) {
  const C = E.CODES[c.code];
  $('#print').innerHTML =
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><div style="font-size:18px;font-weight:800;letter-spacing:2px">GIRDER <span style="font-size:11px;letter-spacing:1px;font-weight:600">CALCULATION SHEET</span></div><div style="font-size:16px;font-weight:800">' + esc(c.ref) + '</div></div>' +
    '<div class="ph"><div><b>Project</b>' + esc(P.name) + '</div><div><b>Project / contract no.</b>' + esc(P.ref || '—') + '</div><div><b>Client</b>' + esc(P.client || '—') + '</div>' +
    '<div><b>Element</b>' + esc(c.name) + '</div><div><b>Calculation</b>' + esc(TYPES[c.type].label) + '</div><div><b>Status</b>' + esc(c.status) + '</div>' +
    '<div style="grid-column:1/-1"><b>Design code</b>' + esc(C.name) + '</div>' +
    '<div><b>Prepared by</b>' + esc(c.preparedBy || '') + (c.preparedRole ? ', ' + esc(c.preparedRole) : '') + '<br>' + fmtDate(c.created) + '</div><div><b>Checked by</b>' + esc(c.checkedBy || '—') + '</div><div><b>Signed off by</b>' + esc(c.signedBy || '—') + (c.regNo ? ' (Reg. ' + esc(c.regNo) + ')' : '') + (c.signedDate ? '<br>' + fmtDate(c.signedDate) : '') + '</div></div>' +
    '<h3>Inputs</h3>' + inputsTable(c.type, c.code, v) +
    '<h3>Result</h3><div style="border:1.5px solid #000;padding:6px 8px;margin-bottom:8px"><b>' + (R.ok ? 'ALL CHECKS PASS' : 'NOT ALL CHECKS PASS') + '</b><br>' + R.summary.map(esc).join('<br>') + (R.warns.length ? '<br><i>' + R.warns.map(esc).join('<br>') + '</i>' : '') + '</div>' +
    '<h3>Calculation</h3>' + stepsTable(R) + interactionSvg(R) +
    (c.notes ? '<h3>Notes</h3><p>' + esc(c.notes) + '</p>' : '') +
    '<div class="pfoot">Prepared with GIRDER ' + APP_VERSION + ' on ' + fmtDate(new Date().toISOString()) + '. A calculation aid: final designs must be signed off by a registered engineer.</div>';
  setTimeout(() => window.print(), 50);
}
function printRegister(P, list) {
  $('#print').innerHTML = '<div style="font-size:18px;font-weight:800;letter-spacing:2px;margin-bottom:6px">GIRDER — CALCULATION REGISTER</div>' +
    '<div class="ph"><div><b>Project</b>' + esc(P.name) + '</div><div><b>Project / contract no.</b>' + esc(P.ref || '—') + '</div><div><b>Design code</b>' + esc(E.CODES[P.code].short) + '</div></div>' +
    '<table><tr><th>Ref</th><th>Element</th><th>Type</th><th>Result</th><th>Status</th><th>Prepared</th><th>Checked</th><th>Signed off</th></tr>' +
    list.map((c) => '<tr><td>' + esc(c.ref) + '</td><td>' + esc(c.name) + '<br><span style="font-size:10px">' + esc((c.summary || []).join('; ')) + '</span></td><td>' + esc(TYPES[c.type].label) + '</td><td>' + (c.ok ? 'PASS' : 'NOT PASS') + '</td><td>' + esc(c.status) + '</td><td>' + esc(c.preparedBy || '') + '</td><td>' + esc(c.checkedBy || '') + '</td><td>' + esc(c.signedBy || '') + (c.signedDate ? ' ' + fmtDate(c.signedDate) : '') + '</td></tr>').join('') + '</table>' +
    '<div class="pfoot">Printed from GIRDER ' + APP_VERSION + ' by ' + esc(DB.settings.name) + ' on ' + fmtDate(new Date().toISOString()) + '.</div>';
  setTimeout(() => window.print(), 50);
}

// ---------------------------------------------------------------- code library
function viewCodes() {
  const what = {
    ACI: ['Area loads (ASCE 7 live loads)', 'Wind velocity pressure (ASCE 7-16)', 'Seismic base shear — equivalent lateral force (ASCE 7-16)', 'Roof uplift and straps (ASCE 7-16 allowable stress combinations)', 'Beams, one-way slabs, columns, pad footings, laps (ACI 318-19)', 'Reinforced block walls (TMS 402-16)', 'Timber roof members (NDS 2018)', 'Gutters and downpipes (IPC 2018)', 'Site runoff and drains, bar schedules, existing beam checks, condition surveys', 'Steel beams, columns, bolts and welds (AISC 360-16)', 'Formwork pressure (ACI 347R-14), props, scaffold (OSHA duty ratings)', 'Levelling, cut and fill, setting out, soil bearing capacity'],
    BS: ['Area loads (BS 6399 live loads)', 'Beams, one-way slabs, columns, pad footings, laps (BS 8110-1)', 'Gutters, site runoff and drains, bar schedules, existing beam checks, condition surveys', 'Formwork pressure (CIRIA Report 108), props, scaffold (BS EN 12811-1 classes)', 'Levelling, cut and fill, setting out, soil bearing capacity', 'Later phase: wind, seismic, block walls (BS 5628), timber (BS 5268), steel (BS 5950), downpipes'],
    EC: ['Area loads (EN 1991-1-1 live loads)', 'Beams, one-way slabs, columns, pad footings, laps (EN 1992-1-1)', 'Gutters, site runoff and drains, bar schedules, existing beam checks, condition surveys', 'Formwork pressure (CIRIA Report 108), props, scaffold (BS EN 12811-1 classes)', 'Levelling, cut and fill, setting out, soil bearing capacity', 'Later phase: wind, seismic, block walls (Eurocode 6), timber (Eurocode 5), steel (Eurocode 3), downpipes']
  };
  let h = '<h1>Code library</h1>' + info('About the codes', 'GIRDER uses the formulas of the editions named below. Where a code leaves a value to the national annex, the recommended value is used. Check the edition and any national requirements named in the contract — the Jamaica National Building Code adopts the International Building Code and the editions of ACI 318 and ASCE 7 it references, which can be older than the editions here.');
  h += '<div class="grid g2">';
  for (const C of Object.values(E.CODES)) h += '<div class="card codebox"><h2>' + esc(C.short) + '</h2><div><b>' + esc(C.name) + '</b></div><div class="muted" style="margin:4px 0 8px">' + esc(C.route) + '</div><div class="muted">Load combination: ' + esc(C.combo) + '</div><h3>In this version</h3><ul style="margin:0;padding-left:18px">' + what[C.id].map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
  shell('codes', h + '</div>');
}

// ---------------------------------------------------------------- settings
function viewSettings() {
  const S = DB.settings;
  let h = '<h1>Settings</h1><div class="grid g2"><div class="card"><h2>You</h2>' +
    '<label class="f"><span>Your name</span><input id="sn" value="' + esc(S.name) + '"></label>' +
    '<label class="f"><span>Your role</span><input id="sr" value="' + esc(S.role) + '"></label>' +
    '<label class="f"><span>Bar sizes for new calculations</span><select id="sbz"><option value="metric"' + (S.bars !== 'imperial' ? ' selected' : '') + '>Metric (10, 12, 16 mm …)</option><option value="imperial"' + (S.bars === 'imperial' ? ' selected' : '') + '>Imperial (#3, #4, #5 …)</option></select></label>' +
    '<button class="btn" id="ss">Save</button></div>' +
    '<div class="card"><h2>Backup</h2><p class="muted">Your projects are kept on this device. Export a backup file regularly, or set an automatic backup folder in the Windows app.</p><div class="row"><button class="btn sec" id="ex">Export backup</button><label class="btn light" style="cursor:pointer">Import backup<input type="file" id="im" accept=".json" style="display:none"></label></div><div id="auto"></div></div>' +
    gemSettingsHtml() +
    '<div class="card"><h2>Engineering tools</h2><p class="muted">Design calculations to the codes, quick design, drawing check and the code library. Hidden unless you turn them on.</p><label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" id="seng"' + (S.eng ? ' checked' : '') + '> Show the engineering tools</label></div>' +
    '<div class="card"><h2>Cloud sync</h2><div id="syncbox"></div></div>' +
    '<div class="card"><h2>Updates</h2><p>Version <b>' + APP_VERSION + '</b></p><div id="upd"></div></div></div>' +
    '<div class="card manual" id="manual"><h2>User manual</h2>' + MANUAL + '</div>';
  shell('settings', h);
  bindGemSettings();
  $('#seng').onchange = (e) => { S.eng = e.target.checked; save(); toast(S.eng ? 'Engineering tools shown' : 'Engineering tools hidden'); viewSettings(); };
  $('#ss').onclick = () => { S.name = $('#sn').value.trim() || S.name; S.role = $('#sr').value.trim(); S.bars = $('#sbz').value; save(); toast('Settings saved'); };
  $('#ex').onclick = () => download('GIRDER-backup-' + today() + '.json', JSON.stringify(DB, null, 1));
  paintSyncBox();
  $('#im').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result); if (!d || !Array.isArray(d.projects)) throw new Error('not a GIRDER backup');
        confirmBox('Replace everything on this device with the backup from <b>' + esc(f.name) + '</b> (' + d.projects.length + ' projects)?', 'Replace', () => { DB = d; localStorage.setItem(KEY, JSON.stringify(DB)); toast('Backup imported'); go('#/'); render(); });
      } catch (err) { toast('That file is not a GIRDER backup'); }
    };
    rd.readAsText(f);
  };
  if (window.girderDesktop) {
    const paint = async () => {
      const i = await window.girderDesktop.getBackupInfo();
      $('#auto').innerHTML = '<h3>Automatic backup folder</h3><p class="muted">' + (i.folder ? esc(i.folder) + '<br>Last backup: ' + (i.lastBackupAt ? fmtDate(i.lastBackupAt) + ' ' + new Date(i.lastBackupAt).toLocaleTimeString() : 'not yet') + ' · ' + i.count + ' kept (newest ' + i.keep + ')' : 'Not set. Choose a folder inside Google Drive to keep copies in the cloud.') + '</p><div class="row"><button class="btn light sm" id="cf">Choose folder</button>' + (i.folder ? '<button class="btn light sm" id="bn">Back up now</button>' : '') + '</div>';
      $('#cf').onclick = async () => { const r = await window.girderDesktop.chooseBackupFolder(); if (r.ok) { await autoBackup(); paint(); } };
      if ($('#bn')) $('#bn').onclick = async () => { const r = await autoBackup(); toast(r && r.ok ? 'Backed up: ' + r.file : 'Backup failed'); paint(); };
    };
    paint();
    $('#upd').innerHTML = '<p class="muted">The Windows app checks for a new version when it opens and every 30 minutes.</p><button class="btn light" id="un">Check for updates now</button>';
    $('#un').onclick = async () => { toast('Checking…'); const r = await window.girderDesktop.updateNow(); if (r && !r.updated && !r.error) toast('You have the latest version'); if (r && r.error) toast('Could not check: ' + r.error); };
  } else {
    $('#upd').innerHTML = '<p class="muted">The web and phone versions load the newest version each time they open with a signal.</p><button class="btn light" id="un">Reload now</button>';
    $('#un').onclick = () => location.reload();
  }
}

function paintSyncBox() {
  const box = document.getElementById('syncbox'); if (!box) return;
  const c = syncCfg();
  if (c.code) {
    box.innerHTML = '<p class="muted" style="margin-top:0">Projects and calculations on this device are kept in step with every device that uses this code.</p>' +
      '<div class="synccode">' + esc(c.code) + '</div>' +
      '<p class="muted">Last synced: ' + (c.last ? fmtDate(c.last) + ' ' + new Date(c.last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'not yet') + (syncState.status === 'error' ? ' · <b style="color:#DC2626">last try failed</b>' : '') + '</p>' +
      '<div class="row"><button class="btn sec" id="syn">Sync now</button><button class="btn light" id="sycopy">Copy code</button><button class="btn light" id="syoff">Stop syncing on this device</button></div>' +
      info('How to add another device', 'On the other device (phone, laptop or the Windows app), open GIRDER, go to Settings → Cloud sync → <b>Connect with a code</b> and type this code. On a new install you can also enter it on the first screen. Projects from both devices are combined; where the same calculation was changed on both, the most recent change is kept. Keep the code private: anyone with it can see and change these projects.');
    $('#syn').onclick = () => syncNow(true).then(paintSyncBox);
    $('#sycopy').onclick = () => { try { navigator.clipboard.writeText(c.code); toast('Code copied'); } catch (e) { toast(c.code); } };
    $('#syoff').onclick = () => confirmBox('Stop syncing on this device? Your projects stay here; other devices keep syncing with each other.', 'Stop syncing', () => { syncSet({ code: '' }); syncState.status = 'off'; paintSync(); paintSyncBox(); });
  } else {
    box.innerHTML = '<p class="muted" style="margin-top:0">Keep your projects in step between your phone and your computer. Turn sync on here, then connect the other device with the code.</p>' +
      '<div class="row" style="margin-bottom:12px"><button class="btn" id="syon">Turn on sync</button></div>' +
      '<b>Connect with a code</b><div class="row" style="margin-top:6px"><input id="sycode" placeholder="e.g. K7QM-3XPA" style="max-width:200px;text-transform:uppercase"><button class="btn sec" id="sycon">Connect</button></div>' +
      info('About sync', 'Your projects are saved to the same cloud database as PROMETHEUS, under their own sync code. Each device keeps a full copy, so GIRDER still works without a signal and catches up when it is back online.');
    $('#syon').onclick = async () => { const code = newSyncCode(); syncSet({ code }); await syncNow(true); paintSyncBox(); };
    $('#sycon').onclick = async () => {
      const code = normCode($('#sycode').value); if (code.length !== 9) { toast('Enter the 8-character sync code'); return; }
      try { const remote = await sbGet(code); if (!remote) { toast('No projects found for that code'); return; } syncSet({ code }); await syncNow(true); paintSyncBox(); }
      catch (e) { toast('Could not reach the cloud. Check the internet connection.'); }
    };
  }
}

const MANUAL = `
<details class="info" open><summary>Home, calculators, conversions and search</summary><div>
<p><b>Home</b> has a search box and tiles for everything in GIRDER: calculators, conversions, materials calculators, the reference library (Look things up) and the site guide.</p>
<p><b>Search</b> finds calculators, reference topics and site guide pages. Type a few words (<i>rebar weight</i>, <i>lap length</i>, <i>retention</i>) or ask a question the way you would on site (<i>can I take down shoring from under a slab at 14 days</i>, <i>how deep should a footing be</i>, <i>what size wire for an AC</i>). Site words such as shoring, shuttering, zinc and iron are understood. When a reference topic matches best, its answer shows in full at the top, with other results below. Tap a result to open it. Recent searches show under the search box on Home.</p>
<p>Type a <b>conversion</b> into search and the answer shows at the top: <i>3000 psi to MPa</i>, <i>5 ft 6 in to mm</i>, <i>5'6"</i>, <i>20 yd3 to m3</i>, <i>90 F to C</i>. A value with no target unit (<i>100 kPa</i>) is shown in all the common units. Type a <b>sum</b> (<i>12 x 3.5 x 0.15</i>) and the result shows.</p>
<p><b>Search the web</b> at the bottom of the results opens Google, YouTube or picture results in your web browser, with "construction" added so the results stay on topic. It needs an internet connection.</p>
<p><b>Calculators</b>: scientific calculator, concrete, blocks, rebar, roof and slopes, and shapes. <b>Conversions</b>: the unit converter (enter length × width to get an area, and so on) and imperial ↔ metric tables.</p>
<p><b>Materials calculators</b> on Home work out the materials for one piece of work straight away: concrete, floor slabs, strip and pad foundations, excavation (with straight or sloped sides), block walls, render and roughcast, screed, tiles, paint, pitched and flat roofs, concrete stairs, gutters and downpipes (with rainwater tank size), ceilings and drywall partitions, chain-link fencing, paving and kerbs, and doors and windows. <b>Add to a materials estimate</b> puts it into a list for a whole job under <b>Materials</b>.</p>
<p><b>Concrete stairs</b> works out the number and height of risers, the treads and the total going from the floor-to-floor height, checks them against the usual code limits, and gives the concrete, steel and formwork. <b>Gutters, downpipes and rainwater tank</b> sizes the gutters and downpipes for the roof area and rainfall, and, if you ask, the tank for a number of people and dry days. <b>Doors and windows</b> takes one line per opening type (for example <i>D1 0.9 x 2.1 x 6 door</i> or <i>W1 1.2 x 1.2 x 12 louvre</i>) and gives the opening area to take off walls, frames, glass, louvre blades, ironmongery and lintels.</p>
<p><b>Measure log</b> (on Home under Calculators) keeps measurements taken on site, by school or site. Type sizes in metres, millimetres or feet and inches. Tick one or more and tap <b>Use in a calculator</b>: GIRDER fills in the sizes for you. Ticking several adds them together, for example the lengths of several walls, so only calculators that use a total length or area are offered. The log syncs between devices with everything else.</p>
<p><b>Send to TALLYMARK</b> (on every materials calculator and materials estimate) sends the materials list to TALLYMARK to be priced. GIRDER shows a link code; in TALLYMARK click <b>From GIRDER</b> in the bill and type that code the first time. Each list arrives as its own section. This needs an internet connection.</p>
<p><b>My library</b> (under Look things up) holds your own PDFs — school standards, specifications, contract conditions, code books you own. Tap <b>Add PDFs</b>; GIRDER reads the text once and keeps the files on that device. Search then shows <b>In your library</b> results with the document and page; tap one to open the page, and <b>Text of this page</b> shows the words you searched for highlighted. A scanned PDF has no text until you tap <b>Read with text recognition</b> (needs internet the first time). Files are kept per device, so add them on each device you use.</p>
<p><b>Gemini answers.</b> With your own Gemini key (Settings → Gemini answers), Search gives a written answer to questions such as <i>can I take down the props under a slab at 14 days?</i> Gemini is given the matching topics from GIRDER's library and the matching pages from your own documents, and says which it used; if <b>Let Gemini search the web too</b> is on, it can also look things up on the web and lists those sources. Type a follow-up in the box under the answer to carry on. With <b>Answer questions automatically</b> on, questions get an answer straight away; otherwise tap <b>Ask Gemini</b>. To get a key, open aistudio.google.com, sign in with your Google account and choose <b>Get API key</b>. The key stays on the device where you enter it. AI answers can be wrong: check anything important against the drawings, specification and engineer.</p>
<p>When the device is online, Search also shows <b>From Wikipedia</b>: short summaries of matching articles, with a link to read more. They are general reference, not site rules.</p>
<p><b>Site safety (OSHA)</b> and <b>Hurricane-resistant building (FEMA)</b> are plain-language guides drawn from US government publications (OSHA construction safety rules, and FEMA's hurricane building guides), each with a link to the original.</p>
<p><b>Look things up</b> also holds reference topics by subject: concrete, steel and rebar, blocks and render, roofs and timber, earthworks and drainage, finishes, weights and sizes, contracts and site, and words and meanings. These are rules of thumb; the drawings, specification and engineer govern on a real job.</p>
<p><b>Engineering tools</b> (projects and code calculations, quick design, drawing check, code library) are hidden. Turn them on in Settings → Engineering tools; the sections below on those tools apply once they are shown.</p>
</div></details>
<details class="info"><summary>Measuring from a photo</summary><div>
<p>Open <b>Measure from a photo</b> on Home, under On site. It gives bar spacing, lap lengths and other distances from a photo that has something of known size in it. It works without a signal.</p>
<ol><li>Print the <a href="https://fabianhotshotslewis-jpg.github.io/Girder-Engineering/card/GIRDER-marker-card.pdf" target="_blank" rel="noopener">marker card</a> at 100% (actual size). Measure the black square with a ruler. If it is not 140 mm, enter its real size on the screen.</li>
<li>Lay the card flat on the bars, in the same layer as the ones you are measuring. Stand 1 to 1.5 m away, as square-on as you can, and use the normal 1× camera.</li>
<li>Take or choose the photo. GIRDER finds the card and outlines it in green. If it cannot, drag the four corners into place and tap <b>Corners are set</b>.</li>
<li>For <b>Bar spacing</b>, tap the middle of each bar in order, straight across. For <b>One distance</b>, tap one end, then the other. Drag a point to adjust it. Pinch to zoom.</li></ol>
<p>Each reading has a “give or take” figure. It allows for the photo, your taps and a small height difference between the card and the bars. It does not cover a card lying in the wrong layer, so check a few readings against your tape. A Letter sheet, an A4 sheet, another rectangle or one known length can be used in place of the card.</p>
</div></details>
<details class="info"><summary>Pre-pour rebar check</summary><div>
<p>Open <b>Pre-pour rebar check</b> on Home, under On site, and choose <b>New check</b>.</p>
<ol><li>Enter the school, what is being poured and its name.</li><li>Enter what the drawing says: bar sizes, spacing, number, laps and cover. Tick <b>Does not apply</b> for anything the element does not have. Set the allowances to match your specification.</li><li>For each item, type your tape reading or tap <b>Measure</b> to take it from a photo.</li><li>Go through the list under <b>Look over the work</b>. Mark each line OK, Problem or Does not apply, and add photos.</li></ol>
<p>A photo reading that is too close to the limit is marked <b>Too close: use the tape</b>. The result at the top is <b>Do not pour</b> if anything fails, <b>Not finished</b> while anything is open, and <b>Ready for the engineer to inspect</b> when everything agrees. The engineer gives approval to pour.</p>
<p><b>Share the result</b> sends the problems as text. <b>Print</b> makes a sheet with the photos (on the computer). Checks sync between devices; photos stay on the device that took them.</p>
</div></details>
<details class="info"><summary>Checking a structural drawing (PDF)</summary><div>
<p>Open <b>Drawing check</b> and tap <b>Upload a drawing</b>. Choose the structural drawing as a PDF, or a photo of it. GIRDER shows the drawing on the left and lists every footing, column, beam, lintel and slab it found on the right.</p>
<p><b>What GIRDER reads:</b> element marks such as F1, C1, B1, GB1, L1 and S1 with their sizes (1500 x 1500 x 300, 230x450, 12" x 12"), the bars (4-Y16, 3T20, 4#5, Y12@150, #4@12", R10@200 links), and from the general notes the concrete strength, the cover, the allowable soil bearing pressure and the design code. The soil bearing pressure and design code it finds are put into the building details.</p>
<p><b>Building details:</b> open the Building bar above the drawing and describe the building (use, storeys, roof, column spacing). The loads on each element are worked out from these.</p>
<p><b>The results:</b> each element shows <b>PASS</b>, <b>FAIL</b> with the reason, or <b>CHECK</b> when something it needs is not on the drawing — usually the span of a beam or slab, which is on the plans rather than in the schedule. Tap <b>Details and edit</b> to enter it; the boxes still needing a value are outlined in orange, and boxes marked "from drawing" were read from the drawing. <b>Show on drawing</b> highlights the line the element was read from. A failed element also shows what would work.</p>
<p><b>Scanned drawings and photos</b> have no text in them. Tap <b>Read a scanned drawing</b> to read them with text recognition; this needs an internet connection and takes a minute or two a page. Check what it finds against the drawing.</p>
<p><b>Anything missed:</b> open <b>Text on the drawing</b>, search for the mark, and tap <b>+ Check this</b> beside the line. Or tap <b>+ Add an element by hand</b> and type the sizes and bars while looking at the drawing.</p>
<p><b>Report</b> gives one page listing every element, what is drawn and the result, to print, save as PDF or share. Drawing checks sync between your devices with your projects; the drawing file itself stays on the device it was uploaded on, and you can attach the same file on another device to see it there.</p>
<p>The loads are estimated from the building details, not taken from the engineer's calculations. A FAIL is a reason to ask the design engineer to show how the element was designed, not proof of an error.</p>
</div></details>
<details class="info"><summary>Quick design and checking a drawing</summary><div>
<p><b>Quick design</b> designs a pad footing, column, beam, lintel or slab from a few plain facts. First open <b>Building</b> and say what the building is: its use (for example classrooms), number of storeys, sheet or concrete roof, column spacing, slab thickness, whether block walls sit on the beams, the soil bearing pressure and whether it is near the sea. GIRDER uses these to work out the load on the element.</p>
<p><b>Design it for me</b>: enter the sizes you have in mind. GIRDER designs the element to the chosen code. If the sizes do not work, it changes them and says why — for example a footing that is too thin for the column to sit on without punching through. You get what to build (size, bars and spacing, links, cover), the concrete strength, the concrete volume, the steel weight and the cement, sand and stone if it is mixed on site. <b>Save to a project</b> adds it to the project's calculation register; <b>Add to a materials estimate</b> adds the concrete to an estimate.</p>
<p><b>Check what is drawn</b>: enter the sizes and the reinforcement shown on the drawing, and the concrete strength and cover if they are given. GIRDER checks each part — bearing, bending, shear, punching, bar areas, spacings and fit — and says PASS or DOES NOT PASS, lists the problems, and shows what would work.</p>
<p>Loads come from typical values for the building described, and the soil bearing is an assumption unless it is from the soil report. A FAIL is a reason to ask the engineer how the element was designed; the engineer's drawings govern what is built.</p>
</div></details>
<details class="info"><summary>Site guide</summary><div>
<p>The <b>Site guide</b> explains structures in plain language, for project managers and site staff. It has three parts:</p>
<ul><li><b>Diagnose a crack</b>: choose where the crack is, tap the sketch that looks most like it, and say how wide it is and whether it is moving. Tick anything else you can see, such as sagging or rust. GIRDER gives the most likely cause, how serious it is (Cosmetic, Watch it, Act soon or Urgent), what to do now and what to ask the contractor. <b>Send to the engineer</b> shares the result by WhatsApp or email.</li>
<li><b>How things are designed</b>: how beams, slabs, columns, footings, block walls, lintels and roofs are designed, with rules of thumb and what to check on site. <b>Open the calculation</b> takes you to the matching GIRDER calculation for a project.</li>
<li><b>Site checks</b>: a tick list for a concrete pour — before, during and after.</li></ul>
<p>The guide helps you judge what you are looking at and when to call the engineer. The engineer's inspection and design always decide.</p>
</div></details>
<details class="info"><summary>Materials estimates</summary><div>
<p><b>Materials</b> works out how much material a job needs. Choose <b>New materials estimate</b>, give it a name and, if you like, link it to a project. Then choose <b>Add work</b> for each part of the job:</p>
<ul><li><b>Foundations</b>: strip foundation (trench, footing, blinding, foundation blocks and backfill), pad footings (pits, footings, column stubs and backfill), and general excavation and backfill.</li>
<li><b>Concrete</b>: any beam, column, slab or wall, with formwork if you want it, and floor slabs on the ground with marl fill, damp-proof membrane and mesh.</li>
<li><b>Walls and finishes</b>: block walls (blocks, mortar, core fill), render, roughcast and plaster (up to three coats, each with its own mix and thickness), floor screed, tiles and paint.</li>
<li><b>Roofs</b>: pitched roofs — gable, hip or lean-to — giving sheets, ridge caps, rafters, purlins, fascia, wall plate, screws, hurricane straps, nails and gutters; and flat concrete roofs with screed and waterproofing.</li></ul>
<p>Tap <b>Edit</b> on an item to change its sizes, mix ratios and allowances. Every item starts with typical values; change them to match the job and the drawings. The <b>Materials list</b> adds everything together. Cement is given in bags of the size you choose. Sand, stone and marl are in m³ with cubic yards underneath. Earthworks are listed separately: excavation, backfill and the soil to cart away.</p>
<p>Type a rate beside any material to cost it in J$. <b>Export for TALLYMARK</b> saves a spreadsheet you can import into a TALLYMARK bill with <b>Import GIRDER quantities</b>. <b>Send to a supplier</b> shares the list by WhatsApp or email, and <b>Print</b> prints the work measured and the materials list.</p>
<p>The mix quantities use the standard dry-volume method (1.54 for concrete, 1.33 for mortar) with cement at 1,440 kg/m³, so a cubic metre of 1:2:4 concrete takes about 317 kg of cement, 0.44 m³ of sand and 0.88 m³ of stone. Actual use depends on the materials and the workmanship.</p>
</div></details>
<details class="info"><summary>Getting started</summary><div>
<p>GIRDER prepares structural and site engineering calculations for construction projects. Each project has one design code, and every calculation in the project is done to that code.</p>
<ol><li>On <b>Projects</b>, choose <b>New project</b>.</li><li>Enter the project name, location and client. If the contract documents name a design code, choose it. If not, GIRDER picks the code from the location.</li><li>Open the project and choose the kind of calculation you need.</li><li>Fill in the inputs. Results update as you type.</li><li>Choose <b>Save to register</b> to give the calculation a reference number (for example B-001) and keep it.</li></ol>
</div></details>
<details class="info"><summary>The design code and why it is locked</summary><div>
<p>The governing code is shown at the top of every project. It is chosen in this order:</p>
<ol><li>The code named in the contract documents.</li><li>The code for the project's location. For Jamaica this is ACI 318 with ASCE 7, the route the National Building Code takes through the International Building Code.</li></ol>
<p>When the first calculation is saved, the code is locked. Load factors and material factors are calibrated to work together inside each code, so mixing codes in one design is not safe.</p>
<p>To change the code, open <b>Edit project</b> and pick a different code. The existing calculations are marked <b>Superseded</b> and stay in the register for the record.</p>
</div></details>
<details class="info"><summary>Entering loads</summary><div>
<p>Enter loads as characteristic (working) values. GIRDER applies the load factors of the project code and shows the combination it used. Self-weight of beams, slabs and footings is added for you.</p>
<p>Use an <b>Area loads</b> calculation to build up a floor or roof load from its layers and choose the live load for its use. Its results give the dead and live loads in kPa to enter on beams and slabs.</p>
<p>On a beam, <b>Floor / roof width carried</b> with the floor dead and live loads turns an area load into a line load on the beam.</p>
</div></details>
<details class="info"><summary>Beams and slabs</summary><div>
<p>Choose the support condition. For continuous spans GIRDER uses the moment coefficients that the code provides. Eurocode 2 has no coefficient table, so for continuous spans choose <b>From analysis</b> and enter the design moments and shear from your frame analysis.</p>
<p>GIRDER picks the number of bars for the bar size you choose and checks they fit in one layer. If they do not fit, choose a larger bar or a wider section.</p>
<p>Slabs are one-way, designed as a strip 1 metre wide, with main, top and distribution steel.</p>
</div></details>
<details class="info"><summary>Columns</summary><div>
<p>Enter the section, clear height, axial loads and the design moment from your analysis. GIRDER checks slenderness first. If the column is slender it tells you, because second-order design is outside this version.</p>
<p>The capacity check uses an interaction diagram for the section. The green or red dot on the diagram is the design load.</p>
</div></details>
<details class="info"><summary>Pad footings</summary><div>
<p>Enter the column size, the dead and live loads from the column and the allowable bearing pressure from the soil report. Leave the footing size blank and GIRDER sizes a square footing. Enter a size to check a footing you already have.</p>
<p>GIRDER checks bearing pressure, bending each way, beam shear and punching shear.</p>
</div></details>
<details class="info"><summary>Wind and seismic</summary><div>
<p>Wind and seismic calculations are available for projects on ACI 318 / ASCE 7. For wind, enter the basic wind speed from the code's wind map for the site and the external pressure coefficients (GCp) for each zone. For seismic, enter SDS and SD1 for the site, choose the lateral system and list each level with its height and weight.</p>
</div></details>
<details class="info"><summary>Laps, anchorage and bar schedules</summary><div>
<p><b>Laps and anchorage</b> gives the tension anchorage length and lap length for a bar size to the project code. Choose whether the bars are top bars and whether more than half the bars are lapped at the same place.</p>
<p><b>Bar schedule</b> lists the bars for a member or a whole block. For each bar mark enter the member, the size, the number of members, the bars in each member, the shape and the dimensions A, B and C in mm. Closed links take A and B as the outside sizes. GIRDER totals the weight by bar size, adds the allowance you set for laps and waste, and exports the schedule to a spreadsheet (CSV).</p>
</div></details>
<details class="info"><summary>Block walls</summary><div>
<p>For projects on ACI 318 / ASCE 7. Enter the wall height between supports, the block, the vertical bars in grouted cells, the wind pressure on the wall from the wind calculation and the load on top. GIRDER checks bending with the P-delta effect, the axial stress and the deflection under service wind.</p>
<p>Design concrete lintels with the <b>Beam</b> calculation.</p>
</div></details>
<details class="info"><summary>Timber roofs, uplift and straps</summary><div>
<p>For projects on ACI 318 / ASCE 7. <b>Timber roof member</b> checks a rafter or purlin for roof live load and for wind in both directions. Pick a Southern Pine size, or choose <b>Other</b> and enter the size and design values for the timber supplied. Under uplift the bottom edge of the member is in compression, so enter how far apart it is held by ceiling joists, bridging or purlins.</p>
<p><b>Roof uplift and straps</b> works out the net uplift at each rafter or truss support and how many straps are needed. Enter the uplift pressure from the wind calculation, the roof layout and the strap's allowable load from the manufacturer. The uplift has to be carried all the way down to the foundation.</p>
</div></details>
<details class="info"><summary>Drainage</summary><div>
<p><b>Gutters and downpipes</b> takes the roof plan area and the rainfall intensity, then checks the gutter and the downpipes. Downpipe sizes use the plumbing code table on ACI 318 / ASCE 7 projects.</p>
<p><b>Site runoff and drains</b> adds up the runoff from each surface in the catchment and checks a pipe or open channel for capacity, silting and scour.</p>
</div></details>
<details class="info"><summary>Steel</summary><div>
<p>For projects on ACI 318 / ASCE 7, steel is designed to AISC 360-16. Pick a W-section from the list, or choose <b>Other I-section</b> and enter its plate sizes.</p>
<p><b>Steel beam</b> checks bending, shear and deflection. Enter the unbraced length of the compression flange: blank uses the full span, and 0 means a deck holds the flange all along.</p>
<p><b>Steel column</b> checks buckling and, if you enter a moment, the combined axial and bending check.</p>
<p><b>Bolts and welds</b> checks a bolt group in shear with bearing at the holes, or a fillet weld, for the factored load.</p>
</div></details>
<details class="info"><summary>Site and earthworks</summary><div>
<p><b>Levelling</b> reduces a level book. Put each reading on its own row in the BS, IS or FS column; at a change point put the foresight and the new backsight on the same row. Enter the closing benchmark's known level to check the misclosure.</p>
<p><b>Cut and fill</b> takes a grid of existing ground levels, one grid row per line, and the formation level. It gives the topsoil, cut and fill volumes, and the surplus to cart away or fill to import after bulking and shrinkage.</p>
<p><b>Setting out</b> gives the bearing, the angle to turn from the backsight and the distance from the instrument to each point.</p>
<p><b>Soil bearing capacity</b> works out the bearing capacity from the soil strength in the site investigation. The soil report's allowable pressure governs the design.</p>
</div></details>
<details class="info"><summary>Temporary works</summary><div>
<p><b>Formwork pressure</b> gives the design pressure of fresh concrete on wall and column forms and checks the ties. Self-compacting concrete, or concrete pumped in from the bottom, is designed for the full liquid head.</p>
<p><b>Props under a pour</b> gives the load on each prop and checks it against the supplier's safe working load at the height used.</p>
<p><b>Scaffold leg load</b> gives the load at the foot of a standard and checks the ground under the sole board. The scaffold supplier or designer remains responsible for ties and bracing.</p>
</div></details>
<details class="info"><summary>Assessment and repair</summary><div>
<p><b>Existing beam check</b> works out what an existing beam can carry from what was found on site: the bars, the links, the concrete strength and any loss of bar section from corrosion. It compares that with the load on the beam now.</p>
<p><b>Condition survey</b> logs each defect with its location, material, type, width and whether it is moving. GIRDER rates each one and gives the usual repair method. Urgent items need making safe and an engineer's assessment before other work.</p>
</div></details>
<details class="info"><summary>Results, checks and printing</summary><div>
<p>Every result shows the formula used, the value and the clause of the code. Green rows pass and red rows do not; a note under a red row says what to change.</p>
<p>Choose <b>Print calc sheet</b> to print the calculation with the project details, inputs, steps and sign-off block. Use your printer's <b>Save as PDF</b> option to keep a PDF copy.</p>
</div></details>
<details class="info"><summary>Compare codes</summary><div>
<p>From a saved beam, slab, column, footing, area load, lap or existing beam calculation, choose <b>Compare codes</b> to run the same element through the other codes. The comparison is for information only. It is not saved and it is not the design.</p>
</div></details>
<details class="info"><summary>Sign-off and the register</summary><div>
<p>Each calculation moves through <b>Draft</b>, <b>Checked</b> and <b>Signed off</b>. Enter who checked it, and the registered engineer and registration number for sign-off. A signed-off calculation is locked; set it back to Draft to change it. A calculation that does not pass all checks cannot be signed off.</p>
<p>The <b>Calculation register</b> lists every calculation in the project. Filter it, print it, or export it to a spreadsheet (CSV).</p>
<p>GIRDER is a calculation aid. Final designs must be signed off by a registered engineer.</p>
</div></details>
<details class="info"><summary>Sending results to your other apps</summary><div>
<p>On a project's overview, <b>Export summary</b> saves a file listing every current calculation with its result, status and sign-off. In PROMETHEUS, open the project's <b>Engineering</b> tab and click <b>Import from GIRDER</b> to bring it in.</p>
<p><b>Export quantities</b> saves a spreadsheet (CSV) of the reinforcement by bar size from the bar schedules and the earthworks volumes from cut and fill. In the TALLYMARK bill, click <b>Import GIRDER quantities</b> and choose the file; the quantities go into an <b>Engineering quantities</b> section ready to price. TALLYMARK also accepts the summary file.</p>
</div></details>
<details class="info"><summary>Engineering calculator</summary><div>
<p>Open <b>Calculator</b> in the top bar from anywhere in GIRDER. Its tabs are:</p>
<ul><li><b>Calculator</b>: a scientific calculator. Use the keys or type, for example <i>0.85*27.6*230*450/1000</i>, and press Enter or =. It has sin, cos and tan in degrees (or radians with RAD), square root, powers (^), π, % and <b>ans</b> for the last answer. Tap a line in History to use it again.</li>
<li><b>Units</b>: choose what you are converting (length, width, thickness, depth, height, diameter, span, spacing, cover, area, volume, weight, force, pressure and stress, moment, line load, unit weight, flow, speed or temperature), type the value and pick the unit to convert <b>From</b> and <b>To</b>. For <b>Area</b> and <b>Volume</b>, choose <b>Work it out from sizes</b> and type the length, width and (for volume) the thickness or depth, each in its own unit, then pick the unit for the answer; choose <b>I already have the area</b> to convert an area you know. <b>⇅ Swap</b> turns it round. <b>Show it in the other units</b> lists the same value in every other unit.</li>
<li><b>Imperial ↔ metric</b>: a reference table of common conversions — basic factors both ways, inch fractions to mm, feet to metres, metres to feet and inches, square feet, cubic yards, concrete strength in psi and MPa, US and metric bar sizes, lumber nominal and actual sizes, blocks, plywood, sheet gauges, cement bags, pipe sizes, loads, bearing pressures and wind speeds. Type in the search box to find a line quickly.</li>
<li><b>Rebar</b>: choose what the steel is going into — beam, lintel, ring beam, column, slab, pad footing, strip footing or block wall — and enter its sizes, cover and bars (number or spacing, sizes and links). GIRDER lists every bar mark with the number of bars, cutting length (with L-ends, bent-up ends, hooks and laps), total length and weight, totals the steel by bar size with the number of stock bars to order, and gives the concrete volume. <b>Add to a project's bar schedule</b> puts the bars into a bar schedule in a project.</li>
<li><b>Concrete</b>: volume of slabs, beams, footings, round columns and stair flights with a waste allowance, and an approximate cement, sand and stone estimate for site-mixed concrete.</li>
<li><b>Blocks</b>: wall area after openings, blocks per m², blocks to order, and approximate mortar and core-fill grout.</li>
<li><b>Roof &amp; slopes</b>: rise, rafter length, roof plan and sheeting areas from the span and pitch, and a converter between degrees, %, 1 in N and rise in 12, with the fall over a distance.</li>
<li><b>Shapes</b>: areas, perimeters and volumes of common shapes.</li></ul>
<p>Any box that takes a number also takes a sum, such as 0.9*2.1. The calculator remembers what you last entered on each tab.</p>
</div></details>
<details class="info"><summary>Sync between your phone and computer</summary><div>
<ol><li>On the device that has your projects, open <b>Settings → Cloud sync</b> and choose <b>Turn on sync</b>. A sync code appears, such as K7QM-3XPA.</li>
<li>On the other device, open <b>Settings → Cloud sync</b>, type the code under <b>Connect with a code</b> and choose <b>Connect</b>. On a new install you can enter the code on the first screen instead.</li></ol>
<p>From then on, changes are sent a few seconds after you make them, and each device checks for changes from the others when it opens, every minute while it is open, and when the signal comes back. The cloud badge at the top shows when the last sync happened.</p>
<p>Each device keeps its own full copy, so GIRDER works without a signal. Projects from all devices are combined; if the same calculation is changed on two devices, the most recent change is kept. A deleted project or calculation is removed on every device.</p>
<p>Keep the code private: anyone with it can see and change your projects. <b>Stop syncing on this device</b> keeps the projects on that device and stops it syncing.</p>
</div></details>
<details class="info"><summary>Backups and updates</summary><div>
<p>Projects are kept on the device you use. Choose <b>Export backup</b> in Settings to save a backup file, and <b>Import backup</b> to restore one. In the Windows app you can choose a folder, for example inside Google Drive, for automatic dated backups.</p>
<p>The Windows app checks for a new version when it opens and every 30 minutes, then asks you to reload. Your projects stay as they are when the app updates.</p>
</div></details>`;

/*CALCULATOR*/
/*GUIDE*/
/*MATERIALS*/
/*QUICK*/
// ---------------------------------------------------------------- start
load();
render();
setTimeout(() => syncNow(), 800);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
