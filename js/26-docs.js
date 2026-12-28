/* 0.35.0: documents everywhere. A Documents panel for a mortgage, a payment, a tax year and a property (and from the
   All documents search, a link to a tenancy, certificate reminder or repair job too). Drop a file straight onto a
   panel and it is kept and attached to that record; one document can be linked to several records. Linking and
   removing a link are in History of changes. Server side: bmpos/doclinks.py. */
SCREENS.splice(SCREENS.findIndex(s => s[0] === 'inbox') + 1, 0, ['documents', 'All documents']);

const docPanel = (target, key, title) => '<div class="card docpanel" data-dt="' + esc(target) + '" data-dk="' + esc(key) + '" data-dtitle="' + esc(title || '') + '"><p class="muted">Loading documents…</p></div>';

async function fillDocPanels(root) {
  for (const el of $$('.docpanel', root)) {
    const target = el.dataset.dt, key = el.dataset.dk;
    let r;
    try { r = await api('GET', 'doclinks?target=' + encodeURIComponent(target) + '&key=' + encodeURIComponent(key)); }
    catch (x) { el.innerHTML = '<p class="muted">' + esc(x.message) + '</p>'; continue; }
    el.innerHTML = '<div class="row between"><h3>' + esc(el.dataset.dtitle || 'Documents') + ' <span class="muted small">' + r.documents.length + '</span></h3>' +
      '<span>' + (r.documents.filter(canSave).length > 1 && typeof PHONE === 'undefined' ? '<button data-saveall>Download all (zip)</button> ' : '') + (isAdmin() ? '<button data-dlink>Link a document already kept…</button>' : '') + '</span></div>' +
      (r.documents.length ? '<table class="tbl"><tbody>' + r.documents.map(d => '<tr><td><b>' + recLink('document', d.id, d.title) + '</b> <span class="muted small">' +
        esc([d.kind, d.doc_date ? ukDate(d.doc_date) : '', d.why].filter(Boolean).join(' · ')) + '</span></td><td class="nowrap">' + docButtons(d) +
        (d.link_id && isAdmin() ? ' <button data-unlink="' + d.link_id + '">Remove from here</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
        : '<p class="muted">' + (target === 'property' ? 'Nothing linked here from another property. The documents kept for this property are in the list above.' : 'No documents here yet.') + '</p>') +
      (isAdmin() ? '<label class="ibdrop small"><input type="file" multiple accept=".pdf,image/*" hidden><b>Drop files here</b><span>or click to choose. They are kept on this PC and attached here.</span></label>' : '');
    wireDocButtons(el, () => fillDocPanels(root));
    const all = $('[data-saveall]', el);
    if (all) all.onclick = () => saveDocs(r.documents.filter(canSave).map(d => d.id).slice(0, 200), all);
    $$('[data-unlink]', el).forEach(b => { b.onclick = async () => {
      try { await api('POST', 'doclinks', { action: 'unlink', link_id: +b.dataset.unlink, reason: 'removed from this ' + (r.target || 'record').toLowerCase() }); toast('Removed from here (the document is kept; it can be put back from History).'); fillDocPanels(root); }
      catch (x) { toast(x.message, true); }
    }; });
    const pickLink = $('[data-dlink]', el);
    if (pickLink) pickLink.onclick = async () => { if (await docLinkPicker(target, key)) fillDocPanels(root); };
    const drop = $('.ibdrop', el);
    if (drop) {
      const send = async files => {
        const fs = [];
        for (let i = 0; i < files.length; i++) fs.push({ field: 'file' + i, filename: files[i].name, b64: await fileToB64(files[i]) });
        if (!fs.length) return;
        try { const a = await api('POST', 'doclinks', { action: 'add', target, key }, fs);
          toast(a.added + ' kept here.' + (a.refused.length ? ' Not added: ' + a.refused.join(' ') : ''), !!a.refused.length); if (target === 'property') render(); else fillDocPanels(root); }
        catch (x) { toast(x.message, true); }
      };
      $('input', drop).onchange = e => send(e.target.files);
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', e => send(e.dataTransfer.files));
    }
  }
}

/* choose a document already kept (search), to link it here */
async function docLinkPicker(target, key) {
  const v = await ask('Link a document already kept', 'Type a word from its title, file name or kind (empty lists the latest).', [{ name: 'q', label: 'Find' }], 'Find');
  if (!v) return false;
  const r = await api('GET', 'doclinks?search=1&q=' + encodeURIComponent(v.q));
  if (!r.found.length) { toast('No documents found.', true); return false; }
  const c = await ask('Link a document already kept', '', [{ name: 'id', label: 'Document', type: 'select', opts: r.found.map(d => [d.id, d.title + (d.doc_date ? ' (' + ukDate(d.doc_date) + ')' : '') + (d.property ? ' · ' + d.property : '')]) },
    { name: 'reason', label: 'Reason (for History)', value: 'belongs here too' }], 'Link');
  if (!c) return false;
  try { await api('POST', 'doclinks', { action: 'link', document_id: +c.id, target, key, reason: c.reason }); toast('Linked.'); return true; }
  catch (x) { toast(x.message, true); return false; }
}

function docDialog(target, key, title) {
  const m = $('#modal');
  m.innerHTML = '<div class="card form tlwide" role="dialog" aria-modal="true" style="max-width:980px;width:92vw">' + docPanel(target, key, title) + '<div class="row"><button id="ddOk">Close</button></div></div>';
  m.hidden = false;
  $('#ddOk').onclick = () => { m.hidden = true; m.innerHTML = ''; render(); };
  fillDocPanels(m);
}

/* the All documents screen: search everything, link anything to anything */
SCREEN_FN.documents = async main => {
  const q = S.docq || '';
  const r = await api('GET', 'doclinks?search=1&q=' + encodeURIComponent(q));
  main.innerHTML = '<div class="hero"><div><h1>All documents</h1><div class="sub">Every document the program keeps or links to, newest first. Search by a word from the title, file name or kind; ' +
    'files link themselves to the payment, bank line, supplier and bill they belong to (click a title to see where it is linked).</div></div></div>' +
    '<div class="row"><input id="dsQ" placeholder="Search, for example boiler 2026" value="' + esc(q) + '" style="max-width:420px"><button id="dsGo" class="primary">Search</button>' +
    (r.found.filter(canSave).length > 1 && typeof PHONE === 'undefined' ? '<button id="dsSave" title="Every file listed below, in one zip">Download these ' + r.found.filter(canSave).length + ' (zip)</button>' : '') +
    (isAdmin() ? '<span class="grow"></span><button id="dsAuto" title="Link every file to what it plainly belongs to (this also happens by itself after each change)">Link files now</button>' : '') + '</div>' +
    '<div class="card">' + (r.found.length ? '<table class="tbl"><thead><tr><th>Document</th><th>Kind</th><th>Dated</th><th>Property</th><th>Also linked to</th><th></th></tr></thead><tbody>' +
      r.found.map(d => '<tr><td><b>' + recLink('document', d.id, d.title) + '</b>' + (d.file_name ? '<div class="muted small">' + esc(d.file_name) + '</div>' : '') + '</td><td>' + esc(d.kind || '') + '</td><td>' + ukDate(d.doc_date) +
        '</td><td>' + (d.property ? recLink('property', d.property_id, d.property) : '<span class="muted small">Household</span>') + '</td><td class="small">' + d.links.map(l => l.table === 'tax_year' ? recLink('tax_year', l.key, l.label) : recLink(l.table, l.key, l.label || (l.target + ' ' + l.key))).join('; ') + '</td><td class="nowrap">' + docButtons(d) +
        (isAdmin() ? ' <button data-linkto="' + d.id + '">Link to…</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
      : '<p class="muted">' + (q ? 'Nothing matches.' : 'No documents yet. Drop some in on Add documents.') + '</p>') + '</div>';
  const go = () => { S.docq = $('#dsQ').value; render(); };
  $('#dsGo').onclick = go;
  $('#dsQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  const sv = $('#dsSave');
  if (sv) sv.onclick = () => saveDocs(r.found.filter(canSave).map(d => d.id), sv);
  const au = $('#dsAuto');
  if (au) au.onclick = async () => {
    try { const x = await api('POST', 'doclinks', { action: 'autolink' }); toast(x.linked ? x.linked + ' link' + (x.linked === 1 ? '' : 's') + ' made. Each says why and can be taken off.' : 'Every file is already linked to what it plainly belongs to.'); render(); }
    catch (x) { toast(x.message, true); }
  };
  wireDocButtons(main, render);
  $$('[data-linkto]', main).forEach(b => { b.onclick = async () => {
    const c = (await api('GET', 'doclinks?choices=1')).choices;
    const v = await ask('Link to…', 'The document stays where it is and shows on the record you choose too.', [
      { name: 'to', label: 'Record', type: 'select', opts: c.map(x => [x[0] + '|' + x[1], x[2]]) }, { name: 'reason', label: 'Reason (for History)', value: 'belongs here too' }], 'Link');
    if (!v) return;
    const [target, key] = v.to.split('|');
    try { await api('POST', 'doclinks', { action: 'link', document_id: +b.dataset.linkto, target, key, reason: v.reason }); toast('Linked.'); render(); } catch (x) { toast(x.message, true); }
  }; });
};

/* panels on the existing screens (added after each draws, so nothing there changes) */
(function () {
  const loans = SCREEN_FN.loans;
  SCREEN_FN.loans = async main => {
    await loans(main);
    setTimeout(() => $$('[data-plan]', main).forEach(b => {
      if (b.parentNode.querySelector('[data-mdocs]')) return;
      const x = document.createElement('button'); x.dataset.mdocs = b.dataset.plan; x.textContent = 'Documents';
      x.onclick = () => docDialog('mortgage', b.dataset.plan, 'Documents for this loan');
      b.parentNode.appendChild(document.createTextNode(' ')); b.parentNode.appendChild(x);
    }), 0);
  };
  const money = SCREEN_FN.money;
  SCREEN_FN.money = async main => {
    await money(main);
    let n = {};
    try { n = (await api('GET', 'doclinks?counts=entry')).counts; } catch (x) { /* counts are a nicety */ }
    $$('#moneyGrid [data-arch]', main).forEach(b => {
      const id = b.dataset.arch, x = document.createElement('button');
      x.textContent = n[id] ? 'Docs ' + n[id] : 'Docs'; x.title = 'Documents for this payment';
      x.onclick = () => docDialog('entry', id, 'Documents for this payment');
      b.parentNode.insertBefore(x, b); b.parentNode.insertBefore(document.createTextNode(' '), b);
    });
  };
  const owners = SCREEN_FN.owners;
  SCREEN_FN.owners = async main => {
    await owners(main);
    main.insertAdjacentHTML('beforeend', '<div class="noprint">' + docPanel('tax_year', P.tyear, 'Documents for the tax year ' + P.tyear) + '</div>');
    fillDocPanels(main);
  };
  if (typeof PTAB !== 'undefined' && PTAB.documents) {
    const pdocs = PTAB.documents;
    PTAB.documents = async (el, d, id) => {
      await pdocs(el, d, id);
      el.insertAdjacentHTML('beforeend', docPanel('property', id, 'Linked here from other records, or drop files to keep for this property'));
      fillDocPanels(el);
    };
  }
})();
