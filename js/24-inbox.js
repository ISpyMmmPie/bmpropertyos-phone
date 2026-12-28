/* 0.33.0: Add documents. One place to drop any file: the program keeps it, works out what it is, reads it, checks for
   doubles and suggests what it belongs to (saying why). One card per document; nothing is recorded until "File it".
   Server side: bmpos/docinbox.py. Everything happens on this PC. */
SCREENS.splice(SCREENS.findIndex(s => s[0] === 'progress') + 1, 0, ['inbox', 'Add documents']);

const IB = { d: null, open: {} };
const ibPounds = p => p == null || p === '' ? '' : (p / 100).toFixed(2);
const ibOpts = (list, v) => list.map(o => { const ov = Array.isArray(o) ? o[0] : o, ol = Array.isArray(o) ? o[1] : o;
  return '<option value="' + esc(ov) + '"' + (String(ov) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(ol) + '</option>'; }).join('');
const ibField = (label, html, wide) => '<label class="gfield' + (wide ? ' wide' : '') + '"><span>' + esc(label) + '</span>' + html + '</label>';
const ibIn = (n, v, type) => '<input name="' + n + '" type="' + (type || 'text') + '" value="' + esc(v == null ? '' : v) + '"' + (n === 'amount' || n.endsWith('_p') ? ' inputmode="decimal"' : '') + '>';

/* 0.65.0: one way in. Every file comes through here and goes where it belongs: PDFs and photos are read on this
   screen; a bank statement or cashbook (CSV or Excel) goes to Bank or Import money with the file already
   chosen; a records file goes to Bring in records and an update pack to Updates (both kept in the Updates folder). */
const IB_SHEET = /\.(csv|txt|xlsx|xlsm)$/i, IB_UPD = /\.(json|zip)$/i;
async function ibUpload(fileList) {
  const list = Array.from(fileList || []);
  const sheets = list.filter(f => IB_SHEET.test(f.name)), upd = list.filter(f => IB_UPD.test(f.name));
  for (const f of upd) await ibToUpdates(f);
  for (const f of sheets) await ibSheet(f);
  const rest = list.filter(f => !IB_SHEET.test(f.name) && !IB_UPD.test(f.name));
  if (rest.length) return ibAddDocs(rest);
}
async function ibToUpdates(f) {
  try {
    const r = await api('POST', 'intake', { action: 'drop' }, [{ field: 'file0', filename: f.name, b64: await fileToB64(f) }]);
    if (r.kind === 'records') { toast(f.name + ' is a records file: tick what to bring in.'); IN.sha = r.sha; IN.ticked = new Set(); IN.check = ''; IN.show = 'waiting'; S.screen = 'intake'; }
    else { toast(f.name + ' is in the Updates folder: check its code, then apply it.'); S.screen = 'updates'; }
    render();
  } catch (x) { toast(x.message, true); }
}
async function ibSheet(f) {
  const d = IB.d || await api('GET', 'docinbox');
  const accts = (d.accounts || []).map(a => [String(a.id), 'A bank statement for ' + a.name]);
  const v = await ask('What is ' + f.name + '?', 'A spreadsheet or CSV file can be a bank statement or a list of payments (a cashbook). Choose which, and it opens in the right place with the file ready.', [
    { name: 'what', label: 'It is', type: 'select', opts: accts.concat([['cashbook', 'A list of payments for a property (a cashbook)']]), value: accts.length ? accts[0][0] : 'cashbook' }], 'Open it');
  if (!v) return;
  const file = { field: 'file0', filename: f.name, b64: await fileToB64(f) };
  if (v.what === 'cashbook') {
    IM.file = file; IM.res = null; IM.pv = null;
    try { IM.pv = await api('POST', 'import', { action: 'preview' }, [file]); } catch (x) { toast(x.message, true); return; }
    S.screen = 'import'; return render();
  }
  RC.account = +v.what; RC.pending = { file, name: f.name, account: +v.what };
  S.screen = 'reconcile'; render();
}
async function ibAddDocs(fileList) {
  const files = [];
  for (let i = 0; i < fileList.length; i++) {
    if (fileList[i].size > 20 * 1024 * 1024) { toast(fileList[i].name + ' is over 20 MB: not added.', true); continue; }
    files.push({ field: 'file' + i, filename: fileList[i].name, b64: await fileToB64(fileList[i]) });
  }
  if (!files.length) return;
  toast('Reading ' + files.length + ' file' + (files.length === 1 ? '' : 's') + '…');
  try {
    const r = await api('POST', 'docinbox', { action: 'add' }, files);
    toast(r.added + ' added to the inbox.' + (r.refused.length ? ' Not added: ' + r.refused.join(' ') : ''), !!r.refused.length);
    /* 0.74.0: a tax return is never kept here; the same file goes straight to Compare with the accountants */
    const ret = files.find(f => (r.tax_returns || []).includes(f.field));
    if (ret) { CMP.file = ret; CMP.read = null; S.screen = 'compare'; return render(); }
  } catch (x) { toast(x.message, true); }
  S.screen = 'inbox'; render();
}

/* 0.63.0: what the file will link itself to once filed (ticked; untick any that is wrong), and the bank line a new
   payment is matched to in the same step, as Xero does. Worked out by bmpos/autolink.py from what was read. */
function ibAutoLinks(it, action) {
  const L = it.links || { links: [] };
  const sure = (L.links || []).filter(p => p.sure), maybe = (L.links || []).filter(p => !p.sure);
  if (!sure.length && !maybe.length) return '';
  const label = { bank_line: 'Bank payment', contact: 'Supplier', hh_bill: 'Household bill', home_cost: 'Use-of-home cost', mortgage: 'Mortgage', job: 'Repair job', agent_statement: 'Agent statement' };
  return '<div class="gfield wide ibauto"><span>Links itself to</span>' +
    sure.map(p => '<label class="ibtick"><input type="checkbox" checked data-al="' + esc(p.target + '|' + p.key) + '"> <b>' + esc(label[p.target] || p.target) + ':</b> ' + esc(p.title) +
      (p.target === 'bank_line' && L.match_line === +p.key && action === 'bill' ? ' <span class="pill ok">and matched to the new payment</span>' : '') +
      '<div class="muted small">because ' + esc(p.why) + '</div></label>').join('') +
    (maybe.length ? '<div class="muted small">Might also be (link it later from the file if so): ' + esc(maybe.map(p => (label[p.target] || p.target) + ' ' + p.title).join('; ')) + '</div>' : '') + '</div>';
}

function ibCard(it) {
  const d = IB.d, f = it.figures || {}, s = it.suggest || {};
  const kind = IB.open[it.id] && IB.open[it.id].kind || it.kind;
  const action = (d.kinds[kind] || ['Other', 'document'])[1];
  const pid = s.household ? 'household' : (s.property_id || '');
  const propSel = ibField('Property', '<select name="property_id">' + ibOpts([['', 'Choose…']].concat(d.properties.map(p => [p.id, p.name]), [['household', 'Household (not a property)']]), pid) + '</select>');
  /* 0.59.0: any document can also go with a household bill, a supplier, a vehicle, an account, a mortgage ... */
  const linkSel = ibField('Also link it to (optional)', '<select name="link_to">' + ibOpts([['', 'Nothing else']].concat((d.link_choices || []).map(c => [c[0] + '|' + c[1], c[2]])),
    s.link ? s.link.join('|') : '') + '</select>', true);
  let body = ibField('What it is', '<select name="kind_of">' + ibOpts(Object.keys(d.kinds), kind) + '</select>');
  if (action === 'pay') {
    body += ibField('Whose', '<select name="person_id">' + ibOpts([['', 'Choose…']].concat(d.people.map(p => [p.id, p.name])), f.person_id) + '</select>') +
      ibField('Kind', '<select name="pay_kind">' + ibOpts(d.pay_kinds, f.kind || kind) + '</select>') +
      ibField('Employer', ibIn('employer', f.employer)) + ibField('Date paid', ibIn('date', f.date, 'date')) +
      ibField('Taxable pay £', ibIn('amount_p', ibPounds(f.amount_p))) + ibField('Tax deducted £', ibIn('tax_p', ibPounds(f.tax_p)));
  } else if (action === 'bank') {     /* 0.58.0: a bank statement's lines go into a bank account */
    body += ibField('Bring its lines into', '<select name="account_id">' + ibOpts([['', d.accounts.length ? 'Choose…' : 'Add a bank account first (Bank imports)']].concat(d.accounts.map(a => [a.id, a.name])), s.account_id) + '</select>') +
      ibField('Also keep it with a property\'s documents (optional)', '<select name="property_id">' + ibOpts([['', 'No']].concat(d.properties.map(p => [p.id, p.name])), '') + '</select>') +
      '<input type="hidden" name="doc_kind" value="Other"><input type="hidden" name="date" value="' + esc(f.date || '') + '">';
  } else {
    body += propSel;
    if (action === 'bill') {
      const cat = s.cat || '';
      body += ibField('Supplier', ibIn('payee', f.supplier)) + ibField('Date', ibIn('date', f.date, 'date')) +
        ibField('Amount £', ibIn('amount', ibPounds(f.total_p))) +
        ibField('What it was for', '<select name="cat">' + ibOpts([['', 'Choose…']].concat(d.categories.map(c => [c.code, c.label])), cat) + '</select>');
      if ((s.look_alike || []).length) body += '<div class="gfield wide"><span>Already recorded?</span>' + s.look_alike.map(e =>
        '<label class="ibradio"><input type="radio" name="link_' + it.id + '" value="' + e.id + '"' + (e.has_doc ? ' disabled' : '') + '> ' +
        esc(ukDate(e.date) + ' ' + pounds(e.amount_p) + ' ' + (e.payee || '')) + (e.has_doc ? ' (has a document already)' : ': this is that payment, link it and record nothing new') + '</label>').join('') +
        '<label class="ibradio"><input type="radio" name="link_' + it.id + '" value="" checked> No: record a new payment</label></div>';
    } else if (action === 'cert') {
      const cs = d.certs.filter(c => !pid || c.property_id === +pid);
      body += ibField('Reminder it renews', '<select name="cert_id">' + ibOpts([['', 'None: keep the document only']].concat(cs.map(c => [c.id, c.title])), s.cert_id) + '</select>') +
        ibField('Done on', ibIn('date', f.date, 'date')) + ibField('Next due (only for a reminder typed by hand)', ibIn('new_due', '', 'date'));
    } else {
      body += ibField('Kind of document', '<select name="doc_kind">' + ibOpts(d.doc_kinds, (d.kinds[kind] || [])[0] || 'Other') + '</select>') +
        ibField('Dated', ibIn('date', f.date, 'date')) + ibField('Title', ibIn('title', ''), true);
      if (kind === 'Mortgage statement') {     /* 0.34.0: the balance can update the mortgage, only when ticked */
        const ms = d.mortgages.filter(m => !pid || m.property_id === +pid);
        body += ibField('Mortgage', '<select name="mortgage_id">' + ibOpts([['', 'Choose…']].concat(ms.map(m => [m.id, m.name])), s.mortgage_id) + '</select>') +
          ibField('Balance owed £', ibIn('balance', ibPounds(f.balance_p))) + ibField('Balance on', ibIn('balance_date', f.balance_date || f.date, 'date')) +
          '<label class="gfield wide ibtick"><input type="checkbox" name="update_balance"> Also update the mortgage to this balance (it can be put back from History)</label>';
      }
    }
    body += linkSel;
  }
  const facts = [];
  if (f.lines_n) facts.push((f.bank ? f.bank + ' ' : '') + 'statement' + (f.last4 ? ' ending ' + f.last4 : '') +
    (f.period_from ? ', ' + ukDate(f.period_from) + ' to ' + ukDate(f.period_to) : '') + ', ' + f.lines_n + ' transaction' + (f.lines_n === 1 ? '' : 's') +
    ', money in ' + pounds(f.in_p) + ', money out ' + pounds(f.out_p));
  if (f.total_p) facts.push('Total ' + pounds(f.total_p));
  if (f.number) facts.push('No. ' + f.number);
  if (f.statement_no) facts.push('Statement ' + f.statement_no + (f.closing_p != null ? ', closing ' + pounds(f.closing_p) : ''));
  if (f.amount_p) facts.push('Taxable pay ' + pounds(f.amount_p));
  if (f.scheme) facts.push(f.scheme);
  if (f.balance_p != null) facts.push('Balance ' + pounds(f.balance_p));
  if (f.interest_p != null) facts.push('Interest ' + pounds(f.interest_p));
  if (f.payment_p != null) facts.push('Monthly payment ' + pounds(f.payment_p));
  if (f.closing_p != null && !f.statement_no) facts.push('Closing balance ' + pounds(f.closing_p));
  if (f.rate_pct) facts.push('Rate ' + f.rate_pct + '%');
  if (f.date && !f.total_p && !f.lines_n) facts.push('Dated ' + ukDate(f.date));
  if (s.tax_year) facts.push('Tax year ' + s.tax_year);
  const isPhoto = (it.mime || '').startsWith('image/');
  return '<div class="card ibcard" data-id="' + it.id + '"><div class="ibl">' +
    (isPhoto ? '<div class="ibphoto" data-photo="' + it.id + '">Loading the photo…</div>' : '<pre class="ibtext">' + esc(it.preview || 'No text could be read from this file.') + '</pre>') +
    '<p><button data-ibview="' + it.id + '">View</button> ' + (window.bmpos ? '<button data-open="' + it.id + '">Open on this PC</button>' : '') + '</p></div><div class="ibr">' +
    '<div class="ibhead"><b>' + esc(it.name) + '</b><span class="pill">' + esc(kind) + '</span></div>' +
    (facts.length ? '<div class="muted small">Read from it: ' + esc(facts.join(' · ')) + '</div>' : (kind === 'Photo or scan' ? '<div class="muted small">A photo or scan with no words that could be read, so type in what matters.</div>' : '')) +
    (f.ocr ? '<div class="gnote warnnote">Read from a scan or photo: text recognition can misread a figure, so check each one against the file.</div>' : '') +
    (f.template ? '<div class="gnote">Read with your template "' + esc(f.template) + '".</div>' : '') +
    ((s.why || []).length ? '<div class="gnote">Suggested because ' + esc(s.why.join('; ')) + '.</div>' : '') +
    (f.bank_error ? '<div class="gnote warnnote">' + esc(f.bank_error) + '</div>' : '') +
    ((f.problems || []).length ? '<div class="gnote warnnote">The balance check did not agree on: ' + esc(f.problems.join(' ')) + ' Check these lines in the Bank screen after bringing it in.</div>' : '') +
    (f.corrected ? '<div class="gnote">' + f.corrected + ' line' + (f.corrected === 1 ? ' was' : 's were') + ' turned round (money in / out) so the balance agrees.</div>' : '') +
    ((f.notes || []).length ? '<div class="muted small">' + esc([].concat(f.notes).join(' ')) + '</div>' : '') +
    '<div class="gfields showmore">' + body + ibAutoLinks(it, action) + ibField('Note for the History (optional)', ibIn('reason', ''), true) + '</div>' +
    '<p class="muted" data-msg="' + it.id + '"></p><div class="row"><button class="primary" data-file="' + it.id + '">File it</button><button data-leave="' + it.id + '">Leave out</button>' +
    (isAdmin() ? '<button data-reread="' + it.id + '" title="Read it again, for example after teaching a template">Read again</button>' : '') +
    (kind !== 'Photo or scan' && action !== 'pay' && isAdmin() ? '<button data-teach="' + it.id + '" title="Click the figures on this document and say what each is; documents in the same layout are then read for you">Teach it this layout</button>' : '') +
    '</div></div></div>';
}

function ibElsewhere(e) {
  const rows = [['drive', e.drive, 'bills found in Google Drive'], ['mail', e.mail, 'emails from your contacts'],
    ['phone', e.phone, 'entries sent from the phone'], ['intake', e.intake, 'records from a records file']].filter(r => r[1]);
  if (!rows.length) return '';
  return '<div class="card ibelse"><h3>Also waiting for you</h3>' + rows.map(r => '<div class="missrow"><span><b>' + r[1] + '</b> ' + esc(r[2]) + '</span><button data-ibgo="' + r[0] + '">Look at them</button></div>').join('') + '</div>';
}

SCREEN_FN.inbox = async main => {
  const d = IB.d = await api('GET', 'docinbox');
  main.innerHTML = '<div class="hero"><div><h1>Add documents</h1><div class="sub">Drop any bill, statement, certificate, payslip, agreement or photo here. ' +
    'The program works out what it is, reads it and suggests where it belongs; you check each card and file it.</div></div></div>' +
    (isAdmin() ? '<label class="ibdrop" id="ibDrop"><input type="file" id="ibFile" multiple accept=".pdf,image/*,.csv,.txt,.xlsx,.xlsm,.json,.zip" hidden>' +
      '<b>Drop any file here</b><span>or click to choose. Bills, receipts, certificates, payslips and photos are read here. Bank statements (PDF, CSV or Excel), cashbooks, ' +
      'records files and update packs are sent to the right place for you. Everything stays on this PC.</span></label>' : '') + ibElsewhere(d.elsewhere || {}) +
    '<h2>Waiting <span class="muted small">' + d.waiting.length + '</span></h2>' +
    (d.waiting.length ? d.waiting.map(ibCard).join('') : '<p class="muted">Nothing waiting.</p>') +
    (d.done.length ? '<div class="card"><h2>Recently dealt with</h2>' + d.done.map(r => '<div class="missrow"><span>' + esc(r.name) + ' <span class="muted small">' +
      esc(r.kind + ' · ' + (r.status === 'filed' ? 'filed' : 'left out') + (r.reason ? ': ' + r.reason : '')) + '</span></span>' +
      (r.status === 'left_out' && isAdmin() ? '<button data-back="' + r.id + '">Put back</button>' : '') + '</div>').join('') + '</div>' : '');

  const drop = $('#ibDrop', main);
  if (drop) {
    $('#ibFile', main).onchange = e => ibUpload(e.target.files);
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => ibUpload(e.dataTransfer.files));
  }
  $$('[data-photo]', main).forEach(async el => {
    try { const r = await api('GET', 'docinbox?photo=' + el.dataset.photo); el.innerHTML = '<img alt="" src="data:' + r.mime + ';base64,' + r.b64 + '">'; }
    catch (x) { el.textContent = x.message; }
  });
  $$('[data-ibgo]', main).forEach(b => { b.onclick = () => { S.screen = b.dataset.ibgo; render(); }; });
  $$('[data-ibview]', main).forEach(b => { b.onclick = () => viewDoc(null, +b.dataset.ibview); });
  $$('[data-open]', main).forEach(b => { b.onclick = async () => { try { await api('POST', 'docinbox', { action: 'open', id: +b.dataset.open }); } catch (x) { toast(x.message, true); } }; });
  SCREEN_FN.inbox.wire(main);

  $$('[data-back]', main).forEach(b => { b.onclick = async () => {
    try { await api('POST', 'docinbox', { action: 'put_back', id: +b.dataset.back, reason: 'put back' }); render(); } catch (x) { toast(x.message, true); }
  }; });
};

SCREEN_FN.inbox.wire = main => {
  const d = IB.d;
  $$('.ibcard select[name="kind_of"]', main).forEach(sel => { if (sel._w) return; sel._w = 1; sel.onchange = () => {
    const card = sel.closest('.ibcard'), id = +card.dataset.id;
    IB.open[id] = { kind: sel.value };
    card.outerHTML = ibCard(d.waiting.find(w => w.id === id));
    SCREEN_FN.inbox.wire(main);
  }; });
  $$('[data-file]', main).forEach(b => { if (b._w) return; b._w = 1; b.onclick = async () => {
    const card = b.closest('.ibcard'), id = +b.dataset.file, it = d.waiting.find(w => w.id === id);
    const val = n => { const e = $('[name="' + n + '"]', card); return e ? e.value : ''; };
    const kind = val('kind_of'), action = (d.kinds[kind] || ['Other', 'document'])[1];
    const v = { action, property_id: val('property_id'), date: val('date') };
    if (val('link_to')) { const lt = val('link_to').split('|'); v.link_target = lt[0]; v.link_key = lt[1]; }
    if (v.property_id === 'household' && action === 'bill') v.action = 'document';
    v.no_link = $$('[data-al]', card).filter(c => !c.checked).map(c => c.dataset.al.split('|'));
    const ml = (it.links || {}).match_line;
    if (ml && $$('[data-al]', card).some(c => c.checked && c.dataset.al === 'bank_line|' + ml)) v.match_line = ml;
    if (action === 'bill') {
      const link = $('input[name="link_' + id + '"]:checked', card);
      Object.assign(v, { payee: val('payee'), amount: val('amount'), cat: val('cat'), link_entry_id: link ? link.value : '' });
      if (!v.link_entry_id && !v.cat && v.property_id !== 'household') { $('[data-msg="' + id + '"]', card).textContent = 'Choose what it was for.'; return; }
    } else if (action === 'cert') Object.assign(v, { cert_id: val('cert_id'), new_due: val('new_due'), kind: (d.kinds[kind] || [])[0] });
    else if (action === 'pay') Object.assign(v, { person_id: val('person_id'), kind: val('pay_kind'), employer: val('employer'), amount_p: val('amount_p'), tax_p: val('tax_p') });
    else if (action === 'bank') {
      Object.assign(v, { account_id: val('account_id'), kind: 'Other', title: '' });
      if (!v.account_id) { $('[data-msg="' + id + '"]', card).textContent = 'Choose the bank account.'; return; }
    } else Object.assign(v, { kind: val('doc_kind'), title: val('title') });
    if (kind === 'Mortgage statement') {
      Object.assign(v, { mortgage_id: val('mortgage_id'), balance: val('balance'), balance_date: val('balance_date') });
      const tick = $('[name="update_balance"]', card);
      if (tick && tick.checked) {
        if (!v.mortgage_id) { $('[data-msg="' + id + '"]', card).textContent = 'Choose the mortgage to update.'; return; }
        v.update_balance = 'yes';
      }
    }
    if (action !== 'pay' && action !== 'bank' && !v.property_id) { $('[data-msg="' + id + '"]', card).textContent = 'Choose the property.'; return; }
    try {
      const r = await api('POST', 'docinbox', { action: 'file', id, values: v, reason: val('reason') || ('checked: ' + it.name) });
      toast('Filed: ' + r.made.length + ' record' + (r.made.length === 1 ? '' : 's') + ' (can be put back from History of changes).');
      delete IB.open[id]; render();
    } catch (x) { $('[data-msg="' + id + '"]', card).textContent = x.message; }
  }; });
  $$('[data-teach]', main).forEach(b => { if (b._w) return; b._w = 1; b.onclick = () => teachLayout(+b.dataset.teach); });
  $$('[data-reread]', main).forEach(b => { if (b._w) return; b._w = 1; b.onclick = async () => {
    try { await api('POST', 'docinbox', { action: 'reread', id: +b.dataset.reread }); delete IB.open[+b.dataset.reread]; toast('Read again.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-leave]', main).forEach(b => { if (b._w) return; b._w = 1; b.onclick = async () => {
    const card = b.closest('.ibcard'), id = +b.dataset.leave;
    const reason = ($('[name="reason"]', card) || {}).value || '';
    try { await api('POST', 'docinbox', { action: 'leave', id, reason: reason || 'not needed' }); render(); } catch (x) { $('[data-msg="' + id + '"]', card).textContent = x.message; }
  }; });
};

/* the + Add chooser gains "Documents" first; the count of documents waiting shows in the menu */
GUIDE_LIST.unshift(['documents', 'Documents', 'Bills, statements, certificates, payslips, photos: dropped in and read for you']);
(function () {
  const run = runGuide;
  runGuide = async (kind, preset) => { if (kind === 'documents') { $('#modal').hidden = true; $('#modal').innerHTML = ''; S.screen = 'inbox'; return render(); } return run(kind, preset); };
})();
