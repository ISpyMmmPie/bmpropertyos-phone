/* BMPropertyOS 0.80.0: the balancer on Compare with the accountants (bmpos/balancer.py). For one line that differs, tick the
   records that make up the difference, or type an item, and watch what is left come down to nothing. Saved with a note.
   It is a working paper: no record, tax figure or accountants' figure is changed. */
'use strict';

const balSigned = p => (p > 0 ? '+' : '') + cmpMoney(p);
const balFollows = l => l.reasons.some(x => x.code === 'FOLLOWS' && x.sure === 'Fits exactly');

function balPill(l) {
  const b = l.balance;
  if (!b || (l.status !== 'Differs' && b.done)) return '';
  return '<div>' + (b.done ? pill('Matched off', 'ok') : pill(cmpMoney(Math.abs(b.left_p)) + ' left to explain', 'warn')) + '</div>';
}

/* what is saved for a line, under its likely reason, and the button (not on the phone, which only shows it) */
function balText(l) {
  const b = l.balance;
  let h = '';
  if (b) {
    h += '<div class="balsaved"><b>You matched off:</b> ' + b.items.map(i => {
      const at = i.ref.indexOf(':');
      const name = i.ref && typeof PHONE === 'undefined' ? recLink(i.ref.slice(0, at), i.ref.slice(at + 1), i.words) : esc(i.words);
      return name + ' ' + (i.state === 'gone' ? '<span class="muted">(no longer part of this difference)</span>' : '(' + esc(balSigned(i.amount_p)) + (i.state === 'changed' ? ', was ' + esc(balSigned(i.was_p)) : '') + ')');
    }).join('; ') + '.</div>';
  }
  if (l.notes) h += '<div><b>Your note:</b> ' + esc(l.notes) + '</div>';
  if (isAdmin() && typeof PHONE === 'undefined' && (b || (l.status === 'Differs' && !balFollows(l)))) {
    h += '<button class="small noprint" data-bal="' + esc(l.key) + '" aria-label="Match off: ' + esc(l.label) + '">' + (b ? 'Change what is matched off' : 'Match off') + '</button>';
  }
  return h;
}

function balWire(main, d) {
  $$('[data-bal]', main).forEach(b => { b.onclick = async () => {
    const dirty = $$('.cmpIn', main).some(i => i.value.trim() !== i.dataset.was);
    if (dirty) return toast('Save the accountants\' figures you have typed first.', true);
    try { balOpen(await api('GET', 'balancer?person=' + d.person_id + '&year=' + encodeURIComponent(d.year) + '&line=' + encodeURIComponent(b.dataset.bal))); } catch (x) { toast(x.message, true); }
  }; });
}

function balOpen(v) {
  const m = $('#modal'), back = document.activeElement;
  const by = {}; v.records.forEach(r => { by[r.ref] = r; });
  const saved = v.balance.items;
  const ticks = new Set(saved.filter(i => i.ref && i.state !== 'gone').map(i => i.ref));
  const typed = saved.filter(i => !i.ref).map(i => ({ words: i.words, p: i.amount_p }));
  const gone = saved.filter(i => i.state === 'gone');
  const hints = v.records.filter(r => r.hint);
  const start = JSON.stringify([[...ticks].sort(), typed, v.note]);
  const what = v.kind === 'income' ? 'income' : 'costs';
  const list = (side, title, help) => {
    const rs = v.records.filter(r => r.side === side);
    return '<h3>' + esc(title) + '</h3><p class="small muted">' + esc(help) + '</p>' + (rs.length ? '<div class="ballist"><table class="grid"><thead><tr><th style="width:52px">Tick</th><th style="width:100px">Date</th><th>What</th><th class="num" style="width:120px">Counts as</th></tr></thead><tbody>' +
      rs.map(r => '<tr data-find="' + esc((r.words + ' ' + ukDate(r.date) + ' ' + cmpIn(Math.abs(r.amount_p)) + ' ' + r.where).toLowerCase()) + '"><td><input type="checkbox" class="balTick" data-ref="' + esc(r.ref) + '" aria-label="' + esc(r.words + ', ' + cmpMoney(Math.abs(r.amount_p))) + '"></td><td>' + esc(ukDate(r.date)) + '</td>' +
        '<td>' + esc(r.words) + (r.hint ? ' ' + pill('Suggested', 'ok') : '') + (r.where ? '<div class="small muted">' + esc(r.where.replace('which the program has in', 'The program has it in').replace('which the program left out', 'The program left it out').replace('which the program did not count', 'The program did not count it').replace(/^on your/, 'On your')) + '</div>' : '') + '</td><td class="num">' + esc(balSigned(r.amount_p)) + '</td></tr>').join('') +
      '</tbody></table></div>' : '<p class="small">Nothing here.</p>');
  };
  m.innerHTML = '<div class="card form tlwide" role="dialog" aria-modal="true" aria-labelledby="balT" style="max-width:980px;width:92vw">' +
    '<h2 id="balT">Match off: ' + esc((v.box ? 'box ' + v.box + ', ' : '') + v.label) + '</h2>' +
    '<p>' + esc(v.person) + ', ' + esc(v.tax_year) + '. The accountants have ' + esc(pounds(v.accountant_p)) + ' and the program has ' + esc(pounds(v.app_p)) + '. ' +
    'Tick or type what makes up the difference. This is your working paper only: it changes no record and no tax figure.</p>' +
    '<div class="balbar" role="status"><div><span>Difference</span><b>' + esc(balSigned(v.difference_p)) + '</b></div><div><span>Explained so far</span><b id="balGot"></b></div><div id="balLeftBox"><span>Left to explain</span><b id="balLeft"></b></div></div>' +
    (gone.length ? '<div class="gnote warnnote">No longer part of this difference, so it will be taken off when you save: ' + gone.map(i => esc(i.words)).join('; ') + '.</div>' : '') +
    (v.records.length ? '<div class="row">' + (hints.length ? '<button id="balHint">Tick the ' + hints.length + ' suggested</button>' : '') + '<input id="balFind" placeholder="Search these records: name, date or amount" aria-label="Search these records"></div>' +
      list('in', 'In the program\'s figure', 'Tick what the accountants left out. Each one brings the difference down.') +
      list('out', 'Not in the program\'s figure for this line', 'Tick what the accountants included: another box, just outside the tax year, or a bank line not recorded yet.')
      : '<p class="small muted">No single records add up to this line, so type the items below.</p>') +
    '<h3>Something else</h3><p class="small muted">For an item with no record, or where the accountants used a different amount.</p><div id="balTyped"></div>' +
    '<div class="row balnew"><input id="balWords" maxlength="200" placeholder="What it is" aria-label="What it is"><input id="balAmt" inputmode="decimal" placeholder="Amount" aria-label="Amount in pounds" style="width:110px">' +
    '<select id="balSide" aria-label="Which way"><option value="1">Accountants have more ' + what + '</option><option value="-1">Accountants have less ' + what + '</option></select><button id="balAdd">Add</button><button id="balRest">Use what is left</button></div>' +
    '<label>Note (for example what the accountants said)<input id="balNote" maxlength="500" value="' + esc(v.note) + '"></label>' +
    '<p class="muted" id="balMsg" role="alert"></p><div class="row"><button class="primary" id="balSave">Save</button><button id="balNo">Cancel</button></div></div>';
  if (v.kind !== 'income' && v.kind !== 'expense' && v.kind !== 'finance' && v.kind !== 'allowance') {
    $('#balSide').options[0].textContent = 'Accountants\' figure is higher'; $('#balSide').options[1].textContent = 'Accountants\' figure is lower';
  }
  m.hidden = false;
  const left = () => v.difference_p - [...ticks].reduce((t, r) => t + by[r].amount_p, 0) - typed.reduce((t, i) => t + i.p, 0);
  const draw = () => {
    const l = left(), done = Math.abs(l) < v.balance.tolerance_p;
    $('#balGot').textContent = balSigned(v.difference_p - l);
    $('#balLeft').textContent = l === 0 ? '£0.00, all explained' : balSigned(l) + (done ? ', rounding only' : '');
    $('#balLeftBox').className = done ? 'done' : '';
    $$('.balTick', m).forEach(t => { t.checked = ticks.has(t.dataset.ref); });
    $('#balTyped').innerHTML = typed.map((i, n) => '<div class="row between baltyped"><span>' + esc(i.words) + '</span><span><b>' + esc(balSigned(i.p)) + '</b> <button data-baldel="' + n + '" aria-label="Take off ' + esc(i.words) + '">Take off</button></span></div>').join('');
    $$('[data-baldel]', m).forEach(b => { b.onclick = () => { typed.splice(+b.dataset.baldel, 1); draw(); }; });
    $('#balRest').disabled = l === 0;
  };
  const close = () => { m.hidden = true; m.innerHTML = ''; m.onkeydown = null; if (back && back.isConnected) back.focus(); };
  const pence = s => { const t = s.replace(/[£,\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(parseFloat(t) * 100) : 0; };
  const say = t => { $('#balMsg').textContent = t; };
  const addTyped = () => {
    const w = $('#balWords').value.trim(), p = pence($('#balAmt').value);
    if (!w || !p) { say('Type what it is and an amount such as 45.00, then press Add.'); return false; }
    typed.push({ words: w, p: p * +$('#balSide').value });
    $('#balWords').value = $('#balAmt').value = ''; say(''); draw();
    return true;
  };
  $$('.balTick', m).forEach(t => { t.onchange = () => { if (t.checked) ticks.add(t.dataset.ref); else ticks.delete(t.dataset.ref); draw(); }; });
  if ($('#balHint')) $('#balHint').onclick = () => { hints.forEach(r => ticks.add(r.ref)); draw(); };
  if ($('#balFind')) $('#balFind').oninput = () => {
    const ws = $('#balFind').value.toLowerCase().replace(/[£,]/g, '').split(/\s+/).filter(Boolean);
    $$('[data-find]', m).forEach(tr => { tr.hidden = !ws.every(w => tr.dataset.find.includes(w)); });
  };
  $('#balAdd').onclick = addTyped;
  $('#balRest').onclick = () => { const l = left(); $('#balAmt').value = cmpIn(Math.abs(l)); $('#balSide').value = l < 0 ? '-1' : '1'; $('#balWords').focus(); };
  const isDirty = () => JSON.stringify([[...ticks].sort(), typed, $('#balNote').value]) !== start || $('#balWords').value.trim();
  let warned = false;
  const leave = () => { if (isDirty() && !warned) { warned = true; say('Nothing is saved yet. Press Cancel again to leave without saving.'); return; } close(); };
  $('#balNo').onclick = leave;
  $('#balSave').onclick = async () => {
    if (($('#balWords').value.trim() || $('#balAmt').value.trim()) && !addTyped()) return;
    $('#balSave').disabled = true;
    try {
      const r = await api('POST', 'balancer', { person_id: v.person_id, tax_year: v.tax_year, line_key: v.line_key, refs: [...ticks], typed: typed.map(i => ({ words: i.words, amount: (i.p / 100).toFixed(2) })), note: $('#balNote').value });
      close();
      toast(r.balance.done ? 'Saved. This difference is matched off.' : 'Saved. ' + cmpMoney(Math.abs(r.balance.left_p)) + ' is left to explain.');
      render();
    } catch (x) { say(x.message); $('#balSave').disabled = false; }
  };
  m.onkeydown = e => {
    if (e.key === 'Escape') leave();
    if (e.key === 'Enter' && ['balWords', 'balAmt'].includes(e.target.id)) { e.preventDefault(); addTyped(); }
  };
  draw();
  $('#balNo').focus();
}
