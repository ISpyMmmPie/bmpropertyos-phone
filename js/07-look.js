/* BMPropertyOS 0.7.0: the Estate Ledger-style layout. An Overview with tiles and "Coming up", one page per
   property with tabs, a Things to check page, and documents kept as links (for example to Google Drive).
   Every figure comes from the engine (bmpos/overview.py, bmpos/checks.py). Every add, change and archive is
   recorded and can be put back. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'properties') + 1, 0, ['checks', 'Things to check']);
SCREENS[SCREENS.findIndex(s => s[0] === 'home')][1] = 'Overview';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = d => d ? (+d.slice(8, 10)) + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : '';
const goTo = (screen, extra) => { S.screen = screen; if (extra) extra(); render(); };
const wireGo = el => $$('[data-go]', el).forEach(a => { a.onclick = e => { e.stopPropagation(); if (a.dataset.prop) { P.prop = +a.dataset.prop; P.tab = a.dataset.tab || 'overview'; P.tabNext = true; } goTo(a.dataset.go); }; });

function eventRow(e, showProp) {
  return '<div class="event ' + esc(e.level) + '"><div class="when"><b>' + (+e.date.slice(8, 10)) + '</b><span>' + MONTHS[+e.date.slice(5, 7) - 1] + ' ' + e.date.slice(2, 4) + '</span></div>' +
    '<div class="what"><div>' + esc(e.what) + '</div><div class="muted">' + (showProp ? esc(e.property) + ' · ' : '') + esc(e.kind) + ' · ' + esc(e.left_text) + '</div></div>' +
    '<a data-go="' + esc(e.go) + '">Open</a></div>';
}

function checkCard(f, showProp) {
  return '<div class="checkcard ' + (f.fine ? 'fine' : esc(f.level)) + '"><div class="row between"><span class="t">' + esc(f.title) + '</span>' +
    (f.fine ? pill('Fine as it is', 'ok') : pill(f.level === 'problem' ? 'Problem' : 'Warning', f.level === 'problem' ? 'bad' : 'warn')) + '</div>' +
    '<div class="d">' + (showProp && f.property ? '<b>' + esc(f.property) + '</b> · ' : '') + esc(f.detail) +
    (f.fine ? ' <i>Marked fine: ' + esc(f.fine.reason) + '</i>' : '') + '</div><div class="row">' +
    '<button data-go="' + esc(f.go) + '"' + (f.property_id ? ' data-prop="' + f.property_id + '" data-tab="' + ({ properties: 'overview', money: 'money', certs: 'certs', repairs: 'repairs', agents: 'statements', loans: 'mortgage' }[f.go] || 'overview') + '"' : '') + '>Go there</button>' +
    (isAdmin() && !f.fine ? '<button data-fine="' + esc(f.key) + '">Fine as it is</button>' : '') +
    (isAdmin() && f.fine ? '<button data-unfine="' + f.fine.id + '">Show it again</button>' : '') + '</div></div>';
}

function wireChecks(el) {
  wireGo(el);
  $$('[data-go][data-prop]', el).forEach(b => { b.onclick = () => { P.prop = +b.dataset.prop; P.tab = b.dataset.tab; P.tabNext = true; goTo('properties'); }; });
  $$('[data-fine]', el).forEach(b => {
    b.onclick = async () => {
      const v = await ask('Fine as it is', 'It stops showing as a problem. This is recorded in the History of changes and can be put back with "Show it again".', [{ name: 'reason', label: 'Why is it fine?', required: true }], 'Mark fine');
      if (!v) return;
      try { await api('POST', 'checks', { action: 'fine', key: b.dataset.fine, reason: v.reason }); toast('Marked fine. It can be put back.'); render(); } catch (x) { toast(x.message, true); }
    };
  });
  $$('[data-unfine]', el).forEach(b => {
    b.onclick = async () => {
      try { await rec('archive', 'check_ok', null, +b.dataset.unfine, 'show the check again'); toast('It shows again.'); render(); } catch (x) { toast(x.message, true); }
    };
  });
}

/* ---------------------------------------------------------------- Overview */
const homeBefore07 = SCREEN_FN.home;
SCREEN_FN.home = async main => {
  await loadP();
  if (!P.data.people.length || !P.data.properties.length) return homeBefore07(main);    // "Getting started" until there is something to show
  const [o, h] = await Promise.all([api('GET', 'overview?year=' + P.year), api('GET', 'home?year=' + P.year)]);
  const maxRoll = Math.max(1, ...o.by_property.map(b => Math.max(b.in_p, b.out_p, b.rent_month_p)));
  main.innerHTML = '<div class="hero"><div><div class="sub">Portfolio overview</div><h1>' + esc(S.state.business_name) + '</h1><div class="sub">' + esc(longDate(o.today)) + '</div></div>' + yearPicker(render) + '</div>' +
    (h.share_problems.length ? '<div class="card warnbox">' + h.share_problems.map(s => '<p><b>' + esc(s.name) + '</b>: owners\' shares add up to ' + esc(s.total) + '%, not 100%. Its figures are left out of the tax summary until fixed.</p>').join('') + '</div>' : '') +
    '<div class="tiles">' + o.tiles.map(t => '<div class="tile go ' + esc(t.level || '') + '" data-go="' + esc(t.go) + '"><div class="muted">' + esc(t.label) + '</div><div class="big">' + esc(t.value) + '</div><div class="note">' + esc(t.note || ' ') + '</div></div>').join('') + '</div>' +
    '<div class="cols"><div class="card"><div class="row between"><h3>Coming up</h3><span class="muted small">next ' + o.days + ' days, and anything overdue</span></div>' +
    (o.coming_up.length ? o.coming_up.map(e => eventRow(e, true)).join('') : '<p class="muted">Nothing dated in the next ' + o.days + ' days.</p>') + '</div>' +
    '<div class="card"><div class="row between"><h3>Things to check</h3><a data-go="checks">See all</a></div>' +       /* 0.83.0: the first few; the full list has its own screen */
    (o.checks.length ? o.checks.slice(0, 4).map(f => checkCard(f, true)).join('') : '<p class="muted">' + pill('All clear', 'ok') + ' Nothing to look at.</p>') + '</div></div>' +
    '<div class="card"><h3>By property, ' + esc(o.year) + '</h3><div class="bars">' + o.by_property.map(b =>
      '<div class="bar"><a data-go="properties" data-prop="' + b.id + '">' + esc(b.property) + '</a><div><div class="track" title="Money in"><div class="fill" style="width:' + Math.round(100 * b.in_p / maxRoll) + '%"></div></div>' +
      '<div class="track" style="margin-top:3px" title="Money out"><div class="fill" style="background:var(--accent);width:' + Math.round(100 * b.out_p / maxRoll) + '%"></div></div></div>' +
      '<div class="small">in ' + esc(b.money_in) + '<br>out ' + esc(b.money_out) + '</div></div>').join('') +
    '<p class="muted small">Rent a month (tenancies running today): ' + o.by_property.map(b => esc(b.property) + ' ' + esc(b.rent_month)).join(' · ') + '</p></div></div>' +
    '<div class="card"><h3>Tax ' + esc(P.year) + ' by owner</h3>' + grid('ownersHome', [
      { key: 'name', label: 'Owner', width: 160 }, { key: 'income', label: 'Their share of rent', width: 150, num: true },
      { key: 'taxable', label: 'Taxable property profit', width: 170, num: true },
      { key: 'est', label: 'Extra tax from property', width: 260, render: r => esc(r.estimate.text) + ' ' + statusPill(r.estimate.status) },
      { key: 'why', label: 'Note', width: 360, render: r => '<span class="muted">' + esc(r.estimate.status === 'known' ? '' : (r.estimate.why || '')) + '</span>' }], h.people) +
    '<p class="muted small" style="margin-top:8px">Details and the SA105 boxes: <a data-go="owners">Tax summary</a>.</p></div>';
  wireChecks(main);
  $$('.tile[data-go]', main).forEach(t => { t.onclick = () => goTo(t.dataset.go); });
};

/* ---------------------------------------------------------------- Things to check */
SCREEN_FN.checks = async main => {
  await loadP();
  const d = await api('GET', 'checks');
  const show = P.checkShow || 'open';
  const items = d.items.filter(f => show === 'all' ? true : show === 'fine' ? f.fine : !f.fine && (show === 'open' || f.level === show));
  main.innerHTML = '<div class="hero"><div><div class="sub">Your records, checked</div><h1>Things to check</h1></div><div class="sub">' +
    d.counts.problems + ' problem' + (d.counts.problems === 1 ? '' : 's') + ' · ' + d.counts.warnings + ' warning' + (d.counts.warnings === 1 ? '' : 's') + ' · ' + d.counts.fine + ' marked fine</div></div>' +
    '<p class="muted">Plain rules run over your records. Nothing is changed. Fix a problem where it lives ("Go there"), or mark it "Fine as it is" with a reason (recorded, and it can be put back).</p>' +
    '<div class="row" style="margin-bottom:12px">' + [['open', 'To look at'], ['problem', 'Problems'], ['warning', 'Warnings'], ['fine', 'Marked fine'], ['all', 'All']].map(x =>
      '<button data-show="' + x[0] + '"' + (show === x[0] ? ' class="primary"' : '') + '>' + x[1] + '</button>').join('') +
    '<input id="chkSearch" placeholder="Search…" style="max-width:260px"></div><div id="chkList">' +
    (items.length ? items.map(f => checkCard(f, true)).join('') : '<p class="muted">' + pill('All clear', 'ok') + ' Nothing here.</p>') + '</div>';
  $$('[data-show]', main).forEach(b => { b.onclick = () => { P.checkShow = b.dataset.show; render(); }; });
  $('#chkSearch').oninput = () => { const w = $('#chkSearch').value.toLowerCase(); $$('.checkcard', main).forEach(c => { c.hidden = w && !c.textContent.toLowerCase().includes(w); }); };
  wireChecks(main);
};

/* ---------------------------------------------------------------- one page per property, with tabs */
const TABS = [['overview', 'Overview'], ['owners', 'Details and owners'], ['tenancy', 'Tenancy'], ['money', 'Money'], ['mortgage', 'Mortgage'],
  ['certs', 'Certificates'], ['repairs', 'Repairs'], ['statements', 'Agent statements'], ['documents', 'Documents'], ['sale', 'Selling'], ['changes', 'Change log']];

async function propertyPage(main, id) {
  if (P.tabFor !== id) { if (!P.tabNext) P.tab = 'overview'; P.tabFor = id; }     // a property opens on its Overview unless sent to a tab
  P.tabNext = false;
  const d = await api('GET', 'property?id=' + id + '&year=' + P.year);
  const p = d.property, o = P.data.options, tab = P.tab || 'overview';
  const live = d.tenancies.find(t => t.live);
  const counts = { overview: d.checks.filter(f => !f.fine).length, tenancy: d.tenancies.length, mortgage: d.mortgages.length, certs: d.certs.length,
    repairs: d.jobs.filter(j => j.open).length, statements: d.statements.length, documents: d.documents.length, money: d.money.count };
  const bad = { overview: d.checks.some(f => !f.fine && f.level === 'problem'), certs: d.certs.some(c => c.state === 'overdue'), statements: d.statements.some(s => s.state === 'out') };
  main.innerHTML = '<p class="noprint"><a id="backProps">← All properties</a></p>' +
    '<div class="hero"><div><div class="sub">' + esc(p.ptype || 'Property') + ' · ' + esc(p.status) + '</div><h1>' + esc(p.ref || p.address) + '</h1><div class="sub">' + esc(p.address) + (p.postcode ? ', ' + esc(p.postcode) : '') + '</div></div>' +
    '<div class="sub">' + (live ? esc(live.tenants) + ' · ' + pounds(live.rent_p) + ' ' + esc(live.freq.toLowerCase()) : 'No tenancy running') + '<br>' + esc(p.owners) + '</div></div>' +
    '<div class="tabs">' + TABS.map(t => '<a data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + esc(t[1]) +
      (counts[t[0]] ? '<span class="count' + (bad[t[0]] ? ' bad' : '') + '">' + counts[t[0]] + '</span>' : '') + '</a>').join('') + '</div><div id="tabBody"></div>';
  $('#backProps').onclick = () => { P.prop = null; render(); };
  $$('.tabs a', main).forEach(a => { a.onclick = () => { P.tab = a.dataset.tab; render(); }; });
  const body = $('#tabBody');
  await (PTAB[tab] || PTAB.overview)(body, d, id, o);
  wireGo(body);
}

// 0.20.2: how a deposit is recorded, from checks.deposit_status. A deposit in the letting agent's own scheme account is not
// flagged: the agent keeps the reference. The note to ask for the certificate is optional.
function depositText(s) {
  if (!s) return '';
  if (s.state === 'recorded') return '· ' + esc(s.text);
  if (s.state === 'agent') return pill(s.text, 'ok') + '<div class="small muted">' + esc(s.note) + '</div>';
  return pill(s.text.toLowerCase(), 'bad');
}

const PTAB = {};
PTAB.overview = async (el, d, id) => {
  const p = d.property, live = d.tenancies.find(t => t.live), pos = live && live.position;
  const fact = (l, v) => '<div><span>' + esc(l) + '</span>' + (v || '<span class="muted">not recorded</span>') + '</div>';
  el.innerHTML = '<div class="cols"><div>' +
    '<div class="card"><h3>Key facts</h3><div class="facts">' + fact('Address', esc(p.address) + (p.postcode ? ', ' + esc(p.postcode) : '')) + fact('Type', esc(p.ptype || '')) +
    fact('Status', esc(p.status)) + fact('Owners', p.shares_ok ? esc(p.owners) : pill(p.owners, 'bad')) + fact('Bought', longDate(p.bought)) + fact('Price paid', pounds(p.price_p)) +
    fact('Tenant', live ? esc(live.tenants) : '') + fact('Rent', live ? pounds(live.rent_p) + ' ' + esc(live.freq.toLowerCase()) + (live.freq !== 'Monthly' ? ' (' + pounds(live.monthly_p) + ' a month)' : '') : '') +
    fact('Tenancy started', live ? longDate(live.start) : '') + fact('Deposit', live && live.deposit_p ? pounds(live.deposit_p) + ' ' + depositText(live.deposit_status) : '') +
    fact('Rent position today', pos ? (pos.balance_p > 0 ? pill(pos.balance, 'bad') : esc(pos.balance || 'up to date')) : '') + fact('Next rent due', pos ? longDate(pos.next_due) : '') +
    '</div></div>' +
    '<div class="card"><h3>Money ' + esc(d.year) + '</h3><div class="facts">' + fact('Money in', esc(d.money.money_in)) + fact('Money out', esc(d.money.money_out)) + fact('In less out', esc(d.money.net)) + fact('Entries', String(d.money.count)) + '</div></div>' +
    '<div class="card"><h3>Coming up</h3>' + (d.coming_up.length ? d.coming_up.map(e => eventRow(e, false)).join('') : '<p class="muted">Nothing dated in the next 120 days.</p>') + '</div></div>' +
    '<div><div class="card"><h3>Checks</h3>' + (d.checks.length ? d.checks.map(f => checkCard(f, false)).join('') : '<p>' + pill('All clear', 'ok') + '</p>') + '</div></div></div>';
  wireChecks(el);
};

PTAB.owners = async (el, d, id, o) => {
  const p = d.property, shares = P.data.shares.filter(s => s.property_id === id), ownerOpts = P.data.people.map(x => [x.id, x.name]);
  el.innerHTML = '<div class="card"><div class="row between"><h3>Details</h3>' + (isAdmin() ? '<button class="danger" id="archProp">Archive this property</button>' : '') + '</div>' + grid('propOne', [
    { key: 'ref', label: 'Short name', width: 120, edit: true }, { key: 'address', label: 'Address', width: 240, edit: true }, { key: 'postcode', label: 'Postcode', width: 90, edit: true },
    { key: 'nation', label: 'Nation', width: 110, edit: true, opts: o.nations }, { key: 'ptype', label: 'Type', width: 100, edit: true, opts: o.ptypes },
    { key: 'status', label: 'Status', width: 120, edit: true, opts: o.statuses }, { key: 'bought', label: 'Bought on', width: 110, edit: true, render: r => ukDate(r.bought) },
    { key: 'price', label: 'Price paid', width: 120, edit: true, num: true, raw: r => poundsRaw(r.price_p), render: r => pounds(r.price_p) },
    { key: 'notes', label: 'Notes', width: 260, edit: true }], [p], isAdmin() ? editRec('property', { price: 'price_p' }) : null) + '</div>' +
    '<div class="card"><div class="row between"><h3>Owners and shares</h3>' + (isAdmin() ? '<button id="addShare">Add an owner\'s share</button>' : '') + '</div>' +
    '<p class="muted">Each owner\'s share from a date. On any day the shares must add up to 100%. To change shares, add new rows from the date of the change.</p>' +
    grid('shareGrid', [
      { key: 'person_id', label: 'Owner', width: 180, edit: true, opts: ownerOpts, render: r => esc(personName(r.person_id)) },
      { key: 'pct', label: 'Share %', width: 90, edit: true, num: true }, { key: 'from_date', label: 'From', width: 110, edit: true, render: r => r.from_date === '1900-01-01' ? 'always' : ukDate(r.from_date) },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="share" data-id="' + r.id + '">Archive</button>' : '' }], shares, isAdmin() ? editRec('share') : null) + '</div>';
  setTimeout(() => $$('[data-arch]', el).forEach(b => { b.onclick = async () => { if (await archiveIt(b.dataset.arch, +b.dataset.id, 'this ' + b.dataset.arch)) render(); }; }), 0);
  const ar = $('#archProp');
  if (ar) ar.onclick = async () => { if (await archiveIt('property', id, p.ref || p.address)) { P.prop = null; render(); } };
  const as = $('#addShare');
  if (as) as.onclick = async () => {
    const v = await ask('Add an owner\'s share', 'For example 50 for half. Leave "From" empty if it has always been so.', [
      { name: 'person_id', label: 'Owner', type: 'select', opts: ownerOpts }, { name: 'pct', label: 'Share %', required: true }, { name: 'from_date', label: 'From (dd/mm/yyyy)', placeholder: 'always' }], 'Add');
    if (!v) return;
    if (!v.from_date.trim()) v.from_date = '1900-01-01';
    try { await rec('add', 'share', Object.assign({ property_id: id }, v)); toast('Share added.'); render(); } catch (x) { toast(x.message, true); }
  };
};

PTAB.tenancy = async (el, d, id, o) => {
  el.innerHTML = '<div class="card"><div class="row between"><h3>Tenancies</h3>' + (isAdmin() ? '<button id="addTen">Add a tenancy</button>' : '') + '</div>' +
    grid('tenGrid', [
      { key: 'tenants', label: 'Tenants', width: 180, edit: true }, { key: 'start', label: 'Start', width: 100, edit: true, render: r => ukDate(r.start) },
      { key: 'end', label: 'End', width: 100, edit: true, render: r => ukDate(r.end) || '<span class="muted">rolling</span>' },
      { key: 'rent', label: 'Rent', width: 100, edit: true, num: true, raw: r => poundsRaw(r.rent_p), render: r => pounds(r.rent_p) },
      { key: 'freq', label: 'Paid', width: 110, edit: true, opts: o.freqs }, { key: 'due_day', label: 'Due day', width: 80, edit: true, num: true },
      { key: 'deposit', label: 'Deposit', width: 100, edit: true, num: true, raw: r => poundsRaw(r.deposit_p), render: r => pounds(r.deposit_p) },
      { key: 'scheme', label: 'Deposit scheme', width: 120, edit: true, opts: o.schemes, render: r => r.deposit_p && !r.scheme ? pill('not recorded', 'warn') : esc(r.scheme || '') },
      { key: 'scheme_ref', label: 'Scheme ref.', width: 110, edit: true, render: r => r.deposit_status && r.deposit_status.state === 'agent' ? '<span class="muted">held by agent</span>' : esc(r.scheme_ref || '') },
      { key: 'deposit_held', label: 'Deposit held by', width: 130, edit: true, opts: o.deposit_held },
      { key: 'pos', label: 'Rent position today', width: 160, render: r => r.position ? (r.position.balance_p > 0 ? pill(r.position.balance, 'bad') : esc(r.position.balance || 'up to date')) : '' },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="tenancy" data-id="' + r.id + '">Archive</button>' : '' }],
      d.tenancies, isAdmin() ? editRec('tenancy', { rent: 'rent_p', deposit: 'deposit_p' }) : null) + '</div>';
  setTimeout(() => $$('[data-arch]', el).forEach(b => { b.onclick = async () => { if (await archiveIt('tenancy', +b.dataset.id, 'this tenancy')) render(); }; }), 0);
  const at = $('#addTen');
  if (at) at.onclick = async () => {
    const v = await ask('Add a tenancy', '', [
      { name: 'tenants', label: 'Tenants\' names', required: true }, { name: 'start', label: 'Start (dd/mm/yyyy)', required: true },
      { name: 'end', label: 'End (dd/mm/yyyy, empty if rolling)' }, { name: 'rent_p', label: 'Rent (£)', required: true },
      { name: 'freq', label: 'Paid', type: 'select', opts: o.freqs, value: 'Monthly' }, { name: 'due_day', label: 'Due day of the month (optional)' },
      { name: 'deposit_p', label: 'Deposit (£)' }, { name: 'scheme', label: 'Deposit scheme', type: 'select', opts: o.schemes }, { name: 'scheme_ref', label: 'Deposit reference' },
      { name: 'deposit_held', label: 'Deposit held by', type: 'select', opts: o.deposit_held }], 'Add');
    if (!v) return;
    try { await rec('add', 'tenancy', Object.assign({ property_id: id }, v)); toast('Tenancy added.'); render(); } catch (x) { toast(x.message, true); }
  };
};

PTAB.money = async (el, d, id) => {
  el.innerHTML = '<div class="row between"><div>' + yearPicker(render) + '</div><button id="toMoney">Open in Money in and out (to change entries)</button></div>' +
    '<div class="two" style="margin-top:12px"><div class="card"><h3>By category, ' + esc(d.year) + '</h3>' + grid('ppCats', [
      { key: 'label', label: 'Category', width: 260 }, { key: 'count', label: 'Entries', width: 70, num: true },
      { key: 'total', label: 'Total', width: 120, num: true, raw: r => r.total_p, render: r => (r.kind === 'in' ? '<span class="in">' : '') + esc(r.total) + (r.kind === 'in' ? '</span>' : '') }], d.money.categories) +
    '<p style="margin-top:8px">In ' + esc(d.money.money_in) + ' · Out ' + esc(d.money.money_out) + ' · In less out ' + esc(d.money.net) + '</p></div>' +
    '<div class="card"><h3>Latest entries</h3>' + grid('ppMoney', [
      { key: 'date', label: 'Date', width: 100, render: r => ukDate(r.date) }, { key: 'cat', label: 'Category', width: 200, render: r => esc(catOf(r.cat).label) },
      { key: 'amount', label: 'Amount', width: 110, num: true, raw: r => r.amount_p / 100, render: r => pounds(r.amount_p) }, { key: 'description', label: 'Description', width: 220 }], d.money.entries) + '</div></div>';
  $('#toMoney').onclick = () => goTo('money', () => { P.moneyProp = id; });
};

PTAB.mortgage = async (el, d) => {
  el.innerHTML = '<div class="card"><div class="row between"><h3>Mortgages and loans</h3><a data-go="loans">Open Mortgages (to record payments)</a></div>' + grid('ppLoans', [
    { key: 'lender', label: 'Lender', width: 120 }, { key: 'account_ref', label: 'Account', width: 110 }, { key: 'kind', label: 'Type', width: 110 },
    { key: 'rate_pct', label: 'Rate %', width: 70, num: true }, { key: 'fixed_until', label: 'Fixed until', width: 110, render: r => ukDate(r.fixed_until) + (r.fix_left != null && r.fix_left <= 180 ? ' ' + pill(r.fix_left_text, 'warn') : '') },
    { key: 'payment', label: 'Monthly payment', width: 120, num: true, raw: r => r.payment_p, render: r => pounds(r.payment_p) },
    { key: 'bal', label: 'Balance now', width: 130, num: true, raw: r => r.balance_now_p, render: r => r.balance_now_p == null ? pill('not known', 'warn') : pounds(r.balance_now_p) },
    { key: 'int', label: 'Interest ' + d.year, width: 120, num: true, raw: r => r.interest_year_p, render: r => pounds(r.interest_year_p) + (r.estimated_year ? ' ' + pill('estimate', 'warn') : '') },
    { key: 'term_end', label: 'Term ends', width: 100, render: r => ukDate(r.term_end) }], d.mortgages) + '</div>';
};

PTAB.certs = async el => {
  const d = await api('GET', 'certs?property=' + P.prop);
  el.innerHTML = '<div class="card"><div class="row between"><h3>Certificates and reminders</h3><a data-go="certs">Open Certificates (to record one done)</a></div>' + grid('ppCerts', [
    { key: 'title', label: 'What', width: 260 }, { key: 'last_done', label: 'Last done', width: 110, render: r => ukDate(r.last_done) },
    { key: 'due', label: 'Due', width: 110, render: r => ukDate(r.due) },
    { key: 'state', label: 'State', width: 170, render: r => pill(r.left_text, { overdue: 'bad', due_soon: 'warn', ok: 'ok' }[r.state] || '') },
    { key: 'basis', label: 'Dates are', width: 100 }, { key: 'provider', label: 'Done by', width: 160 }, { key: 'reference', label: 'Reference', width: 140 }], d.items, null, r => r.state === 'overdue' ? 'bad' : '') + '</div>';
};

PTAB.repairs = async (el, d) => {
  el.innerHTML = '<div class="card"><div class="row between"><h3>Repairs and maintenance</h3><a data-go="repairs">Open Repairs (to add a job)</a></div>' + grid('ppJobs', [
    { key: 'title', label: 'Job', width: 240 }, { key: 'status', label: 'Status', width: 100 }, { key: 'priority', label: 'Priority', width: 90, render: r => r.priority === 'Urgent' && r.open ? pill('Urgent', 'bad') : esc(r.priority) },
    { key: 'reported', label: 'Reported', width: 100, render: r => ukDate(r.reported) }, { key: 'target', label: 'Target', width: 100, render: r => ukDate(r.target) + (r.late_days > 0 ? ' ' + pill(r.late_days + ' days late', 'warn') : '') },
    { key: 'done', label: 'Done', width: 100, render: r => ukDate(r.done) }, { key: 'contractor', label: 'Contractor', width: 140 },
    { key: 'cost', label: 'Cost so far', width: 110, num: true, raw: r => r.cost_p, render: r => pounds(r.cost_p) },
    { key: 'x', label: '', width: 120, render: r => isAdmin() && r.open ? '<button data-bill="' + r.id + '">Record a bill</button>' : '' }], d.jobs) + '</div>';
  setTimeout(() => $$('[data-bill]', el).forEach(b => { b.onclick = () => billDialog(d.jobs.find(j => j.id === +b.dataset.bill)); }), 0);
};

PTAB.statements = async (el, d) => {
  el.innerHTML = '<div class="card"><div class="row between"><h3>Letting agent statements</h3><a data-go="agents">Open Agent statements (to add one)</a></div>' + grid('ppStmts', [
    { key: 'statement_date', label: 'Date', width: 100, render: r => ukDate(r.statement_date) }, { key: 'statement_no', label: 'No.', width: 70 }, { key: 'agent', label: 'Agent', width: 150 },
    { key: 'period', label: 'Period', width: 190, render: r => r.period_start ? ukDate(r.period_start) + ' to ' + ukDate(r.period_end) : '' },
    { key: 'lines', label: 'Lines', width: 60, num: true }, { key: 'closing', label: 'Closing (printed)', width: 130, num: true, raw: r => r.closing_p, render: r => sPounds(r.closing_p) },
    { key: 'state', label: 'Check', width: 160, render: r => pill(stateLabel[r.state][0], stateLabel[r.state][1]) },
    { key: 'x', label: '', width: 80, render: r => '<button data-stmt="' + r.id + '">Open</button>' }], d.statements) + '</div>';
  setTimeout(() => $$('[data-stmt]', el).forEach(b => { b.onclick = () => statementDialog(+b.dataset.stmt); }), 0);
};

PTAB.documents = async (el, d, id) => {
  el.innerHTML = '<div class="card"><div class="row between"><h3>Documents</h3>' + (isAdmin() ? '<button class="primary" id="addDoc">Add a document</button>' : '') + '</div>' +
    '<p class="muted">A link to where each document lives (for example a Google Drive link: in Drive, Share → Copy link). The program keeps the link only, not the file. Click a value to change it.</p>' +
    grid('docGrid', [
      { key: 'title', label: 'Document', width: 260, edit: true }, { key: 'kind', label: 'Kind', width: 150, edit: true, opts: d.doc_kinds },
      { key: 'doc_date', label: 'Dated', width: 100, edit: true, render: r => ukDate(r.doc_date) },
      { key: 'link', label: 'Link', width: 200, edit: true, render: r => r.link ? '<span class="muted small">' + esc(r.link.replace(/^https:\/\//, '').slice(0, 40)) + '…</span>' : pill('no link', 'warn') },
      { key: 'notes', label: 'Notes', width: 220, edit: true },
      { key: 'x', label: '', width: 150, render: r => (r.link ? '<button data-doc="' + r.id + '">' + (isDriveLink(r.link) ? 'View' : 'Open') + '</button> ' : '') + (isAdmin() ? '<button data-arch="' + r.id + '">Archive</button>' : '') }],
      d.documents, isAdmin() ? editRec('document') : null) + '</div>';
  setTimeout(() => {
    $$('[data-doc]', el).forEach(b => {
      b.onclick = async () => {
        const doc = d.documents.find(x => x.id === +b.dataset.doc);
        if (isDriveLink(doc.link) || doc.file_sha) { viewDoc(doc.id); return; }             // 0.52.0: shown inside the program
        if (!window.bmpos) { window.open(doc.link, '_blank', 'noopener'); return; }       // browser version: open it here
        try { await api('POST', 'open_link', { id: doc.id }); toast('Opened in your web browser.'); } catch (x) { toast(x.message, true); }
      };
    });
    $$('[data-arch]', el).forEach(b => { b.onclick = async () => { if (await archiveIt('document', +b.dataset.arch, 'this document')) render(); }; });
  }, 0);
  const ad = $('#addDoc');
  if (ad) ad.onclick = async () => {
    const v = await ask('Add a document', 'Paste the link from Google Drive (Share → Copy link) or another https address.', [
      { name: 'title', label: 'Document', required: true }, { name: 'kind', label: 'Kind', type: 'select', opts: d.doc_kinds },
      { name: 'doc_date', label: 'Dated (dd/mm/yyyy)' }, { name: 'link', label: 'Link (https://…)' }, { name: 'notes', label: 'Notes' }], 'Add');
    if (!v) return;
    try { await rec('add', 'document', Object.assign({ property_id: id }, v)); toast('Document added.'); render(); } catch (x) { toast(x.message, true); }
  };
};

/* 0.16.0: selling the property: purchase facts, capital spend, years lived there, a sale or a what-if, and the
   Capital Gains Tax for each owner (bmpos/cgt.py) */
PTAB.sale = async (el, d, id) => {
  const q = P.saleWhatIf;
  const v = await api('GET', 'cgt?property=' + id + (q ? '&price=' + encodeURIComponent(q.price) + '&date=' + encodeURIComponent(q.date || '') + '&costs=' + encodeURIComponent(q.costs || '') : ''));
  const p = v.property, ownerOpts = P.data.people.map(x => [x.id, x.name]);
  const ownerCard = o => {
    const y = o.year;
    if (!y) return '';
    const l = y.lines.find(x => x.property_id === id);
    return '<div class="card"><h3>' + esc(o.name) + ' · ' + esc(y.tax_year) + '</h3>' +
      '<div class="estimate"><div><div class="muted">Capital Gains Tax' + (y.lines.length > 1 ? ' (all sales in the year)' : '') + '</div><div class="big">' + esc(y.text || 'Unknown') + ' ' + statusPill(y.status) + '</div>' +
      '<p class="muted">' + esc(y.why || '') + '</p></div>' +
      (l ? '<div class="kv small"><div>Share of the property</div><div>' + esc(l.share) + '%</div><div>Share of the gain</div><div>' + esc(l.gain) + '</div>' +
        '<div>Private residence relief</div><div>' + esc(l.prr) + (l.lived ? ' (' + l.prr_days + ' of ' + l.owned_days + ' days)' : ' (never lived there)') + '</div>' +
        '<div>Gain after relief</div><div>' + esc(l.net) + '</div>' +
        (y.taxable != null ? '<div>Tax-free allowance used</div><div>' + esc(y.allowance) + '</div><div>Losses brought forward used</div><div>' + esc(y.loss_used) + '</div>' +
          '<div><b>Taxable gain</b></div><div><b>' + esc(y.taxable) + '</b></div>' : '') +
        (y.at_low ? '<div>At ' + esc(y.rates.split(' / ')[0]) + ' (basic rate band left ' + esc(y.band_left) + ')</div><div>' + esc(y.at_low) + '</div><div>At ' + esc(y.rates.split(' / ')[1]) + '</div><div>' + esc(y.at_high) + '</div>' : '') +
        (y.pence > 0 || y.status === 'unknown' ? '<div><b>Report and pay by</b></div><div><b>' + longDate(l.deadline) + '</b></div>' : '') + '</div>' : '') + '</div>' +
      (y.unknown.length ? '<div class="warnbox">' + y.unknown.map(u => '<p>' + esc(u) + '</p>').join('') + '</div>' : '') +
      (y.notes.length ? '<ul class="small">' + y.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
      '<p class="muted small">' + esc(y.rules_source || y.source) + '</p></div>';
  };
  el.innerHTML = '<div class="card"><h3>Buying and selling</h3>' + grid('saleFacts', [
      { key: 'bought', label: 'Bought on', width: 110, edit: true, render: r => r.bought ? ukDate(r.bought) : pill('not recorded', 'bad') },
      { key: 'price', label: 'Price paid', width: 120, edit: true, num: true, raw: r => poundsRaw(r.price_p), render: r => r.price_p != null ? pounds(r.price_p) : pill('not recorded', 'bad') },
      { key: 'buy_costs', label: 'Buying costs (stamp duty, solicitor, survey)', width: 200, edit: true, num: true, raw: r => poundsRaw(r.buy_costs_p), render: r => pounds(r.buy_costs_p) || '£0.00' },
      { key: 'sold_on', label: 'Sold on (completion)', width: 140, edit: true, render: r => ukDate(r.sold_on) || '<span class="muted">not sold</span>' },
      { key: 'sale_price', label: 'Sale price', width: 120, edit: true, num: true, raw: r => poundsRaw(r.sale_price_p), render: r => pounds(r.sale_price_p) },
      { key: 'sale_costs', label: 'Selling costs (agent, solicitor)', width: 170, edit: true, num: true, raw: r => poundsRaw(r.sale_costs_p), render: r => pounds(r.sale_costs_p) }],
    [p], isAdmin() ? editRec('property', { price: 'price_p', buy_costs: 'buy_costs_p', sale_price: 'sale_price_p', sale_costs: 'sale_costs_p' }) : null) +
    '<p class="muted small">Fill in "Sold on" and the sale price only when a sale completes. To see what a sale would mean, use "What if it were sold" instead: it saves nothing.</p></div>' +
    '<div class="two"><div>' +
    '<div class="card"><div class="row between"><h3>Capital spend (improvements)</h3><span>' + esc(v.capital_total) + '</span></div>' +
    '<p class="muted small">Money in and out entries in the category "Capital spend". These come off the gain; repairs and redecorating do not.</p>' +
    grid('saleCap', [{ key: 'date', label: 'Date', width: 100, render: r => ukDate(r.date) }, { key: 'description', label: 'What', width: 240 },
      { key: 'amount', label: 'Amount', width: 110, num: true, raw: r => r.amount_p / 100 }], v.capital) + '</div>' +
    '<div class="card"><div class="row between"><h3>Lived there as main home</h3>' + (isAdmin() ? '<button id="addHome">Add a time lived there</button>' : '') + '</div>' +
    '<p class="muted small">Only the times an owner lived in it as their only or main home. Private residence relief covers those times and the last 9 months of ownership. ' +
    'Letting relief (only if you lived there at the same time as the tenant) is not worked out here: ask your accountant.</p>' +
    grid('saleHomes', [{ key: 'person_id', label: 'Owner', width: 160, edit: true, opts: ownerOpts, render: r => esc(r.owner) },
      { key: 'date_from', label: 'From', width: 110, edit: true, render: r => ukDate(r.date_from) }, { key: 'date_to', label: 'Until', width: 110, edit: true, render: r => ukDate(r.date_to) },
      { key: 'notes', label: 'Notes', width: 200, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="main_home" data-id="' + r.id + '">Archive</button>' : '' }], v.homes, isAdmin() ? editRec('main_home') : null) + '</div></div>' +
    '<div><div class="card"><h3>What if it were sold</h3><div class="row">' +
    '<label>Price (£) <input id="wiPrice" size="10" value="' + esc(q ? q.price : '') + '"></label><label>Completion (dd/mm/yyyy) <input id="wiDate" size="10" value="' + esc(q ? q.date : '') + '" placeholder="today"></label>' +
    '<label>Selling costs (£) <input id="wiCosts" size="8" value="' + esc(q ? q.costs : '') + '"></label><button id="wiGo">Work it out</button>' + (q ? '<button id="wiClear">Clear</button>' : '') + '</div>' +
    '<p class="muted small">Nothing is saved. The tax uses each owner\'s income for the tax year of that date.</p></div>' +
    (v.sale ? '<div class="card"><h3>' + (v.kind === 'what_if' ? 'If sold' : 'Sold') + ' on ' + longDate(v.sale.sold_on) + ' for ' + esc(v.sale.price) + ' ' + (v.kind === 'what_if' ? pill('what if', 'warn') : '') + '</h3>' +
      '<div class="kv small"><div>Sale price</div><div>' + esc(v.sale.price) + '</div><div>Less selling costs</div><div>' + esc(v.gain.sale_costs) + '</div>' +
      '<div>Less price paid</div><div>' + pounds(p.price_p) + '</div><div>Less buying costs</div><div>' + esc(v.gain.buy_costs) + '</div>' +
      '<div>Less capital spend</div><div>' + esc(v.gain.capital) + '</div><div><b>Gain</b></div><div><b>' + esc(v.gain.gain) + '</b></div></div>' +
      (v.gain.missing.length ? '<div class="warnbox"><p>The gain needs ' + esc(v.gain.missing.join(', ')) + '.</p></div>' : '') +
      (v.note ? '<p class="small">' + esc(v.note) + '</p>' : '') + '</div>' + v.owners.map(ownerCard).join('') : '') +
    '<p class="muted small">' + esc(v.prr_source) + '. A working estimate from your records, not a tax return; it submits nothing to HMRC.</p></div></div>';
  setTimeout(() => $$('[data-arch]', el).forEach(b => { b.onclick = async () => { if (await archiveIt('main_home', +b.dataset.id, 'this time lived there')) render(); }; }), 0);
  $('#wiGo').onclick = () => { const price = $('#wiPrice').value.trim(); if (!price) { toast('Type a price first.', true); return; } P.saleWhatIf = { price, date: $('#wiDate').value.trim(), costs: $('#wiCosts').value.trim() }; render(); };
  const wc = $('#wiClear'); if (wc) wc.onclick = () => { P.saleWhatIf = null; render(); };
  const ah = $('#addHome');
  if (ah) ah.onclick = async () => {
    const r = await ask('Add a time lived there', 'Only a time when this was the owner\'s only or main home.', [
      { name: 'person_id', label: 'Owner', type: 'select', opts: ownerOpts }, { name: 'date_from', label: 'From (dd/mm/yyyy)', required: true },
      { name: 'date_to', label: 'Until (dd/mm/yyyy)', required: true }, { name: 'notes', label: 'Notes' }], 'Add');
    if (!r) return;
    try { await rec('add', 'main_home', Object.assign({ property_id: id }, r)); toast('Added.'); render(); } catch (x) { toast(x.message, true); }
  };
};

PTAB.changes = async (el, d) => {
  const show = v => v == null ? '<span class="muted">(empty)</span>' : esc(typeof v === 'string' ? v : JSON.stringify(v));
  el.innerHTML = '<div class="card"><h3>Change log for this property</h3><p class="muted">Every change to this property and its tenancies, money, loans, certificates, repairs, statements and documents. Put back a change to restore the value before it.</p>' +
    grid('ppChanges', [
      { key: 'at', label: 'When', width: 150, render: r => esc(String(r.at).replace('T', ' ')) }, { key: 'who', label: 'Who', width: 100 },
      { key: 'what', label: 'What', width: 260 }, { key: 'before', label: 'Before', width: 170, render: r => show(r.before) }, { key: 'after', label: 'After', width: 170, render: r => show(r.after) },
      { key: 'reason', label: 'Reason', width: 160 },
      { key: 'act', label: '', width: 110, render: r => r.reversed_by ? '<span class="pill">put back</span>' : (isAdmin() ? '<button data-undo="' + r.id + '">Put back</button>' : '') }],
      d.changes, null, r => r.reversed_by ? 'reversed' : '') + '</div>';
  setTimeout(() => $$('[data-undo]', el).forEach(b => {
    b.onclick = async () => {
      const v = await ask('Put back change ' + b.dataset.undo, 'The value goes back to what it was before this change. This is recorded as a new change.', [{ name: 'reason', label: 'Reason', required: true }], 'Put back');
      if (!v) return;
      try { await api('POST', 'undo', { id: +b.dataset.undo, reason: v.reason }); toast('Put back.'); await refresh(); } catch (x) { toast(x.message, true); }
    };
  }), 0);
};

