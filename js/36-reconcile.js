/* 0.46.0: Reconcile, in the way Xero does it. Bring in a bank statement (the bank's CSV), then deal with each line:
   match it to a payment already in Money in and out, record it as a new payment, or set it aside as not for the
   properties. Nothing is matched by itself; every step is in the History of changes and can be undone.
   Figures and suggestions come from the server (bmpos/bank.py). */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'money') + 1, 0, ['reconcile', 'Reconcile']);
const RC = { show: 'to_do', f: {}, sel: new Set() };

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
      (ln.hh ? '<div class="rcsug rchh"><div class="grow">' + 
        '<span class="muted">For the house:</span> <b>' + esc(ln.hh.cat) + '</b>' + (ln.hh.sure ? '' : ' ' + pill('check', 'warn')) + '<div class="muted small">' + esc(ln.hh.why) + '</div></div>' +
        (admin ? '<button class="primary" data-rhhok="' + ln.id + '">Save</button>' : '') + '</div>' : '') +
      (admin ? '<div class="row"><button data-rnew="' + ln.id + '">For a property: record it…</button> <button data-rhh="' + ln.id + '">For the house or me…</button>' +
        (ln.amount_p < 0 ? ' <button data-rshare="' + ln.id + '" title="Put it on the shared-costs tab: the other person owes their part">Share it…</button>' : '') + '</div>' : '');
  } else {
    right = '<div class="rcsug"><div class="grow">' + pill(ln.hh_cat ? 'For the house' : ln.state_label, ln.state === 'not_property' ? '' : 'ok') + ' ' +
      (ln.entry ? rcEntry(ln.entry) + (ln.entry.archived_now ? ' ' + pill('payment archived', 'warn') : '')
        : ln.hh_cat ? '<b>' + esc(ln.hh_cat) + '</b>' + (ln.hh_bill ? ' <span class="muted small">' + esc(ln.hh_bill) + '</span>' : '') : '<span class="muted small">' + esc(ln.note || '') + '</span>') + '</div>' +
      (ln.entry ? '<button data-rdocs="' + ln.entry.id + '">' + (ln.entry.docs ? 'Invoice (' + ln.entry.docs + ')' : (admin ? 'Add invoice' : 'No invoice')) + '</button> <button data-ropen="' + ln.id + '">Open</button> <button data-rec="entry:' + ln.entry.id + '" title="Everything connected to this payment">Connections</button>' : '') + (admin ? ' <button data-rundo="' + ln.id + '"' + (ln.hh_cat ? ' data-rhhun="1"' : '') + '>Undo</button>' : '') + '</div>';
  }
  return '<div class="rcline' + (ln.state === 'to_do' ? '' : ' done') + (RC.sel.has(ln.id) ? ' ticked' : '') + '"><div class="rcbank">' +
    (admin ? '<input type="checkbox" class="rctick" data-line="' + ln.id + '" aria-label="Tick ' + esc(ln.payee || 'this line') + '"' + (RC.sel.has(ln.id) ? ' checked' : '') + '>' : '') + '<div class="mdate" style="min-width:92px">' + ukDate(ln.date) + '</div>' +
    '<div class="grow"><b>' + esc(ln.payee || '(no name)') + '</b><div class="muted small">' + esc(ln.details || '') + '</div></div><div class="mamt">' + rcAmt(ln.amount_p) + '</div></div>' +
    '<div class="rcmatch">' + right + '</div></div>';
}

/* 0.79.0: search and filters. Everything typed must be on the line: its name, details, answer, payment or amount. */
function rcText(l) {
  if (l._t) return l._t;
  const e = l.entry || {}, p = pounds(Math.abs(l.amount_p));
  return (l._t = [l.payee, l.details, l.note, l.hh_cat, l.hh_bill, l.hh && l.state === 'to_do' ? l.hh.cat : '', e.payee, e.description, e.cat_label, e.property, p, p.replace(/,/g, ''), ukDate(l.date)].join(' ').toLowerCase());
}
const rcPence = v => { const n = parseFloat(String(v || '').replace(/[£,\s]/g, '')); return isNaN(n) ? null : Math.round(Math.abs(n) * 100); };
const rcOn = f => Object.values(f).some(v => String(v || '').trim() !== '');
function rcPass(l, f) {
  const words = String(f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length && !words.every(w => rcText(l).includes(w))) return false;
  if (f.way && (l.amount_p > 0) !== (f.way === 'in')) return false;
  const lo = rcPence(f.min), hi = rcPence(f.max), a = Math.abs(l.amount_p);
  if ((lo !== null && a < lo) || (hi !== null && a > hi)) return false;
  if ((f.from && l.date < f.from) || (f.to && l.date > f.to)) return false;
  const k = f.kind || '';
  if (!k) return true;
  if (k === 'hint') return l.state === 'to_do' && !!l.hh;
  if (k === 'nohint') return l.state === 'to_do' && !l.hh && !l.last && !(l.suggestions || []).length;
  if (k === 'pay') return !!l.entry || !!(l.suggestions || []).length;
  if (k === 'aside') return l.state === 'not_property' && !l.hh_cat;
  return (l.hh_cat || (l.state === 'to_do' && l.hh ? l.hh.cat : '')) === k.slice(4);
}
function rcFilters(d) {
  const f = RC.f, o = (v, t) => '<option value="' + esc(v) + '"' + ((f.kind || '') === v ? ' selected' : '') + '>' + esc(t) + '</option>';
  return '<div class="card rcfind noprint"><input id="rcQ" type="search" aria-label="Search" placeholder="Search name, answer or amount…" value="' + esc(f.q || '') + '">' +
    '<select id="rcKind" aria-label="Type">' + o('', 'Any type') + o('hint', 'Has a household suggestion') + o('nohint', 'No suggestion at all') + o('pay', 'Property payment, or may be one') + o('aside', 'Set aside, no type') +
      '<optgroup label="Type given or suggested">' + d.hh_cats.map(c => o('cat:' + c, c)).join('') + '</optgroup></select>' +
    '<select id="rcWay" aria-label="In or out">' + [['', 'In and out'], ['in', 'Money in'], ['out', 'Money out']].map(x => '<option value="' + x[0] + '"' + ((f.way || '') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>' +
    '<span class="rcpair"><label>£ from <input id="rcMin" inputmode="decimal" value="' + esc(f.min || '') + '"></label><label>to <input id="rcMax" inputmode="decimal" value="' + esc(f.max || '') + '"></label></span>' +
    '<span class="rcpair"><label>Dates <input id="rcFrom" type="date" value="' + esc(f.from || '') + '"></label><label>to <input id="rcTo" type="date" value="' + esc(f.to || '') + '"></label></span>' +
    '<button id="rcClear">Clear</button></div>';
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
    if (i.home) notes.push(rcN(i.home, 'line was', 'lines were') + ' recorded as use of home. Check Mileage and use of home afterwards: that is not changed here.');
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
      (v.last_many && admin ? '<div class="row noprint rclast"><span class="muted small">Last mass change: ' + rcN(v.last_many.lines, 'line') + ', ' + esc(v.last_many.what) + ' (' + ukDate(v.last_many.at.slice(0, 10)) + ' at ' + v.last_many.at.slice(11, 16) + ')</span>' +
        '<button id="rcUndoMany">Undo it</button></div>' : '') +
      (v.pots.lines.length ? '<div class="card" id="rcPots"><span class="pill warn">' + rcN(v.pots.lines.length, 'line') + ' here ' + (v.pots.lines.length === 1 ? 'belongs' : 'belong') + ' to your pots, not this account</span> <span class="small">' +
        'An earlier version read the pot statements inside a Monzo PDF as if they were this account. Each one is the other side of a "Transfer to Pot" or "Transfer from Pot" that is already here, so the money is on this screen twice. This is not a missing statement.</span>' +
        (admin ? ' <button class="primary" id="rcPotsGo">See them and take them off…</button>' : '') + '</div>' : '') +
      (v.pots.kept || v.pots.unsure ? '<p class="muted small">' + (v.pots.kept ? rcN(v.pots.kept, 'pot line') + ' cannot be taken off because a payment or shared cost was made from ' + (v.pots.kept === 1 ? 'it' : 'them') + ': press Undo on the line first. ' : '') +
        (v.pots.unsure ? rcN(v.pots.unsure, 'line') + ' worded like a pot line ("Deposit" or "Withdrawal") could not be proved to be one, so nothing is offered for ' + (v.pots.unsure === 1 ? 'it' : 'them') + '.' : '') + '</p>' : '') +
      (v.breaks.length ? '<div class="card"><span class="pill warn">The running balance does not follow on ' + v.breaks.length + ' time' + (v.breaks.length === 1 ? '' : 's') + '</span> <span class="small">' +
        v.breaks.slice(0, 3).map(b => 'between ' + ukDate(b.after) + ' and ' + ukDate(b.date) + ' (' + esc(b.payee) + '): expected ' + sPounds(b.expected_p) + ', the bank shows ' + sPounds(b.shown_p)).join('; ') +
        '. Some payments between those dates are not here: a statement may be missing, or was downloaded before the month ended. Bring in the full one: lines already here are skipped. Nothing has been changed.</span></div>' : '') +
      (Object.keys(months).length > 1 ? '<div class="row mfilters"><button class="chip' + (RC.month ? '' : ' on') + '" data-rmonth="">All months</button>' + Object.keys(months).sort().map(m =>
        '<button class="chip' + (RC.month === m ? ' on' : '') + '" data-rmonth="' + m + '">' + mMonth(m) + (months[m].todo ? ' <span class="muted">' + months[m].todo + ' to do</span>' : ' ✓') + '</button>').join('') + '</div>' : '') +
      rcFilters(d) + '<div id="rcList"></div><div id="rcBar" class="inbar rcbar noprint"></div>');
  const ib = $('#rcImports');
  if (ib) ib.onclick = () => { RC.imports = !RC.imports; render(); };
  if (RC.imports && v && admin) await rcImports($('.mfilters', main), v.account);
  const post = async (body, msg) => { try { await api('POST', 'bank', body); toast(msg); render(); } catch (x) { toast(x.message, true); } };
  const hhSave = async (items, msg) => { try { const r = await api('POST', 'household', { action: 'categorise_many', items, reason: 'answered on Bank' }); toast(msg || (r.saved + ' saved. Undo is beside each.')); render(); } catch (x) { toast(x.message, true); } };
  if (v) wireFind();
  $('#rcAll').onchange = e => { RC.allYears = e.target.checked; render(); };
  $$('[data-racc]', main).forEach(b => { b.onclick = () => { RC.account = +b.dataset.racc; RC.sel.clear(); render(); }; });
  $$('[data-rshow]', main).forEach(b => { b.onclick = () => { RC.show = b.dataset.rshow; render(); }; });
  $$('[data-rmonth]', main).forEach(b => { b.onclick = () => { RC.month = b.dataset.rmonth || null; render(); }; });
  /* 0.79.0: the lines are drawn on their own, so typing in the search box never reloads the page. Only lines on show can
     be ticked: a line that a filter hides loses its tick, so a mass change never touches something not on the screen. */
  function shownLines() {
    const f = RC.f, on = rcOn(f), pass = v.lines.filter(l => (!RC.month || l.date.startsWith(RC.month)) && (!on || rcPass(l, f)));
    return { on, all: pass, lines: pass.filter(l => RC.show === 'all' || (RC.show === 'to_do' ? l.state === 'to_do' : l.state !== 'to_do')) };
  }
  function draw() {
    const box = $('#rcList'), sh = shownLines(), lines = sh.lines, ids = new Set(lines.map(l => l.id)), groups = {};
    RC.sel.forEach(i => { if (!ids.has(i)) RC.sel.delete(i); });
    lines.forEach(l => { (groups[l.date.slice(0, 7)] = groups[l.date.slice(0, 7)] || []).push(l); });
    const sum = way => lines.reduce((t, l) => t + (l.amount_p * way > 0 ? Math.abs(l.amount_p) : 0), 0), more = sh.all.length - lines.length;
    const other = todo - v.lines.filter(l => l.state === 'to_do').length;     // counted over every year, less this one
    box.innerHTML = (lines.length || sh.on ? '<div class="row rchead noprint">' + (admin && lines.length ? '<label class="inline"><input type="checkbox" id="rcTickAll" style="width:auto"> Tick all ' + lines.length + '</label>' : '') +
        '<span class="muted small" id="rcCount">' + rcN(lines.length, 'line') + (sh.on ? ' found' : '') + ': ' + pounds(sum(1)) + ' in, ' + pounds(sum(-1)) + ' out</span>' +
        (sh.on && more ? '<button id="rcOther">' + more + ' more in ' + (RC.show === 'to_do' ? 'lines dealt with' : 'To do') + '</button>' : '') +
        (sh.on && !RC.allYears ? '<button id="rcFindAll">Search every year</button>' : '') + '<span class="grow"></span>' +
        (admin && lines.some(l => l.hh && l.state === 'to_do') ? '<span class="muted small">Suggestions marked "check" are guesses: tick those yourself.</span><button id="rcHhAll">Tick every sure suggestion</button>' : '') + '</div>' : '') +
      '<div class="card">' + (Object.keys(groups).sort().reverse().map(g => '<div class="mgroup"><div class="mhead"><b>' + mMonth(g) + '</b><span class="muted small">' + rcN(groups[g].length, 'line') + '</span></div>' +
        groups[g].map(l => rcLine(l, admin)).join('') + '</div>').join('') ||
        (sh.on ? '<p class="muted">Nothing here matches your search and filters.</p>' :
        !RC.allYears && other > 0 ?       /* 0.63.0: the work is in another year: say so */
          '<p>' + other + ' line(s) to do are in another tax year. <button class="primary" id="rcShowAll">Show every year</button></p>' :
        '<p class="muted">' + (v.lines.length ? (RC.show === 'to_do' ? 'Everything here is reconciled.' : 'Nothing to show.') : 'No statement lines yet' + (RC.allYears ? '' : ' in ' + esc(P.year)) + '. Bring in a statement.') + '</p>')) + '</div>';
    const on = (id, fn) => { const b = $('#' + id); if (b) b.onclick = fn; };
    on('rcShowAll', () => { RC.allYears = true; render(); });
    on('rcFindAll', () => { RC.allYears = true; RC.month = null; render(); });
    on('rcOther', () => { RC.show = 'all'; render(); });
    on('rcTickAll', e => { lines.forEach(l => { if (e.target.checked) RC.sel.add(l.id); else RC.sel.delete(l.id); }); ticks(); });
    on('rcHhAll', () => {
      const sure = lines.filter(l => l.state === 'to_do' && l.hh && l.hh.sure);
      RC.sel.clear(); sure.forEach(l => RC.sel.add(l.id)); ticks();
      toast(sure.length ? sure.length + ' ticked. Look down the list, then press Save their suggestions.' : 'No sure suggestions here: tick the ones you agree with.');
    });
    let lastTick = null;
    $$('.rctick', box).forEach(c => { c.onclick = e => {
      const id = +c.dataset.line, i = lines.findIndex(l => l.id === id);
      const from = e.shiftKey && lastTick !== null ? Math.min(lastTick, i) : i, to = e.shiftKey && lastTick !== null ? Math.max(lastTick, i) : i;
      for (let k = from; k <= to; k++) { if (c.checked) RC.sel.add(lines[k].id); else RC.sel.delete(lines[k].id); }
      lastTick = i; ticks();
    }; });
    wire(box);
    ticks();
  }
  function ticks() {
    const list = v.lines.filter(l => RC.sel.has(l.id)), bar = $('#rcBar'), all = $('#rcTickAll');
    $$('.rctick').forEach(c => { c.checked = RC.sel.has(+c.dataset.line); c.closest('.rcline').classList.toggle('ticked', c.checked); });
    if (all) { all.checked = list.length > 0 && list.length === $$('.rctick').length; all.indeterminate = list.length > 0 && !all.checked; }
    bar.classList.toggle('on', list.length > 0);
    if (!list.length) { bar.innerHTML = ''; return; }
    const net = list.reduce((t, l) => t + l.amount_p, 0), sug = list.filter(l => l.state === 'to_do' && l.hh), done = list.filter(l => l.state !== 'to_do');
    bar.innerHTML = '<b>' + rcN(list.length, 'line') + ' ticked</b><span class="muted small">' + (net < 0 ? '−' : '+') + pounds(Math.abs(net)) + ' in all</span><span class="grow"></span>' +
      (sug.length ? '<button class="primary" id="rcHhSave">Save their suggestions' + (sug.length < list.length ? ' (' + sug.length + ')' : '') + '</button>' : '') +
      '<button id="rcMHouse">For the house or me…</button><button id="rcMProp">For a property…</button><button id="rcMAside">Set aside…</button>' +
      (done.length ? '<button id="rcMTodo">Back to To do…</button>' : '') + '<button id="rcMNone">Untick</button>';
    const many = async body => {
      try {
        const x = await api('POST', 'bank', Object.assign({ action: 'many', account: v.account.id, lines: list.map(l => l.id) }, body));
        const left = x.left.map(i => i[0] + ' left as ' + (i[0] === 1 ? 'it was' : 'they were') + ' (' + i[1] + ')').join('; ');
        RC.sel.clear();
        toast((x.done ? rcN(x.done, 'line') + ' saved. To undo it, see the top of the page.' : 'Nothing changed.') + (left ? ' ' + left + '.' : ''), !x.done);
        render();
      } catch (e) { toast(e.message, true); }
    };
    const paid = list.filter(l => l.entry).length, head = rcN(list.length, 'line') + ' ticked.' + (paid ? ' ' + rcN(paid, 'line is a property payment', 'lines are property payments') + ' and will be left as ' + (paid === 1 ? 'it is' : 'they are') + '.' : '');
    const click = (id, fn) => { const b = $('#' + id); if (b) b.onclick = fn; };
    click('rcMNone', () => { RC.sel.clear(); ticks(); });
    click('rcHhSave', () => many({ do: 'suggested', items: sug.map(l => ({ line: l.id, cat: l.hh.cat, bill: l.hh.bill_id })) }));
    click('rcMHouse', async () => {
      const r = await ask('For the house or me', head + ' All of them get this answer, in place of any they have.', [
        { name: 'cat', label: 'What they are', type: 'select', opts: [['', 'Choose…']].concat(d.hh_cats), value: '' },
        { name: 'bill', label: 'The household bill they pay (if any)', type: 'select', opts: [['', 'None']].concat(d.hh_bills.map(x => [x.id, x.name])), value: '' }], 'Save ' + list.length);
      if (r) many({ do: 'house', cat: r.cat, bill: r.bill || null });
    });
    click('rcMProp', async () => {
      const ins = list.filter(l => l.amount_p > 0).length;
      if (ins && ins < list.length) return toast('Tick only money in, or only money out: a property category goes one way. The In and out filter helps.', true);
      const cats = P.data.categories.filter(x => x.code !== 'use_of_home' && (ins ? (x.kind === 'in' || x.code === 'paid_to_you') : (['out', 'fin', 'cap'].includes(x.kind) || x.code === 'paid_to_agent'))).map(x => [x.code, x.label]);
      const r = await ask('Record as property payments', head + ' Each of the others becomes a new payment in Money in and out, with the bank\'s date, name and amount. A line that may be a payment you already have is left for you to match.', [
        { name: 'property_id', label: 'Property', type: 'select', opts: P.data.properties.map(p => [p.id, p.ref || p.address]) },
        { name: 'cat', label: 'Category', type: 'select', opts: [['', 'Choose…']].concat(cats), value: '' }], 'Record ' + (list.length - paid));
      if (r) many({ do: 'property', property_id: r.property_id, cat: r.cat });
    });
    click('rcMAside', async () => {
      const r = await ask('Not for the properties', head + ' The rest are kept here, marked as dealt with, with no household type.', [{ name: 'note', label: 'Why', required: true }], 'Set aside');
      if (r) many({ do: 'aside', note: r.note });
    });
    click('rcMTodo', async () => {
      const r = await ask('Back to To do', rcN(done.length, 'line loses its answer', 'lines lose their answers') + ' and can be answered again.' + (paid ? ' ' + rcN(paid, 'payment stays', 'payments stay') + ' in Money in and out, no longer matched.' : ''), [], 'Back to To do');
      if (r) many({ do: 'todo', lines: done.map(l => l.id) });
    });
  }
  function wireFind() {
    let t = null;
    const own = $('#rcList'), redraw = () => { if ($('#rcList') === own) draw(); };     // not after the page has been drawn again
    const set = (id, k, ev) => { $('#' + id)[ev] = e => { RC.f[k] = e.target.value; clearTimeout(t); t = setTimeout(redraw, ev === 'oninput' ? 150 : 0); }; };
    set('rcQ', 'q', 'oninput'); set('rcMin', 'min', 'oninput'); set('rcMax', 'max', 'oninput');
    set('rcKind', 'kind', 'onchange'); set('rcWay', 'way', 'onchange'); set('rcFrom', 'from', 'onchange'); set('rcTo', 'to', 'onchange');
    $('#rcClear').onclick = () => { RC.f = {}; ['rcQ', 'rcMin', 'rcMax', 'rcKind', 'rcWay', 'rcFrom', 'rcTo'].forEach(i => { $('#' + i).value = ''; }); draw(); };
    const um = $('#rcUndoMany');
    if (um) um.onclick = async () => {
      const r = await ask('Undo the last mass change', rcN(v.last_many.lines, 'line') + ', ' + esc(v.last_many.what) + '. Each goes back to how it was before.', [], 'Undo it');
      if (!r) return;
      try { const x = await api('POST', 'bank', { action: 'undo_many', number: v.last_many.number }); toast(rcN(x.back, 'line') + ' put back' + (x.left ? ', ' + x.left + ' left (changed again since)' : '') + '.'); render(); } catch (e) { toast(e.message, true); }
    };
    const pg = $('#rcPotsGo');
    if (pg) pg.onclick = async () => {
      const r = await ask('Take the pot lines off ' + v.account.name, 'Your answers on this account\'s own lines, including "Transfer to Pot" and "Transfer from Pot", are not touched. You can undo this from the top of Bank for 7 days, and from the History of changes after that.' +
        '</p><div class="rcpotlist">' + v.pots.lines.map(l => '<div class="rcsug"><div class="nowrap">' + ukDate(l.date) + '</div><div class="grow">' + esc(l.payee) + (l.answer ? '<div class="muted small">' + esc(l.answer) + '</div>' : '') + '</div><div class="mamt">' + rcAmt(l.amount_p) + '</div></div>').join('') + '</div><p>', [], 'Take ' + v.pots.lines.length + ' off');
      if (r) try { const x = await api('POST', 'bank', { action: 'remove_pots', account: v.account.id, lines: v.pots.lines.map(l => l.id) }); toast(rcN(x.removed, 'pot line') + ' taken off.'); render(); } catch (e) { toast(e.message, true); }
    };
    draw();
  }
  function wire(box) {
    $$('[data-rdocs]', box).forEach(b => { b.onclick = () => docDialog('entry', +b.dataset.rdocs, 'Invoices and documents for this payment'); });
    $$('[data-rmatch]', box).forEach(b => { b.onclick = () => { const [l, e] = b.dataset.rmatch.split(':'); post({ action: 'match', line: +l, entry: +e }, 'Matched. Undo is beside it.'); }; });
    $$('[data-rundo]', box).forEach(b => { b.onclick = async () => {
      if (b.dataset.rhhun) { try { await api('POST', 'household', { action: 'uncategorise', line: +b.dataset.rundo, reason: 'household answer taken off' }); toast('Back to To do.'); render(); } catch (x) { toast(x.message, true); } return; }
      post({ action: 'undo', line: +b.dataset.rundo }, 'Back to To do. A payment recorded from it is still in Money in and out.');
    }; });
    /* 0.66.0: one Bank screen. A line not for a property is answered here for the house (category and bill), the
       suggestions can be ticked and saved together, and a cost can go on the shared tab: Spending only shows them. */
    $$('[data-rhhok]', box).forEach(b => { b.onclick = () => { const l = v.lines.find(x => x.id === +b.dataset.rhhok); hhSave([{ line: l.id, cat: l.hh.cat, bill: l.hh.bill_id }], 'Saved for the house.'); }; });
    $$('[data-rhh]', box).forEach(b => { b.onclick = async () => {
      const l = v.lines.find(x => x.id === +b.dataset.rhh);
      const r = await ask('For the house or me', ukDate(l.date) + ' · ' + esc(l.payee || '') + ' · ' + pounds(Math.abs(l.amount_p)) + (l.amount_p > 0 ? ' in' : ' out') +
        '. Household and personal money, savings and moves between your own accounts all go here. It is then counted on Household, never as a property payment.', [
        { name: 'cat', label: 'What it is', type: 'select', opts: d.hh_cats, value: l.hh ? l.hh.cat : (l.amount_p > 0 ? 'Income' : '') },
        { name: 'bill', label: 'The household bill it pays (if any)', type: 'select', opts: [['', 'None']].concat(d.hh_bills.map(x => [x.id, x.name])), value: l.hh && l.hh.bill_id ? l.hh.bill_id : '' }], 'Save');
      if (r) hhSave([{ line: l.id, cat: r.cat, bill: r.bill || null }], 'Saved for the house.');
    }; });
    $$('[data-rshare]', box).forEach(b => { b.onclick = async () => {
      const l = v.lines.find(x => x.id === +b.dataset.rshare);
      const sd = await api('GET', 'hhshared');
      if (sd.people.length < 2) return toast('Shared costs need two people: add the second on Owners.', true);
      const payer = v.account.person_id || sd.people[0].id;
      if (await shAdd(sd, 'Shared cost', { what: l.payee || 'Shared cost', amount: poundsRaw(-l.amount_p), on_date: ukDate(l.date), owed_to_id: payer,
        owed_by_id: (sd.people.find(p => p.id !== payer) || {}).id, category: (l.hh && l.hh.cat) || '', bank_line_id: l.id })) render();
    }; });
    $$('[data-ropen]', box).forEach(b => { b.onclick = () => { const l = v.lines.find(x => x.id === +b.dataset.ropen); moneyDrawer(l.entry, render); }; });
    $$('[data-raside]', box).forEach(b => {
      b.onclick = async () => {
        const r = await ask('Not for the properties', 'For example personal spending, or money moved between your own accounts. It is kept here, marked as dealt with.',
          [{ name: 'reason', label: 'Why', required: true }], 'Set aside');
        if (r) post({ action: 'aside', line: +b.dataset.raside, reason: r.reason }, 'Set aside. Undo is beside it.');
      };
    });
    $$('[data-rsame]', box).forEach(b => {
      b.onclick = async () => {
        const l = v.lines.find(x => x.id === +b.dataset.rsame), t = l.last;
        if (t.state !== 'not_property') return recordNew(l, t);
        const r = await ask('Not for the properties', esc(l.payee || '') + ' was set aside last time. It is kept here, marked as dealt with.',
          [{ name: 'reason', label: 'Why', value: t.note, required: true }], 'Set aside');
        if (r) post({ action: 'aside', line: l.id, reason: r.reason }, 'Set aside. Undo is beside it.');
      };
    });
    $$('[data-rnew]', box).forEach(b => { b.onclick = () => recordNew(v.lines.find(x => x.id === +b.dataset.rnew)); });
  }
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
        r.cat === 'use_of_home' ? 'Kept as a household cost under Mileage and use of home (only its business share is claimed). The line is dealt with.' : 'Recorded and matched. Undo is beside it.');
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
    const same = pv.same || [];              // 0.83.0: here already, from another kind of file (a PDF and a CSV of one month)
    const cols = Object.entries(pv.columns).map(([k, n]) => esc(n)).join(', ');
    const r = await ask('Bring in ' + f.name, '<b>' + pv.new + ' new line' + (pv.new === 1 ? '' : 's') + '</b>' + (pv.already ? ' (' + pv.already + ' already here, skipped)' : '') +
      (pv.first ? ', ' + ukDate(pv.first) + ' to ' + ukDate(pv.last) : '') + '. In £' + esc(pv.money_in) + ', out £' + esc(pv.money_out) + '.<br><span class="muted small">Columns read: ' + cols + '</span>' +
      (pv.pots ? '<br><span class="small">This PDF also holds ' + rcN(pv.pots, 'pot statement') + (pv.pot_lines ? ' (' + rcN(pv.pot_lines, 'line') + ')' : '') + '. They are left out: money moved to and from a pot is already on this account\'s own lines.</span>' : '') +
      (same.length ? '<br><span class="pill warn">' + rcN(same.length, 'line') + ' left out</span> <span class="small">The same day and amount came in already from ' + esc(same[0].source ? '"' + same[0].source + '"' : 'another file') +
        ', for example ' + ukDate(same[0].date) + ' ' + esc(same[0].payee) + ' £' + esc(same[0].amount.replace('-', '')) + (same[0].held ? ' (kept as "' + esc(same[0].held) + '")' : '') + '. Banks word their PDF and spreadsheet differently.</span>' : '') +
      (pv.breaks.length ? '<br><span class="pill warn">The running balance does not add up on ' + pv.breaks.length + ' line' + (pv.breaks.length === 1 ? '' : 's') + '</span> <span class="small">first: ' +
        ukDate(pv.breaks[0].date) + ' ' + esc(pv.breaks[0].payee) + ', expected £' + esc(pv.breaks[0].expected) + ', the file shows £' + esc(pv.breaks[0].shown) + '. Check the file is the whole statement.</span>' : '') +
      (pv.problems.length ? '<br><span class="pill warn">' + pv.problems.length + ' row' + (pv.problems.length === 1 ? '' : 's') + ' could not be read</span> <span class="small">' + esc(pv.problems.slice(0, 3).join('; ')) + '</span>' : ''),
      (same.length ? [{ name: 'same', label: rcN(same.length, 'line') + ' that look the same', type: 'select', opts: [['', 'Leave them out (they are here already)'], ['1', 'Bring them in too (they are different payments)']] }] : [])
        .concat([{ name: 'reason', label: 'Reason (kept in the History of changes)', value: 'statement ' + f.name }]), pv.new || same.length ? 'Bring in' : 'Close');
    if (!r || !(pv.new || r.same)) return;
    try { const x = await api('POST', 'bank', { action: 'bring_in', account: v.account.id, reason: r.reason, same_too: r.same || '' }, [file]); RC.show = 'to_do'; toast(x.added + ' lines brought in.'); render(); } catch (e) { toast(e.message, true); }
  }
};
