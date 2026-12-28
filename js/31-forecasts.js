/* 0.40.0: Forecast and Retirement forecast rebuilt. Each opens with the answer in one line and a few figures, a
   chart, then short steps: what-ifs as plain questions (Forecast) and About you, Assumptions, The answer (Retirement).
   The full tables are still there under "Show the detail". The figures come from the same calculators as before
   (bmpos/forecast.py, bmpos/retire.py); nothing is saved. The earlier screens stay as FC_FULL and RT_FULL. */

const FC_FULL = SCREEN_FN.forecast;
const RT_FULL = SCREEN_FN.retire;
const sumOf = a => a.reduce((x, y) => x + y, 0);
const pRound = p => (p < 0 ? '−' : '') + '£' + Math.round(Math.abs(p) / 100).toLocaleString('en-GB');

/* bars above and below a zero line, one for each value; on = index to pick out */
function barChart(values, labels, opts) {
  opts = opts || {};
  const W = 46, H = 130, top = Math.max(1, ...values.map(v => Math.max(0, v))), bot = Math.max(0, ...values.map(v => Math.max(0, -v)));
  const span = top + bot || 1, T = 14, zero = T + Math.round(top / span * H);
  const short = v => (v < 0 ? '−' : '') + '£' + (Math.abs(v) >= 100000 ? (Math.abs(v) / 100000).toFixed(1).replace(/\.0$/, '') + 'k' : Math.round(Math.abs(v) / 100));
  const bars = values.map((v, i) => {
    const h = Math.max(v ? 2 : 0, Math.round(Math.abs(v) / span * H)), y = v >= 0 ? zero - h : zero;
    const ly = v >= 0 ? y - 3 : y + h + 11;
    return '<g><title>' + esc(labels[i]) + ': ' + pounds(v) + '</title><rect x="' + (i * W + 9) + '" y="' + y + '" width="28" height="' + h + '" rx="2" fill="' + (v < 0 ? 'var(--bad)' : 'var(--brand2)') + '"/>' +
      '<text x="' + (i * W + 23) + '" y="' + ly + '" text-anchor="middle" font-size="9.5" fill="var(--ink)">' + short(v) + '</text>' +
      '<text x="' + (i * W + 23) + '" y="' + (T + H + 26) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + esc(opts.whole ? labels[i] : labels[i].slice(0, 3)) + '</text>' +
      '<text x="' + (i * W + 23) + '" y="' + (T + H + 39) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + esc(opts.whole ? '' : labels[i].slice(-2)) + '</text></g>';
  }).join('');
  return '<svg class="gchart" viewBox="0 0 ' + (values.length * W) + ' ' + (T + H + 44) + '" role="img" aria-label="' + esc(opts.label || 'chart') + '">' +
    '<line x1="0" y1="' + zero + '" x2="' + (values.length * W) + '" y2="' + zero + '" stroke="var(--line)"/>' + bars + '</svg>';
}

/* lines for several series (e.g. low, central, high) over the same years */
function lineChart(series, labels, label) {
  const W = 640, H = 170, all = series.flatMap(s => s.values.filter(v => v != null));
  const max = Math.max(1, ...all), min = Math.min(0, ...all), n = labels.length;
  const x = i => Math.round(10 + i * (W - 20) / Math.max(1, n - 1)), y = v => Math.round(H - (v - min) / (max - min || 1) * (H - 10));
  const paths = series.map(s => '<path d="' + s.values.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v == null ? 0 : v)).join(' ') + '" fill="none" stroke="' + s.colour + '" stroke-width="' + (s.bold ? 3 : 1.6) + '"' + (s.dash ? ' stroke-dasharray="5 4"' : '') + '/>').join('');
  const ticks = labels.map((l, i) => (i % Math.max(1, Math.round(n / 8)) === 0 || i === n - 1) ? '<text x="' + x(i) + '" y="' + (H + 16) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + esc(l) + '</text>' : '').join('');
  return '<svg class="gchart" viewBox="0 0 ' + W + ' ' + (H + 22) + '" role="img" aria-label="' + esc(label) + '">' +
    '<line x1="0" y1="' + y(0) + '" x2="' + W + '" y2="' + y(0) + '" stroke="var(--line)"/>' + paths + ticks + '<text x="4" y="12" font-size="10" fill="var(--muted)">' + esc(pRound(max)) + '</text>' + '</svg>' +
    '<div class="row small">' + series.map(s => '<span><span class="key" style="background:' + s.colour + '"></span> ' + esc(s.name) + '</span>').join('') + '</div>';
}

const viewToggle = (id, full) => '<button id="' + id + '" class="noprint">' + (full ? 'Back to the simple view' : 'Show the full tables') + '</button>';

/* ---------------------------------------------------------------- Forecast */
SCREEN_FN.forecast = async main => {
  if (FC.full) {
    await FC_FULL(main);
    const h = $('h1', main); if (h) h.insertAdjacentHTML('afterend', viewToggle('fcView', true));
    $('#fcView').onclick = () => { FC.full = false; render(); };
    return;
  }
  const q = Object.entries(FC.wi).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  let d, base;
  try { d = await api('GET', 'forecast' + (q ? '?' + q : '')); } catch (x) { toast(x.message, true); FC.wi = {}; d = await api('GET', 'forecast'); }
  base = q ? await api('GET', 'forecast') : d;
  const tot = k => sumOf(d.properties.map(p => p.totals[k] || 0));
  const left = d.total_sum, taxBills = sumOf(d.owners.map(o => sumOf(o.tax))), afterTax = left - taxBills;
  const low = d.total.reduce((a, v, i) => v < d.total[a] ? i : a, 0);
  const diff = left - base.total_sum, wiOn = !!q;
  const monthOpts = first => [['', first]].concat(d.months.map((m, i) => [m, d.labels[i]]));
  const sel = (id, v, first) => '<select id="' + id + '">' + monthOpts(first).map(([k, t]) => '<option value="' + k + '"' + (k === (v || '') ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
  const unkTax = d.owners.some(o => o.unknown_bills.length);
  const capital = tot('mortgage') - tot('interest');
  const ans = (left < 0 ? 'Over the next 12 months your properties should cost <b>' + pRound(-left) + '</b> more than the rent brings in, after fees, mortgages and other costs'
      : 'Over the next 12 months your properties should leave <b>' + pRound(left) + '</b> after rent, fees, mortgages and other costs') +
    (!d.owners.length ? '.' : unkTax ? (taxBills ? ', and <b>' + pRound(afterTax) + '</b> after the tax bills known so far' : '') + '. Some tax bills due in that time are not known yet, so they are not taken off.'
      : left < 0 ? ', and <b>' + pRound(-afterTax) + '</b> more once the tax bills due in that time are paid.'
      : ', and <b>' + pRound(afterTax) + '</b> after the tax bills due in that time.');
  main.innerHTML = '<div class="hero"><div><h1>Forecast</h1><div class="sub">The next 12 months from your records. Nothing is saved; the what-ifs change only this page.</div></div>' + viewToggle('fcView', false) + '</div>' +
    '<div class="card answer"><p class="lead">' + ans + '</p>' +
    (wiOn ? '<p>' + pill('With your what-ifs', 'warn') + ' that is ' + pRound(Math.abs(diff)) + (diff < 0 ? ' less' : ' more') + ' than without them (' + pRound(base.total_sum) + ').</p>' : '') +
    (capital > 0 ? '<p class="muted">' + pRound(capital) + ' of the mortgage payments pays off the loans themselves, so it is not lost: you own that much more of the property. Only the interest is a cost.</p>' : '') +
    (Math.max(...d.total) === d.total[low] ? '<p class="' + (d.total[low] < 0 ? 'bad-text' : 'muted') + '">Every month is about the same: ' + pRound(d.total[low]) + '.</p>' : d.total[low] < 0 ? '<p class="bad-text">' + esc(d.labels[low]) + ' is the tightest month: ' + pRound(d.total[low]) + '.</p>' : '<p class="muted">The tightest month is ' + esc(d.labels[low]) + ' (' + pRound(d.total[low]) + ').</p>') +
    (d.unknown ? '<p class="pill warn">Some figures are missing, so parts are Unknown or estimated: see the detail below.</p>' : '') + '</div>' +
    '<div class="tiles">' +
      '<div class="tile"><div class="muted">Rent expected</div><div class="big">' + pRound(tot('rent')) + '</div><div class="note">from the tenancies</div></div>' +
      '<div class="tile"><div class="muted">Mortgage payments</div><div class="big">' + pRound(tot('mortgage')) + '</div><div class="note">' + pRound(tot('interest')) + ' of it interest</div></div>' +
      '<div class="tile"><div class="muted">Agent fees and other costs</div><div class="big">' + pRound(tot('fee') + tot('costs') + (tot('oneoff') || 0)) + '</div><div class="note">other costs are an average of the last months</div></div>' +
      '<div class="tile' + (unkTax ? ' warn' : '') + '"><div class="muted">Tax bills due</div><div class="big">' + (unkTax && !taxBills ? 'Unknown' : pRound(taxBills) + (unkTax ? ' + Unknown' : '')) + '</div><div class="note">' + (unkTax ? 'some amounts not known yet: see the detail' : 'estimates until the return is done') + '</div></div>' +
    '</div>' +
    '<div class="card"><h3>What is left each month, all properties</h3>' + barChart(d.total, d.labels, { label: 'Left each month' }) + '</div>' +
    '<div class="card"><h3>What if…</h3><p class="muted small">Answer any of these, then press Show. Leave the rest empty.</p><div class="wigrid">' +
      '<div class="wi"><b>The rent changes</b><label>by % <input id="wRent" size="5" value="' + esc(FC.wi.rent_pct || '') + '" placeholder="e.g. 3"></label><label>from ' + sel('wRentFrom', FC.wi.rent_from, 'the start') + '</label></div>' +
      '<div class="wi"><b>Interest rates rise when a fix ends</b><label>by points <input id="wRate" size="5" value="' + esc(FC.wi.rate_add || '') + '" placeholder="e.g. 1.5"></label><span class="muted small">Only loans with a balance and payment on Mortgages.</span></div>' +
      '<div class="wi"><b>The property is empty</b><label>for months <input id="wVoid" size="3" value="' + esc(FC.wi.void_months || '') + '" placeholder="0"></label><label>from ' + sel('wVoidFrom', FC.wi.void_from, 'the last months') + '</label></div>' +
      '<div class="wi"><b>A one-off cost</b><label>£ <input id="wOne" size="8" value="' + esc(FC.wi.one_off || '') + '"></label><label>in ' + sel('wOneM', FC.wi.one_off_month, d.labels[0]) + '</label><label>for <input id="wOneW" size="14" value="' + esc(FC.wi.one_off_what || '') + '" placeholder="e.g. new boiler"></label></div>' +
    '</div><div class="row"><button class="primary" id="wGo">Show</button>' + (wiOn ? '<button id="wClear">Clear the what-ifs</button>' : '') + '</div></div>' +
    '<details class="card"><summary><b>Show the detail</b> <span class="muted small">each property and each owner, month by month, and where every figure comes from</span></summary>' +
      d.properties.map(p => '<h4>' + esc(p.name) + '</h4>' + fcTable(d.labels, p.lines.map(l => ({ label: l.label, values: l.values, sign: l.key !== 'rent' && l.key !== 'interest', basis: l.basis, why: l.why, unknown: l.unknown }))
        .concat([{ label: 'Left after costs', values: p.net, strong: true }])) +
        '<ul class="small muted">' + p.lines.map(l => '<li><b>' + esc(l.label.trim()) + ':</b> ' + esc(l.why) + '</li>').join('') + p.notes.map(n => '<li class="warn-text">' + esc(n) + '</li>').join('') + '</ul>').join('') +
      d.owners.map(o => '<h4>' + esc(o.name) + '</h4>' + fcTable(d.labels, [{ label: 'Share of what the properties leave', values: o.property }, { label: 'Tax bills', values: o.tax, sign: true, basis: 'estimated' },
        { label: 'Left after tax bills', values: o.net, strong: true }]) +
        (o.unknown_bills.length ? '<p class="pill bad">Not counted, amount Unknown: ' + o.unknown_bills.map(b => esc(ukDate(b.date) + ' ' + b.what)).join('; ') + '</p>' : '')).join('') +
    '</details>';
  $('#fcView').onclick = () => { FC.full = true; render(); };
  $('#wGo').onclick = () => {
    FC.wi = { rent_pct: $('#wRent').value.trim(), rent_from: $('#wRentFrom').value, rate_add: $('#wRate').value.trim(), void_months: $('#wVoid').value.trim(),
      void_from: $('#wVoidFrom').value, one_off: $('#wOne').value.trim(), one_off_month: $('#wOneM').value, one_off_what: $('#wOneW').value.trim() };
    render();
  };
  const c = $('#wClear'); if (c) c.onclick = () => { FC.wi = {}; render(); };
};

/* ---------------------------------------------------------------- Retirement forecast */
SCREEN_FN.retire = async main => {
  if (RT.full) {
    await RT_FULL(main);
    const h = $('h1', main); if (h) h.insertAdjacentHTML('afterend', viewToggle('rtView', true));
    $('#rtView').onclick = () => { RT.full = false; render(); };
    return;
  }
  const d = await api('GET', 'retire');
  if (!RT.plan) RT.plan = d.defaults;
  const p = RT.plan, step = RT.step || 'answer';
  const tab = (k, t) => '<a data-rstep="' + k + '" class="' + (step === k ? 'on' : '') + '">' + t + '</a>';
  main.innerHTML = '<div class="hero"><div><h1>Retirement forecast</h1><div class="sub">Your wealth to retirement in three cases, the income it could give, and how the let property is best owned. Nothing is saved.</div></div>' + viewToggle('rtView', false) + '</div>' +
    '<div id="rtHead"></div>' +
    '<div class="tabs">' + tab('you', '1. About you') + tab('assume', '2. Assumptions') + tab('answer', '3. The answer') + '</div>' +
    '<div class="card" data-rpane="you"' + (step === 'you' ? '' : ' hidden') + '><p class="muted small">Year born is used only on this page and is not saved. Check your State Pension age and amount on GOV.UK.</p>' +
      d.owners.map(o => { const k = 'owners.' + o.id + '.', x = p.owners[o.id] || {};
        return '<h4>' + esc(o.name) + '</h4><div class="formgrid">' +
          '<label>Year born' + rtIn(k + 'born', x.born, 5) + '</label><label>Retire at age' + rtIn(k + 'retire_age', x.retire_age, 3) + '</label>' +
          '<label>State Pension age' + rtIn(k + 'sp_age', x.sp_age, 3) + '</label><label>State Pension £ a week' + rtIn(k + 'sp_week', x.sp_week, 6) + '</label>' +
          '<label>Tax band<select data-k="' + k + 'band">' + d.bands.map(b => '<option' + (b === x.band ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></label>' +
          '<label>Paid into pensions £ a month' + rtIn(k + 'pension_m', x.pension_m, 7) + '</label><label>Pay and other income £ a year' + rtIn(k + 'income', x.income, 8) + '</label></div>'; }).join('') +
      '<div class="row"><button class="primary" data-rnext="assume">Next: assumptions</button></div></div>' +
    '<div class="card" data-rpane="assume"' + (step === 'assume' ? '' : ' hidden') + '><div class="formgrid">' +
      '<label>Saved each month £' + rtIn('save_m', p.save_m) + (d.save_why ? '<span class="muted small">' + esc(d.save_why) + '</span>' : '') + '</label>' +
      '<label>Rent left after costs is<select data-k="keep_rent"><option value="yes"' + (p.keep_rent !== 'no' ? ' selected' : '') + '>saved</option><option value="no"' + (p.keep_rent === 'no' ? ' selected' : '') + '>spent</option></select></label>' +
      '<label>Income wanted in retirement, £ a year in today\'s money' + rtIn('target', p.target, 8) + '</label>' +
      '<label>Inflation %' + rtIn('inflation', p.inflation, 4) + '</label><label>Drawing rate in retirement %' + rtIn('withdraw', p.withdraw, 4) + '</label></div>' +
      '<h4>Growth in each case</h4><table class="grid"><thead><tr><th></th>' + d.cases.map(c => '<th class="num">' + RT_CASE[c] + '</th>').join('') + '</tr></thead><tbody>' +
      d.rate_keys.map(r => '<tr><td>' + esc(r.label) + '</td>' + d.cases.map(c => '<td class="num">' + rtIn('rates.' + c + '.' + r.key, p.rates[c][r.key], 4) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
      '<h4>If the property were owned by a company</h4><div class="formgrid"><label>Company running costs £ a year' + rtIn('company_costs', p.company_costs) + '</label>' +
      '<label>Company mortgages cost more by (points)' + rtIn('company_rate_add', p.company_rate_add, 4) + '</label></div>' +
      '<div class="row"><button class="primary" data-rnext="answer">Work it out</button></div></div>' +
    '<div data-rpane="answer"' + (step === 'answer' ? '' : ' hidden') + '><div id="rtOut2"><p class="muted">Working it out…</p></div></div>';
  const go = async () => {
    RT.plan = rtRead(main);
    /* 0.83.0: the phone works nothing out itself: it shows the answer the laptop sent, for the starting assumptions */
    if (window.bmpos && window.bmpos.phone) {
      if (d.answer) RT.out = d.answer; else { $('#rtOut2').innerHTML = '<p class="muted">Open this on the laptop first, then refresh.</p>'; return; }
    } else try { RT.out = await api('POST', 'retirerun', { plan: RT.plan }); } catch (x) { toast(x.message, true); return; }
    const o = RT.out, c = o.cases, last = k => c[k].rows[c[k].rows.length - 1], inc = o.income.central;
    const yrs = c.central.rows.map(r => String(r.year));
    $('#rtHead').innerHTML = '<div class="card answer"><p class="lead">' + (inc
      ? 'In the central case, from ' + inc.year + ' you could have about <b>' + rtP(inc.total) + ' a year</b> in today\'s money' +
        (inc.target != null ? (inc.gap >= 0 ? ', which meets the ' + rtP(inc.target) + ' you want.' : ', which is <b>' + rtP(-inc.gap) + ' short</b> of the ' + rtP(inc.target) + ' you want.') : '.')
      : 'Fill in About you to see the income in retirement.') + '</p>' +
      (inc && !inc.complete ? '<p class="small">' + pill('Incomplete', 'warn') + ' Some figures are missing (for example pension values), so this is lower than it may be.</p>' : '') +
      '<p class="muted small">' + esc(o.not_advice) + '</p></div>' +
      '<div class="tiles">' + ['low', 'central', 'high'].map(k => '<div class="tile' + (k === 'central' ? ' sel' : '') + '"><div class="muted">Net worth in ' + last(k).year + ', ' + RT_CASE[k].toLowerCase() + '</div><div class="big">' + rtP(last(k).net_real) + '</div><div class="note">today\'s money (' + rtP(last(k).net) + ' then)</div></div>').join('') + '</div>';
    $('#rtOut2').innerHTML = '<div class="card"><h3>Net worth each year, in today\'s money</h3>' + lineChart([
        { name: 'Low growth', values: c.low.rows.map(r => r.net_real), colour: 'var(--bad)', dash: true },
        { name: 'Central', values: c.central.rows.map(r => r.net_real), colour: 'var(--brand2)', bold: true },
        { name: 'High growth', values: c.high.rows.map(r => r.net_real), colour: 'var(--ok)', dash: true }], yrs, 'Net worth each year') + '</div>' +
      (o.structure && !o.structure.why ? '<div class="card"><h3>Who should own the let property?</h3><p>Lowest tax for ' + esc(o.structure.tax_year) + ': <b>' + esc(o.structure.lowest) + '</b>. ' +
        'Changing who owns it has one-off costs (for example stamp duty): see the detail.</p></div>' : '') +
      '<details class="card"><summary><b>Show the detail</b> <span class="muted small">income in retirement line by line, the year-by-year table, who should own the property, and what it rests on</span></summary>' + rtResult(o) + '</details>';
  };
  $$('[data-rstep]', main).forEach(a => { a.onclick = () => { RT.plan = rtRead(main); RT.step = a.dataset.rstep; render(); }; });
  $$('[data-rnext]', main).forEach(b => { b.onclick = () => { RT.plan = rtRead(main); RT.step = b.dataset.rnext; render(); }; });
  $('#rtView').onclick = () => { RT.plan = rtRead(main); RT.full = true; render(); };
  go();
};
