/* BMPropertyOS 0.62.0: Personal money, in the Household section. One person's month: take-home pay, what goes out
   fixed (their own bills, what they pay into the household account, their savings), what is left, and what they
   spent on themselves against their cap (this week too). Also their bills that count towards Use of home, and the
   shared-costs tab. Server side: bmpos/household.py personal(); the plan is table hh_personal. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'hhshared') + 1, 0, ['hhpersonal', 'Personal money']);
const PM = { person: null, month: null };

SCREEN_FN.hhpersonal = async main => {
  const d = await api('GET', 'hhpersonal?month=' + encodeURIComponent(PM.month || '') + '&person=' + encodeURIComponent(PM.person || ''));
  if (!d.person_id) { main.innerHTML = '<div class="card"><p>Add the owners first on <a data-go="owners">Owners</a>.</p></div>'; wireGo(main); return; }
  PM.person = d.person_id; PM.month = d.month;
  const admin = isAdmin();
  const tile = (t, v, s, cls) => '<div class="tile"><div class="muted">' + esc(t) + '</div><div class="big ' + (cls || '') + '">' + v + '</div><div class="muted small">' + s + '</div></div>';
  const money = p => p == null ? '<span class="muted">Not known</span>' : esc(pounds(p));
  let h = '<div class="hero"><div><div class="sub">Your own money: what comes in, what goes out fixed, and what you spend on yourself</div><h1>Personal money</h1></div><div class="row">' +
    '<div class="hhmonth"><button id="pmPrev" aria-label="Month before">‹</button><b>' + esc(hhMonthName(d.month)) + '</b><button id="pmNext" aria-label="Month after">›</button></div>' +
    '<div class="viewswitch hhviews" role="group" aria-label="Whose">' + d.people.map(p => '<button data-pmp="' + p.id + '" class="' + (p.id === d.person_id ? 'on' : '') + '">' + esc(p.name) + '</button>').join('') + '</div>' +
    (admin ? '<button id="pmPlan">' + (d.plan ? 'Change the money plan' : 'Set a money plan') + '</button>' : '') + '</div></div>';
  h += '<div class="tiles">' +
    tile('Take-home pay', money(d.take_home_p), esc(d.take_how)) +
    tile('Goes out fixed', esc(pounds(d.fixed_p)), d.fixed.length + ' item' + (d.fixed.length === 1 ? '' : 's') + ': bills, paid in, savings') +
    tile('Left after that', money(d.after_fixed_p), 'Take-home less what goes out fixed', d.after_fixed_p != null && d.after_fixed_p < 0 ? 'bad-text' : '') +
    tile('Spent on yourself', esc(pounds(d.spent_p)) + (d.cap_p != null ? ' <span class="muted small">of ' + esc(pounds(d.cap_p)) + '</span>' : ''),
      d.cap_p == null ? 'No cap set' : d.left_cap_p >= 0 ? esc(pounds(d.left_cap_p)) + ' left' + (d.per_week_left_p ? ' (' + esc(pounds(d.per_week_left_p)) + ' a week to the month end)' : '') : '<span class="bad-text">' + esc(pounds(-d.left_cap_p)) + ' over</span>',
      d.cap_p != null && d.left_cap_p < 0 ? 'bad-text' : '') +
    (d.current ? tile('This week', esc(pounds(d.week_p)) + (d.weekly_cap_p != null ? ' <span class="muted small">of ' + esc(pounds(d.weekly_cap_p)) + '</span>' : ''), 'Since Monday ' + ukDate(d.week_from),
      d.weekly_cap_p != null && d.week_p > d.weekly_cap_p ? 'bad-text' : '') : '') +
    tile('Could go to savings', money(d.could_save_p), d.could_save_p == null ? 'Needs take-home and a cap' : 'Left after fixed, less your cap', d.could_save_p != null && d.could_save_p < 0 ? 'bad-text' : 'ok-text') + '</div>';
  if (d.todo) h += '<div class="warnbox">' + d.todo + ' line' + (d.todo === 1 ? '' : 's') + ' on your own accounts in ' + esc(hhMonthName(d.month)) + ' still need a category (' + esc(pounds(d.todo_out_p)) + ' out), so they are not counted above. <button data-go="hhspend" class="primary">Categorise them</button></div>';
  (d.tab || []).forEach(b => { h += '<div class="card row between"><span><b>Shared costs:</b> ' + esc(b.says) + '</span><button data-go="hhshared">Open the tab</button></div>'; });
  h += '<div class="two"><div class="card"><h3>Goes out fixed each month</h3>' + (d.fixed.length ? '<table class="grid"><tbody>' +
      d.fixed.map(f => '<tr><td>' + recLink(f.table, f.id, f.what) + '<div class="muted small">' + esc(f.kind) + '</div></td><td class="num">' + esc(pounds(f.monthly_p)) + '</td></tr>').join('') +
      '<tr class="tot"><td><b>Total</b></td><td class="num"><b>' + esc(pounds(d.fixed_p)) + '</b></td></tr></tbody></table>'
    : '<p class="muted">Nothing yet. Your own bills are on <a data-go="hhbills">Bills and subscriptions</a> (Whose = you), what you pay in is under Who pays in there, and savings with a monthly amount are on Wealth.</p>') +
    '<p class="muted small">Your own bills paid from the account you pay into are covered by what you pay in, so they are not counted twice.</p>' + ((d.pension || []).length ? '<p class="muted small">' + esc(d.pension.map(p => p.what + ' (' + pounds(p.monthly_p) + ')').join(' and ')) + ' is taken to come out of your pay before you get it. If you pay it yourself, set "Paid in from" on <a data-go="wealth">Wealth</a>.</p>' : '') + '</div>';
  h += '<div class="card"><h3>What you spent on yourself</h3>' + (d.spent_by.length ? '<table class="grid"><tbody>' +
      d.spent_by.map(c => '<tr><td><a data-pmcat="' + esc(c[0]) + '">' + esc(c[0]) + '</a></td><td class="num">' + esc(pounds(c[1])) + '</td></tr>').join('') + '</tbody></table>'
    : '<p class="muted">Nothing categorised on your own accounts in ' + esc(hhMonthName(d.month)) + '.</p>') +
    '<p class="muted small">Money out on your own accounts in a spending category, not paying one of your bills, less refunds. The cap is ' + esc(d.cap_how) + '.</p></div></div>';
  if (d.recent.length) h += '<div class="card"><h3>Your latest spending</h3><table class="grid"><thead><tr><th>Date</th><th>Paid to</th><th>Account</th><th>Category</th><th class="num">Amount</th></tr></thead><tbody>' +
    d.recent.map(r => '<tr><td class="nowrap">' + ukDate(r.date) + '</td><td>' + recLink('bank_line', r.id, r.payee || 'Bank line') + '</td><td>' + esc(r.account) + '</td><td>' + esc(r.category) + '</td><td class="num">' + rcAmt(r.amount_p) + '</td></tr>').join('') + '</tbody></table></div>';
  h += '<div class="card"><h3>Your bills that count towards Use of home (' + esc(d.tax_year) + ')</h3>' + (d.home.length ? '<table class="grid"><thead><tr><th>Bill</th><th class="num">Bills</th><th class="num">Paid</th><th>Share</th><th class="num">Claimed</th></tr></thead><tbody>' +
      d.home.map(g => '<tr><td>' + recLink('hh_bill', g.bill_id, g.bill) + '</td><td class="num">' + g.n + '</td><td class="num">' + esc(pounds(g.amount_p)) + '</td><td>' + esc(g.pct ? g.pct + '%' : '') + '</td><td class="num">' + esc(pounds(g.claim_p)) + '</td></tr>').join('') +
      '<tr class="tot"><td colspan="4"><b>Claimed against the property this tax year</b></td><td class="num"><b>' + esc(pounds(d.home_claim_p)) + '</b></td></tr></tbody></table>'
    : '<p class="muted">None yet. When a bill of yours (phone, energy, broadband) is entered on <a data-go="travel">Mileage and use of home</a> and tied to the household bill, its share shows here.</p>') + '</div>';
  main.innerHTML = h;
  wireGo(main);
  $('#pmPrev').onclick = () => { PM.month = hhShift(PM.month, -1); render(); };
  $('#pmNext').onclick = () => { PM.month = hhShift(PM.month, 1); render(); };
  $$('[data-pmp]', main).forEach(b => { b.onclick = () => { PM.person = +b.dataset.pmp; render(); }; });
  $$('[data-pmcat]', main).forEach(a => { a.onclick = () => { HH.month = PM.month; HH.view = String(PM.person); HH.cat = a.dataset.pmcat; HH.show = 'all'; S.screen = 'hhspend'; render(); }; });
  const pb = $('#pmPlan');
  if (pb) pb.onclick = async () => {
    const p = d.plan || {};
    const v = await ask('Money plan for ' + d.person, 'It applies from the month you choose until you set a new one. Older plans stay in the History of changes.', [
      { name: 'from_month', label: 'From the month (yyyy-mm)', value: d.month, required: true },
      { name: 'take_home_p', label: 'Take-home pay a month (£)', value: p.take_home_p != null ? poundsRaw(p.take_home_p) : '' },
      { name: 'cap_p', label: 'Spend on yourself: cap a month (£)', value: p.cap_p != null ? poundsRaw(p.cap_p) : '', help: 'Empty: your budgets on Household are used.' },
      { name: 'weekly_cap_p', label: 'Cap a week (£, optional)', value: p.weekly_cap_p != null ? poundsRaw(p.weekly_cap_p) : '', help: 'Empty: the month cap x 12 / 52.' },
      { name: 'notes', label: 'Notes', value: '' }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'add', table: 'hh_personal', values: Object.assign({ person_id: d.person_id }, v), reason: 'money plan set' }); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  };
};
