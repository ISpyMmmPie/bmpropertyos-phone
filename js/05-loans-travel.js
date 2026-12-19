/* BMPropertyOS 0.5.0: Mortgages, and Mileage and use of home. Every figure comes from the engine
   (bmpos/mortgages.py, bmpos/claims.py). Every add, change and archive is recorded and can be put back. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'import') + 1, 0, ['loans', 'Mortgages'], ['travel', 'Mileage and use of home']);

const basisTag = b => b ? ' ' + pill(b === 'estimated' ? 'estimate' : b, 'warn') : '';

/* ---------------------------------------------------------------- Home: fixed rates ending soon */
const homeBefore05 = SCREEN_FN.home;
SCREEN_FN.home = async main => {
  await homeBefore05(main);
  let m;
  try { m = await api('GET', 'mortgages'); } catch (x) { return; }
  const soon = m.items.filter(i => i.fix_stage !== null);
  if (!soon.length) return;
  const div = document.createElement('div');
  div.innerHTML = '<div class="card warnbox"><h3>Mortgage fixed rates ending</h3>' + soon.map(i =>
    '<p><b>' + esc(i.lender) + ' ' + esc(i.account_ref || '') + '</b> · ' + esc(i.property) + ' · fixed rate ends ' + ukDate(i.fixed_until) + ' ' +
    pill(i.fix_left_text, i.fix_left < 0 ? 'bad' : 'warn') + ' <a data-go="loans">Mortgages</a></p>').join('') + '</div>';
  const head = $('h1', main) ? $('h1', main).closest('.row') || $('h1', main) : null;
  if (head && head.nextSibling) main.insertBefore(div, head.nextSibling); else main.prepend(div);
  $$('[data-go]', div).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
};

/* ---------------------------------------------------------------- Mortgages (0.22.0: each loan worked out month by month) */
const LP = { id: null, wi: {} };
const bpill = b => !b || b === 'Known' ? '' : ' ' + pill(b, b === 'Unknown' ? 'bad' : 'warn');
const monthsText = n => n == null ? '' : n >= 12 ? Math.floor(n / 12) + ' yr' + (n % 12 ? ' ' + (n % 12) + ' mo' : '') : n + ' mo';

SCREEN_FN.loans = async main => {
  await loadP();
  const m = await api('GET', 'mortgages?year=' + P.year);
  const props = m.properties.map(p => [p.id, p.name]);
  const t = m.totals;
  const soon = m.items.filter(i => i.plan && i.plan.at_deal_end && i.fix_left != null && i.fix_left <= 183);
  main.innerHTML = '<div class="row between"><h1>Mortgages</h1><div class="row">' + yearPicker(render) +
    (isAdmin() && props.length ? '<button class="primary" id="lAdd">Add a mortgage</button>' : '') + '</div></div>' +
    '<div class="tiles">' + [['Owed today', pounds(t.owed_p)], ['Monthly payments', pounds(t.pay_p)], ['Interest, next 12 months', pounds(t.interest_12_p)],
      ['Loans not worked out', t.unknown.length ? String(t.unknown.length) : 'none']]
      .map(x => '<div class="tile"><div class="muted">' + esc(x[0]) + '</div><div class="big">' + esc(x[1]) + '</div></div>').join('') + '</div>' +
    (t.unknown.length ? '<p class="pill warn">Not in the totals (figures missing): ' + esc(t.unknown.join(', ')) + '. Open Plan on the loan to see what is needed.</p>' : '') +
    (soon.length ? '<div class="card warnbox"><h3>Deals ending in the next 6 months</h3>' + soon.map(i => {
      const a = i.plan.at_deal_end, r = i.plan.refinance;
      return '<p><b>' + esc(i.plan.name) + '</b> · ' + esc(i.property) + ' · ends ' + ukDate(a.date) + ' ' + pill(i.fix_left_text, 'warn') +
        ' · owed then about ' + pounds(a.balance_p) + ' · payment then ' + (a.pay_after_p == null ? '?' : pounds(a.pay_after_p)) + ' at ' + esc(a.rate_after || '?') + '%' + bpill(a.basis_after) +
        ' (now ' + pounds(i.plan.payment_now_p) + ')' + (r ? '. A new deal at ' + esc(r.rate) + '% would be about ' + pounds(r.pay_p) + ' a month ' + pill('assumed', 'warn') : '') + '</p>';
    }).join('') + '</div>' : '') +
    '<div class="card"><h3>Equity in each property</h3>' + grid('eqGrid', [
      { key: 'name', label: 'Property', width: 160 },
      { key: 'value', label: 'Value', width: 120, num: true, render: r => r.value_p == null ? pill('no value', 'warn') : pounds(r.value_p) },
      { key: 'why', label: 'Value from', width: 230, render: r => '<span class="small muted">' + esc(r.value_why) + '</span>' },
      { key: 'owed', label: 'Owed today', width: 120, num: true, render: r => r.owed_unknown.length ? pill('Unknown', 'bad') : pounds(r.owed_p) },
      { key: 'equity', label: 'Equity', width: 120, num: true, render: r => r.equity_p == null ? '' : pounds(r.equity_p) },
      { key: 'ltv', label: 'Loan to value', width: 110, num: true, render: r => r.ltv == null ? '' : esc(r.ltv) + '%' }], m.equity) +
    '<p class="small muted">The value is the latest saved on Property values; what is owed is worked out on each loan below. An estimate, not a valuation.</p></div>' +
    '<p class="muted">One row per loan (or sub-account). Click a value to change it. Each payment is recorded as interest (a finance cost: it gives a tax reduction, SA105 box 44) and capital (not an expense). Open <b>Plan</b> to see the loan month by month, its rate periods, what happens when the deal ends, and what overpaying would do.</p>' +
    (props.length ? '' : '<p class="pill warn">Add a property first.</p>') +
    grid('loanGrid', [
      { key: 'property', label: 'Property', width: 120 },
      { key: 'lender', label: 'Lender', width: 110, edit: true }, { key: 'account_ref', label: 'Account / sub-account', width: 130, edit: true },
      { key: 'x', label: '', width: 310, render: r => '<button class="primary" data-plan="' + r.id + '">Plan</button> ' + (isAdmin() ? '<button data-pay="' + r.id + '">Record a payment</button> ' : '') + '<button data-list="' + r.id + '">Payments</button>' + (isAdmin() ? ' <button data-arch="' + r.id + '">Archive</button>' : '') },
      { key: 'purpose', label: 'Loan is for', width: 140, edit: true, opts: m.purposes.map(x => [x, x || '(not set)']) },
      { key: 'kind', label: 'Type', width: 120, edit: true, opts: m.kinds },
      { key: 'rate_pct', label: 'Rate %', width: 70, edit: true, num: true },
      { key: 'fixed_until', label: 'Fixed until', width: 170, edit: true, render: r => { const d = r.fixed_until || r.deal_end; return d ? ukDate(d) + ' ' + (r.fix_state === 'ok' ? '' : pill(r.fix_left_text, r.fix_left < 0 ? 'bad' : 'warn')) : ''; } },
      { key: 'payment', label: 'Monthly payment', width: 120, edit: true, num: true, raw: r => poundsRaw(r.payment_p), render: r => pounds(r.payment_p) },
      { key: 'balance', label: 'Known balance', width: 120, edit: true, num: true, raw: r => poundsRaw(r.balance_p), render: r => pounds(r.balance_p) },
      { key: 'balance_date', label: 'on', width: 100, edit: true, render: r => ukDate(r.balance_date) },
      { key: 'now', label: 'Balance now', width: 140, num: true, render: r => r.plan.balance_p == null ? pill('Unknown', 'bad') : pounds(r.plan.balance_p) + bpill(r.plan.balance_basis) },
      { key: 'term_end', label: 'Term ends', width: 100, edit: true, render: r => ukDate(r.term_end) },
      { key: 'int', label: 'Interest ' + m.year, width: 150, num: true, render: r => pounds(r.interest_year_p) + (r.estimated_year ? ' ' + pill(r.estimated_year + ' estimated', 'warn') : '') },
      { key: 'cap', label: 'Capital ' + m.year, width: 110, num: true, render: r => pounds(r.capital_year_p) },
      { key: 'notes', label: 'Notes', width: 200, edit: true }],
      m.items, isAdmin() ? editRec('mortgage', { payment: 'payment_p', balance: 'balance_p' }) : null) +
    '<div id="loanPlan"></div>';
  setTimeout(() => {
    $$('[data-arch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('mortgage', +b.dataset.arch, 'this mortgage')) render(); }; });
    $$('[data-pay]', main).forEach(b => { b.onclick = () => payDialog(m.items.find(i => i.id === +b.dataset.pay)); });
    $$('[data-plan]', main).forEach(b => { b.onclick = () => { LP.id = +b.dataset.plan; LP.wi = {}; loanPlan(m); }; });
    $$('[data-list]', main).forEach(b => {
      b.onclick = () => {
        const it = m.items.find(i => i.id === +b.dataset.list), md = $('#modal');
        md.innerHTML = '<div class="card form" role="dialog" aria-modal="true" style="max-width:760px"><h2>Payments: ' + esc(it.lender + ' ' + (it.account_ref || '')) + '</h2>' +
          (it.payments.length ? '<table class="grid"><thead><tr><th>Date</th><th>Part</th><th class="num">Amount</th><th>Note</th></tr></thead><tbody>' + it.payments.map(e =>
            '<tr><td>' + ukDate(e.date) + '</td><td>' + (e.cat === 'res_fin' ? 'Interest' : 'Capital') + basisTag(e.basis) + '</td><td class="num">' + pounds(e.amount_p) + '</td><td class="small">' + esc(e.description || '') + '</td></tr>').join('') + '</tbody></table>'
            : '<p class="muted">No payments recorded yet.</p>') +
          '<p class="muted small">To correct one, change or archive it in Money in and out (it is marked with this loan). ' + esc(it.balance_note || '') + '</p><div class="row"><button id="plOk">Close</button></div></div>';
        md.hidden = false;
        $('#plOk').onclick = () => { md.hidden = true; md.innerHTML = ''; };
      };
    });
    if (LP.id && m.items.some(i => i.id === LP.id)) loanPlan(m);
  }, 0);
  const la = $('#lAdd');
  if (la) la.onclick = async () => {
    const v = await ask('Add a mortgage', 'One per loan or sub-account. Take the figures from the offer letter or the latest statement. The rest (rate periods, charges, overpayments) can be added on its Plan.', [
      { name: 'property_id', label: 'Property', type: 'select', opts: props }, { name: 'lender', label: 'Lender', required: true },
      { name: 'account_ref', label: 'Account / sub-account (e.g. last 4 digits)' }, { name: 'product', label: 'Product (e.g. 2-year fix)' },
      { name: 'purpose', label: 'Loan is for', type: 'select', opts: m.purposes.map(x => [x, x || '(choose)']) },
      { name: 'kind', label: 'Type', type: 'select', opts: m.kinds }, { name: 'rate_pct', label: 'Interest rate %' },
      { name: 'fixed_until', label: 'Fixed rate ends (dd/mm/yyyy)' }, { name: 'payment_p', label: 'Monthly payment (£)' },
      { name: 'payment_day', label: 'Paid on day of month' }, { name: 'balance_p', label: 'Balance (£)' }, { name: 'balance_date', label: 'Balance on (dd/mm/yyyy)' },
      { name: 'start_date', label: 'Taken out on (dd/mm/yyyy)' }, { name: 'original_p', label: 'Amount first borrowed (£)' },
      { name: 'term_end', label: 'Term ends (dd/mm/yyyy)' }, { name: 'remind', label: 'Remind before the fix ends (days)', value: '180,90,30' }], 'Add');
    if (!v) return;
    try { await rec('add', 'mortgage', v); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
  /* 0.69.0: one mortgage list. The home mortgage lives with the household's debts (it is never in the property
     figures or tax) and is shown and changed here too. */
  const hm = m.home || [];
  const box = document.createElement('div');
  box.className = 'card homemort';
  box.innerHTML = '<div class="row between"><h3>Your home</h3>' + (isAdmin() ? '<button id="hmAdd">Add your home mortgage…</button>' : '') + '</div>' +
    '<p class="muted small">The mortgage on the home you live in. It counts in Wealth, never in the property figures or tax. Click a figure to change it.</p>' +
    (hm.length ? grid('homeMortGrid', [
      { key: 'lender', label: 'Lender', width: 150, edit: true, render: r => recLink('debt', r.id, r.lender) },
      { key: 'owner', label: 'Owner', width: 90 },
      { key: 'now', label: 'Owed now', width: 120, num: true, render: r => r.now_p == null ? pill('Unknown', 'bad') : pounds(r.now_p) + (r.now_basis !== 'Known' ? ' ' + pill(r.now_basis, 'warn') : '') },
      { key: 'balance', label: 'Balance on statement', width: 130, edit: true, num: true, raw: r => poundsRaw(r.balance_p), render: r => r.balance_p == null ? '' : pounds(r.balance_p) },
      { key: 'balance_date', label: 'Statement date', width: 110, edit: true, render: r => r.balance_date ? ukDate(r.balance_date) : '' },
      { key: 'rate_pct', label: 'Rate %', width: 80, edit: true, num: true },
      { key: 'payment', label: 'Monthly payment', width: 120, edit: true, num: true, raw: r => poundsRaw(r.payment_p), render: r => r.payment_p == null ? '' : pounds(r.payment_p) },
      { key: 'note', label: 'How the balance is worked out', width: 300, render: r => '<span class="small muted">' + esc(r.now_note || '') + '</span>' }],
      hm, isAdmin() ? editRec('debt', { balance: 'balance_p', payment: 'payment_p' }) : null)
      : '<p class="muted">No home mortgage recorded.</p>');
  const head = $('h1', main) ? $('h1', main).closest('.row') : null;
  if (head && head.nextSibling) main.insertBefore(box, head.nextSibling); else main.appendChild(box);
  const ha = $('#hmAdd', box);
  if (ha) ha.onclick = async () => {
    const v = await ask('Add your home mortgage', 'The mortgage on the home you live in (not a let property). Type the balance and its date from the latest statement.', [
      { name: 'lender', label: 'Lender', required: true }, { name: 'balance_p', label: 'Balance owed £' }, { name: 'balance_date', label: 'Balance on (dd/mm/yyyy)' },
      { name: 'rate_pct', label: 'Interest rate % a year' }, { name: 'payment_p', label: 'Monthly payment £' }], 'Add');
    if (!v) return;
    try { await rec('add', 'debt', Object.assign({ kind: 'Home mortgage' }, v)); toast('Added. It shows on Wealth too.'); render(); } catch (x) { toast(x.message, true); }
  };
};

async function loanPlan(m) {
  const el = $('#loanPlan'), it = m.items.find(i => i.id === LP.id);
  if (!el || !it) return;
  const q = Object.entries(LP.wi).filter(e => e[1]).map(e => e[0] + '=' + encodeURIComponent(e[1])).join('&');
  let p;
  try { p = await api('GET', 'mortgageplan?id=' + it.id + (q ? '&' + q : '')); } catch (x) { el.innerHTML = '<div class="card"><p class="pill bad">' + esc(x.message) + '</p></div>'; return; }
  const b = p.base, a = p.at_deal_end, r = p.refinance, w = p.whatif;
  const fact = (label, value, note) => '<tr><th style="width:230px">' + esc(label) + '</th><td>' + value + (note ? ' <span class="small muted">' + esc(note) + '</span>' : '') + '</td></tr>';
  const facts = [
    fact('Balance today', p.balance_p == null ? pill('Unknown', 'bad') : pounds(p.balance_p) + bpill(p.balance_basis), p.balance_why),
    p.rate_now ? fact('Rate now', esc(p.rate_now) + '%' + bpill(p.rate_basis), p.rate_text) : '',
    p.payment_now_p != null ? fact('Next payment', pounds(p.payment_now_p) + ' on ' + ukDate(p.first)) : '',
    a ? fact('Deal ends', ukDate(a.date) + ' · owed then about ' + pounds(a.balance_p) + (a.pay_after_p != null ? ' · then ' + pounds(a.pay_after_p) + ' a month at ' + esc(a.rate_after) + '%' + bpill(a.basis_after) : '')) : '',
    r ? fact('A new deal (assumed)', esc(r.rate) + '% with costs of ' + pounds(r.fee_p) + ': about ' + pounds(r.pay_p) + ' a month, ' + pounds(r.year_saving_p) + ' less in its first year than staying on the lender\'s rate' +
      (r.breakeven_months ? ', so the costs are paid back in about ' + r.breakeven_months + ' month' + (r.breakeven_months === 1 ? '' : 's') : '') + ' ' + pill('assumed', 'warn'), 'Your assumption, not an offer: rates and fees change. A mortgage broker can say what is available.') : '',
    p.erc_now ? fact('To repay it all today', p.erc_now.pct == null ? pill('charge not known', 'warn') + ' (add the early repayment charge % to the rate period)' : (p.erc_now.amount_p ? 'early repayment charge ' + esc(p.erc_now.pct) + '% = ' + pounds(p.erc_now.amount_p) : 'no early repayment charge') + bpill(p.erc_now.basis)) : '',
    p.allowance ? fact('Overpay with no charge', 'up to ' + esc(p.allowance.pct) + '% a year, about ' + pounds(p.allowance.amount_p) + ' this year' + bpill(p.allowance.basis), p.allowance.basis === 'Assumed' ? 'None typed: most lenders allow 10%. Check the offer letter.' : '') : '',
    p.due_at_end ? fact('Owed when the term ends', pill(pounds(p.due_at_end.balance_p), 'warn'), p.due_at_end.text) : '',
    b && b.payoff ? fact('Paid off', ukDate(b.payoff) + ' · total interest from today ' + pounds(b.total_interest)) : ''].join('');
  const yearsTable = (s, title) => '<h4>' + esc(title) + '</h4><table class="grid fc"><thead><tr><th>Tax year</th><th class="num">Payments</th><th class="num">Interest</th><th class="num">Capital</th><th class="num">Overpaid</th><th class="num">Charges</th><th class="num">Owed at the end</th></tr></thead><tbody>' +
    s.years.map(y => '<tr><td>' + esc(y.year) + '</td><td class="num">' + pounds(y.payments) + '</td><td class="num">' + pounds(y.interest) + '</td><td class="num">' + pounds(y.capital) + '</td><td class="num">' + (y.overpaid ? pounds(y.overpaid) : '') + '</td><td class="num">' + (y.erc ? pounds(y.erc) : '') + '</td><td class="num">' + pounds(y.balance_end) + '</td></tr>').join('') + '</tbody></table>';
  const monthsTable = s => '<details><summary>Every month (' + s.rows.length + ')</summary><table class="grid fc"><thead><tr><th>Date</th><th class="num">Rate %</th><th class="num">Payment</th><th class="num">Interest</th><th class="num">Capital</th><th class="num">Overpaid</th><th class="num">Owed after</th></tr></thead><tbody>' +
    s.rows.map(x => '<tr><td>' + ukDate(x.date) + '</td><td class="num">' + esc(x.rate) + (x.basis === 'Known' ? '' : '*') + '</td><td class="num">' + pounds(x.payment) + '</td><td class="num">' + pounds(x.interest) + '</td><td class="num">' + pounds(x.capital) + '</td><td class="num">' + (x.overpaid ? pounds(x.overpaid) : '') + '</td><td class="num">' + pounds(x.balance) + '</td></tr>').join('') +
    '</tbody></table><p class="small muted">* the rate is assumed (see What it rests on).</p></details>';
  el.innerHTML = '<div class="card" id="lpCard"><div class="row between"><h2>Plan: ' + esc(p.name) + ' · ' + esc(it.property) + '</h2><button id="lpClose">Close</button></div>' +
    (p.missing.length ? '<p class="pill bad">Needed to work it out: ' + esc(p.missing.join('; ')) + '.</p>' : '') +
    (p.notes || []).map(n => '<p class="pill warn">' + esc(n) + '</p>').join('') +
    '<table class="grid">' + facts + '</table>' +
    '<h3>Loan details</h3><p class="small muted">From the offer letter. Click a value to change it.</p>' +
    grid('lpDetails', [
      { key: 'start_date', label: 'Taken out on', width: 110, edit: true, render: x => ukDate(x.start_date) },
      { key: 'original', label: 'First borrowed', width: 120, edit: true, num: true, raw: x => poundsRaw(x.original_p), render: x => pounds(x.original_p) },
      { key: 'payment_day', label: 'Paid on day', width: 90, edit: true, num: true },
      { key: 'io_part', label: 'Interest-only part', width: 130, edit: true, num: true, raw: x => poundsRaw(x.io_part_p), render: x => x.kind === 'Part and part' ? pounds(x.io_part_p) || pill('needed', 'bad') : '<span class="muted small">part and part only</span>' },
      { key: 'revert_rate_pct', label: 'Lender\'s rate after the deal %', width: 170, edit: true, num: true },
      { key: 'overpay_pct', label: 'Overpay allowed % a year', width: 160, edit: true, num: true },
      { key: 'refi_rate_pct', label: 'New deal rate % (assumed)', width: 160, edit: true, num: true },
      { key: 'refi_fee', label: 'New deal costs (assumed)', width: 160, edit: true, num: true, raw: x => poundsRaw(x.refi_fee_p), render: x => pounds(x.refi_fee_p) }],
      [it], isAdmin() ? editRec('mortgage', { original: 'original_p', io_part: 'io_part_p', refi_fee: 'refi_fee_p' }) : null) +
    '<div class="row between"><h3>Rate periods</h3>' + (isAdmin() ? '<button id="lpAddRate">Add a rate period</button>' : '') + '</div>' +
    '<p class="small muted">Each deal from the offer letter: when it starts and ends, the rate, and the early repayment charge while it lasts. With none, the rate and fixed rate end above are used.</p>' +
    grid('lpRates', [
      { key: 'date_from', label: 'From', width: 110, edit: true, render: x => ukDate(x.date_from) },
      { key: 'date_to', label: 'Until', width: 110, edit: true, render: x => ukDate(x.date_to) || '<span class="muted small">next period</span>' },
      { key: 'rate_kind', label: 'Kind', width: 150, edit: true, opts: m.rate_kinds },
      { key: 'rate_pct', label: 'Rate %', width: 80, edit: true, num: true },
      { key: 'erc_pct', label: 'Early repayment charge %', width: 170, edit: true, num: true, render: x => x.erc_pct == null ? pill('not known', 'warn') : esc(x.erc_pct) + '%' },
      { key: 'notes', label: 'Notes', width: 220, edit: true },
      { key: 'x', label: '', width: 90, render: x => isAdmin() ? '<button data-rarch="' + x.id + '">Archive</button>' : '' }], p.periods, isAdmin() ? editRec('loan_rate') : null) +
    '<h3>What if</h3><div class="row wrap">' +
    '<label>Overpay each month (£)<input id="wiExtra" value="' + esc(LP.wi.extra || '') + '" style="width:110px"></label>' +
    '<label>A lump sum (£)<input id="wiLump" value="' + esc(LP.wi.lump || '') + '" style="width:110px"></label>' +
    '<label>Paid on (dd/mm/yyyy)<input id="wiLumpOn" value="' + esc(LP.wi.lump_on || '') + '" style="width:120px"></label>' +
    '<label>Then<select id="wiMode"><option value="term"' + (LP.wi.mode !== 'payment' ? ' selected' : '') + '>keep paying the same, finish sooner</option><option value="payment"' + (LP.wi.mode === 'payment' ? ' selected' : '') + '>pay less each month</option></select></label>' +
    '<label>New deal rate % when this one ends<input id="wiRefi" value="' + esc(LP.wi.refi_rate || '') + '" style="width:90px"></label>' +
    '<button class="primary" id="wiGo">Work it out</button>' + (q ? ' <button id="wiClear">Clear</button>' : '') + '</div>' +
    (w ? '<div class="card okbox"><p><b>' + (w.interest_saved_p >= 0 ? pounds(w.interest_saved_p) + ' less interest' : pounds(-w.interest_saved_p) + ' more interest') + '</b>' +
      (w.months_saved > 0 ? ', paid off ' + monthsText(w.months_saved) + ' sooner (' + ukDate(w.payoff) + ')' : '') +
      (w.overpaid_p ? ', overpaying ' + pounds(w.overpaid_p) + ' in all' : '') + (w.erc_p ? ', early repayment charges ' + pounds(w.erc_p) : '') + '.' +
      (w.schedule.missing.length ? ' ' + pill('Not complete: ' + w.schedule.missing.join('; '), 'bad') : '') + '</p>' +
      '<p class="small muted">Worked out on your figures and the assumptions listed below. Not advice: before overpaying or switching, check the charges with the lender, and compare keeping the money as savings.</p></div>' : '') +
    (b ? yearsTable(w ? w.schedule : b, w ? 'Year by year, with the what-if' : 'Year by year') + monthsTable(w ? w.schedule : b) : '') +
    (b ? '<h4>What it rests on</h4><ul class="small">' + (w ? w.schedule : b).uses.map(u => '<li>' + pill(u[0], u[0] === 'Known' ? 'ok' : 'warn') + ' ' + esc(u[1]) + '</li>').join('') +
      b.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '<li>Interest is worked out as the balance × rate ÷ 12 each month; lenders charge daily, so a statement may differ by a few pence. The statement wins.</li></ul>' : '') + '</div>';
  $('#lpClose').onclick = () => { LP.id = null; el.innerHTML = ''; };
  $$('[data-rarch]', el).forEach(x => { x.onclick = async () => { if (await archiveIt('loan_rate', +x.dataset.rarch, 'this rate period')) render(); }; });
  const ar = $('#lpAddRate');
  if (ar) ar.onclick = async () => {
    const v = await ask('Add a rate period', 'One deal from the offer letter or a product switch letter.', [
      { name: 'date_from', label: 'From (dd/mm/yyyy)', required: true }, { name: 'date_to', label: 'Until (dd/mm/yyyy; empty = until the next period)' },
      { name: 'rate_kind', label: 'Kind', type: 'select', opts: m.rate_kinds }, { name: 'rate_pct', label: 'Rate %', required: true },
      { name: 'erc_pct', label: 'Early repayment charge % (0 if none; empty if not known)' }, { name: 'notes', label: 'Notes' }], 'Add');
    if (!v) return;
    v.mortgage_id = it.id;
    try { await rec('add', 'loan_rate', v); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
  $('#wiGo').onclick = () => {
    LP.wi = { extra: $('#wiExtra').value.trim(), lump: $('#wiLump').value.trim(), lump_on: $('#wiLumpOn').value.trim(), mode: $('#wiMode').value, refi_rate: $('#wiRefi').value.trim() };
    if (!LP.wi.extra && !LP.wi.lump && !LP.wi.refi_rate) LP.wi = {};
    loanPlan(m);
  };
  const wc = $('#wiClear');
  if (wc) wc.onclick = () => { LP.wi = {}; loanPlan(m); };
  if (!loanPlan.scrolled) { $('#lpCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}
async function payDialog(it) {
  const md = $('#modal');
  md.innerHTML = '<div class="card form" role="dialog" aria-modal="true"><h2>Record a payment: ' + esc(it.lender + ' ' + (it.account_ref || '')) + '</h2>' +
    '<p>Leave the interest empty to have it estimated (one month at ' + esc(it.rate_pct || '?') + '% on the balance). If you have the statement, type the interest part.</p>' +
    '<label>Date paid (dd/mm/yyyy)<input name="date" value="' + ukDate(new Date().toISOString().slice(0, 10)) + '"></label>' +
    '<label>Amount paid (£)<input name="total" value="' + poundsRaw(it.payment_p) + '"></label>' +
    '<label>Interest part (£, from the statement)<input name="interest" placeholder="estimate it"></label>' +
    '<p id="paySplit" class="muted"></p><div class="row"><button class="primary" id="payOk">Record</button><button id="payNo">Cancel</button></div></div>';
  md.hidden = false;
  const val = n => $('[name="' + n + '"]', md).value;
  const show = async () => {
    try {
      const r = await api('POST', 'mortgages', { action: 'split', id: it.id, date: val('date'), total: val('total'), interest: val('interest') });
      $('#paySplit').innerHTML = 'Will record: interest <b>' + esc(r.interest) + '</b> (box 44)' + basisTag(r.basis) + ' and capital <b>' + esc(r.capital) + '</b> (not an expense). ' + esc(r.note);
    } catch (x) { $('#paySplit').textContent = x.message; }
  };
  $$('input', md).forEach(i => { i.oninput = () => { clearTimeout(show.t); show.t = setTimeout(show, 300); }; });
  show();
  const close = () => { md.hidden = true; md.innerHTML = ''; };
  $('#payNo').onclick = close;
  $('#payOk').onclick = async () => {
    try {
      const r = await api('POST', 'mortgages', { action: 'payment', id: it.id, date: val('date'), total: val('total'), interest: val('interest') });
      close(); toast('Recorded: interest ' + r.interest + ', capital ' + r.capital + '. Both can be put back from the History of changes.'); render();
    } catch (x) { $('#paySplit').textContent = x.message; }
  };
}

/* ---------------------------------------------------------------- Mileage and use of home */
SCREEN_FN.travel = async main => {
  await loadP();
  const c = await api('GET', 'claims?year=' + P.year);
  const props = c.properties.map(p => [p.id, p.name]);
  const vehs = c.vehicles.map(v => [v.id, v.name]);
  const t = c.totals;
  main.innerHTML = '<div class="row between"><h1>Mileage and use of home</h1>' + yearPicker(render) + '</div>' +
    '<div class="tiles">' + [['Miles ' + c.year, t.miles], ['Mileage claim', t.mileage], ['Use of home claim', t.home], ['Total (box 29)', t.total]]
      .map(x => '<div class="tile"><div class="muted">' + esc(x[0]) + '</div><div class="big">' + esc(x[1]) + '</div></div>').join('') + '</div>' +
    '<p class="muted">Both are worked out here and added to each owner\'s tax summary as other allowable expenses (box 29), split by the property\'s shares. They are not typed in Money in and out.</p>' +
    /* vehicles */
    '<div class="card"><div class="row between"><h3>Vehicles</h3>' + (isAdmin() ? '<button id="vAdd">Add a vehicle</button>' : '') + '</div>' +
    grid('vehGrid', [{ key: 'name', label: 'Vehicle', width: 180, edit: true }, { key: 'reg', label: 'Registration', width: 110, edit: true },
      { key: 'vtype', label: 'Kind', width: 120, edit: true, opts: c.vtypes }, { key: 'notes', label: 'Notes', width: 260, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-varch="' + r.id + '">Archive</button>' : '' }], c.vehicles, isAdmin() ? editRec('vehicle') : null) +
    '<p class="muted small">Using the mileage rates for a vehicle means its actual running costs (fuel, insurance, repairs) cannot also be claimed.</p></div>' +
    /* trips */
    '<div class="card"><div class="row between"><h3>Trips ' + esc(c.year) + '</h3>' + (isAdmin() && vehs.length && props.length ? '<button class="primary" id="tAdd">Add a trip</button>' : '') + '</div>' +
    (c.rates ? '<p class="muted small">Rates for ' + esc(c.year) + ': ' + esc(c.rates.text) + ' (first 10,000 miles a year per vehicle, then the lower rate). ' +
      (c.rates.status === 'Enacted' ? '' : pill(c.rates.status, 'warn') + ' ') + esc(c.rates.source) + '</p>' : '<p class="pill bad">No mileage rates for ' + esc(c.year) + ' in the program: trips are not valued.</p>') +
    (vehs.length ? '' : '<p class="pill warn">Add a vehicle first.</p>') +
    grid('tripGrid', [
      { key: 'date', label: 'Date', width: 100, edit: true, render: r => ukDate(r.date) },
      { key: 'vehicle_id', label: 'Vehicle', width: 130, edit: true, opts: vehs, render: r => recLink('vehicle', r.vehicle_id, r.vehicle) },
      { key: 'property_id', label: 'Property', width: 130, edit: true, opts: props, render: r => recLink('property', r.property_id, r.property) },
      { key: 'purpose', label: 'Purpose', width: 240, edit: true, render: r => recLink('trip', r.id, r.purpose) }, { key: 'miles', label: 'Miles', width: 80, edit: true, num: true },
      { key: 'claim', label: 'Claim', width: 90, num: true, render: r => r.claim.pence == null ? pill('Unknown', 'bad') : pounds(r.claim.pence) },
      { key: 'how', label: 'How', width: 170, render: r => '<span class="small muted">' + esc(r.claim.note || '') + '</span>' },
      { key: 'basis', label: 'Miles are', width: 100, edit: true, opts: [['known', 'Known'], ['estimated', 'Estimated'], ['assumed', 'Assumed']], render: r => r.basis === 'known' ? 'Known' : pill(r.basis, 'warn') },
      { key: 'passengers', label: 'Passengers (not paid)', width: 150, edit: true },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-tarch="' + r.id + '">Archive</button>' : '' }], c.trips, isAdmin() ? editRec('trip') : null) + '</div>' +
    /* use of home */
    '<div class="card"><div class="row between"><h3>Use of home ' + esc(c.year) + '</h3><div class="row"><button id="hPct">Work out a share (rooms × hours)</button>' +
    (isAdmin() && props.length ? '<button class="primary" id="hAdd">Add a household cost</button>' : '') + '</div></div>' +
    '<p class="muted">Household bills on the date paid. Only the business share is claimed; with no share set nothing is claimed. HMRC sets no flat rate for landlords (PIM2100): the share is your own fair figure, so say how you worked it out.</p>' +
    (t.home_unset_p ? '<p class="pill warn">' + esc(t.home_unset) + ' of costs have no share set, so nothing is claimed for them.</p>' : '') +
    (c.from_bills && c.from_bills.length ? '<div class="ibelse card"><h3>From your household bills <span class="muted small">' + c.from_bills.length + ' to add</span></h3>' +
      '<p class="muted small">Payments of bills that already count towards use of home, found on Bank, with no household cost here yet. Tick the ones to add: each gets the same share as the last cost of its kind this year.</p>' +
      '<table class="grid"><thead><tr><th></th><th>Date paid</th><th>Bill</th><th>Cost</th><th class="num">Amount</th><th class="num">Share</th><th class="num">Claim</th></tr></thead><tbody>' +
      c.from_bills.map(f => '<tr><td>' + (isAdmin() ? '<input type="checkbox" class="hfbtick" data-line="' + f.line + '" checked>' : '') + '</td><td>' + ukDate(f.date) + '</td><td>' +
        recLink('hh_bill', f.bill_id, f.bill) + '</td><td>' + esc(f.kind) + '</td><td class="num">' + pounds(f.amount_p) + '</td><td class="num">' + (f.pct == null ? pill('not set', 'warn') : esc(f.pct) + '%') +
        '</td><td class="num">' + (f.claim_p == null ? '<span class="muted">nothing</span>' : pounds(f.claim_p)) + '</td></tr>').join('') + '</tbody></table>' +
      (isAdmin() ? '<div class="row"><button class="primary" id="hfbAdd">Add the ticked</button></div>' : '') + '</div>' : '') +
    grid('homeGrid', [
      { key: 'date', label: 'Date paid', width: 100, edit: true, render: r => ukDate(r.date) },
      { key: 'kind', label: 'Cost', width: 140, edit: true, opts: c.home_kinds, render: r => recLink('home_cost', r.id, r.kind) },
      { key: 'hh_bill_id', label: 'Household bill and supplier', width: 200, edit: true, opts: [['', 'Not linked']].concat(c.hh_bills),
        render: r => r.hh_bill_id ? recLink('hh_bill', r.hh_bill_id, r.bill) + (r.supplier_id ? '<div class="small">' + recLink('contact', r.supplier_id, r.supplier) + '</div>' : '') : '<span class="muted small">Not linked</span>' },
      { key: 'amount', label: 'Amount', width: 100, edit: true, num: true, raw: r => poundsRaw(r.amount_p), render: r => pounds(r.amount_p) },
      { key: 'pct', label: 'Business %', width: 100, edit: true, num: true, render: r => r.pct == null ? pill('not set', 'warn') : esc(r.pct) + '%' },
      { key: 'claim', label: 'Claim', width: 90, num: true, render: r => r.claim_p == null ? '<span class="muted">nothing</span>' : pounds(r.claim_p) },
      { key: 'pct_basis', label: 'Share is', width: 100, edit: true, opts: [['known', 'Known'], ['estimated', 'Estimated'], ['assumed', 'Assumed']], render: r => r.pct_basis === 'known' ? 'Known' : pill(r.pct_basis, 'warn') },
      { key: 'pct_note', label: 'How the share was worked out', width: 240, edit: true },
      { key: 'property_id', label: 'Property', width: 120, edit: true, opts: props, render: r => recLink('property', r.property_id, r.property) },
      { key: 'x', label: '', width: 90, render: r => isAdmin() ? '<button data-harch="' + r.id + '">Archive</button>' : '' }], c.homes, isAdmin() ? editRec('home_cost', { amount: 'amount_p' }) : null) + '</div>';
  setTimeout(() => {
    $$('[data-varch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('vehicle', +b.dataset.varch, 'this vehicle')) render(); }; });
    $$('[data-tarch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('trip', +b.dataset.tarch, 'this trip')) render(); }; });
    $$('[data-harch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('home_cost', +b.dataset.harch, 'this cost')) render(); }; });
  }, 0);
  const va = $('#vAdd');
  if (va) va.onclick = async () => {
    const v = await ask('Add a vehicle', 'The kind sets the mileage rate.', [{ name: 'name', label: 'Name (e.g. Main car)', required: true },
      { name: 'reg', label: 'Registration' }, { name: 'vtype', label: 'Kind', type: 'select', opts: c.vtypes, value: 'Car' }], 'Add');
    if (!v) return;
    try { await rec('add', 'vehicle', v); toast('Vehicle added.'); render(); } catch (x) { toast(x.message, true); }
  };
  const ta = $('#tAdd');
  if (ta) ta.onclick = async () => {
    const v = await ask('Add a trip', 'A journey for the property business: the miles there and back. Ordinary trips between home and a workplace are not business trips.', [
      { name: 'date', label: 'Date (dd/mm/yyyy)', value: ukDate(new Date().toISOString().slice(0, 10)), required: true },
      { name: 'vehicle_id', label: 'Vehicle', type: 'select', opts: vehs }, { name: 'property_id', label: 'Property', type: 'select', opts: props },
      { name: 'purpose', label: 'Purpose (e.g. meet gas engineer)', required: true }, { name: 'miles', label: 'Miles (there and back)', required: true },
      { name: 'basis', label: 'Miles are', type: 'select', opts: [['known', 'Known (measured)'], ['estimated', 'Estimated']] },
      { name: 'passengers', label: 'Passengers (recorded, not paid)' }], 'Add');
    if (!v) return;
    try { await rec('add', 'trip', v); toast('Trip added.'); render(); } catch (x) { toast(x.message, true); }
  };
  const hfb = $('#hfbAdd');
  if (hfb) hfb.onclick = async () => {
    const lines = $$('.hfbtick', main).filter(x => x.checked).map(x => +x.dataset.line);
    if (!lines.length) return toast('Tick at least one payment.', true);
    try { const r = await api('POST', 'claims', { action: 'from_bills', lines }); toast(r.added + ' added. Each can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
  const hp = $('#hPct');
  hp.onclick = async () => {
    const v = await ask('Work out a share: rooms × hours', 'Count living rooms, bedrooms and offices (not the kitchen, bathroom or hall). The share is (business rooms ÷ rooms) × (business hours ÷ hours the room is in use). A common fair method, not an HMRC formula.', [
      { name: 'rooms', label: 'Rooms in the home', value: '5' }, { name: 'business_rooms', label: 'Rooms used for the property business', value: '1' },
      { name: 'business_hours', label: 'Hours a week on the property business', value: '1' }, { name: 'room_hours', label: 'Hours a week that room is in use', value: '40' }], 'Work it out');
    if (!v) return;
    try { const r = await api('POST', 'claims', Object.assign({ action: 'pct' }, v)); await ask('Business share: ' + r.pct + '%', 'From ' + esc(r.note) + '. Type ' + esc(r.pct) + ' in Business % for each cost it applies to (heating, lighting, power), and copy this into "How the share was worked out". Phone and broadband are usually worked out from the share of use instead.', [], 'Close'); } catch (x) { toast(x.message, true); }
  };
  const ha = $('#hAdd');
  if (ha) ha.onclick = async () => {
    const v = await ask('Add a household cost', 'The whole bill on the date paid; only the business share is claimed.', [
      { name: 'date', label: 'Date paid (dd/mm/yyyy)', required: true }, { name: 'kind', label: 'Cost', type: 'select', opts: c.home_kinds },
      { name: 'amount_p', label: 'Amount (£)', required: true }, { name: 'pct', label: 'Business share % (empty if not decided)' },
      { name: 'pct_basis', label: 'Share is', type: 'select', opts: [['assumed', 'Assumed'], ['estimated', 'Estimated'], ['known', 'Known']] },
      { name: 'pct_note', label: 'How the share was worked out' }, { name: 'property_id', label: 'Property', type: 'select', opts: props },
      { name: 'hh_bill_id', label: 'Household bill it is part of', type: 'select', opts: [['', 'Not linked']].concat(c.hh_bills) }], 'Add');
    if (!v) return;
    try { await rec('add', 'home_cost', v); toast('Added.'); render(); } catch (x) { toast(x.message, true); }
  };
};
