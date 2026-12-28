/* BMPropertyOS 0.57.0: Household and Running Costs. Three screens in the amber section:
   - Household: the month at a glance (money in, spending by category against budget, saved, bills still to come out,
     Worth a look), for Everything, Joint or one person; the accounts and whose they are; the next 12 months.
   - Bills and subscriptions: every regular payment, its monthly and yearly cost, whose, when it renews.
   - Spending: the month's household bank lines, each with a suggested category to tick and save.
   Server side: bmpos/household.py. A bank line has one meaning: a property payment (the Bank screen) is never household
   spending. Nothing is categorised without a tick. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'reconcile'), 0, ['household', 'Household'], ['hhbills', 'Bills and subscriptions'], ['hhspend', 'Spending']);
const HH = { month: null, view: 'all', show: 'all', cat: '' };

function hhMonthName(ym) { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1); return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); }
function hhShift(ym, n) { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function hhQs(extra) { return '?month=' + encodeURIComponent(HH.month || '') + '&view=' + encodeURIComponent(HH.view) + (extra || ''); }

function hhHead(title, sub, d, right) {
  const views = [['all', 'Everything'], ['joint', 'Joint']].concat((d.people || []).map(p => [String(p.id), p.name]));
  return '<div class="hero"><div><div class="sub">' + esc(sub) + '</div><h1>' + esc(title) + '</h1></div><div class="row">' +
    '<div class="hhmonth"><button id="hhPrev" aria-label="Month before">‹</button><b>' + esc(hhMonthName(d.month)) + '</b><button id="hhNext" aria-label="Month after">›</button></div>' +
    '<div class="viewswitch hhviews" role="group" aria-label="Whose">' + views.map(v => '<button data-hhv="' + esc(v[0]) + '" class="' + (HH.view === v[0] ? 'on' : '') + '">' + esc(v[1]) + '</button>').join('') + '</div>' +
    (right || '') + (isAdmin() ? '<button data-go="inbox" title="Drop a bank statement PDF: its lines are read and brought into the account you choose">Add a statement</button>' : '') + '</div></div>';
}

function hhWireHead(main) {
  const p = $('#hhPrev'), n = $('#hhNext');
  if (p) p.onclick = () => { HH.month = hhShift(HH.month, -1); render(); };
  if (n) n.onclick = () => { HH.month = hhShift(HH.month, 1); render(); };
  $$('[data-hhv]', main).forEach(b => { b.onclick = () => { HH.view = b.dataset.hhv; render(); }; });
  $$('[data-go]', main).forEach(b => { b.onclick = () => { if (b.dataset.cat !== undefined) { HH.cat = b.dataset.cat; HH.show = 'all'; } S.screen = b.dataset.go; render(); }; });
}

const HH_LOOK_ICON = { over: '!', up: '↑', rise: '£', renew: '⟳', subs: '≡', save: '✓' };

SCREEN_FN.household = async main => {
  const d = await api('GET', 'household' + hhQs());
  HH.month = d.month;
  let h = hhHead('Household', 'Every bill, payment and card spend, from your bank statements', d);
  h += '<div class="tiles">' +
    [['Money in', pounds(d.income_p), 'Income on the household lines'], ['Spent', pounds(d.spent_p), d.categories.length + ' categor' + (d.categories.length === 1 ? 'y' : 'ies')],
     ['Put into savings', pounds(d.saved_p), 'Savings and investments'],
     ['Left over', pounds(d.left_p), d.left_p >= 0 ? 'Money in less spent and saved' : 'More went out than came in'],
     [d.current ? 'Bills still to come out' : 'Bills each month', pounds(d.current ? d.due_left_p : d.bills.monthly_p), d.bills.bills.length + ' bill' + (d.bills.bills.length === 1 ? '' : 's')]]
      .map(t => '<div class="tile"><div class="muted">' + esc(t[0]) + '</div><div class="big">' + esc(t[1]) + '</div><div class="muted small">' + esc(t[2]) + '</div></div>').join('') + '</div>';
  (d.shared || []).filter(b => b.amount_p).forEach(b => { h += '<div class="card row between"><span><b>Shared costs:</b> ' + esc(b.says) + '</span><button data-go="hhshared">Open the tab</button></div>'; });
  if (d.todo) h += '<div class="warnbox">' + d.todo + ' bank line' + (d.todo === 1 ? '' : 's') + ' in ' + esc(hhMonthName(d.month)) + ' still need a category (' + esc(pounds(d.todo_out_p)) + ' out), so the figures above leave them out. ' +
    '<button data-go="hhspend" class="primary">Categorise them</button></div>';
  if (!d.lines) h += '<div class="card"><p>No household bank lines for ' + esc(hhMonthName(d.month)) + ' yet. Drop a statement PDF on <a data-go="inbox">Add documents</a>, or bring in a CSV on <a data-go="import">Bank imports</a>, for a personal or joint account ' +
    '(lines of the business account come here once the Bank screen sets them aside as not for the properties).</p></div>';
  // where the money goes
  h += '<div class="two"><div class="card"><div class="row between"><h3>Where the money goes</h3>' + (isAdmin() ? '<button id="hhBudget">Set a budget</button>' : '') + '</div>' +
    (d.categories.length ? d.categories.map(c => {
      const max = Math.max(c.spent_p, c.budget_p || 0, 1), pct = Math.min(100, Math.round(100 * c.spent_p / max)), bpct = c.budget_p ? Math.round(100 * c.budget_p / max) : null;
      return '<div class="hhbar"><div class="row between"><a data-go="hhspend" data-cat="' + esc(c.category) + '">' + esc(c.category) + '</a><span>' + esc(pounds(c.spent_p)) +
        (c.budget_p != null ? ' <span class="muted">of ' + esc(pounds(c.budget_p)) + '</span>' : '') + '</span></div>' +
        '<div class="hhtrack"><span class="' + (c.over_p ? 'over' : '') + '" style="width:' + pct + '%"></span>' + (bpct != null ? '<i style="left:' + bpct + '%"></i>' : '') + '</div>' +
        (c.over_p ? '<div class="small bad-text">' + esc(pounds(c.over_p)) + ' over budget</div>' : c.avg_p ? '<div class="muted small">Usually ' + esc(pounds(c.avg_p)) + ' a month</div>' : '') + '</div>';
    }).join('') : '<p class="muted">Nothing categorised in this month yet.</p>') + '</div>';
  h += '<div class="card"><h3>Worth a look</h3>' + (d.look.length ? d.look.map(l => '<div class="hhlook ' + esc(l.kind) + '"><span class="hhli">' + (HH_LOOK_ICON[l.kind] || '•') + '</span><div><b>' + esc(l.title) + '</b><div class="muted small">' + esc(l.detail) + '</div></div></div>').join('')
    : '<p class="muted">Nothing stands out. Each item here comes from a plain rule (over budget, up on the usual, a price rise, a renewal within 45 days, money left over).</p>') +
    '<h3 style="margin-top:14px">The next 12 months</h3><div class="kv small"><div>Bills (usual amounts)</div><div>' + esc(pounds(d.projection.bills_monthly_p)) + ' a month</div>' +
    '<div>Other spending (average)</div><div>' + (d.projection.other_monthly_p == null ? '<span class="muted">Not known yet</span>' : esc(pounds(d.projection.other_monthly_p)) + ' a month') + '</div>' +
    '<div><b>12 months</b></div><div><b>' + esc(pounds(d.projection.total_p)) + '</b> ' + statusPill(d.projection.basis) + '</div></div><p class="muted small">' + esc(d.projection.why) + '</p></div></div>';
  // bills this month
  const st = { paid: ['Paid', 'ok'], due: ['Due', ''], late: ['Not seen yet', 'warn'], not_monthly: ['Not monthly', ''] };
  h += '<div class="card"><div class="row between"><h3>Bills in ' + esc(hhMonthName(d.month)) + '</h3><button data-go="hhbills">All bills and subscriptions</button></div>' +
    (d.bills.bills.length ? '<table class="grid"><thead><tr><th>Bill</th><th>Day</th><th class="num">Usual</th><th>Whose</th><th></th><th class="num">Paid this month</th></tr></thead><tbody>' +
      d.bills.bills.map(b => '<tr><td>' + recLink('hh_bill', b.id, b.name) + '<div class="muted small">' + esc(b.category) + '</div></td><td>' + (b.day || '') + '</td><td class="num">' + esc(pounds(b.amount_p)) +
        (b.frequency !== 'Monthly' ? '<div class="muted small">' + esc(b.frequency) + '</div>' : '') + '</td><td>' + esc(b.whose) + '</td><td>' + pill((st[b.state] || ['', ''])[0], (st[b.state] || ['', ''])[1]) + '</td>' +
        '<td class="num">' + (b.paid_p ? esc(pounds(b.paid_p)) : '') + '</td></tr>').join('') + '</tbody></table>'
      : '<p class="muted">No bills yet. Add them on <a data-go="hhbills">Bills and subscriptions</a>.</p>') + '</div>';
  // accounts
  h += '<div class="card"><h3>Bank accounts and whose they are</h3>' + (d.accounts.length ? '<table class="grid"><thead><tr><th>Account</th><th>Kind</th><th>Whose</th></tr></thead><tbody>' +
    d.accounts.map(a => '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.kind) + '</td><td>' + (isAdmin() ? '<select data-acct="' + a.id + '"><option value="">Joint</option>' +
      d.people.map(p => '<option value="' + p.id + '"' + (a.person_id === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>'
      : esc((d.people.find(p => p.id === a.person_id) || { name: 'Joint' }).name)) + '</td></tr>').join('') + '</tbody></table>' +
    '<p class="muted small">Lines of a Business account stay on the Bank screen until they are set aside as not for the properties. Joint accounts count half each in a person\'s view.</p>'
    : '<p class="muted">No bank accounts yet: add one on the Bank screen.</p>') + '</div>';
  main.innerHTML = h;
  hhWireHead(main);
  $$('[data-acct]', main).forEach(s => { s.onchange = async () => {
    try { await api('POST', 'record', { action: 'update', table: 'bank_account', id: +s.dataset.acct, values: { person_id: s.value }, reason: 'whose account' }); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  const bb = $('#hhBudget');
  if (bb) bb.onclick = async () => {
    const v = await ask('Set a monthly budget', 'It applies from the month you choose until you set a new one. Older budgets stay in the History of changes.', [
      { name: 'category', label: 'Category', type: 'select', opts: d.spend_cats },
      { name: 'monthly_p', label: 'Monthly budget (£)', required: true },
      { name: 'from_month', label: 'From the month (yyyy-mm)', value: d.month, required: true },
      { name: 'person_id', label: 'Whose budget', type: 'select', opts: [['', 'The household']].concat(d.people.map(p => [p.id, p.name])) }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'add', table: 'hh_budget', values: v, reason: 'budget set' }); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  };
};

function hhBillFields(d, b) {
  b = b || {};
  return [{ name: 'name', label: 'Bill (for example Council tax)', required: true, value: b.name },
    { name: 'category', label: 'Category', type: 'select', opts: d.cats, value: b.category },
    { name: 'pay_method', label: 'Paid by', type: 'select', opts: d.methods || ['Direct debit'], value: b.pay_method || 'Direct debit',
      help: 'Direct debit or standing order: a fixed amount (use "Amount changes" when it goes up). Variable: worked out from the bills you file for it.' },
    { name: 'amount_p', label: 'Usual amount each time (£) (for a variable bill, a first estimate)', required: true, value: b.typed_p != null ? poundsRaw(b.typed_p) : (b.amount_p != null ? poundsRaw(b.amount_p) : '') },
    { name: 'frequency', label: 'How often', type: 'select', opts: d.freqs, value: b.frequency || 'Monthly' },
    { name: 'day', label: 'Day of the month it goes out', value: b.day || '' },
    { name: 'payee_match', label: 'Shows on the statement as (words in the payee)', value: b.payee_match || '', help: 'So the program can suggest this bill for the bank lines.' },
    { name: 'contact_id', label: 'Supplier (from Contacts)', type: 'select', opts: [['', 'Not set']].concat((d.suppliers || []).map(c => [c.id, c.name])), value: b.contact_id || '' },
    { name: 'account_id', label: 'Paid from', type: 'select', opts: [['', 'Not set']].concat(d.accounts.map(a => [a.id, a.name])), value: b.account_id || '' },
    { name: 'person_id', label: 'Whose', type: 'select', opts: [['', 'Joint (shared equally)']].concat(d.people.map(p => [p.id, p.name])), value: b.person_id || '' },
    { name: 'renews_on', label: 'Renews or the deal ends on (dd/mm/yyyy)', value: b.renews_on ? ukDate(b.renews_on) : '' },
    { name: 'notes', label: 'Notes', value: b.notes || '' }];
}

SCREEN_FN.hhbills = async main => {
  const d = await api('GET', 'hhbills' + hhQs());
  HH.month = d.month;
  let h = hhHead('Bills and subscriptions', 'Every regular payment: what it costs a month and a year, and whose it is', d, isAdmin() ? '<button class="primary" id="hhAdd">Add a bill</button>' : '');
  const byCat = {};
  d.bills.forEach(b => { (byCat[b.category] = byCat[b.category] || []).push(b); });
  h += '<div class="tiles"><div class="tile"><div class="muted">Bills a month</div><div class="big">' + esc(pounds(d.monthly_p)) + '</div></div>' +
    '<div class="tile"><div class="muted">A year</div><div class="big">' + esc(pounds(d.yearly_p)) + '</div></div>' +
    d.per_person.map(p => '<div class="tile"><div class="muted">' + esc(p.name) + '\'s part a month</div><div class="big">' + esc(pounds(p.monthly_p)) + '</div><div class="muted small">Own bills plus half the joint ones</div></div>').join('') + '</div>';
  h += '<div class="card">' + (d.bills.length ? '<table class="grid"><thead><tr><th>Bill</th><th>Day</th><th class="num">Usual</th><th>How often</th><th class="num">A month</th><th class="num">A year</th><th>Whose</th><th>Last paid</th><th>Renews</th><th></th></tr></thead><tbody>' +
    Object.keys(byCat).map(c => '<tr class="grouprow"><td colspan="10"><b>' + esc(c) + '</b> <span class="muted">' + esc(pounds(byCat[c].reduce((s, b) => s + b.share_p, 0))) + ' a month</span></td></tr>' +
      byCat[c].map(b => '<tr><td>' + recLink('hh_bill', b.id, b.name) + (b.payee_match ? '<div class="muted small">“' + esc(b.payee_match) + '”</div>' : '') + '</td><td>' + (b.day || '') + '</td><td class="num">' + esc(pounds(b.amount_p)) +
        '<div class="muted small" title="' + esc(b.amount_how) + '">' + esc(b.pay_method) + (b.amount_basis === 'estimate' ? ' · estimate' : '') + '</div>' +
        (b.changes.length ? '<div class="muted small">' + b.changes.slice(-2).map(c => esc(pounds(c.amount_p)) + ' from ' + ukDate(c.from_date)).join(', ') + '</div>' : '') +
        '</td><td>' + esc(b.frequency) + '</td>' +
        '<td class="num">' + esc(pounds(b.share_p)) + '</td><td class="num">' + esc(pounds(b.yearly_p)) + '</td><td>' + esc(b.whose) + '</td>' +
        '<td>' + (b.last_date ? ukDate(b.last_date) + ' ' + esc(pounds(b.last_p)) + (b.change_p ? ' <span class="' + (b.change_p > 0 ? 'bad-text' : 'ok-text') + ' small">' + (b.change_p > 0 ? '+' : '−') + esc(pounds(Math.abs(b.change_p))) + '</span>' : '') : '<span class="muted">Not seen</span>') + '</td>' +
        '<td>' + (b.renews_on ? ukDate(b.renews_on) : '') + '</td><td class="hhacts">' + (isAdmin() ? '<button class="small" data-hhed="' + b.id + '">Change</button> ' + (b.pay_method === 'Variable (from the bills filed)' ? '' : '<button class="small" data-hhup="' + b.id + '" title="The amount changes from a date, for example the yearly rise">Amount changes</button> ') + '<button class="small" data-hhend="' + b.id + '">Ended</button>' : '') + '</td></tr>').join('')).join('') +
    '</tbody></table>' : '<p>No bills yet. Add each regular payment (mortgage, council tax, energy, water, phone, insurance, subscriptions) with the words it shows as on the statement, and the program will suggest it on the bank lines.</p>') +
    '<p class="muted small">A month: weekly × 52 ÷ 12, every 4 weeks × 13 ÷ 12, yearly ÷ 12. In a person\'s view, joint bills count half. ' +
    'Direct debits and standing orders use the amount in force that month (after any Amount changes); a variable bill uses the average of the last three bills filed for it (drop them on the bill).</p></div>';
  h += hhPayingIn(d);
  main.innerHTML = h;
  hhWireHead(main);
  const add = $('#hhAdd');
  if (add) add.onclick = async () => {
    const v = await ask('Add a bill', '', hhBillFields(d), 'Add');
    if (!v) return;
    try { await api('POST', 'record', { action: 'add', table: 'hh_bill', values: v, reason: 'bill added' }); toast('Added.'); render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-hhed]', main).forEach(btn => { btn.onclick = async () => {
    const b = d.bills.find(x => x.id === +btn.dataset.hhed);
    const v = await ask('Change ' + b.name, '', hhBillFields(d, b).concat([{ name: 'reason', label: 'Reason', required: true }]), 'Save');
    if (!v) return;
    const reason = v.reason; delete v.reason;
    try { await api('POST', 'record', { action: 'update', table: 'hh_bill', id: b.id, values: v, reason }); toast('Saved. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-hhup]', main).forEach(btn => { btn.onclick = async () => {
    const b = d.bills.find(x => x.id === +btn.dataset.hhup);
    const v = await ask(b.name + ': the amount changes', 'From this date the bill is the new amount; months before keep the old one. ' +
      (b.changes.length ? 'Changes so far: ' + b.changes.map(c => pounds(c.amount_p) + ' from ' + ukDate(c.from_date)).join(', ') + '.' : ''), [
      { name: 'from_date', label: 'From (dd/mm/yyyy)', required: true }, { name: 'amount_p', label: 'New amount each time (£)', required: true },
      { name: 'notes', label: 'Why (for example the yearly rise)', value: 'Price rise' }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'add', table: 'hh_bill_amount', values: Object.assign({ bill_id: b.id }, v), reason: v.notes || 'amount changed' }); toast('Saved. It can be put back from the History of changes.'); render(); }
    catch (x) { toast(x.message, true); }
  }; });
  hhWirePayingIn(main, d);
  $$('[data-hhend]', main).forEach(btn => { btn.onclick = async () => {
    const b = d.bills.find(x => x.id === +btn.dataset.hhend);
    const v = await ask(b.name + ' has ended', 'It stays in the History and in the months it was paid.', [{ name: 'ends_on', label: 'Ended on (dd/mm/yyyy)', required: true }, { name: 'reason', label: 'Reason', required: true, value: 'Cancelled' }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'update', table: 'hh_bill', id: b.id, values: { ends_on: v.ends_on }, reason: v.reason }); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  }; });
};

SCREEN_FN.hhspend = async main => {
  const d = await api('GET', 'hhspend' + hhQs('&show=' + HH.show + '&category=' + encodeURIComponent(HH.cat)));
  HH.month = d.month;
  const admin = isAdmin();
  let h = hhHead('Spending', 'Where the month\'s money went. Lines still to sort are answered on the Bank screen', d);
  const todoN = d.lines.filter(l => !l.category).length;
  if (todoN) h += '<div class="card ibelse"><div class="missrow"><span><b>' + todoN + '</b> line' + (todoN === 1 ? '' : 's') + ' still to sort' + (HH.show === 'todo' ? '' : ' in this list') + '. Each bank line is answered once, on the Bank screen.</span><button class="primary" id="hhToBank">Sort them on Bank</button></div></div>';
  h += '<div class="row noprint"><label class="inline">Show <select id="hhShow"><option value="todo"' + (HH.show === 'todo' ? ' selected' : '') + '>Still to categorise</option><option value="all"' + (HH.show === 'all' ? ' selected' : '') + '>Every line</option></select></label>' +
    '<label class="inline">Category <select id="hhCat"><option value="">Any</option>' + d.cats.map(c => '<option' + (c === HH.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
    '</div>';
  h += '<div class="card">' + (d.lines.length ? '<table class="grid"><thead><tr><th>Date</th><th>Paid to or from</th><th>Account</th><th class="num">Amount</th><th>Category</th><th></th></tr></thead><tbody>' +
    d.lines.map(l => '<tr><td class="nowrap">' + ukDate(l.date) + '</td>' +
      '<td>' + esc(l.payee || '') + (l.details ? '<div class="muted small">' + esc(l.details) + '</div>' : '') + '</td><td>' + esc(l.account) + (l.share ? ' <span class="muted small">(' + esc(l.share) + ')</span>' : '') + '</td>' +
      '<td class="num">' + rcAmt(l.amount_p) + '</td>' +
      '<td>' + (l.category ? esc(l.category) + (l.bill ? '<div class="muted small">' + esc(l.bill) + '</div>' : '') + (l.counted ? '<div class="muted small">' + esc(l.counted) + '</div>' : '')
        : l.suggestion ? '<span class="muted">Suggested:</span> ' + esc(l.suggestion.cat) + '<div class="muted small">' + esc(l.suggestion.why) + '</div>' : '<span class="muted">Not categorised</span>') + '</td>' +
      '<td class="hhacts">' + (admin ? (l.category ? '<button class="small" data-hhset="' + l.id + '" title="Change the category">Change</button> <button class="small" data-hhun="' + l.id + '">Undo</button>' : '') : '') +
      (l.shared_id ? ' ' + recLink('hh_shared', l.shared_id, 'Shared') : admin && l.amount_p < 0 ? ' <button class="small" data-hhshare="' + l.id + '" title="Put it on the shared-costs tab: the other person owes their part">Share it</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
    : '<p class="muted">' + (HH.show === 'todo' ? 'Every household line in ' + esc(hhMonthName(d.month)) + ' has a category.' : 'No household bank lines in ' + esc(hhMonthName(d.month)) + '.') + '</p>') +
    '<p class="muted small">Only lines that are not property payments show here: a line matched or recorded on the Bank screen belongs to the properties, never to both.</p></div>';
  main.innerHTML = h;
  hhWireHead(main);
  $('#hhShow').onchange = e => { HH.show = e.target.value; render(); };
  const tb = $('#hhToBank'); if (tb) tb.onclick = () => { S.screen = 'reconcile'; render(); };
  $('#hhCat').onchange = e => { HH.cat = e.target.value; if (HH.cat) HH.show = 'all'; render(); };
  const ta = $('#hhTickAll'); if (ta) ta.onclick = () => $$('.hhtick', main).forEach(c => { c.checked = true; });
  const sv = $('#hhSave');
  if (sv) sv.onclick = async () => {
    const items = $$('.hhtick', main).filter(c => c.checked).map(c => { const l = d.lines.find(x => x.id === +c.dataset.line); return { line: l.id, cat: l.suggestion.cat, bill: l.suggestion.bill_id }; });
    if (!items.length) return toast('Tick the lines to save first.', true);
    try { const r = await api('POST', 'household', { action: 'categorise_many', items, reason: 'ticked suggestions' }); toast(r.saved + ' saved. Each can be undone.'); render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-hhset]', main).forEach(btn => { btn.onclick = async () => {
    const l = d.lines.find(x => x.id === +btn.dataset.hhset);
    const v = await ask('Category for ' + (l.payee || 'this line'), ukDate(l.date) + ' · ' + pounds(l.amount_p), [
      { name: 'cat', label: 'Category', type: 'select', opts: d.cats, value: l.suggestion ? l.suggestion.cat : (l.amount_p > 0 ? 'Income' : '') },
      { name: 'bill', label: 'The bill it pays (if any)', type: 'select', opts: [['', 'None']].concat(d.bills.map(b => [b.id, b.name])), value: l.suggestion && l.suggestion.bill_id ? l.suggestion.bill_id : '' }], 'Save');
    if (!v) return;
    try { await api('POST', 'household', { action: 'categorise', line: l.id, cat: v.cat, bill: v.bill, reason: 'categorised' }); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-hhshare]', main).forEach(btn => { btn.onclick = async () => {
    const l = d.lines.find(x => x.id === +btn.dataset.hhshare);
    const sd = await api('GET', 'hhshared');
    if (sd.people.length < 2) return toast('Shared costs need two people: add the second on Owners.', true);
    const payer = l.owner_id || sd.people[0].id;
    if (await shAdd(sd, 'Shared cost', { what: l.payee || 'Shared cost', amount: poundsRaw(-l.amount_p), on_date: ukDate(l.date), owed_to_id: payer,
      owed_by_id: (sd.people.find(p => p.id !== payer) || {}).id, category: l.category || '', bank_line_id: l.id })) render();
  }; });
  $$('[data-hhun]', main).forEach(btn => { btn.onclick = async () => {
    try { await api('POST', 'household', { action: 'uncategorise', line: +btn.dataset.hhun, reason: 'category taken off' }); render(); } catch (x) { toast(x.message, true); }
  }; });
};

/* 0.60.0: who pays in. What each person pays into the household account (share of the bills, buffer) against their part
   of the bills, what is left over each month, and the savings paid in each month (Wealth > what you own). */
function hhPayingIn(d) {
  const p = d.paying_in || { rows: [], per_person: [], savings: [] };
  let h = '<div class="card"><div class="row between"><h3>Who pays in</h3>' + (isAdmin() ? '<button id="hhCAdd">Add a payment in</button>' : '') + '</div>';
  if (p.per_person.length) h += '<div class="tiles">' + p.per_person.map(x => '<div class="tile"><div class="muted">' + esc(x.name) + ' pays in a month</div><div class="big">' + esc(pounds(x.pays_in_p)) + '</div>' +
    '<div class="muted small">Part of the bills ' + esc(pounds(x.bills_p)) + (x.buffer_p ? ' · buffer ' + esc(pounds(x.buffer_p)) : '') + '</div>' +
    '<div class="small ' + (x.left_p < 0 ? 'bad-text' : 'ok-text') + '">' + (x.left_p < 0 ? 'Short by ' + esc(pounds(-x.left_p)) : 'Left over ' + esc(pounds(x.left_p))) + ' a month</div></div>').join('') + '</div>';
  h += p.rows.length ? '<table class="grid"><thead><tr><th>Who</th><th>For</th><th class="num">Amount</th><th>How often</th><th>Day</th><th>Into</th><th>From</th><th></th></tr></thead><tbody>' +
    p.rows.map(c => '<tr><td>' + recLink('person', c.person_id, c.person) + '</td><td>' + recLink('hh_contribution', c.id, c.kind) + (c.notes ? '<div class="muted small">' + esc(c.notes) + '</div>' : '') + '</td><td class="num">' + esc(pounds(c.amount_p)) +
      '</td><td>' + esc(c.frequency) + '</td><td>' + (c.day || '') + '</td><td>' + (c.account_id ? recLink('bank_account', c.account_id, c.account) : '') + '</td><td>' + (c.from_date ? ukDate(c.from_date) : '') + '</td><td class="nowrap">' +
      (isAdmin() ? '<button class="small" data-hhcstop="' + c.id + '">Stopped</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
    : '<p class="muted">Add what each of you pays into the household account each month (your share of the bills, and any buffer), and the program shows what is left over or short.</p>';
  if (p.savings.length) h += '<h3>Savings paid in each month <span class="muted small">' + esc(pounds(p.savings_p)) + '</span></h3><table class="grid"><tbody>' +
    p.savings.map(s => '<tr><td>' + recLink('holding', s.id, s.name) + '<div class="muted small">' + esc([s.provider, s.person].filter(Boolean).join(' · ')) + '</div></td><td class="num">' + esc(pounds(s.monthly_p)) + ' a month</td><td class="num">' +
      (s.value_p != null ? esc(pounds(s.value_p)) + (s.valued_on ? ' <span class="muted small">on ' + ukDate(s.valued_on) + '</span>' : '') : '') + '</td><td>' + (s.rate_pct ? esc(s.rate_pct) + '%' : '') + '</td><td>' +
      (s.account_id ? 'from ' + recLink('bank_account', s.account_id, s.account) : '') + '</td></tr>').join('') + '</tbody></table>';
  return h + '</div>';
}

function hhWirePayingIn(main, d) {
  const add = $('#hhCAdd');
  if (add) add.onclick = async () => {
    const v = await ask('Add a payment in', 'Money one of you pays into a household account each month: your share of the bills, a buffer, or savings.', [
      { name: 'person_id', label: 'Who pays it', type: 'select', opts: d.people.map(p => [p.id, p.name]) },
      { name: 'kind', label: 'What it is for', type: 'select', opts: d.contrib_kinds },
      { name: 'amount_p', label: 'Amount each time (£)', required: true }, { name: 'frequency', label: 'How often', type: 'select', opts: d.freqs, value: 'Monthly' },
      { name: 'day', label: 'Day of the month' }, { name: 'account_id', label: 'Into', type: 'select', opts: [['', 'Not set']].concat(d.accounts.map(a => [a.id, a.name])) },
      { name: 'from_date', label: 'From (dd/mm/yyyy)' }, { name: 'notes', label: 'Notes' }], 'Add');
    if (!v) return;
    try { await api('POST', 'record', { action: 'add', table: 'hh_contribution', values: v, reason: 'payment in added' }); toast('Added.'); render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-hhcstop]', main).forEach(btn => { btn.onclick = async () => {
    const v = await ask('This payment in has stopped', 'It stays in the History.', [{ name: 'ends_on', label: 'Stopped on (dd/mm/yyyy)', required: true }, { name: 'reason', label: 'Reason', required: true }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'update', table: 'hh_contribution', id: +btn.dataset.hhcstop, values: { ends_on: v.ends_on }, reason: v.reason }); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  }; });
}
