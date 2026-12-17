/* BMPropertyOS 0.4.0: Certificates and reminders. Dates and rules come from the engine (bmpos/certs.py); every add,
   change and completion is recorded and can be put back from the History of changes. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'owners') + 1, 0, ['certs', 'Certificates and reminders'], ['import', 'Import money']);

const C = { prop: '' };
const stateText = { overdue: 'Overdue', due_soon: 'Due soon', ok: 'OK', no_date: 'No date' };
const stateCls = { overdue: 'bad', due_soon: 'warn', ok: 'ok', no_date: '' };
const basisPill = b => b === 'known' ? '' : ' ' + pill(b === 'estimated' ? 'estimate' : 'assumed', 'warn');
const stageText = s => s === -1 ? 'overdue' : s + '-day reminder';

function reminderCard(items, title) {
  if (!items.length) return '';
  return '<div class="card warnbox"><h3>' + esc(title) + '</h3>' + items.map(r =>
    '<p class="row between"><span><b>' + esc(r.title) + '</b> · ' + esc(r.property) + ' · due ' + ukDate(r.due) + ' ' + pill(r.left_text, r.left < 0 ? 'bad' : 'warn') + basisPill(r.basis) + '</span>' +
    '<span>' + (isAdmin() ? '<button data-cdone="' + r.id + '">Record it done</button> <button data-cdis="' + r.id + '" data-due="' + esc(r.due) + '" data-stage="' + r.stage + '" title="Hide the ' + esc(stageText(r.stage)) + '; the next one still shows">Put aside</button>' : '') + '</span></p>').join('') + '</div>';
}

async function certDone(it, cats) {
  const fixed = it.rule === 'fixed';
  const kind = (C.kinds || []).find(k => k.code === it.kind) || {};
  const v = await ask('Record "' + it.title + '" done', (fixed ? 'Type the new due date (renewal or expiry).' : 'The next due date is worked out from the rule' +
      (it.rule === 'gas_36a' ? ' (a gas check in the 2 months before the due date keeps the anniversary)' : '') + '.') +
      ' A cost, if entered, is recorded in Money in and out as well.', [
    { name: 'done', label: 'Done on (dd/mm/yyyy)', value: ukDate(new Date().toISOString().slice(0, 10)), required: true },
    { name: 'basis', label: 'That date is', type: 'select', opts: [['known', 'Known (from the certificate)'], ['estimated', 'Estimated'], ['assumed', 'Assumed']] }]
    .concat(fixed ? [{ name: 'new_due', label: 'New due date (dd/mm/yyyy)', required: true }] : [])
    .concat([{ name: 'cost', label: 'Cost (£, optional)' }, { name: 'cost_cat', label: 'Cost category', type: 'select', opts: cats, value: kind.cost_cat },
      { name: 'payee', label: 'Paid to (optional)' }, { name: 'notes', label: 'Notes (certificate number, who did it)' }]), 'Record');
  if (!v) return false;
  try { await api('POST', 'certs', Object.assign({ action: 'done', id: it.id }, v)); toast('Recorded. It can be put back from the History of changes.'); return true; } catch (x) { toast(x.message, true); return false; }
}

function wireReminders(main, items, cats) {
  $$('[data-cdone]', main).forEach(b => { b.onclick = async () => { if (await certDone(items.find(i => i.id === +b.dataset.cdone), cats)) render(); }; });
  $$('[data-cdis]', main).forEach(b => {
    b.onclick = async () => {
      try { await api('POST', 'certs', { action: 'dismiss', id: +b.dataset.cdis, due: b.dataset.due, stage: +b.dataset.stage }); toast('Put aside. The next reminder for it will still show.'); render(); } catch (x) { toast(x.message, true); }
    };
  });
}

/* ---------------------------------------------------------------- Home: reminders at the top */
const homeBefore = SCREEN_FN.home;
SCREEN_FN.home = async main => {
  await homeBefore(main);
  let c;
  try { c = await api('GET', 'certs'); } catch (x) { return; }
  C.kinds = c.kinds;
  const live = c.items.filter(i => i.stage !== null).sort((a, b) => a.left - b.left);
  const cats = c.categories.map(x => [x.code, x.label]);
  const lets = P.data && P.data.properties ? P.data.properties.filter(p => p.status === 'Let' && !c.items.some(i => i.property_id === p.id)) : [];
  let h = reminderCard(live, 'Certificates and dates needing attention');
  if (lets.length) h += '<div class="card"><p>No certificates recorded yet for <b>' + esc(lets.map(p => p.ref || p.address).join(', ')) + '</b>. <a data-go="certs">Set up the usual list</a> on Certificates and reminders.</p></div>';
  if (!h) return;
  const div = document.createElement('div');
  div.innerHTML = h;
  const head = $('h1', main) ? $('h1', main).closest('.row') || $('h1', main) : null;
  if (head && head.nextSibling) main.insertBefore(div, head.nextSibling); else main.prepend(div);
  $$('[data-go]', div).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  wireReminders(div, live, cats);
};

/* ---------------------------------------------------------------- Certificates and reminders */
SCREEN_FN.certs = async main => {
  const c = await api('GET', 'certs' + (C.prop ? '?property=' + C.prop : ''));
  C.kinds = c.kinds;
  const props = c.properties.map(p => [p.id, p.name]);
  const cats = c.categories.map(x => [x.code, x.label]);
  const kinds = c.kinds.map(k => [k.code, k.label]);
  const live = c.items.filter(i => i.stage !== null).sort((a, b) => a.left - b.left);
  main.innerHTML = '<div class="row between"><h1>Certificates and reminders</h1><div class="row">' +
    '<label class="row inline">Property <select id="cProp" style="width:auto"><option value="">All</option>' + props.map(p => '<option value="' + p[0] + '"' + (String(p[0]) === String(C.prop) ? ' selected' : '') + '>' + esc(p[1]) + '</option>').join('') + '</select></label>' +
    (isAdmin() && props.length ? '<button id="cUsual">Set up the usual list</button><button class="primary" id="cAdd">Add one</button>' : '') +
    '<button id="cCal">Calendar file for Outlook</button></div></div>' +
    '<p class="muted">' + c.counts.overdue + ' overdue · ' + c.counts.due_soon + ' due soon · ' + c.counts.no_date + ' with no date. Click a value to change it. ' +
    'The rules are a summary for England, checked 6 December 2026: they are not legal advice. Open an item\'s "Why" for the source.</p>' +
    (props.length ? '' : '<p class="pill warn">Add a property first.</p>') +
    reminderCard(live, 'Needing attention now') +
    grid('certGrid', [
      { key: 'state', label: 'Status', width: 100, render: r => pill(stateText[r.state], stateCls[r.state]) },
      { key: 'property', label: 'Property', width: 130 },
      { key: 'title', label: 'What', width: 250, edit: true },
      { key: 'last_done', label: 'Last done', width: 110, edit: true, render: r => ukDate(r.last_done) },
      { key: 'due', label: 'Due', width: 110, edit: true, render: r => r.due ? ukDate(r.due) + basisPill(r.basis) : '<span class="muted">' + (r.rule === 'none' ? 'at each tenancy' : 'enter it') + '</span>' },
      { key: 'left_text', label: '', width: 120 },
      { key: 'rule', label: 'Next due date', width: 200, edit: true, opts: c.rules, render: r => esc((c.rules.find(x => x[0] === r.rule) || [0, r.rule])[1]) + (r.months ? ' (' + r.months + ' months)' : '') },
      { key: 'months', label: 'Months', width: 70, edit: true, num: true },
      { key: 'remind', label: 'Remind (days)', width: 110, edit: true },
      { key: 'basis', label: 'Dates are', width: 100, edit: true, opts: [['known', 'Known'], ['estimated', 'Estimated'], ['assumed', 'Assumed']] },
      { key: 'basis_note', label: 'What to confirm', width: 200, edit: true },
      { key: 'provider', label: 'Done by', width: 130, edit: true }, { key: 'reference', label: 'Reference', width: 110, edit: true },
      { key: 'x', label: '', width: 270, render: r => (isAdmin() ? '<button data-done="' + r.id + '">Record done</button> ' : '') + '<button data-why="' + r.id + '">Why / history</button>' + (isAdmin() ? ' <button data-arch="' + r.id + '">Archive</button>' : '') }],
      c.items, isAdmin() ? editRec('cert') : null, r => r.state === 'overdue' ? 'bad' : '');
  $('#cProp').onchange = () => { C.prop = $('#cProp').value; render(); };
  wireReminders(main, live, cats);
  setTimeout(() => {
    $$('[data-done]', main).forEach(b => { b.onclick = async () => { if (await certDone(c.items.find(i => i.id === +b.dataset.done), cats)) render(); }; });
    $$('[data-arch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('cert', +b.dataset.arch, 'this item')) render(); }; });
    $$('[data-why]', main).forEach(b => {
      b.onclick = () => {
        const it = c.items.find(i => i.id === +b.dataset.why);
        const m = $('#modal');
        m.innerHTML = '<div class="card form" role="dialog" aria-modal="true"><h2>' + esc(it.title) + '</h2><p>' + esc(it.why || 'No rule text for this kind.') + '</p>' +
          (it.notes ? '<p><b>Notes:</b> ' + esc(it.notes) + '</p>' : '') + '<h3>Done</h3>' +
          (it.done.length ? '<table class="grid"><tbody>' + it.done.map(x => '<tr><td>' + ukDate(x.done) + basisPill(x.basis) + '</td><td>due was ' + (ukDate(x.due_before) || '-') + ', then ' + (ukDate(x.due_after) || '-') + '</td><td>' + esc(x.notes || '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="muted">Nothing recorded yet.</p>') +
          '<div class="row"><button id="whyOk">Close</button></div></div>';
        m.hidden = false;
        $('#whyOk').onclick = () => { m.hidden = true; m.innerHTML = ''; };
      };
    });
  }, 0);
  const cal = $('#cCal');
  cal.onclick = async () => {
    try {
      const r = await api('POST', 'certs', { action: 'calendar' });
      if (window.bmpos && window.bmpos.openFolder) window.bmpos.openFolder(r.folder);
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.ics], { type: 'text/calendar' })); a.download = 'Property certificates.ics'; a.click(); }
      toast(r.count + ' due dates saved to "' + r.path + '". Double-click it to add them to Outlook or Windows Calendar (doing it again updates them).');
    } catch (x) { toast(x.message, true); }
  };
  const us = $('#cUsual');
  if (us) us.onclick = async () => {
    const v = await ask('Set up the usual list', 'Adds the usual items for a let property in England (gas, EICR, EPC, alarms, deposit, information sheet, Right to Rent, insurance), with no dates yet. Anything already there is not added twice. Archive any that do not apply (for example gas, if there is no gas).', [
      { name: 'property_id', label: 'Property', type: 'select', opts: props, value: C.prop }], 'Add them');
    if (!v) return;
    try { const r = await api('POST', 'certs', { action: 'usual', property_id: v.property_id }); toast(r.id + ' added. Now enter the dates from the certificates.'); render(); } catch (x) { toast(x.message, true); }
  };
  const ad = $('#cAdd');
  if (ad) ad.onclick = async () => {
    const v = await ask('Add a certificate or date', 'Enter when it was last done and the due date is worked out (you can change it), or type the due date.', [
      { name: 'property_id', label: 'Property', type: 'select', opts: props, value: C.prop }, { name: 'kind', label: 'What', type: 'select', opts: kinds },
      { name: 'title', label: 'Name (optional)' }, { name: 'last_done', label: 'Last done (dd/mm/yyyy)' }, { name: 'due', label: 'Due (dd/mm/yyyy, optional)' },
      { name: 'basis', label: 'Dates are', type: 'select', opts: [['known', 'Known'], ['estimated', 'Estimated'], ['assumed', 'Assumed']] },
      { name: 'basis_note', label: 'What to confirm (if not known)' }, { name: 'remind', label: 'Remind (days before)', value: '60,30,7' },
      { name: 'provider', label: 'Done by' }, { name: 'reference', label: 'Reference' }], 'Add');
    if (!v) return;
    try { await api('POST', 'certs', { action: 'add', values: v }); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
};
