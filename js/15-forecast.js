/* BMPropertyOS 0.19.0: Forecast. The next 12 months of rent, letting agent fees, mortgage payments, other costs and
   tax bills, per property and per owner, worked out from the records (bmpos/forecast.py). What-ifs (a rent change,
   an interest rate change after each fixed rate ends, empty months, a one-off cost) change only what is on screen:
   nothing is saved. Every line says where its figures come from and whether they are known or an estimate. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'checks'), 0, ['forecast', 'Forecast']);
NAV_GROUPS[0][1].splice(NAV_GROUPS[0][1].indexOf('checks'), 0, 'forecast');
NAV_ICON.forecast = '↗';
const FC = { wi: {} };

const fcMoney = p => {
  if (p == null) return '';
  const s = '£' + (Math.abs(p) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return p < 0 ? '<span class="bad-text">-' + s + '</span>' : s;
};
const fcBasis = b => pill(({ known: 'Known', estimated: 'Estimate', whatif: 'What-if' })[b] || b, ({ known: 'ok', estimated: 'warn', whatif: '' })[b]);

function fcTable(labels, rows) {
  return '<div style="overflow-x:auto"><table class="grid fc"><thead><tr><th></th>' +
    labels.map(l => '<th class="num">' + esc(l) + '</th>').join('') + '<th class="num">12 months</th><th></th></tr></thead><tbody>' +
    rows.map(r => '<tr' + (r.strong ? ' style="font-weight:600;border-top:2px solid var(--line, #ccc)"' : '') + '><td' + (r.why ? ' title="' + esc(r.why) + '"' : '') + '>' +
      esc(r.label) + (r.unknown ? ' ' + pill('part Unknown', 'bad') : '') + '</td>' +
      r.values.map((v, i) => '<td class="num">' + (r.cells && r.cells[i] != null ? r.cells[i] : (r.sign && v ? fcMoney(-v) : fcMoney(v))) + '</td>').join('') +
      '<td class="num"><b>' + (r.totalCell != null ? r.totalCell : r.sign ? fcMoney(-r.values.reduce((a, b) => a + b, 0)) : fcMoney(r.values.reduce((a, b) => a + b, 0))) + '</b></td>' +
      '<td>' + (r.basis ? fcBasis(r.basis) : '') + '</td></tr>').join('') + '</tbody></table></div>';
}

SCREEN_FN.forecast = async main => {
  const q = Object.entries(FC.wi).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  let d;
  try { d = await api('GET', 'forecast' + (q ? '?' + q : '')); } catch (x) { toast(x.message, true); FC.wi = {}; d = await api('GET', 'forecast'); }
  const monthOpts = [['', '(from the start)']].concat(d.months.map((m, i) => [m, d.labels[i]]));
  const wiOn = Object.values(FC.wi).some(v => v !== '' && v != null);
  const props = d.properties.map(p => '<div class="card"><h3>' + esc(p.name) + '</h3>' +
    fcTable(d.labels, p.lines.map(l => ({ label: l.label, values: l.values, sign: l.key !== 'rent' && l.key !== 'interest', basis: l.basis, why: l.why, unknown: l.unknown }))
      .concat([{ label: 'Left after costs', values: p.net, strong: true }])) +
    '<ul class="small muted">' + p.lines.map(l => '<li><b>' + esc(l.label.trim()) + ':</b> ' + esc(l.why) + '</li>').join('') +
    p.notes.map(n => '<li class="warn-text">' + esc(n) + '</li>').join('') + '</ul></div>').join('');
  const owners = d.owners.map(o => '<div class="card"><h3>' + esc(o.name) + '</h3>' +
    fcTable(d.labels, [{ label: 'Share of what the properties leave', values: o.property }, { label: 'Tax bills', values: o.tax, sign: true, basis: 'estimated',
        totalCell: o.unknown_bills.length ? (o.tax.some(v => v) ? fcMoney(-o.tax.reduce((a, b) => a + b, 0)) + ' + ' : '') + 'Unknown' : null,
        cells: o.tax.map((v, i) => o.unknown_bills.some(b => b.date.slice(0, 7) === d.months[i]) ? pill('Unknown', 'bad') : (v ? null : '–')) },
      { label: 'Left after tax bills', values: o.net, strong: true }]) +
    (o.unknown_bills.length ? '<p class="pill bad">Not counted, amount Unknown: ' + o.unknown_bills.map(b => esc(ukDate(b.date) + ' ' + b.what)).join('; ') + '</p>' : '') +
    '<p class="small muted">Tax bills come from <a data-go="owners">Quarters and year end</a>; they are estimates until the return is done. ' +
    'The share uses the ownership shares on each month.</p></div>').join('');
  main.innerHTML = '<h1>Forecast</h1>' +
    '<p class="muted">The next 12 months, worked out from your records each time you open this screen. Hover over a line to see where it comes from. ' +
    'A forecast is not a record: nothing here is saved, and the what-ifs below change only this screen.</p>' +
    (d.unknown ? '<p class="pill warn">Some figures are missing, so parts of this forecast are Unknown or estimated: see the notes under each property.</p>' : '') +
    '<div class="card"><h3>What if…</h3><div class="row" style="flex-wrap:wrap;gap:12px">' +
    '<label>Rent change % <input id="wRent" size="5" value="' + esc(FC.wi.rent_pct || '') + '" placeholder="e.g. 3"></label>' +
    '<label>from <select id="wRentFrom">' + monthOpts.map(([v, t]) => '<option value="' + v + '"' + (v === (FC.wi.rent_from || '') ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>' +
    '<label>Interest rate change, points <input id="wRate" size="5" value="' + esc(FC.wi.rate_add || '') + '" placeholder="e.g. 1.5"></label>' +
    '<label>Empty months <input id="wVoid" size="3" value="' + esc(FC.wi.void_months || '') + '" placeholder="0"></label>' +
    '<label>from <select id="wVoidFrom">' + monthOpts.map(([v, t]) => '<option value="' + v + '"' + (v === (FC.wi.void_from || '') ? ' selected' : '') + '>' + esc(t === '(from the start)' ? '(the last months)' : t) + '</option>').join('') + '</select></label>' +
    '<label>One-off cost £ <input id="wOne" size="8" value="' + esc(FC.wi.one_off || '') + '"></label>' +
    '<label>in <select id="wOneM">' + monthOpts.map(([v, t]) => '<option value="' + v + '"' + (v === (FC.wi.one_off_month || '') ? ' selected' : '') + '>' + esc(t === '(from the start)' ? d.labels[0] : t) + '</option>').join('') + '</select></label>' +
    '<label>for <input id="wOneW" size="16" value="' + esc(FC.wi.one_off_what || '') + '" placeholder="e.g. new boiler"></label>' +
    '</div><div class="row"><button class="primary" id="wGo">Show</button>' + (wiOn ? ' <button id="wClear">Clear the what-ifs</button>' : '') + '</div>' +
    '<p class="small muted">The interest rate change applies from the end of each loan\'s fixed rate, and only to loans with a balance and monthly payment entered on Mortgages. ' +
    'Empty months have no rent and no agent fee. A one-off cost goes on each property.</p></div>' +
    '<h2>All properties</h2><div class="card">' + fcTable(d.labels, [{ label: 'Left after costs, all properties', values: d.total, strong: true }]) + '</div>' +
    props + '<h2>Owners</h2>' + owners;
  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  $('#wGo').onclick = () => {
    FC.wi = { rent_pct: $('#wRent').value.trim(), rent_from: $('#wRentFrom').value, rate_add: $('#wRate').value.trim(), void_months: $('#wVoid').value.trim(),
      void_from: $('#wVoidFrom').value, one_off: $('#wOne').value.trim(), one_off_month: $('#wOneM').value, one_off_what: $('#wOneW').value.trim() };
    render();
  };
  const c = $('#wClear');
  if (c) c.onclick = () => { FC.wi = {}; render(); };
};

/* 0.20.0: start() moved to the end of 16-scenarios.js, now the last screen file. */
