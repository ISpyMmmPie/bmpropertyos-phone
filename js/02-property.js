/* BMPropertyOS 0.3.0: the property screens (Home, Properties, Money in and out, Tax summary).
   Every figure comes from the engine. Every add, change and archive is recorded and can be put back from the
   History of changes. */
'use strict';

const P = { data: null, year: null, prop: null };
const pounds = p => p == null ? '' : (p < 0 ? '−' : '') + '£' + (Math.abs(p) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const poundsRaw = p => p == null ? '' : (p / 100).toFixed(2);
const ukDate = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
const pill = (t, cls) => '<span class="pill ' + (cls || '') + '">' + esc(t) + '</span>';
const statusPill = s => pill(({ known: 'Known', estimated: 'Estimate', unknown: 'Unknown' })[s] || s, ({ known: 'ok', estimated: 'warn', unknown: 'bad' })[s]);

async function loadP() { P.data = await api('GET', 'portfolio'); if (!P.year) P.year = P.data.current_year; if (!P.tyear) P.tyear = P.data.years.return_year; return P.data; }
const personName = id => (P.data.people.find(p => p.id === id) || {}).name || '?';
const propName = id => { const p = P.data.properties.find(x => x.id === id); return p ? (p.ref || p.address) : '?'; };
const catOf = code => P.data.categories.find(c => c.code === code) || { label: code, kind: '' };

async function rec(action, table, values, id, reason) {
  const r = await api('POST', 'record', { action, table, values, id, reason });
  /* 0.50.0: a bill given the category Use of home is kept as a household cost, so say where it went */
  if (r && r.home) setTimeout(() => toast('Kept as a household cost under Mileage and use of home: only its business share is claimed (box 29).'), 150);
  return r;
}
function yearPicker(onchange, which) {
  /* 0.13.0: two years. Day-to-day screens (money, mortgages, mileage, repairs) use P.year, which opens on the year we
     are in; the tax screens use P.tyear, which opens on the return being prepared. Records always belong to the tax
     year of their own date. */
  const key = which === 'tax' ? 'tyear' : 'year';
  const opts = P.data.tax_years.slice();
  if (!opts.includes(P[key])) opts.push(P[key]);
  const id = which === 'tax' ? 'tyearSel' : 'yearSel';
  const tag = y => y === P.data.years.return_year ? ' (return being prepared)' : y === P.data.years.current ? ' (this year)' : '';
  setTimeout(() => { const s = $('#' + id); if (s) s.onchange = () => { P[key] = s.value; onchange(); }; }, 0);
  return '<label class="row inline">Tax year <select id="' + id + '" style="width:auto">' + opts.sort().map(y => '<option value="' + esc(y) + '"' + (y === P[key] ? ' selected' : '') + '>' + esc(y + tag(y)) + '</option>').join('') + '</select></label>';
}
async function archiveIt(table, id, what) {
  const v = await ask('Archive ' + what, 'It disappears from the lists but is kept, and the archiving can be put back from the History of changes.', [{ name: 'reason', label: 'Reason' }], 'Archive');
  if (!v) return false;
  try { await rec('archive', table, null, id, v.reason); toast('Archived. It can be put back from the History of changes.'); return true; } catch (x) { toast(x.message, true); return false; }
}
const editRec = (table, mapKey) => async (row, key, value) => {
  const field = (mapKey && mapKey[key]) || key;
  const r = await rec('update', table, { [field]: value }, row.id);
  if (r && r.tax_year) yearNotice(r, 'Saved'); else toast('Saved. It can be put back from the History of changes.');
  render();
};

/* 0.13.0: after saving something dated, say which tax year it went to (by its own date), and warn when that year's
   return is ticked as filed. */
function yearNotice(r, what) {
  if (!r || !r.tax_year) { toast(what + '.'); return; }
  if (r.warning) { toast(r.warning, true); return; }
  const shown = (typeof P !== 'undefined' && P.year) || '';
  toast(what + ' in ' + r.tax_year + (shown && shown !== r.tax_year ? ' (by its date; you are looking at ' + shown + ')' : '') + '. It can be put back from the History of changes.');
}

/* ---------------------------------------------------------------- Home */
SCREEN_FN.home = async main => {
  await loadP();
  if (!P.data.people.length || !P.data.properties.length) {
    main.innerHTML = '<h1>Home</h1><div class="card"><h3>Getting started</h3><ol class="steps">' +
      '<li' + (P.data.people.length ? ' class="done"' : '') + '><b>Add the owners</b> (you and your partner) on <a data-go="owners">Tax summary</a>.</li>' +
      '<li' + (P.data.properties.length ? ' class="done"' : '') + '><b>Add each property</b> on <a data-go="properties">Properties</a>, with who owns what share.</li>' +
      '<li><b>Add the tenancy</b> for each let property (rent, how often, deposit).</li>' +
      '<li><b>Record money in and out</b> on <a data-go="money">Money in and out</a>: rent received, repairs, agent fees, mortgage interest.</li>' +
      '<li><b>Enter each owner\'s salary</b> for the tax year on Tax summary, to see the tax summary and the SA105 figures.</li></ol></div>';
    $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
    return;
  }
  const h = await api('GET', 'home?year=' + P.year);
  main.innerHTML = '<div class="row between"><h1>Home</h1>' + yearPicker(render) + '</div>' +
    (h.share_problems.length ? '<div class="card warnbox">' + h.share_problems.map(s => '<p><b>' + esc(s.name) + '</b>: owners\' shares add up to ' + esc(s.total) + '%, not 100%. Its figures are left out of the tax summary until fixed on Properties.</p>').join('') + '</div>' : '') +
    '<div class="tiles">' + [['Properties', h.properties], ['Tenancies', h.tenancies], ['Money in ' + P.year, h.money_in], ['Money out ' + P.year, h.money_out], ['Rent owed now', h.owed]]
      .map(t => '<div class="tile"><div class="muted">' + esc(t[0]) + '</div><div class="big">' + esc(t[1]) + '</div></div>').join('') + '</div>' +
    '<div class="card"><h3>Rent</h3>' + grid('rentGrid', [
      { key: 'property', label: 'Property', width: 160 }, { key: 'tenants', label: 'Tenants', width: 200 },
      { key: 'due_period', label: 'Due in ' + P.year, width: 120, num: true }, { key: 'received_period', label: 'Received in ' + P.year, width: 130, num: true },
      { key: 'balance', label: 'Balance today', width: 150, num: true, render: r => r.balance_p > 0 ? pill(r.balance, 'bad') : esc(r.balance) },
      { key: 'next_due', label: 'Next due', width: 100, render: r => ukDate(r.next_due) }], h.positions) + '</div>' +
    '<div class="card"><h3>Tax ' + esc(P.year) + ' by owner</h3>' + grid('ownersHome', [
      { key: 'name', label: 'Owner', width: 160 }, { key: 'income', label: 'Their share of rent', width: 150, num: true },
      { key: 'taxable', label: 'Taxable property profit', width: 170, num: true },
      { key: 'est', label: 'Extra tax from property', width: 260, render: r => esc(r.estimate.text) + ' ' + statusPill(r.estimate.status) },
      { key: 'why', label: 'Note', width: 360, render: r => '<span class="muted">' + esc(r.estimate.status === 'known' ? '' : (r.estimate.why || '')) + '</span>' }], h.people) +
    '<p class="muted" style="margin-top:8px">Details and the SA105 boxes: <a data-go="owners">Tax summary</a>.</p></div>';
  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
};

/* ---------------------------------------------------------------- Properties */
SCREEN_FN.properties = async main => {
  await loadP();
  if (P.prop && P.data.properties.find(p => p.id === P.prop)) return propertyPage(main, P.prop);
  P.prop = null;
  const o = P.data.options;
  main.innerHTML = '<div class="row between"><h1>Properties</h1>' + (isAdmin() ? '<button class="primary" id="addProp">Add a property</button>' : '') + '</div>' +
    '<p class="muted">Click a value to change it. Open a property for its owners, tenancies and money.</p>' +
    grid('propGrid', [
      { key: 'ref', label: 'Short name', width: 120, edit: true }, { key: 'address', label: 'Address', width: 260, edit: true },
      { key: 'postcode', label: 'Postcode', width: 90, edit: true }, { key: 'ptype', label: 'Type', width: 100, edit: true, opts: o.ptypes },
      { key: 'status', label: 'Status', width: 110, edit: true, opts: o.statuses },
      { key: 'owners', label: 'Owners', width: 200, render: r => r.shares_ok ? esc(r.owners) : pill(r.owners, 'bad') },
      { key: 'tenancy', label: 'Current tenancy', width: 240 },
      { key: 'open', label: '', width: 80, render: r => '<button data-open="' + r.id + '">Open</button>' }],
      P.data.properties, isAdmin() ? editRec('property') : null);
  setTimeout(() => $$('[data-open]', main).forEach(b => { b.onclick = () => { P.prop = +b.dataset.open; render(); }; }), 0);
  const ap = $('#addProp');
  if (ap) ap.onclick = async () => {
    const v = await ask('Add a property', '', [
      { name: 'address', label: 'Address', required: true }, { name: 'postcode', label: 'Postcode' }, { name: 'ref', label: 'Short name (optional)', placeholder: 'e.g. High St' },
      { name: 'nation', label: 'Nation', type: 'select', opts: o.nations, value: 'England' }, { name: 'ptype', label: 'Type', type: 'select', opts: o.ptypes },
      { name: 'status', label: 'Status', type: 'select', opts: o.statuses, value: 'Let' }, { name: 'bought', label: 'Bought on (dd/mm/yyyy)' },
      { name: 'price_p', label: 'Price paid (£)' }], 'Add');
    if (!v) return;
    try { const r = await rec('add', 'property', v); P.prop = r.id; toast('Added. Now add who owns it.'); render(); } catch (x) { toast(x.message, true); }
  };
};

async function propertyPage(main, id) {
  const p = P.data.properties.find(x => x.id === id), o = P.data.options;
  const shares = P.data.shares.filter(s => s.property_id === id);
  const tens = P.data.tenancies.filter(t => t.property_id === id);
  const m = await api('GET', 'money?year=' + P.year + '&property=' + id);
  const ownerOpts = P.data.people.map(x => [x.id, x.name]);
  main.innerHTML = '<p><a id="backProps">← All properties</a></p><div class="row between"><h1>' + esc(p.ref || p.address) + '</h1>' +
    (isAdmin() ? '<button class="danger" id="archProp">Archive this property</button>' : '') + '</div>' +
    '<div class="card">' + grid('propOne', [
      { key: 'address', label: 'Address', width: 260, edit: true }, { key: 'postcode', label: 'Postcode', width: 90, edit: true },
      { key: 'nation', label: 'Nation', width: 120, edit: true, opts: o.nations }, { key: 'bought', label: 'Bought on', width: 110, edit: true, render: r => ukDate(r.bought) },
      { key: 'price', label: 'Price paid', width: 120, edit: true, num: true, raw: r => poundsRaw(r.price_p), render: r => pounds(r.price_p) },
      { key: 'notes', label: 'Notes', width: 300, edit: true }], [p], isAdmin() ? editRec('property', { price: 'price_p' }) : null) + '</div>' +
    '<div class="card"><div class="row between"><h3>Owners and shares</h3>' + (isAdmin() ? '<button id="addShare">Add an owner\'s share</button>' : '') + '</div>' +
    '<p class="muted">Each owner\'s share from a date. On any day the shares must add up to 100%. To change shares, add new rows from the date of the change (the old ones stay for the earlier years).</p>' +
    (P.data.people.length ? '' : '<p class="pill warn">Add the owners first, on Tax summary.</p>') +
    grid('shareGrid', [
      { key: 'person_id', label: 'Owner', width: 180, edit: true, opts: ownerOpts, render: r => esc(personName(r.person_id)) },
      { key: 'pct', label: 'Share %', width: 90, edit: true, num: true }, { key: 'from_date', label: 'From', width: 110, edit: true, render: r => r.from_date === '1900-01-01' ? 'always' : ukDate(r.from_date) },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="share" data-id="' + r.id + '">Archive</button>' : '' }], shares, isAdmin() ? editRec('share') : null) + '</div>' +
    '<div class="card"><div class="row between"><h3>Tenancies</h3>' + (isAdmin() ? '<button id="addTen">Add a tenancy</button>' : '') + '</div>' +
    grid('tenGrid', [
      { key: 'tenants', label: 'Tenants', width: 180, edit: true }, { key: 'start', label: 'Start', width: 100, edit: true, render: r => ukDate(r.start) },
      { key: 'end', label: 'End', width: 100, edit: true, render: r => ukDate(r.end) || '<span class="muted">rolling</span>' },
      { key: 'rent', label: 'Rent', width: 100, edit: true, num: true, raw: r => poundsRaw(r.rent_p), render: r => pounds(r.rent_p) },
      { key: 'freq', label: 'Paid', width: 110, edit: true, opts: o.freqs }, { key: 'due_day', label: 'Due day', width: 80, edit: true, num: true },
      { key: 'deposit', label: 'Deposit', width: 100, edit: true, num: true, raw: r => poundsRaw(r.deposit_p), render: r => pounds(r.deposit_p) },
      { key: 'scheme', label: 'Deposit scheme', width: 120, edit: true, opts: o.schemes, render: r => r.deposit_p && !r.scheme ? pill('not recorded', 'warn') : esc(r.scheme || '') },
      { key: 'scheme_ref', label: 'Scheme ref.', width: 110, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="tenancy" data-id="' + r.id + '">Archive</button>' : '' }],
      tens, isAdmin() ? editRec('tenancy', { rent: 'rent_p', deposit: 'deposit_p' }) : null) + '</div>' +
    '<div class="card"><div class="row between"><h3>Money in and out, ' + esc(P.year) + '</h3>' + yearPicker(render) + '</div>' +
    '<p>In ' + esc(m.money_in) + ' · Out ' + esc(m.money_out) + ' · ' + m.entries.length + ' entries. <a id="toMoney">Open in Money in and out</a></p></div>';
  $('#backProps').onclick = () => { P.prop = null; render(); };
  $('#toMoney').onclick = () => { P.moneyProp = id; S.screen = 'money'; render(); };
  setTimeout(() => $$('[data-arch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt(b.dataset.arch, +b.dataset.id, 'this ' + b.dataset.arch)) render(); }; }), 0);
  const ar = $('#archProp');
  if (ar) ar.onclick = async () => { if (await archiveIt('property', id, p.ref || p.address)) { P.prop = null; render(); } };
  const as = $('#addShare');
  if (as) as.onclick = async () => {
    const v = await ask('Add an owner\'s share', 'For example 50 for half. Leave "From" empty if it has always been so.', [
      { name: 'person_id', label: 'Owner', type: 'select', opts: ownerOpts }, { name: 'pct', label: 'Share %', required: true },
      { name: 'from_date', label: 'From (dd/mm/yyyy)', placeholder: 'always' }], 'Add');
    if (!v) return;
    if (!v.from_date.trim()) v.from_date = '1900-01-01';
    try { await rec('add', 'share', Object.assign({ property_id: id }, v)); toast('Share added.'); render(); } catch (x) { toast(x.message, true); }
  };
  const at = $('#addTen');
  if (at) at.onclick = async () => {
    const v = await ask('Add a tenancy', '', [
      { name: 'tenants', label: 'Tenants\' names', required: true }, { name: 'start', label: 'Start (dd/mm/yyyy)', required: true },
      { name: 'end', label: 'End (dd/mm/yyyy, empty if rolling)' }, { name: 'rent_p', label: 'Rent (£)', required: true },
      { name: 'freq', label: 'Paid', type: 'select', opts: o.freqs, value: 'Monthly' }, { name: 'due_day', label: 'Due day of the month (optional)' },
      { name: 'deposit_p', label: 'Deposit (£)' }, { name: 'scheme', label: 'Deposit scheme', type: 'select', opts: o.schemes }, { name: 'scheme_ref', label: 'Deposit reference' }], 'Add');
    if (!v) return;
    try { await rec('add', 'tenancy', Object.assign({ property_id: id }, v)); toast('Tenancy added.'); render(); } catch (x) { toast(x.message, true); }
  };
}

/* ---------------------------------------------------------------- Money in and out */
SCREEN_FN.money = async main => {
  await loadP();
  const pid = P.moneyProp || '';
  const m = await api('GET', 'money?year=' + P.year + (pid ? '&property=' + pid : ''));
  const cats = P.data.categories.map(c => [c.code, c.label]);
  const props = P.data.properties.map(p => [p.id, p.ref || p.address]);
  const tenOpts = r => [['', '(none)']].concat(P.data.tenancies.filter(t => t.property_id === r.property_id).map(t => [t.id, t.tenants]));
  main.innerHTML = '<div class="row between"><h1>Money in and out</h1>' + (isAdmin() && props.length ? '<button class="primary" id="addEntry">Record money in or out</button>' : '') + '</div>' +
    '<div class="row">' + yearPicker(render) + '<label class="row inline">Property <select id="propSel" style="width:auto"><option value="">All</option>' +
    props.map(p => '<option value="' + p[0] + '"' + (String(p[0]) === String(pid) ? ' selected' : '') + '>' + esc(p[1]) + '</option>').join('') + '</select></label>' +
    '<span class="muted">In ' + esc(m.money_in) + ' · Out ' + esc(m.money_out) + ' · ' + m.entries.length + ' entries (whole amounts: each owner\'s share is worked out from the ownership shares)</span></div>' +
    (props.length ? '' : '<p class="pill warn">Add a property first.</p>') +
    grid('moneyGrid', [
      { key: 'date', label: 'Date', width: 100, edit: true, render: r => ukDate(r.date) },
      { key: 'property_id', label: 'Property', width: 140, edit: true, opts: props, render: r => esc(propName(r.property_id)) },
      { key: 'cat', label: 'Category', width: 270, edit: true, opts: cats, render: r => { const c = catOf(r.cat); return esc(c.label) + (c.kind === 'cap' ? ' ' + pill('not an expense') : c.kind === 'fin' ? ' ' + pill('tax reduction, box 44') : c.kind === 'move' ? ' ' + pill('transfer: not income or a cost') : ''); } },
      { key: 'amount', label: 'Amount', width: 110, edit: true, num: true, raw: r => poundsRaw(r.amount_p), render: r => (catOf(r.cat).kind === 'in' ? '<span class="in">' : '') + pounds(r.amount_p) + (catOf(r.cat).kind === 'in' ? '</span>' : '') },
      { key: 'basis', label: 'Amount is', width: 100, edit: true, opts: AMT_BASES, raw: r => r.basis || 'known', render: r => r.basis ? pill(r.basis, 'warn') : 'Known' },   // 0.72.1
      { key: 'tenancy_id', label: 'Tenancy', width: 140, edit: true, opts: tenOpts, render: r => r.tenancy_id ? esc((P.data.tenancies.find(t => t.id === r.tenancy_id) || {}).tenants || '') : '' },
      { key: 'description', label: 'Description', width: 220, edit: true }, { key: 'payee', label: 'Paid to / from', width: 140, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="' + r.id + '">Archive</button>' : '' }],
      m.entries, isAdmin() ? editRec('entry', { amount: 'amount_p' }) : null);
  $('#propSel').onchange = () => { P.moneyProp = $('#propSel').value ? +$('#propSel').value : null; render(); };
  setTimeout(() => $$('[data-arch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('entry', +b.dataset.arch, 'this entry')) render(); }; }), 0);
  const ae = $('#addEntry');
  if (ae) ae.onclick = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const v = await ask('Record money in or out', 'Enter the whole amount; each owner\'s share is worked out from the shares. Mortgage interest goes in its own category (it gives a tax reduction instead of being an expense); capital repayments are not expenses.', [
      { name: 'date', label: 'Date (dd/mm/yyyy)', value: ukDate(today), required: true }, { name: 'property_id', label: 'Property', type: 'select', opts: props, value: pid },
      { name: 'cat', label: 'Category', type: 'select', opts: cats }, { name: 'amount_p', label: 'Amount (£)', required: true },
      { name: 'basis', label: 'Amount is', type: 'select', opts: AMT_BASES },
      { name: 'description', label: 'Description' }, { name: 'payee', label: 'Paid to / from' }], 'Record');
    if (!v) return;
    if (v.cat === 'rent') {
      const t = P.data.tenancies.filter(x => x.property_id === +v.property_id);
      if (t.length === 1) v.tenancy_id = t[0].id;
    }
    try { const r = await rec('add', 'entry', v); yearNotice(r, 'Recorded'); render(); } catch (x) { toast(x.message, true); }
  };
};

/* ---------------------------------------------------------------- Tax summary */
SCREEN_FN.owners = async main => {
  await loadP();
  const o = P.data.options;
  // 0.15.0: the summaries are fetched first, so the owners table is on the page when its cells are wired for editing
  const sums = await Promise.all(P.data.people.map(p => api('GET', 'tax?person=' + p.id + '&year=' + P.tyear)));
  let h = '<div class="row between"><h1>Tax summary</h1><div class="row">' + yearPicker(render, 'tax') +
    (isAdmin() ? '<button id="addPerson">Add an owner</button>' : '') + '<button id="printTax">Print / save as PDF</button></div></div>' +
    '<div class="card noprint">' + grid('peopleGrid', [{ key: 'name', label: 'Owner', width: 200, edit: true }, { key: 'nation', label: 'Pays tax in', width: 150, edit: true, opts: o.nations },
      { key: 'student_loan', label: 'Student loan plan', width: 190, edit: true, opts: o.sl_plans.map(x => [x, x || 'Not known']), render: r => r.student_loan ? esc(r.student_loan) : pill('Not known', 'bad') },
      { key: 'student_loan_basis', label: 'That plan is', width: 110, edit: true, opts: o.sl_bases.map(x => [x, x || '-']), render: r => r.student_loan_basis === 'Assumed' ? pill('Assumed', 'warn') : esc(r.student_loan_basis || '') },
      { key: 'notes', label: 'Notes', width: 300, edit: true }], P.data.people, isAdmin() ? editRec('person') : null) + '</div>';
  for (const s of sums) h += taxCard(s);
  main.innerHTML = h;
  $('#printTax').onclick = () => window.print();
  $$('[data-pack]', main).forEach(b => { b.onclick = () => makePack(+b.dataset.pack, P.tyear); });   // 0.9.0 (09-packs.js)
  const ap = $('#addPerson');
  if (ap) ap.onclick = async () => {
    const v = await ask('Add an owner', 'Each owner has their own tax summary and declares their own share of the rent.', [
      { name: 'name', label: 'Name', required: true }, { name: 'nation', label: 'Pays tax in', type: 'select', opts: o.nations, value: 'England' }], 'Add');
    if (!v) return;
    try { await rec('add', 'person', v); toast('Owner added.'); render(); } catch (x) { toast(x.message, true); }
  };
};

function taxCard(s) {
  const e = s.estimate, f = s.figures, inp = s.inputs, pid = s.person.id;
  const inRows = [{ id: pid, other: inp.other_income_p, other_status: inp.other_income_status, loss_bf: inp.loss_bf_p, fc_bf: inp.fc_bf_p, allow: inp.use_allowance ? 'Yes' : 'No', relief: inp.relief_p, cgt_loss: inp.cgt_loss_bf_p, other_gains: inp.other_gains_p, interest: inp.interest_p, dividends: inp.dividends_p }];
  return '<div class="card taxcard"><div class="row between"><h2>' + esc(s.person.name) + ' · ' + esc(s.tax_year) + '</h2><div class="row"><span class="muted">' + ukDate(s.start) + ' to ' + ukDate(s.end) + '</span>' +
    '<button class="noprint" data-pack="' + pid + '" title="PDF and Excel working papers, saved in the accountant packs folder">Make accountant pack</button></div></div>' +
    (s.problems.length ? '<div class="warnbox">' + s.problems.map(p => '<p>' + esc(p) + '</p>').join('') + '</div>' : '') +
    '<h3>Facts for this tax year</h3>' + grid('inGrid' + pid, [
      inp.other_from_pay
        ? { key: 'other', label: 'Pay and other income (from pay records)', width: 260, render: r => pounds(r.other) + ' <a data-topay="' + pid + '">Pay records</a>' }
        : { key: 'other', label: 'Other taxable income (salary, pension)', width: 230, edit: true, num: true, raw: r => poundsRaw(r.other), render: r => r.other == null ? pill('Unknown', 'bad') : pounds(r.other) },
      inp.other_from_pay
        ? { key: 'other_status', label: 'That figure is', width: 120, render: r => statusPill(r.other_status) }
        : { key: 'other_status', label: 'That figure is', width: 120, edit: true, opts: [['known', 'Known'], ['estimated', 'Estimated'], ['unknown', 'Unknown']], render: r => statusPill(r.other_status) },
      { key: 'relief', label: 'Pension (relief at source) and Gift Aid, gross', width: 230, edit: true, num: true, raw: r => poundsRaw(r.relief), render: r => pounds(r.relief) || '£0.00' },
      { key: 'loss_bf', label: 'Property losses brought forward', width: 200, edit: true, num: true, raw: r => poundsRaw(r.loss_bf), render: r => pounds(r.loss_bf) || '£0.00' },
      { key: 'fc_bf', label: 'Unused finance costs brought forward', width: 220, edit: true, num: true, raw: r => poundsRaw(r.fc_bf), render: r => pounds(r.fc_bf) || '£0.00' },
      { key: 'allow', label: 'Claim £1,000 allowance instead of costs', width: 220, edit: true, opts: ['No', 'Yes'] },
      { key: 'cgt_loss', label: 'Capital losses brought forward', width: 200, edit: true, num: true, raw: r => poundsRaw(r.cgt_loss), render: r => pounds(r.cgt_loss) || '£0.00' },
      { key: 'other_gains', label: 'Other gains in the year (shares etc.)', width: 220, edit: true, num: true, raw: r => poundsRaw(r.other_gains), render: r => pounds(r.other_gains) || '£0.00' },
      { key: 'interest', label: 'Savings interest (untaxed)', width: 190, edit: true, num: true, raw: r => poundsRaw(r.interest), render: r => r.interest == null ? pill('Not entered', 'warn') : pounds(r.interest) },
      { key: 'dividends', label: 'Dividends (UK companies)', width: 190, edit: true, num: true, raw: r => poundsRaw(r.dividends), render: r => r.dividends == null ? pill('Not entered', 'warn') : pounds(r.dividends) }], inRows, isAdmin() ? yearEdit(s) : null) +
    '<div class="estimate"><div><div class="muted">Extra Income Tax from property (on top of PAYE)</div><div class="big">' + esc(e.text) + ' ' + statusPill(e.status) + '</div>' +
    '<p class="muted">' + esc(e.why || '') + '</p></div>' +
    (e.pence != null ? '<div class="kv small"><div>Tax with the property</div><div>' + esc(e.tax_with) + '</div><div>Tax without it</div><div>' + esc(e.tax_without) + '</div>' +
      '<div>Finance cost reduction</div><div>' + esc(e.finance_credit) + ' (' + esc(e.finance_rate) + ' of ' + esc(e.finance_relieved) + ')</div>' +
      '<div>Finance costs to carry forward</div><div>' + esc(e.finance_unused_cf) + '</div></div>' : '') + '</div>' +
    (e.paye ? '<p class="small">' + esc(e.paye.text) + '</p>' : '') + slCard(s.student_loan) + cgtCard(s.cgt) +
    '<div class="two"><div><h3>Profit</h3><div class="kv small"><div>Share of rent and other income</div><div>' + esc(f.income) + '</div>' +
    '<div>Share of allowable costs</div><div>' + esc(f.expenses) + '</div><div>Profit using costs</div><div>' + esc(f.profit_with_expenses) + '</div>' +
    '<div>Profit using the £1,000 allowance</div><div>' + esc(f.profit_with_allowance) + '</div><div>Losses brought forward used</div><div>' + esc(f.loss_used) + '</div>' +
    '<div><b>Taxable property profit</b></div><div><b>' + esc(f.taxable_profit) + '</b></div><div>Loss to carry forward</div><div>' + esc(f.loss_cf) + '</div>' +
    '<div>Share of residential finance costs</div><div>' + esc(f.finance_costs) + '</div></div></div>' +
    '<div><h3>SA105 UK property boxes</h3><table class="grid boxes"><tbody>' + s.boxes.map(b => '<tr data-box="' + esc(b.box) + '" data-bperson="' + pid + '" data-byear="' + esc(s.tax_year) + '"><td class="num" style="width:50px">' + esc(b.box) + '</td><td>' + esc(b.label) + (b.check ? ' ' + pill('check') : '') + '</td><td class="num" style="width:90px">' + (b.box === '1' ? '' : '£') + b.pounds.toLocaleString('en-GB') + '</td></tr>').join('') + '</tbody></table>' +
    '<p class="muted small">' + esc(s.boxes_note) + '</p></div></div>' +
    (s.notes.length || s.mtd ? '<h3>Notes</h3><ul>' + s.notes.map(n => '<li>' + esc(n) + '</li>').join('') + (s.mtd ? '<li>Making Tax Digital: ' + esc(s.mtd.text) + ' <span class="muted small">(' + esc(s.mtd.source) + ')</span></li>' : '') + '</ul>' : '') +
    '<p class="muted small">This is a working summary from your records, not a tax return. It does not submit anything to HMRC. Check the figures with your accountant or HMRC guidance.</p></div>';
}

// 0.16.0: Capital Gains Tax on property sold in the year (details on the property's Selling tab)
function cgtCard(y) {
  if (!y) return '';
  return '<div class="estimate"><div><div class="muted">Capital Gains Tax on property sold in ' + esc(y.tax_year) + '</div><div class="big">' + esc(y.text || 'Unknown') + ' ' + statusPill(y.status) + '</div>' +
    '<p class="muted">' + esc(y.why || '') + '</p></div><div class="kv small">' + y.lines.map(l => '<div>' + esc(l.property) + ', ' + ukDate(l.sold_on) + '</div><div>gain ' + esc(l.net) +
    (y.pence > 0 ? ' · report and pay by ' + ukDate(l.deadline) : '') + '</div>').join('') + '</div></div>';
}

// 0.15.0: the extra student loan repayment the property causes through Self Assessment
function slCard(sl) {
  if (!sl) return '';
  const plan = esc(sl.plan) + (sl.plan_basis === 'Assumed' ? ' ' + pill('Assumed', 'warn') : '');
  return '<div class="estimate"><div><div class="muted">Extra student loan repayment from property (' + plan + ')</div><div class="big">' + esc(sl.text) + ' ' + statusPill(sl.status) + '</div>' +
    '<p class="muted">' + esc(sl.why || '') + '</p></div>' +
    (sl.pence != null ? '<div class="kv small"><div>Repayment with the property</div><div>' + esc(sl.with_prop) + '</div><div>Without it</div><div>' + esc(sl.without_prop) + '</div>' +
      sl.lines.map(l => '<div>' + esc(l.plan) + ': ' + esc(l.rate) + ' over ' + esc(l.threshold) + '</div><div>' + esc(l.extra) + '</div>').join('') +
      (sl.with_tax ? '<div><b>Tax and student loan from property</b></div><div><b>' + esc(sl.with_tax) + '</b></div>' : '') + '</div>' : '') + '</div>' +
    (sl.notes.length ? '<ul class="small">' + sl.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
    '<p class="muted small">' + esc(sl.source) + (sl.threshold_source ? '. Thresholds: ' + esc(sl.threshold_source) : '') + '</p>';
}

function yearEdit(s) {
  const map = { other: 'other_income_p', other_status: 'other_income_status', loss_bf: 'loss_bf_p', fc_bf: 'fc_bf_p', allow: 'use_allowance', relief: 'relief_p', cgt_loss: 'cgt_loss_bf_p', other_gains: 'other_gains_p', interest: 'interest_p', dividends: 'dividends_p' };
  return async (row, key, value) => {
    const values = { [map[key]]: value };
    if (key === 'other' && value.trim() !== '' && s.inputs.other_income_status === 'unknown') values.other_income_status = 'known';
    await api('POST', 'record', { action: 'year', person_id: s.person.id, tax_year: s.tax_year, values });
    toast('Saved. It can be put back from the History of changes.');
    render();
  };
}
