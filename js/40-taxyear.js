/* BMPropertyOS 0.55.0: the tax year workspace. For one owner and tax year: the seven steps from the bank lines to the
   accountant pack (Steps tab), and the return laid out in the order of HMRC's online Self Assessment (Return tab), one
   section at a time with a menu down the side, each figure ready to copy, and a tick for each section checked.
   Server side: bmpos/taxreturn.py. Nothing is sent to HMRC. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'sa100'), 0, ['taxyear', 'Tax year workspace']);
NAV_ICON.taxyear = '▥';
const TY = { year: null, person: null, tab: 'steps', sec: 'tailor' };
const TY_STATE = { done: ['Done', 'ok'], todo: ['To do', 'bad'], warn: ['Check', 'warn'], info: ['Not started', ''] };

function tyPounds(b) {
  if (b.text != null) return esc(b.text);
  if (b.pounds == null) return '<span class="muted">Unknown</span>';
  return (b.count ? '' : '£') + Number(b.pounds).toLocaleString('en-GB');
}

SCREEN_FN.taxyear = async main => {
  const qs = [];
  if (TY.year) qs.push('year=' + encodeURIComponent(TY.year));
  if (TY.person) qs.push('person=' + TY.person);
  const d = await api('GET', 'taxyear' + (qs.length ? '?' + qs.join('&') : ''));
  TY.year = d.year; TY.person = d.person_id;
  const years = d.tax_years.includes(d.year) ? d.tax_years : d.tax_years.concat([d.year]);
  let h = '<div class="hero"><div><div class="sub">From the bank lines to the return, step by step</div><h1>Tax year workspace</h1></div>' +
    '<div class="row">' + (d.people.length ? '<label>Owner <select id="tyP">' + d.people.map(p => '<option value="' + p.id + '"' + (p.id === d.person_id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    '<label>Tax year <select id="tyY">' + years.map(y => '<option' + (y === d.year ? ' selected' : '') + '>' + esc(y) + '</option>').join('') + '</select></label></div></div>';
  if (!d.people.length) { main.innerHTML = h + '<p>Add an owner on Owners and tax first.</p>'; return tyWire(main, d); }
  const w = d.work, r = d.ret;
  h += '<div class="tabs"><a data-tytab="steps" class="' + (TY.tab === 'steps' ? 'on' : '') + '">Steps <span class="count">' + w.done + ' of ' + w.of + '</span></a>' +
    '<a data-tytab="return" class="' + (TY.tab === 'return' ? 'on' : '') + '">The return, in HMRC\'s order <span class="count">' + r.counts.checked + ' of ' + r.counts.sections + ' checked</span></a></div>';
  h += TY.tab === 'return' ? tyReturn(d) : tySteps(d);
  main.innerHTML = h;
  tyWire(main, d);
};

function tySteps(d) {
  const w = d.work;
  const pct = Math.round(100 * w.done / w.of);
  return '<div class="card"><div class="row between"><h3>' + esc(w.person) + ', ' + esc(w.tax_year) + '</h3>' + pill(w.done + ' of ' + w.of + ' steps done', w.done === w.of ? 'ok' : '') + '</div>' +
    '<div class="tybar" aria-label="Progress"><span style="width:' + pct + '%"></span></div>' +
    '<ol class="tysteps">' + w.steps.map(s => {
      const st = TY_STATE[s.state] || ['', ''];
      const go = s.tab ? '<button data-tygo-tab="' + esc(s.tab) + '">Open</button>' : s.go && SCREEN_FN[s.go] ? '<button data-go="' + esc(s.go) + '"' + (w.next === s.key ? ' class="primary"' : '') + '>Go there</button>' : '';
      return '<li class="tystep ' + esc(s.state) + (w.next === s.key ? ' next' : '') + '"><div class="tyn">' + (s.state === 'done' ? '✓' : s.n) + '</div><div class="grow"><div class="row between"><b>' + esc(s.title) + '</b>' +
        pill(st[0], st[1]) + '</div><div class="muted small">' + esc(s.what) + '</div><div class="small">' + esc(s.detail) + '</div></div><div>' + go + '</div></li>';
    }).join('') + '</ol>' +
    '<p class="muted small">' + esc(w.not_sent) + '</p></div>' +
    '<div class="card"><h3>Dates for ' + esc(w.tax_year) + '</h3><div class="kv small">' + w.dates.map(x => '<div>' + ukDate(x.date) + '</div><div>' + esc(x.what) + '</div>').join('') + '</div></div>';
}

function tyReturn(d) {
  const r = d.ret;
  if (!r.sections.find(s => s.key === TY.sec)) TY.sec = 'tailor';
  const sec = r.sections.find(s => s.key === TY.sec);
  const menu = '<nav class="tymenu">' + r.sections.map((s, i) => '<a data-tysec="' + esc(s.key) + '" class="' + (s.key === TY.sec ? 'on' : '') + (s.applies ? '' : ' na') + '">' +
    '<span class="tyn">' + (s.checked ? '✓' : i + 1) + '</span><span>' + esc(s.title) + (s.applies ? '' : '<br><span class="muted small">Not needed this year</span>') + '</span></a>').join('') + '</nav>';
  let body = '<div class="row between"><h3>' + esc(sec.title) + '</h3><div>' + statusPill(sec.status === 'info' ? 'known' : sec.status) + ' ' +
    (sec.checked ? pill('Checked', 'ok') : '') + '</div></div><p class="muted">' + esc(sec.what) + '</p>';
  if (sec.questions.length) {
    body += '<table class="grid"><thead><tr><th>HMRC asks</th><th style="width:140px">Answer</th><th>Why</th></tr></thead><tbody>' +
      sec.questions.map(q => '<tr><td>' + esc(q.q) + '</td><td><b>' + esc(q.a) + '</b></td><td class="muted small">' + esc(q.why) + '</td></tr>').join('') + '</tbody></table>';
  }
  if (sec.boxes.length) {
    body += '<table class="grid"><thead><tr><th style="width:70px">Box</th><th>What HMRC calls it</th><th class="num">£ (whole pounds)</th><th class="noprint"></th></tr></thead><tbody>' +
      sec.boxes.map(b => '<tr' + (b.pounds || b.text ? '' : ' class="muted"') + '><td>' + esc(b.box) + '</td><td>' + (b.explain && b.box ? '<a data-tybox="' + esc(b.box) + '">' + esc(b.label) + '</a>' : esc(b.label)) + '</td>' +
        '<td class="num">' + tyPounds(b) + '</td><td class="noprint">' + (b.pounds != null && !b.count ? '<button class="small" data-tycopy="' + esc(String(b.pounds)) + '">Copy</button>' : '') + '</td></tr>').join('') + '</tbody></table>';
    if (sec.key === 'property') body += '<p class="muted small">Click a box to see every payment in it.</p>';
  } else if (!sec.questions.length && sec.key !== 'aoi' && sec.key !== 'calc') {
    body += '<p class="muted">Nothing to enter.</p>';
  }
  if (sec.key === 'savings' && isAdmin()) body += '<p class="small">Change the interest or dividends on <a data-go="sa100">Self Assessment figures</a>.</p>';
  if (sec.key === 'aoi') {
    body += '<textarea id="tyAoi" rows="6" style="width:100%"' + (isAdmin() ? '' : ' disabled') + '>' + esc(sec.text) + '</textarea>' +
      (sec.suggestions.length ? '<div class="small"><b>Suggested from the records</b><ul>' + sec.suggestions.map((s, i) => '<li>' + esc(s) + (isAdmin() ? ' <button class="small" data-tysug="' + i + '">Add</button>' : '') + '</li>').join('') + '</ul></div>' : '') +
      (isAdmin() ? '<div class="row"><button id="tyAoiSave" class="primary">Save the text</button><button data-tycopy-aoi="1">Copy</button></div>' : '');
  }
  if (sec.key === 'calc') {
    body += sec.summary.length ? '<div class="two"><div class="kv small">' + sec.summary.map(x => '<div>' + (x.bold ? '<b>' + esc(x.label) + '</b>' : esc(x.label)) + '</div><div>' + (x.bold ? '<b>' + esc(x.value) + '</b>' : esc(x.value)) + '</div>').join('') + '</div>' +
      '<div><div class="sub">To pay through Self Assessment</div><div class="big">' + esc(sec.total_due || '') + '</div><p class="small">' + esc(sec.poa_why) + '</p>' +
      '<p class="small">HMRC shows its own calculation before you submit. If it differs from this, look for a figure typed differently, then check with your accountant.</p></div></div>' : '';
  }
  if (sec.note) body += '<p class="muted small">' + esc(sec.note) + '</p>';
  const i = r.sections.indexOf(sec), next = r.sections.slice(i + 1).find(s => s.applies);
  body += '<div class="row noprint">' + (isAdmin() ? (sec.checked ? '<button id="tyUntick">Take the tick off</button><span class="muted small">' + esc(sec.tick_note) + '</span>'
    : '<button id="tyTick" class="primary">Mark this section checked</button>') : '') + (next ? '<button data-tysec="' + esc(next.key) + '">Next: ' + esc(next.title) + ' ›</button>' : '') + '</div>';
  return '<div class="card"><div class="row between"><h3>' + esc(r.person) + ', ' + esc(r.tax_year) + '</h3><div>' + pill('Prepared, not sent to HMRC', 'warn') + ' <button class="small noprint" id="tyPrint">Print</button></div></div>' +
    '<p class="small">' + esc(r.not_sent) + ' Online deadline: ' + esc(r.deadline) + '.</p></div>' +
    '<div class="tyret">' + menu + '<div class="card grow">' + body + '</div></div>' +
    '<div class="card"><h3>Notes</h3><ul class="small">' + r.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '<li>' + esc(r.forms_note) + '</li></ul></div>';
}

function tyWire(main, d) {
  const p = $('#tyP'), y = $('#tyY');
  if (p) p.onchange = () => { TY.person = +p.value; render(); };
  if (y) y.onchange = () => { TY.year = y.value; render(); };
  $$('[data-tytab]', main).forEach(a => { a.onclick = () => { TY.tab = a.dataset.tytab; render(); }; });
  $$('[data-tygo-tab]', main).forEach(a => { a.onclick = () => { TY.tab = a.dataset.tygoTab; render(); }; });
  $$('[data-tysec]', main).forEach(a => { a.onclick = () => { TY.tab = 'return'; TY.sec = a.dataset.tysec; render(); }; });
  $$('[data-go]', main).forEach(b => { b.onclick = () => { S.screen = b.dataset.go; render(); }; });
  $$('[data-tybox]', main).forEach(a => { a.onclick = () => boxDialog(d.person_id, d.year, a.dataset.tybox); });
  const copy = async text => { try { await navigator.clipboard.writeText(text); toast('Copied ' + text.slice(0, 40) + '. Paste it into HMRC\'s page.'); } catch (e) { toast('Could not copy: select it and copy by hand.', true); } };
  $$('[data-tycopy]', main).forEach(b => { b.onclick = () => copy(b.dataset.tycopy); });
  const pr = $('#tyPrint'); if (pr) pr.onclick = () => window.print();
  const sec = d.ret ? d.ret.sections.find(s => s.key === TY.sec) : null;     // 0.68.0: no owner yet, no return
  const t = $('#tyTick');
  if (t) t.onclick = async () => {
    const v = await ask('Mark "' + sec.title + '" checked', 'Tick it once every figure here agrees with your documents (or with what you typed into HMRC\'s page).',
      [{ name: 'reason', label: 'Note', value: 'Checked against the documents' }], 'Tick');
    if (!v) return;
    try { await api('POST', 'taxyear', { action: 'tick', person_id: d.person_id, tax_year: d.year, section: sec.key, reason: v.reason }); toast('Ticked. It is kept in the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
  const u = $('#tyUntick');
  if (u) u.onclick = async () => {
    const v = await ask('Take the tick off', '', [{ name: 'reason', label: 'Reason', required: true }], 'Take it off');
    if (!v) return;
    try { await api('POST', 'taxyear', { action: 'untick', tick_id: sec.tick_id, reason: v.reason }); render(); } catch (x) { toast(x.message, true); }
  };
  const ta = $('#tyAoi');
  $$('[data-tysug]', main).forEach(b => { b.onclick = () => { const s = sec.suggestions[+b.dataset.tysug]; ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + s; }; });
  const ca = $('[data-tycopy-aoi]', main); if (ca) ca.onclick = () => copy(ta.value);
  const sv = $('#tyAoiSave');
  if (sv) sv.onclick = async () => {
    const v = await ask('Save "Any other information"', '', [{ name: 'reason', label: 'Reason', required: true, value: 'Wording for the return' }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'year', person_id: d.person_id, tax_year: d.year, values: { other_info: ta.value }, reason: v.reason }); toast('Saved. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
}
