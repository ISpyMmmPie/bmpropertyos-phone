/* BMPropertyOS 0.4.0: Import money in and out from a spreadsheet (.xlsx) or a bank statement (CSV).
   Three steps: choose the file, say which columns are which, then tick the rows to save. Nothing is saved until
   Save is pressed; every saved row is in the History of changes and can be put back. */
'use strict';

const IM = { file: null, pv: null, res: null };

SCREEN_FN.import = async main => {
  await loadP();
  const props = P.data.properties.map(p => [p.id, p.ref || p.address]);
  if (!isAdmin()) { main.innerHTML = '<h1>Import money</h1><p>Only an administrator can import.</p>'; return; }
  main.innerHTML = '<h1>Import money</h1><div class="card"><h3>1. Choose the file</h3>' +
    '<p class="muted">An Excel workbook (.xlsx), such as a yearly cashbook, or a bank statement saved as CSV. The file is only read: nothing in it is changed, and nothing is saved here until you tick the rows and press Save.</p>' +
    (props.length ? '<input type="file" id="imFile" accept=".xlsx,.csv,.txt" style="width:auto">' : '<p class="pill warn">Add a property first.</p>') +
    (IM.file ? ' <span class="muted">' + esc(IM.file.filename) + '</span>' : '') + '</div><div id="imStep2"></div><div id="imStep3"></div>';
  const f = $('#imFile');
  if (f) f.onchange = async () => {
    const file = f.files[0];
    if (!file) return;
    IM.file = { field: 'file0', filename: file.name, b64: await fileToB64(file) };
    IM.res = null;
    try { IM.pv = await api('POST', 'import', { action: 'preview' }, [IM.file]); step2(props); } catch (x) { toast(x.message, true); }
  };
  if (IM.pv) step2(props);
  if (IM.res) step3();
};

function step2(props) {
  const pv = IM.pv;
  const sh = pv.sheets.find(s => s.name === IM.sheet) || pv.sheets.find(s => s.rows > 1) || pv.sheets[0];
  IM.sheet = sh.name;
  const known = sh.remembered;                          // 0.5.0: a layout remembered from an earlier file
  if (known && IM.knownFor !== pv.sha + sh.name) {
    IM.knownFor = pv.sha + sh.name;
    IM.outNeg = known.out_negative;
    if (known.property_id) IM.prop = known.property_id;
  }
  const lay =Object.assign({}, sh.layout, IM.layout && IM.layoutFor === sh.name ? IM.layout : {});
  const colOpts = [['', '(none)']].concat(sh.columns.map(c => [c.i, c.name]));
  const sel = (name, value, opts) => '<select name="' + name + '" style="width:auto">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value == null ? '' : value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  $('#imStep2').innerHTML = '<div class="card"><h3>2. Which columns are which</h3>' +
    (known ? '<p>' + pill('Recognised', 'ok') + ' These are the columns remembered as <b>' + esc(known.name) + '</b>. Check them against the sample below.</p>'
      : '<p class="muted">The program has guessed from the headings: check them against the sample below.</p>') + '<div class="kv">' +
    '<div>Sheet</div><div>' + sel('sheet', sh.name, pv.sheets.map(s => [s.name, s.name + ' (' + s.rows + ' rows)'])) + '</div>' +
    '<div>Headings are on row</div><div><input name="header_row" value="' + esc(lay.header_row || 1) + '" style="width:80px"></div>' +
    pv.fields.map(fd => '<div>' + esc(fd.label) + '</div><div>' + sel(fd.key, lay[fd.key], colOpts) + '</div>').join('') +
    '<div>In the amount column, money out is</div><div>' + sel('out_negative', IM.outNeg === false ? 'no' : 'yes', [['yes', 'negative (−150.00)'], ['no', 'positive (costs only)']]) + '</div>' +
    '<div>Property</div><div>' + sel('property_id', IM.prop || (props[0] || [''])[0], props) + '</div>' +
    '<div>Tax year (to spot dates in the wrong year)</div><div>' + sel('tax_year', IM.year || P.year, [['', '(any)']].concat(P.data.tax_years.map(y => [y, y]))) + '</div>' +
    '<div>Remember these columns</div><div><label class="row inline"><input type="checkbox" id="imRemember"' + (known ? '' : ' checked') + ' style="width:auto"> for files with the same headings, as ' +
    '<input id="imRememberName" value="' + esc(known ? known.name : (IM.file.filename.replace(/\.[^.]+$/, '') + ' layout')) + '" style="width:220px"></label></div></div>' +
    '<h3>Sample (from the heading row)</h3><div style="overflow:auto"><table class="grid"><thead><tr>' + sh.columns.map(c => '<th>' + esc(c.name.split(':')[0]) + '</th>').join('') + '</tr></thead><tbody>' +
    sh.sample.map(r => '<tr>' + sh.columns.map(c => '<td>' + esc(r[c.i] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' +
    '<p><button class="primary" id="imPropose">Show the rows</button></p></div>';
  $('#imStep2 select[name="sheet"]').onchange = e => { IM.sheet = e.target.value; IM.layout = null; step2(props); };
  $('#imPropose').onclick = async () => {
    const v = {};
    $$('#imStep2 select, #imStep2 input').forEach(el => { if (el.name) v[el.name] = el.value; });
    IM.layout = {}; IM.layoutFor = v.sheet;
    ['header_row'].concat(pv.fields.map(x => x.key)).forEach(k => { if (v[k] !== '') IM.layout[k] = v[k]; });
    IM.prop = v.property_id; IM.year = v.tax_year; IM.outNeg = v.out_negative === 'yes';
    try {
      const remember = $('#imRemember').checked;
      IM.res = await api('POST', 'import', { action: 'propose', sheet: v.sheet, layout: IM.layout, property_id: v.property_id, tax_year: v.tax_year, out_negative: IM.outNeg,
        remember, remember_name: $('#imRememberName').value }, [IM.file]);
      if (IM.res.remembered) toast('Columns remembered: the next file with the same headings will be set up for you.');
      step3();
    } catch (x) { toast(x.message, true); }
  };
}

function step3() {
  const rows = IM.res.rows;
  const cats = [['skip', '(leave out)']].concat(P.data.categories.map(c => [c.code, c.label]));
  const ten = P.data.tenancies.filter(t => String(t.property_id) === String(IM.prop));
  const tenOpts = [['', '(none)']].concat(ten.map(t => [t.id, t.tenants]));
  const opt = (opts, v) => opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');
  $('#imStep3').innerHTML = '<div class="card"><h3>3. Tick the rows to save</h3>' +
    '<p class="muted">' + IM.res.counts.total + ' rows read, ' + IM.res.counts.ticked + ' ticked, ' + IM.res.counts.flagged + ' with a note. Rows with a note are left unticked when they need a look. ' +
    'Change a date, category or amount here before saving; the file is not changed. Amounts are whole amounts: each owner\'s share comes from the ownership shares.</p>' +
    '<p><button id="imAll">Tick all with a category</button> <button id="imNone">Untick all</button></p>' +
    '<div style="overflow:auto"><table class="grid" id="imGrid"><thead><tr><th></th><th>Row</th><th>Date</th><th>Description</th><th>Amount £</th><th>Category</th><th>Tenancy</th><th>Notes</th></tr></thead><tbody>' +
    rows.map((r, i) => '<tr data-i="' + i + '"' + (r.flags.length ? ' class="flag"' : '') + '><td><input type="checkbox" name="tick"' + (r.tick ? ' checked' : '') + (r.amount_p == null ? ' disabled' : '') + '></td>' +
      '<td class="num">' + r.row + '</td><td><input name="date" value="' + esc(ukDate(r.date)) + '" style="width:105px">' +
      (r.suggest_date ? '<br><a data-sug="' + i + '">use ' + esc(ukDate(r.suggest_date)) + '</a>' : '') + '</td>' +
      '<td><input name="description" value="' + esc(r.description) + '" style="width:220px"></td>' +
      '<td><input name="amount" value="' + (r.amount_p == null ? '' : (r.amount_p / 100).toFixed(2)) + '" style="width:95px" class="num"></td>' +
      '<td><select name="cat" style="width:230px">' + opt(cats, r.cat) + '</select></td>' +
      '<td><select name="tenancy_id" style="width:130px">' + opt(tenOpts, r.tenancy_id) + '</select></td>' +
      '<td class="small">' + r.flags.map(esc).join('<br>') + '</td></tr>').join('') + '</tbody></table></div>' +
    '<p class="row"><button class="primary" id="imSave">Save the ticked rows</button><span class="muted" id="imCount"></span></p></div>';
  const count = () => { $('#imCount').textContent = $$('#imGrid input[name="tick"]:checked').length + ' ticked'; };
  count();
  $$('#imGrid input[name="tick"]').forEach(c => { c.onchange = count; });
  $$('[data-sug]').forEach(a => { a.onclick = () => { const tr = a.closest('tr'); $('input[name="date"]', tr).value = ukDate(rows[+a.dataset.sug].suggest_date); a.remove(); }; });
  $('#imAll').onclick = () => { $$('#imGrid tbody tr').forEach(tr => { const c = $('input[name="tick"]', tr); if (!c.disabled && $('select[name="cat"]', tr).value !== 'skip') c.checked = true; }); count(); };
  $('#imNone').onclick = () => { $$('#imGrid input[name="tick"]').forEach(c => { c.checked = false; }); count(); };
  $('#imSave').onclick = async () => {
    const pick = $$('#imGrid tbody tr').filter(tr => $('input[name="tick"]', tr).checked).map(tr => {
      const r = rows[+tr.dataset.i];
      return { row: r.row, source: r.source, date: $('input[name="date"]', tr).value, description: $('input[name="description"]', tr).value,
        amount: $('input[name="amount"]', tr).value, cat: $('select[name="cat"]', tr).value, tenancy_id: $('select[name="tenancy_id"]', tr).value };
    });
    if (!pick.length) { toast('Tick at least one row.', true); return; }
    try {
      const r = await api('POST', 'import', { action: 'save', property_id: IM.prop, rows: pick }, [IM.file]);
      toast(r.saved + ' rows saved. Each can be put back from the History of changes.');
      IM.res = null; IM.pv = null; IM.file = null;
      S.screen = 'money'; render();
    } catch (x) { toast(x.message, true); }
  };
}


/* 0.22.1: Google Drive inbox. Sync looks through the chosen Drive folder (read only) and lists each new photo or PDF
   with the figures read from it. Check or change the figures, tick, and bring in with a reason: the cost goes into
   Money in and out (or is linked to the bill already there) and the file is kept. Nothing is recorded without a tick. */
SCREENS.splice(SCREENS.findIndex(s => s[0] === 'import') + 1, 0, ['drive', 'Google Drive inbox']);
NAV_GROUPS.find(g => g[0] === 'Money')[1].splice(NAV_GROUPS.find(g => g[0] === 'Money')[1].indexOf('import') + 1, 0, 'drive');
NAV_ICON.drive = '⇵';
const DI = { d: null, folders: null, folderName: '', edits: {}, ticked: new Set(), busy: false, show: '', result: null };

function diVal(it) {
  const f = it.figures || {}, s = it.suggest || {}, e = DI.edits[it.id] || {};
  const pick = (k, v) => (k in e ? e[k] : v);
  return {
    property_id: pick('property_id', s.property_id ? String(s.property_id) : ''),
    cat: pick('cat', s.cat || ''), date: pick('date', f.date || it.modified || ''),
    amount: pick('amount', f.total_p != null ? poundsRaw(f.total_p) : ''), payee: pick('payee', f.supplier || ''),
    job_id: pick('job_id', ''), link_entry_id: pick('link_entry_id', ''),
  };
}

SCREEN_FN.drive = async main => {
  const d = DI.d = await api('GET', 'driveinbox');
  const c = d.counts || {};
  let h = '<div class="hero"><div><div class="sub">Bills and receipts kept in Google Drive</div><h1>Google Drive inbox</h1></div>' +
    '<div class="sub">' + (d.items.length ? d.items.length + ' waiting' : 'Nothing waiting') + (c.brought_in ? ' · ' + c.brought_in + ' brought in' : '') + (c.left_out ? ' · ' + c.left_out + ' left out' : '') + '</div></div>';
  if (!d.connected || !d.can_drive) {
    main.innerHTML = h + '<div class="card"><p>Connect to Google with Drive allowed first, on the <a data-go="google">Google account</a> screen.</p></div>';
    $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
    return;
  }
  h += '<div class="card"><h3>Folder to sync</h3>' +
    (d.folder.id ? '<p>' + pill(d.folder.name || 'Drive folder', 'ok') + ' and its folders inside it (up to 4 deep). Drive is only read: nothing there is moved or changed.</p>' : '<p>Choose the Drive folder where you keep bills and receipts.</p>') +
    (isAdmin() ? '<div class="row"><input id="diFolder" value="' + esc(DI.folderName) + '" style="max-width:300px" placeholder="Folder name"><button id="diFind">Find folders</button>' +
      (d.folder.id ? '<button class="primary" id="diSync">Sync now</button>' : '') + '</div>' : '') +
    (DI.folders ? (DI.folders.length ? '<div class="row" style="flex-wrap:wrap;margin-top:8px">' + DI.folders.map(f => '<button data-difolder="' + esc(f.id) + '">' + esc(f.name) + '</button>').join('') + '</div>' : '<p class="muted">No folder with that name.</p>') : '') +
    '<p class="muted small">Each sync lists new photos and PDFs and reads the figures from up to ' + d.per_sync + ' of them. Files are only kept in BMPropertyOS once you bring them in.</p></div>';

  if (DI.result) h += '<div class="card"><h3>Last bring in</h3>' + DI.result + '<div class="row"><button id="diResOk">Close</button></div></div>';
  if (d.items.length) {
    const paths = [...new Set(d.items.map(it => it.path || ''))].sort();
    if (DI.show && !paths.includes(DI.show)) DI.show = '';
    const shown = d.items.filter(it => !DI.show || (it.path || '') === DI.show);
    const props = [['', 'Choose…']].concat(d.properties.map(p => [String(p.id), p.name]));
    const cats = [['', 'Choose…'], [d.file_only, 'Keep the file only (no cost)']].concat(d.cats.map(x => [x.code, x.label]));
    const opt = (list, v) => list.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');
    h += '<div class="card"><h3>Waiting to be brought in</h3><p class="muted small">The figures are read from each file: check them before ticking. ' +
      'A property and category are suggested from earlier bills from the same supplier. If the bill is already in Money in and out (from a bank import, say), choose it under <b>Bill already recorded</b> so it is not counted twice.</p>' +
      (isAdmin() ? '<div class="row" style="margin-bottom:8px"><select id="diShow" style="width:auto;max-width:260px"><option value="">All folders (' + d.items.length + ')</option>' + paths.map(p => '<option value="' + esc(p) + '"' + (p === DI.show ? ' selected' : '') + '>' + esc(p || 'Top folder') + ' (' + d.items.filter(it => (it.path || '') === p).length + ')</option>').join('') + '</select>' +
        '<button id="diTickAll">Tick all shown</button><button id="diUntick">Untick all</button>' +
        '<select id="diBulkProp" style="width:auto;max-width:260px"><option value="">Property for all ticked…</option>' + d.properties.map(p => '<option value="' + p.id + '">' + esc(p.name) + '</option>').join('') + '</select>' +
        '<select id="diBulkCat" style="width:auto;max-width:260px"><option value="">Category for all ticked…</option><option value="' + d.file_only + '">Keep the file only (no cost)</option>' + d.cats.map(x => '<option value="' + esc(x.code) + '">' + esc(x.label) + '</option>').join('') + '</select><button id="diBulk">Apply</button>' +
        '<span class="muted small" id="diCount">' + DI.ticked.size + ' ticked</span></div>' : '') +
      '<div class="gridwrap"><table class="grid"><thead><tr><th style="width:34px"></th><th style="width:230px">File</th><th style="width:150px">Read from it</th><th style="width:150px">Property</th><th style="width:170px">Category</th>' +
      '<th style="width:130px">Date</th><th style="width:100px">Amount £</th><th style="width:170px">Paid to</th><th style="width:150px">Repair job</th><th style="width:210px">Bill already recorded</th></tr></thead><tbody>' +
      shown.map(it => {
        const v = diVal(it), f = it.figures, linking = !!v.link_entry_id;
        if (it.not_bill) v.cat = d.file_only;
        const jobs = [['', '']].concat(d.jobs.filter(j => !v.property_id || String(j.property_id) === v.property_id).map(j => [String(j.id), j.title]));
        const free = it.look_alike.filter(e => !e.has_doc), kept = it.look_alike.filter(e => e.has_doc);
        const like = [['', free.length ? 'No: record it as new' : 'None found']].concat(free.map(e => [String(e.id), ukDate(e.date) + ' ' + pounds(e.amount_p) + ' ' + (e.payee || '')]));
        const read = !f ? pill('Not read yet', 'warn') : f.error ? pill('Could not read', 'warn') + '<div class="small muted">' + esc(f.error) + '</div>'
          : f.photo ? '<span class="small muted">A photo: type the figures</span>'
          : '<div class="small"' + (f.notes && f.notes.length ? ' title="' + esc(f.notes.join(' ')) + '"' : '') + '>' + esc(f.kind || '') + (f.number ? ' ' + esc(f.number) : '') + '<br>' + (f.total_p != null ? '<b>' + pounds(f.total_p) + '</b>' : 'no total found') + (f.vat_p ? ' (VAT ' + pounds(f.vat_p) + ')' : '') + (f.date ? ' · ' + ukDate(f.date) : '') + '</div>' +
            (f.kept_as ? pill('Kept already: ' + f.kept_as, 'warn') : '');
        const warn = (it.not_bill ? '<div>' + pill('Not a bill: ' + it.not_bill, 'bad') + '</div>' : '') + (it.warn ? '<div class="small" style="color:var(--warn)">' + esc(it.warn) + '</div>' : '') + (free.length ? '<div>' + pill('Same amount already recorded: see the last column', 'warn') + '</div>' : '') + (kept.length ? '<div>' + pill('Probably a double: ' + kept.map(e => ukDate(e.date) + ' ' + pounds(e.amount_p) + ' ' + (e.payee || '')).join('; ') + ' is already recorded with its file. Leave this out.', 'bad') + '</div>' : '') +
          (/^(undone|waits)/.test(it.reason || '') ? '<div class="small muted">' + esc(it.reason) + '</div>' : '');
        return '<tr data-di="' + it.id + '"><td>' + (isAdmin() ? '<input type="checkbox" data-ditick="' + it.id + '"' + (DI.ticked.has(it.id) ? ' checked' : '') + '>' : '') + '</td>' +
          '<td><a href="' + esc(it.link) + '" target="_blank" rel="noopener">' + esc(it.name) + '</a><div class="small muted">' + esc(it.path || '') + (it.modified ? ' · ' + ukDate(it.modified) : '') + '</div></td>' +
          '<td>' + read + warn + '</td>' +
          '<td><select data-k="property_id">' + opt(props, v.property_id) + '</select>' + (it.suggest && it.suggest.why ? '<div class="small muted">' + esc(it.suggest.why) + '</div>' : '') + '</td>' +
          '<td><select data-k="cat"' + (linking || it.not_bill ? ' disabled' : '') + '>' + opt(cats, v.cat) + '</select></td>' +
          '<td><input type="date" data-k="date" value="' + esc(v.date) + '"' + (linking ? ' disabled' : '') + '></td>' +
          '<td><input data-k="amount" value="' + esc(v.amount) + '" class="num"' + (linking ? ' disabled' : '') + '></td>' +
          '<td><input data-k="payee" value="' + esc(v.payee) + '"' + (linking ? ' disabled' : '') + '></td>' +
          '<td><select data-k="job_id">' + opt(jobs, v.job_id) + '</select></td>' +
          '<td><select data-k="link_entry_id">' + opt(like, v.link_entry_id) + '</select></td></tr>';
      }).join('') + '</tbody></table></div>' +
      (isAdmin() ? '<div class="row" style="margin-top:8px"><button class="primary" id="diIn">Bring in ticked…</button><button id="diOut">Leave ticked out…</button>' +
        '<span class="muted small">Choose a category for each file, or Keep the file only (kept as a document, no cost recorded).</span></div>' : '') + '</div>';
  } else if (d.folder.id) {
    h += '<div class="card"><p class="muted">Nothing waiting. Press <b>Sync now</b> to look for new files.</p></div>';
  }
  /* 0.22.4: files kept with no cost recorded can go back to the list, to record their cost */
  if (d.kept_only && d.kept_only.length) {
    h += '<div class="card"><h3>Kept as files only (no cost recorded)</h3><p class="muted small">These were brought in without a category, so no cost went into Money in and out. ' +
      'Tick the ones that are bills and press <b>Back to the list</b>: they return to the list above (the kept copy is archived) to be brought in again with a category and amount.</p>' +
      '<table class="grid"><thead><tr><th style="width:34px"></th><th>File</th><th style="width:160px">Read from it</th></tr></thead><tbody>' +
      d.kept_only.map(k => { const f = k.read ? JSON.parse(k.read) : null;
        return '<tr><td>' + (isAdmin() ? '<input type="checkbox" data-dikept="' + k.id + '">' : '') + '</td><td><a href="' + esc(k.link) + '" target="_blank" rel="noopener">' + esc(k.name) + '</a><div class="small muted">' + esc(k.path || '') + '</div></td>' +
          '<td class="small">' + (f && f.total_p != null ? pounds(f.total_p) + (f.date ? ' · ' + ukDate(f.date) : '') : 'not read yet: read again when back in the list') + '</td></tr>'; }).join('') + '</tbody></table>' +
      (isAdmin() ? '<div class="row" style="margin-top:8px"><button id="diKeptAll">Tick all</button><button class="primary" id="diBack">Back to the list…</button></div>' : '') + '</div>';
  }  /* 0.22.2: bills from suppliers in Contacts go in at each sync without a tick (the owner's choice); each can be undone */
  if (d.folder.id) {
    const propName = id => (d.properties.find(p => p.id === id) || {}).name || '';
    h += '<div class="card"><h3>Brought in automatically</h3><p>' + (d.auto_on ? pill('On', 'ok') + ' A bill from a supplier in Contacts goes into Money in and out at each sync, without a tick.'
        : pill('Off', '') + ' Every bill waits for a tick.') + (isAdmin() ? ' <button id="diAuto">' + (d.auto_on ? 'Turn off…' : 'Turn on…') + '</button>' : '') + '</p>' +
      '<p class="muted small">Only when all of it is certain: a PDF bill (not a quote) with its total and date read, a supplier that matches one contact, the property known (from the contact, ' +
      'the supplier\'s last bill, or your only property), the category known (all the supplier\'s earlier bills in one category, or else the contact\'s role), and no bill for the same amount already recorded. ' +
      'Letting agents and lenders are never automatic. Anything else waits above.</p>' +
      (d.auto.length ? '<table class="grid"><thead><tr><th style="width:110px">Date</th><th style="width:100px">Property</th><th style="width:100px" class="num">Amount</th><th>Paid to</th><th style="width:250px">Category</th><th>File</th><th style="width:90px"></th></tr></thead><tbody>' +
        d.auto.map(a => '<tr><td>' + esc(ukDate(a.date)) + '</td><td>' + esc(propName(a.property_id)) + '</td><td class="num">' + pounds(a.amount_p) + '</td><td>' + esc(a.payee || '') + '</td>' +
          '<td>' + esc(a.cat_label || '') + (a.role_cat ? ' ' + pill('from the contact\'s role: check', 'warn') : '') + '</td>' +
          '<td><a href="' + esc(a.link) + '" target="_blank" rel="noopener">' + esc(a.name) + '</a></td>' +
          '<td>' + (isAdmin() ? '<button data-diundo="' + a.id + '">Undo…</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
        : '<p class="muted">None yet.</p>') + '</div>';
  }
  main.innerHTML = h;
  const keptAll = $('#diKeptAll');
  if (keptAll) keptAll.onclick = () => { $$('[data-dikept]', main).forEach(c => { c.checked = true; }); };
  const back = $('#diBack');
  if (back) back.onclick = async () => {
    const ids = $$('[data-dikept]', main).filter(c => c.checked).map(c => +c.dataset.dikept);
    if (!ids.length) return toast('Tick the files first.', true);
    const v = await ask('Back to the list: ' + ids.length + ' file' + (ids.length === 1 ? '' : 's'), 'Each goes back to the list above to be brought in again with a category and amount. The kept copy is archived (it can be put back from the History of changes).', [{ name: 'reason', label: 'Reason', required: true }], 'Back to the list');
    if (!v) return;
    try { const r = await api('POST', 'driveinbox', { action: 'put_back', ids, reason: v.reason }); toast(r.put_back + ' back in the list. Press Sync now to read any not read yet.'); render(); } catch (x) { toast(x.message, true); }
  };  const autoBtn = $('#diAuto');
  if (autoBtn) autoBtn.onclick = async () => {
    const on = !d.auto_on;
    const v = await ask(on ? 'Bring in bills from suppliers in Contacts' : 'Stop bringing in bills automatically', on ? 'At each sync, a bill from a supplier in Contacts goes into Money in and out without a tick, when all of it is certain.' : 'Every bill will wait in the list for a tick.', [{ name: 'reason', label: 'Reason', required: true }], on ? 'Turn on' : 'Turn off');
    if (!v) return;
    try { await api('POST', 'driveinbox', { action: 'set_auto', on, reason: v.reason }); render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-diundo]', main).forEach(b => { b.onclick = async () => {
    const a = d.auto.find(x => x.id === +b.dataset.diundo);
    const v = await ask('Undo this bill', esc(a.name) + ': ' + pounds(a.amount_p) + ' to ' + esc(a.payee || '') + '. The entry in Money in and out and the kept file are archived (both can be put back from the History of changes). The file waits in the list above and will not go in automatically again.', [{ name: 'reason', label: 'Reason', required: true }], 'Undo');
    if (!v) return;
    try { await api('POST', 'driveinbox', { action: 'undo_auto', id: a.id, reason: v.reason }); toast('Undone.'); render(); } catch (x) { toast(x.message, true); }
  }; });

  const find = $('#diFind');
  if (find) find.onclick = async () => {
    DI.folderName = $('#diFolder').value;
    try { DI.folders = (await api('POST', 'driveinbox', { action: 'folders', name: DI.folderName })).folders; render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-difolder]', main).forEach(b => { b.onclick = async () => {
    const f = DI.folders.find(x => x.id === b.dataset.difolder);
    const v = await ask('Sync this folder', 'Files in <b>' + esc(f.name) + '</b> and its folders will be listed here when you press Sync now.', [{ name: 'reason', label: 'Reason', value: 'folder where bills are kept' }], 'Use this folder');
    if (!v) return;
    try { await api('POST', 'driveinbox', { action: 'set_folder', id: f.id, name: f.name, reason: v.reason }); DI.folders = null; toast('Folder chosen.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  const sync = $('#diSync');
  if (sync) sync.onclick = async () => {
    if (DI.busy) return;
    DI.busy = true; sync.disabled = true; sync.textContent = 'Syncing…';
    try {
      const r = await api('POST', 'driveinbox', { action: 'sync' });
      toast(r.files + ' files looked at: ' + r.added + ' new, ' + r.read + ' read' + (r.later ? ', ' + r.later + ' to read next sync' : '') + (r.failed ? ', ' + r.failed + ' could not be fetched' : '') + (r.auto && r.auto.length ? ', ' + r.auto.length + ' brought in automatically (suppliers in Contacts)' : '') + '.');
    } catch (x) { toast(x.message, true); }
    DI.busy = false; render();
  };
  $$('tr[data-di]', main).forEach(tr => {
    const id = +tr.dataset.di;
    $$('[data-k]', tr).forEach(el => { el.onchange = () => {
      DI.edits[id] = Object.assign(DI.edits[id] || {}, { [el.dataset.k]: el.value });
      if (el.dataset.k === 'property_id' || el.dataset.k === 'link_entry_id') render();
    }; });
  });
  const diCount = () => { const c = $('#diCount'); if (c) c.textContent = DI.ticked.size + ' ticked'; };
  $$('[data-ditick]', main).forEach(c => { c.onchange = () => { const i = +c.dataset.ditick; c.checked ? DI.ticked.add(i) : DI.ticked.delete(i); diCount(); }; });
  const showSel = $('#diShow');
  if (showSel) showSel.onchange = () => { DI.show = showSel.value; render(); };
  const tickAll = $('#diTickAll');
  if (tickAll) tickAll.onclick = () => { d.items.filter(it => !DI.show || (it.path || '') === DI.show).forEach(it => DI.ticked.add(it.id)); render(); };
  const bulk = $('#diBulk');
  if (bulk) bulk.onclick = () => {
    const pv = $('#diBulkProp').value, cv = $('#diBulkCat').value;
    if (!DI.ticked.size) return toast('Tick the files first.', true);
    if (!pv && !cv) return toast('Choose a property or a category to apply.', true);
    d.items.filter(it => DI.ticked.has(it.id)).forEach(it => { const e = DI.edits[it.id] = DI.edits[it.id] || {}; if (pv) e.property_id = pv; if (cv && !it.not_bill) e.cat = cv; });
    render();
  };
  const untick = $('#diUntick');
  if (untick) untick.onclick = () => { DI.ticked = new Set(); render(); };
  const resOk = $('#diResOk');
  if (resOk) resOk.onclick = () => { DI.result = null; render(); };
  /* 0.22.3: check each ticked file first; a long list scrolls in the window and the button stays on screen */
  const bin = $('#diIn');
  if (bin) bin.onclick = async () => {
    const items = d.items.filter(it => DI.ticked.has(it.id));
    if (!items.length) return toast('Tick the files to bring in first.', true);
    const catLabel = c => (d.cats.find(x => x.code === c) || {}).label || c;
    const ready = [], held = [];
    for (const it of items) {
      const v = diVal(it); if (it.not_bill) v.cat = d.file_only;
      const isCost = v.cat && v.cat !== d.file_only;
      const p = d.properties.find(x => String(x.id) === v.property_id);
      const miss = [!p && 'choose the property', !v.link_entry_id && !v.cat && 'choose a category, or Keep the file only',
        !v.link_entry_id && isCost && !(+String(v.amount).replace(/[£,\s]/g, '') > 0) && 'type the amount',
        !v.link_entry_id && isCost && !v.date && 'type the date'].filter(Boolean).join('; ');
      if (miss) { held.push(esc(it.name) + ': ' + miss); continue; }
      const dbl = !v.link_entry_id && isCost && it.look_alike.length ? ' <b style="color:var(--bad)">(same amount already recorded: possible double)</b>' : '';
      ready.push({ it, v, line: esc(it.name) + ': ' + esc(p.name) + ', ' + (v.link_entry_id ? 'linked to the bill already recorded'
        : isCost ? esc(catLabel(v.cat)) + ' £' + esc(v.amount) + ' on ' + esc(ukDate(v.date)) + dbl : 'file only (kept as a document)') });
    }
    const costs = ready.filter(r => r.v.cat && r.v.cat !== d.file_only && !r.v.link_entry_id).length;
    let text = '<b>' + ready.length + ' ready</b>: ' + costs + ' recorded in Money in and out, ' + (ready.length - costs) + ' kept or linked only. ' +
      (ready.length ? '<div class="asklist">' + ready.map(r => r.line).join('<br>') + '</div>' : '') +
      (held.length ? '<b>' + held.length + ' not ready</b> (stay ticked):<div class="asklist">' + held.join('<br>') + '</div>' : '') +
      'Each is in the History of changes and can be put back.';
    if (!ready.length) return ask('Nothing ready to bring in', text, [], 'OK');
    const ans = await ask('Bring in ' + ready.length + ' file' + (ready.length === 1 ? '' : 's'), text, [{ name: 'reason', label: 'Reason', required: true }], 'Bring in');
    if (!ans) return;
    bin.disabled = true; bin.textContent = 'Bringing in…';
    let ok = 0; const bad = [];
    for (const r of ready) {
      try { await api('POST', 'driveinbox', { action: 'bring_in', id: r.it.id, values: r.v, reason: ans.reason }); ok++; DI.ticked.delete(r.it.id); delete DI.edits[r.it.id]; }
      catch (x) { bad.push(esc(r.it.name) + ': ' + esc(x.message)); }
    }
    DI.result = '<p>' + pill(ok + ' brought in', 'ok') + (bad.length ? ' ' + pill(bad.length + ' not brought in', 'bad') : '') + (held.length ? ' ' + pill(held.length + ' not ready', 'warn') : '') + '</p>' +
      (bad.length ? '<div class="asklist">' + bad.join('<br>') + '</div>' : '') + (held.length ? '<div class="asklist">' + held.join('<br>') + '</div>' : '');
    render();
  };  const bout = $('#diOut');
  if (bout) bout.onclick = async () => {
    const ids = [...DI.ticked];
    if (!ids.length) return toast('Tick the files to leave out first.', true);
    const v = await ask('Leave ' + ids.length + ' file' + (ids.length === 1 ? '' : 's') + ' out', 'They stay in Google Drive but leave this list. This can be put back from the History of changes.', [{ name: 'reason', label: 'Reason', required: true }], 'Leave out');
    if (!v) return;
    try { const r = await api('POST', 'driveinbox', { action: 'leave_out', ids, reason: v.reason }); DI.ticked = new Set(); toast(r.left_out + ' left out.'); render(); } catch (x) { toast(x.message, true); }
  };
};