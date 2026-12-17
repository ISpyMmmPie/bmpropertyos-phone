/* BMPropertyOS 0.8.0: Bring in records. A records file left in the Updates folder (for example the records found in
   your Google Drive folder) is listed item by item, each with its source document. You tick what to bring in and
   give a reason; the program backs up first and adds nothing you have not ticked (bmpos/intake.py). */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'history'), 0, ['intake', 'Bring in records']);
NAV_GROUPS.find(g => g[0] === 'System')[1].splice(0, 0, 'intake');
NAV_ICON.intake = '⇲';
const IN = { sha: null, show: 'waiting', ticked: new Set(), check: '' };
const IN_STATE = { new: ['New', ''], matches: ['Already in the program', 'ok'], in: ['Brought in', 'ok'], left_out: ['Left out', 'warn'] };

SCREEN_FN.intake = async main => {
  if (IN.sha) return intakeFile(main);
  const d = await api('GET', 'intake');
  main.innerHTML = '<div class="hero"><div><div class="sub">Records found in your own papers</div><h1>Bring in records</h1></div>' +
    '<div class="sub">Updates folder: ' + esc(d.folder || 'not set (Settings)') + '</div></div>' +
    '<p class="muted">A records file lists records found in your documents (for example your Google Drive folder), each with where it came from. ' +
    'Open it, tick what is right and give a reason. A backup is taken first and nothing you have not ticked is added. Everything brought in is in the History of changes and can be put back.</p>' +
    (d.files.length ? d.files.map(f => '<div class="card"><div class="row between"><div><h3>' + esc(f.title || f.file) + '</h3><div class="muted small">' + esc(f.file) +
      (f.made ? ' · made ' + esc(longDate(f.made)) : '') + (f.check ? ' · check code <b>' + esc(f.check) + '</b>' : '') + '</div></div>' +
      (f.state === 'ready' ? '<div class="row">' + pill(f.counts.waiting + ' waiting', f.counts.waiting ? 'warn' : 'ok') + pill(f.counts.brought_in + ' brought in', 'ok') +
        (f.counts.left_out ? pill(f.counts.left_out + ' left out', '') : '') + '<button class="primary" data-open="' + esc(f.sha) + '">Open</button></div>'
        : pill('Cannot be used', 'bad')) + '</div>' + (f.state !== 'ready' ? '<p class="muted">' + esc(f.reason) + '</p>' : '') + '</div>').join('')
      : '<div class="card"><p>No records file in the Updates folder yet.</p></div>');
  $$('[data-open]', main).forEach(b => { b.onclick = () => { IN.sha = b.dataset.open; IN.ticked = new Set(); IN.check = ''; IN.show = 'waiting'; render(); }; });
};

function inItem(x, byKey) {
  const st = IN_STATE[x.state] || ['', ''], can = isAdmin() && (x.state === 'new' || x.state === 'matches') && !x.problems.length;
  const needs = x.needs.filter(k => byKey[k] && byKey[k].state !== 'in');
  return '<tr data-key="' + esc(x.key) + '" class="' + (IN.ticked.has(x.key) ? 'ticked' : '') + '">' +
    '<td style="width:34px">' + (can ? '<input type="checkbox" data-tick="' + esc(x.key) + '"' + (IN.ticked.has(x.key) ? ' checked' : '') + ' aria-label="Tick to bring in">' : '') + '</td>' +
    '<td><div><b>' + esc(x.title) + '</b> <span class="muted small">' + esc(x.kind) + '</span></div>' +
    '<div class="small infields">' + x.fields.map(f => '<span><i>' + esc(f.label) + '</i> ' + esc(f.value) + '</span>').join('') + '</div>' +
    (x.flag ? '<div class="small inflag">⚠ ' + esc(x.flag) + '</div>' : '') +
    (x.note ? '<div class="small muted">' + esc(x.note) + '</div>' : '') +
    (x.state === 'matches' ? '<div class="small">Already in the program as <b>' + esc(x.existing) + '</b>: bringing it in uses that record and changes nothing in it.' +
      (x.differences.length ? ' <span class="inflag">Differences: ' + esc(x.differences.join('; ')) + '</span>' : '') + '</div>' : '') +
    (x.problems.length ? '<div class="small" style="color:var(--bad)">' + esc(x.problems.join(' ')) + '</div>' : '') +
    (needs.length && x.state !== 'in' ? '<div class="small muted">Needs: ' + needs.map(k => esc(byKey[k].title)).join(', ') + ' (ticked with it)</div>' : '') +
    (x.reason ? '<div class="small muted">' + (x.state === 'left_out' ? 'Left out: ' : 'Reason: ') + esc(x.reason) + '</div>' : '') + '</td>' +
    '<td style="width:230px" class="small">' + esc(x.source) + (x.has_link ? '<br><a data-src="' + esc(x.key) + '">Open the document</a>' : '') + '</td>' +
    '<td style="width:170px">' + pill(st[0], st[1]) + (x.state === 'left_out' && isAdmin() ? '<br><a data-again="' + x.intake_id + '">Show it again</a>' : '') + '</td></tr>';
}

async function intakeFile(main) {
  let d;
  try { d = await api('GET', 'intake?sha=' + IN.sha); } catch (x) { IN.sha = null; toast(x.message, true); return render(); }
  const all = d.groups.flatMap(g => g.items), byKey = {}; all.forEach(x => { byKey[x.key] = x; });
  IN.ticked.forEach(k => { if (!byKey[k] || !['new', 'matches'].includes(byKey[k].state)) IN.ticked.delete(k); });
  const keep = x => IN.show === 'all' || (IN.show === 'waiting' ? ['new', 'matches'].includes(x.state) : IN.show === 'in' ? x.state === 'in' : x.state === 'left_out');
  const c = d.counts;
  main.innerHTML = '<p class="noprint"><a id="inBack">← All records files</a></p>' +
    '<div class="hero"><div><div class="sub">Records file · check code ' + esc(d.check) + '</div><h1>' + esc(d.title) + '</h1><div class="sub">' +
    esc(d.file) + (d.made ? ' · made ' + esc(longDate(d.made)) : '') + (d.made_by ? ' by ' + esc(d.made_by) : '') + '</div></div>' +
    '<div class="sub">' + c.waiting + ' waiting · ' + c.brought_in + ' brought in · ' + c.left_out + ' left out' + (c.problems ? ' · ' + c.problems + ' cannot be used' : '') + '</div></div>' +
    (d.notes ? '<div class="card warnbox">' + esc(d.notes).replace(/\n/g, '<br>') + '</div>' : '') +
    '<div class="row" style="margin-bottom:12px">' + [['waiting', 'Waiting'], ['in', 'Brought in'], ['left_out', 'Left out'], ['all', 'All']].map(x =>
      '<button data-show="' + x[0] + '"' + (IN.show === x[0] ? ' class="primary"' : '') + '>' + x[1] + '</button>').join('') +
    '<input id="inSearch" placeholder="Search…" style="max-width:260px"></div>' +
    d.groups.map(g => { const rows = g.items.filter(keep); if (!rows.length) return ''; const open = rows.filter(x => ['new', 'matches'].includes(x.state) && !x.problems.length);
      return '<div class="card ingroup"><div class="row between"><h3>' + esc(g.name) + ' <span class="muted small">' + rows.length + '</span></h3>' +
        (isAdmin() && open.length ? '<a data-tickall="' + esc(g.name) + '">Tick all ' + open.length + ' in this group</a>' : '') + '</div>' +
        '<table class="grid intable"><tbody>' + rows.map(x => inItem(x, byKey)).join('') + '</tbody></table></div>'; }).join('') +
    (d.not_included.length ? '<div class="card"><h3>Not offered, and why</h3>' + d.not_included.map(x => '<p><b>' + esc(x.what) + '</b><br><span class="muted">' + esc(x.why) +
      (x.source ? ' (' + esc(x.source) + ')' : '') + '</span></p>').join('') + '</div>' : '') +
    (isAdmin() ? '<div class="inbar" id="inBar"><span id="inCount"></span><button class="primary" id="inAccept">Bring in ticked…</button><button id="inLeave">Leave out ticked…</button><button id="inClear">Clear ticks</button></div>' : '');
  const count = () => { const n = IN.ticked.size; const el = $('#inCount'); if (el) el.textContent = n + ' ticked'; const bar = $('#inBar'); if (bar) bar.classList.toggle('on', n > 0); };
  const tick = (k, on) => {
    if (on) {
      IN.ticked.add(k);
      const add = key => (byKey[key].needs || []).forEach(n => { if (byKey[n] && ['new', 'matches'].includes(byKey[n].state) && !IN.ticked.has(n)) { IN.ticked.add(n); add(n); } });
      add(k);
    } else {
      IN.ticked.delete(k);
      const drop = key => all.forEach(x => { if (IN.ticked.has(x.key) && x.needs.includes(key)) { IN.ticked.delete(x.key); drop(x.key); } });
      drop(k);
    }
    $$('[data-tick]', main).forEach(b => { b.checked = IN.ticked.has(b.dataset.tick); b.closest('tr').classList.toggle('ticked', b.checked); });
    count();
  };
  $('#inBack').onclick = () => { IN.sha = null; render(); };
  $$('[data-show]', main).forEach(b => { b.onclick = () => { IN.show = b.dataset.show; render(); }; });
  $('#inSearch').oninput = () => { const w = $('#inSearch').value.toLowerCase().split(/\s+/).filter(Boolean); $$('.intable tr', main).forEach(tr => { const t = tr.textContent.toLowerCase(); tr.hidden = !w.every(x => t.includes(x)); }); };
  $$('[data-tick]', main).forEach(b => { b.onchange = () => tick(b.dataset.tick, b.checked); });
  $$('[data-tickall]', main).forEach(a => { a.onclick = () => { const g = d.groups.find(x => x.name === a.dataset.tickall); g.items.filter(keep).forEach(x => { if (['new', 'matches'].includes(x.state) && !x.problems.length) tick(x.key, true); }); }; });
  $$('[data-src]', main).forEach(a => { a.onclick = async () => { try { const r = await api('POST', 'intake', { action: 'open', sha: d.sha, key: a.dataset.src }); toast(r.ok ? 'Opened in your web browser.' : 'Could not open it: ' + r.link, !r.ok); } catch (x) { toast(x.message, true); } }; });
  $$('[data-again]', main).forEach(a => { a.onclick = async () => { try { await api('POST', 'intake', { action: 'show_again', id: +a.dataset.again }); toast('It is waiting again.'); render(); } catch (x) { toast(x.message, true); } }; });
  if (isAdmin()) {
    $('#inClear').onclick = () => { [...IN.ticked].forEach(k => tick(k, false)); };
    $('#inAccept').onclick = async () => {
      const keys = all.filter(x => IN.ticked.has(x.key)).map(x => x.key);
      if (!keys.length) return toast('Tick the items to bring in first.', true);
      const used = keys.filter(k => byKey[k].state === 'matches').length, chg = keys.filter(k => byKey[k].change).length, nw = keys.length - used - chg;
      const v = await ask('Bring in ' + keys.length + ' item' + (keys.length === 1 ? '' : 's'),
        'A backup is taken first. ' + (nw ? nw + ' new record' + (nw === 1 ? '' : 's') + ' will be added' : '') + (used ? (nw ? ' and ' : '') + used + ' already in the program will be used as they are' : '') +
        (chg ? (nw || used ? '; ' : '') + chg + ' record' + (chg === 1 ? '' : 's') + ' will be changed as shown (now → new)' : '') +
        '. Each is recorded in the History of changes with your reason and can be put back.<br>Check the code against the READ ME that came with the file: <b>' + esc(d.check) + '</b>.',
        [{ name: 'check', label: 'Type the check code', value: IN.check, required: true }, { name: 'reason', label: 'Reason (kept with every record)', required: true }], 'Back up and bring in');
      if (!v) return;
      try {
        const r = await api('POST', 'intake', { action: 'accept', sha: d.sha, keys, reason: v.reason, check: v.check });
        IN.check = v.check; IN.ticked = new Set();
        toast(r.added + ' added' + (r.used ? ', ' + r.used + ' already there' : '') + (r.changed ? ', ' + r.changed + ' changed' : '') + '. Backup taken first: ' + r.backup);
        render();
      } catch (x) { toast(x.message, true); }
    };
    $('#inLeave').onclick = async () => {
      const keys = all.filter(x => IN.ticked.has(x.key)).map(x => x.key);
      if (!keys.length) return toast('Tick the items to leave out first.', true);
      const v = await ask('Leave out ' + keys.length + ' item' + (keys.length === 1 ? '' : 's'), 'They stop showing as waiting. Nothing is added. "Show it again" puts one back.',
        [{ name: 'reason', label: 'Why leave them out?', required: true }], 'Leave out');
      if (!v) return;
      try { await api('POST', 'intake', { action: 'leave_out', sha: d.sha, keys, reason: v.reason }); IN.ticked = new Set(); toast('Left out.'); render(); } catch (x) { toast(x.message, true); }
    };
  }
  count();
}
