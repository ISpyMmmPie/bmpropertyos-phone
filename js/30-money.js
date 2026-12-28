/* 0.39.0: Money in and out rebuilt. A summary strip (money in, costs, mortgage interest, what is left), a bar for
   each month (click one to see only that month), filter chips and a search, the payments grouped by month with
   their subtotals, and a side panel to see and change one payment (with its documents). The spreadsheet view of
   0.3.0 to 0.38.0 is kept as "Spreadsheet view" (edit in place, as before). Totals come from the server
   (bmpos/moneyview.py); nothing is worked out differently from the tax summary. */

const MONEY_SHEET = SCREEN_FN.money;            // the spreadsheet view, with its Documents buttons (26-docs.js)
const MKIND = { in: ['Money in', 'ok'], out: ['Costs', 'bad'], fin: ['Mortgage interest', 'warn'], cap: ['Capital (not a cost)', ''], move: ['Agent transfers', ''] };
/* MONTHS (Jan to Dec) comes from 07-look.js */
const mMonth = m => MONTHS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const pShort = p => (Math.round(p / 100) < 0 ? '−' : '') + '£' + Math.abs(Math.round(p / 100)).toLocaleString('en-GB');

function moneyChart(months, sel) {
  const max = Math.max(1, ...months.map(m => Math.max(m.in_p, m.out_p + m.fin_p)));
  const W = 52, H = 120;
  const bars = months.map((m, i) => {
    const hi = Math.round(m.in_p / max * H), ho = Math.round((m.out_p + m.fin_p) / max * H), x = i * W + 8, on = sel === m.month;
    return '<g class="mbar' + (on ? ' on' : '') + (sel && !on ? ' dim' : '') + '" data-month="' + m.month + '" style="cursor:pointer">' +
      '<title>' + mMonth(m.month) + ': in ' + pounds(m.in_p) + ', out ' + pounds(m.out_p + m.fin_p) + '</title>' +
      '<rect x="' + (i * W) + '" y="0" width="' + W + '" height="' + (H + 34) + '" fill="transparent"/>' +
      '<rect x="' + x + '" y="' + (H - hi) + '" width="16" height="' + hi + '" rx="2" fill="var(--ok)"/>' +
      '<rect x="' + (x + 18) + '" y="' + (H - ho) + '" width="16" height="' + ho + '" rx="2" fill="var(--bad)"/>' +
      '<text x="' + (x + 17) + '" y="' + (H + 16) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + MONTHS[+m.month.slice(5, 7) - 1] + '</text>' +
      '<text x="' + (x + 17) + '" y="' + (H + 29) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + m.month.slice(2, 4) + '</text></g>';
  }).join('');
  return '<svg class="mchart" viewBox="0 0 ' + (months.length * W) + ' ' + (H + 34) + '" role="img" aria-label="Money in and out by month">' +
    '<line x1="0" y1="' + H + '" x2="' + (months.length * W) + '" y2="' + H + '" stroke="var(--line)"/>' + bars + '</svg>';
}

/* 0.72.1: whether a payment's amount is known (the default), an estimate or an assumption (records.py entry.basis) */
const AMT_BASES = [['known', 'Known'], ['estimated', 'Estimated'], ['assumed', 'Assumed']];

function moneyDrawer(r, after) {
  closeMoneyDrawer();
  const cats = P.data.categories.map(c => [c.code, c.label]);
  const props = P.data.properties.map(p => [p.id, p.ref || p.address]);
  const tens = [['', '(none)']].concat(P.data.tenancies.filter(t => t.property_id === r.property_id).map(t => [t.id, t.tenants]));
  const c = catOf(r.cat), admin = isAdmin();
  const sel = (name, opts, v) => '<select name="' + name + '"' + (admin ? '' : ' disabled') + '>' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  const inp = (name, v, type) => '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(v == null ? '' : v) + '"' + (admin ? '' : ' readonly') + '>';
  const d = document.createElement('aside');
  d.id = 'mdrawer'; d.className = 'drawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'One payment');
  d.innerHTML = '<div class="row between"><h2>' + (c.kind === 'in' ? 'Money in' : 'Money out') + '</h2><button id="mdClose" aria-label="Close">Close</button></div>' +
    '<div class="big ' + (c.kind === 'in' ? 'in' : '') + '">' + pounds(r.amount_p) + '</div>' +
    '<p class="muted small">' + esc(c.label) + (c.box ? ' · goes in box ' + esc(c.box) + ' of the property pages' : c.kind === 'cap' ? ' · not a cost on the tax return' : c.kind === 'move' ? ' · not income or a cost' : '') + '</p>' +
    '<div class="form">' +
    '<label>Date' + inp('date', r.date, 'date') + '</label>' +
    '<label>Property' + sel('property_id', props, r.property_id) + '</label>' +
    '<label>Category' + sel('cat', cats, r.cat) + '</label>' +
    '<label>Amount (£)' + inp('amount_p', poundsRaw(r.amount_p)) + '</label>' +
    '<label>Amount is' + sel('basis', AMT_BASES, r.basis || 'known') + '</label>' +
    '<label>Paid to or from' + inp('payee', r.payee) + '</label>' +
    '<label>Description' + inp('description', r.description) + '</label>' +
    '<label>Tenancy' + sel('tenancy_id', tens, r.tenancy_id) + '</label>' +
    (admin ? '<label>Reason for a change' + inp('reason', '') + '</label>' : '') + '</div>' +
    (r.bank ? '<p class="small"><span class="pill ok">✓ in bank</span> matched to a line of ' + esc(r.bank.account) + ' on ' + ukDate(r.bank.date) + '.</p>' : '') +
    (r.job_id ? '<p class="small">On a repair job. <a id="mdJob">Open Repairs</a></p>' : (r.cat === 'repairs' || r.cat === 'replace') ? '<p class="small muted">Shows in Repairs, under bills not on a job. <a id="mdJob">Open Repairs</a></p>' : '') +
    (r.source ? '<p class="muted small">Brought in from: ' + esc(r.source) + '</p>' : '') +
    (r.basis ? '<p class="small"><span class="pill warn">' + esc(r.basis) + '</span> amount' + (admin ? '. Once you have the real figure, correct the amount and set "Amount is" to Known.' : '') + '</p>' : '') +
    '<div class="row">' + (admin ? '<button class="primary" id="mdSave">Save changes</button>' : '') +
    '<button id="mdDocs">Documents</button>' + (admin ? '<button id="mdArch">Archive</button>' : '') + '</div>' +
    '<p class="muted small">Changes are kept in the History of changes and can be put back.</p>';
  document.body.appendChild(d);
  $('#mdClose').onclick = closeMoneyDrawer;
  d.onkeydown = e => { if (e.key === 'Escape') closeMoneyDrawer(); };
  $('#mdDocs').onclick = () => docDialog('entry', r.id, 'Documents for this payment');
  const mj = $('#mdJob'); if (mj) mj.onclick = () => { closeMoneyDrawer(); S.screen = 'repairs'; render(); };
  const sv = $('#mdSave');
  if (sv) sv.onclick = async () => {
    const vals = {};
    ['date', 'property_id', 'cat', 'amount_p', 'basis', 'payee', 'description', 'tenancy_id'].forEach(k => {
      const now = $('[name="' + k + '"]', d).value, was = k === 'amount_p' ? poundsRaw(r.amount_p) : k === 'basis' ? (r.basis || 'known') : (r[k] == null ? '' : String(r[k]));
      if (now !== was) vals[k] = now;
    });
    if (!Object.keys(vals).length) { toast('Nothing changed.'); return; }
    try { const res = await rec('update', 'entry', vals, r.id, $('[name="reason"]', d).value); yearNotice(res, 'Saved'); closeMoneyDrawer(); after(); }
    catch (x) { toast(x.message, true); }
  };
  const ar = $('#mdArch');
  if (ar) ar.onclick = async () => { if (await archiveIt('entry', r.id, 'this payment')) { closeMoneyDrawer(); after(); } };
  $('[name="date"]', d).focus();
}
function closeMoneyDrawer() { const d = $('#mdrawer'); if (d) d.remove(); $$('.mrow.on').forEach(x => x.classList.remove('on')); }

async function moneyAdd(pid) {
  const props = P.data.properties.map(p => [p.id, p.ref || p.address]);
  const cats = P.data.categories.map(c => [c.code, c.label]);
  const today = new Date().toISOString().slice(0, 10);
  const v = await ask('Record money in or out', 'Enter the whole amount; each owner\'s share is worked out from the shares. Mortgage interest has its own category (it gives a tax reduction instead of being a cost); capital repayments are not costs.', [
    { name: 'date', label: 'Date', type: 'date', value: today, required: true }, { name: 'property_id', label: 'Property', type: 'select', opts: props, value: pid },
    { name: 'cat', label: 'Category', type: 'select', opts: cats }, { name: 'amount_p', label: 'Amount (£)', required: true },
    { name: 'basis', label: 'Amount is', type: 'select', opts: AMT_BASES },
    { name: 'payee', label: 'Paid to or from' }, { name: 'description', label: 'Description' }], 'Record');
  if (!v) return;
  if (v.cat === 'rent') {
    const t = P.data.tenancies.filter(x => x.property_id === +v.property_id);
    if (t.length === 1) v.tenancy_id = t[0].id;
  }
  try { const r = await rec('add', 'entry', v); yearNotice(r, 'Recorded'); render(); } catch (x) { toast(x.message, true); }
}

SCREEN_FN.money = async main => {
  closeMoneyDrawer();
  if (P.moneyView === 'sheet') {
    await MONEY_SHEET(main);
    const h = $('h1', main);
    if (h) h.insertAdjacentHTML('afterend', '<button id="mView" class="noprint">Back to the simple view</button>');
    $('#mView').onclick = () => { P.moneyView = 'list'; render(); };
    return;
  }
  await loadP();
  const pid = P.moneyProp || '';
  const m = await api('GET', 'money?year=' + P.year + (pid ? '&property=' + pid : ''));
  const s = m.summary, kind = P.moneyKind || '', cat = P.moneyCat || '', month = P.moneyMonth || '', q = (P.moneyQ || '').toLowerCase();
  const props = P.data.properties.map(p => [p.id, p.ref || p.address]);
  const shown = m.entries.filter(r => {
    const c = catOf(r.cat);
    if (kind && c.kind !== kind) return false;
    if (cat && r.cat !== cat) return false;
    if (month && r.date.slice(0, 7) !== month) return false;
    if (q && ![r.payee, r.description, c.label, poundsRaw(r.amount_p), ukDate(r.date), propName(r.property_id)].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const tile = (k, label, value, note) => '<div class="tile go' + (kind === k ? ' sel' : '') + '" data-kind="' + k + '"><div class="muted">' + label + '</div><div class="big">' + value + '</div><div class="note">' + note + '</div></div>';
  const chips = Object.keys(MKIND).filter(k => s.counts[k]).map(k => '<button class="chip' + (kind === k ? ' on' : '') + '" data-kind="' + k + '">' + MKIND[k][0] + ' <span class="muted">' + s.counts[k] + '</span></button>').join('');
  const catChips = kind ? P.data.categories.filter(c => c.kind === kind && s.by_cat[c.code]).map(c => '<button class="chip small' + (cat === c.code ? ' on' : '') + '" data-cat="' + c.code + '">' + esc(c.label) + ' <span class="muted">' + s.by_cat[c.code] + '</span></button>').join('') : '';
  const groups = {};
  shown.forEach(r => { (groups[r.date.slice(0, 7)] = groups[r.date.slice(0, 7)] || []).push(r); });
  const sign = r => { const k = catOf(r.cat).kind; return k === 'in' ? 'in' : (k === 'out' || k === 'fin') ? 'out' : 'other'; };
  const list = Object.keys(groups).sort().reverse().map(g => {
    const rows = groups[g], tin = rows.filter(r => sign(r) === 'in').reduce((a, r) => a + r.amount_p, 0), tout = rows.filter(r => sign(r) === 'out').reduce((a, r) => a + r.amount_p, 0);
    return '<div class="mgroup"><div class="mhead"><b>' + mMonth(g) + '</b><span class="muted small">' + rows.length + ' payment' + (rows.length === 1 ? '' : 's') + '</span><span class="grow"></span>' +
      (tin ? '<span class="in">in ' + pounds(tin) + '</span>' : '') + (tout ? '<span class="outv">out ' + pounds(tout) + '</span>' : '') + '</div>' +
      rows.map(r => { const c = catOf(r.cat);
        return '<div class="mrow" data-id="' + r.id + '" tabindex="0"><div class="mdate">' + r.date.slice(8, 10) + ' ' + MONTHS[+r.date.slice(5, 7) - 1] + '</div>' +
          '<div class="mwho"><b>' + esc(r.payee || c.label) + '</b><div class="muted small">' + esc(r.description || '') + (r.description ? ' · ' : '') + esc(c.label) + (pid ? '' : ' · ' + esc(propName(r.property_id))) + '</div></div>' +
          (r.basis ? '<span class="pill warn">' + esc(r.basis) + '</span>' : '') +
          (r.bank ? '<span class="pill ok" title="Matched to ' + esc(r.bank.account) + ' on ' + ukDate(r.bank.date) + '">✓ in bank</span>' : '') +
          '<div class="mamt ' + sign(r) + '">' + (sign(r) === 'in' ? '+' : sign(r) === 'out' ? '−' : '') + pounds(r.amount_p) + '</div></div>'; }).join('') + '</div>';
  }).join('');
  main.innerHTML = '<div class="hero"><div><h1>Money in and out</h1><div class="sub">Every payment for your properties, ' + esc(P.year) + '. Click a month or a payment to look closer.</div></div>' +
    '<div class="row">' + yearPicker(render) + '<label class="row inline">Property <select id="propSel" style="width:auto"><option value="">All</option>' +
    props.map(p => '<option value="' + p[0] + '"' + (String(p[0]) === String(pid) ? ' selected' : '') + '>' + esc(p[1]) + '</option>').join('') + '</select></label>' +
    (isAdmin() && props.length ? '<button class="primary" id="addEntry">+ Record money in or out</button>' : '') + '</div></div>' +
    (props.length ? '' : '<p class="pill warn">Add a property first.</p>') +
    '<div class="tiles">' +
      tile('in', 'Money in', pShort(s.in_p), s.counts.in + ' payments: rent and other income') +
      tile('out', 'Costs', pShort(s.out_p), s.counts.out + ' payments you can set against the rent') +
      tile('fin', 'Mortgage interest', pShort(s.fin_p), 'gives a tax reduction, not a cost') +
      '<div class="tile"><div class="muted">Left after costs and interest</div><div class="big' + (s.left_p < 0 ? ' neg' : '') + '">' + (s.left_p < 0 ? '−' : '') + pShort(Math.abs(s.left_p)) + '</div><div class="note">before tax: not the taxable profit</div></div>' +
    '</div>' +
    '<div class="card"><div class="row between"><h3>Each month</h3><span class="muted small"><span class="key in"></span> in <span class="key out"></span> out' + (month ? ' · <a id="mAll">show the whole year</a>' : ' · click a month to see only that month') + '</span></div>' + moneyChart(s.months, month) + '</div>' +
    '<div class="card"><div class="row mfilters">' + (chips ? '<button class="chip' + (!kind ? ' on' : '') + '" data-kind="">All <span class="muted">' + m.entries.length + '</span></button>' + chips : '') +
      '<span class="grow"></span><input id="mSearch" type="search" placeholder="Search payee, description, amount" value="' + esc(P.moneyQ || '') + '" style="width:260px">' +
      '<button id="mView" title="Edit in a grid, as in Excel">Spreadsheet view</button></div>' +
      (catChips ? '<div class="row mfilters">' + catChips + '</div>' : '') +
      (month || kind || cat || q ? '<p class="muted small">Showing ' + shown.length + ' of ' + m.entries.length + (month ? ' · ' + mMonth(month) : '') + ' · <a id="mClear">clear the filters</a></p>' : '') +
      (list || '<p class="muted">Nothing recorded' + (month || kind || q ? ' that matches' : ' in ' + esc(P.year)) + '.</p>') + '</div>' +
    (s.cap_p || s.move_p ? '<p class="muted small">Not counted above: ' + (s.cap_p ? 'capital spend and capital repaid ' + pounds(s.cap_p) + ' (not costs on the tax return; capital spend counts when you sell)' : '') + (s.cap_p && s.move_p ? '; ' : '') + (s.move_p ? 'money moved to or from the letting agent ' + pounds(s.move_p) : '') + '.</p>' : '');
  $('#propSel').onchange = () => { P.moneyProp = $('#propSel').value ? +$('#propSel').value : null; render(); };
  $$('[data-kind]', main).forEach(b => { b.onclick = () => { P.moneyKind = P.moneyKind === b.dataset.kind ? '' : b.dataset.kind; P.moneyCat = ''; render(); }; });
  $$('[data-cat]', main).forEach(b => { b.onclick = () => { P.moneyCat = P.moneyCat === b.dataset.cat ? '' : b.dataset.cat; render(); }; });
  $$('[data-month]', main).forEach(b => { b.onclick = () => { P.moneyMonth = P.moneyMonth === b.dataset.month ? '' : b.dataset.month; render(); }; });
  const all = $('#mAll'); if (all) all.onclick = () => { P.moneyMonth = ''; render(); };
  const clr = $('#mClear'); if (clr) clr.onclick = () => { P.moneyMonth = P.moneyKind = P.moneyCat = P.moneyQ = ''; render(); };
  let t; $('#mSearch').oninput = e => { clearTimeout(t); t = setTimeout(() => { P.moneyQ = e.target.value; render().then(() => { const i = $('#mSearch'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 300); };
  $('#mView').onclick = () => { P.moneyView = 'sheet'; render(); };
  const ae = $('#addEntry'); if (ae) ae.onclick = () => moneyAdd(pid);
  $$('.mrow', main).forEach(el => {
    const open = () => { const r = m.entries.find(x => x.id === +el.dataset.id); closeMoneyDrawer(); el.classList.add('on'); moneyDrawer(r, render); };
    el.onclick = open; el.onkeydown = e => { if (e.key === 'Enter') open(); };
  });
};

document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.nav')) closeMoneyDrawer(); });
