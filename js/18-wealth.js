/* BMPropertyOS 0.23.0: Household wealth. Your home, savings, investments, pensions and vehicles, your home mortgage
   and other borrowing, with the let properties, as net worth for each owner and for the household
   (bmpos/wealth.py works it out each time; nothing is saved but the records you add or change). */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'sep'), 0, ['wealth', 'Household wealth']);
NAV_GROUPS.splice(1, 0, ['Household', ['wealth']]);
NAV_ICON.wealth = '◈';

const wBasis = b => !b || b === 'Known' ? '' : ' ' + pill(b, b === 'Unknown' ? 'bad' : 'warn');
const W_BASES = [['', 'Known'], ['estimated', 'Estimated'], ['assumed', 'Assumed']];

SCREEN_FN.wealth = async main => {
  const d = await api('GET', 'wealth');
  const who = [['', 'Joint']].concat(d.owners.map(o => [String(o.id), o.name]));
  const ownerName = id => id == null ? 'Joint' : (d.owners.find(o => o.id === id) || {}).name || '?';
  const cols = d.people.map(p => [p.name, p]).concat(d.people.length > 1 ? [['Household', d.household]] : d.people.length ? [] : [['Household', d.household]]);
  const row = (label, f, cls) => '<tr class="' + (cls || '') + '"><td>' + esc(label) + '</td>' + cols.map(c => '<td class="num">' + f(c[1]) + '</td>').join('') + '</tr>';
  const gAsset = d.groups.filter(g => g.side === 'asset'), gDebt = d.groups.filter(g => g.side === 'debt');
  const homesH = d.homes.length ? d.homes.map(h => '<p><b>' + esc(h.name) + '</b> · value ' + (h.value_p == null ? pill('not entered', 'warn') : pounds(h.value_p) + ' on ' + ukDate(h.valued_on)) +
      ' · owed ' + (h.owed_unknown.length ? pill('Unknown: ' + h.owed_unknown.join(', '), 'bad') : pounds(h.owed_p)) + (h.loans.length ? ' (' + esc(h.loans.join(', ')) + ')' : '') +
      (h.equity_p != null ? ' · equity <b>' + pounds(h.equity_p) + '</b> · loan to value ' + esc(h.ltv) + '%' : '') + '</p>').join('')
    : '<p class="muted">Your home is not entered yet. Press <b>Add something you own</b> and choose Main home.</p>';

  main.innerHTML = '<div class="row between"><h1>Household wealth</h1><div class="row">' +
    (isAdmin() ? '<button class="primary" id="wAddH">Add something you own</button><button id="wAddD">Add money you owe</button>' : '') + '</div></div>' +
    '<p class="muted">What each of you has and owes, inside and outside the lettings, worked out on ' + ukDate(d.today) + '. Let property comes from Property values and Mortgages, by each owner\'s share. ' +
    esc(d.joint_note) + ' Click a value in the lists below to change it; every change can be put back from the History of changes.</p>' +
    '<div class="tiles">' + cols.map(c => '<div class="tile"><div class="muted">' + esc(c[0]) + ': net worth</div><div class="big">' + pounds(c[1].net_p) + '</div>' +
      '<div class="small muted">' + pounds(c[1].net_ex_pension_p) + ' without pensions · ' + pounds(c[1].pay_p) + ' a month to loans</div></div>').join('') + '</div>' +
    (d.gaps.length ? '<div class="card warnbox"><h3>To complete (' + d.gaps.length + ')</h3><ul>' + d.gaps.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul>' +
      '<p class="small muted">Anything without a figure is left out of the totals, never guessed.</p></div>' : '') +
    '<div class="card"><h3>Net worth</h3><table class="grid fc"><thead><tr><th></th>' + cols.map(c => '<th class="num">' + esc(c[0]) + '</th>').join('') + '</tr></thead><tbody>' +
    gAsset.map(g => row(g.label, t => pounds(t.groups[g.key]))).join('') + row('What you own', t => '<b>' + pounds(t.assets_p) + '</b>', 'tot') +
    gDebt.map(g => row(g.label, t => pounds(t.groups[g.key]))).join('') + row('What you owe', t => '<b>' + pounds(t.debts_p) + '</b>', 'tot') +
    row('Net worth', t => '<b>' + pounds(t.net_p) + '</b>', 'tot') + row('Net worth without pensions', t => pounds(t.net_ex_pension_p)) +
    row('Cash and savings', t => pounds(t.cash_p)) + row('Loan payments a month (not the let property mortgages)', t => pounds(t.pay_p)) +
    '</tbody></table>' + (d.household.unknown.length ? '<p class="small warn-text">Left out (no figure): ' + esc(d.household.unknown.join('; ')) + '.</p>' : '') +
    '<details><summary>How each figure is made</summary><table class="grid fc"><thead><tr><th>Item</th><th>Owner</th><th class="num">Whole amount</th><th>From</th></tr></thead><tbody>' +
    d.lines.map(l => '<tr><td>' + esc(l.kind + ': ' + l.name) + '</td><td>' + esc(l.owner_name) + '</td><td class="num">' + (l.full_p == null ? pill('Unknown', 'bad') : (l.side === 'debt' ? '−' : '') + pounds(l.full_p)) + wBasis(l.basis) +
      (l.stale ? ' ' + pill('old figure', 'warn') : '') + '</td><td class="small" style="white-space:normal;min-width:260px;width:460px">' + esc(l.why) + '</td></tr>').join('') + '</tbody></table></details></div>' +
    wSurplus(d.household_surplus) +
    '<div class="card"><h3>Your home</h3>' + homesH + '</div>' +
    '<div class="card"><h3>Things you own</h3>' + grid('wHold', [
      { key: 'person_id', label: 'Owner', width: 110, edit: true, opts: who, raw: r => r.person_id == null ? '' : String(r.person_id), render: r => esc(ownerName(r.person_id)) },
      { key: 'kind', label: 'Kind', width: 140, edit: true, opts: d.holding_kinds },
      { key: 'name', label: 'Name', width: 190, edit: true }, { key: 'provider', label: 'Held with', width: 130, edit: true },
      { key: 'value', label: 'Value', width: 120, edit: true, num: true, raw: r => poundsRaw(r.value_p), render: r => r.value_p == null ? pill('none', 'warn') : pounds(r.value_p) },
      { key: 'valued_on', label: 'on', width: 100, edit: true, render: r => ukDate(r.valued_on) },
      { key: 'basis', label: 'Value is', width: 100, edit: true, opts: W_BASES, render: r => esc(r.basis ? r.basis[0].toUpperCase() + r.basis.slice(1) : 'Known') },
      { key: 'rate_pct', label: 'Interest or growth %', width: 90, edit: true, num: true },
      { key: 'monthly', label: 'Paid in a month', width: 110, edit: true, num: true, raw: r => poundsRaw(r.monthly_p), render: r => pounds(r.monthly_p) },
      { key: 'account_id', label: 'Paid in from', width: 140, edit: true, opts: [['', '(not set)']].concat((d.accounts || []).map(a => [String(a.id), a.name])),
        raw: r => r.account_id == null ? '' : String(r.account_id), render: r => esc(((d.accounts || []).find(a => a.id === r.account_id) || {}).name || '') },
      { key: 'access', label: 'Can be reached', width: 140, edit: true },
      { key: 'notes', label: 'Notes', width: 200, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-harch="' + r.id + '">Archive</button>' : '' }],
      d.holdings, isAdmin() ? editRec('holding', { value: 'value_p', monthly: 'monthly_p' }) : null) +
    (d.holdings.some(h => h.kind === 'Main home') ? '<h4>Home details</h4>' + grid('wHome', [
      { key: 'name', label: 'Home', width: 190 }, { key: 'address', label: 'Address', width: 260, edit: true }, { key: 'postcode', label: 'Postcode', width: 90, edit: true },
      { key: 'bought', label: 'Bought on', width: 100, edit: true, render: r => ukDate(r.bought) },
      { key: 'price', label: 'Price paid', width: 120, edit: true, num: true, raw: r => poundsRaw(r.price_p), render: r => pounds(r.price_p) }],
      d.holdings.filter(h => h.kind === 'Main home'), isAdmin() ? editRec('holding', { price: 'price_p' }) : null) : '') + '</div>' +
    '<div class="card"><h3>Money you owe</h3><p class="small muted">With an interest rate and a monthly payment, a loan is worked forward from its last balance to today, one payment a month (an estimate until you type a newer balance). Credit cards and overdrafts are shown as last typed.</p>' + grid('wDebt', [
      { key: 'person_id', label: 'Owner', width: 110, edit: true, opts: who, raw: r => r.person_id == null ? '' : String(r.person_id), render: r => esc(ownerName(r.person_id)) },
      { key: 'kind', label: 'Kind', width: 150, edit: true, opts: d.debt_kinds },
      { key: 'lender', label: 'Lender', width: 130, edit: true }, { key: 'account_ref', label: 'Account', width: 90, edit: true },
      { key: 'holding_id', label: 'Secured on', width: 140, edit: true, opts: [['', '(nothing)']].concat(d.holdings.map(h => [String(h.id), h.name])),
        raw: r => r.holding_id == null ? '' : String(r.holding_id), render: r => esc((d.holdings.find(h => h.id === r.holding_id) || {}).name || '') },
      { key: 'balance', label: 'Balance', width: 120, edit: true, num: true, raw: r => poundsRaw(r.balance_p), render: r => r.balance_p == null ? pill('none', 'warn') : pounds(r.balance_p) },
      { key: 'balance_date', label: 'on', width: 100, edit: true, render: r => ukDate(r.balance_date) },
      { key: 'now', label: 'Owed now', width: 140, num: true, render: r => r.now_p == null ? pill('Unknown', 'bad') : '<span title="' + esc(r.now_why) + '">' + pounds(r.now_p) + wBasis(r.now_basis) + '</span>' },
      { key: 'rate_pct', label: 'Rate %', width: 70, edit: true, num: true },
      { key: 'payment', label: 'Monthly payment', width: 120, edit: true, num: true, raw: r => poundsRaw(r.payment_p), render: r => pounds(r.payment_p) },
      { key: 'payment_day', label: 'Paid on day', width: 80, edit: true, num: true },
      { key: 'fixed_until', label: 'Fixed rate ends', width: 110, edit: true, render: r => ukDate(r.fixed_until) },
      { key: 'term_end', label: 'Last payment', width: 110, edit: true, render: r => ukDate(r.term_end) },
      { key: 'final', label: 'Final (balloon) payment', width: 120, edit: true, num: true, raw: r => poundsRaw(r.final_p), render: r => pounds(r.final_p) },
      { key: 'original', label: 'First borrowed', width: 120, edit: true, num: true, raw: r => poundsRaw(r.original_p), render: r => pounds(r.original_p) },
      { key: 'start_date', label: 'Taken out on', width: 100, edit: true, render: r => ukDate(r.start_date) },
      { key: 'notes', label: 'Notes', width: 200, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-darch="' + r.id + '">Archive</button>' : '' }],
      d.debts, isAdmin() ? editRec('debt', { balance: 'balance_p', payment: 'payment_p', final: 'final_p', original: 'original_p' }) : null) + '</div>' +
    '<p class="small muted">Figures you type are Known unless you mark them Estimated or Assumed. This is a record of where you stand, not financial advice.</p>';

  setTimeout(() => {
    $$('[data-harch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('holding', +b.dataset.harch, 'this item')) render(); }; });
    $$('[data-darch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('debt', +b.dataset.darch, 'this loan')) render(); }; });
  }, 0);
  const today = d.today;
  wireGo(main);
  const ah = $('#wAddH');
  if (ah) ah.onclick = async () => {
    const v = await ask('Add something you own', 'Your home, a bank or savings account, an ISA, investments, a pension or a vehicle. Leave the owner as Joint if you own it together (it is split equally).', [
      { name: 'kind', label: 'Kind', type: 'select', opts: d.holding_kinds }, { name: 'name', label: 'Name (e.g. NatWest regular saver)', required: true },
      { name: 'person_id', label: 'Owner', type: 'select', opts: who }, { name: 'provider', label: 'Held with' },
      { name: 'value_p', label: 'Value (£)' }, { name: 'valued_on', label: 'Value on', type: 'date', value: today },
      { name: 'basis', label: 'Value is', type: 'select', opts: W_BASES }, { name: 'notes', label: 'Notes' }, { name: 'reason', label: 'Reason', required: true }], 'Add');
    if (!v) return;
    const reason = v.reason; delete v.reason;
    if (!v.value_p) delete v.valued_on;
    try { await rec('add', 'holding', v, null, reason); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
  const ad = $('#wAddD');
  if (ad) ad.onclick = async () => {
    const v = await ask('Add money you owe', 'Your home mortgage, a personal loan, car finance, a credit card or an overdraft. Take the balance and its date from the latest statement.', [
      { name: 'kind', label: 'Kind', type: 'select', opts: d.debt_kinds }, { name: 'lender', label: 'Lender', required: true },
      { name: 'person_id', label: 'Owner', type: 'select', opts: who }, { name: 'account_ref', label: 'Account (e.g. last 4 digits)' },
      { name: 'holding_id', label: 'Secured on', type: 'select', opts: [['', '(nothing)']].concat(d.holdings.map(h => [String(h.id), h.name])) },
      { name: 'balance_p', label: 'Balance owed (£)' }, { name: 'balance_date', label: 'Balance on', type: 'date', value: today },
      { name: 'rate_pct', label: 'Interest rate % a year' }, { name: 'payment_p', label: 'Monthly payment (£)' }, { name: 'payment_day', label: 'Paid on day of month' },
      { name: 'fixed_until', label: 'Fixed rate ends (dd/mm/yyyy)' }, { name: 'term_end', label: 'Last payment (dd/mm/yyyy)' },
      { name: 'final_p', label: 'Final (balloon) payment (£), car finance (PCP)' }, { name: 'reason', label: 'Reason', required: true }], 'Add');
    if (!v) return;
    const reason = v.reason; delete v.reason;
    if (!v.balance_p) delete v.balance_date;
    try { await rec('add', 'debt', v, null, reason); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
};

/* 0.24.0: start() moved to the end of 19-planner.js, now the last screen file. */

/* 0.61.0: what the household leaves to save (bmpos/household.py surplus()). Planned from Who pays in, actual from the
   household bank lines. Shown here so savings plans start from real figures; nothing is moved or saved by itself. */
function wSurplus(s) {
  if (!s) return '';
  const m = s.months || [];
  return '<div class="card"><div class="row between"><h3>From the household: left to save</h3><button data-go="hhbills">Who pays in</button></div><div class="tiles">' +
    '<div class="tile"><div class="muted">Planned left over a month</div><div class="big">' + (s.planned_left_p == null ? '<span class="muted">Not set</span>' : esc(pounds(s.planned_left_p))) + '</div>' +
      '<div class="muted small">' + (s.per_person.length ? s.per_person.map(p => esc(p.name) + ' ' + esc(pounds(p.left_p))).join(' · ') : 'Add what you each pay in') + '</div></div>' +
    '<div class="tile"><div class="muted">Saved each month (regular)</div><div class="big">' + esc(pounds(s.savings_p)) + '</div><div class="muted small">' + s.savings.length + ' saving' + (s.savings.length === 1 ? '' : 's') + ' with a monthly amount</div></div>' +
    '<div class="tile"><div class="muted">Actually left over (average)</div><div class="big">' + (s.avg_left_p == null ? '<span class="muted">Not known yet</span>' : esc(pounds(s.avg_left_p))) + '</div>' +
      '<div class="muted small">' + (m.length ? 'Last ' + m.length + ' month' + (m.length === 1 ? '' : 's') + ' of household lines' : 'No household bank lines yet') + '</div></div></div>' +
    (m.length ? '<table class="grid"><thead><tr><th>Month</th><th class="num">Money in</th><th class="num">Spent</th><th class="num">Saved</th><th class="num">Left over</th><th></th></tr></thead><tbody>' +
      m.map(x => '<tr><td>' + esc(hhMonthName(x.month)) + '</td><td class="num">' + esc(pounds(x.income_p)) + '</td><td class="num">' + esc(pounds(x.spent_p)) + '</td><td class="num">' + esc(pounds(x.saved_p)) +
        '</td><td class="num ' + (x.left_p < 0 ? 'bad-text' : '') + '">' + esc(pounds(x.left_p)) + '</td><td>' + (x.todo ? pill(x.todo + ' not categorised', 'warn') : '') + '</td></tr>').join('') + '</tbody></table>' : '') +
    '<p class="muted small">' + esc(s.why) + ' ' + statusPill(s.basis) + ' To count money left over in the Planner and Retirement, put it on a saving\'s "Paid in a month" below.</p></div>';
}
