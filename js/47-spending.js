/* BMPropertyOS 0.82.0: Personal money, made for a phone first: Today (what you can spend), Where (where it goes, one-offs,
   whose the card spending was), Next (the months ahead), What if (try a change) and Save (what is safe to save, and using
   it in the Wealth predictions). The page there was before is the Details tab (44-personal.js).
   Server side: bmpos/spending.py. The figures come from there; What if and Save only add and take away from them here,
   so they work on the phone too. */
'use strict';

const PM_DETAILS = SCREEN_FN.hhpersonal;
const PS = { tab: 'today', person: null, afford: '', cut: {}, pay: 0, bill: 0, own: false, amt: null, month: null, all: false, same: null };
const PS_TABS = [['today', 'Today'], ['where', 'Where'], ['next', 'Next'], ['whatif', 'What if'], ['save', 'Save'], ['details', 'Details']];
const PS_WHOSE = { mine: 'Yours', half: 'Joint', part: 'Part' };

function psP(p) { const v = Math.round(p / 100); return (v < 0 ? '−£' : '£') + Math.abs(v).toLocaleString('en-GB'); }
function psDay(iso, year) { return new Date(iso + 'T12:00').toLocaleDateString('en-GB', Object.assign({ day: 'numeric', month: 'long' }, year ? { year: 'numeric' } : {})); }
function psShort(iso) { return new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
function psN(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
function psBig(title, big, lines) { return '<div class="pshero"><h2>' + esc(title) + '</h2><div class="psbig">' + big + '</div>' + (lines || []).filter(Boolean).join('') + '</div>'; }
function psCard(title, body) { return '<section class="card pscard"><h3>' + esc(title) + '</h3>' + body + '</section>'; }
function psRow(a, b, small) { return '<div class="psrow"><span>' + a + (small ? ' <span class="muted small">' + small + '</span>' : '') + '</span><b>' + b + '</b></div>'; }
function psNeed(d) {
  if (d.take_p == null) return 'Add your take-home pay to see this.';
  if (d.normal_p == null) return 'This needs at least one whole month of statements with categories.';
  return 'This needs three whole months of statements. You have ' + psN(d.months, 'month') + ' so far.';
}

function psToday(d) {
  let h;
  if (d.left_p != null) {
    const pct = d.allow_p > 0 ? Math.max(0, Math.min(100, d.spent_p * 100 / d.allow_p)) : 100;
    h = psBig(d.left_p < 0 ? 'You are over by' : 'You can spend', psP(Math.abs(d.left_p)), [
      '<p class="psmid">' + (d.plan && d.plan.payday ? 'until payday, ' + esc(new Date(d.next + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) : 'until the end of the month') + '</p>',
      '<p>' + (d.left_p > 0 ? 'About ' + psP(d.per_day_p) + ' a day for ' + psN(d.days_left, 'day') + '. ' : '') + 'Worked out from ' + esc(d.allow_how) + '.</p>',
      '<div class="pstrack" role="img" aria-label="' + psP(d.spent_p) + ' of ' + psP(d.allow_p) + ' spent"><span style="width:' + pct.toFixed(1) + '%"></span></div>',
      '<div class="psrow small"><span>' + psP(d.spent_p) + ' spent</span><span>' + psP(d.allow_p) + ' to spend this month</span></div>',
      d.gap_days ? '<p class="small">Statements reach ' + psDay(d.data_to) + '. ' + psP(d.gap_p) + ' of your usual spending is counted for the ' + psN(d.gap_days, 'day') + ' since.</p>' : '']);
  } else if (d.allow_p != null) {
    h = psBig('You can normally spend', psP(d.week_p), ['<p class="psmid">a week, or ' + psP(d.allow_p) + ' a month</p>',
      '<p>Worked out from ' + esc(d.allow_how) + '.</p>', d.data_to ? '<p>Statements reach ' + psDay(d.data_to, true) + '. Bring in newer ones to see what is left until payday.</p>' : '']);
  } else h = psBig('Not known yet', '£?', ['<p>Bring in your statements and give the payments a category, or set a cap on your money plan.</p>']);
  h += '<div class="pscards">';
  if (d.track) {
    const g = d.plan && d.plan.goal_p;
    h += psCard('On track to save ' + psP(d.track.save_p), '<p>' + (g ? (d.track.save_p >= g ? 'At your usual pace you reach your ' + psP(g) + ' goal.' : 'At your usual pace you would finish ' + psP(g - d.track.save_p) + ' short of your ' + psP(g) + ' goal.')
      : 'That is this pay month, at your usual pace.') + '</p>' + (d.track.low_p != null && d.track.low_p !== d.track.high_p ? '<p class="muted small">Likely between ' + psP(d.track.low_p) + ' and ' + psP(d.track.high_p) + '.</p>' : ''));
  } else if (d.month_left_p != null) h += psCard('A normal month leaves ' + psP(d.month_left_p), '<p>Your pay, less fixed costs of ' + psP(d.fixed_p) + ' and your normal ' + psP(d.normal_p) + ' of everyday spending.</p>');
  if (d.allow_p != null) h += psCard('Can I afford it?', '<label class="psline">It costs £ <input id="psAfford" inputmode="decimal" value="' + esc(PS.afford) + '" placeholder="0"></label><p id="psAffordSays" role="status"></p>');
  if (d.coming.length) h += psCard('Still to come out before payday', d.coming.map(c => psRow(recLink('hh_bill', c.id, c.what), psP(c.amount_p), psDay(c.date))).join('') + '<p class="muted small">' + psP(d.coming_p) + ' in all, already set aside.</p>');
  return h + '</div>';
}

function psAfford(d) {
  const out = $('#psAffordSays'); if (!out) return;
  const cost = Math.round(parseFloat(String(PS.afford).replace(/[£,\s]/g, '')) * 100);
  if (!(cost > 0)) { out.innerHTML = '<span class="muted">Type an amount.</span>'; return; }
  let head, text;
  if (d.left_p != null) {
    const after = d.left_p - cost, day = after / d.days_left;
    head = after < 0 ? 'Not this month.' : day < (d.allow_p / d.days) / 2 ? 'Yes, but it would be tight.' : 'Yes.';
    text = after < 0 ? 'It would take ' + psP(-after) + ' out of your saving.' : 'You would have ' + psP(after) + ' left, about ' + psP(day) + ' a day.';
  } else {
    head = cost <= d.week_p ? 'It fits in a normal week.' : cost <= d.allow_p ? 'More than a normal week.' : 'More than a normal month.';
    text = d.allow_p > 0 ? 'It would use ' + Math.round(cost * 100 / d.allow_p) + '% of a normal month.' : '';
  }
  out.innerHTML = '<b>' + head + '</b> ' + text;
}

function psWhere(d, admin) {
  const max = Math.max(1, ...d.cats.map(c => Math.max(c.now_p, c.normal_p)));
  const share = d.take_p && d.normal_p != null ? Math.round(d.normal_p * 100 / d.take_p) : null;
  let h = psBig('A normal month', d.normal_p == null ? '£?' : psP(d.normal_p), ['<p class="psmid">' + (d.normal_p == null ? psNeed(d) : 'of everyday spending' + (share != null ? ', ' + share + '% of your pay' : '')) + '</p>',
    d.normal_p != null ? '<p>On top of ' + psP(d.fixed_p) + ' of fixed costs. The average of ' + psN(d.months, 'whole month') + ', without one-offs.</p>' : '']);
  h += '<div class="pscards">';
  if (d.cats.length) h += psCard(d.cats_month ? hhMonthName(d.cats_month) + ' against a normal month' : 'This pay month against a normal month', d.cats.map(c =>
    '<div class="pscat"><div class="psrow"><a data-pscat="' + esc(c.category) + '"><b>' + esc(c.category) + '</b></a><span class="muted small">' + psP(c.now_p) + ' of ' + psP(c.normal_p) + (c.share != null ? ', ' + (c.share || (c.normal_p > 0 ? 'under 1' : 0)) + '% of pay' : '') + '</span></div>' +
    '<div class="psbar"><span style="width:' + Math.max(0, c.now_p * 100 / max).toFixed(1) + '%"></span><i style="left:' + Math.max(0, Math.min(99.4, c.normal_p * 100 / max)).toFixed(1) + '%"></i></div></div>').join('') +
    '<p class="muted small">The line marks your normal month.</p>');
  const top = Math.max(1, ...d.bars.map(b => b.usual_p + b.one_off_p));
  const px = v => Math.max(0, Math.round(v * 120 / top));
  let m = '<p class="muted small">The last 12 months. One-offs are in amber and left out of your normal month. Pale months have statements missing, so they are not used.</p>' +
    '<div class="psmonths">' + d.bars.map(b => { const n = hhMonthName(b.month); return '<div class="' + (b.complete ? '' : 'pale') + '" title="' + esc(n + ': ' + psP(b.usual_p) + (b.one_off_p ? ' and ' + psP(b.one_off_p) + ' of one-offs' : '') + (b.complete ? '' : ', not a whole month')) + '" role="img" aria-label="' + esc(n + ' ' + psP(b.usual_p + b.one_off_p)) + '">' +
      '<i class="off" style="height:' + px(b.one_off_p) + 'px"></i><i style="height:' + px(b.usual_p) + 'px"></i><span>' + esc(n.slice(0, 3)) + '</span></div>'; }).join('') + '</div>';
  const off = r => '<div class="psrow"><span>' + recLink('bank_line', r.id, r.payee) + ' <b>' + psP(r.amount_p) + '</b><br><span class="muted small">' + psDay(r.date, true) + '. ' + (r.one_off ? (r.said ? 'You left it out as a one-off' : 'Looks like a one-off: paid in one month only') : (r.said ? 'You count it as normal' : 'Counted as normal')) + '</span></span>' +
    (admin ? '<button data-psoff="' + r.id + '" data-v="' + (r.one_off ? 'no' : 'yes') + '">' + (r.one_off ? 'Count it' : 'Leave it out') + '</button>' : '') + '</div>';
  m += d.one_offs.map(off).join('');
  if (d.big.length) m += '<details><summary>Other large payments (' + d.big.length + ')</summary>' + d.big.map(off).join('') + '</details>';
  if (d.one_off_month_p) m += '<p class="muted small">One-offs came to about ' + psP(d.one_off_month_p) + ' a month over the year. The safe amount to save allows for that.</p>';
  h += psCard('Normal or unusual?', m);
  if (d.split.length) {
    const s = d.split.find(x => x.month === PS.month) || d.split[0];
    PS.month = s.month;
    let b = '<div class="viewswitch" role="group" aria-label="Month">' + d.split.map(x => '<button data-psm="' + x.month + '" class="' + (x.month === s.month ? 'on' : '') + '">' + esc(hhMonthName(x.month).split(' ')[0]) + '</button>').join('') + '</div>';
    if (d.partner) b += '<p class="muted small">' + (admin ? 'Tap yours, joint or theirs to change it. ' : 'Change these on the laptop. ') + 'Only yours, and half of joint, count as your spending. Paying the card off is not counted again.</p>' +
      '<div class="pswho">' + [['mine', 'Yours'], ['half', 'Joint'], ['all', d.partner + '\'s']].map(w => '<div><b>' + psP(s.by[w[0]]) + '</b>' + esc(w[1]) + '</div>').join('') + '</div>';
    else b += '<p class="muted small">Add a second person on <a data-go="owners">Owners</a> to split these.</p>';
    if (PS.same && admin) b += '<div class="pssame"><span>Do the same for ' + psN(PS.same.n, 'other payment') + ' to ' + esc(PS.same.payee) + ' that month?</span><button class="primary" id="psSame">Yes, all of them</button></div>';
    const show = PS.all ? s.lines : s.lines.slice(0, 12);
    b += show.map(l => {
      const w = l.split === 'all' ? (d.partner || 'Theirs') + (d.partner ? '\'s' : '') : PS_WHOSE[l.split];
      const chip = !d.partner ? '' : admin ? '<button class="pschip ' + l.split + '" data-psline="' + l.id + '" data-split="' + l.split + '" aria-label="' + esc(l.payee + ' is ' + w + '. Change it') + '">' + esc(w) + '</button>' : '<span class="pschip ' + l.split + '">' + esc(w) + '</span>';
      return '<div class="psrow psl"><span>' + recLink('bank_line', l.id, l.payee) + '<br><span class="muted small">' + psShort(l.date) + (l.on_tab ? ', on the tab' : '') + '</span></span><b>' + esc(pounds(l.amount_p)) + '</b>' + chip + '</div>'; }).join('');
    if (s.lines.length > 12) b += '<button id="psAll">' + (PS.all ? 'Show fewer' : 'Show all ' + s.lines.length) + '</button>';
    if (s.theirs_p) b += '<p style="margin-top:10px"><b>' + esc(pounds(s.theirs_p)) + '</b> of this was ' + esc(d.partner || 'someone else') + '\'s part.' + (s.off_tab ? ' ' + esc(pounds(s.off_tab_p)) + ' of it is not on the Shared costs tab.' : '') + '</p>' +
      (admin && s.off_tab ? '<button id="psTab">Put it on the Shared costs tab</button><p class="muted small">Only do this if it has not been paid back already.</p>' : '');
    h += psCard('Whose was the ' + psP(s.total_p) + (d.split_from === 'card' ? ' on the card?' : ' you spent?'), b);
  }
  return h + '</div>';
}

function psNext(d) {
  const ok = d.ahead.every(a => a.left_p != null);
  let h = psBig('Next three months, you could save about', ok ? psP(d.ahead.reduce((t, a) => t + a.left_p, 0)) : '£?', ['<p>' + (ok ? 'From your pay, your bills and your normal month.' + (d.saving_p ? ' On top of the ' + psP(d.saving_p) + ' a month already going to savings.' : '') : psNeed(d)) + '</p>']);
  h += '<div class="pscards">';
  if (ok) {
    const lo = Math.min(0, ...d.ahead.map(a => a.low_p)), hi = Math.max(1, ...d.ahead.map(a => a.high_p)), x = v => ((v - lo) * 100 / (hi - lo));
    h += psCard('What each month could leave', d.ahead.map(a => '<div class="pscat"><div class="psrow"><b>' + psShort(a.start) + ' to ' + psShort(a.end) + '</b><b>about ' + psP(a.left_p) + '</b></div>' +
      '<div class="psrange"><span style="left:' + x(a.low_p).toFixed(1) + '%;width:' + Math.max(0.6, x(a.high_p) - x(a.low_p)).toFixed(1) + '%"></span><i style="left:' + Math.min(99.4, x(a.left_p)).toFixed(1) + '%"></i></div>' +
      '<p class="muted small">' + (a.low_p !== a.high_p ? 'Likely ' + psP(a.low_p) + ' to ' + psP(a.high_p) + '. ' : '') + (a.bills.length ? esc(a.bills.map(b => b.what + ' (' + psP(b.amount_p) + ')').join(' and ')) + ' falls in this month. ' : '') +
      (a.last_year_p > 0 ? 'Last year you had ' + psP(a.last_year_p) + ' of one-offs around now, not counted here.' : '') + '</p></div>').join('') + '<p class="muted small">The pale bar is the likely range, from how much your own months vary.</p>');
  }
  const acc = d.accounts.map(a => '<li>' + esc(a.name) + ': ' + psN(a.months, 'whole month') + ', up to ' + ukDate(a.last) + '</li>').join('');
  h += psCard('How sure is this?', '<p><b>' + ({ fair: 'Fairly sure.', rough: 'A rough idea.', none: 'Not enough history yet.' })[d.sure] + '</b> ' + (d.sure === 'none' ? 'With under three whole months it does not guess.' : 'It has ' + psN(d.months, 'whole month') + ' of your statements to go on.') + '</p>' + (acc ? '<ul class="small">' + acc + '</ul>' : ''));
  if (d.occasional.length) h += psCard('Coming up that isn\'t monthly', d.occasional.slice(0, 6).map(o => {
    const n = Math.max(1, (+o.date.slice(0, 4) - +d.today.slice(0, 4)) * 12 + (+o.date.slice(5, 7) - +d.today.slice(5, 7)));
    return psRow(recLink('hh_bill', o.id, o.what), psP(o.amount_p), psDay(o.date, true) + (n > 1 ? ', put ' + psP(Math.ceil(o.amount_p / n / 100) * 100) + ' aside a month' : '')); }).join(''));
  return h + '</div>';
}

function psSlider(key, label, min, max, step, val) {
  return '<div class="psslide"><div class="psrow"><label for="ps_' + key + '"><b>' + esc(label) + '</b></label><b id="ps_' + key + '_t"></b></div><input type="range" id="ps_' + key + '" data-pss="' + esc(key) + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></div>';
}

function psWhatIf(d) {
  if (d.month_left_p == null) return psBig('You could save each month', '£?', ['<p>' + psNeed(d) + '</p>']);
  const cats = PS.cats = d.cats.filter(c => c.normal_p > 0).slice(0, 3);
  let h = psBig('You could save each month', '<span id="psWi"></span>', ['<p id="psWiSays" role="status"></p>']) + '<div class="pscards">';
  h += psCard('Try a change', cats.map((c, i) => psSlider('cut' + i, 'Spend less on ' + c.category.toLowerCase(), 0, 100, 5, PS.cut[c.category] || 0)).join('') +
    psSlider('pay', 'Pay changes by', -500, 500, 10, PS.pay) + psSlider('bill', 'A one-off bill this year', 0, 3000, 50, PS.bill) + '<button id="psReset">Start again</button><p class="muted small">Nothing here is saved.</p>');
  if (d.card && d.partner) h += psCard(d.partner + ' gets their own card', '<label class="psline"><input type="checkbox" id="psOwn"' + (PS.own ? ' checked' : '') + '> Take their spending off my card</label>' +
    psRow('Your card, a normal month', '<span id="psCb"></span>') + psRow('You pay up front for ' + esc(d.partner), '<span id="psUp"></span>') +
    '<p class="muted small">Theirs is ' + psP(d.card.theirs_p) + ' a month from what you have marked on Where. This does not change what you save if you are always paid back. It means less of your cash is tied up while you wait.</p>');
  return h + '</div>';
}

function psWiDraw(d) {
  if (!$('#psWi')) return;
  let v = d.month_left_p;
  PS.cats.forEach((c, i) => { const cut = PS.cut[c.category] || 0, save = c.normal_p * cut / 100; v += save; $('#ps_cut' + i + '_t').textContent = cut + '%, ' + psP(save); });
  v += PS.pay * 100 - PS.bill * 100 / 12;
  $('#ps_pay_t').textContent = (PS.pay > 0 ? '+' : '') + psP(PS.pay * 100) + ' a month'; $('#ps_bill_t').textContent = psP(PS.bill * 100);
  const diff = Math.round(v - d.month_left_p);
  $('#psWi').textContent = psP(v);
  $('#psWiSays').textContent = Math.abs(diff) < 50 ? 'The same as your normal month.' : psP(Math.abs(diff)) + (diff > 0 ? ' more' : ' less') + ' a month than now, or ' + psP(Math.abs(diff) * 12) + ' over a year.';
  if ($('#psOwn')) { const o = PS.own ? d.card.theirs_p : 0; $('#psCb').textContent = psP(d.card.bill_p - o); $('#psUp').textContent = psP(d.card.front_p - o); }
}

function psSave(d, admin) {
  const used = d.plan && d.plan.use_p;
  let h = psBig('Safe to save every month', d.safe_p == null ? '£?' : psP(d.safe_p), ['<p>' + (d.safe_p == null ? psNeed(d) : 'A normal month leaves ' + psP(d.month_left_p) + '. This is the cautious end of that, after a dearer month' + (d.one_off_month_p ? ' and ' + psP(d.one_off_month_p) + ' a month for one-offs' : '') + '.') + '</p>',
    d.saving_p ? '<p>It is on top of the ' + psP(d.saving_p) + ' a month already going to savings.</p>' : '']);
  if (d.month_left_p == null) return h;
  if (PS.amt == null) PS.amt = Math.round((used != null ? used : d.safe_p || 0) / 100);
  const max = Math.max(200, Math.ceil(Math.max(d.month_left_p, used || 0, PS.amt * 100) / 5000) * 50);
  h += '<div class="pscards">' + psCard('Choose your amount', psSlider('amt', 'Save each month', 0, max, 5, PS.amt) + '<p id="psAmtSays" role="status"></p>' + (admin ? '<button class="primary" id="psUse"></button>' + (used != null ? ' <button id="psUnuse">Take it out again</button>' : '') : '') +
    '<p class="muted small" id="psUsed">' + (used != null ? 'Your Wealth predictions use ' + psP(used) + ' a month from here.' + (d.safe_p != null && used > d.safe_p ? ' That is now more than is safe to save.' : '') + ' <a data-go="retire">See the forecast</a>' : 'Nothing goes into your Wealth predictions until you ' + (admin ? 'press this.' : 'choose it on the laptop.')) + '</p>' +
    '<p class="muted small">When you start paying it into a savings account, add it as that account\'s monthly payment on Wealth and take it out here, so it is not counted twice.</p>');
  h += psCard('What that adds up to', [1, 5, 10].map(y => '<div class="pscat"><div class="psrow"><span>' + psN(y, 'year') + '</span><b id="psY' + y + '"></b></div><div class="psbar"><span style="width:' + y * 10 + '%"></span></div></div>').join('') + '<p class="muted small">Only the money you put in. Growth is worked out on the Wealth screens.</p>') + '</div>';
  return h;
}

function psSaveDraw(d) {
  if (!$('#ps_amt_t')) return;
  const p = PS.amt * 100, used = d.plan && d.plan.use_p;
  $('#ps_amt_t').textContent = psP(p);
  $('#psAmtSays').textContent = d.safe_p == null ? 'There is not enough history to say if this is safe.' : p <= d.safe_p ? 'Safe in most months.' : p <= d.month_left_p ? 'Possible in a normal month, but a dearer one could catch you out.' : 'More than a normal month leaves.';
  const b = $('#psUse'); if (b) { b.textContent = 'Use ' + psP(p) + ' in my Wealth predictions'; b.disabled = used === p || !p; }
  [1, 5, 10].forEach(y => { $('#psY' + y).textContent = psP(p * 12 * y); });
}

async function psPlan(d) {
  const p = d.plan || {};
  const v = await ask('Your money plan', 'It applies from this month. Older months keep the plan they had.', [
    { name: 'take_home_p', label: 'Take-home pay a month (£)', value: p.take_home_p != null ? poundsRaw(p.take_home_p) : d.take_p != null ? poundsRaw(d.take_p) : '', help: 'After tax. Empty: the average of what comes in as Income.' },
    { name: 'payday', label: 'Payday (day of the month, 1 to 31)', value: p.payday || d.payday_seen || '', help: 'A weekend payday is moved to the Friday before.' },
    { name: 'goal_p', label: 'Save each month: your goal (£)', value: p.goal_p != null ? poundsRaw(p.goal_p) : '', help: d.saving_p ? 'On top of the ' + psP(d.saving_p) + ' already going to savings.' : '' },
    { name: 'cap_p', label: 'Most you want to spend a month (£, optional)', value: p.cap_p != null ? poundsRaw(p.cap_p) : '', help: 'If you set a goal too, the lower of the two is used.' }], 'Save');
  return v;
}

SCREEN_FN.hhpersonal = async main => {
  const d = await api('GET', 'hhmoney?person=' + encodeURIComponent(PS.person || ''));
  if (!d.person_id) { main.innerHTML = '<div class="card"><p>Add the owners first on <a data-go="owners">Owners</a>.</p></div>'; wireGo(main); return; }
  const admin = isAdmin();
  PS.person = d.person_id;
  let h = '<div class="ps"><div class="pstop"><h1>Personal money</h1>' + (d.people.length > 1 && PS.tab !== 'details' ? '<div class="viewswitch" role="group" aria-label="Whose">' + d.people.map(p => '<button data-psp="' + p.id + '" class="' + (p.id === d.person_id ? 'on' : '') + '">' + esc(p.name) + '</button>').join('') + '</div>' : '') +
    (admin ? '<button id="psPlan">My plan</button>' : '') + '</div>' +
    '<nav class="pstabs" aria-label="Personal money">' + PS_TABS.map(t => '<button data-pst="' + t[0] + '"' + (PS.tab === t[0] ? ' class="on" aria-current="page"' : '') + '>' + t[1] + '</button>').join('') + '</nav>';
  if (PS.tab !== 'details') {
    const pl = d.plan || {};
    if (admin && (pl.take_home_p == null || !pl.payday || pl.goal_p == null)) h += '<div class="psnote"><span>Tell it your pay, payday and saving goal to get the most from this page.</span><button class="primary" id="psStart">Set them</button></div>';
    h += ({ today: psToday, where: psWhere, next: psNext, whatif: psWhatIf, save: psSave })[PS.tab](d, admin);
    if (d.warn.length) h += '<section class="card pscard"><h3>Worth knowing about these figures</h3>' + d.warn.map(w => '<p>' + esc(w.text) + (w.kind === 'todo' && admin ? ' <button data-pstodo="1">Give them a category</button>' : '') + '</p>').join('') + '</section>';
  }
  main.innerHTML = h + '<div id="psDetails"></div></div>';
  if (PS.tab === 'details') { PM.person = PM.person && PS.person === PM.person ? PM.person : PS.person; await PM_DETAILS($('#psDetails')); $$('[data-pmp]', main).forEach(b => { b.onclick = () => { PM.person = PS.person = +b.dataset.pmp; render(); }; }); }
  else wireGo(main);
  const again = async () => { const y = window.scrollY; await SCREEN_FN.hhpersonal(main); window.scrollTo(0, y); };
  const send = async (body, said) => { try { const r = await api('POST', 'hhmoney', Object.assign({ person: d.person_id }, body)); if (said) toast(said); return r; } catch (x) { toast(x.message, true); return null; } };
  $$('[data-pst]', main).forEach(b => { b.onclick = async () => { PS.tab = b.dataset.pst; PS.same = null; await SCREEN_FN.hhpersonal(main); window.scrollTo(0, 0); }; });
  $$('[data-psp]', main).forEach(b => { b.onclick = () => { Object.assign(PS, { person: +b.dataset.psp, amt: null, cut: {}, month: null, same: null }); PM.person = PS.person; again(); }; });
  $$('#psPlan, #psStart', main).forEach(b => { b.onclick = async () => { const v = await psPlan(d); if (v && await send({ action: 'plan', values: v, reason: 'money plan set' }, 'Saved.')) again(); }; });
  $$('[data-pscat]', main).forEach(a => { a.onclick = () => { HH.month = d.cats_month || d.today.slice(0, 7); HH.view = String(d.person_id); HH.cat = a.dataset.pscat; HH.show = 'all'; S.screen = 'hhspend'; render(); }; });
  $$('[data-pstodo]', main).forEach(a => { a.onclick = () => { HH.view = String(d.person_id); HH.cat = ''; HH.show = 'todo'; S.screen = 'hhspend'; render(); }; });
  $$('[data-psoff]', main).forEach(b => { b.onclick = async () => { if (await send({ action: 'oneoff', line: +b.dataset.psoff, value: b.dataset.v }, b.dataset.v === 'yes' ? 'Left out as a one-off.' : 'Counted in your normal month.')) again(); }; });
  $$('[data-psm]', main).forEach(b => { b.onclick = () => { PS.month = b.dataset.psm; PS.same = null; again(); }; });
  $$('[data-psline]', main).forEach(b => { b.onclick = async () => {
    const id = +b.dataset.psline, next = { mine: 'half', half: 'all', all: 'mine', part: 'half' }[b.dataset.split];
    if (!await send({ action: 'split', line: id, split: next })) return;
    const s = d.split.find(x => x.month === PS.month), l = s.lines.find(x => x.id === id);
    const n = l.shop ? s.lines.filter(x => x.id !== id && x.shop === l.shop && x.split !== next).length : 0;
    PS.same = n ? { line: id, split: next, n, payee: l.payee } : null;
    again(); }; });
  if ($('#psSame')) $('#psSame').onclick = async () => { const r = await send({ action: 'split', line: PS.same.line, split: PS.same.split, same: true }, 'Done.'); if (r) { PS.same = null; again(); } };
  if ($('#psAll')) $('#psAll').onclick = () => { PS.all = !PS.all; again(); };
  if ($('#psTab')) $('#psTab').onclick = async () => { const r = await send({ action: 'tab', month: PS.month }); if (r) { toast(psN(r.n, 'payment') + ' put on the Shared costs tab.'); again(); } };
  if ($('#psAfford')) { $('#psAfford').oninput = e => { PS.afford = e.target.value; psAfford(d); }; psAfford(d); }
  $$('[data-pss]', main).forEach(i => { i.oninput = () => { const k = i.dataset.pss, v = +i.value; if (k.startsWith('cut')) PS.cut[PS.cats[+k.slice(3)].category] = v; else PS[k] = v; psWiDraw(d); psSaveDraw(d); }; });
  if ($('#psReset')) $('#psReset').onclick = () => { Object.assign(PS, { cut: {}, pay: 0, bill: 0 }); again(); };
  if ($('#psOwn')) $('#psOwn').onchange = e => { PS.own = e.target.checked; psWiDraw(d); };
  const use = async v => { if (await send({ action: 'plan', values: { wealth_save_p: v }, reason: v ? 'saving used in Wealth predictions' : 'saving taken out of Wealth predictions' }, 'Saved.')) { if (typeof RT !== 'undefined') RT.plan = null; PS.amt = null; again(); } };
  if ($('#psUse')) $('#psUse').onclick = () => use(String(PS.amt));
  if ($('#psUnuse')) $('#psUnuse').onclick = () => use('');
  psWiDraw(d); psSaveDraw(d);
};
