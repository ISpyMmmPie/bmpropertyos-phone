/* 0.50.0: Phone (Home area). The phone link: an overview for your phone and what it sends back, through a
   "BMPropertyOS Phone" folder in your Google Drive. Nothing from the phone goes into the records until it is brought
   in here with a reason; each record made is in the History of changes. Server side: bmpos/phonelink.py. */

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'inbox') + 1, 0, ['phone', 'Phone']);
NAV_ICON.phone = '▯';
const PH = { vals: {} };

function phDetail(e) {
  const f = e.fields || {};
  if (e.kind === 'rent') return (f.paid_by === 'agent' ? 'From the letting agent' : 'From the tenant') + (f.fees_deducted_pence ? ', after fees of ' + pounds(f.fees_deducted_pence) : '');
  if (e.kind === 'repair') return esc(f.title || '') + ' · ' + esc(f.status || '') + (f.supplier ? ' · ' + esc(f.supplier) : '') + (e.amount_pence ? ' · ' + (e.amount_basis === 'estimate' ? 'quote or guess' : 'final bill') : '');
  if (e.kind === 'receipt') return esc(f.supplier || '') + (f.vat_pence ? ' (VAT ' + pounds(f.vat_pence) + ')' : '');
  if (e.kind === 'trip') return esc((f.from || 'Home') + ' to ' + (f.to || '')) + ', ' + esc(f.miles) + ' miles' + (f.return_trip ? ' each way' : '') + ' · ' + esc(f.reason || '');
  if (e.kind === 'shared') return esc(f.what || '') + ' · ' + ({ half: 'half each', all: 'all theirs', part: 'their part ' + pounds(f.owed_pence || 0) }[f.split] || '');
  return '';
}

/* 0.71.0: when the phone is synced, by the Phone sync setting (Settings > Google) */
function phWhen(mode) {
  return { changes: 'It syncs as the program starts, a minute after you change anything, every 15 minutes, and when you press Sync now',
    '15': 'It syncs as the program starts, every 15 minutes, and when you press Sync now', '60': 'It syncs as the program starts, every hour, and when you press Sync now',
    start: 'It syncs as the program starts, and when you press Sync now' }[mode || 'changes'];
}

SCREEN_FN.phone = async main => {
  const d = PH.d = await api('GET', 'phone');
  const last = d.last || {};
  const opt = (list, v) => list.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');
  let h = '<div class="hero"><div><div class="sub">An overview on your phone, and quick entries from it</div><h1>Phone</h1></div>' +
    '<div class="sub">' + (d.waiting.length ? d.waiting.length + ' waiting' : 'Nothing waiting') + '</div></div>';
  const ready = d.connected && d.can_drive && d.can_write;
  h += '<div class="card"><h3>Phone link</h3>' +
    (!ready ? '<p>' + pill('Needs Google', 'warn') + ' Connect to Google with <b>See your Google Drive files</b> and <b>Save backup copies</b> allowed, on the <a data-go="google">Google account</a> screen.</p>' : '') +
    '<p>' + (d.on ? pill('On', 'ok') + ' At each sync the program reads what your phone has sent, then writes a short overview to the folder <b>' + esc(d.folder) + '</b> in your Google Drive. ' + phWhen(d.sync_mode) + '.'
      : pill('Off', '') + ' Turn it on to see rent, dates coming up, mortgage balance and net worth on your phone, and to send rent, repairs, receipts and trips from it.') + '</p>' +
    '<p class="muted small">What goes to Drive: property short names, rent amounts and whether paid, dates coming up, mortgage balance and payment, net worth, this year\'s money in and out, and the list of cost categories. ' +
    'Not tenant names, addresses, account numbers or tax return detail. The folder is as private as your Google account. Setting up the phone app: see <b>docs\\PHONE_LINK.md</b> and <b>docs\\phone\\SET UP ON YOUR PHONE.md</b> in the program folder.</p>' +
    (last.at ? '<p class="small">Last sync ' + esc(last.at.replace('T', ' ')) + ': ' + (last.ok ? pill('worked', 'ok') + ' ' + (last.new || 0) + ' new from the phone' + (last.withdrawn ? ', ' + last.withdrawn + ' taken back' : '') +
        (last.copy_bytes ? '; phone app copy of the screens updated (' + Math.max(1, Math.round(last.copy_bytes / 1024)) + ' KB)' : '') +
        (last.copy_error ? ' ' + pill('phone app copy not made', 'warn') + ' ' + esc(last.copy_error) : '')
      : pill('failed', 'bad') + ' ' + esc(last.error || '')) + '</p>' : '') +
    (isAdmin() ? '<div class="row"><button id="phOn">' + (d.on ? 'Turn off' : 'Turn on') + '</button>' + (d.on && ready ? '<button class="primary" id="phSync">Sync now</button>' : '') + '</div>' : '') + '</div>';

  if (d.waiting.length) {
    const props = [['', 'Choose…']].concat(d.properties.map(p => [String(p.id), p.name]));
    const cats = [['', 'Choose…']].concat(d.cats.map(c => [c.code, c.label]));
    const vehs = [['', 'Choose…']].concat(d.vehicles.map(v => [String(v.id), v.name]));
    h += '<div class="card"><h3>Sent from your phone</h3><p class="muted small">Check each one, then Bring in (with a reason) or Leave out. ' +
      'Rent paid by the agent after fees goes in as the full rent and the fee. A repair with a quote records the quote on the job; a final bill is also recorded as a cost.</p>' +
      '<div class="gridwrap"><table class="grid"><thead><tr><th style="width:120px">What</th><th style="width:100px">Date</th><th style="width:170px">Property</th><th style="width:100px">Amount</th>' +
      '<th>Details</th><th style="width:190px">Choose</th><th style="width:220px">To check</th><th style="width:170px"></th></tr></thead><tbody>' +
      d.waiting.map(it => {
        const e = it.entry, v = PH.vals[it.id] || (PH.vals[it.id] = {});
        if (!e) return '<tr><td>' + pill('Not readable', 'bad') + '</td><td colspan="6" class="small">' + esc(it.problems.join(' ')) + '</td><td>' + (isAdmin() ? '<button data-phout="' + it.id + '">Leave out…</button>' : '') + '</td></tr>';
        const choose = e.kind === 'receipt' ? '<select data-phk="cat" data-phid="' + it.id + '">' + opt(cats, v.cat || (e.fields || {}).category || '') + '</select>'
          : e.kind === 'trip' && d.vehicles.length > 1 ? '<select data-phk="vehicle_id" data-phid="' + it.id + '">' + opt(vehs, v.vehicle_id || '') + '</select>' : '';
        return '<tr><td><b>' + esc(it.label) + '</b><div class="small muted">' + esc(it.adds.join(' + ')) + '</div></td><td>' + ukDate(e.date) + '</td>' +
          '<td>' + (e.kind === 'shared' ? '<span class="muted small">Household (Shared costs)</span>' : '<select data-phk="property_id" data-phid="' + it.id + '">' + opt(props, v.property_id || e.property_id || '') + '</select>') + '</td>' +
          '<td class="num">' + esc(it.amount) + '</td>' +
          '<td class="small">' + phDetail(e) + (e.note ? '<div class="muted">' + esc(e.note) + '</div>' : '') +
            (it.photos.length ? '<div>' + it.photos.map((p, i) => '<a href="' + esc(p.link) + '" target="_blank" rel="noopener">Photo ' + (i + 1) + '</a>').join(' · ') + '</div>' : '') + '</td>' +
          '<td>' + choose + '</td>' +
          '<td class="small">' + (it.problems.length ? it.problems.map(x => '<div style="color:var(--' + (/already recorded/.test(x) ? 'warn' : 'bad') + ')">' + esc(x) + '</div>').join('') : pill('Ready', 'ok')) + '</td>' +
          '<td>' + (isAdmin() ? '<button class="primary" data-phin="' + it.id + '">Bring in…</button> <button data-phout="' + it.id + '">Leave out…</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  } else if (d.on) {
    h += '<div class="card"><p class="muted">Nothing waiting from your phone. Press <b>Sync now</b> to look again.</p></div>';
  }
  if (d.done.length) {
    const word = { brought_in: ['Brought in', 'ok'], left_out: ['Left out', ''], withdrawn: ['Taken back on the phone', ''], unreadable: ['Not readable', 'bad'] };
    h += '<div class="card"><h3>Dealt with</h3><table class="grid"><thead><tr><th style="width:140px"></th><th style="width:120px">What</th><th style="width:100px">Date</th><th style="width:100px">Amount</th><th>Reason</th><th style="width:120px"></th></tr></thead><tbody>' +
      d.done.map(it => '<tr><td>' + pill(...(word[it.status] || [it.status, ''])) + '</td><td>' + esc(it.label) + '</td><td>' + (it.entry ? ukDate(it.entry.date) : '') + '</td><td class="num">' + esc(it.amount) + '</td>' +
        '<td class="small">' + esc(it.reason || '') + '</td><td>' + (isAdmin() && it.status === 'left_out' ? '<button data-phagain="' + it.id + '">Show it again…</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
  }
  main.innerHTML = h;

  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  $$('[data-phk]', main).forEach(el => { el.onchange = () => { (PH.vals[el.dataset.phid] = PH.vals[el.dataset.phid] || {})[el.dataset.phk] = el.value; }; });
  const act = async (body, done) => {
    try { const r = await api('POST', 'phone', body); toast(done(r)); render(); navCounts(); } catch (e) { toast(e.message, true); }
  };
  if ($('#phOn')) $('#phOn').onclick = async () => {
    const v = await ask(d.on ? 'Turn the phone link off' : 'Turn the phone link on', d.on ? 'The overview in Drive stays as it is until you turn it on again.' : 'At each sync a short overview is written to a <b>' + esc(d.folder) + '</b> folder in your Google Drive.',
      [{ name: 'reason', label: 'Reason', required: true, value: d.on ? 'not using the phone app' : 'using the phone app' }], d.on ? 'Turn off' : 'Turn on');
    if (v) act({ action: 'set_on', on: !d.on, reason: v.reason }, () => d.on ? 'Phone link off.' : 'Phone link on. Press Sync now.');
  };
  if ($('#phSync')) $('#phSync').onclick = async () => {
    $('#phSync').disabled = true; $('#phSync').textContent = 'Syncing…';
    act({ action: 'sync' }, r => 'Synced: ' + r.new + ' new from your phone. The overview in Drive is up to date.');
  };
  $$('[data-phin]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Bring in from your phone', 'Each record made is in the History of changes, so it can be put back.', [{ name: 'reason', label: 'Reason', required: true }], 'Bring in');
    if (v) act({ action: 'bring_in', id: +b.dataset.phin, values: PH.vals[b.dataset.phin] || {}, reason: v.reason }, r => 'Brought in: ' + r.made.length + ' record' + (r.made.length === 1 ? '' : 's') + '.');
  }; });
  $$('[data-phout]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Leave out', 'It stays in Drive and can be shown again here.', [{ name: 'reason', label: 'Reason', required: true }], 'Leave out');
    if (v) act({ action: 'leave_out', ids: [+b.dataset.phout], reason: v.reason }, () => 'Left out.');
  }; });
  $$('[data-phagain]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Show it again', '', [{ name: 'reason', label: 'Reason', required: true }], 'Show again');
    if (v) act({ action: 'show_again', ids: [+b.dataset.phagain], reason: v.reason }, () => 'Back in the list.');
  }; });
};

/* 0.71.0: the phone link at the top of Settings: when it last synced, Sync now, and how often (Joshua, 19 Dec 2026) */
(function () {
  const settings = SCREEN_FN.settings;
  if (!settings) return;
  SCREEN_FN.settings = async main => {
    await settings(main);
    if (typeof PHONE !== 'undefined' || !isAdmin()) return;
    let d;
    try { d = await api('GET', 'phone'); } catch (e) { return; }
    const last = d.last || {}, ready = d.connected && d.can_drive && d.can_write;
    const c = document.createElement('div');
    c.className = 'card'; c.id = 'phSetCard';
    c.innerHTML = '<h3>Phone</h3><p>' + (!d.on ? pill('Off', '') + ' The phone link is off. Turn it on on the <a data-phgo>Phone</a> screen.'
        : !ready ? pill('Needs Google', 'warn') + ' Connect to Google on the Google account tab.'
        : pill('On', 'ok') + ' ' + esc(phWhen(d.sync_mode)) + '. Change how often under <b>Google &gt; Phone sync</b> below.') + '</p>' +
      (last.at ? '<p class="small">Last sync ' + esc(last.at.replace('T', ' ')) + ': ' + (last.ok ? pill('worked', 'ok') : pill('failed', 'bad') + ' ' + esc(last.error || '')) + '</p>' : '') +
      (d.on && ready ? '<div class="row"><button class="primary" id="phSetSync">Sync the phone now</button></div>' : '');
    const first = main.querySelector('.card');
    if (first) main.insertBefore(c, first); else main.appendChild(c);
    const go = $('[data-phgo]', c);
    if (go) go.onclick = () => { S.screen = 'phone'; render(); };
    const b = $('#phSetSync', c);
    if (b) b.onclick = async () => {
      b.disabled = true; b.textContent = 'Syncing…';
      try { const r = await api('POST', 'phone', { action: 'sync' }); toast('Synced: ' + r.new + ' new from your phone. Your phone is up to date.'); }
      catch (e) { toast(e.message, true); }
      render();
    };
  };
})();
