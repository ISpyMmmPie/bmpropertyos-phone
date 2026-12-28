/* 0.46.0: Reconcile, in the way Xero does it. Bring in a bank statement (the bank's CSV), then deal with each line:
   match it to a payment already in Money in and out, record it as a new payment, or set it aside as not for the
   properties. Nothing is matched by itself; every step is in the History of changes and can be undone.
   Figures and suggestions come from the server (bmpos/bank.py). */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'money') + 1, 0, ['reconcile', 'Reconcile']);
const RC = { show: 'to_do' };

const rcAmt = p => '<span class="' + (p > 0 ? 'in' : 'outv') + '">' + (p > 0 ? '+' : '−') + pounds(Math.abs(p)) + '</span>';

function rcEntry(e) {
  return '<b>' + esc(e.payee || e.cat_label) + '</b> · ' + ukDate(e.date) + ' · ' + pounds(e.amount_p) +
    '<div class="muted small">' + esc(e.cat_label) + (e.property ? ' · ' + esc(e.property) : '') + (e.description ? ' · ' + esc(e.description) : '') +
    (e.docs != null ? (e.docs ? ' · ' + e.docs + ' document' + (e.docs === 1 ? '' : 's') : ' · no invoice kept') : '') + '</div>';
}

function rcLast(ln, admin) {           // 0.47.0: how you dealt with this payee last time (a suggestion only)
  const t = ln.last;
  if (!t) return '';
  const what = t.state === 'not_property' ? 'not for the properties' + (t.note ? ' (' + esc(t.note) + ')' : '') :
    'recorded as ' + esc(t.cat_label) + (t.property ? ' · ' + esc(t.property) : '') + (t.description ? ' · ' + esc(t.description) : '');
  return '<div class="rcsug"><div class="grow small">Last time (' + ukDate(t.date) + '): ' + what + '</div>' +
    (admin ? '<button class="primary" data-rsame="' + ln.id + '">' + (t.state === 'not_property' ? 'Set aside again…' : 'Same as last time…') + '</button>' : '') + '</div>';
}

function rcLine(ln, admin) {
  let right;
  if (ln.state === 'to_do') {
    const s = ln.suggestions || [];
    right = (s.length ? s.map(x => '<div class="rcsug"><div class="grow">' + rcEntry(x) + (x.days ? '<div class="muted small">' + x.days + ' day' + (x.days === 1 ? '' : 's') + ' apart</div>' : '') + '</div>' +
        (admin ? '<button class="primary" data-rmatch="' + ln.id + ':' + x.id + '">Match</button>' : '') + '</div>').join('')
      : '<p class="muted small">No payment in Money in and out has this amount within 10 days.</p>') + rcLast(ln, admin) +
      (ln.hh ? '<div class="rcsug rchh"><div class="grow">' + (admin ? '<label class="inline" style="justify-content:flex-start"><input type="checkbox" class="rchhtick" style="width:auto;flex:none" data-line="' + ln.id + '"> ' : '') +
        '<span class="muted">For the house:</span> <b>' + esc(ln.hh.cat) + '</b>' + (admin ? '</label>' : '') + (ln.hh.sure ? '' : ' ' + pill('check', 'warn')) + '<div class="muted small">' + esc(ln.hh.why) + '</div></div>' +
        (admin ? '<button class="primary" data-rhhok="' + ln.id + '">Save</button>' : '') + '</div>' : '') +
      (admin ? '<div class="row"><button data-rnew="' + ln.id + '">For a property: record it…</button> <button data-rhh="' + ln.id + '">For the house or me…</button>' +
        (ln.amount_p < 0 ? ' <button data-rshare="' + ln.id + '" title="Put it on the shared-costs tab: the other person owes their part">Share it…</button>' : '') + '</div>' : '');
  } else {
    right = '<div class="rcsug"><div class="grow">' + pill(ln.hh_cat ? 'For the house' : ln.state_label, ln.state === 'not_property' ? '' : 'ok') + ' ' +
      (ln.entry ? rcEntry(ln.entry) + (ln.entry.archived_now ? ' ' + pill('payment archived', 'warn') : '')
        : ln.hh_cat ? '<b>' + esc(ln.hh_cat) + '</b>' + (ln.hh_bill ? ' <span class="muted small">' + esc(ln.hh_bill) + '</span>' : '') : '<span class="muted small">' + esc(ln.note || '') + '</span>') + '</div>' +
      (ln.entry ? '<button data-rdocs="' + ln.entry.id + '">' + (ln.entry.docs ? 'Invoice (' + ln.entry.docs + ')' : (admin ? 'Add invoice' : 'No invoice')) + '</button> <button data-ropen="' + ln.id + '">Open</button> <button data-rec="entry:' + ln.entry.id + '" title="Everything connected to this payment">Connections</button>' : '') + (admin ? ' <button data-rundo="' + ln.id + '"' + (ln.hh_cat ? ' data-rhhun="1"' : '') + '>Undo</button>' : '') + '</div>';
  }
  return '<div class="rcline' + (ln.state === 'to_do' ? '' : ' done') + '"><div class="rcbank"><div class="mdate" style="min-width:92px">' + ukDate(ln.date) + '</div>' +
    '<div class="grow"><b>' + esc(ln.payee || '(no name)') + '</b><div class="muted small">' + esc(ln.details || '') + '</div></div><div class="mamt">' + rcAmt(ln.amount_p) + '</div></div>' +
    '<div class="rcmatch">' + right + '</div></div>';
}

/* 0.77.0: the statements brought into this account. One brought in by mistake is taken off as a whole, and can be put back. */
const rcN = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
async function rcImports(after, account) {
  let list;
  try { list = (await api('GET', 'bankimports?account=' + account.id)).imports; } catch (x) { toast(x.message, true); return; }
  const card = document.createElement('div');
  card.className = 'card';
  card.id = 'rcImportCard';
  const when = t => t ? ukDate(t.slice(0, 10)) + ' at ' + t.slice(11, 16) : 'date not known';
  card.innerHTML = '<h2>Statements brought into ' + esc(account.name) + '</h2>' +
    (list.length ? '<p class="muted small">Brought one into the wrong account? Remove it here, then bring the file into the right one.</p>' : '<p class="muted">None yet.</p>') +
    list.map(i => '<div class="rcsug" data-imp="' + i.id + '"><div class="grow"><b>' + esc(i.name || '(no file name)') + '</b>' + (i.removed ? ' ' + pill('Removed', '') : '') +
      '<div class="muted small">Brought in ' + when(i.added_at) + ' · ' + rcN(i.lines, 'line') + ', ' + ukDate(i.first) + ' to ' + ukDate(i.last) +
      ' · in ' + pounds(i.in_p) + ', out ' + pounds(i.out_p) + (i.removed ? '' : ' · ' + i.to_do + ' to do, ' + (i.lines - i.to_do) + ' dealt with') + '</div></div>' +
      (i.removed ? '<button data-iback="' + i.id + '">Put back</button>' : '<button data-iremove="' + i.id + '">Remove…</button>') + '</div>').join('');
  after.insertAdjacentElement('afterend', card);
  $$('[data-iremove]', card).forEach(b => { b.onclick = async () => {
    const i = list.find(x => x.id === +b.dataset.iremove), notes = [], recorded = i.payments + i.shared;
    if (i.matched) notes.push(rcN(i.matched, 'line is', 'lines are') + ' matched to payments you already had. Those payments stay in Money in and out, no longer matched.');
    if (i.answered) notes.push(rcN(i.answered, 'line was', 'lines were') + ' answered for the house or set aside. Those answers go with the lines.');
    if (i.payments_kept) notes.push(rcN(i.payments_kept, 'payment') + ' recorded from it ' + (i.payments_kept === 1 ? 'has' : 'have') + ' a document, repair job or agent statement, so ' + (i.payments_kept === 1 ? 'it stays' : 'they stay') + ' in Money in and out.');
    if (i.home) notes.push(rcN(i.home, 'line was', 'lines were') + ' recorded as use of home. Check Mileage and home use afterwards: that is not changed here.');
    const what = [i.payments ? rcN(i.payments, 'payment') : '', i.shared ? rcN(i.shared, 'shared cost') : ''].filter(Boolean).join(' and ');
    const r = await ask('Remove this statement', '<b>' + esc(i.name) + '</b>: ' + rcN(i.lines, 'line') + ', ' + ukDate(i.first) + ' to ' + ukDate(i.last) + ', taken off ' + esc(account.name) +
      '. You can put it back from the same list.' + (notes.length ? '<br><br>' + notes.map(esc).join('<br>') : ''),
      (recorded ? [{ name: 'too', label: 'You recorded ' + what + ' from it', type: 'select', value: '', opts: [['', 'Keep what I recorded'], ['yes', 'Remove that too']],
        help: 'Keep if the same statement is going into another account: you can match it there. Remove if this statement should not be here at all. Removing payments changes your totals and tax figures.' }] : [])
        .concat([{ name: 'reason', label: 'Reason (kept in the History of changes)', value: 'wrong account' }]), 'Remove');
    if (!r) return;
    try {
      const x = await api('POST', 'bank', { action: 'remove_import', account: account.id, import: i.id, lines: i.lines, recorded_too: r.too === 'yes', reason: r.reason });
      toast(rcN(x.removed, 'line') + ' removed' + (x.payments ? ', with ' + rcN(x.payments, 'payment') : '') + (x.shared ? ', with ' + rcN(x.shared, 'shared cost') : '') + '. Put back is in the same list.');
      render();
    } catch (e) { toast(e.message, true); }
  }; });
  $$('[data-iback]', card).forEach(b => { b.onclick = async () => {
    b.disabled = true;
    try {
      const x = await api('POST', 'bank', { action: 'restore_import', account: account.id, import: +b.dataset.iback });
      toast(rcN(x.back, 'line') + ' put back' + (x.skipped ? ', ' + x.skipped + ' left out (brought in again since)' : '') + (x.freed ? ', ' + x.freed + ' back to To do (payment matched elsewhere or gone)' : '') + '.');
      render();
    } catch (e) { b.disabled = false; toast(e.message, true); }
  }; });
}

SCREEN_FN.reconcile = async main => {
  closeMoneyDrawer();
  await loadP();
  const admin = isAdmin(), yr = RC.allYears ? 'all' : P.year;
  const d = await api('GET', 'bank?year=' + yr + (RC.account ? '&account=' + RC.account : ''));
  const v = d.view;
  if (v) RC.account = v.account.id;
  const months = {};
  if (v) v.lines.forEach(l => { const m = l.date.slice(0, 7); months[m] = months[m] || { n: 0, todo: 0 }; months[m].n++; if (l.state === 'to_do') months[m].todo++; });
  if (RC.month && !months[RC.month]) RC.month = null;
  const lines = v ? v.lines.filter(l => (!RC.month || l.date.startsWith(RC.month)) && (RC.show === 'all' || (RC.show === 'to_do' ? l.state === 'to_do' : l.state !== 'to_do'))) : [];
  const groups = {};
  lines.forEach(l => { (groups[l.date.slice(0, 7)] = groups[l.date.slice(0, 7)] || []).push(l); });
  const c = v ? v.counts : {}, todo = c.to_do || 0, done = (c.matched || 0) + (c.created || 0);
  main.innerHTML = '<div class="hero"><div><h1>Bank</h1><div class="sub">Every line of your bank statements, each answered once, as in Xero: a property payment (match or record it), or for the house or you (a household category). Nothing is saved until you press a button.</div></div>' +
    '<div class="row">' + yearPicker(render) + '<label class="row inline"><input type="checkbox" id="rcAll"' + (RC.allYears ? ' checked' : '') + ' style="width:auto"> Every year</label></div></div>' +
    '<div class="row mfilters">' + d.accounts.map(a => '<button class="chip' + (v && a.id === v.account.id ? ' on' : '') + '" data-racc="' + a.id + '">' + esc(a.name) +
      (a.last4 ? ' ··' + esc(a.last4) : '') + (a.to_do ? ' <span class="muted">' + a.to_do + ' to do</span>' : '') + '</button>').join('') +
      '<span class="grow"></span>' + (admin ? '<button id="rcAddAcc">+ Add a bank account</button>' + (v ? ' <button id="rcImports">' + (RC.imports ? 'Hide statements brought in' : 'Statements brought in…') + '</button> <label class="button primary">Bring in a statement (CSV or PDF)…<input type="file" id="rcFile" accept=".csv,.txt,.xlsx,.pdf" hidden></label>' : '') : '') + '</div>' +
    (!v ? '<div class="card"><p>Add your first bank account (for example your Monzo business account), then bring in its statement as a CSV file exported from the bank\'s app or website.</p></div>' :
      '<div class="tiles">' +
        '<div class="tile go' + (RC.show === 'to_do' ? ' sel' : '') + '" data-rshow="to_do"><div class="muted">To do</div><div class="big">' + todo + '</div><div class="note">lines not dealt with</div></div>' +
        '<div class="tile go' + (RC.show === 'done' ? ' sel' : '') + '" data-rshow="done"><div class="muted">Matched or recorded</div><div class="big">' + done + '</div><div class="note">' + (c.not_property || 0) + ' not for the properties</div></div>' +
        '<div class="tile go' + (RC.show === 'all' ? ' sel' : '') + '" data-rshow="all"><div class="muted">Money in / out shown</div><div class="big">' + pShort(v.money_in) + ' / ' + pShort(v.money_out) + '</div><div class="note">' + (RC.allYears ? 'every year' : esc(P.year)) + '</div></div>' +
        '<div class="tile"><div class="muted">Balance shown by the bank</div><div class="big">' + (v.balance ? sPounds(v.balance.balance_p) : '-') + '</div><div class="note">' + (v.balance ? 'on ' + ukDate(v.balance.date) : 'the file had no balance column') + '</div></div></div>' +
      (v.breaks.length ? '<div class="card"><span class="pill warn">The running balance does not follow on ' + v.breaks.length + ' time' + (v.breaks.length === 1 ? '' : 's') + '</span> <span class="small">' +
        v.breaks.slice(0, 3).map(b => 'between ' + ukDate(b.after) + ' and ' + ukDate(b.date) + ' (' + esc(b.payee) + '): expected ' + sPounds(b.expected_p) + ', the bank shows ' + sPounds(b.shown_p)).join('; ') +
        '. Usually a statement is missing for those dates: bring it in. Nothing has been changed.</span></div>' : '') +
      (Object.keys(months).length > 1 ? '<div class="row mfilters"><button class="chip' + (RC.month ? '' : ' on') + '" data-rmonth="">All months</button>' + Object.keys(months).sort().map(m =>
        '<button class="chip' + (RC.month === m ? ' on' : '') + '" data-rmonth="' + m + '">' + mMonth(m) + (months[m].todo ? ' <span class="muted">' + months[m].todo + ' to do</span>' : ' ✓') + '</button>').join('') + '</div>' : '') +
      (admin && lines.some(l => l.hh && l.state === 'to_do') ? '<div class="row noprint"><span class="muted small">Lines that look like household costs show a suggestion. Ones marked "check" are guesses: tick those yourself.</span><span class="grow"></span>' +
        '<button id="rcHhAll">Tick every sure suggestion</button><button class="primary" id="rcHhSave">Save the ticked</button></div>' : '') +
      '<div class="card">' + (Object.keys(groups).sort().reverse().map(g => '<div class="mgroup"><div class="mhead"><b>' + mMonth(g) + '</b><span class="muted small">' + groups[g].length + ' line' + (groups[g].length === 1 ? '' : 's') + '</span></div>' +
        groups[g].map(l => rcLine(l, admin)).join('') + '</div>').join('') ||
        (!RC.allYears && ((d.accounts.find(a => a.id === v.account.id) || {}).to_do || 0) > todo ?       /* 0.63.0: the work is in another year: say so */
          '<p>' + (((d.accounts.find(a => a.id === v.account.id) || {}).to_do || 0) - todo) + ' line(s) to do are in another tax year. <button class="primary" id="rcShowAll">Show every year</button></p>' :
        '<p class="muted">' + (v.lines.length ? (RC.show === 'to_do' ? 'Everything here is reconciled.' : 'Nothing to show.') : 'No statement lines yet' + (RC.allYears ? '' : ' in ' + esc(P.year)) + '. Bring in a statement.') + '</p>')) + '</div>');
  const ib = $('#rcImports');
  if (ib) ib.onclick = () => { RC.imports = !RC.imports; render(); };
  if (RC.imports && v && admin) await rcImports($('.mfilters', main), v.account);
  $('#rcAll').onchange = e => { RC.allYears = e.target.checked; render(); };
  const sa = $('#rcShowAll'); if (sa) sa.onclick = () => { RC.allYears = true; render(); };
  $$('[data-racc]', main).forEach(b => { b.onclick = () => { RC.account = +b.dataset.racc; render(); }; });
  $$('[data-rshow]', main).forEach(b => { b.onclick = () => { RC.show = b.dataset.rshow; render(); }; });
  $$('[data-rmonth]', main).forEach(b => { b.onclick = () => { RC.month = b.dataset.rmonth || null; render(); }; });
  $$('[data-rdocs]', main).forEach(b => { b.onclick = () => docDialog('entry', +b.dataset.rdocs, 'Invoices and documents for this payment'); });
  const post = async (body, msg) => { try { await api('POST', 'bank', body); toast(msg); render(); } catch (x) { toast(x.message, true); } };
  $$('[data-rmatch]', main).forEach(b => { b.onclick = () => { const [l, e] = b.dataset.rmatch.split(':'); post({ action: 'match', line: +l, entry: +e }, 'Matched. Undo is beside it.'); }; });
  $$('[data-rundo]', main).forEach(b => { b.onclick = async () => {
    if (b.dataset.rhhun) { try { await api('POST', 'household', { action: 'uncategorise', line: +b.dataset.rundo, reason: 'household answer taken off' }); toast('Back to To do.'); render(); } catch (x) { toast(x.message, true); } return; }
    post({ action: 'undo', line: +b.dataset.rundo }, 'Back to To do. A payment recorded from it is still in Money in and out.');
  }; });
  /* 0.66.0: one Bank screen. A line not for a property is answered here for the house (category and bill), the
     suggestions can be ticked and saved together, and a cost can go on the shared tab: Spending only shows them. */
  const hhSave = async (items, msg) => { try { const r = await api('POST', 'household', { action: 'categorise_many', items, reason: 'answered on Bank' }); toast(msg || (r.saved + ' saved. Undo is beside each.')); render(); } catch (x) { toast(x.message, true); } };
  $$('[data-rhhok]', main).forEach(b => { b.onclick = () => { const l = v.lines.find(x => x.id === +b.dataset.rhhok); hhSave([{ line: l.id, cat: l.hh.cat, bill: l.hh.bill_id }], 'Saved for the house.'); }; });
  const tk = $('#rcHhSave');
  if (tk) tk.onclick = () => {
    const items = $$('.rchhtick', main).filter(c => c.checked).map(c => { const l = v.lines.find(x => x.id === +c.dataset.line); return { line: l.id, cat: l.hh.cat, bill: l.hh.bill_id }; });
    if (!items.length) return toast('Tick the suggestions to save first.', true);
    hhSave(items);
  };
  const ta = $('#rcHhAll'); if (ta) ta.onclick = () => {
    let n = 0;
    $$('.rchhtick', main).forEach(c => { const l = v.lines.find(x => x.id === +c.dataset.line); if (l.hh.sure) { c.checked = true; n++; } });
    toast(n ? n + ' ticked. Look down the list, then press Save the ticked.' : 'No sure suggestions here: tick the ones you agree with.');
  };
  $$('[data-rhh]', main).forEach(b => { b.onclick = async () => {
    const l = v.lines.find(x => x.id === +b.dataset.rhh);
    const r = await ask('For the house or me', ukDate(l.date) + ' · ' + esc(l.payee || '') + ' · ' + pounds(Math.abs(l.amount_p)) + (l.amount_p > 0 ? ' in' : ' out') +
      '. Household and personal money, savings and moves between your own accounts all go here. It is then counted on Household, never as a property payment.', [
      { name: 'cat', label: 'What it is', type: 'select', opts: d.hh_cats, value: l.hh ? l.hh.cat : (l.amount_p > 0 ? 'Income' : '') },
      { name: 'bill', label: 'The household bill it pays (if any)', type: 'select', opts: [['', 'None']].concat(d.hh_bills.map(x => [x.id, x.name])), value: l.hh && l.hh.bill_id ? l.hh.bill_id : '' }], 'Save');
    if (r) hhSave([{ line: l.id, cat: r.cat, bill: r.bill || null }], 'Saved for the house.');
  }; });
  $$('[data-rshare]', main).forEach(b => { b.onclick = async () => {
    const l = v.lines.find(x => x.id === +b.dataset.rshare);
    const sd = await api('GET', 'hhshared');
    if (sd.people.length < 2) return toast('Shared costs need two people: add the second on Owners.', true);
    const payer = v.account.person_id || sd.people[0].id;
    if (await shAdd(sd, 'Shared cost', { what: l.payee || 'Shared cost', amount: poundsRaw(-l.amount_p), on_date: ukDate(l.date), owed_to_id: payer,
      owed_by_id: (sd.people.find(p => p.id !== payer) || {}).id, category: (l.hh && l.hh.cat) || '', bank_line_id: l.id })) render();
  }; });
  $$('[data-ropen]', main).forEach(b => { b.onclick = () => { const l = v.lines.find(x => x.id === +b.dataset.ropen); moneyDrawer(l.entry, render); }; });
  $$('[data-raside]', main).forEach(b => {
    b.onclick = async () => {
      const r = await ask('Not for the properties', 'For example personal spending, or money moved between your own accounts. It is kept here, marked as dealt with.',
        [{ name: 'reason', label: 'Why', required: true }], 'Set aside');
      if (r) post({ action: 'aside', line: +b.dataset.raside, reason: r.reason }, 'Set aside. Undo is beside it.');
    };
  });
  $$('[data-rsame]', main).forEach(b => {
    b.onclick = async () => {
      const l = v.lines.find(x => x.id === +b.dataset.rsame), t = l.last;
      if (t.state !== 'not_property') return recordNew(l, t);
      const r = await ask('Not for the properties', esc(l.payee || '') + ' was set aside last time. It is kept here, marked as dealt with.',
        [{ name: 'reason', label: 'Why', value: t.note, required: true }], 'Set aside');
      if (r) post({ action: 'aside', line: l.id, reason: r.reason }, 'Set aside. Undo is beside it.');
    };
  });
  $$('[data-rnew]', main).forEach(b => { b.onclick = () => recordNew(v.lines.find(x => x.id === +b.dataset.rnew)); });
  async function recordNew(l, t) {
    {
      const into = l.amount_p > 0;
      const cats = P.data.categories.filter(x => into ? (x.kind === 'in' || x.code === 'paid_to_you') : (['out', 'fin', 'cap'].includes(x.kind) || x.code === 'paid_to_agent')).map(x => [x.code, x.label]);
      const props = P.data.properties.map(p => [p.id, p.ref || p.address]);
      const r = await ask('Record as a new payment', ukDate(l.date) + ' · ' + esc(l.payee || '') + ' · ' + pounds(Math.abs(l.amount_p)) + (into ? ' in' : ' out') +
        '. It goes into Money in and out with the bank\'s date and amount, matched to this line.' + (l.guess && l.guess.note ? '<br><span class="muted small">' + esc(l.guess.note) + '</span>' : ''), [
        { name: 'property_id', label: 'Property', type: 'select', opts: props, value: t ? t.property_id : '' },
        { name: 'cat', label: 'Category', type: 'select', opts: cats, value: t ? t.cat : (l.guess ? l.guess.cat : '') },
        { name: 'payee', label: 'Paid to or from', value: (t && t.payee) || l.payee || '' }, { name: 'description', label: 'Description', value: l.details || (t && t.description) || '' },
        { name: 'reason', label: 'Reason (kept in the History of changes)', value: t ? 'same as ' + ukDate(t.date) : '' }], 'Record');
      if (r) post(Object.assign({ action: 'record', line: l.id, tenancy_id: t && t.cat === 'rent' ? t.tenancy_id : null }, r),
        r.cat === 'use_of_home' ? 'Kept as a household cost under Mileage and home use (only its business share is claimed). The line is dealt with.' : 'Recorded and matched. Undo is beside it.');
    }
  }
  const aa = $('#rcAddAcc');
  if (aa) aa.onclick = async () => {
    const r = await ask('Add a bank account', 'Only the last 4 digits of the account number are kept, to tell accounts apart.', [
      { name: 'name', label: 'Name', value: d.accounts.length ? '' : 'Business account', required: true }, { name: 'bank', label: 'Bank', value: d.accounts.length ? '' : 'Monzo' },
      { name: 'kind', label: 'Kind', type: 'select', opts: d.kinds, value: 'Business' }, { name: 'last4', label: 'Last 4 digits (optional)' }], 'Add');
    if (!r) return;
    try { const x = await api('POST', 'bank', Object.assign({ action: 'add_account' }, r)); RC.account = x.id; toast('Added. Now bring in a statement.'); render(); } catch (e) { toast(e.message, true); }
  };
  const fi = $('#rcFile');
  if (fi) fi.onchange = async () => {
    const f = fi.files[0];
    if (f) bringIn({ field: 'file0', filename: f.name, b64: await fileToB64(f) }, f);
  };
  /* 0.65.0: a statement dropped on Add documents arrives here with its account chosen */
  if (RC.pending && v && v.account.id === RC.pending.account) {
    const pd = RC.pending; RC.pending = null;
    setTimeout(() => bringIn(pd.file, { name: pd.name }), 0);
  } else if (RC.pending && !v) RC.pending = null;
  async function bringIn(file, f) {
    let pv;
    try { pv = await api('POST', 'bank', { action: 'preview', account: v.account.id }, [file]); } catch (x) { toast(x.message, true); return; }
    const cols = Object.entries(pv.columns).map(([k, n]) => esc(n)).join(', ');
    const r = await ask('Bring in ' + f.name, '<b>' + pv.new + ' new line' + (pv.new === 1 ? '' : 's') + '</b>' + (pv.already ? ' (' + pv.already + ' already here, skipped)' : '') +
      (pv.first ? ', ' + ukDate(pv.first) + ' to ' + ukDate(pv.last) : '') + '. In £' + esc(pv.money_in) + ', out £' + esc(pv.money_out) + '.<br><span class="muted small">Columns read: ' + cols + '</span>' +
      (pv.breaks.length ? '<br><span class="pill warn">The running balance does not add up on ' + pv.breaks.length + ' line' + (pv.breaks.length === 1 ? '' : 's') + '</span> <span class="small">first: ' +
        ukDate(pv.breaks[0].date) + ' ' + esc(pv.breaks[0].payee) + ', expected £' + esc(pv.breaks[0].expected) + ', the file shows £' + esc(pv.breaks[0].shown) + '. Check the file is the whole statement.</span>' : '') +
      (pv.problems.length ? '<br><span class="pill warn">' + pv.problems.length + ' row' + (pv.problems.length === 1 ? '' : 's') + ' could not be read</span> <span class="small">' + esc(pv.problems.slice(0, 3).join('; ')) + '</span>' : ''),
      [{ name: 'reason', label: 'Reason (kept in the History of changes)', value: 'statement ' + f.name }], pv.new ? 'Bring in' : 'Close');
    if (!r || !pv.new) return;
    try { const x = await api('POST', 'bank', { action: 'bring_in', account: v.account.id, reason: r.reason }, [file]); RC.show = 'to_do'; toast(x.added + ' lines brought in.'); render(); } catch (e) { toast(e.message, true); }
  }
};
