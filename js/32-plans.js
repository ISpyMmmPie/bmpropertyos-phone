/* 0.41.0: Purchase planner and Scenarios rebuilt step by step. Each opens with your saved plans as cards (tick two or
   three to compare them side by side), then short steps, and ends with the answer in one sentence, a few figures and
   a chart. All the working is still there under "Show all the working". The figures come from the same calculators as
   before (bmpos/planner.py, funding.py, advice.py, scenarios.py); a plan is saved only when you press Save. The earlier
   screens stay as PL_FULL and SC_FULL, under "Show the full page". */

const PL_FULL = SCREEN_FN.planner;
const SC_FULL = SCREEN_FN.scenarios;
const PLN = { full: false, step: 'buy', pick: [], cmp: null };
const SCN = { full: false, step: 'basics', cmp: null };
const ymLong = p => p ? new Date(+p.slice(0, 4), +p.slice(5, 7) - 1, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' }) : '';

/* the step tabs and panes: every pane stays on the page (hidden) so nothing typed is lost between steps */
function stepTabs(steps, on, attr) {
  return '<div class="tabs">' + steps.map(([k, t], i) => '<a data-' + attr + '="' + k + '" class="' + (on === k ? 'on' : '') + '">' + (i + 1) + '. ' + esc(t) + '</a>').join('') + '</div>';
}
const stepPane = (attr, k, on, html) => '<div data-' + attr + 'pane="' + k + '"' + (on === k ? '' : ' hidden') + '>' + html + '</div>';
const nextBtn = (attr, k, label) => '<div class="row"><button class="primary" data-' + attr + 'next="' + k + '">' + esc(label) + '</button></div>';

/* one bar split into parts, e.g. where the rent goes */
function splitBar(parts, total) {
  const all = Math.max(1, total);
  return '<div class="splitbar">' + parts.filter(p => p.v > 0).map(p => '<span title="' + esc(p.label + ': ' + pounds(p.v)) + '" style="width:' + (p.v * 100 / all).toFixed(2) + '%;background:' + p.c + '"></span>').join('') + '</div>' +
    '<div class="row small" style="flex-wrap:wrap;gap:10px">' + parts.filter(p => p.v > 0).map(p => '<span><span class="key" style="background:' + p.c + '"></span> ' + esc(p.label) + ' ' + pRound(p.v) + '</span>').join('') + '</div>';
}

/* ---------- Purchase planner ---------- */

function plAnswer(r) {
  if (!r) return '<div class="card"><p class="muted">Fill in the steps, then press <b>Work it out</b>. Nothing is saved until you press Save.</p></div>';
  if (!r.ready) return plResult(r);
  const b = r.buy, c = r.cash, l = r.loan, y = r.year, rt = r.returns, a = r.advice && r.advice.ready ? r.advice : null;
  const price = Math.round(parseFloat(PL.plan.price || 0) * 100);
  const mark = st => pill(({ ok: 'Go', warn: 'Think again', fail: 'Not as it stands' })[st] || st, ({ ok: 'ok', warn: 'warn', fail: 'bad' })[st] || '');
  const lead = 'Buying ' + (price ? 'a ' + pRound(price) + ' property ' : '') + 'in ' + ymLong(r.month) + ' needs <b>' + pRound(b.need) + '</b> in cash. ' +
    (c.short ? 'You have ' + pRound(c.have) + ', so you are <b>' + pRound(c.short) + ' short</b>' + (c.months_to_save ? ': about ' + plMonths(c.months_to_save) + ' of saving (' + ymLong(c.ready_month) + ').' : '.')
      : 'You have ' + pRound(c.have) + ', leaving ' + pRound(c.left_after) + '.');
  const out = y.rent - y.after_tax;
  return '<div class="card answer">' + (a ? '<p>' + mark(a.verdict) + ' ' + esc(a.verdict_text) + '</p>' : '') +
      '<p class="lead">' + lead + '</p>' +
      '<p>In the first full year let it would leave <b>' + pRound(y.after_tax) + '</b> after tax (' + pRound(Math.round(y.after_tax / 12)) + ' a month), a return of ' + esc(rt.cash_return) + '% on the cash you put in. ' +
      'The lender\'s stress test ' + (l.passes ? pill('passes', 'ok') : pill('fails', 'bad')) + ' (it wants ' + pRound(l.need_rent) + ' a month rent).</p>' +
      (r.notes.length ? '<ul class="small">' + r.notes.map(n => '<li class="warn-text">' + esc(n) + '</li>').join('') + '</ul>' : '') + '</div>' +
    '<div class="tiles">' +
      '<div class="tile"><div class="muted">Cash needed</div><div class="big">' + pRound(b.need) + '</div><div class="note">deposit, stamp duty, fees and work</div></div>' +
      '<div class="tile' + (c.short ? ' warn' : '') + '"><div class="muted">' + (c.short ? 'Short by' : 'Left over') + '</div><div class="big' + (c.short ? ' neg' : '') + '">' + pRound(c.short || c.left_after) + '</div><div class="note">of the ' + pRound(c.have) + ' you have</div></div>' +
      '<div class="tile"><div class="muted">After tax, first year</div><div class="big' + (y.after_tax < 0 ? ' neg' : '') + '">' + pRound(y.after_tax) + '</div><div class="note">' + pRound(Math.round(y.after_tax / 12)) + ' a month</div></div>' +
      '<div class="tile"><div class="muted">Gross yield</div><div class="big">' + esc(rt.gross_yield) + '%</div><div class="note">rent on the price; net ' + esc(rt.net_yield) + '%</div></div>' +
    '</div>' +
    '<div class="card"><h3>Where a year\'s rent goes</h3>' + splitBar([
      { label: 'Empty time', v: y.void, c: '#9aa7b1' }, { label: 'Agent', v: y.agent, c: '#c9a227' }, { label: 'Repairs', v: y.maint, c: '#d08a3a' },
      { label: 'Bills', v: y.bills, c: '#b07b5a' }, { label: 'Interest', v: y.interest, c: 'var(--bad)' }, { label: 'Capital repaid', v: y.capital, c: '#7c5ca8' },
      { label: 'Tax', v: y.tax, c: '#5d6e7b' }, { label: 'Left for you', v: Math.max(0, y.after_tax), c: 'var(--brand2)' }], y.rent + Math.max(0, -y.after_tax)) +
      (y.after_tax < 0 ? '<p class="small bad-text">The costs come to ' + pRound(out) + ', more than the rent: ' + pRound(-y.after_tax) + ' a year would have to come from elsewhere.</p>' : '') +
      (rt.be_rent != null ? '<p class="small muted">It breaks even (before tax) at ' + pRound(rt.be_rent) + ' a month rent' + (rt.be_rate != null ? ', or an interest rate of ' + esc(rt.be_rate) + '%' : '') + '.</p>' : '') + '</div>' +
    (a ? '<div class="card"><h3>The checks</h3><table class="grid fc"><tbody>' + a.checks.map(x => '<tr><td>' + pill(({ ok: 'Pass', warn: 'Watch', fail: 'Fail' })[x.state], ({ ok: 'ok', warn: 'warn', fail: 'bad' })[x.state]) + '</td><td><b>' + esc(x.label) + '</b></td><td class="small" style="white-space:normal">' + esc(x.why) +
      (x.fix ? '<br><span class="muted">What would change it: ' + esc(x.fix) + '</span>' : '') + '</td></tr>').join('') + '</tbody></table>' +
      (a.ranked.length ? '<p class="small">Best way to find the cash: <b>' + esc(a.ranked[0].name) + '</b>' + (a.ranked[0].reasons.length ? ' (' + esc(a.ranked[0].reasons.join('; ')) + ')' : '') + '. All the ways are compared in the working below.</p>' : '') +
      '<p class="small muted">' + esc(a.not_advice) + '</p></div>' : '') +
    '<details class="card"><summary><b>Show all the working</b> <span class="muted small">cash to buy it, the loan, the first year for each owner, returns, what if things change, ways to find the cash, and what it rests on</span></summary>' + plResult(r, true) + '</details>';
}

async function plCompare(d) {
  const list = [];
  for (const id of PLN.pick) {
    const s = d.saved.find(x => x.id === id); if (!s) continue;
    try { list.push({ s, r: await api('POST', 'plannerrun', { plan: s.plan }) }); } catch (x) { list.push({ s, r: null }); }
  }
  PLN.cmp = list;
}

function plCompareHtml() {
  const L = PLN.cmp;
  const row = (label, f) => '<tr><td>' + esc(label) + '</td>' + L.map(x => '<td class="num">' + (x.r && x.r.ready ? f(x.r, x.s) : (x.r ? 'not enough figures' : '')) + '</td>').join('') + '</tr>';
  const best = (f, hi) => { const v = L.filter(x => x.r && x.r.ready).map(x => f(x.r)); return v.length ? (hi ? Math.max(...v) : Math.min(...v)) : null; };
  const star = (v, b) => v === b && L.length > 1 ? ' ' + pill('best', 'ok') : '';
  const bAfter = best(r => r.year.after_tax, true), bNeed = best(r => r.buy.need, false);
  return '<div class="card"><h3>Side by side</h3><table class="grid fc"><thead><tr><th></th>' + L.map(x => '<th class="num" style="white-space:normal">' + esc(x.s.name) + '</th>').join('') + '</tr></thead><tbody>' +
    row('Price', (r, s) => pRound(Math.round(parseFloat(s.plan.price || 0) * 100))) + row('Buying in', r => esc(ymLong(r.month))) +
    row('Cash needed', r => pRound(r.buy.need) + star(r.buy.need, bNeed)) + row('Short by', r => r.cash.short ? '<span class="bad-text">' + pRound(r.cash.short) + '</span>' : 'not short') +
    row('Stress test', r => r.loan.passes ? pill('Passes', 'ok') : pill('Fails', 'bad')) +
    row('After tax, first year', r => '<b>' + pRound(r.year.after_tax) + '</b>' + star(r.year.after_tax, bAfter)) +
    row('Return on your cash', r => esc(r.returns.cash_return) + '%') + row('Gross yield', r => esc(r.returns.gross_yield) + '%') +
    row('Verdict', r => r.advice && r.advice.ready ? esc(r.advice.verdict_text) : '') +
    '</tbody></table><p class="small muted">Each plan worked out again from today\'s records. A comparison to help you decide, not advice.</p></div>';
}

SCREEN_FN.planner = async main => {
  if (PLN.full) {
    await PL_FULL(main);
    const h = $('h1', main); if (h) h.insertAdjacentHTML('afterend', viewToggle('plView', true));
    $('#plView').onclick = () => { PLN.full = false; render(); };
    return;
  }
  const d = await api('GET', 'planner');
  if (!PL.plan) { PL.plan = d.template; PL.name = 'New purchase'; }
  const x = plParts(d), step = PLN.step;
  const steps = [['buy', 'The property'], ['let', 'Letting it'], ['loan', 'The loan and your cash'], ['answer', 'The answer']];
  main.innerHTML = '<div class="hero"><div><h1>Purchase planner</h1><div class="sub">What buying another let property would take and give. Your cash comes from Household wealth; the rest you type. Nothing is added to your accounts.</div></div>' + viewToggle('plView', false) + '</div>' +
    '<div class="card"><div class="row" style="justify-content:space-between"><h3>Your plans</h3><button id="plNew2">Start a new plan</button></div>' +
      (d.saved.length ? '<div class="plancards">' + d.saved.map(s => '<div class="plancard' + (s.id === PL.id ? ' sel' : '') + '"><b>' + esc(s.name) + '</b><div class="small muted">' + esc(s.notes || '') + '</div>' +
        '<div class="small">' + (s.plan.price ? pRound(Math.round(parseFloat(s.plan.price) * 100)) : '') + (s.plan.nation ? ', ' + esc(s.plan.nation) : '') + (s.plan.month ? ', ' + esc(ymLong(s.plan.month)) : '') + '</div>' +
        '<div class="row"><button data-plopen="' + s.id + '">Open</button><label class="small"><input type="checkbox" data-plpick="' + s.id + '"' + (PLN.pick.includes(s.id) ? ' checked' : '') + '> compare</label>' +
        (isAdmin() ? '<button class="link" data-plarch="' + s.id + '">Archive</button>' : '') + '</div></div>').join('') + '</div>' +
        '<div class="row"><button id="plCmp"' + (PLN.pick.length < 2 ? ' disabled' : '') + '>Compare the ticked plans</button>' + (PLN.cmp ? ' <button id="plCmpOff">Hide the comparison</button>' : '') + '</div>'
        : '<p class="muted small">None saved yet. Fill in the steps below and press Save to keep a plan.</p>') + '</div>' +
    (PLN.cmp ? plCompareHtml() : '') +
    '<h2>' + esc(PL.id ? PL.name : 'A new plan') + '</h2>' + stepTabs(steps, step, 'plstep') +
    stepPane('pl', 'buy', step, x.name + x.buy + nextBtn('pl', 'let', 'Next: letting it')) +
    stepPane('pl', 'let', step, x.let + nextBtn('pl', 'loan', 'Next: the loan and your cash')) +
    stepPane('pl', 'loan', step, x.loan + x.cash + '<details class="card"><summary><b>Finding the cash</b> <span class="muted small">lending terms for equity release, remortgage and borrowing on your home (optional)</span></summary>' + x.funding + '</details>' + x.buttons) +
    stepPane('pl', 'answer', step, plAnswer(PL.result) + (PL.result ? '<div class="row">' + (isAdmin() ? '<button class="primary" id="plSave2">Save</button>' + (PL.id ? ' <button id="plSaveNew2">Save as a new plan</button>' : '') : '') + ' <button data-plnext="buy">Change the figures</button></div>' : ''));
  const keep = () => { PL.plan = plRead(main); };
  $$('[data-plstep]', main).forEach(a => { a.onclick = () => { keep(); PLN.step = a.dataset.plstep; render(); }; });
  $$('[data-plnext]', main).forEach(b => { b.onclick = () => { keep(); PLN.step = b.dataset.plnext; render(); }; });
  $('#plView').onclick = () => { keep(); PLN.full = true; render(); };
  $('#plRun').onclick = async () => {
    const plan = plRead(main);
    try { PL.result = await api('POST', 'plannerrun', { plan }); PL.plan = plan; PLN.step = 'answer'; render(); } catch (e) { PL.plan = plan; toast(e.message, true); }
  };
  $$('[data-plopen]', main).forEach(b => { b.onclick = async () => {
    const s = d.saved.find(v => v.id === +b.dataset.plopen); PL.id = s.id; PL.name = s.name; PL.notes = s.notes; PL.plan = s.plan;
    try { PL.result = await api('POST', 'plannerrun', { plan: s.plan }); } catch (e) { PL.result = null; }
    PLN.step = 'answer'; render();
  }; });
  $$('[data-plpick]', main).forEach(c => { c.onchange = () => { const id = +c.dataset.plpick; PLN.pick = c.checked ? PLN.pick.concat([id]).slice(-3) : PLN.pick.filter(v => v !== id); keep(); render(); }; });
  $$('[data-plarch]', main).forEach(b => { b.onclick = async () => {
    if (await archiveIt('purchase', +b.dataset.plarch, 'this plan')) { if (PL.id === +b.dataset.plarch) PL.id = null; PLN.pick = PLN.pick.filter(v => v !== +b.dataset.plarch); PLN.cmp = null; render(); }
  }; });
  const cmp = $('#plCmp'); if (cmp) cmp.onclick = async () => { keep(); await plCompare(d); render(); };
  const off = $('#plCmpOff'); if (off) off.onclick = () => { keep(); PLN.cmp = null; render(); };
  $('#plNew2').onclick = () => { PL.plan = d.template; PL.id = null; PL.name = 'New purchase'; PL.notes = ''; PL.result = null; PLN.step = 'buy'; render(); };
  const save = async asNew => {
    const plan = PL.plan;
    const v = await ask(asNew || !PL.id ? 'Save this plan' : 'Save the changes', 'Saved with its history, so it can be put back.', [{ name: 'reason', label: 'Reason', required: true, value: asNew || !PL.id ? 'new purchase plan' : '' }], 'Save');
    if (!v) return;
    try {
      const values = { name: PL.name || 'Purchase plan', notes: PL.notes, plan: JSON.stringify(plan) };
      const r = asNew || !PL.id ? await api('POST', 'record', { action: 'add', table: 'purchase', values, reason: v.reason })
        : await api('POST', 'record', { action: 'update', table: 'purchase', id: PL.id, values, reason: v.reason });
      PL.id = r.id || PL.id; toast('Saved. It can be put back from the History of changes.'); render();
    } catch (e) { toast(e.message, true); }
  };
  ['plSave', 'plSave2'].forEach(id => { const b = $('#' + id); if (b) b.onclick = () => { keep(); save(false); }; });
  ['plSaveNew', 'plSaveNew2'].forEach(id => { const b = $('#' + id); if (b) b.onclick = () => { keep(); save(true); }; });
};

/* ---------- Scenarios ---------- */

function scAnswer(r) {
  if (!r) return '<div class="card"><p class="muted">Fill in the steps, then press <b>Work it out</b>. Nothing is saved until you press Save.</p></div>';
  const k = r.key, rows = r.rows;
  const lead = 'By ' + esc(r.end_label) + ' your net worth would be about <b>' + pRound(k.net_worth) + '</b>: ' + pRound(k.equity) + ' of equity in the properties' +
    (k.cash_total >= 0 ? ' plus ' + pRound(k.cash_total) + ' of cash made after tax.' : ', less ' + pRound(-k.cash_total) + ' of cash the plan uses.');
  const drv = (r.drivers || []).slice(0, 3);
  return '<div class="card answer"><p class="lead">' + lead + '</p>' +
      (k.short_years.length ? '<p class="bad-text">Cash runs short in ' + k.short_years.map(esc).join(', ') + ': money would have to come from elsewhere.</p>'
        : '<p class="muted">The weakest year is ' + esc(k.worst_year) + ': ' + pRound(k.worst_cash) + ' of cash, counting tax and any buying, selling or borrowing that year.</p>') +
      (r.complete ? '' : '<p class="small">' + pill('Incomplete', 'warn') + ' ' + r.missing.map(esc).join('; ') + '. These are left out, so this is not the whole picture.</p>') + '</div>' +
    '<div class="tiles">' +
      '<div class="tile sel"><div class="muted">Net worth at ' + esc(r.end_label) + '</div><div class="big">' + pRound(k.net_worth) + '</div><div class="note">equity plus cash made</div></div>' +
      '<div class="tile"><div class="muted">Equity</div><div class="big">' + pRound(k.equity) + '</div><div class="note">' + pRound(k.value) + ' values less ' + pRound(k.debt) + ' loans</div></div>' +
      '<div class="tile"><div class="muted">Cash made after tax</div><div class="big' + (k.cash_total < 0 ? ' neg' : '') + '">' + pRound(k.cash_total) + '</div><div class="note">over ' + r.years + ' years</div></div>' +
      '<div class="tile"><div class="muted">Tax (estimate)</div><div class="big">' + pRound(k.tax_total + (k.cgt_total || 0)) + '</div><div class="note">' + (k.cgt_total ? 'with ' + pRound(k.cgt_total) + ' Capital Gains Tax' : 'income tax on the profit') + '</div></div>' +
    '</div>' +
    '<div class="card"><h3>Net worth and loans each year</h3>' + lineChart([
      { name: 'Net worth', values: rows.map(y => y.net_worth), colour: 'var(--brand2)', bold: true },
      { name: 'Equity', values: rows.map(y => y.equity_end), colour: '#c9a227', dash: true },
      { name: 'Loans', values: rows.map(y => y.debt_end), colour: 'var(--bad)', dash: true }], rows.map(y => y.label), 'Net worth each year') + '</div>' +
    '<div class="card"><h3>Cash after tax each year</h3>' + barChart(rows.map(y => y.cash), rows.map(y => String(y.label)), { label: 'Cash after tax each year', whole: true }) + '</div>' +
    (drv.length ? '<div class="card"><h3>What matters most</h3><ol>' + drv.map(x => '<li>' + esc(x.why) + '</li>').join('') + '</ol>' +
      ((r.stress || []).some(s => s.short_years.length) ? '<p class="small warn-text">In the stress tests, cash runs short if: ' + r.stress.filter(s => s.short_years.length).map(s => esc(s.label)).join('; ') + '.</p>' : '') + '</div>' : '') +
    '<details class="card"><summary><b>Show all the working</b> <span class="muted small">year by year, each owner, Capital Gains Tax, each property at the end, stress tests and what it rests on</span></summary>' + scResult(r) + '</details>';
}

function scCompareChart(list) {
  const n = Math.max(...list.map(s => s.years.length));
  const cols = ['var(--brand2)', '#c9a227', '#7c5ca8'];
  return '<div class="card"><h3>Side by side: net worth each year</h3>' +
    lineChart(list.map((s, i) => ({ name: s.name, values: Array.from({ length: n }, (_, j) => s.years[j] ? s.years[j].net_worth : null), colour: cols[i % 3], bold: i === 0 })), Array.from({ length: n }, (_, j) => 'Year ' + (j + 1)), 'Net worth by scenario') +
    '<div class="tiles">' + list.map((s, i) => '<div class="tile"><div class="muted"><span class="key" style="background:' + cols[i % 3] + '"></span> ' + esc(s.name) + '</div><div class="big">' + pRound(s.key.net_worth) + '</div><div class="note">at ' + esc(s.end_label) +
      '; cash ' + pRound(s.key.cash_total) + '; weakest ' + esc(s.key.worst_year) + '</div></div>').join('') + '</div>' +
    '<details><summary class="small"><b>The full comparison</b></summary>' + scCompare(list) + '</details></div>';
}

SCREEN_FN.scenarios = async main => {
  if (SCN.full) {
    await SC_FULL(main);
    const h = $('h1', main); if (h) h.insertAdjacentHTML('afterend', viewToggle('scView', true));
    $('#scView').onclick = () => { SCN.full = false; render(); };
    return;
  }
  const d = await api('GET', 'scenarios');
  if (!SC.plan) { SC.plan = d.template; SC.name = 'New scenario'; }
  const x = scParts(d), step = SCN.step;
  const steps = [['basics', 'The basics'], ['props', 'Your properties'], ['changes', 'Buy, sell or borrow'], ['answer', 'The answer']];
  main.innerHTML = '<div class="hero"><div><h1>Scenarios</h1><div class="sub">Try a plan over the years ahead: keep and pay down, release equity and buy, sell, or refinance. Your properties and loans come from the records; the rest are assumptions you type.</div></div>' + viewToggle('scView', false) + '</div>' +
    '<div class="card"><div class="row" style="justify-content:space-between"><h3>Your scenarios</h3><button id="scNew2">Start a new scenario</button></div>' +
      (d.saved.length ? '<div class="plancards">' + d.saved.map(s => '<div class="plancard' + (s.id === SC.id ? ' sel' : '') + '"><b>' + esc(s.name) + '</b><div class="small muted">' + esc(s.notes || '') + '</div>' +
        '<div class="small">' + esc((s.plan.years || '?') + ' years from ' + ymLong(s.plan.start)) + ((s.plan.new || []).length ? ', ' + s.plan.new.length + ' purchase' + (s.plan.new.length > 1 ? 's' : '') : '') + '</div>' +
        '<div class="row"><button data-scopen="' + s.id + '">Open</button><label class="small"><input type="checkbox" data-scpick="' + s.id + '"' + (SC.pick.includes(s.id) ? ' checked' : '') + '> compare</label>' +
        (isAdmin() ? '<button class="link" data-scarch="' + s.id + '">Archive</button>' : '') + '</div></div>').join('') + '</div>' +
        '<div class="row"><button id="scCmp2"' + (SC.pick.length < 2 ? ' disabled' : '') + '>Compare the ticked scenarios</button>' + (SCN.cmp ? ' <button id="scCmpOff">Hide the comparison</button>' : '') + '</div>'
        : '<p class="muted small">None saved yet. Fill in the steps below and press Save to keep a scenario.</p>') + '</div>' +
    (SCN.cmp ? scCompareChart(SCN.cmp) : '') +
    '<h2>' + esc(SC.id ? SC.name : 'A new scenario') + '</h2>' + stepTabs(steps, step, 'scstep') +
    stepPane('sc', 'basics', step, x.basics + nextBtn('sc', 'props', 'Next: your properties')) +
    stepPane('sc', 'props', step, (x.own != null ? x.own : '<div class="card"><p class="muted">"Include my properties" is off, so only the purchases in the plan are counted.</p></div>') + nextBtn('sc', 'changes', 'Next: buy, sell or borrow')) +
    stepPane('sc', 'changes', step, '<p class="muted small">To sell one of your properties, give it a "Sell in" month on Your properties. Add a purchase or new borrowing here, or leave this empty to keep things as they are.</p>' +
      '<h3>Purchases</h3>' + x.buys + '<h3>New borrowing</h3>' + x.borrow + x.buttons) +
    stepPane('sc', 'answer', step, scAnswer(SC.result) + (SC.result ? '<div class="row">' + (isAdmin() ? '<button class="primary" id="scSave2">Save</button>' + (SC.id ? ' <button id="scSaveNew2">Save as a new scenario</button>' : '') : '') + ' <button data-scnext="basics">Change the plan</button></div>' : ''));
  const keep = () => { SC.plan = scRead(main); };
  $$('[data-scstep]', main).forEach(a => { a.onclick = () => { keep(); SCN.step = a.dataset.scstep; render(); }; });
  $$('[data-scnext]', main).forEach(b => { b.onclick = () => { keep(); SCN.step = b.dataset.scnext; render(); }; });
  $('#scView').onclick = () => { keep(); SCN.full = true; render(); };
  $('#scRun').onclick = async () => {
    const plan = scRead(main);
    try { SC.result = await api('POST', 'scenariorun', { plan }); SC.plan = plan; SCN.step = 'answer'; render(); } catch (e) { SC.plan = plan; toast(e.message, true); }
  };
  $('#scAddBuy').onclick = () => { keep(); (SC.plan.new = SC.plan.new || []).push({ name: 'Purchase ' + (SC.plan.new.length + 1), buy_month: SC.plan.start, nation: 'England', higher_rates: true, loan: { kind: 'Interest only', term_years: '25' } }); render(); };
  $('#scAddLoan').onclick = () => { keep(); (SC.plan.loans = SC.plan.loans || []).push({ name: 'Equity release', month: SC.plan.start, kind: 'Interest only', term_years: '25' }); render(); };
  $$('[data-del]', main).forEach(b => { b.onclick = () => { keep(); const [k, i] = b.dataset.del.split('.'); SC.plan[k].splice(+i, 1); render(); }; });
  $$('[data-scopen]', main).forEach(b => { b.onclick = async () => {
    const s = d.saved.find(v => v.id === +b.dataset.scopen); SC.id = s.id; SC.name = s.name; SC.notes = s.notes; SC.plan = s.plan;
    try { SC.result = await api('POST', 'scenariorun', { plan: s.plan }); } catch (e) { SC.result = null; toast(e.message, true); }
    SCN.step = 'answer'; render();
  }; });
  $$('[data-scpick]', main).forEach(c => { c.onchange = () => { const id = +c.dataset.scpick; SC.pick = c.checked ? SC.pick.concat([id]).slice(-3) : SC.pick.filter(v => v !== id); keep(); render(); }; });
  $$('[data-scarch]', main).forEach(b => { b.onclick = async () => {
    if (await archiveIt('scenario', +b.dataset.scarch, 'this scenario')) { if (SC.id === +b.dataset.scarch) SC.id = null; SC.pick = SC.pick.filter(v => v !== +b.dataset.scarch); SCN.cmp = null; render(); }
  }; });
  const cmp = $('#scCmp2'); if (cmp) cmp.onclick = async () => {
    keep();
    try { SCN.cmp = (await api('GET', 'scenariocompare?ids=' + SC.pick.join(','))).scenarios; render(); } catch (e) { toast(e.message, true); }
  };
  const off = $('#scCmpOff'); if (off) off.onclick = () => { keep(); SCN.cmp = null; render(); };
  $('#scNew2').onclick = () => { SC.plan = d.template; SC.id = null; SC.name = 'New scenario'; SC.notes = ''; SC.result = null; SCN.step = 'basics'; render(); };
  const save = async asNew => {
    const plan = SC.plan;
    const v = await ask(asNew || !SC.id ? 'Save this scenario' : 'Save the changes', 'Saved with its history, so it can be put back.', [{ name: 'reason', label: 'Reason', required: true, value: asNew || !SC.id ? 'new scenario' : '' }], 'Save');
    if (!v) return;
    try {
      const values = { name: SC.name || 'Scenario', notes: SC.notes, plan: JSON.stringify(plan) };
      const r = asNew || !SC.id ? await api('POST', 'record', { action: 'add', table: 'scenario', values, reason: v.reason })
        : await api('POST', 'record', { action: 'update', table: 'scenario', id: SC.id, values, reason: v.reason });
      SC.id = r.id || SC.id; toast('Saved. It can be put back from the History of changes.'); render();
    } catch (e) { toast(e.message, true); }
  };
  ['scSave', 'scSave2'].forEach(id => { const b = $('#' + id); if (b) b.onclick = () => { keep(); save(false); }; });
  ['scSaveNew', 'scSaveNew2'].forEach(id => { const b = $('#' + id); if (b) b.onclick = () => { keep(); save(true); }; });
};
