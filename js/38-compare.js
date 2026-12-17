/* BMPropertyOS 0.51.0: Compare with the accountants (Tax area). For one owner and tax year, type the accountants'
   figures (from their draft return or tax computation) beside the program's own, box by box. Each line shows Same,
   Rounding only or Differs, and a likely reason found by fixed rules from your records (bmpos/return_compare.py).
   Nothing here changes a figure in your records, and nothing is sent to HMRC. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'sa100') + 1, 0, ['compare', 'Compare with the accountants']);
NAV_ICON.compare = '⇄';
const CMP = { year: null, person: null };
const CMP_PILL = { 'Same': 'ok', 'Rounding only': 'ok', 'Differs': 'bad', 'Program has no figure': 'warn', 'Accountants only': 'warn', 'Not entered': '' };
const CMP_FORMS = [['SA105', 'SA105 UK property'], ['SA102', 'SA102 Employment (all jobs together)'], ['SA100', 'SA100 Interest and dividends'], ['Calculation', 'The tax calculation']];

const cmpMoney = p => (p < 0 ? '-' : '') + pounds(Math.abs(p));
const cmpIn = p => p == null ? '' : (p / 100).toFixed(2);

SCREEN_FN.compare = async main => {
  const qs = [];
  if (CMP.year) qs.push('year=' + encodeURIComponent(CMP.year));
  if (CMP.person) qs.push('person=' + CMP.person);
  const d = await api('GET', 'compare' + (qs.length ? '?' + qs.join('&') : ''));
  CMP.year = d.year; CMP.person = d.person_id;
  const years = d.tax_years.includes(d.year) ? d.tax_years : d.tax_years.concat([d.year]);
  let h = '<div class="hero"><div><div class="sub">When the accountants prepare the return</div><h1>Compare with the accountants</h1></div>' +
    '<div class="row">' + (d.people.length ? '<label>Owner <select id="cmpP">' + d.people.map(p => '<option value="' + p.id + '"' + (p.id === d.person_id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    '<label>Tax year <select id="cmpY">' + years.map(y => '<option' + (y === d.year ? ' selected' : '') + '>' + esc(y) + '</option>').join('') + '</select></label>' +
    '<button class="ghost noprint" id="cmpPrint">Print or save as PDF</button></div></div>';
  if (!d.people.length) { main.innerHTML = h + '<p>Add an owner on Owners and tax first.</p>'; return cmpWire(main, d); }
  const r = d.rep, s = r.summary;
  h += '<div class="card"><div class="row between"><h3>' + esc(r.person) + ', ' + esc(r.tax_year) + '</h3><div>' + pill('Working figures, not sent to HMRC', 'warn') + '</div></div>' +
    '<p class="big" id="cmpHead">' + esc(s.headline) + '</p>' +
    '<p>' + s.compared + ' line' + (s.compared === 1 ? '' : 's') + ' compared: ' + s.same + ' the same, ' + s.differs + ' different' +
    (s.unexplained ? ', <b>' + s.unexplained + ' with no reason found</b> (questions for the accountants)' : '') +
    (s.program_missing ? ', ' + s.program_missing + ' where the program has no figure yet' : '') + '.' +
    (s.profit_difference_p ? ' The differences move the property profit by ' + esc(cmpMoney(s.profit_difference_p)) + '.' : '') + '</p>' +
    '<p class="small muted">Type the accountants\' figures from their draft return (SA100, SA105) or their tax computation, then press Save. ' +
    'Leave a box empty if they did not give it. Box figures on the return are whole pounds, so a difference under £1 is rounding. ' +
    'The program\'s own figures: ' + esc(r.program_why || 'not worked out yet') + '</p></div>';
  CMP_FORMS.forEach(([form, title]) => {
    const lines = r.lines.filter(l => l.form === form);
    h += '<div class="card"><h3>' + esc(title) + '</h3><table class="grid cmp"><thead><tr><th style="width:60px">Box</th><th>What</th><th class="num">Program</th>' +
      '<th class="num">Accountants</th><th class="num">Difference</th><th>Status</th><th>Likely reason</th></tr></thead><tbody>' +
      lines.map(l => '<tr' + (l.status === 'Not entered' ? ' class="muted"' : '') + '><td>' + esc(l.box) + '</td><td>' + esc(l.label) + '</td>' +
        '<td class="num">' + (l.app_p == null ? '<span class="muted">None yet</span>' : esc(pounds(l.app_p))) + '</td>' +
        '<td class="num">' + (isAdmin() ? '<input class="cmpIn" data-k="' + esc(l.key) + '" data-was="' + cmpIn(l.accountant_p) + '" value="' + cmpIn(l.accountant_p) + '" inputmode="decimal" style="width:110px;text-align:right">' : esc(pounds(l.accountant_p))) + '</td>' +
        '<td class="num">' + (l.difference_p ? esc((l.difference_p > 0 ? '+' : '') + cmpMoney(l.difference_p)) : '') + '</td>' +
        '<td>' + (l.status === 'Not entered' ? '' : pill(l.status, CMP_PILL[l.status])) + '</td>' +
        '<td class="small">' + l.reasons.map(x => esc(x.text) + ' <span class="muted">(' + esc(x.sure) + ')</span>').join('<br>') +
        (l.source ? '<div class="muted">From: ' + esc(l.source) + '</div>' : '') + '</td></tr>').join('') +
      '</tbody></table></div>';
  });
  if (isAdmin()) h += '<div class="card noprint"><div class="row"><button id="cmpSave">Save the accountants\' figures</button>' +
    '<span class="small muted">Each change is kept in the History of changes and can be put back.</span></div></div>';
  h += '<div class="card"><p class="small muted">' + esc(r.note) + ' A difference is not a mistake by either side: the reasons are found by fixed rules ' +
    'from your own records and say how sure they are (Fits exactly, Likely, Possible). Box numbers as on the 2025-26 forms.</p></div>';
  main.innerHTML = h;
  cmpWire(main, d);
  const save = $('#cmpSave');
  if (save) save.onclick = async () => {
    const figs = {};
    main.querySelectorAll('.cmpIn').forEach(i => { if (i.value.trim() !== i.dataset.was) figs[i.dataset.k] = i.value.trim().replace(/[£,]/g, ''); });
    if (!Object.keys(figs).length) return toast('Nothing has changed.');
    const v = await ask('Save the accountants\' figures', Object.keys(figs).length + ' figure(s) changed.', [
      { name: 'source', label: 'Taken from (for example "Draft return, 12 January 2027")' },
      { name: 'reason', label: 'Reason', required: true, value: 'Accountants\' figures' }], 'Save');
    if (!v) return;
    try {
      const res = await api('POST', 'compare', { person_id: d.person_id, tax_year: d.year, figures: figs, source: v.source, reason: v.reason });
      toast(res.saved + ' saved. They can be put back from the History of changes.'); render();
    } catch (x) { toast(x.message, true); }
  };
};

function cmpWire(main, d) {
  const p = $('#cmpP'), y = $('#cmpY'), pr = $('#cmpPrint');
  if (p) p.onchange = () => { CMP.person = +p.value; render(); };
  if (y) y.onchange = () => { CMP.year = y.value; render(); };
  if (pr) pr.onclick = () => window.print();
}
