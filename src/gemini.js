// ---------------------------------------------------------------- GEMINI ANSWERS
// The person's own Gemini API key (kept on this device only) answers questions in plain
// language, using GIRDER's library, their own documents and, if allowed, a Google search.
const GKEY = 'girder.gemini';
function gemCfg() { try { return Object.assign({ key: '', model: '', auto: true, web: true }, JSON.parse(localStorage.getItem(GKEY)) || {}); } catch (e) { return { key: '', model: '', auto: true, web: true }; } }
function gemSet(o) { const c = Object.assign(gemCfg(), o); try { localStorage.setItem(GKEY, JSON.stringify(c)); } catch (e) { /* ignore */ } return c; }
const GAPI = 'https://generativelanguage.googleapis.com/v1beta/';
// pick the newest general "flash" model the key can use; names change every few months
async function gemModel(force) {
  const c = gemCfg(); if (c.model && !force) return c.model;
  const r = await fetch(GAPI + 'models?pageSize=200', { headers: { 'x-goog-api-key': c.key } });
  if (!r.ok) throw new Error(r.status === 400 || r.status === 403 ? 'The key was not accepted' : 'Gemini ' + r.status);
  const ms = ((await r.json()).models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace('models/', ''));
  const ok = (n) => /flash/.test(n) && !/lite|tts|image|audio|live|embed|preview|exp|thinking|robot|vision/.test(n);
  const ver = (n) => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? +m[1] : 0; };
  // newest flash first, then older flash, then flash-lite: newer models often have no free allowance
  const order = ms.filter(ok).sort((a, b) => ver(b) - ver(a) || a.length - b.length)
    .concat(ms.filter((n) => /flash/.test(n) && /lite/.test(n) && !/tts|image|audio|live/.test(n)).sort((a, b) => ver(b) - ver(a)));
  const pick = order[0] || ms.find((n) => /flash/.test(n)) || ms[0];
  if (!pick) throw new Error('No Gemini model is available to this key');
  gemSet({ model: pick, cands: order.length ? order : [pick], noFree: [] }); return pick;
}
const GEM_SYS = 'You are GIRDER\'s construction assistant for a project manager on government school repair and construction projects in Jamaica. ' +
  'Answer in plain, practical language for site use: lead with the direct answer, then the key conditions or numbers, in short paragraphs or a short list. Give metric with imperial in brackets where useful. ' +
  'Base the answer on the GIRDER library and the user\'s own documents supplied below when they cover the question, and say which one you used (by its title, and page for the user\'s documents). ' +
  'Where you use general knowledge or the web instead, say so. Where something is a rule of thumb, say that the drawings, specification and engineer govern. Flag safety risks plainly. ' +
  'Never invent clause numbers, code values or figures; if you are not sure, say so. Keep it under about 250 words unless asked for more.';
async function gemContext(q) {
  const parts = [];
  const res = hubSearch(q).filter((r) => r.href.startsWith('#/ref/')).slice(0, 4);
  for (const r of res) { const R = REF.find((x) => '#/ref/' + x[0] === r.href); if (R) parts.push('GIRDER library — "' + R[2] + '" (' + R[1] + '):\n' + strip(R[4]).slice(0, 2200)); }
  try { const lib = (await libSearch(q)).slice(0, 3); for (const x of lib) parts.push('User\'s document — "' + x.d.name + '", page ' + x.page + ':\n' + x.txt.slice(0, 2500)); } catch (e) { /* no library */ }
  return { text: parts.join('\n\n---\n\n'), refs: res };
}
async function gemAsk(history, ctx) {
  const c = gemCfg(); let model = await gemModel();
  const contents = history.map((m, i) => ({ role: m.role, parts: [{ text: i === 0 && ctx ? 'Reference material:\n\n' + ctx + '\n\n=====\nQuestion: ' + m.text : m.text }] }));
  const call = async (web) => {
    const body = { systemInstruction: { parts: [{ text: GEM_SYS }] }, contents, generationConfig: { temperature: 0.3, maxOutputTokens: 1200 } };
    if (web) body.tools = [{ google_search: {} }];
    const r = await fetch(GAPI + 'models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error((j.error && j.error.message) || 'Gemini ' + r.status); e.status = r.status; throw e; }
    const cand = (j.candidates || [])[0] || {}, text = ((cand.content || {}).parts || []).map((p) => p.text || '').join('').trim();
    const web2 = (((cand.groundingMetadata || {}).groundingChunks) || []).map((g) => g.web).filter(Boolean);
    if (!text) throw new Error(cand.finishReason === 'SAFETY' ? 'Gemini would not answer that' : 'Gemini gave no answer — try asking another way');
    return { text, web: web2 };
  };
  const tryModel = async () => {
    try { return await call(c.web); }
    catch (e) {
      if (c.web && e.status === 400) return call(false); // model without search: answer without it
      if (c.web && e.status === 429 && /search|grounding/i.test(e.message)) return call(false); // search allowance used: answer without it
      throw e;
    }
  };
  // if this model has no free allowance (429) or is retired (404), move on to the next one the key can use
  for (let i = 0; i < 6; i++) {
    try { const a = await tryModel(); if (gemCfg().model !== model) gemSet({ model }); return a; }
    catch (e) {
      if (e.status !== 429 && e.status !== 404) throw e;
      const cf = gemCfg(), bad = (cf.noFree || []).concat(model), next = (cf.cands || []).find((m) => !bad.includes(m));
      gemSet({ noFree: bad });
      if (!next) { e.message = 'Google says: ' + e.message; throw e; }
      model = next; gemSet({ model: next });
    }
  }
  throw new Error('No Gemini model would answer');
}
function gemMd(t) { // small markdown → html
  const lines = esc(t).split('\n'); let h = '', list = '';
  const inl = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const close = () => { if (list) { h += '</' + list + '>'; list = ''; } };
  for (const l of lines) {
    let m;
    if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); h += '<ul>'; list = 'ul'; } h += '<li>' + inl(m[1]) + '</li>'; continue; }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); h += '<ol>'; list = 'ol'; } h += '<li>' + inl(m[1]) + '</li>'; continue; }
    close();
    if ((m = l.match(/^#{1,4}\s+(.*)/))) { h += '<h3>' + inl(m[1]) + '</h3>'; continue; }
    if (l.trim()) h += '<p>' + inl(l) + '</p>';
  }
  close(); return h;
}
function gemAnswerInto(sel, q, auto) {
  const box = $(sel); if (!box) return;
  const c = gemCfg();
  if (!c.key) { box.innerHTML = '<div class="card gem"><b>✨ Answers from Gemini</b><p class="muted" style="margin:6px 0">Add your Gemini key in Settings to get a written answer to questions like this one, drawn from GIRDER\'s library, your own documents and the web.</p><a class="btn light sm" href="#/settings">Set up Gemini</a></div>'; return; }
  const hist = [{ role: 'user', text: q }];
  let ctxText = '', refs = [];
  const paint = (body, busy) => {
    if (!$(sel)) return;
    $(sel).innerHTML = '<div class="card gem"><div class="row" style="justify-content:space-between"><b>✨ Answer from Gemini</b><span class="muted" style="font-size:12px">' + esc(gemCfg().model || '') + '</span></div>' + body +
      (busy ? '' : '<form id="gemf" class="row" style="margin-top:10px;flex-wrap:nowrap"><input id="gemq" placeholder="Ask a follow-up question" style="flex:1;min-width:0"><button class="btn sm">Ask</button></form>') + '</div>';
    const f = $('#gemf'); if (f) f.onsubmit = (e) => { e.preventDefault(); const t = $('#gemq').value.trim(); if (!t) return; hist.push({ role: 'user', text: t }); run(); };
  };
  const convo = () => hist.map((m, i) => i === 0 ? '' : m.role === 'user' ? '<div class="gemq">' + esc(m.text) + '</div>' : '<div class="gemans">' + gemMd(m.text) + '</div>').join('');
  const run = async () => {
    paint((hist.length > 1 ? '<div class="gemans">' + gemMd(hist[1].text) + '</div>' + convo().replace(/^<div class="gemans">[\s\S]*?<\/div>/, '') : '') + '<p class="muted">Thinking…</p>', true);
    try {
      if (!ctxText && hist.length === 1) { const g = await gemContext(q); ctxText = g.text; refs = g.refs; }
      const a = await gemAsk(hist, ctxText);
      hist.push({ role: 'model', text: a.text });
      const src = (a.web || []).slice(0, 5);
      paint('<div class="gemans">' + gemMd(hist[1].text) + '</div>' + hist.slice(2).map((m) => m.role === 'user' ? '<div class="gemq">' + esc(m.text) + '</div>' : '<div class="gemans">' + gemMd(m.text) + '</div>').join('') +
        (src.length ? '<div class="gemsrc">Web sources: ' + src.map((w) => '<a target="_blank" rel="noopener" href="' + esc(w.uri) + '">' + esc(w.title || 'link') + '</a>').join(' · ') + '</div>' : '') +
        '<p class="muted" style="font-size:12px;margin:8px 0 0">Written by AI from GIRDER\'s library, your documents' + (gemCfg().web ? ' and the web' : '') + '. It can be wrong — check anything important against the drawings, specification and engineer.</p>');
    } catch (e) {
      hist.length = hist[hist.length - 1].role === 'user' && hist.length > 1 ? hist.length - 1 : hist.length;
      const msg = !navigator.onLine ? 'Gemini needs an internet connection.' : /quota|429|exhausted|rate/i.test(e.message) ? 'Google refused the request because of a usage limit. If it says "limit: 0", none of the models on this key has a free allowance (check the key\'s project in Google AI Studio). Otherwise wait a minute and try again.\n\n' + e.message.slice(0, 400) : e.message;
      paint('<p style="color:#B91C1C;white-space:pre-wrap">' + esc(msg) + '</p>' + (hist.length === 1 ? '<button class="btn light sm" id="gemretry">Try again</button>' : ''), false);
      const rb = $('#gemretry'); if (rb) rb.onclick = run;
    }
  };
  if (auto) run();
  else { box.innerHTML = '<div class="card gem"><b>✨ Answer from Gemini</b><p class="muted" style="margin:6px 0">Get a written answer drawn from GIRDER\'s library, your documents' + (c.web ? ' and the web' : '') + '.</p><button class="btn sm" id="gemgo">Ask Gemini</button></div>'; $('#gemgo').onclick = run; }
}
const looksLikeQuestion = (q) => /\?\s*$/.test(q) || /^(how|what|when|why|which|where|who|can|could|should|is|are|do|does|will|would|must)\b/i.test(q.trim()) || words(q).length >= 5;
function gemSettingsHtml() {
  const c = gemCfg();
  return '<div class="card"><h2>✨ Gemini answers</h2><p class="muted">Use your own Gemini key to get written answers in Search. The key stays on this device.</p>' +
    '<label class="f"><span>Gemini API key</span><input id="gkey" type="password" autocomplete="off" value="' + esc(c.key) + '" placeholder="Paste the key from Google AI Studio"></label>' +
    '<label class="row" style="gap:8px;cursor:pointer;margin:6px 0"><input type="checkbox" id="gauto"' + (c.auto ? ' checked' : '') + '> Answer questions automatically</label>' +
    '<label class="row" style="gap:8px;cursor:pointer;margin:6px 0"><input type="checkbox" id="gweb"' + (c.web ? ' checked' : '') + '> Let Gemini search the web too</label>' +
    '<div class="row"><button class="btn" id="gsave">Save and test</button>' + (c.key ? '<button class="btn light" id="gclear">Remove key</button>' : '') + '</div><div id="gstat" class="muted" style="margin-top:6px">' + (c.model ? 'Using ' + esc(c.model) : '') + '</div>' +
    info('How to get a key', '<ol><li>On your phone or computer, open <b>aistudio.google.com</b> and sign in with your Google account.</li><li>Tap <b>Get API key</b>, then <b>Create API key</b>.</li><li>Copy the key, paste it above and tap <b>Save and test</b>.</li></ol><p>The free allowance is plenty for site questions. Google may use what you send on the free tier to improve its services, so do not paste confidential contract figures into questions.</p>') + '</div>';
}
function bindGemSettings() {
  if (!$('#gsave')) return;
  $('#gsave').onclick = async () => {
    const key = $('#gkey').value.trim(); gemSet({ key, model: '', auto: $('#gauto').checked, web: $('#gweb').checked });
    if (!key) { $('#gstat').textContent = 'No key saved.'; return; }
    $('#gstat').textContent = 'Testing…';
    try { await gemModel(true); $('#gstat').textContent = 'Key accepted — checking which model answers…'; await gemAsk([{ role: 'user', text: 'Reply with the single word OK.' }], ''); $('#gstat').textContent = '✔ Working — using ' + gemCfg().model; toast('Gemini is set up'); }
    catch (e) { $('#gstat').textContent = '✘ ' + (navigator.onLine ? e.message : 'No internet connection'); }
  };
  $('#gauto').onchange = () => gemSet({ auto: $('#gauto').checked });
  $('#gweb').onchange = () => gemSet({ web: $('#gweb').checked });
  if ($('#gclear')) $('#gclear').onclick = () => { gemSet({ key: '', model: '' }); viewSettings(); };
}
