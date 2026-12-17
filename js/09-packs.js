/* BMPropertyOS 0.9.0: Accountant packs. One owner's UK property working papers for one tax year, as a PDF to read
   and an Excel workbook to check (bmpos/pack.py). Making a pack reads the records and changes none of them. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'owners') + 1, 0, ['packs', 'Accountant packs']);
NAV_GROUPS.find(g => g[0] === 'Tax')[1].push('packs');
NAV_ICON.packs = '▤';
const PK = { year: null };

async function makePack(personId, year) {
  toast('Making the pack…');
  try {
    const r = await api('POST', 'packs', { action: 'make', person_id: personId, tax_year: year });
    toast('Made: ' + r.pdf + ', the Excel workbook' + (r.zip ? ' and the documents file (' + (r.documents - r.not_copied) + ' of ' + r.documents + ' copied)' : '') +
      ', in ' + r.folder + '.' + (r.missing ? ' ' + r.missing + (r.missing === 1 ? ' line has' : ' lines have') + ' no document: see "Documents missing".' : ''), !!(r.missing || r.not_copied));
    return r;
  } catch (x) { toast(x.message, true); return null; }
}

SCREEN_FN.packs = async main => {
  const d = await api('GET', 'packs');
  if (!PK.year) PK.year = (typeof P !== 'undefined' && P.tyear) || d.return_year || d.current_year;
  const years = d.tax_years.includes(PK.year) ? d.tax_years : d.tax_years.concat([PK.year]);
  main.innerHTML = '<div class="hero"><div><div class="sub">Working papers for your accountant</div><h1>Accountant packs</h1></div>' +
    '<div class="sub">Saved in: ' + esc(d.folder || 'not set (Settings)') + '</div></div>' +
    '<p class="muted">For each owner and tax year: a PDF to read and an Excel workbook to check. They show the SA105 boxes, the profit and finance costs, every line behind each box with your share, ' +
    'the mileage working, what was left out of the boxes and why, the open questions and the documents. In the workbook each box is a formula over the lines, with an "Agrees" check. ' +
    'A third file, "… - documents.zip", holds a copy of every document (files kept here, and Google Drive links), numbered to match the Doc column; lines with no document are listed under "Documents missing". ' +
    'Making a pack changes nothing in your records. It is a working paper, not a tax return: nothing is sent to HMRC.</p>' +
    '<div class="card"><div class="row between"><h3>Make a pack</h3><label class="row">Tax year <select id="pkYear">' +
    years.map(y => '<option' + (y === PK.year ? ' selected' : '') + '>' + esc(y) + '</option>').join('') + '</select></label></div>' +
    (d.people.length ? '<div class="row">' + d.people.map(p => '<button class="primary" data-make="' + p.id + '">' + esc(p.name) + '</button>').join('') +
      (d.people.length > 1 ? '<button data-make="all">Everyone</button>' : '') + '</div>' : '<p>Add an owner on Owners and tax first.</p>') +
    (d.people.length ? '<div id="pkCheck" class="small muted" style="margin-top:8px">Checking the documents…</div>' : '') + '</div>' +
    '<div class="card"><div class="row between"><h3>Packs made</h3>' + (d.packs.length ? '<button id="pkFolder">Open the folder</button>' : '') + '</div>' +
    (d.packs.length ? '<table class="grid"><thead><tr><th>File</th><th style="width:80px">Kind</th><th style="width:160px">Made</th><th style="width:90px"></th></tr></thead><tbody>' +
      d.packs.map(p => '<tr><td>' + esc(p.file) + '</td><td>' + pill(p.kind, p.kind === 'PDF' ? '' : 'ok') + '</td><td>' + esc(longDate(p.made.slice(0, 10))) + ' ' + esc(p.made.slice(11)) +
        '</td><td>' + (p.kind === 'PDF' ? '<a data-viewpack="' + esc(p.file) + '">View</a> · ' : '') + '<a data-openpack="' + esc(p.file) + '">Open</a></td></tr>').join('') + '</tbody></table>'
      : '<p class="muted">None yet.</p>') + '</div>';
  $('#pkYear').onchange = () => { PK.year = $('#pkYear').value; checkDocs(d); };
  $$('[data-viewpack]', main).forEach(a => { a.onclick = () => viewDoc(null, null, a.dataset.viewpack); });
  checkDocs(d);
  $$('[data-make]', main).forEach(b => { b.onclick = async () => {
    const ids = b.dataset.make === 'all' ? d.people.map(p => p.id) : [+b.dataset.make];
    for (const id of ids) await makePack(id, PK.year);
    render();
  }; });
  $$('[data-openpack]', main).forEach(a => { a.onclick = async () => {
    try { const r = await api('POST', 'packs', { action: 'open', file: a.dataset.openpack }); toast(r.ok ? 'Opened.' : 'Saved at ' + r.path); } catch (x) { toast(x.message, true); }
  }; });
  const f = $('#pkFolder');
  if (f) f.onclick = async () => { try { const r = await api('POST', 'packs', { action: 'folder' }); toast(r.ok ? 'Opened the folder.' : r.path); } catch (x) { toast(x.message, true); } };
};


/* 0.52.0: before a pack is made, which lines have no document behind them, for each owner (reads only). */
async function checkDocs(d) {
  const box = $('#pkCheck');
  if (!box || !d.people.length) return;
  const parts = [];
  for (const p of d.people) {
    let r;
    try { r = await api('POST', 'packs', { action: 'check', person_id: p.id, tax_year: PK.year }); }
    catch (x) { parts.push('<div>' + esc(p.name) + ': ' + esc(x.message) + '</div>'); continue; }
    parts.push('<div class="pkchk"><b>' + esc(p.name) + ' ' + esc(PK.year) + ':</b> ' + (r.documents - r.web) + ' document' + (r.documents - r.web === 1 ? '' : 's') + ' will be copied' +
      (r.drive ? ' (' + r.drive + ' from Google Drive)' : '') + '. ' + (r.web ? r.web + ' (a link to a website, or no file) cannot be copied and will be listed. ' : '') +
      (r.missing.length ? pill(r.missing.length + (r.missing.length === 1 ? ' line has' : ' lines have') + ' no document', 'warn') +
        '<details><summary>Show them</summary><table class="grid"><thead><tr><th>Date</th><th>Property</th><th>Box</th><th>What</th><th class="r">Your part</th><th>Seen in the bank</th></tr></thead><tbody>' +
        r.missing.map(m => '<tr><td>' + ukDate(m.date) + '</td><td>' + esc(m.property) + '</td><td>' + esc(m.box) + '</td><td>' + esc(m.category + (m.description ? ': ' + m.description : '') +
          (m.payee ? ' (' + m.payee + ')' : '')) + '</td><td class="r">' + pounds(m.part_p) + '</td><td>' + esc(m.bank || 'No') + '</td></tr>').join('') + '</tbody></table>' +
        '<p class="small muted">Add the invoice, receipt or statement to the payment (Money in and out, or the repair job), or link one from Documents, then check again.</p></details>'
        : pill('every line has a document', 'ok')) + '</div>');
  }
  if (box.isConnected) { box.innerHTML = parts.join(''); box.classList.remove('muted'); }
}
