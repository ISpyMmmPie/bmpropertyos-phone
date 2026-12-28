/* BMPropertyOS 0.80.0: the balancer on Compare with the accountants (bmpos/balancer.py). For one line that differs, tick the
   records that make up the difference, or type an item, and watch what is left come down to nothing. Saved with a note.
   It is a working paper: no record, tax figure or accountants' figure is changed. */
'use strict';

/* 0.81.0: the return shown beside Match off. The PDF is held in this window's memory only (CMP.pdf), for the owner and year
   it was read for; it goes when the program closes, on signing out, or with Put it away. */
function balKeep(b64, r, d) {
  const pages = {};
  ((r && r.lines) || []).forEach(l => { if (l.page) pages[l.key] = l.page; });
  CMP.pdf = { b64, pages, person: d.person_id, year: (r && r.tax_year) || d.year || d.tax_year };
}
const balHeld = v => CMP.pdf && CMP.pdf.person === v.person_id && CMP.pdf.year === v.tax_year ? CMP.pdf : null;

async function balReturn(v, say) {
  const box = $('#balPdf'), card = $('#modal .card'), pdf = balHeld(v);
  card.classList.toggle('balwide', !!pdf);
  if (!pdf) {
    box.innerHTML = '<div class="row"><label class="filebtn">Show the return beside this <input type="file" id="balFile" accept="application/pdf,.pdf"></label></div>' +
      '<p class="small muted">The PDF is only shown, not saved.</p>';
    $('#balFile').onchange = async () => {
      const f = $('#balFile').files[0];
      if (!f) return;
      if (f.size > 20 * 1024 * 1024) return say('That PDF is over 20 MB.');
      const b64 = await fileToB64(f);
      let r = null;
      try { r = await api('POST', 'returnpdf', { action: 'read', person_id: v.person_id, tax_year: v.tax_year }, [{ field: 'file0', filename: 'return.pdf', b64 }]); } catch (x) { /* it can still be looked at */ }
      if (!$('#balPdf')) return;
      balKeep(b64, r, v);
      const other = r && r.tax_year && r.tax_year !== v.tax_year;
      if (other) CMP.pdf.year = v.tax_year;
      say(other ? 'This return is for ' + r.tax_year + ', not ' + v.tax_year + '.' : r && r.name_found === false ? v.person + '\'s name was not found in this PDF. Check it is their return.' : '');
      balReturn(v, say);
    };
    return;
  }
  const at = pdf.pages[v.line_key];
  box.innerHTML = '<div class="row between"><b>The return</b><span class="row balnav"><button id="balPrev" aria-label="Page before">‹</button><span id="balPage" role="status"></span><button id="balNext" aria-label="Next page">›</button>' +
    '<button id="balOut" aria-label="Smaller">−</button><button id="balIn" aria-label="Bigger">+</button><button id="balAway" title="Stop holding this PDF">Put it away</button></span></div>' +
    (at ? '<p class="small muted">Opened at page ' + at + ', where this line was read.</p>' : '') + '<div id="balSheet" tabindex="0" aria-label="Page of the return"><canvas></canvas></div>';
  $('#balAway').onclick = () => { CMP.pdf = null; balReturn(v, say); };
  let doc;
  try {
    const lib = await pdfLib();
    doc = await lib.getDocument({ data: b64bytes(pdf.b64), isEvalSupported: false, useSystemFonts: true }).promise;
  } catch (x) {
    if ($('#balSheet')) $('#balSheet').innerHTML = '<p class="bad">' + (x && x.name === 'PasswordException' ? 'This PDF needs a password to open. Save a copy without one.' : 'This PDF could not be shown.') + '</p>';
    return;
  }
  const sheet = $('#balSheet');
  if (!sheet || !box.isConnected) { doc.destroy(); return; }
  let n = Math.min(at || 1, doc.numPages), zoom = 1, turn = 0, task = null;
  const draw = async () => {
    const mine = ++turn;
    if (task) task.cancel();
    $('#balPage').textContent = 'Page ' + n + ' of ' + doc.numPages;
    $('#balPrev').disabled = n === 1; $('#balNext').disabled = n === doc.numPages;
    const page = await doc.getPage(n);
    if (mine !== turn || !sheet.isConnected) return;
    const dpr = window.devicePixelRatio || 1, base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.max(280, sheet.clientWidth - 20) / base.width * zoom * dpr }), c = document.createElement('canvas');
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); c.style.width = Math.floor(vp.width / dpr) + 'px'; c.dataset.page = n;
    task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
    try { await task.promise; } catch (x) { return; }               // another page was asked for first
    if (mine === turn && sheet.isConnected) sheet.replaceChildren(c);
  };
  const go = k => { n = Math.max(1, Math.min(doc.numPages, n + k)); sheet.scrollTop = 0; draw(); };
  const size = k => { zoom = Math.max(0.5, Math.min(3, zoom + k)); draw(); };
  $('#balPrev').onclick = () => go(-1); $('#balNext').onclick = () => go(1);
  $('#balOut').onclick = () => size(-0.25); $('#balIn').onclick = () => size(0.25);
  await draw();
}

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
  m.innerHTML = '<div class="card form tlwide" role="dialog" aria-modal="true" aria-labelledby="balT"><div class="balcols"><div class="balwork">' +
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
    '<p class="muted" id="balMsg" role="alert"></p><div class="row"><button class="primary" id="balSave">Save</button><button id="balNo">Cancel</button></div></div><div id="balPdf" class="noprint"></div></div></div>';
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
  balReturn(v, say);
  $('#balNo').focus();
}
