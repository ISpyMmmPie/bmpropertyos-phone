/* 0.34.0: templates you teach. On a document in Add documents, "Teach it this layout" shows every word the program
   could read; click a figure, say what it is, give the template a name. Documents in the same layout are then read
   for you. The Templates page lists these, the spreadsheet layouts remembered on Bank imports, and the built-in
   readers. Server side: bmpos/templates.py. */
SCREENS.splice(SCREENS.findIndex(s => s[0] === 'import') + 1, 0, ['templates', 'Templates']);

async function teachLayout(id) {
  let w;
  try { w = await api('GET', 'docinbox?words=' + id); } catch (x) { return toast(x.message, true); }
  const it = (IB.d.waiting || []).find(x => x.id === id) || {};
  const T = { kind: w.kinds.includes(it.kind) ? it.kind : 'Other', picks: {} };   // picks: field -> {page, line, phrase, text}
  const m = $('#modal');
  const fieldName = f => ((w.fields[T.kind] || []).find(x => x.field === f) || {}).label || f;
  const draw = () => {
    const taken = {};
    Object.entries(T.picks).forEach(([f, p]) => { taken[p.page + ':' + p.line + ':' + p.phrase] = f; });
    m.innerHTML = '<div class="card form tlwide" role="dialog" aria-modal="true" style="max-width:980px;width:92vw"><h2>Teach it this layout</h2>' +
      '<p class="muted">Click a figure on the page, then choose what it is. The program remembers the words beside each figure, ' +
      'so next time a document in this layout is read for you, even if things move a little. Nothing is recorded until you file a document.</p>' +
      '<div class="gfields"><label class="gfield"><span>What kind of document</span><select id="tlKind">' + ibOpts(w.kinds, T.kind) + '</select></label>' +
      '<label class="gfield"><span>Name for this template</span><input id="tlName" value="' + esc(T.name || '') + '" placeholder="for example Lender yearly statement"></label></div>' +
      '<div class="tlpicked">' + (Object.keys(T.picks).length ? Object.entries(T.picks).map(([f, p]) =>
        '<span class="pill">' + esc(fieldName(f)) + ': ' + esc(p.text) + ' <button class="linkbtn" data-unpick="' + esc(f) + '" title="Remove">×</button></span>').join(' ')
        : '<span class="muted small">No figures chosen yet.</span>') + '</div>' +
      '<div class="tlpage">' + w.pages.map((pg, pi) => (pi ? '<hr>' : '') + pg.map((ln, li) => '<div class="tlline">' +
        ln.phrases.map((ph, xi) => { const k = pi + ':' + li + ':' + xi, has = /\d/.test(ph.text);
          return '<span class="tlw' + (has ? ' num' : '') + (taken[k] ? ' on' : '') + '" data-k="' + k + '" title="' + (taken[k] ? esc(fieldName(taken[k])) : has ? 'Click to say what this is' : '') + '">' + esc(ph.text) + '</span>'; }).join('') +
        '</div>').join('')).join('') + '</div>' +
      '<div id="tlMenu" class="tlmenu" hidden></div>' +
      '<p class="muted" id="tlMsg"></p><div class="row"><button class="primary" id="tlSave">Save the template and read it again</button><button id="tlNo">Cancel</button></div></div>';
    m.hidden = false;
    $('#tlKind').onchange = e => { T.kind = e.target.value; T.name = $('#tlName').value; T.picks = {}; draw(); };
    $('#tlName').oninput = e => { T.name = e.target.value; };
    $('#tlNo').onclick = () => { m.hidden = true; m.innerHTML = ''; };
    $$('[data-unpick]', m).forEach(b => { b.onclick = () => { delete T.picks[b.dataset.unpick]; draw(); }; });
    $$('.tlw.num', m).forEach(el => { el.onclick = () => {
      const [page, line, phrase] = el.dataset.k.split(':').map(Number), menu = $('#tlMenu');
      menu.innerHTML = '<b>' + esc(el.textContent) + ' is the…</b>' + (w.fields[T.kind] || []).map(f =>
        '<button data-f="' + esc(f.field) + '">' + esc(f.label) + (T.picks[f.field] ? ' (chosen)' : '') + '</button>').join('') + '<button data-f="">Not needed</button>';
      menu.hidden = false;
      const r = el.getBoundingClientRect(), box = m.firstChild.getBoundingClientRect();
      menu.style.left = Math.max(8, r.left - box.left) + 'px'; menu.style.top = (r.bottom - box.top + m.firstChild.scrollTop + 4) + 'px';
      $$('button', menu).forEach(b => { b.onclick = () => {
        Object.keys(T.picks).forEach(f => { const p = T.picks[f]; if (p.page === page && p.line === line && p.phrase === phrase) delete T.picks[f]; });
        if (b.dataset.f) T.picks[b.dataset.f] = { page, line, phrase, text: el.textContent };
        draw();
      }; });
    }; });
    $('#tlSave').onclick = async () => {
      T.name = $('#tlName').value;
      const picks = Object.entries(T.picks).map(([field, p]) => ({ field, page: p.page, line: p.line, phrase: p.phrase }));
      try {
        await api('POST', 'docinbox', { action: 'teach', id, name: T.name, kind: T.kind, picks, reason: 'taught on ' + (it.name || 'a document') });
        m.hidden = true; m.innerHTML = '';
        toast('Template saved. The document was read again with it.');
        delete IB.open[id]; render();
      } catch (x) { $('#tlMsg').textContent = x.message; }
    };
  };
  draw();
}

SCREEN_FN.templates = async main => {
  const d = await api('GET', 'templates');
  const row = (t, src) => '<tr><td><b>' + esc(t.name) + '</b>' + (src === 'pdf' && !t.active ? ' <span class="pill">switched off</span>' : '') + '</td><td>' + esc(t.kind || t.source) + '</td>' +
    '<td class="small">' + esc((t.labels || []).join('; ') || t.headings || '') + '</td>' +
    '<td class="small">' + (src === 'pdf' ? (t.uses ? esc(t.uses + ' read' + (t.last_used ? ', last ' + ukDate(t.last_used) : '')) : 'not used yet') : 'headings on row ' + t.header_row) + '</td>' +
    '<td class="nowrap">' + (isAdmin() ? '<button data-ren="' + src + ':' + t.id + '">Rename</button>' +
      (src === 'pdf' ? '<button data-sw="' + t.id + ':' + (t.active ? 0 : 1) + '">' + (t.active ? 'Switch off' : 'Switch on') + '</button>' : '') +
      '<button data-rm="' + src + ':' + t.id + '">Remove</button>' : '') + '</td></tr>';
  const table = (rows, src) => rows.length ? '<table class="tbl"><thead><tr><th>Name</th><th>For</th><th>What it reads</th><th>Used</th><th></th></tr></thead><tbody>' +
    rows.map(t => row(t, src)).join('') + '</tbody></table>' : '';
  main.innerHTML = '<div class="hero"><div><h1>Templates</h1><div class="sub">How the program reads documents and files laid out in a way it did not know. ' +
    'Teach a PDF or scan with "Teach it this layout" on its card in Add documents; teach a spreadsheet or CSV by choosing its columns on Bank imports. ' +
    'Renaming, switching off and removing are recorded in History of changes and can be put back.</div></div></div>' +
    '<div class="card"><h2>PDFs and scans you taught</h2>' + (table(d.pdf, 'pdf') || '<p class="muted">None yet. Open Add documents, drop in a document and press "Teach it this layout".</p>') + '</div>' +
    '<div class="card"><h2>Spreadsheets and CSV files</h2>' + (table(d.sheets, 'sheet') || '<p class="muted">None yet. Bank imports remembers a layout when you choose its columns.</p>') + '</div>' +
    '<div class="card"><h2>Built into the program</h2><table class="tbl"><thead><tr><th>Reads</th><th>From</th><th>Used on</th></tr></thead><tbody>' +
    d.built_in.map(b => '<tr><td>' + esc(b.name) + '</td><td>' + esc(b.source) + '</td><td class="small">' + esc(b.used_on) + '</td></tr>').join('') + '</tbody></table></div>';
  const post = async body => { try { await api('POST', 'templates', body); render(); } catch (x) { toast(x.message, true); } };
  $$('[data-ren]', main).forEach(b => { b.onclick = async () => {
    const [source, id] = b.dataset.ren.split(':'), t = (source === 'pdf' ? d.pdf : d.sheets).find(x => x.id === +id);
    const v = await ask('Rename template', '', [{ name: 'name', label: 'New name', value: t.name, required: true }], 'Rename');
    if (v) post({ source, id: +id, action: 'rename', name: v.name });
  }; });
  $$('[data-sw]', main).forEach(b => { b.onclick = () => { const [id, on] = b.dataset.sw.split(':'); post({ source: 'pdf', id: +id, action: 'switch', on: on === '1' }); }; });
  $$('[data-rm]', main).forEach(b => { b.onclick = async () => {
    const [source, id] = b.dataset.rm.split(':');
    const v = await ask('Remove template', 'Documents already read stay as they are. You can put it back from History of changes.',
      [{ name: 'reason', label: 'Reason', required: true }], 'Remove');
    if (v) post({ source, id: +id, action: 'remove', reason: v.reason });
  }; });
};
