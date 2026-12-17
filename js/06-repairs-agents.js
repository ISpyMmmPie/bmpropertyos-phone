/* BMPropertyOS 0.6.0: the Repairs log and Letting agent statements. Every figure comes from the engine
   (bmpos/repairs.py, bmpos/agents.py). Every add, change, link and archive is recorded and can be put back. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'travel') + 1, 0, ['repairs', 'Repairs'], ['agents', 'Agent statements']);

const today06 = () => ukDate(new Date().toISOString().slice(0, 10));
const sPounds = p => p == null ? '' : (p < 0 ? '−' : '') + pounds(Math.abs(p));   // a balance can be below zero
const closeModal = () => { const md = $('#modal'); md.hidden = true; md.innerHTML = ''; };
const stateLabel = { balances: ['Adds up', 'ok'], out: ['Does not add up', 'bad'], no_closing: ['No closing balance typed', 'warn'] };

/* ---------------------------------------------------------------- Home: repairs waiting, statements to look at */
const homeBefore06 = SCREEN_FN.home;
SCREEN_FN.home = async main => {
  await homeBefore06(main);
  let h;
  try { h = await api('GET', 'home?year=' + (P.year || '')); } catch (x) { return; }
  const parts = [];
  if (h.repairs && h.repairs.items.length) {
    parts.push('<div class="card warnbox"><h3>Repairs needing attention</h3>' + h.repairs.items.map(j =>
      '<p><b>' + esc(j.title) + '</b> · ' + esc(j.property) + ' · ' + esc(j.status) + ' ' +
      (j.priority === 'Urgent' ? pill('Urgent', 'bad') + ' ' : '') + (j.late_days > 0 ? pill(j.late_days + ' day' + (j.late_days === 1 ? '' : 's') + ' late', 'warn') : '') + '</p>').join('') +
      '<p class="small muted">' + h.repairs.open + ' open job' + (h.repairs.open === 1 ? '' : 's') + ' in all. <a data-go="repairs">Repairs</a></p></div>');
  }
  if (h.statement_problems && h.statement_problems.length) {
    parts.push('<div class="card warnbox"><h3>Agent statements to look at</h3>' + h.statement_problems.map(s =>
      '<p><b>' + esc(s.agent) + '</b> · ' + esc(s.property) + ' · ' + ukDate(s.date) + ' ' + pill(stateLabel[s.state][0], stateLabel[s.state][1]) +
      (s.gap ? ' ' + pill('statement missing?', 'warn') : '') + (s.duplicates ? ' ' + pill(s.duplicates + ' may be recorded twice', 'warn') : '') + '</p>').join('') +
      '<p class="small muted"><a data-go="agents">Agent statements</a></p></div>');
  }
  if (!parts.length) return;
  const div = document.createElement('div');
  div.innerHTML = parts.join('');
  const head = $('h1', main) ? $('h1', main).closest('.row') || $('h1', main) : null;
  if (head && head.nextSibling) main.insertBefore(div, head.nextSibling); else main.prepend(div);
  $$('[data-go]', div).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
};

/* ---------------------------------------------------------------- Repairs */
SCREEN_FN.repairs = async main => {
  await loadP();
  const r = await api('GET', 'repairs?year=' + P.year);
  const props = r.properties.map(p => [p.id, p.name]);
  const showAll = store('repairs.all') !== false;
  const jobs = showAll ? r.jobs : r.jobs.filter(j => j.open);
  const c = r.counts;
  main.innerHTML = '<div class="row between"><h1>Repairs</h1><div class="row">' + yearPicker(render) +
    '<label class="row inline"><input type="checkbox" id="rAll"' + (showAll ? ' checked' : '') + ' style="width:auto"> Show finished jobs</label>' +
    (isAdmin() && props.length ? '<button class="primary" id="rAdd">Add a job</button>' : '') + '</div></div>' +
    '<div class="tiles">' + [['Open jobs', c.open], ['Urgent', c.urgent], ['Late', c.late], ['Spent on repairs ' + r.year, r.spent]]
      .map(x => '<div class="tile"><div class="muted">' + esc(x[0]) + '</div><div class="big">' + esc(x[1]) + '</div></div>').join('') + '</div>' +
    looseCard(r) +
    '<p class="muted">One row per job. Click a value to change it. A job\'s cost is the bills recorded against it, which go into Money in and out in the job\'s category: ' +
    'a repair (box 25), replacing a domestic item (box 36) or an improvement (capital, not set against rent). Which one it is, is your decision: a repair puts back what was there; an improvement adds something new (HMRC PIM2020).</p>' +
    (props.length ? '' : '<p class="pill warn">Add a property first.</p>') +
    grid('jobGrid', [
      { key: 'property', label: 'Property', width: 120 },
      { key: 'title', label: 'Job', width: 220, edit: true },
      { key: 'reported', label: 'Reported', width: 100, edit: true, render: j => ukDate(j.reported) },
      { key: 'priority', label: 'Priority', width: 95, edit: true, opts: r.priorities, render: j => j.priority === 'Urgent' ? pill('Urgent', 'bad') : esc(j.priority) },
      { key: 'status', label: 'Status', width: 100, edit: true, opts: r.statuses, render: j => j.open ? esc(j.status) : pill(j.status, j.status === 'Done' ? 'ok' : '') },
      { key: 'contractor', label: 'Contractor', width: 140, edit: true },
      { key: 'target', label: 'To be done by', width: 150, edit: true, render: j => ukDate(j.target) + (j.late_days > 0 ? ' ' + pill(j.late_days + 'd late', 'warn') : '') },
      { key: 'done', label: 'Done on', width: 100, edit: true, render: j => ukDate(j.done) },
      { key: 'quote', label: 'Quote', width: 100, edit: true, num: true, raw: j => poundsRaw(j.quote_p), render: j => pounds(j.quote_p) },
      { key: 'cost', label: 'Cost so far', width: 150, num: true, render: j => pounds(j.cost_p) + (j.over_quote_p > 0 ? ' ' + pill(pounds(j.over_quote_p) + ' over quote', 'warn') : '') },
      { key: 'treat', label: 'Bills are', width: 230, edit: true, opts: r.treats, render: j => esc(j.treat_label) },
      { key: 'notes', label: 'Notes', width: 200, edit: true },
      { key: 'x', label: '', width: 340, render: j => (isAdmin() ? '<button data-bill="' + j.id + '">Record a bill</button> ' : '') + '<button data-bills="' + j.id + '">Bills (' + j.bills.length + ')</button> <button data-files="' + j.id + '">Files (' + (j.files || 0) + ')</button>' + (isAdmin() ? ' <button data-jarch="' + j.id + '">Archive</button>' : '') }],
      jobs, isAdmin() ? editRec('job', { quote: 'quote_p' }) : null);
  $('#rAll').onchange = e => { store('repairs.all', e.target.checked); render(); };
  setTimeout(() => {
    $$('[data-lnew]', main).forEach(b => { b.onclick = () => looseNewJob(r.loose.find(e => e.id === +b.dataset.lnew)); });
    $$('[data-lput]', main).forEach(b => { b.onclick = () => looseOnJob(r.loose.find(e => e.id === +b.dataset.lput), r.jobs); });
    $$('[data-jarch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('job', +b.dataset.jarch, 'this job')) render(); }; });
    $$('[data-bill]', main).forEach(b => { b.onclick = () => billDialog(r.jobs.find(j => j.id === +b.dataset.bill)); });
    $$('[data-files]', main).forEach(b => { b.onclick = () => filesDialog(+b.dataset.files); });   // 0.14.0 (13-files.js)
    $$('[data-bills]', main).forEach(b => {
      b.onclick = () => {
        const j = r.jobs.find(x => x.id === +b.dataset.bills), md = $('#modal');
        md.innerHTML = '<div class="card form" role="dialog" aria-modal="true" style="width:min(760px,94vw)"><h2>Bills: ' + esc(j.title) + '</h2>' +
          (j.bills.length ? '<table class="grid"><thead><tr><th>Date</th><th>Paid to</th><th>Description</th><th class="num">Amount</th></tr></thead><tbody>' + j.bills.map(e =>
            '<tr><td>' + ukDate(e.date) + '</td><td>' + esc(e.payee || '') + '</td><td class="small">' + esc(e.description || '') + '</td><td class="num">' + pounds(e.amount_p) + '</td></tr>').join('') +
            '<tr><td colspan="3"><b>Total</b></td><td class="num"><b>' + pounds(j.cost_p) + '</b></td></tr></tbody></table>'
            : '<p class="muted">No bills recorded yet.</p>') +
          '<p class="muted small">To correct a bill, change or archive it in Money in and out (it is marked with this job).</p><div class="row"><button id="blOk">Close</button></div></div>';
        md.hidden = false;
        $('#blOk').onclick = closeModal;
      };
    });
  }, 0);
  const ra = $('#rAdd');
  if (ra) ra.onclick = async () => {
    const v = await ask('Add a repair job', 'What needs doing. Record the bills against it when they come in.', [
      { name: 'property_id', label: 'Property', type: 'select', opts: props }, { name: 'title', label: 'Job (e.g. boiler not firing)', required: true },
      { name: 'reported', label: 'Reported on (dd/mm/yyyy)', value: today06(), required: true }, { name: 'reported_by', label: 'Reported by (e.g. tenant, agent)' },
      { name: 'priority', label: 'Priority', type: 'select', opts: r.priorities, value: 'Routine' },
      { name: 'contractor', label: 'Contractor' }, { name: 'target', label: 'To be done by (dd/mm/yyyy)' }, { name: 'quote_p', label: 'Quote (£)' },
      { name: 'treat', label: 'Bills are', type: 'select', opts: r.treats, value: 'repairs' }], 'Add');
    if (!v) return;
    try { await rec('add', 'job', v); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
};

/* 0.44.0: repair bills recorded in Money in and out that are not on a job yet. They already count in the tax summary
   and in "Spent on repairs"; putting one on a job only links it (the amount, date and category stay as they are). */
function looseCard(r) {
  if (!r.loose.length) return r.loose_all ? '<p class="muted small">Every repair bill in ' + esc(r.year) + ' is on a job. ' + r.loose_all + ' from other years are not.</p>' : '';
  const total = r.loose.reduce((a, e) => a + e.amount_p, 0), cats = Object.fromEntries(r.treats);
  return '<div class="card"><div class="row between"><h3>Repair bills not on a job (' + r.loose.length + ')</h3><span class="muted">' + pounds(total) + ' in ' + esc(r.year) + '</span></div>' +
    '<p class="muted small">These are set to a repair category in Money in and out, so they already count above and on the tax return. Put each on a job to keep the history of the work together.</p>' +
    '<table class="grid" style="table-layout:auto;width:100%"><thead><tr><th>Date</th><th>Property</th><th>Paid to</th><th>Description</th><th>Category</th><th class="num">Amount</th><th></th></tr></thead><tbody>' +
    r.loose.map(e => '<tr><td>' + ukDate(e.date) + '</td><td>' + esc(e.property) + '</td><td>' + esc(e.payee || '') + '</td><td class="small">' + esc(e.description || '') +
      (e.basis ? ' ' + pill(e.basis, 'warn') : '') + '</td><td class="small">' + esc(cats[e.cat] || e.cat) + '</td><td class="num">' + pounds(e.amount_p) + '</td><td style="white-space:nowrap;overflow:visible;max-width:none;width:1%">' +
      (isAdmin() ? '<button data-lnew="' + e.id + '">Make a job</button> <button data-lput="' + e.id + '">Add to a job</button>' : '') + '</td></tr>').join('') +
    '</tbody></table></div>';
}

async function looseNewJob(e) {
  const v = await ask('Make a repair job from this bill', ukDate(e.date) + ' · ' + esc(e.payee || '') + ' · ' + pounds(e.amount_p) +
    '. The job is recorded as done on the bill\'s date, with the bill on it. The bill itself is not changed.', [
    { name: 'title', label: 'Job', value: e.description || '', required: true }, { name: 'reason', label: 'Reason (kept in the History of changes)' }], 'Make the job');
  if (!v) return;
  try { await api('POST', 'repairs', { action: 'job_from_bill', entry: e.id, title: v.title, reason: v.reason }); toast('Job made. It can be put back from the History of changes.'); render(); }
  catch (x) { toast(x.message, true); }
}

async function looseOnJob(e, jobs) {
  const mine = jobs.filter(j => j.property_id === e.property_id);
  if (!mine.length) { toast('There are no jobs for ' + e.property + ' yet. Use Make a job instead.', true); return; }
  const v = await ask('Add this bill to a repair job', ukDate(e.date) + ' · ' + esc(e.payee || '') + ' · ' + pounds(e.amount_p) + '. Only the link changes.', [
    { name: 'job', label: 'Job', type: 'select', opts: mine.map(j => [j.id, j.title + ' (' + ukDate(j.reported) + ')']) },
    { name: 'reason', label: 'Reason (kept in the History of changes)' }], 'Add');
  if (!v) return;
  try { await api('POST', 'repairs', { action: 'link_bill', entry: e.id, job: v.job, reason: v.reason }); toast('Added. It can be put back from the History of changes.'); render(); }
  catch (x) { toast(x.message, true); }
}

async function billDialog(j) {
  const v = await ask('Record a bill: ' + j.title, 'It goes into Money in and out as ' + esc(j.treat_label) + ', for ' + esc(j.property) + ', marked with this job.', [
    { name: 'date', label: 'Date paid (dd/mm/yyyy)', value: today06(), required: true }, { name: 'amount', label: 'Amount (£)', required: true },
    { name: 'payee', label: 'Paid to', value: j.contractor || '' }, { name: 'description', label: 'Description', value: 'Repair: ' + j.title },
    { name: 'mark_done', label: 'Mark the job as done', type: 'select', opts: [['no', 'No, more to come'], ['yes', 'Yes, on this date']], value: j.status === 'Done' ? 'no' : 'yes' }], 'Record');
  if (!v) return;
  try {
    await api('POST', 'repairs', Object.assign({ action: 'bill', id: j.id }, v, { mark_done: v.mark_done === 'yes' }));
    toast('Bill recorded. It can be put back from the History of changes.'); render();
  } catch (x) { toast(x.message, true); }
}

/* ---------------------------------------------------------------- Letting agent statements */
SCREEN_FN.agents = async main => {
  await loadP();
  const a = await api('GET', 'agents');
  const props = a.properties.map(p => [p.id, p.name]);
  main.innerHTML = '<div class="row between"><h1>Letting agent statements</h1>' +
    (isAdmin() && props.length ? '<div class="row"><label class="button">Read statement PDFs…<input type="file" id="aPdf" accept=".pdf,application/pdf" multiple hidden></label>' +
      ' <button class="primary" id="aAdd">Add a statement</button></div>' : '') + '</div>' +
    (isAdmin() && props.length ? '<p class="small muted">Read statement PDFs: choose one or more statements saved on this PC. What is read goes to ' +
      '<b>Bring in records</b>, where you tick each line and bring it in with a reason; a statement already here shows as "Already in the program".</p>' : '') +
    '<p class="muted">Type each statement\'s opening and closing balance as printed, then its lines (rent collected, the agent\'s fees, repairs it paid, the money paid on to you). ' +
    'The lines go into Money in and out, so the rent and costs reach the tax summary once. The check: opening balance + money in − money out = the printed closing balance. ' +
    'A difference is shown, never adjusted.</p>' +
    (props.length ? '' : '<p class="pill warn">Add a property first.</p>') +
    grid('stGrid', [
      { key: 'property', label: 'Property', width: 120 },
      { key: 'agent', label: 'Agent', width: 140, edit: true }, { key: 'statement_no', label: 'No.', width: 70, edit: true },
      { key: 'statement_date', label: 'Date', width: 100, edit: true, render: s => ukDate(s.statement_date) },
      { key: 'period', label: 'Period', width: 170, render: s => s.period_start || s.period_end ? ukDate(s.period_start) + ' to ' + ukDate(s.period_end) : '' },
      { key: 'opening', label: 'Opening', width: 100, edit: true, num: true, raw: s => poundsRaw(s.opening_p), render: s => sPounds(s.opening_p) },
      { key: 'in', label: 'Money in', width: 100, num: true, render: s => pounds(s.in_p) },
      { key: 'out', label: 'Money out', width: 100, num: true, render: s => pounds(s.out_p) },
      { key: 'computed', label: 'Lines give', width: 100, num: true, render: s => sPounds(s.computed_p) },
      { key: 'closing', label: 'Printed closing', width: 115, edit: true, num: true, raw: s => poundsRaw(s.closing_p), render: s => s.closing_p == null ? pill('not typed', 'warn') : sPounds(s.closing_p) },
      { key: 'check', label: 'Check', width: 190, render: s => pill(stateLabel[s.state][0], stateLabel[s.state][1]) + (s.diff_p ? ' ' + esc((s.diff_p > 0 ? '+' : '') + sPounds(s.diff_p)) : '') +
          (s.gap ? ' ' + pill('statement missing?', 'warn') : '') + (s.duplicates ? ' ' + pill('look-alikes', 'warn') : '') },
      { key: 'fee', label: 'Fee check', width: 150, render: s => !s.fee ? '<span class="muted small">no agreed fee typed</span>' : s.fee.diff_p === 0 ? pill('as agreed', 'ok') : pill((s.fee.diff_p > 0 ? 'charged ' : 'under ') + pounds(Math.abs(s.fee.diff_p)) + (s.fee.diff_p > 0 ? ' more' : ''), 'warn') },
      { key: 'x', label: '', width: 170, render: s => '<button data-open="' + s.id + '">Open</button>' + (isAdmin() ? ' <button data-sarch="' + s.id + '">Archive</button>' : '') }],
      a.statements, isAdmin() ? editRec('agent_statement', { opening: 'opening_p', closing: 'closing_p' }) : null);
  setTimeout(() => {
    $$('[data-sarch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('agent_statement', +b.dataset.sarch, 'this statement (its lines stay in Money in and out)')) render(); }; });
    $$('[data-open]', main).forEach(b => { b.onclick = () => statementDialog(+b.dataset.open); });
  }, 0);
  const ap = $('#aPdf');
  if (ap) ap.onchange = async () => {
    const files = Array.from(ap.files || []);
    if (!files.length) return;
    const send = [];
    try { for (let i = 0; i < files.length; i++) send.push({ field: 'file' + i, filename: files[i].name, b64: await fileToB64(files[i]) }); }
    catch (x) { toast(x.message, true); return; }
    try {
      const r = await api('POST', 'statementpdfs', { action: 'read' }, send);
      toast(r.read + ' statement' + (r.read === 1 ? '' : 's') + ' read' + (r.left.length ? '; ' + r.left.length + ' could not be used (listed on the file)' : '') + '. Tick what is right and bring it in.');
      IN.sha = r.sha; IN.ticked = new Set(); IN.check = ''; IN.show = 'waiting';
      S.screen = 'intake'; render();
    } catch (x) { toast(x.message, true); }
  };
  const aa = $('#aAdd');
  if (aa) aa.onclick = async () => {
    const last = a.statements[0] || {};
    const v = await ask('Add a letting agent statement', 'The balances exactly as printed (a balance the agent is owed is negative). The agreed fee lets the program check the fee charged.', [
      { name: 'property_id', label: 'Property', type: 'select', opts: props, value: last.property_id }, { name: 'agent', label: 'Letting agent', value: last.agent || '', required: true },
      { name: 'statement_no', label: 'Statement number' }, { name: 'statement_date', label: 'Statement date (dd/mm/yyyy)', required: true },
      { name: 'period_start', label: 'Period from (dd/mm/yyyy)' }, { name: 'period_end', label: 'Period to (dd/mm/yyyy)' },
      { name: 'opening_p', label: 'Opening balance (£)', value: last.closing_p != null ? poundsRaw(last.closing_p) : '0.00', required: true },
      { name: 'closing_p', label: 'Closing balance as printed (£)' },
      { name: 'fee_pct', label: 'Agreed fee, % of rent (e.g. 12)', value: last.fee_pct || '' }, { name: 'fee_vat_pct', label: 'VAT on the fee % (e.g. 20; empty if none)', value: last.fee_vat_pct || '' }], 'Add');
    if (!v) return;
    try { const res = await rec('add', 'agent_statement', v); toast('Added. Now type its lines.'); await render(); statementDialog(res.id); } catch (x) { toast(x.message, true); }
  };
};

async function statementDialog(id) {
  let a;
  try { a = await api('GET', 'agents?id=' + id); } catch (x) { toast(x.message, true); return; }
  const r = a.open, st = r.statement, md = $('#modal');
  const cats = a.categories.map(c => [c.code, c.label]);
  const catLabel = code => (a.categories.find(c => c.code === code) || { label: code }).label;
  const row = (k, v, b) => '<tr><td>' + k + '</td><td class="num">' + (b ? '<b>' + v + '</b>' : v) + '</td></tr>';
  md.innerHTML = '<div class="card form" role="dialog" aria-modal="true" style="width:min(1000px,94vw);max-height:92vh;overflow:auto"><h2>' + esc(st.agent) + ' · statement ' + esc(st.statement_no || '') + ' of ' + ukDate(st.statement_date) + '</h2>' +
    '<div class="row" style="align-items:flex-start;gap:24px"><table class="grid" style="width:auto">' +
    row('Opening balance', sPounds(r.opening_p)) + row('+ money in', pounds(r.in_p)) + row('− money out', pounds(r.out_p)) +
    row('= the lines give', sPounds(r.computed_p), true) + row('Closing balance printed', r.printed_p == null ? pill('not typed', 'warn') : sPounds(r.printed_p)) +
    row('Difference', r.diff_p == null ? '' : sPounds(r.diff_p), true) + '</table><div style="flex:1">' +
    '<p>' + pill(stateLabel[r.state][0], stateLabel[r.state][1]) + ' ' + esc(r.why) + '</p>' +
    (r.gap ? '<p>' + pill('statement missing?', 'warn') + ' ' + esc(r.gap.note) + '</p>' : '') +
    (r.fee ? '<p><b>Fee check:</b> ' + esc(r.fee.note) + '. ' + (r.fee.diff_p === 0 ? pill('as agreed', 'ok') : pill('difference ' + pounds(r.fee.diff_p), 'warn') + ' <span class="small muted">Other fees (tenant finding, inventories) are in the same category, so a difference may be explained.</span>') + '</p>' : '<p class="muted small">No agreed fee typed on the statement, so the fee is not checked.</p>') +
    '</div></div>' +
    '<h3>Lines</h3><table class="grid"><colgroup><col style="width:95px"><col style="width:250px"><col><col style="width:95px"><col style="width:95px"><col style="width:110px"></colgroup><thead><tr><th>Date</th><th>Category</th><th>Description</th><th class="num">In</th><th class="num">Out</th><th></th></tr></thead><tbody>' +
    (r.lines.length ? r.lines.map(e => '<tr><td>' + ukDate(e.date) + '</td><td>' + esc(catLabel(e.cat)) + '</td><td class="small">' + esc(e.description || '') +
      (e.look_alikes.length ? ' ' + pill('may be recorded twice: ' + e.look_alikes.map(l => ukDate(l.date) + ' ' + pounds(l.amount_p)).join(', '), 'warn') : '') + '</td>' +
      '<td class="num">' + (e.effect_p > 0 ? pounds(e.effect_p) : '') + '</td><td class="num">' + (e.effect_p < 0 ? pounds(-e.effect_p) : '') + '</td>' +
      '<td>' + (isAdmin() ? '<button data-un="' + e.id + '" title="Take it off this statement; it stays in Money in and out">Take off</button>' : '') + '</td></tr>').join('')
      : '<tr><td colspan="6" class="muted">No lines yet.</td></tr>') + '</tbody></table>' +
    (isAdmin() ? '<h3>Add a line</h3><div class="row lnrow" style="flex-wrap:wrap;align-items:flex-end;gap:8px">' +
      '<label>Date<input name="date" value="' + ukDate(st.period_end || st.statement_date) + '" style="width:110px"></label>' +
      '<label>Category<select name="cat">' + cats.map(c => '<option value="' + esc(c[0]) + '">' + esc(c[1]) + '</option>').join('') + '</select></label>' +
      '<label>Amount (£)<input name="amount_p" style="width:100px"></label>' +
      '<label>Description<input name="description" style="width:220px"></label>' +
      '<button class="primary" id="lnAdd">Add the line</button></div><p class="muted small" id="lnMsg">Amounts are typed as printed, without a minus sign: the category says whether it is money in or out.</p>' +
      (a.candidates.length ? '<h3>Already in Money in and out</h3><p class="muted small">Entries for this property in the statement\'s period that are not on any statement. Tick the ones that are lines of this statement.</p>' +
        '<table class="grid"><colgroup><col style="width:36px"><col style="width:95px"><col style="width:250px"><col><col style="width:95px"></colgroup><tbody>' + a.candidates.map(e => '<tr><td><input type="checkbox" data-cand="' + e.id + '" style="width:auto"></td><td>' + ukDate(e.date) + '</td><td>' + esc(catLabel(e.cat)) +
          '</td><td class="small">' + esc(e.description || '') + '</td><td class="num">' + pounds(e.amount_p) + '</td></tr>').join('') + '</tbody></table>' +
        '<div class="row"><button id="lnLink">Put the ticked entries on this statement</button></div>' : '') : '') +
    '<div class="row"><button id="stClose">Close</button></div></div>';
  md.hidden = false;
  const again = async () => { await render(); statementDialog(id); };
  $('#stClose').onclick = () => { closeModal(); render(); };
  $$('[data-un]', md).forEach(b => {
    b.onclick = async () => {
      try { await api('POST', 'agents', { action: 'unlink', id, entry: +b.dataset.un }); toast('Taken off the statement. It is still in Money in and out.'); again(); } catch (x) { toast(x.message, true); }
    };
  });
  const add = $('#lnAdd');
  if (add) add.onclick = async () => {
    const val = n => $('[name="' + n + '"]', md).value;
    try {
      await api('POST', 'agents', { action: 'line', id, values: { date: val('date'), cat: val('cat'), amount_p: val('amount_p'), description: val('description') } });
      toast('Line added. It can be put back from the History of changes.'); again();
    } catch (x) { $('#lnMsg').textContent = x.message; }
  };
  const ln = $('#lnLink');
  if (ln) ln.onclick = async () => {
    const ids = $$('[data-cand]', md).filter(c => c.checked).map(c => +c.dataset.cand);
    if (!ids.length) { toast('Tick the entries first.', true); return; }
    try { const res = await api('POST', 'agents', { action: 'link', id, entries: ids }); toast(res.id + ' put on the statement.'); again(); } catch (x) { toast(x.message, true); }
  };
}
