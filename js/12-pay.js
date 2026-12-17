/* BMPropertyOS 0.13.0: Pay and other income, and the two tax years.
   - Pay and other income: payslips and P60s read from their PDFs (bmpos/paydocs.py), checked and ticked before
     anything is saved; or typed in. The year's total (bmpos/pay.py) feeds Owners and tax.
   - The year bar on every screen: the return being prepared and the day-to-day year. Records always go to the tax
     year of their own date. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'owners') + 1, 0, ['pay', 'Pay and other income']);
NAV_GROUPS.find(g => g[0] === 'Tax')[1].splice(1, 0, 'pay');
NAV_ICON.pay = '₤';
const PY = { year: null, person: null, docs: null };
const PAY_STATE = { known: ['Known', 'ok'], estimated: ['Estimate', 'warn'] };

SCREEN_FN.pay = async main => {
  const qs = [];
  if (PY.year) qs.push('year=' + encodeURIComponent(PY.year));
  if (PY.person) qs.push('person=' + PY.person);
  const d = await api('GET', 'pay' + (qs.length ? '?' + qs.join('&') : ''));
  PY.year = d.year; PY.person = d.person_id;
  const years = d.tax_years.includes(d.year) ? d.tax_years : d.tax_years.concat([d.year]);
  let h = '<div class="hero"><div><div class="sub">Salary, bonuses, P60s, benefits and pensions: needed for the tax on the property</div><h1>Pay and other income</h1></div>' +
    '<div class="row">' + (d.people.length ? '<label>Owner <select id="pyP">' + d.people.map(p => '<option value="' + p.id + '"' + (p.id === d.person_id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    '<label>Tax year <select id="pyY">' + years.sort().map(y => '<option value="' + esc(y) + '"' + (y === d.year ? ' selected' : '') + '>' + esc(y + (d.years && y === d.years.return_year ? ' (return being prepared)' : d.years && y === d.years.current ? ' (this year)' : '')) + '</option>').join('') + '</select></label></div></div>';
  if (!d.people.length) { main.innerHTML = h + '<p>Add an owner on Owners and tax first.</p>'; return wirePay(main, d); }

  if (isAdmin()) {
    h += '<div class="card"><div class="row between"><h3>Bring in payslips and P60s</h3>' +
      '<label class="button">Choose PDF files…<input type="file" id="pyFiles" accept=".pdf,application/pdf" multiple hidden></label></div>' +
      '<p class="muted small">The program reads the pay figures from each PDF and shows them here. Nothing is saved until you tick and press Save. ' +
      'Only the figures, dates and employer are kept (never your National Insurance number, tax code or address). A scanned slip or a password-protected PDF cannot be read: type those in with "Add by hand".</p>' +
      '<div id="pyReview">' + (PY.docs ? reviewHtml(d) : '') + '</div></div>';
  }

  const t = d.total;
  h += '<div class="card"><div class="row between"><h3>' + esc(d.people.find(p => p.id === d.person_id).name) + ': pay and other income, ' + esc(d.year) + '</h3>' +
    (t.has_records ? '<div><span class="big">' + esc(t.total) + '</span> ' + pill(PAY_STATE[t.status][0], PAY_STATE[t.status][1]) + '</div>' : '') + '</div>';
  if (!t.has_records) {
    h += '<p>No pay records for ' + esc(d.year) + ' yet. Bring in the P60 (after the year) or the latest payslip (during it). Until then Owners and tax uses the figure typed on the owner\'s row.</p>';
  } else {
    h += t.employments.map(e => '<div class="paybox"><div class="row between"><b>' + esc(e.employer) + (e.paye_ref ? ' <span class="muted small">PAYE ref ' + esc(e.paye_ref) + '</span>' : '') + '</b><span>' + esc(e.amount) + ' ' + pill(PAY_STATE[e.status][0], PAY_STATE[e.status][1]) + '</span></div>' +
      '<table class="grid"><tbody>' + e.lines.map(l => '<tr><td>' + esc(l.what) + '</td><td class="num" style="width:130px">' + esc(l.amount) + '</td><td style="width:110px">' + (l.basis === 'known' ? '' : pill('Estimate', 'warn')) + '</td></tr>').join('') +
      '<tr><td class="muted">Tax taken through PAYE' + (e.tax_complete ? '' : ' (so far)') + '</td><td class="num muted">' + esc(e.tax) + '</td><td></td></tr></tbody></table></div>').join('') +
      (t.others.length ? '<div class="paybox"><b>Other taxable income</b><table class="grid"><tbody>' + t.others.map(o => '<tr><td>' + esc(o.kind) + ': ' + esc(o.what) + ' (' + esc(ukDate(o.date)) + ')</td><td class="num" style="width:130px">' + esc(o.amount) + '</td><td style="width:110px">' + (o.basis === 'known' ? '' : pill('Estimate', 'warn')) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      (t.notes.length ? '<ul class="small">' + t.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
      '<p class="muted small">Pay goes in the tax year it was paid. Without a P60 the year is an estimate: the payslip year-to-date figure, then the rest of the year at your latest regular pay (or the expected pay, if you add a pay rise), with no further bonuses assumed. This total is the "other income" on Owners and tax for ' + esc(d.year) + '.</p>';
  }
  h += '</div>';

  h += '<div class="card"><div class="row between"><h3>Records for ' + esc(d.year) + '</h3>' + (isAdmin() ? '<div class="row"><button id="pyRise">Add a pay rise (expected pay)</button><button id="pyAdd">Add by hand</button></div>' : '') + '</div>' +
    (d.records.length ? grid('payGrid', [
      { key: 'kind', label: 'Kind', width: 150, edit: true, opts: d.kinds },
      { key: 'employer', label: 'Employer or payer', width: 220, edit: true },
      { key: 'date', label: 'Date paid', width: 100, edit: true, render: r => ukDate(r.date) + (r.date_to ? ' to ' + ukDate(r.date_to) : '') },
      { key: 'amount', label: 'Taxable pay', width: 110, edit: true, num: true, raw: r => poundsRaw(r.amount_p), render: r => pounds(r.amount_p) + (r.kind === 'Expected pay' ? ' a year' : '') },
      { key: 'tax', label: 'Tax', width: 100, edit: true, num: true, raw: r => poundsRaw(r.tax_p), render: r => pounds(r.tax_p) },
      { key: 'ytd', label: 'Year to date', width: 110, edit: true, num: true, raw: r => poundsRaw(r.ytd_p), render: r => pounds(r.ytd_p) },
      { key: 'ytd_tax', label: 'Tax to date', width: 100, edit: true, num: true, raw: r => poundsRaw(r.ytd_tax_p), render: r => pounds(r.ytd_tax_p) },
      { key: 'bonus', label: 'Bonus in it', width: 100, edit: true, num: true, raw: r => poundsRaw(r.bonus_p), render: r => pounds(r.bonus_p) },
      { key: 'source', label: 'Read from', width: 200, render: r => esc(r.source || 'typed in') },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-arch="' + r.id + '">Archive</button>' : '' }],
      d.records, isAdmin() ? editRec('pay', { amount: 'amount_p', tax: 'tax_p', ytd: 'ytd_p', ytd_tax: 'ytd_tax_p', bonus: 'bonus_p' }) : null)
      : '<p class="muted">None yet.</p>') + '</div>';
  main.innerHTML = h;
  wirePay(main, d);
};

function reviewHtml(d) {
  const opts = d.people.map(p => [p.id, p.name]);
  return '<table class="grid review"><thead><tr><th style="width:44px">Save</th><th>Document</th><th style="width:150px">Whose</th><th>Employer</th><th style="width:105px">Date paid</th>' +
    '<th class="num" style="width:110px">Taxable pay</th><th class="num" style="width:95px">Tax</th><th class="num" style="width:110px">Year to date</th><th class="num" style="width:95px">Tax to date</th><th class="num" style="width:95px">Bonus</th></tr></thead><tbody>' +
    PY.docs.map((r, i) => {
      if (!r.kind) return '<tr><td></td><td colspan="9"><b>' + esc(r.file) + '</b> ' + pill('Not read', 'bad') + ' <span class="small">' + esc(r.error || '') + '</span>' + (isAdmin() ? ' <button data-typein="' + i + '">Type it in…</button>' : '') + '</td></tr>';
      const blocked = r.already ? 'Brought in already.' : r.same_as ? 'The same document as ' + r.same_as + '.' : '';
      const inp = (k, v, w) => '<input data-i="' + i + '" data-k="' + k + '" value="' + esc(v == null ? '' : v) + '" style="width:' + (w || 95) + 'px">';
      const money_ = k => inp(k, r[k] == null ? '' : (r[k] / 100).toFixed(2));
      const ok = !blocked && r.person_id && r.amount_p != null && r.date && r.employer;
      if (r.tick === undefined) r.tick = !!ok;
      return '<tr><td><input type="checkbox" data-tick="' + i + '"' + (r.tick ? ' checked' : '') + (blocked ? ' disabled' : '') + ' style="width:auto"></td>' +
        '<td><b>' + esc(r.file) + '</b><div class="small">' + pill(r.kind, '') + (r.kind === 'P60' && r.tax_year ? ' for ' + esc(r.tax_year) : '') + (blocked ? ' ' + pill(blocked, 'warn') : '') + '</div>' +
        (r.checks || []).map(c => '<div class="small ok">✓ ' + esc(c) + '</div>').join('') + (r.notes || []).map(n => '<div class="small warn">' + esc(n) + '</div>').join('') +
        (r.how_year ? '<div class="small muted">Year from ' + esc(r.how_year) + '</div>' : '') + (r.how_date ? '<div class="small muted">Date from ' + esc(r.how_date) + '</div>' : '') + '</td>' +
        '<td><select data-i="' + i + '" data-k="person_id"><option value="">Choose…</option>' + opts.map(o => '<option value="' + o[0] + '"' + (o[0] === r.person_id ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></td>' +
        '<td>' + inp('employer', r.employer, 190) + (r.paye_ref ? '<div class="small muted">PAYE ref ' + esc(r.paye_ref) + '</div>' : '') + '</td>' +
        '<td>' + inp('date', ukDate(r.date), 95) + '</td><td class="num">' + money_('amount_p') + '</td><td class="num">' + money_('tax_p') + '</td>' +
        '<td class="num">' + (r.kind === 'Payslip' ? money_('ytd_p') : '') + '</td><td class="num">' + (r.kind === 'Payslip' ? money_('ytd_tax_p') : '') + '</td><td class="num">' + (r.kind === 'Payslip' ? money_('bonus_p') : '') + '</td></tr>';
    }).join('') + '</tbody></table>' +
    '<div class="row"><label style="flex:1">Reason <input id="pyReason" placeholder="For example: P60s from Google Drive, checked against the PDFs"></label><button class="primary" id="pySave">Save the ticked documents</button><button id="pyClear">Clear</button></div>';
}

function wirePay(main, d) {
  const p = $('#pyP'), y = $('#pyY');
  if (p) p.onchange = () => { PY.person = +p.value; render(); };
  if (y) y.onchange = () => { PY.year = y.value; render(); };
  const f = $('#pyFiles');
  if (f) f.onchange = async () => {
    const files = [];
    for (let i = 0; i < f.files.length; i++) files.push({ field: 'file' + i, filename: f.files[i].name, b64: await fileToB64(f.files[i]) });
    if (!files.length) return;
    try { const r = await api('POST', 'pay', { action: 'read' }, files); PY.docs = r.documents; render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-k]', main).forEach(el => { el.onchange = () => {
    const r = PY.docs[+el.dataset.i], k = el.dataset.k, v = el.value.trim();
    if (k === 'person_id') r.person_id = v ? +v : null;
    else if (k === 'date') r.date = v;
    else if (k.endsWith('_p')) r[k] = v === '' ? null : Math.round(parseFloat(v.replace(/[£,]/g, '')) * 100);
    else r[k] = v;
  }; });
  $$('[data-tick]', main).forEach(el => { el.onchange = () => { PY.docs[+el.dataset.tick].tick = el.checked; }; });
  const sv = $('#pySave');
  if (sv) sv.onclick = async () => {
    const items = PY.docs.filter(r => r.kind && r.tick).map(r => ({ person_id: r.person_id, employer: r.employer, paye_ref: r.paye_ref, kind: r.kind, date: r.date, freq: r.freq,
      amount_p: r.amount_p == null ? '' : (r.amount_p / 100).toFixed(2), tax_p: r.tax_p == null ? '' : (r.tax_p / 100).toFixed(2),
      ytd_p: r.ytd_p == null ? '' : (r.ytd_p / 100).toFixed(2), ytd_tax_p: r.ytd_tax_p == null ? '' : (r.ytd_tax_p / 100).toFixed(2),
      bonus_p: r.bonus_p == null ? '' : (r.bonus_p / 100).toFixed(2), source: r.file, file_sha: r.file_sha }));
    try {
      const res = await api('POST', 'pay', { action: 'save', items, reason: $('#pyReason').value });
      toast('Saved ' + res.saved + ' document' + (res.saved === 1 ? '' : 's') + ' (tax year' + (res.years.length === 1 ? ' ' : 's ') + res.years.join(', ') + ', by their dates). They can be put back from the History of changes.');
      PY.docs = null; render();
    } catch (x) { toast(x.message, true); }
  };
  const cl = $('#pyClear');
  if (cl) cl.onclick = () => { PY.docs = null; render(); };
  const fields = (r, kind) => [
    { name: 'kind', label: 'Kind', type: 'select', opts: d.kinds, value: kind || 'Payslip' },
    { name: 'employer', label: 'Employer or payer', required: true, value: (r && r.employer) || '' },
    { name: 'date', label: kind === 'Expected pay' ? 'From (dd/mm/yyyy)' : 'Date paid (dd/mm/yyyy; a P60: 05/04 of the year it ends)', required: true },
    kind === 'Expected pay' ? { name: 'date_to', label: 'Until (dd/mm/yyyy, empty if no end)' } : { name: 'tax_p', label: 'Tax deducted (£)' },
    { name: 'amount_p', label: kind === 'Expected pay' ? 'Taxable pay a year (£), after any pension taken before tax' : 'Taxable pay (£)', required: true },
    { name: 'notes', label: 'Notes' }];
  const add = async (kind, src) => {
    const v = await ask(kind === 'Expected pay' ? 'Add a pay rise (expected pay)' : 'Add pay by hand',
      kind === 'Expected pay' ? 'The pay you expect from a date (for example after a pay rise). It is used to estimate the rest of the year after your latest payslip.' :
        'For ' + esc(d.people.find(x => x.id === d.person_id).name) + '. It goes in the tax year of its date.', fields(null, kind), 'Add');
    if (!v) return;
    v.person_id = d.person_id;
    if (src) v.source = src + ' (typed in)';
    try { const r = await rec('add', 'pay', v); yearNotice(r, 'Added'); render(); } catch (x) { toast(x.message, true); }
  };
  const ad = $('#pyAdd'), rs = $('#pyRise');
  if (ad) ad.onclick = () => add('Payslip');
  if (rs) rs.onclick = () => add('Expected pay');
  $$('[data-typein]', main).forEach(b => { b.onclick = () => add('Payslip', PY.docs[+b.dataset.typein].file); });
  setTimeout(() => $$('[data-arch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('pay', +b.dataset.arch, 'this pay record')) render(); }; }), 0);
}

/* from Owners and tax: "Pay records" opens this screen for that owner and year */
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-topay]');
  if (!a) return;
  PY.person = +a.dataset.topay; PY.year = (typeof P !== 'undefined' && P.tyear) || null; S.screen = 'pay'; render();
});

/* ---------------------------------------------------------------- the year bar */
const YB = { d: null, at: 0 };
async function yearBar() {
  try { if (!YB.d || Date.now() - YB.at > 60000) { YB.d = await api('GET', 'years'); YB.at = Date.now(); } } catch (e) { return; }
  const y = YB.d, page = document.querySelector('.page');
  if (!page || document.getElementById('yearBar')) return;
  const filed = y.filed_years.includes(y.return_year);
  const bar = document.createElement('div');
  bar.id = 'yearBar'; bar.className = 'yearbar noprint';
  bar.innerHTML = '<span>Return being prepared: <b>' + esc(y.return_year) + '</b> ' + (filed ? pill('ticked as filed', 'ok') : '<span class="muted">(online by ' + esc(longDate(y.deadline)) + ')</span>') + '</span>' +
    '<span>Day-to-day year: <b>' + esc(y.current) + '</b></span><span class="muted">Everything goes in the tax year of its own date.</span>' +
    (isAdmin() ? '<a id="ybChange">Change the return year</a>' : '');
  page.insertBefore(bar, page.querySelector('main'));
  const c = $('#ybChange');
  if (c) c.onclick = async () => {
    const opts = [['', 'Automatic: the year before this one (' + (+y.current.slice(0, 4) - 1) + '-' + y.current.slice(2, 4) + ')']].concat(y.tax_years.map(t => [t, t]));
    const v = await ask('Return being prepared', 'The tax screens (Owners and tax, Pay and other income, Quarters and year end, Accountant packs) open on this year. It does not move any record: everything stays in the tax year of its own date.',
      [{ name: 'value', label: 'Tax year', type: 'select', opts, value: y.return_auto ? '' : y.return_year }, { name: 'reason', label: 'Reason', required: true }], 'Save');
    if (!v) return;
    try {
      await api('POST', 'settings', { key: 'return_year', value: v.value, reason: v.reason });
      YB.d = null;
      if (typeof P !== 'undefined') { P.tyear = null; }
      PY.year = null; if (typeof YE !== 'undefined') YE.year = null; if (typeof PK !== 'undefined') PK.year = null;
      toast('Saved. It can be put back from the History of changes.'); render();
    } catch (x) { toast(x.message, true); }
  };
}

