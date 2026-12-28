/* BMPropertyOS 0.51.0: Compare with the accountants (Tax area). For one owner and tax year, type the accountants'
   figures (from their draft return or tax computation) beside the program's own, box by box. Each line shows Same,
   Rounding only or Differs, and a likely reason found by fixed rules from your records (bmpos/return_compare.py).
   Nothing here changes a figure in your records, and nothing is sent to HMRC. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'sa100') + 1, 0, ['compare', 'Compare with the accountants']);
NAV_ICON.compare = '⇄';
const CMP = { year: null, person: null, file: null, read: null, pdf: null };
const CMP_PILL = { 'Same': 'ok', 'Rounding only': 'ok', 'Differs': 'bad', 'Program has no figure': 'warn', 'Accountants only': 'warn', 'Not entered': '' };
const CMP_FORMS = [['SA105', 'SA105 UK property'], ['SA102', 'SA102 Employment (all jobs together)'], ['SA100', 'SA100 Interest and dividends'], ['Calculation', 'The tax calculation']];

const cmpMoney = p => (p < 0 ? '-' : '') + pounds(Math.abs(p));
/* 0.75.0: each record named in a reason opens its panel (js/42-links.js); plain words on the phone, which has no panel */
function cmpText(x) {
  let h = esc(x.text), from = 0;
  if (typeof PHONE !== 'undefined') return h;
  (x.items || []).forEach(i => {
    const w = esc(i.words), c = i.ref.indexOf(':'), at = h.indexOf(w, from);
    if (at < 0) return;
    const link = recLink(i.ref.slice(0, c), i.ref.slice(c + 1), i.words);
    h = h.slice(0, at) + link + h.slice(at + w.length);
    from = at + link.length;
  });
  return h;
}
const cmpIn = p => p == null ? '' : (p / 100).toFixed(2);

SCREEN_FN.compare = async main => {
  const qs = [];
  if (CMP.year) qs.push('year=' + encodeURIComponent(CMP.year));
  if (CMP.person) qs.push('person=' + CMP.person);
  const d = await api('GET', 'compare' + (qs.length ? '?' + qs.join('&') : ''));
  CMP.year = d.year; CMP.person = d.person_id;
  const years = d.tax_years.includes(d.year) ? d.tax_years : d.tax_years.concat([d.year]);
  let h = '<div class="hero"><div><div class="sub">When the accountants prepare the return</div><h1>Compare with the accountants</h1></div>' +
    '<div class="row">' + (d.people.length ? '<label>Owner <select id="cmpP">' + d.people.map(p => '<option value="' + p.id + '"' + (p.id === d.person_id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    '<label>Tax year <select id="cmpY">' + years.map(y => '<option' + (y === d.year ? ' selected' : '') + '>' + esc(y) + '</option>').join('') + '</select></label>' +
    '<button class="ghost noprint" id="cmpPrint">Print or save as PDF</button></div></div>';
  if (!d.people.length) { main.innerHTML = h + '<p>Add an owner on Owners and tax first.</p>'; return cmpWire(main, d); }
  const r = d.rep, s = r.summary;
  h += '<div class="card"><div class="row between"><h3>' + esc(r.person) + ', ' + esc(r.tax_year) + '</h3><div>' + pill('Working figures, not sent to HMRC', 'warn') + '</div></div>' +
    '<p class="big" id="cmpHead">' + esc(s.headline) + '</p>' +
    '<p>' + s.compared + ' line' + (s.compared === 1 ? '' : 's') + ' compared: ' + s.same + ' the same, ' + s.differs + ' different' +
    (s.unexplained ? ', <b>' + s.unexplained + ' with no reason found</b> (questions for the accountants)' : '') +
    (s.matched_off ? ', ' + s.matched_off + ' matched off by you' : '') +
    (s.program_missing ? ', ' + s.program_missing + ' where the program has no figure yet' : '') + '.' +
    (s.profit_difference_p ? ' The differences move the property profit by ' + esc(cmpMoney(s.profit_difference_p)) + '.' : '') + '</p>' +
    '<p class="small muted">Read the accountants\' figures from their PDF below, or type them from their draft return (SA100, SA105) or tax computation and press Save. ' +
    'Leave a box empty if they did not give it. Box figures on the return are whole pounds, so a difference under £1 is rounding. ' +
    'The program\'s own figures: ' + esc(r.program_why || 'not worked out yet') + '</p></div>';
  const canRead = isAdmin() && typeof PHONE === 'undefined';
  if (canRead) h += cmpReadCard(d);
  CMP_FORMS.forEach(([form, title]) => {
    const lines = r.lines.filter(l => l.form === form);
    h += '<div class="card"><h3>' + esc(title) + '</h3><table class="grid cmp"><thead><tr><th style="width:60px">Box</th><th>What</th><th class="num">Program</th>' +
      '<th class="num">Accountants</th><th class="num">Difference</th><th>Status</th><th>Likely reason</th></tr></thead><tbody>' +
      lines.map(l => '<tr' + (l.status === 'Not entered' ? ' class="muted"' : '') + '><td>' + esc(l.box) + '</td><td>' + esc(l.label) + '</td>' +
        '<td class="num">' + (l.app_p == null ? '<span class="muted">None yet</span>' : esc(pounds(l.app_p))) + '</td>' +
        '<td class="num">' + (isAdmin() ? '<input class="cmpIn" data-k="' + esc(l.key) + '" data-was="' + cmpIn(l.accountant_p) + '" value="' + cmpIn(l.accountant_p) + '" inputmode="decimal" style="width:110px;text-align:right">' : esc(pounds(l.accountant_p))) + '</td>' +
        '<td class="num">' + (l.difference_p ? esc((l.difference_p > 0 ? '+' : '') + cmpMoney(l.difference_p)) : '') + '</td>' +
        '<td>' + (l.status === 'Not entered' ? '' : pill(l.status, CMP_PILL[l.status])) + balPill(l) + '</td>' +
        '<td class="small">' + l.reasons.map(x => cmpText(x) + ' <span class="muted">(' + esc(x.sure) + ')</span>').join('<br>') +
        balText(l) + (l.source ? '<div class="muted">From: ' + esc(l.source) + '</div>' : '') + '</td></tr>').join('') +
      '</tbody></table></div>';
  });
  if (isAdmin()) h += '<div class="card noprint"><div class="row"><button id="cmpSave">Save the accountants\' figures</button>' +
    '<span class="small muted">Each change is kept in the History of changes and can be put back.</span></div></div>';
  h += '<div class="card"><p class="small muted">' + esc(r.note) + ' A difference is not a mistake by either side: the reasons are found by fixed rules ' +
    'from your own records and say how sure they are (Fits exactly, Likely, Possible). "Not a match" only names the nearest records to look at. Click a named record to open it. Press Match off on a line to tick what makes up its difference yourself. Box numbers as on the 2025-26 forms.</p></div>';
  main.innerHTML = h;
  cmpWire(main, d);
  balWire(main, d);
  if (canRead) cmpReadWire(d);
  const save = $('#cmpSave');
  if (save) save.onclick = async () => {
    const figs = {};
    main.querySelectorAll('.cmpIn').forEach(i => { if (i.value.trim() !== i.dataset.was) figs[i.dataset.k] = i.value.trim().replace(/[£,]/g, ''); });
    if (!Object.keys(figs).length) return toast('Nothing has changed.');
    const v = await ask('Save the accountants\' figures', Object.keys(figs).length + ' figure(s) changed.', [
      { name: 'source', label: 'Taken from (for example "Draft return, 12 January 2027")' },
      { name: 'reason', label: 'Reason', required: true, value: 'Accountants\' figures' }], 'Save');
    if (!v) return;
    try {
      const res = await api('POST', 'compare', { person_id: d.person_id, tax_year: d.year, figures: figs, source: v.source, reason: v.reason });
      toast(res.saved + ' saved. They can be put back from the History of changes.'); render();
    } catch (x) { toast(x.message, true); }
  };
};

function cmpWire(main, d) {
  const p = $('#cmpP'), y = $('#cmpY'), pr = $('#cmpPrint');
  if (p) p.onchange = () => { CMP.person = +p.value; CMP.read = null; render(); };
  if (y) y.onchange = () => { CMP.year = y.value; render(); };
  if (pr) pr.onclick = () => window.print();
}

/* 0.76.0: a return with no words in it (a scan, or "Print to PDF"). Each page is drawn here at 300 dots to the inch, in
   grey, and sent to the engine three at a time, where Tesseract reads it (bmpos/returnpics.py). Nothing is saved. */
async function cmpReadDrawn(file, d, say) {
  const lib = await pdfLib();
  let doc;
  try { doc = await lib.getDocument({ data: b64bytes(file.b64), isEvalSupported: false, useSystemFonts: true }).promise; } catch (x) {
    throw new Error(x && x.name === 'PasswordException' ? 'This PDF needs a password to open. Save a copy without one, or type the figures in.' : 'This PDF could not be opened. Type the figures in instead.');
  }
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  let job = null, r = null;
  try {
    for (let n = 1; n <= doc.numPages; n += 3) {
      const last = Math.min(doc.numPages, n + 2), sizes = [], files = [];
      for (let k = n; k <= last; k++) {
        say('This PDF has no words in it, so its pages are being read as pictures. Page ' + k + ' of ' + doc.numPages + '…');
        const page = await doc.getPage(k), base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(300 / 72, 4900 / base.width, 7400 / base.height) });
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: g, viewport: vp, intent: 'print' }).promise;
        const px = g.getImageData(0, 0, c.width, c.height).data, grey = new Uint8Array(c.width * c.height);
        for (let i = 0, j = 0; i < grey.length; i++, j += 4) grey[i] = (px[j] * 299 + px[j + 1] * 587 + px[j + 2] * 114) / 1000;
        const blob = await new Response(new Blob([grey]).stream().pipeThrough(new CompressionStream('deflate'))).blob();
        sizes.push([c.width, c.height]);
        files.push({ field: 'page' + (k - n), filename: 'page', b64: await fileToB64(blob) });
        page.cleanup();
      }
      r = await api('POST', 'returnpdf', { action: 'pages', job, first: n, total: doc.numPages, sizes, person_id: d.person_id, tax_year: d.year }, files);
      job = r.job;
    }
    return r;
  } catch (x) {
    api('POST', 'returnpdf', { action: 'stop' }).catch(() => { /* it is dropped after ten minutes anyway */ });
    throw x;
  } finally { c.width = c.height = 0; doc.destroy(); }
}

/* 0.74.0: read the figures from the tax return PDF (bmpos/returnread.py). The file is read in memory on this PC and
   not kept; only the tax figures listed below come back, and only the ticked ones are saved. */
function cmpReadCard(d) {
  const who = d.people.find(p => p.id === d.person_id).name;
  let h = '<div class="card noprint" id="cmpPdf"><h3>Read a tax return PDF</h3>' +
    '<p class="small">Only the tax figures in the lines below are picked up. Your National Insurance number, UTR, address, date of birth and bank details are not picked up or saved. ' +
    'The PDF is read on this PC and is not saved. It can be shown beside Match off until you close the program, sign out or read another. You see the figures before anything is saved.</p><div id="cmpKept"></div>';
  if (CMP.file && !CMP.read) {
    return h + '<p>The PDF you added is ready to read. Whose return is it?</p><div class="row"><button class="primary" id="cmpGo">Read it as ' + esc(who) + '\'s return</button>' +
      '<button id="cmpDrop">Cancel</button></div>' + (d.people.length > 1 ? '<p class="small muted">To read it for someone else, change Owner at the top first.</p>' : '') + '</div>';
  }
  if (!CMP.read) return h + '<label class="filebtn">Choose the PDF for ' + esc(who) + ' <input type="file" id="cmpFile" accept="application/pdf,.pdf"></label></div>';
  const r = CMP.read, found = r.lines.filter(l => l.state === 'found'), empty = r.lines.filter(l => l.state === 'empty'), missing = r.lines.filter(l => l.state === 'missing');
  const warn = t => '<div class="gnote warnnote">' + esc(t) + '</div>';
  const year = r.known_year ? r.tax_year : d.year;
  h += '<p><b>' + found.length + ' figure' + (found.length === 1 ? '' : 's') + ' read</b> for ' + esc(r.person) + ', ' + esc(r.tax_year || 'tax year not found') + '. Nothing is saved yet.</p>';
  if (!r.tax_year) h += warn('The tax year could not be read from the PDF. The figures will be saved to ' + d.year + ': check that is right.');
  else if (!r.known_year) h += warn('This return is for ' + r.tax_year + ', a year the program does not hold, so it cannot be saved.');
  else if (r.tax_year !== d.year) h += warn('This return is for ' + r.tax_year + ', not ' + d.year + '. The figures will be saved to ' + r.tax_year + '.');
  if (r.name_found === false) h += warn(r.person + '\'s name was not found in the PDF. Check it is their return and not someone else\'s.');
  if (r.scan) h += '<div class="gnote">There are no words in this PDF, so its pages were read as pictures. Each figure was read twice: those where both readings agreed are ticked, and any other is left for you to check. Please compare them with the return before you save.</div>';
  r.warnings.forEach(w => { h += warn(w); });
  const box = l => esc((l.form === 'Calculation' ? 'Tax calculation' : l.form) + (l.box ? ' box ' + l.box.split(' ').pop() : ''));
  const row = (l, ticked) => '<tr><td><input type="checkbox" class="cmpTick" data-k="' + esc(l.key) + '" data-v="' + cmpIn(l.amount_p == null ? 0 : l.amount_p) + '"' + (ticked ? ' checked' : '') + ' aria-label="Save ' + esc(l.label) + '"></td>' +
    '<td>' + box(l) + '</td><td>' + esc(l.label) + '</td><td class="num">' + (l.amount_p == null ? 'Empty' : esc(cmpMoney(l.amount_p))) + '</td><td class="small">' +
    [l.note, l.check && 'Check: ' + l.check, l.was_p != null && l.was_p !== (l.amount_p || 0) && 'Replaces ' + cmpMoney(l.was_p)].filter(Boolean).map(esc).join('<br>') + '</td></tr>';
  h += '<table class="grid cmp"><thead><tr><th style="width:64px">Save</th><th style="width:150px">Where</th><th>What</th><th class="num">On the return</th><th>Notes</th></tr></thead><tbody>' +
    found.map(l => row(l, !l.check)).join('') + empty.map(l => row(l, false)).join('') + '</tbody></table>';
  if (empty.length) h += '<p class="small muted">A box marked Empty has nothing in it on the return. Tick it to save it as £0.00.</p>';
  if (missing.length) h += '<details><summary>' + missing.length + ' line' + (missing.length === 1 ? '' : 's') + ' not found in the PDF</summary><p class="small">' + missing.map(l => box(l) + ' ' + esc(l.label)).join('<br>') + '</p></details>';
  return h + '<div class="row"><button class="primary" id="cmpReadSave" data-year="' + esc(year) + '"' + (r.tax_year && !r.known_year ? ' disabled' : '') + '>Save the ticked figures to ' + esc(year) + '</button><button id="cmpDrop">Discard</button></div></div>';
}

function cmpReadWire(d) {
  const f = $('#cmpFile'), go = $('#cmpGo'), drop = $('#cmpDrop'), sv = $('#cmpReadSave');
  const readIt = async file => {
    if (CMP.busy) return;
    const card = $('#cmpPdf');
    CMP.busy = true;
    card.querySelectorAll('button,input').forEach(b => { b.disabled = true; });
    const say = document.createElement('p');
    say.id = 'cmpBusy'; say.setAttribute('role', 'status'); say.textContent = 'Reading the PDF…';
    card.appendChild(say);
    try {
      let r = await api('POST', 'returnpdf', { action: 'read', person_id: d.person_id, tax_year: d.year }, [{ field: 'file0', filename: 'return.pdf', b64: file.b64 }]);
      if (r.draw) r = await cmpReadDrawn(file, d, t => { say.textContent = t; });
      CMP.read = r; balKeep(file.b64, r, d);
    } catch (x) { toast(x.message, true); }
    CMP.busy = false; CMP.file = null;
    if (S.screen === 'compare') render();
  };
  if (f) f.onchange = async () => {
    if (!f.files.length) return;
    if (f.files[0].size > 20 * 1024 * 1024) return toast('That PDF is over 20 MB.', true);
    readIt({ b64: await fileToB64(f.files[0]) });
  };
  if (go) go.onclick = () => readIt(CMP.file);
  if (drop) drop.onclick = () => { CMP.file = CMP.read = CMP.pdf = null; render(); };
  if (sv) sv.onclick = async () => {
    const figs = {};
    $$('.cmpTick').forEach(t => { if (t.checked) figs[t.dataset.k] = t.dataset.v; });
    if (!Object.keys(figs).length) return toast('Tick at least one figure.', true);
    try {
      const res = await api('POST', 'compare', { person_id: CMP.read.person_id, tax_year: sv.dataset.year, figures: figs, source: CMP.read.source, reason: 'read from the tax return PDF and ticked' });
      CMP.year = sv.dataset.year; CMP.read = null;
      toast(res.saved + ' saved. They can be put back from the History of changes.'); render();
    } catch (x) { toast(x.message, true); }
  };
  /* a return dropped on Add documents before 0.74.0 is still stored there */
  api('GET', 'returnpdf').then(k => {
    const at = $('#cmpKept'); if (!at || !k.kept.length) return;
    at.innerHTML = k.kept.map(x => '<div class="gnote warnnote">"' + esc(x.name) + '" was added on ' + esc(ukDate(x.added)) + ' and looks like tax papers. The file and its first words are still stored in Add documents. ' +
      '<button data-forget="' + x.id + '">Remove it</button></div>').join('');
    $$('[data-forget]', at).forEach(b => { b.onclick = async () => {
      const v = await ask('Remove this file from the program?', 'The stored copy and the words read from it are deleted from this PC and cannot be put back. Your own copy of the PDF is not touched. Backups already made may still hold it.', [], 'Remove it');
      if (!v) return;
      try { await api('POST', 'returnpdf', { action: 'forget', id: +b.dataset.forget }); toast('Removed.'); render(); } catch (x) { toast(x.message, true); }
    }; });
  }).catch(() => { /* nothing to show */ });
}
