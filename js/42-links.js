/* 0.59.0: click through. Any record name drawn with recLink() opens a panel beside the screen you are on: the record's
   details, everything connected to it (each connection clickable again, with Back), and its documents, where files
   can be dropped and kept with it. "Open on its screen" goes to where it is kept. Server side: bmpos/links.py. */
const REC = { stack: [] };

function recLink(table, id, label, cls) {
  if (id == null || id === '') return esc(label == null ? '' : label);
  return '<a class="reclink' + (cls ? ' ' + cls : '') + '" data-rec="' + esc(table) + ':' + esc(id) + '" title="Open: see what it is connected to">' + esc(label == null ? '' : label) + '</a>';
}

function recClose() {
  const p = $('#recPanel');
  if (p) p.remove();
  REC.stack = [];
}

async function openRec(table, id, fresh) {
  if (fresh) REC.stack = [];
  REC.stack.push([table, String(id)]);
  await recDraw();
}

async function recDraw() {
  let p = $('#recPanel');
  if (!p) {
    p = document.createElement('aside');
    p.id = 'recPanel';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Connected records');
    document.body.appendChild(p);
  }
  const [table, id] = REC.stack[REC.stack.length - 1];
  p.innerHTML = '<p class="muted">Loading…</p>';
  let r;
  try { r = await api('GET', 'related?table=' + encodeURIComponent(table) + '&id=' + encodeURIComponent(id)); }
  catch (x) { p.innerHTML = '<div class="rechead"><button id="recX" class="small">Close</button></div><p class="pill bad">' + esc(x.message) + '</p>'; $('#recX').onclick = recClose; return; }
  const trail = REC.stack.length > 1 ? '<button id="recBack" class="small">← Back</button>' : '';
  p.innerHTML = '<div class="rechead">' + trail + '<span class="grow"></span>' +
    (r.screen ? '<button id="recGo" class="small">Open on its screen</button>' : '') + '<button id="recX" class="small" aria-label="Close">Close</button></div>' +
    '<div class="muted small">' + esc(r.kind) + (r.archived ? ' · archived' : '') + '</div><h2>' + esc(r.title) + '</h2>' +
    (r.fields.length ? '<table class="tbl recfields"><tbody>' + r.fields.map(f => '<tr><th>' + esc(f.label) + '</th><td>' +
      (f.link ? recLink(f.link.table, f.link.id, f.value) : esc(f.value)) + '</td></tr>').join('') + '</tbody></table>' : '') +
    r.groups.map(g => '<div class="recgroup"><h3>' + esc(g.label) + ' <span class="muted small">' + g.total + '</span></h3><ul>' +
      g.items.map(i => '<li>' + recLink(i.table, i.id, i.title) + (i.sub ? ' <span class="muted small">' + esc(i.sub) + '</span>' : '') + '</li>').join('') +
      (g.total > g.items.length ? '<li class="muted small">and ' + (g.total - g.items.length) + ' more on its screen</li>' : '') + '</ul></div>').join('') +
    (!r.groups.length ? '<p class="muted small">Nothing else points to this yet.</p>' : '') +
    ((r.maybe || []).length ? '<div class="recgroup"><h3>Might also belong to</h3><ul>' + r.maybe.map((m, i) => '<li>' + esc(m.label) + ': ' + recLink(m.target, m.key, m.title) +
      ' <span class="muted small">(' + esc(m.why) + ')</span>' + (isAdmin() ? ' <button class="small" data-recml="' + i + '">Link</button>' : '') + '</li>').join('') + '</ul></div>' : '') +
    (r.can_attach ? docPanel(r.table, String(r.id), 'Documents') : '');
  $('#recX').onclick = recClose;
  const back = $('#recBack');
  if (back) back.onclick = () => { REC.stack.pop(); recDraw(); };
  const go = $('#recGo');
  if (go) go.onclick = () => {
    recClose();
    if (r.table === 'property' && typeof P !== 'undefined') { P.prop = +r.id; P.tab = 'overview'; P.tabNext = true; }
    else if (r.table === 'document') S.docq = r.title;
    else if (r.table === 'contact' && typeof P !== 'undefined') { P.supplier = +r.id; P.supYear = ''; }
    goTo(r.screen);
  };
  $$('[data-recml]', p).forEach(b => { b.onclick = async () => {
    const m = r.maybe[+b.dataset.recml];
    try { await api('POST', 'doclinks', { action: 'link', document_id: r.id, target: m.target, key: m.key, reason: 'linked from the panel: ' + m.why }); toast('Linked.'); recDraw(); }
    catch (x) { toast(x.message, true); }
  }; });
  if (r.can_attach) fillDocPanels(p);
}

/* one listener for every screen: a click on a record link opens the panel (and does not start editing the cell) */
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('[data-rec]');
  if (!a) return;
  e.preventDefault();
  e.stopPropagation();
  const i = a.dataset.rec.indexOf(':');
  openRec(a.dataset.rec.slice(0, i), a.dataset.rec.slice(i + 1), !a.closest('#recPanel'));
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#recPanel') && $('#modal').hidden) recClose(); });
