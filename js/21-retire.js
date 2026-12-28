/* BMPropertyOS 0.28.0: Retirement and wealth forecast. The household's wealth year by year to retirement in three
   cases (low, central, high growth), the income it could give then in today's money, and the tax on the let property
   owned in different ways (bmpos/retire.py). Nothing is saved: the assumptions are typed on the page. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'wealth') + 1, 0, ['retire', 'Retirement forecast']);
NAV_GROUPS.find(g => g[0] === 'Household')[1].push('retire');
NAV_ICON.retire = '◔';
const RT = { plan: null, out: null };
const RT_CASE = { low: 'Low growth', central: 'Central', high: 'High growth' };
const rtIn = (k, v, size) => '<input data-k="' + esc(k) + '" value="' + esc(v == null ? '' : v) + '" size="' + (size || 7) + '">';
const rtP = p => p == null ? 'Unknown' : pounds(p).replace(/\.\d\d$/, '');

function rtRead(main) {
  const p = JSON.parse(JSON.stringify(RT.plan));
  $$('[data-k]', main).forEach(el => {
    const parts = el.dataset.k.split('.'), v = el.value.trim();
    let o = p;
    for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = v;
  });
  return p;
}

SCREEN_FN.retire = async main => {
  const d = await api('GET', 'retire');
  if (!RT.plan) RT.plan = d.defaults;
  const p = RT.plan;
  let h = '<div class="hero"><div><div class="sub">Your wealth to retirement, three ways, and how the property is best owned</div><h1>Retirement forecast</h1></div></div>';
  h += '<div class="card"><h3>About you</h3><table class="grid"><thead><tr><th>Owner</th><th>Year born</th><th>Retire at</th><th>State Pension age</th><th>State Pension £ a week</th>' +
    '<th>Tax band</th><th>Paid into pensions £ a month</th><th>Pay and other income £ a year</th></tr></thead><tbody>' +
    d.owners.map(o => { const k = 'owners.' + o.id + '.', x = p.owners[o.id] || {};
      return '<tr><td>' + esc(o.name) + '</td><td>' + rtIn(k + 'born', x.born, 5) + '</td><td>' + rtIn(k + 'retire_age', x.retire_age, 3) + '</td><td>' + rtIn(k + 'sp_age', x.sp_age, 3) +
        '</td><td>' + rtIn(k + 'sp_week', x.sp_week, 6) + '</td><td><select data-k="' + k + 'band">' + d.bands.map(b => '<option' + (b === x.band ? ' selected' : '') + '>' + b + '</option>').join('') +
        '</select></td><td>' + rtIn(k + 'pension_m', x.pension_m, 7) + '</td><td>' + rtIn(k + 'income', x.income, 8) + '</td></tr>'; }).join('') +
    '</tbody></table><p class="muted small">Year born is used only on this page and is not saved. The State Pension starts at the full new rate today; check your own forecast and State Pension age on GOV.UK.</p></div>';
  h += '<div class="card"><h3>Assumptions</h3><div class="row" style="flex-wrap:wrap;gap:12px">' +
    '<label>Saved each month £ ' + rtIn('save_m', p.save_m) + (d.save_why ? '<span class="muted small"> ' + esc(d.save_why) + '</span>' : '') + '</label>' +
    '<label>Rent left after costs is <select data-k="keep_rent"><option value="yes"' + (p.keep_rent !== 'no' ? ' selected' : '') + '>saved</option><option value="no"' + (p.keep_rent === 'no' ? ' selected' : '') + '>spent</option></select></label>' +
    '<label>Inflation % ' + rtIn('inflation', p.inflation, 4) + '</label><label>Drawing rate in retirement % ' + rtIn('withdraw', p.withdraw, 4) + '</label>' +
    '<label>Income wanted in retirement £ a year (today\'s money) ' + rtIn('target', p.target, 8) + '</label></div>' +
    '<table class="grid" style="margin-top:10px"><thead><tr><th></th>' + d.cases.map(c => '<th class="num">' + RT_CASE[c] + '</th>').join('') + '</tr></thead><tbody>' +
    d.rate_keys.map(r => '<tr><td>' + esc(r.label) + '</td>' + d.cases.map(c => '<td class="num">' + rtIn('rates.' + c + '.' + r.key, p.rates[c][r.key], 4) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table><div class="row" style="flex-wrap:wrap;gap:12px;margin-top:10px"><label>Company running costs £ a year ' + rtIn('company_costs', p.company_costs) + '</label>' +
    '<label>Company mortgages cost more by (points) ' + rtIn('company_rate_add', p.company_rate_add, 4) + '</label>' +
    '<button id="rtGo" class="primary">Work it out</button></div></div>';
  h += '<div id="rtOut"></div>';
  main.innerHTML = h;
  const go = async () => {
    RT.plan = rtRead(main);
    try { RT.out = await api('POST', 'retirerun', { plan: RT.plan }); $('#rtOut').innerHTML = rtResult(RT.out); } catch (x) { toast(x.message, true); }
  };
  $('#rtGo').onclick = go;
  go();
};

function rtResult(o) {
  const c = o.cases, last = k => c[k].rows[c[k].rows.length - 1];
  const yrs = c.central.rows.length, end = last('central');
  let h = '<div class="card"><div class="row between"><h3>Net worth in ' + end.year + ' (' + yrs + ' years), in today\'s money</h3>' + statusPill('estimated') + '</div><div class="two">' +
    '<div class="kv">' + ['low', 'central', 'high'].map(k => '<div>' + RT_CASE[k] + '</div><div><b>' + rtP(last(k).net_real) + '</b> <span class="muted small">(' + rtP(last(k).net) + ' then)</span></div>').join('') + '</div>' +
    '<div>' + ['central'].map(k => { const i = o.income[k]; if (!i) return '';
      return '<div class="sub">Income a year from ' + i.year + ' (central, today\'s money)</div><div class="big">' + rtP(i.total) + (i.complete ? '' : ' ' + pill('part', 'warn')) + '</div>' +
        (i.target != null ? '<p class="small">' + (i.gap >= 0 ? pill('Meets the ' + rtP(i.target) + ' wanted', 'ok') : pill(rtP(-i.gap) + ' short of the ' + rtP(i.target) + ' wanted', 'bad')) + '</p>' : ''); }).join('') + '</div></div>' +
    '<p class="muted small">' + esc(o.not_advice) + '</p></div>';
  h += '<div class="card"><h3>Income in retirement, in today\'s money</h3><table class="grid"><thead><tr><th></th>' + ['low', 'central', 'high'].map(k => '<th class="num">' + RT_CASE[k] + '</th>').join('') + '</tr></thead><tbody>' +
    o.income.central.lines.map((l, n) => '<tr><td>' + esc(l.label) + (l.why ? '<div class="small muted">' + esc(l.why) + '</div>' : '') + '</td>' +
      ['low', 'central', 'high'].map(k => '<td class="num">' + rtP(o.income[k].lines[n].value) + '</td>').join('') + '</tr>').join('') +
    '<tr><td><b>Total a year</b></td>' + ['low', 'central', 'high'].map(k => '<td class="num"><b>' + rtP(o.income[k].total) + '</b></td>').join('') + '</tr></tbody></table></div>';
  const step = Math.max(1, Math.round(yrs / 10));
  const pick = c.central.rows.filter((r, i) => i === 0 || (i + 1) % step === 0 || i === yrs - 1);
  h += '<div class="card"><h3>Year by year (central case)</h3><table class="grid"><thead><tr><th>Year</th><th>Ages</th><th class="num">Home</th><th class="num">Let property</th><th class="num">Cash</th>' +
    '<th class="num">Investments</th><th class="num">Pensions</th><th class="num">Mortgages on let</th><th class="num">Other debts</th><th class="num">Net worth</th><th class="num">In today\'s money</th>' +
    '<th class="num">Low / high (today\'s money)</th></tr></thead><tbody>' +
    pick.map(r => { const i = c.central.rows.indexOf(r);
      return '<tr><td>' + r.year + '</td><td>' + Object.values(r.ages).join(', ') + '</td><td class="num">' + rtP(r.home) + '</td><td class="num">' + rtP(r.property) + '</td><td class="num">' + rtP(r.cash) +
        '</td><td class="num">' + rtP(r.invest) + '</td><td class="num">' + rtP(r.pension) + '</td><td class="num">' + rtP(r.property_debt) + '</td><td class="num">' + rtP(r.other_debt) +
        '</td><td class="num"><b>' + rtP(r.net) + '</b></td><td class="num">' + rtP(r.net_real) + '</td><td class="num">' + rtP(c.low.rows[i].net_real) + ' / ' + rtP(c.high.rows[i].net_real) + '</td></tr>'; }).join('') +
    '</tbody></table>' + (c.central.notes.length ? '<ul class="small">' + c.central.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') + '</div>';
  const s = o.structure;
  h += '<div class="card"><div class="row between"><h3>Who should own the let property? One year, ' + esc(s.tax_year) + '</h3>' + statusPill('estimated') + '</div>' +
    (s.why ? '<p>' + esc(s.why) + '</p>' :
      '<p class="small">Rent ' + rtP(s.rent) + ', costs ' + rtP(s.costs) + ', mortgage interest ' + rtP(s.interest) + ', mortgage payments ' + rtP(s.payments) + '. Lowest tax: <b>' + esc(s.lowest) + '</b>.</p>' +
      '<table class="grid"><thead><tr><th>Owned</th><th>Tax for the year</th><th class="num">Total tax</th><th class="num">Against now</th><th class="num">Cash left after mortgage and tax</th><th>One-off costs to change</th></tr></thead><tbody>' +
      s.options.map(x => '<tr><td><b>' + esc(x.label) + '</b></td><td class="small">' + x.lines.map(l => esc(l.name) + (l.share ? ' (' + esc(l.share) + ')' : '') + ': ' + rtP(l.tax)).join('<br>') + '</td>' +
        '<td class="num">' + rtP(x.tax) + '</td><td class="num">' + (Math.abs(x.vs_now) < 100 ? '' : (x.vs_now > 0 ? '+' : '−') + rtP(Math.abs(x.vs_now))) + '</td><td class="num">' + rtP(x.cash) + '</td>' +
        '<td class="small">' + (x.one_off_lines.length ? x.one_off_lines.map(l => esc(l.label) + ': ' + rtP(l.value)).join('<br>') + '<br><b>Total ' + rtP(x.one_off) + '</b>' + (x.payback ? ' · ' + esc(x.payback) : '') : '') + '</td></tr>').join('') +
      '</tbody></table>') +
    '<ul class="small">' + s.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul><p class="muted small">' + esc(s.ct_source) + '. ' + esc(s.not_advice) + '</p></div>';
  h += '<div class="card"><h3>What this rests on</h3><ul class="small">' + o.notes.map(n => '<li>' + esc(n) + '</li>').join('') + o.sources.map(n => '<li class="muted">' + esc(n) + '</li>').join('') + '</ul></div>';
  return h;
}
