/* BMPropertyOS 0.24.0: Purchase planner. What buying one more let property would take (deposit, stamp duty, fees,
   refurbishment, the cash you have and what is short) and give (the lender's stress test, the first year's cash flow
   before and after tax for each owner, yields and break-evens). Each plan can be saved as a record (with its history);
   its result is worked out each time (bmpos/planner.py) and never saved. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'checks'), 0, ['planner', 'Purchase planner']);
NAV_GROUPS[0][1].splice(NAV_GROUPS[0][1].indexOf('scenarios') + 1, 0, 'planner');
NAV_ICON.planner = '⌂';
const PL = { plan: null, id: null, name: '', notes: '', result: null };

const plIn = (key, v, attrs) => '<input data-k="' + esc(key) + '" value="' + esc(v == null ? '' : v) + '" ' + (attrs || 'size="9"') + '>';
const plSel = (key, v, opts) => '<select data-k="' + esc(key) + '">' + opts.map(o => '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
const plLab = (label, html, why) => '<label' + (why ? ' title="' + esc(why) + '"' : '') + '>' + esc(label) + ' ' + html + '</label>';
const plMonths = n => n + ' month' + (n === 1 ? '' : 's') + (n >= 24 ? ' (' + (n / 12).toFixed(1).replace('.0', '') + ' years)' : '');
const plRow = h => '<div class="row" style="flex-wrap:wrap;gap:12px">' + h + '</div>';

function plRead(main) {
  const p = JSON.parse(JSON.stringify(PL.plan));
  $$('[data-k]', main).forEach(el => {
    const k = el.dataset.k, v = el.type === 'checkbox' ? (el.checked ? 'yes' : 'no') : el.value.trim();
    if (k.startsWith('funding.')) { p.funding = p.funding || {}; p.funding[k.slice(8)] = v; } else if (k.startsWith('owners.')) { const [, id, f] = k.split('.'); p.owners = p.owners || {}; p.owners[id] = p.owners[id] || {}; p.owners[id][f] = v; } else p[k] = v;
  });
  PL.name = ($('#plName', main) || {}).value || PL.name;
  PL.notes = ($('#plNotes', main) || {}).value || '';
  return p;
}

function plEditor(d) {
  const x = plParts(d);
  return x.name + x.buy + x.let + x.loan + x.cash + x.funding + x.buttons;
}

/* 0.41.0: the editor in parts, so the step-by-step page can show one part at a time */
function plParts(d) {
  const p = PL.plan, fx = d.facts;
  const lab = (d.money.concat(d.nums)).reduce((a, f) => { a[f.key] = f.label; return a; }, {});
  const f = (k, size, why) => plLab(lab[k], plIn(k, p[k], 'size="' + (size || 9) + '"'), why);
  return {
    name: '<div class="card"><div class="row" style="flex-wrap:wrap;gap:12px">' +
    '<label>Name <input id="plName" size="28" value="' + esc(PL.name) + '"></label><label>Notes <input id="plNotes" size="40" value="' + esc(PL.notes) + '"></label></div></div>',
    buy: '<div class="card"><h3>The property and buying it</h3>' + plRow(
      plLab('Buying in', '<input type="month" data-k="month" value="' + esc(p.month || '') + '">') + f('price', 10) +
      plLab('Nation', plSel('nation', p.nation || 'England', d.nations)) +
      '<label><input type="checkbox" data-k="higher"' + (p.higher !== 'no' ? ' checked' : '') + '> Higher rates (an additional home)</label>' +
      f('duty', 9)) + plRow(f('legal', 7) + f('survey', 7) + f('lender_fee', 7) + f('broker_fee', 7) + f('other_costs', 7)) +
    plRow(f('refurb', 8) + f('refurb_months', 3)) + '</div>',
    let: '<div class="card"><h3>Letting it</h3>' + plRow(f('rent', 8) + f('void_pct', 4) + f('agent_pct', 4) + f('agent_vat_pct', 4) + f('maint_pct', 4)) +
    plRow(f('insurance', 7) + f('ground_rent', 7) + f('other_yearly', 7)) + '</div>',
    loan: '<div class="card"><h3>The loan</h3>' + plRow(f('deposit_pct', 4) + f('rate', 5) + plLab('Type', plSel('loan_kind', p.loan_kind || 'Interest only', d.loan_kinds)) +
      f('term_years', 3) + f('stress_rate', 5) + f('icr', 5)) +
    '<p class="small muted">The stress rate and interest cover are what lenders typically use; leave them empty for the typical figures, or type your lender\'s.</p></div>',
    cash: '<div class="card"><h3>Your cash</h3>' + plRow(
      plLab(lab.cash_use, plIn('cash_use', p.cash_use, 'size="9" placeholder="' + esc((fx.cash_p / 100).toFixed(2)) + '"'), fx.cash_why) +
      plLab(lab.saving_m, plIn('saving_m', p.saving_m, 'size="8" placeholder="' + esc((fx.saving_p / 100).toFixed(2)) + '"'), fx.saving_why)) +
    '<p class="small muted">Grey figures come from Household wealth (hover for where from); type over them to try something else.</p>' +
    (fx.people.length ? '<h4>Owners</h4>' + plRow(fx.people.map(o => {
      const ow = (p.owners || {})[o.id] || {};
      return plLab(o.name + '\'s share %', plIn('owners.' + o.id + '.share', ow.share, 'size="4" placeholder="equal"')) +
        plLab('tax band', '<select data-k="owners.' + o.id + '.band">' + d.bands.map(b => '<option' + ((ow.band || 'basic') === b ? ' selected' : '') + '>' + b + '</option>').join('') + '</select>');
    }).join('')) + '<p class="small muted">The tax band is the band each owner\'s share of the profit falls in. Other income and allowances are not taken into account.</p>' : '') + '</div>',
    funding: plFundIn(d),
    buttons: '<div class="row"><button class="primary" id="plRun">Work it out</button>' + (isAdmin() ? ' <button id="plSave">Save</button>' + (PL.id ? ' <button id="plSaveNew">Save as a new plan</button>' : '') : '') + '</div>'
  };
}

function plFundIn(d) {
  const fd = Object.assign({}, d.funding.defaults), lab = {};
  Object.entries(PL.plan.funding || {}).forEach(([k, v]) => { if (v !== '' && v != null) fd[k] = v; });
  d.funding.money.concat(d.funding.nums).forEach(x => { lab[x.key] = x.label; });
  const fi = (k, size) => plLab(lab[k], '<input data-k="funding.' + k + '" value="' + esc(fd[k] == null ? '' : fd[k]) + '" size="' + (size || 6) + '">');
  const props = d.facts_funding || [];
  return '<div class="card"><h3>Finding the cash</h3><p class="small muted">The ways to fund it are compared side by side under the result. These are the lending terms assumed; type your lender\'s if you have them.</p>' +
    plRow(plLab('Borrow against', '<select data-k="funding.prop"><option value="">(the first with a value)</option>' + props.map(x => '<option value="' + x.id + '"' + (String(fd.prop) === String(x.id) ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>') +
      fi('value', 9) + fi('max_ltv', 4) + fi('rate', 4) + fi('fees', 6) + plLab('Type', '<select data-k="funding.kind">' + d.funding.kinds.map(o => '<option' + (o === fd.kind ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>') + fi('term_years', 3)) +
    plRow(fi('refi_rate', 4) + fi('refi_fees', 6) + fi('home_max_ltv', 4) + fi('home_rate', 4) + fi('home_fees', 6)) +
    plRow(fi('buffer', 8) + fi('savings_rate', 4)) + '</div>';
}

function plFunding(fu) {
  const st = fu.strategies;
  const row = (label, f) => '<tr><td>' + esc(label) + '</td>' + st.map(s => '<td class="num" style="white-space:normal;max-width:220px">' + (s.ok || label === 'Possible?' || label === 'How' ? f(s) : '') + '</td>').join('') + '</tr>';
  const ym = p => p ? new Date(+p.slice(0, 4), +p.slice(5, 7) - 1, 1).toLocaleString('en-GB', { month: 'short', year: 'numeric' }) : '';
  return '<div class="card"><h3>Ways to find the cash</h3><p class="small muted">' + fcMoney(fu.need) + ' needed; ' + fcMoney(fu.have) + ' in cash and savings' +
    (fu.short ? ', ' + fcMoney(fu.short) + ' short.' : '.') + ' Yearly effect = the new property\'s cash after tax, less the new interest after the finance cost reduction, less the interest your savings would have earned' +
    ', less any change in interest on a remortgaged loan.</p><div style="overflow-x:auto"><table class="grid fc"><thead><tr><th></th>' + st.map(s => '<th class="num" style="white-space:normal;min-width:130px;max-width:220px">' + esc(s.name) + '</th>').join('') + '</tr></thead><tbody>' +
    row('How', s => '<span class="small">' + esc(s.how) + '</span>') +
    row('Possible?', s => s.ok ? pill('Yes', 'ok') : pill('No', 'bad') + '<br><span class="small">' + esc(s.why_not) + '</span>') +
    row('Money there', s => ym(s.ready)) + row('Your savings used', s => fcMoney(s.savings_used)) + row('Cash left after', s => fcMoney(s.buffer_left)) +
    row('Borrowed (with fees)', s => fcMoney(s.borrowed)) + row('Secured on', s => esc(s.security)) + row('Loan to value after', s => s.ltv_after ? esc(s.ltv_after) + '%' : '') +
    row('Passes the stress test', s => s.stress_ok == null ? '' : s.stress_ok ? pill('Yes', 'ok') : pill('No', 'warn')) +
    row('Monthly payment on it', s => fcMoney(s.pay_m)) + row('Interest a year', s => fcMoney(-s.interest)) + row('Finance cost reduction', s => fcMoney(s.credit)) +
    row('Savings interest given up', s => fcMoney(-s.lost)) + row('Change on the old loan', s => s.refi_change ? fcMoney(-s.refi_change) : '') +
    '<tr class="tot"><td><b>Yearly effect after tax</b></td>' + st.map(s => '<td class="num"><b>' + (s.ok ? fcMoney(s.yearly) : '') + '</b></td>').join('') + '</tr>' +
    row('Return on your own cash', s => s.cash_return == null ? 'none of your own' : esc(s.cash_return) + '%') +
    '</tbody></table></div><ul class="small">' + st.filter(s => s.notes.length).map(s => '<li><b>' + esc(s.name) + ':</b> ' + s.notes.map(esc).join(' ') + '</li>').join('') + '</ul>' +
    '<p class="small muted">A comparison to help you decide, not advice. A lender decides what it will lend; check fees and charges with them.</p></div>';
}

function plAdvice(a) {
  const mark = st => pill(({ ok: 'Pass', warn: 'Watch', fail: 'Fail' })[st], ({ ok: 'ok', warn: 'warn', fail: 'bad' })[st]);
  return '<div class="card ' + (a.verdict === 'fail' ? 'warnbox' : '') + '"><h3>Should you go ahead? ' + mark(a.verdict) + ' ' + esc(a.verdict_text) + '</h3>' +
    '<table class="grid fc"><tbody>' + a.checks.map(c => '<tr><td>' + mark(c.state) + '</td><td><b>' + esc(c.label) + '</b></td><td class="small" style="white-space:normal">' + esc(c.why) +
      (c.fix ? '<br><span class="muted">What would change it: ' + esc(c.fix) + '</span>' : '') + '</td></tr>').join('') + '</tbody></table>' +
    (a.ranked.length ? '<h4>Ways to find the cash, best fit first</h4><ol class="small">' + a.ranked.map(s => '<li><b>' + esc(s.name) + '</b>' + (s.ok ? '' : ' ' + pill('not possible', 'bad')) +
      (s.reasons.length ? ': ' + esc(s.reasons.join('; ')) + '.' : '') + (s.risks.length ? ' <span class="warn-text">' + (s.ok ? 'Watch: ' : 'Why not: ') + esc(s.risks.join('; ')) + '.</span>' : '') + '</li>').join('') + '</ol>' +
      '<p class="small muted">Ranked by fixed rules: possible first, then passing the stress test on what it is secured on, then the money there soonest, then the best yearly effect after tax.</p>' : '') +
    '<p class="small muted">' + esc(a.not_advice) + '</p></div>';
}

function plSens(a) {
  const worst = Math.max(1, ...a.sensitivity.map(x => Math.abs(x.change)));
  return '<div class="card"><h3>What if things change</h3><p class="small muted">The plan worked out again with one thing changed at a time, largest effect first. Now: ' + fcMoney(a.base_after_tax) + ' a year after tax.</p>' +
    '<table class="grid fc"><thead><tr><th>If…</th><th class="num">Cash after tax, first year</th><th class="num">Change</th><th style="width:200px"></th><th>Stress test</th></tr></thead><tbody>' +
    a.sensitivity.map(x => '<tr><td>' + esc(x.label) + '</td><td class="num">' + fcMoney(x.after_tax) + '</td><td class="num">' + fcMoney(x.change) + '</td>' +
      '<td><div style="height:10px;width:' + Math.round(Math.abs(x.change) * 190 / worst) + 'px;background:' + (x.change < 0 ? 'var(--bad)' : 'var(--ok, #2e7d32)') + ';border-radius:2px"></div></td>' +
      '<td>' + (x.passes ? pill('Passes', 'ok') : pill('Fails', 'bad')) + '</td></tr>').join('') + '</tbody></table></div>';
}

function plResult(r, bare) {
  if (!r.ready) return '<div class="card warnbox"><h3>Not enough to work it out yet</h3><p>Still needed: ' + r.missing.map(esc).join('; ') + '.</p></div>';
  const out = plResultFull(r);
  if (!bare) return out;
  // 0.41.0: the working only (the step-by-step page shows the answer, figures and advice above it)
  const at = out.indexOf('<div class="row" style="align-items:flex-start');
  return at < 0 ? out : out.slice(at);
}

function plResultFull(r) {
  const b = r.buy, c = r.cash, l = r.loan, y = r.year, rt = r.returns;
  const tile = (label, v, sub) => '<div class="tile"><div class="muted">' + esc(label) + '</div><div class="big">' + v + '</div>' + (sub ? '<div class="small muted">' + sub + '</div>' : '') + '</div>';
  const tr = (label, v, strong, why) => '<tr' + (strong ? ' class="tot"' : '') + '><td' + (why ? ' title="' + esc(why) + '"' : '') + '>' + (strong ? '<b>' + esc(label) + '</b>' : esc(label)) + '</td><td class="num">' + (strong ? '<b>' + fcMoney(v) + '</b>' : fcMoney(v)) + '</td></tr>';
  const ym = p => p ? new Date(+p.slice(0, 4), +p.slice(5, 7) - 1, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' }) : '';
  return '<h2>The result</h2><div class="tiles">' +
    tile('Cash needed', fcMoney(b.need), 'deposit, stamp duty, fees and work') +
    tile(c.short ? 'Short by' : 'Left over', c.short ? '<span class="bad-text">' + fcMoney(c.short) + '</span>' : fcMoney(c.left_after),
      c.short ? (c.months_to_save ? 'about ' + plMonths(c.months_to_save) + ' of saving (ready ' + ym(c.ready_month) + ')' : 'nothing recorded as saved each month') : 'of the cash you have') +
    tile('Stress test', l.passes ? pill('Passes', 'ok') : pill('Fails', 'bad'), 'needs ' + fcMoney(l.need_rent) + ' a month rent') +
    tile('Cash after tax, first year', fcMoney(y.after_tax), fcMoney(Math.round(y.after_tax / 12)) + ' a month') +
    tile('Return on cash put in', esc(rt.cash_return) + '%', 'after tax; ' + esc(rt.before_tax_return) + '% before tax') + '</div>' +
    (r.advice && r.advice.ready ? plAdvice(r.advice) : '') +
    (r.notes.length ? '<div class="card warnbox"><ul>' + r.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></div>' : '') +
    '<div class="row" style="align-items:flex-start;flex-wrap:wrap;gap:12px">' +
    '<div class="card" style="flex:1;min-width:320px"><h3>Cash to buy it</h3><table class="grid fc"><tbody>' +
      tr('Deposit (' + (100 - +b.ltv) + '% of the price)', b.deposit) + tr('Stamp duty / LBTT / LTT', b.duty, false, b.duty_why) +
      b.fees.map(x => tr(x.label, x.amount)).join('') + (b.refurb ? tr('Refurbishment', b.refurb) : '') +
      (b.hold_cost ? tr('Holding it for ' + b.hold_months + ' month' + (b.hold_months === 1 ? '' : 's') + ' before it is let', b.hold_cost, false, 'Loan payments and the yearly bills for those months.') : '') +
      tr('Cash needed', b.need, true) + tr('Cash you have', c.have, false, c.have_why) +
      (c.short ? tr('Short by', -c.short, true) : tr('Left over', c.left_after, true)) + '</tbody></table>' +
      '<p class="small muted">Tax on buying: ' + esc(b.duty_why) + '</p>' +
      (c.short ? '<p class="small">Saving ' + fcMoney(c.save) + ' a month' + (c.months_to_save ? ', the cash is there in about <b>' + plMonths(c.months_to_save) + '</b> (' + ym(c.ready_month) + ').' : '.') +
        (c.per_month ? ' To buy in ' + ym(r.month) + ' you would need to save <b>' + fcMoney(c.per_month) + '</b> a month.' : '') + '</p><p class="small muted">' + esc(c.save_why) + '</p>' : '') + '</div>' +
    '<div class="card" style="flex:1;min-width:320px"><h3>The loan</h3><table class="grid fc"><tbody>' +
      tr('Borrowed (' + esc(b.ltv) + '% loan to value)', b.loan) + '<tr><td>' + esc(l.kind) + ' at ' + esc(l.rate) + '% over ' + l.term_years + ' years</td><td class="num">' + fcMoney(l.pay_m) + ' a month</td></tr>' +
      '<tr><td title="' + esc(l.stress_why) + '">Stress rate</td><td class="num">' + esc(l.stress_rate) + '%</td></tr>' +
      '<tr><td title="' + esc(l.icr_why) + '">Interest cover needed</td><td class="num">' + esc(l.icr) + '%</td></tr>' +
      tr('Rent the lender would want', l.need_rent) + tr('Most it would lend on this rent', l.max_loan) + '</tbody></table>' +
      '<p class="small muted">' + esc(l.stress_why) + ' ' + esc(l.icr_why) + '</p></div></div>' +
    '<div class="card"><h3>The first full year let (from ' + ym(r.first_let) + ')</h3><table class="grid fc"><tbody>' +
      tr('Rent', y.rent) + (y.void ? tr('Empty time', -y.void) : '') + (y.agent ? tr('Letting agent fee with VAT', -y.agent) : '') +
      (y.maint ? tr('Repairs allowance', -y.maint) : '') + (y.bills ? tr('Insurance, ground rent and other bills', -y.bills) : '') +
      tr('Profit before interest', y.profit, true) + tr('Loan interest', -y.interest) + (y.capital ? tr('Capital repaid', -y.capital) : '') +
      tr('Cash before tax', y.before_tax, true) + tr('Income tax (estimate, ' + r.tax_year + ' rules)', -y.tax) + tr('Cash after tax', y.after_tax, true) + '</tbody></table>' +
      (r.owners.length > 1 || (r.owners[0] && r.owners[0].id) ? '<h4>Each owner</h4><table class="grid fc"><thead><tr><th>Owner</th><th class="num">Share</th><th>Band</th><th class="num">Profit</th><th class="num">Interest</th>' +
        '<th class="num">Tax before the reduction</th><th class="num">Finance cost reduction</th><th class="num">Tax</th><th class="num">Cash after tax</th></tr></thead><tbody>' +
        r.owners.map(o => '<tr><td>' + esc(o.name) + '</td><td class="num">' + esc(o.share) + '%</td><td>' + esc(o.band) + ' (' + esc(o.rate) + '%)</td><td class="num">' + fcMoney(o.profit) + '</td><td class="num">' + fcMoney(o.interest) +
          '</td><td class="num">' + fcMoney(o.tax_before) + '</td><td class="num">' + fcMoney(-o.credit) + '</td><td class="num">' + fcMoney(o.tax) + '</td><td class="num">' + fcMoney(o.cash) + '</td></tr>').join('') + '</tbody></table>' : '') + '</div>' +
    '<div class="card"><h3>Returns and margins</h3><table class="grid fc"><tbody>' +
      '<tr><td>Gross yield (rent on the price)</td><td class="num">' + esc(rt.gross_yield) + '%</td></tr>' +
      '<tr><td>Net yield (profit before interest on the price)</td><td class="num">' + esc(rt.net_yield) + '%</td></tr>' +
      '<tr><td>Cash return on the cash put in, before and after tax</td><td class="num">' + esc(rt.before_tax_return) + '% · ' + esc(rt.cash_return) + '%</td></tr>' +
      '<tr><td>Rent at which the cash before tax is nil</td><td class="num">' + (rt.be_rent == null ? '–' : fcMoney(rt.be_rent) + ' a month') + '</td></tr>' +
      '<tr><td>Interest rate at which the cash before tax is nil</td><td class="num">' + (rt.be_rate == null ? 'none: the rent does not cover the repayments' : esc(rt.be_rate) + '%') + '</td></tr>' +
      '</tbody></table></div>' + (r.advice && r.advice.ready ? plSens(r.advice) : '') + (r.funding ? plFunding(r.funding) : '') +
    '<div class="card"><h3>What this rests on</h3><ul class="small">' + r.uses.concat(r.funding ? r.funding.uses : []).map(u => '<li style="margin-bottom:6px">' + pill(u.basis, u.basis === 'Enacted' || u.basis === 'Known' ? 'ok' : 'warn') + ' ' + esc(u.what) + '</li>').join('') +
      '</ul><p class="small muted">A plan is a what-if, not a record of what happened, and it is not financial advice: check the figures with your lender, solicitor and accountant before you commit.</p></div>';
}

SCREEN_FN.planner = async main => {
  const d = await api('GET', 'planner');
  if (!PL.plan) { PL.plan = d.template; PL.name = 'New purchase'; }
  main.innerHTML = '<h1>Purchase planner</h1>' +
    '<p class="muted">What buying another let property would take and give: the cash needed and what is short, the lender\'s stress test, and the first year\'s cash flow and tax for each owner. ' +
    'Your cash and saving come from Household wealth; everything else is a figure you type. Nothing here is added to your accounts.</p>' +
    '<div class="card"><h3>Saved plans</h3>' + (d.saved.length ? '<table class="grid fc"><tbody>' + d.saved.map(s => '<tr><td><b>' + esc(s.name) + '</b>' + (s.id === PL.id ? ' ' + pill('open', 'ok') : '') +
      '<br><span class="small muted">' + esc(s.notes) + '</span></td><td><button data-open="' + s.id + '">Open</button>' + (isAdmin() ? ' <button data-arch="' + s.id + '">Archive</button>' : '') + '</td></tr>').join('') +
      '</tbody></table><p><button id="plNew">New plan</button></p>' : '<p class="muted">None yet. Fill in the figures below, work it out, and save it if you want to keep it.</p>') + '</div>' +
    '<h2>' + esc(PL.id ? 'Plan: ' + PL.name : 'A new plan') + '</h2>' + plEditor(d) + (PL.result ? plResult(PL.result) : '');
  const run = async () => {
    const plan = plRead(main);
    try { PL.result = await api('POST', 'plannerrun', { plan }); PL.plan = plan; render(); } catch (x) { PL.plan = plan; toast(x.message, true); }
  };
  $('#plRun').onclick = run;
  $$('[data-open]', main).forEach(b => { b.onclick = async () => {
    const s = d.saved.find(x => x.id === +b.dataset.open); PL.id = s.id; PL.name = s.name; PL.notes = s.notes; PL.plan = s.plan;
    try { PL.result = await api('POST', 'plannerrun', { plan: s.plan }); } catch (x) { PL.result = null; }
    render();
  }; });
  $$('[data-arch]', main).forEach(b => { b.onclick = async () => {
    if (await archiveIt('purchase', +b.dataset.arch, 'this plan')) { if (PL.id === +b.dataset.arch) PL.id = null; render(); }
  }; });
  const nw = $('#plNew'); if (nw) nw.onclick = () => { PL.plan = d.template; PL.id = null; PL.name = 'New purchase'; PL.notes = ''; PL.result = null; render(); };
  const save = async asNew => {
    const plan = plRead(main);
    const v = await ask(asNew || !PL.id ? 'Save this plan' : 'Save the changes', 'Saved with its history, so it can be put back.', [{ name: 'reason', label: 'Reason', required: true, value: asNew || !PL.id ? 'new purchase plan' : '' }], 'Save');
    if (!v) return;
    try {
      const values = { name: PL.name || 'Purchase plan', notes: PL.notes, plan: JSON.stringify(plan) };
      const r = asNew || !PL.id ? await api('POST', 'record', { action: 'add', table: 'purchase', values, reason: v.reason })
        : await api('POST', 'record', { action: 'update', table: 'purchase', id: PL.id, values, reason: v.reason });
      PL.id = r.id || PL.id; PL.plan = plan; toast('Saved. It can be put back from the History of changes.'); render();
    } catch (x) { toast(x.message, true); }
  };
  const sv = $('#plSave'); if (sv) sv.onclick = () => save(false);
  const sn = $('#plSaveNew'); if (sn) sn.onclick = () => save(true);
};

/* 0.27.0: start() moved to the end of 20-sa100.js, now the last screen file. */
