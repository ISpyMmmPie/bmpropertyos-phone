/* BMPropertyOS 0.20.0: Scenarios. Try out a plan over 1 to 30 years: keep the portfolio and pay debt down, release
   equity and buy another property, sell one, refinance. Each plan is saved as a record (with its history); its result
   is worked out each time from the plan and today's records (bmpos/scenarios.py) and never saved. Every figure says
   whether it comes from the records (Known), was typed (Assumed) or rests on tax rules not yet law (Announced). */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'checks'), 0, ['scenarios', 'Scenarios']);
NAV_GROUPS[0][1].splice(NAV_GROUPS[0][1].indexOf('checks'), 0, 'scenarios');
NAV_ICON.scenarios = '◇';
const SC = { plan: null, id: null, name: '', notes: '', result: null, compare: null, pick: [] };

const scM = p => (p == null || p === '') ? '' : fcMoney(p);
const scBasis = b => pill(b, ({ Known: 'ok', Enacted: 'ok', Assumed: 'warn', Estimated: 'warn', Announced: 'warn', Unknown: 'bad' })[b] || '');
const scIn = (path, v, attrs) => '<input data-p="' + esc(path) + '" value="' + esc(v == null ? '' : v) + '" ' + (attrs || 'size="9"') + '>';
const scMonth = (path, v) => '<input type="month" data-p="' + esc(path) + '" value="' + esc(v || '') + '">';
const scSel = (path, v, opts) => '<select data-p="' + esc(path) + '">' + opts.map(o => '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
const scGet = (o, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function scSet(o, path, v) {
  const ks = path.split('.');
  let a = o;
  ks.slice(0, -1).forEach((k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) && Array.isArray(a) ? [] : {}; a = a[k]; });
  a[ks[ks.length - 1]] = v;
}
function scRead(main) {
  // the plan as it stands on screen
  const p = JSON.parse(JSON.stringify(SC.plan));
  $$('[data-p]', main).forEach(el => scSet(p, el.dataset.p, el.type === 'checkbox' ? el.checked : el.value.trim()));
  SC.name = ($('#scName', main) || {}).value || SC.name;
  SC.notes = ($('#scNotes', main) || {}).value || '';
  return p;
}

function scLoanFields(base, l) {
  return '<label>Borrow £ ' + scIn(base + '.amount', l.amount) + '</label><label>Rate % ' + scIn(base + '.rate', l.rate, 'size="4"') + '</label>' +
    '<label>Type ' + scSel(base + '.kind', l.kind || 'Repayment', ['Repayment', 'Interest only']) + '</label>' +
    '<label>Years ' + scIn(base + '.term_years', l.term_years || '25', 'size="3"') + '</label>' +
    '<label>Fixed until ' + scMonth(base + '.fixed_until', l.fixed_until) + '</label><label>Rate after % ' + scIn(base + '.rate_after_fix', l.rate_after_fix, 'size="4"') + '</label>' +
    '<label>Overpay £/month ' + scIn(base + '.overpay', l.overpay, 'size="6"') + '</label><label>Fees £ ' + scIn(base + '.fees', l.fees, 'size="6"') + '</label>';
}

function scEditor(d) {
  const x = scParts(d);
  return x.basics + (x.own != null ? '<h2>Your properties</h2>' + x.own : '') + '<h2>Purchases</h2>' + x.buys + '<h2>New borrowing</h2>' + x.borrow + x.buttons;
}

/* 0.41.0: the editor in parts, so the step-by-step page can show one part at a time */
function scParts(d) {
  const p = SC.plan;
  const fx = d.facts.properties;
  const people = d.facts.people || [];
  const own = fx.map(f => {
    const e = (p.existing || {})[f.id] || {};
    const loans = f.loans.map(l => {
      const le = (p.loan_edits || {})[l.id] || {};
      return '<tr><td>' + esc(l.name) + '</td><td>' + esc(l.kind || '?') + ', ' + esc(l.rate ? l.rate + '%' : 'no rate') + (l.fixed_until ? ', fixed to ' + esc(l.fixed_until) : '') + '</td>' +
        '<td class="num">' + (l.balance_p != null ? scM(l.balance_p) + ' ' + scBasis('Known') : '') + scIn('loan_edits.' + l.id + '.balance', le.balance, 'size="9" placeholder="' + (l.balance_p != null ? 'or type' : 'missing: type it') + '"') + '</td>' +
        '<td class="num">' + (l.payment_p ? scM(l.payment_p) : '') + scIn('loan_edits.' + l.id + '.payment', le.payment, 'size="7" placeholder="' + (l.payment_p ? 'or type' : 'type') + '"') + '</td>' +
        '<td>' + scMonth('loan_edits.' + l.id + '.term_end', le.term_end || '') + (l.term_end ? '<br><span class="small muted">records: ' + esc(l.term_end) + '</span>' : '') + '</td>' +
        '<td>' + scIn('loan_edits.' + l.id + '.rate_after_fix', le.rate_after_fix, 'size="4"') + '</td><td>' + scIn('loan_edits.' + l.id + '.overpay', le.overpay, 'size="6"') + '</td></tr>';
    }).join('');
    return '<div class="card"><h3>' + esc(f.name) + '</h3><div class="row" style="flex-wrap:wrap;gap:12px">' +
      '<label title="' + esc(f.rent_why) + '">Rent £/month ' + scIn('existing.' + f.id + '.rent', e.rent, 'size="8" placeholder="' + esc((f.rent_m_p / 100).toFixed(2)) + '"') + '</label>' +
      '<label title="' + esc(f.costs_why) + '">Costs £/month ' + scIn('existing.' + f.id + '.costs_month', e.costs_month, 'size="8" placeholder="' + esc((f.costs_m_p / 100).toFixed(2)) + '"') + '</label>' +
      '<label>Value today £ ' + scIn('existing.' + f.id + '.value', e.value, 'size="9" placeholder="' + (f.value_p ? 'saved ' + (f.value_p / 100).toFixed(0) : f.price_p ? 'paid ' + (f.price_p / 100).toFixed(0) : 'needed') + '"') + '</label>' +
      '<label>Sell in ' + scMonth('existing.' + f.id + '.sell_month', e.sell_month) + '</label>' +
      '<label>Selling costs % ' + scIn('existing.' + f.id + '.sell_costs_pct', e.sell_costs_pct, 'size="3" placeholder="1.5"') + '</label></div>' +
      '<p class="small muted">Grey figures are from the records (hover for where from); type over them to try something else. ' + esc(f.fee_why) + '</p>' +
      (f.loans.length ? '<table class="grid fc"><thead><tr><th>Loan</th><th></th><th class="num">Balance</th><th class="num">Payment</th><th>Term ends</th><th>Rate after fix %</th><th>Overpay £/month</th></tr></thead><tbody>' + loans + '</tbody></table>' : '<p class="small muted">No loan recorded.</p>') +
      '</div>';
  }).join('');
  const buys = (p.new || []).map((b, i) => {
    const k = 'new.' + i;
    return '<div class="card"><div class="row" style="justify-content:space-between"><h3>' + esc(b.name || 'Purchase ' + (i + 1)) + '</h3><button data-del="new.' + i + '">Remove</button></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:12px"><label>Name ' + scIn(k + '.name', b.name, 'size="16"') + '</label><label>Bought in ' + scMonth(k + '.buy_month', b.buy_month) + '</label>' +
      '<label>Price £ ' + scIn(k + '.price', b.price) + '</label><label>Nation ' + scSel(k + '.nation', b.nation || 'England', d.nations) + '</label>' +
      '<label><input type="checkbox" data-p="' + k + '.higher_rates"' + (b.higher_rates !== false ? ' checked' : '') + '> Higher rates (an additional home)</label>' +
      '<label>Stamp duty / LBTT / LTT £ ' + scIn(k + '.sdlt', b.sdlt, 'size="8" placeholder="worked out"') + '</label><label>Buying costs £ ' + scIn(k + '.buy_costs', b.buy_costs, 'size="7"') + '</label>' +
      '<label>Rent £/month ' + scIn(k + '.rent', b.rent, 'size="7"') + '</label><label>Costs £/month ' + scIn(k + '.costs_month', b.costs_month, 'size="6"') + '</label>' +
      '<label>Agent fee % ' + scIn(k + '.fee_pct', b.fee_pct, 'size="3"') + '</label><label>VAT on fee % ' + scIn(k + '.fee_vat_pct', b.fee_vat_pct, 'size="3"') + '</label>' +
      '<label>Sell in ' + scMonth(k + '.sell_month', b.sell_month) + '</label></div>' +
      (people.length > 1 ? '<div class="row" style="flex-wrap:wrap;gap:12px"><span class="small muted">Owners\' shares % (empty = equal parts):</span>' +
        people.map(o => '<label>' + esc(o.name) + ' ' + scIn(k + '.shares.' + o.id, (b.shares || {})[o.id], 'size="4"') + '</label>').join('') + '</div>' : '') +
      '<h4>Its loan</h4><div class="row" style="flex-wrap:wrap;gap:12px">' + scLoanFields(k + '.loan', b.loan || {}) + '</div></div>';
  }).join('');
  const borrow = (p.loans || []).map((l, i) => {
    const k = 'loans.' + i;
    return '<div class="card"><div class="row" style="justify-content:space-between"><h3>' + esc(l.name || 'New loan ' + (i + 1)) + '</h3><button data-del="loans.' + i + '">Remove</button></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:12px"><label>Name ' + scIn(k + '.name', l.name, 'size="16"') + '</label><label>In ' + scMonth(k + '.month', l.month) + '</label>' +
      '<label>On ' + '<select data-p="' + k + '.property"><option value="">(the portfolio)</option>' + fx.map(f => '<option value="' + f.id + '"' + (String(l.property) === String(f.id) ? ' selected' : '') + '>' + esc(f.name) + '</option>').join('') + '</select></label>' +
      scLoanFields(k, l) + '</div></div>';
  }).join('');
  return { basics: '<div class="card"><div class="row" style="flex-wrap:wrap;gap:12px">' +
    '<label>Name <input id="scName" size="28" value="' + esc(SC.name) + '"></label><label>Notes <input id="scNotes" size="40" value="' + esc(SC.notes) + '"></label></div>' +
    '<div class="row" style="flex-wrap:wrap;gap:12px"><label>Start ' + scMonth('start', p.start) + '</label>' +
    '<label>Years ' + scIn('years', p.years, 'size="3"') + '</label>' +
    d.rates.map(r => '<label>' + esc(r.label) + ' ' + scIn(r.key, p[r.key], 'size="4"') + '</label>').join('') +
    '<label>Tax band ' + scSel('tax_band', p.tax_band || 'basic', d.bands) + '</label>' +
    '<label><input type="checkbox" data-p="tax_by_owner"' + (p.tax_by_owner ? ' checked' : '') + '> Work out tax for each owner</label>' +
    '<label><input type="checkbox" data-p="include_records"' + (p.include_records !== false ? ' checked' : '') + '> Include my properties</label></div>' +
    (p.tax_by_owner && people.length ? '<div class="row" style="flex-wrap:wrap;gap:12px">' + people.map(o => '<label>' + esc(o.name) + '\'s band <select data-p="owners.' + o.id + '.band">' +
      ['', ...d.bands].map(b => '<option value="' + b + '"' + ((((p.owners || {})[o.id] || {}).band || '') === b ? ' selected' : '') + '>' + (b || '(the plan\'s band)') + '</option>').join('') + '</select></label>').join('') + '</div>' : '') +
    '<p class="small muted">These are assumptions: change them to see what moves. The tax band is the band each owner\'s share of the property profit falls in ' +
    '(with "Work out tax for each owner" ticked, each owner\'s own band; otherwise one band for the whole portfolio). Personal allowances and other income are not taken into account.</p></div>',
    own: p.include_records !== false ? (own || '<p class="muted">No properties in the records.</p>') : null,
    buys: buys + '<p><button id="scAddBuy">Add a purchase</button></p>',
    borrow: '<p class="small muted">An equity release or further advance on a property, or a loan for the portfolio. The money borrowed (less fees) comes in as cash.</p>' +
    borrow + '<p><button id="scAddLoan">Add new borrowing</button></p>',
    buttons: '<div class="row"><button class="primary" id="scRun">Work it out</button>' + (isAdmin() ? ' <button id="scSave">Save</button>' + (SC.id ? ' <button id="scSaveNew">Save as a new scenario</button>' : '') : '') + '</div>' };
}

function scYears(r) {
  const labels = r.rows.map(y => y.label);
  const line = (label, key, sign, strong, why) => ({ label, values: r.rows.map(y => y[key]), sign, strong, why });
  const rows = [line('Rent (less empty time)', 'rent'), line('Letting agent fees', 'fees', true), line('Costs', 'costs', true),
    line('Loan interest', 'interest', true), line('Capital repaid', 'capital', true), line('Overpayments', 'overpaid', true),
    Object.assign(line('Tax (estimate)', 'tax', true), { why: 'Property profit at the ' + r.band + ' rate, less the finance cost reduction. Tax rules: ' + r.tax_basis + '.' }),
    Object.assign(line('Capital Gains Tax', 'cgt', true), { why: 'On a sale in the plan: the gain less the tax-free allowance, at 18% (basic rate band) or 24%, for each owner.' }),
    line('Bought', 'bought', true), line('Borrowed (less fees)', 'borrowed'), line('Sold (less selling costs)', 'sold'), line('Loans repaid on a sale', 'repaid', true),
    line('Cash after tax', 'cash', false, true), line('Cash so far', 'cash_running'),
    line('Property values at the year end', 'value_end'), line('Loans at the year end', 'debt_end', true), line('Equity', 'equity_end', false, true),
    line('Net worth (equity plus cash so far)', 'net_worth', false, true)].filter(l => l.strong || l.values.some(v => v));
  return '<div style="overflow-x:auto"><table class="grid fc"><thead><tr><th></th>' + r.rows.map(y => '<th class="num" title="' + esc(y.span + ', tax year ' + y.tax_year + ' rules') + '">' + esc(y.label) + '<br><span class="small muted">' + esc(y.span.split(' to ')[0]) + '</span></th>').join('') +
    '</tr></thead><tbody>' + rows.map(l => '<tr' + (l.strong ? ' style="font-weight:600"' : '') + '><td' + (l.why ? ' title="' + esc(l.why) + '"' : '') + '>' + esc(l.label) + '</td>' +
      l.values.map(v => '<td class="num">' + (!v && !l.strong ? '–' : l.sign && v ? fcMoney(-v) : scM(v)) + '</td>').join('') + '</tr>').join('') +
    '<tr><td>Loan to value</td>' + r.rows.map(y => '<td class="num">' + (y.ltv ? esc(y.ltv) + '%' : '') + '</td>').join('') + '</tr></tbody></table></div>';
}

function scOwners(r) {
  // 0.21.0: each owner's share, year by year, taxed at their own band
  const hdr = r.rows.map(y => '<th class="num">' + esc(y.label) + '</th>').join('');
  return '<div class="card"><h3>Each owner</h3><p class="small muted">Each property split by its owners\' shares (borrowing for the portfolio in equal parts); ' +
    'income tax on each owner\'s share of the profit at their own band.</p>' + r.owners.map(o => {
      const line = (label, key, strong) => '<tr' + (strong ? ' style="font-weight:600"' : '') + '><td>' + esc(label) + '</td>' + o.rows.map(y => '<td class="num">' + scM(y[key]) + '</td>').join('') + '</tr>';
      return '<h4>' + esc(o.name) + ' <span class="small muted">(' + esc(o.band) + ' rate)</span></h4><div style="overflow-x:auto"><table class="grid fc"><thead><tr><th></th>' + hdr + '</tr></thead><tbody>' +
        line('Share of the profit', 'profit') + line('Income tax (estimate)', 'tax') + (o.cgt_total ? line('Capital Gains Tax', 'cgt') : '') +
        line('Cash after tax', 'cash', true) + line('Cash so far', 'cash_running') + line('Share of the equity', 'equity_end') + line('Net worth', 'net_worth', true) +
        '</tbody></table></div>';
    }).join('') + '</div>';
}

function scResult(r) {
  const k = r.key;
  const tile = (label, v, sub) => '<div class="card" style="min-width:150px;flex:1"><div class="small muted">' + esc(label) + '</div><div style="font-size:1.4em;font-weight:600">' + v + '</div>' + (sub ? '<div class="small muted">' + sub + '</div>' : '') + '</div>';
  return '<h2>The result</h2>' +
    (r.complete ? '' : '<p class="pill bad">Incomplete: ' + r.missing.map(esc).join('; ') + '. These are left out, so the figures below are not the whole picture.</p>') +
    '<div class="row" style="flex-wrap:wrap;gap:12px">' +
    tile('Net worth at ' + r.end_label, scM(k.net_worth), 'equity plus the cash the plan made') +
    tile('Equity', scM(k.equity), scM(k.value) + ' values less ' + scM(k.debt) + ' loans') +
    tile('Cash made (or used)', scM(k.cash_total), 'after tax, over ' + r.years + ' years') +
    tile('Tax (estimate)', scM(k.tax_total + (k.cgt_total || 0)), (k.cgt_total ? 'including ' + scM(k.cgt_total) + ' Capital Gains Tax; ' : '') + 'rules: ' + esc(r.tax_basis) + (r.by_owner ? '; per owner' : '')) +
    tile('Weakest year', scM(k.worst_cash), esc(k.worst_year)) + '</div>' +
    (k.short_years.length ? '<p class="pill warn">Cash runs short in ' + k.short_years.map(esc).join(', ') + ': money would have to come from elsewhere.</p>' : '') +
    '<div class="card">' + scYears(r) + '</div>' +
    (r.owners && r.owners.length ? scOwners(r) : '') +
    (r.cgt && r.cgt.length ? '<div class="card"><h3>Capital Gains Tax on the sales</h3><table class="grid fc"><thead><tr><th>Property</th><th>Owner</th><th>Sold</th><th>Tax year</th>' +
      '<th class="num">Their gain</th><th class="num">Home relief</th><th class="num">Rate</th><th class="num">Tax</th><th></th></tr></thead><tbody>' +
      r.cgt.map(c => '<tr><td>' + esc(c.property) + '</td><td>' + esc(c.owner) + '</td><td>' + esc(c.month) + '</td><td>' + esc(c.tax_year) + '</td><td class="num">' + scM(c.gain) + '</td>' +
        '<td class="num">' + (c.relief ? scM(c.relief) : '–') + '</td><td class="num">' + esc(c.rate) + '%</td><td class="num">' + scM(c.tax) + '</td><td>' + scBasis(c.basis) + '</td></tr>').join('') +
      '</tbody></table><p class="small muted">The gain is the sale value less selling costs, less what it cost (price paid and buying costs; for a purchase in the plan, ' +
      'the price, stamp duty and buying costs). Improvements are not counted. Each owner has the tax-free allowance; 18% if the owner\'s band is basic, otherwise 24%.</p></div>' : '') +
    '<div class="card"><h3>At the end</h3><table class="grid fc"><thead><tr><th>Property</th><th class="num">Value</th><th class="num">Loans</th><th class="num">Equity</th><th class="num">Loan to value</th><th></th></tr></thead><tbody>' +
    r.properties.map(p => '<tr><td>' + esc(p.name) + (p.duty != null ? '<br><span class="small muted">stamp duty ' + esc(p.duty_why || '') + '</span>' : '') + '</td>' +
      (p.held ? '<td class="num">' + scM(p.value) + '</td><td class="num">' + scM(p.debt) + '</td><td class="num">' + scM(p.equity) + '</td><td class="num">' + (p.ltv ? esc(p.ltv) + '%' : '') + '</td><td>' + scBasis(p.value_basis) + '</td>'
        : '<td colspan="5" class="muted">Sold</td>') + '</tr>').join('') +
    (r.unsecured_debt ? '<tr><td>Borrowing for the portfolio</td><td></td><td class="num">' + scM(r.unsecured_debt) + '</td><td colspan="3"></td></tr>' : '') + '</tbody></table>' +
    '<ul class="small">' + r.loans.map(l => '<li>' + esc(l.name) + ': ' + (l.closed ? 'repaid on the sale' : l.payoff ? 'paid off in ' + esc(l.payoff) : l.opened ? scM(l.balance) + ' still owed' : 'not taken out in these years') + '</li>').join('') + '</ul></div>' +
    '<div class="card"><h3>Stress tests</h3><p class="small muted">The same plan with one thing going wrong. Change = the difference from the plan as it stands.</p>' +
    '<table class="grid fc"><thead><tr><th>If…</th><th class="num">Net worth</th><th class="num">Change</th><th class="num">Cash change</th><th class="num">Weakest year</th><th></th></tr></thead><tbody>' +
    r.stress.map(s => '<tr><td>' + esc(s.label) + '</td><td class="num">' + scM(s.net_worth) + '</td><td class="num">' + scM(s.change) + '</td><td class="num">' + scM(s.cash_change) + '</td>' +
      '<td class="num">' + scM(s.worst_cash) + ' <span class="small muted">' + esc(s.worst_year) + '</span></td><td>' + (s.short_years.length ? pill('cash short ' + s.short_years.length + ' yr', 'bad') : '') + '</td></tr>').join('') + '</tbody></table></div>' +
    '<div class="card"><h3>What drives the result</h3><p class="small muted">Each assumption moved on its own, largest effect first.</p><ol>' +
    r.drivers.map(x => '<li>' + esc(x.why) + '</li>').join('') + '</ol></div>' +
    (r.notes.length ? '<div class="card"><h3>Notes</h3><ul>' + r.notes.map(n => '<li class="warn-text">' + esc(n) + '</li>').join('') + '</ul></div>' : '') +
    '<div class="card"><h3>What this rests on</h3><p class="small muted">Known = from your records. Assumed = typed in the plan, or the program\'s assumption. ' +
    'Announced = in a Budget, not yet law. Enacted = law.</p><table class="grid fc"><tbody>' +
    r.uses.map(u => '<tr><td>' + scBasis(u.basis) + '</td><td>' + esc(u.what) + '</td></tr>').join('') + '</tbody></table></div>';
}

function scCompare(list) {
  const n = Math.max(...list.map(s => s.years.length));
  const row = (label, f) => '<tr><td>' + esc(label) + '</td>' + list.map(s => '<td class="num">' + f(s) + '</td>').join('') + '</tr>';
  return '<div class="card"><h3>Side by side</h3><table class="grid fc"><thead><tr><th></th>' + list.map(s => '<th class="num">' + esc(s.name) + (s.complete ? '' : ' ' + pill('Incomplete', 'bad')) + '</th>').join('') + '</tr></thead><tbody>' +
    row('Runs', s => esc(s.start + ' to ' + s.end_label)) + row('Net worth at the end', s => '<b>' + scM(s.key.net_worth) + '</b>') + row('Equity', s => scM(s.key.equity)) +
    row('Loans at the end', s => scM(s.key.debt)) + row('Cash made (or used)', s => scM(s.key.cash_total)) + row('Tax (estimate)', s => scM(s.key.tax_total)) + row('Capital Gains Tax', s => scM(s.key.cgt_total || 0)) +
    row('Interest paid', s => scM(s.key.interest_total)) + row('Weakest year', s => scM(s.key.worst_cash) + ' <span class="small muted">' + esc(s.key.worst_year) + '</span>') +
    Array.from({ length: n }, (_, i) => row('Net worth, year ' + (i + 1), s => s.years[i] ? scM(s.years[i].net_worth) : '')).join('') +
    '</tbody></table><p class="small muted">Each is worked out from today\'s records; tax is an estimate.</p></div>';
}

SCREEN_FN.scenarios = async main => {
  const d = await api('GET', 'scenarios');
  if (!SC.plan) { SC.plan = d.template; SC.name = 'New scenario'; }
  main.innerHTML = '<h1>Scenarios</h1>' +
    '<p class="muted">Try out a plan over the years ahead: keep the portfolio and pay debt down, release equity and buy another property, sell one, or refinance. ' +
    'Your properties, rents, costs and loans come from the records; everything else is an assumption you type. A scenario is a plan, not a record of what happened: ' +
    'its result is worked out each time and is never added to your accounts.</p>' +
    '<div class="card"><h3>Saved scenarios</h3>' + (d.saved.length ? '<table class="grid fc"><tbody>' + d.saved.map(s => '<tr><td><input type="checkbox" data-pick="' + s.id + '"' + (SC.pick.includes(s.id) ? ' checked' : '') + '></td>' +
      '<td><b>' + esc(s.name) + '</b>' + (s.id === SC.id ? ' ' + pill('open', 'ok') : '') + '<br><span class="small muted">' + esc(s.notes) + '</span></td>' +
      '<td><button data-open="' + s.id + '">Open</button>' + (isAdmin() ? ' <button data-arch="' + s.id + '">Archive</button>' : '') + '</td></tr>').join('') + '</tbody></table>' +
      '<div class="row"><button id="scCmp">Compare the ticked ones</button> <button id="scNew">New scenario</button></div>' : '<p class="muted">None yet. Fill in the plan below and save it.</p>') + '</div>' +
    (SC.compare ? scCompare(SC.compare) : '') +
    '<h2>' + esc(SC.id ? 'Scenario: ' + SC.name : 'A new scenario') + '</h2>' + scEditor(d) + (SC.result ? scResult(SC.result) : '');
  const run = async () => {
    const plan = scRead(main);
    try { SC.result = await api('POST', 'scenariorun', { plan }); SC.plan = plan; render(); } catch (x) { SC.plan = plan; toast(x.message, true); }
  };
  $('#scRun').onclick = run;
  $('#scAddBuy').onclick = () => { SC.plan = scRead(main); (SC.plan.new = SC.plan.new || []).push({ name: 'Purchase ' + (SC.plan.new.length + 1), buy_month: SC.plan.start, nation: 'England', higher_rates: true, loan: { kind: 'Interest only', term_years: '25' } }); render(); };
  $('#scAddLoan').onclick = () => { SC.plan = scRead(main); (SC.plan.loans = SC.plan.loans || []).push({ name: 'Equity release', month: SC.plan.start, kind: 'Interest only', term_years: '25' }); render(); };
  $$('[data-del]', main).forEach(b => { b.onclick = () => { SC.plan = scRead(main); const [k, i] = b.dataset.del.split('.'); SC.plan[k].splice(+i, 1); render(); }; });
  $$('[data-pick]', main).forEach(c => { c.onchange = () => { const id = +c.dataset.pick; SC.pick = c.checked ? SC.pick.concat([id]).slice(-3) : SC.pick.filter(x => x !== id); }; });
  $$('[data-open]', main).forEach(b => { b.onclick = async () => { const s = d.saved.find(x => x.id === +b.dataset.open); SC.id = s.id; SC.name = s.name; SC.notes = s.notes; SC.plan = s.plan; SC.result = null; render(); }; });
  $$('[data-arch]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Archive this scenario', 'It can be put back from the History of changes.', [{ name: 'reason', label: 'Reason', required: true }], 'Archive');
    if (!v) return;
    try { await api('POST', 'record', { action: 'archive', table: 'scenario', id: +b.dataset.arch, reason: v.reason }); if (SC.id === +b.dataset.arch) { SC.id = null; } toast('Archived.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  const nw = $('#scNew'); if (nw) nw.onclick = () => { SC.plan = d.template; SC.id = null; SC.name = 'New scenario'; SC.notes = ''; SC.result = null; render(); };
  const cmp = $('#scCmp'); if (cmp) cmp.onclick = async () => {
    try { SC.compare = (await api('GET', 'scenariocompare?ids=' + SC.pick.join(','))).scenarios; render(); } catch (x) { toast(x.message, true); }
  };
  const save = async asNew => {
    const plan = scRead(main);
    const v = await ask(asNew || !SC.id ? 'Save this scenario' : 'Save the changes', 'Saved with its history, so it can be put back.', [{ name: 'reason', label: 'Reason', required: true, value: asNew || !SC.id ? 'new scenario' : '' }], 'Save');
    if (!v) return;
    try {
      const values = { name: SC.name || 'Scenario', notes: SC.notes, plan: JSON.stringify(plan) };
      const r = asNew || !SC.id ? await api('POST', 'record', { action: 'add', table: 'scenario', values, reason: v.reason })
        : await api('POST', 'record', { action: 'update', table: 'scenario', id: SC.id, values, reason: v.reason });
      SC.id = r.id || SC.id; SC.plan = plan; toast('Saved. It can be put back from the History of changes.'); render();
    } catch (x) { toast(x.message, true); }
  };
  const sv = $('#scSave'); if (sv) sv.onclick = () => save(false);
  const sn = $('#scSaveNew'); if (sn) sn.onclick = () => save(true);
};

/* 0.20.1: start() moved to the end of 17-values.js, now the last screen file. */
