/* BMPropertyOS 0.14.0: photos, invoices and quotes kept on repair jobs and properties (bmpos/docfiles.py).
   Files are read first and shown for checking; nothing is kept or recorded until ticked and saved with a reason.
   An invoice's total can be recorded as the job's bill (Money in and out), a quote's as the job's quote. */
'use strict';

const FL = { picked: null, read: null, target: null };

const kb = n => n == null ? '' : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
const p2 = p => p == null ? '' : (p / 100).toFixed(2);

/* A photo, shown over everything. */
async function viewPhoto(id) {
  let r;
  try { r = await api('GET', 'docfile?id=' + id); } catch (x) { toast(x.message, true); return; }
  const v = document.createElement('div');
  v.className = 'viewer';
  v.innerHTML = '<div class="card"><div class="row between"><b>' + esc(r.title) + '</b><button id="vwClose">Close</button></div>' +
    '<img alt="' + esc(r.title) + '" src="data:' + esc(r.mime) + ';base64,' + r.b64 + '"></div>';
  document.body.appendChild(v);
  const shut = () => v.remove();
  $('#vwClose', v).onclick = shut;
  v.onclick = e => { if (e.target === v) shut(); };
}

async function openKept(id) {
  try { await api('POST', 'open_file', { id }); toast('Opened on this PC.'); } catch (x) { toast(x.message, true); }
}

/* Thumbnails for the photos in a list, filled in after it is on screen. */
async function fillThumbs(el) {
  for (const t of $$('[data-thumb]', el)) {
    try {
      const r = await api('GET', 'docfile?id=' + t.dataset.thumb);
      t.innerHTML = '<img alt="" src="data:' + esc(r.mime) + ';base64,' + r.b64 + '">';
    } catch (x) { t.innerHTML = '<span class="small bad">' + esc(x.message) + '</span>'; }
  }
}

function docButtons(d) {     // 0.52.0: View opens it inside the program (kept files and Google Drive links)
  return (d.has_file || isDriveLink(d.link) ? '<button data-view="' + d.id + '">View</button> <button data-save="' + d.id + '" title="Save a copy of this file">Download</button> ' : '') +
    (d.link && !d.has_file && !isDriveLink(d.link) ? '<button data-doc="' + d.id + '">Open link</button> ' : '') +
    (isAdmin() ? '<button data-darch="' + d.id + '">Archive</button>' : '');
}

function wireDocButtons(el, after) {
  $$('[data-view]', el).forEach(b => { b.onclick = () => viewDoc(+b.dataset.view); });
  $$('[data-save]', el).forEach(b => { b.onclick = () => saveDocs([+b.dataset.save], b); });
  $$('[data-openf]', el).forEach(b => { b.onclick = () => openKept(+b.dataset.openf); });
  $$('[data-doc]', el).forEach(b => { b.onclick = async () => {
    try { await api('POST', 'open_link', { id: +b.dataset.doc }); toast('Opened in your web browser.'); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-darch]', el).forEach(b => { b.onclick = async () => { if (await archiveIt('document', +b.dataset.darch, 'this document (the kept file stays in the files folder)')) after(); }; });
}

/* ---------------------------------------------------------------- choosing files and checking what was read */
function pickerHtml() {
  return '<label class="button">Add photos or PDFs…<input type="file" id="flPick" accept="image/jpeg,image/png,image/gif,image/webp,.pdf,application/pdf" multiple hidden></label>';
}

async function readPicked(input, target, after) {
  const files = Array.from(input.files || []);
  if (!files.length) return;
  const send = [];
  try { for (let i = 0; i < files.length; i++) send.push({ field: 'file' + i, filename: files[i].name, b64: await fileToB64(files[i]) }); }
  catch (x) { toast(x.message, true); return; }
  try {
    const r = await api('POST', 'jobfiles', Object.assign({ action: 'read' }, target), send);
    FL.picked = send; FL.read = r.files; FL.target = target;
    after();
  } catch (x) { toast(x.message, true); }
}

function reviewFilesHtml(job, kinds) {
  const rows = FL.read.map((r, i) => {
    if (r.error) return '<tr><td></td><td colspan="4"><b>' + esc(r.file) + '</b> ' + pill('Cannot be kept', 'bad') + ' <span class="small">' + esc(r.error) + '</span></td></tr>';
    const blocked = r.already ? 'Kept already: ' + r.already : r.same_as ? 'The same file as ' + r.same_as : '';
    if (r.tick === undefined) r.tick = !blocked;
    const inv = r.invoice || null;
    const k = (key, v, w) => '<input data-fi="' + i + '" data-fk="' + key + '" value="' + esc(v == null ? '' : v) + '" style="width:' + (w || 110) + 'px">';
    let money_ = '';
    if (inv && inv.error) money_ = '<div class="small warn">' + esc(inv.error) + '</div>';
    if (inv && !inv.error) {
      const cur = inv.currency && inv.currency !== 'GBP' ? (a => inv.currency + ' ' + (a / 100).toFixed(2)) : pounds;
      money_ = '<div class="small">' + [inv.supplier ? 'From ' + esc(inv.supplier) : '', inv.number ? 'No. ' + esc(inv.number) : '',
        inv.net_p != null ? 'Net ' + cur(inv.net_p) : '', inv.vat_p != null ? 'VAT ' + cur(inv.vat_p) + (inv.vat_included ? ' (included)' : '') : '', inv.total_p != null ? '<b>Total ' + cur(inv.total_p) + '</b>' : ''].filter(Boolean).join(' · ') + '</div>' +
        (inv.notes || []).map(n => '<div class="small ' + (/adds up/.test(n) ? 'ok' : 'muted') + '">' + esc(n) + '</div>').join('');
    }
    if (r.look_alike) {
      if (r.link === undefined) r.link = r.look_alike.length === 1 || !r.look_alike[1] ? r.look_alike[0].id : null;
      money_ += '<div class="small warn">Already in Money in and out with the same amount: ' + r.look_alike.map(l => ukDate(l.date) + ' ' + pounds(l.amount_p) + (l.payee ? ' to ' + esc(l.payee) : '') + (l.on_this_job ? ' (on this job)' : '')).join('; ') + '. Do not record it twice.</div>' +
        r.look_alike.map(l => '<label class="small pick"><input type="radio" name="fl' + i + '" data-flink="' + i + '" value="' + l.id + '"' + (r.link === l.id ? ' checked' : '') + '> This invoice is the payment of ' + ukDate(l.date) + ': link them' + (l.on_this_job ? '' : ' and put it on this job') + '</label>').join('') +
        '<label class="small pick"><input type="radio" name="fl' + i + '" data-flink="' + i + '" value=""' + (r.link ? '' : ' checked') + '> It is a different payment</label>';
    }
    let act = '';
    if (job && inv && !inv.error && r.kind !== 'Quote') {
      const gbp = !inv.currency || inv.currency === 'GBP';
      if (r.bill === undefined) r.bill = !r.look_alike && inv.total_p != null && gbp;
      if (r.link) r.bill = false;
      if (r.bdate === undefined) { r.bdate = ukDate(inv.date || ''); r.bamount = gbp ? p2(inv.total_p) : ''; r.bpayee = inv.supplier || job.contractor || ''; r.bdone = job.status !== 'Done'; }
      act = '<label class="row inline small"><input type="checkbox" data-fb="' + i + '"' + (r.bill ? ' checked' : '') + ' style="width:auto"> Record it as a bill for this job</label>' +
        '<div class="row inline small" style="flex-wrap:wrap;gap:6px">Paid on ' + k('bdate', r.bdate, 95) + ' £ ' + k('bamount', r.bamount, 85) + ' to ' + k('bpayee', r.bpayee, 150) +
        '<label class="row inline"><input type="checkbox" data-fdone="' + i + '"' + (r.bdone ? ' checked' : '') + ' style="width:auto"> mark the job done</label></div>';
    }
    if (job && inv && !inv.error && r.kind === 'Quote' && inv.total_p != null) {
      if (r.q === undefined) { r.q = job.quote_p == null; r.qamount = p2(inv.total_p); }
      act = '<label class="row inline small"><input type="checkbox" data-fq="' + i + '"' + (r.q ? ' checked' : '') + ' style="width:auto"> Set the job\'s quote to £ </label>' + k('qamount', r.qamount, 85) +
        (job.quote_p != null ? ' <span class="small muted">(now ' + pounds(job.quote_p) + ')</span>' : '');
    }
    return '<tr><td><input type="checkbox" data-ft="' + i + '"' + (r.tick ? ' checked' : '') + (blocked ? ' disabled' : '') + ' style="width:auto"></td>' +
      '<td><b>' + esc(r.file) + '</b><div class="small muted">' + (r.photo ? 'Photo' : 'PDF') + ', ' + kb(r.size) + '</div>' + (blocked ? pill(blocked, 'warn') : '') + '</td>' +
      '<td>' + k('title', r.title, 220) + '<div class="row inline small" style="gap:6px;margin-top:4px"><select data-fi="' + i + '" data-fk="kind">' +
        kinds.map(o => '<option' + (o === r.kind ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select> dated ' + k('doc_date', ukDate(r.doc_date || ''), 95) + '</div></td>' +
      '<td>' + money_ + act + '</td></tr>';
  }).join('');
  return '<h3>Check before keeping</h3><table class="grid review"><thead><tr><th style="width:44px">Keep</th><th style="width:200px">File</th><th style="width:250px">Called</th><th>What was read</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="row"><label style="flex:1">Reason <input id="flReason" placeholder="For example: tenant\'s photos and the paid invoice"></label><button class="primary" id="flSave">Keep the ticked files</button><button id="flClear">Cancel</button></div>' +
    '<p class="small muted">Files are kept in the program\'s data folder, once each (the same file cannot be kept twice). A bill goes into Money in and out in the job\'s category and can be put back from the History of changes.</p>';
}

function wireReview(el, job, done) {
  $$('[data-fk]', el).forEach(x => { x.onchange = () => { FL.read[+x.dataset.fi][x.dataset.fk] = x.value.trim(); }; });
  $$('[data-ft]', el).forEach(x => { x.onchange = () => { FL.read[+x.dataset.ft].tick = x.checked; }; });
  $$('[data-fb]', el).forEach(x => { x.onchange = () => { FL.read[+x.dataset.fb].bill = x.checked; }; });
  $$('[data-fdone]', el).forEach(x => { x.onchange = () => { FL.read[+x.dataset.fdone].bdone = x.checked; }; });
  $$('[data-fq]', el).forEach(x => { x.onchange = () => { FL.read[+x.dataset.fq].q = x.checked; }; });
  $$('[data-flink]', el).forEach(x => { x.onchange = () => { const r = FL.read[+x.dataset.flink]; r.link = x.value ? +x.value : null; if (r.link) r.bill = false; done(null); }; });
  $('#flClear', el).onclick = () => { FL.read = FL.picked = null; done(false); };
  $('#flSave', el).onclick = async () => {
    const ticked = FL.read.filter(r => !r.error && r.tick);
    const items = ticked.map(r => ({ field: r.field, title: r.title, kind: r.kind, doc_date: r.doc_date, link_entry: job && r.link ? r.link : null,
      bill: job && r.bill && r.kind !== 'Quote' ? { date: r.bdate, amount: r.bamount, payee: r.bpayee, description: 'Repair: ' + job.title + (r.invoice && r.invoice.number ? ' (invoice ' + r.invoice.number + ')' : ''), mark_done: !!r.bdone } : null,
      quote: job && r.q && r.kind === 'Quote' ? r.qamount : null }));
    const files = FL.picked.filter(f => ticked.some(r => r.field === f.field));
    try {
      const res = await api('POST', 'jobfiles', Object.assign({ action: 'save', items, reason: $('#flReason', el).value }, FL.target), files);
      toast('Kept ' + res.kept + ' file' + (res.kept === 1 ? '' : 's') + (res.bills ? ', recorded ' + res.bills + ' bill' + (res.bills === 1 ? '' : 's') : '') + (res.quote ? ', quote set' : '') + '. It can be put back from the History of changes.');
      FL.read = FL.picked = null; done(true);
    } catch (x) { toast(x.message, true); }
  };
}

/* ---------------------------------------------------------------- a job's files */
async function filesDialog(jobId) {
  let d;
  try { d = await api('GET', 'jobfiles?job=' + jobId); } catch (x) { toast(x.message, true); return; }
  const j = d.job, md = $('#modal');
  const photos = d.documents.filter(x => x.is_photo), others = d.documents.filter(x => !x.is_photo);
  md.innerHTML = '<div class="card form" role="dialog" aria-modal="true" style="width:min(1100px,96vw);max-height:92vh;overflow:auto">' +
    '<div class="row between"><h2>Files: ' + esc(j.title) + '</h2><div class="row">' + (isAdmin() ? pickerHtml() + '<button id="flLink">Add a link…</button>' : '') + '<button id="flClose">Close</button></div></div>' +
    '<p class="muted small">Photos of the problem and the work, the quote and the invoice. Choose PDFs and the program reads the supplier, date, VAT and total for you to check; ' +
    'an invoice can then be recorded as this job\'s bill. Cost so far: <b>' + pounds(d.cost_p) + '</b> from ' + d.bills.length + ' bill' + (d.bills.length === 1 ? '' : 's') + '.</p>' +
    '<div id="flReview"></div>' +
    (photos.length ? '<h3>Photos</h3><div class="thumbs">' + photos.map(p => '<figure><div class="thumb" data-thumb="' + p.id + '" data-view="' + p.id + '"><span class="small muted">loading…</span></div>' +
      '<figcaption class="small">' + esc(p.title) + (p.doc_date ? ' · ' + ukDate(p.doc_date) : '') + '<br>' + docButtons(p) + '</figcaption></figure>').join('') + '</div>' : '') +
    '<h3>Invoices, quotes and other documents</h3>' + (others.length ? '<table class="grid"><thead><tr><th>Document</th><th style="width:140px">Kind</th><th style="width:100px">Dated</th><th style="width:180px">Bill</th><th style="width:230px"></th></tr></thead><tbody>' +
      others.map(o => '<tr><td>' + esc(o.title) + '<div class="small muted">' + (o.has_file ? esc(o.file_name || '') + ', ' + kb(o.size_bytes) : 'link') + '</div></td><td>' + esc(o.kind) + '</td><td>' + ukDate(o.doc_date) + '</td>' +
        '<td>' + (o.entry_id ? (d.bills.find(b => b.id === o.entry_id) ? pill('recorded ' + pounds(d.bills.find(b => b.id === o.entry_id).amount_p), 'ok') : pill('bill archived', 'warn')) : '') + '</td><td>' + docButtons(o) + '</td></tr>').join('') + '</tbody></table>'
      : '<p class="muted">None yet.</p>') + '</div>';
  md.hidden = false;
  const again = () => filesDialog(jobId);
  $('#flClose').onclick = () => { FL.read = FL.picked = null; closeModal(); render(); };
  wireDocButtons(md, again);
  fillThumbs(md);
  const pick = $('#flPick', md);
  const showReview = () => {
    const box = $('#flReview', md);
    if (!FL.read || !FL.target || FL.target.job !== jobId) { box.innerHTML = ''; return; }
    box.innerHTML = reviewFilesHtml(j, d.doc_kinds);
    wireReview(box, j, saved => saved ? again() : saved === null ? showReview() : (box.innerHTML = ''));
  };
  if (pick) pick.onchange = () => readPicked(pick, { job: jobId }, showReview);
  showReview();
  const ln = $('#flLink', md);
  if (ln) ln.onclick = async () => {
    const v = await ask('Add a link to a file', 'For a file kept elsewhere, such as Google Drive (Share → Copy link).', [
      { name: 'title', label: 'Document', required: true }, { name: 'kind', label: 'Kind', type: 'select', opts: d.doc_kinds, value: 'Invoice or receipt' },
      { name: 'doc_date', label: 'Dated (dd/mm/yyyy)' }, { name: 'link', label: 'Link (https://…)', required: true }], 'Add');
    if (!v) { again(); return; }
    try { await rec('add', 'document', Object.assign({ property_id: j.property_id, job_id: j.id }, v)); toast('Link added.'); } catch (x) { toast(x.message, true); }
    again();
  };
}

/* The property page's Documents tab: kept files as well as links, and keeping a file for the property itself. */
if (typeof PTAB !== 'undefined') {
  PTAB.documents = async (el, d, id) => {
    const jobs = {}; (d.jobs || []).forEach(j => { jobs[j.id] = j.title; });
    el.innerHTML = '<div class="card"><div class="row between"><h3>Documents</h3><div class="row">' + (isAdmin() ? pickerHtml() + '<button id="addDoc">Add a link…</button>' : '') + '</div></div>' +
      '<p class="muted">Files kept by the program (photos and PDFs, in its data folder) and links to files kept elsewhere, such as Google Drive. ' +
      'Photos and invoices for a repair are best kept on the job (Repairs, Files), so they show here too. Click a value to change it.</p><div id="flReview"></div>' +
      grid('docGrid', [
        { key: 'title', label: 'Document', width: 250, edit: true }, { key: 'kind', label: 'Kind', width: 150, edit: true, opts: d.doc_kinds },
        { key: 'doc_date', label: 'Dated', width: 100, edit: true, render: r => ukDate(r.doc_date) },
        { key: 'job', label: 'Repair job', width: 170, render: r => r.job_id ? esc(jobs[r.job_id] || 'job ' + r.job_id) : '' },
        { key: 'held', label: 'Kept as', width: 150, render: r => r.file_sha ? 'file, ' + kb(r.size_bytes) : r.link ? 'link' : '<span class="muted">noted only</span>' },
        { key: 'notes', label: 'Notes', width: 180, edit: true },
        { key: 'x', label: '', width: 330, render: r => docButtons(Object.assign({}, r, { has_file: !!r.file_sha, is_photo: (r.mime || '').startsWith('image/') })) }],
        d.documents, isAdmin() ? editRec('document') : null) + '</div>';
    setTimeout(() => wireDocButtons(el, render), 0);
    const pick = $('#flPick', el);
    const showReview = () => {
      const box = $('#flReview', el);
      if (!FL.read || !FL.target || FL.target.property !== id) { box.innerHTML = ''; return; }
      box.innerHTML = reviewFilesHtml(null, d.doc_kinds);
      wireReview(box, null, saved => saved ? render() : showReview());
    };
    if (pick) pick.onchange = () => readPicked(pick, { property: id }, showReview);
    showReview();
    const ad = $('#addDoc', el);
    if (ad) ad.onclick = async () => {
      const v = await ask('Add a link to a document', 'Paste the link from Google Drive (Share → Copy link) or another https address.', [
        { name: 'title', label: 'Document', required: true }, { name: 'kind', label: 'Kind', type: 'select', opts: d.doc_kinds },
        { name: 'doc_date', label: 'Dated (dd/mm/yyyy)' }, { name: 'link', label: 'Link (https://…)' }, { name: 'notes', label: 'Notes' }], 'Add');
      if (!v) return;
      try { await rec('add', 'document', Object.assign({ property_id: id }, v)); toast('Document added.'); render(); } catch (x) { toast(x.message, true); }
    };
  };
}

/* 0.18.0: start() moved to the end of 14-mail.js, now the last screen file. */
