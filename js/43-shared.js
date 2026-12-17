/* BMPropertyOS 0.61.0: Shared costs, in the Household section. A running tab between two people: one pays for
   something you share (fuel, a meal out, a shop) and the other owes their part; payments back take it off.
   Server side: bmpos/household.py shared() and add_shared(). The balance is worked out from the rows each time.
   A line on Spending can be put here with "Share it" (the bank line stays linked, so you can click through). */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'hhspend') + 1, 0, ['hhshared', 'Shared costs']);

function shFields(d, o) {
  o = o || {};
  const ppl = d.people.map(p => [p.id, p.name]);
  const first = d.people[0] ? d.people[0].id : '', second = d.people[1] ? d.people[1].id : '';
  const paidBy = o.owed_to_id || first;
  const other = o.owed_by_id || (d.people.find(p => p.id !== +paidBy) || {}).id || second;
  if (o.kind === 'Paid back') {
    return [{ name: 'owed_by_id', label: 'Who paid back', type: 'select', opts: ppl, value: other },
      { name: 'owed_to_id', label: 'Paid to', type: 'select', opts: ppl, value: paidBy },
      { name: 'amount', label: 'Amount paid back (£)', required: true, value: o.amount || '' },
      { name: 'on_date', label: 'Date (dd/mm/yyyy)', required: true, value: o.on_date || ukDate(new Date().toISOString().slice(0, 10)) },
      { name: 'what', label: 'Note (for example Bank transfer)', value: o.what || 'Paid back' }];
  }
  return [{ name: 'what', label: 'What for (for example Fuel, Aldi)', required: true, value: o.what || '' },
    { name: 'amount', label: 'Whole cost (£)', required: true, value: o.amount || '' },
    { name: 'on_date', label: 'Date (dd/mm/yyyy)', required: true, value: o.on_date || ukDate(new Date().toISOString().slice(0, 10)) },
    { name: 'owed_to_id', label: 'Who paid', type: 'select', opts: ppl, value: paidBy },
    { name: 'owed_by_id', label: 'Who owes their part', type: 'select', opts: ppl, value: other },
    { name: 'split', label: 'Split', type: 'select', opts: Object.entries(d.splits), value: 'half', help: 'Half each, all of it theirs, or type their part below.' },
    { name: 'owed', label: 'Their part (£), only for "Their part (typed)"', value: '' },
    { name: 'category', label: 'Category', type: 'select', opts: [['', 'Not set']].concat(d.cats.map(c => [c, c])), value: o.category || '' },
    { name: 'notes', label: 'Notes', value: '' }];
}

async function shAdd(d, kind, preset) {
  const v = await ask(kind === 'Paid back' ? 'Record a payment back' : kind === 'Brought forward' ? 'Bring a balance forward' : 'Add a shared cost',
    kind === 'Brought forward' ? 'What one of you already owed the other on a date (for example from your spreadsheet), so the tab starts from there.' :
    kind === 'Paid back' ? 'It comes off what they owe.' : 'Their part goes on the tab. Every change can be put back from the History of changes.',
    kind === 'Brought forward' ? shFields(d, Object.assign({ kind: 'Paid back' }, preset)).map(f => f.name === 'owed_by_id' ? Object.assign({}, f, { label: 'Who owes' }) :
      f.name === 'owed_to_id' ? Object.assign({}, f, { label: 'Owed to' }) : f.name === 'amount' ? Object.assign({}, f, { label: 'Amount owed (£)' }) :
      f.name === 'what' ? Object.assign({}, f, { value: 'Brought forward' }) : f) : shFields(d, Object.assign({ kind }, preset)), 'Save');
  if (!v) return false;
  const values = Object.assign({ kind }, v);
  if (preset && preset.bank_line_id) values.bank_line_id = preset.bank_line_id;
  try { await api('POST', 'hhshared', { action: 'add', values, reason: kind.toLowerCase() }); toast('Saved.'); return true; } catch (x) { toast(x.message, true); return false; }
}

SCREEN_FN.hhshared = async main => {
  const d = await api('GET', 'hhshared');
  const admin = isAdmin();
  let h = '<div class="hero"><div><div class="sub">A running tab between you: who paid, who owes their part, what has been paid back</div><h1>Shared costs</h1></div><div class="row">' +
    (admin ? '<button class="primary" id="shAdd">Add a shared cost</button><button id="shBack">Record a payment back</button><button id="shFwd">Bring a balance forward</button>' : '') + '</div></div>';
  if (d.people.length < 2) h += '<div class="warnbox">Shared costs need two people. Add the second on <a data-go="owners">Owners</a>.</div>';
  h += '<div class="tiles">' + (d.balances.length ? d.balances.map(b => '<div class="tile"><div class="muted">Balance now</div><div class="big">' + esc(pounds(b.amount_p)) + '</div><div class="small ' + (b.amount_p ? '' : 'ok-text') + '">' + esc(b.says) + '</div></div>').join('')
    : '<div class="tile"><div class="muted">Balance now</div><div class="big">' + esc(pounds(0)) + '</div><div class="muted small">Nothing on the tab yet</div></div>') +
    '<div class="tile"><div class="muted">Shared this month</div><div class="big">' + esc(pounds(d.this_month_p)) + '</div><div class="muted small">' + d.this_month_n + ' cost' + (d.this_month_n === 1 ? '' : 's') + '</div></div></div>';
  h += '<div class="card">' + (d.rows.length ? '<table class="grid"><thead><tr><th>Date</th><th>What</th><th class="num">Whole cost</th><th>Who paid</th><th>Who owes</th><th class="num">Their part</th><th>After this</th><th></th></tr></thead><tbody>' +
    d.rows.map(r => '<tr><td class="nowrap">' + ukDate(r.on_date) + '</td><td>' + recLink('hh_shared', r.id, r.what) + '<div class="muted small">' + esc(r.kind) + (r.category ? ' · ' + esc(r.category) : '') + '</div>' +
      (r.bank_line_id ? '<div class="small">' + recLink('bank_line', r.bank_line_id, 'Bank line: ' + r.line) + '</div>' : '') + '</td>' +
      '<td class="num">' + (r.amount_p != null ? esc(pounds(r.amount_p)) : '') + '</td>' +
      '<td>' + esc(r.kind === 'Paid back' ? r.owed_by : r.owed_to) + '</td><td>' + esc(r.kind === 'Paid back' ? '' : r.owed_by) + '</td>' +
      '<td class="num">' + (r.kind === 'Paid back' ? '<span class="ok-text">−' + esc(pounds(r.owed_p)) + '</span>' : esc(pounds(r.owed_p))) + '</td>' +
      '<td class="small">' + esc(r.after) + '</td><td class="nowrap">' + (admin ? '<button class="small" data-shoff="' + r.id + '">Take off</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
    : '<p>Nothing on the tab yet. Add what one of you paid for both of you, or press <b>Share it</b> on a line on <a data-go="hhspend">Spending</a>. ' +
      'If you kept a tab in a spreadsheet, start with <b>Bring a balance forward</b>.</p>') +
    '<p class="muted small">Half each is rounded to the penny (half a penny up). Taking a row off keeps it in the History of changes, where it can be put back.</p></div>';
  main.innerHTML = h;
  $$('[data-go]', main).forEach(b => { b.onclick = () => { S.screen = b.dataset.go; render(); }; });
  const wire = (id, kind) => { const b = $(id); if (b) b.onclick = async () => { if (await shAdd(d, kind)) render(); }; };
  wire('#shAdd', 'Shared cost'); wire('#shBack', 'Paid back'); wire('#shFwd', 'Brought forward');
  $$('[data-shoff]', main).forEach(btn => { btn.onclick = async () => {
    const v = await ask('Take this row off the tab', 'It stays in the History of changes and can be put back.', [{ name: 'reason', label: 'Reason', required: true }], 'Take off');
    if (!v) return;
    try { await api('POST', 'record', { action: 'archive', table: 'hh_shared', id: +btn.dataset.shoff, reason: v.reason }); toast('Taken off.'); render(); } catch (x) { toast(x.message, true); }
  }; });
};
