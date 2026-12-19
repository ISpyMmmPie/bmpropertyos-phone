/* BMPropertyOS 0.18.0: Contacts and Emails.
   - Contacts: the people you deal with (accountant, letting agent or property manager, gas engineer, electrician...),
     with their email addresses. Names already in your records are offered as suggestions, added only when ticked.
   - Emails: emails FROM your contacts, read from Gmail (read only) when you press "Check for new emails". Each is
     summarised on this PC (bmpos/mail.py): what it is about, what it asks you to do, the dates and £ amounts in it.
     Tick a date to make it a reminder; keep an attachment as a property document; mark the email dealt with. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'checks') + 1, 0, ['mail', 'Emails'], ['contacts', 'Contacts']);
NAV_GROUPS.splice(1, 0, ['People', ['mail', 'contacts']]);
NAV_ICON.mail = '✉';
NAV_ICON.contacts = '☏';
const ML = { show: 'new', days: 90 };


/* ---------------------------------------------------------------- Contacts */
SCREEN_FN.contacts = async main => {
  const d = await api('GET', 'contacts');      // spent: this tax year
  const props = [['', '(any)']].concat(d.properties.map(p => [String(p.id), p.ref || p.address]));
  const propOf = id => { const p = d.properties.find(x => x.id === id); return p ? (p.ref || p.address) : ''; };
  const noMail = d.contacts.filter(c => !c.emails).length;
  /* 0.64.0: everyone you pay gets a contact by itself (bmpos/autocontacts.py), and what you spent with each is here,
     so Contacts and Suppliers are one list. */
  main.innerHTML = '<h1>Contacts</h1>' +
    '<p class="muted">Everyone you pay or deal with. A contact is made for you from each payment, bill, bank line, repair job and mortgage, so you do not need to add firms by hand. ' +
    'Click a name to see every payment and document. Emails are read only from the addresses on this list (see <a data-go="mail">Emails</a>). ' +
    'Click a cell to change it; separate two addresses with a comma. To take in everyone at a firm (several people at the letting agent), type the domain instead, for example @martinco.com.</p>' +
    '<div class="card">' + (isAdmin() ? '<div class="row"><button class="primary" id="cAdd">Add a contact…</button><button id="cMake" title="Make a contact for every name in your records that has none (this also happens by itself after each change)">Make contacts now</button>' +
      '<button id="cMerge" title="The same firm twice? Keep one: the other\'s payments, bills and documents move to it">Merge two contacts…</button></div>' : '') +
    (d.auto ? '<p class="pill">' + d.auto + ' contact' + (d.auto === 1 ? ' was' : 's were') + ' made automatically. Check the name and role, then press Looks right.</p>' : '') +
    (noMail ? '<p class="pill warn">' + noMail + ' contact' + (noMail === 1 ? ' has' : 's have') + ' no email address yet, so no emails are read from them.</p>' : '') +
    grid('contactGrid', [
      { key: 'name', label: 'Name', width: 200, edit: true, render: r => '<a class="reclink" data-csup="' + r.id + '">' + esc(r.name) + '</a>' + (r.auto ? ' ' + pill('Made automatically', 'warn') : '') },
      { key: 'spent', label: 'Spent ' + esc(d.year), width: 110, num: true, render: r => (r.property_p + r.home_p) ? pounds(r.property_p + r.home_p) : '<span class="muted">-</span>' },
      { key: 'role', label: 'Role', width: 200, edit: true, opts: d.roles },
      { key: 'company', label: 'Company', width: 180, edit: true },
      { key: 'emails', label: 'Email addresses', width: 260, edit: true, render: r => r.emails ? esc(r.emails) : pill('none', 'warn') },
      { key: 'phone', label: 'Phone', width: 120, edit: true },
      { key: 'property_id', label: 'Property', width: 150, edit: true, opts: props, render: r => esc(propOf(r.property_id) || 'any') },
      { key: 'paid_as', label: 'Also paid as (in Money in and out)', width: 220, edit: true },
      { key: 'notes', label: 'Notes', width: 200, edit: true },
      { key: 'x', label: '', width: 230, render: r => (isAdmin() && r.auto ? '<button data-cok="' + r.id + '">Looks right</button> ' : '') + (isAdmin() ? '<button data-carch="' + r.id + '">Archive</button>' : '') }],
      d.contacts, isAdmin() ? editRec('contact') : null) + '</div>' +
    (d.suggestions.length ? '<div class="card"><h3>Names already in your records</h3>' +
      '<p class="muted">From repair jobs, agent statements, certificates and mortgages. Tick the ones to add, check the role, then add their email address on the list above.</p>' +
      '<table class="grid"><thead><tr><th style="width:40px"></th><th>Name</th><th>Role</th><th>Found on</th></tr></thead><tbody>' +
      d.suggestions.map((s, i) => '<tr><td><input type="checkbox" data-sg="' + i + '"></td><td>' + esc(s.name) + '</td><td><select data-sr="' + i + '">' +
        d.roles.map(r => '<option' + (r === s.role ? ' selected' : '') + '>' + esc(r) + '</option>').join('') + '</select></td><td class="muted small">' + esc(s.where) + '</td></tr>').join('') +
      '</tbody></table>' + (isAdmin() ? '<div class="row"><button id="sgAdd">Add the ticked names</button></div>' : '') + '</div>' : '');
  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  $$('[data-csup]', main).forEach(b => { b.onclick = e => { e.stopPropagation(); P.supplier = +b.dataset.csup; P.supYear = ''; S.screen = 'suppliers'; render(); }; });   // 0.45.0
  $$('[data-cok]', main).forEach(b => { b.onclick = async () => { try { await api('POST', 'suppliers', { action: 'looks_right', contact: +b.dataset.cok }); render(); } catch (x) { toast(x.message, true); } }; });
  const mk = $('#cMake');
  if (mk) mk.onclick = async () => {
    try { const r = await api('POST', 'suppliers', { action: 'make' }); toast(r.made ? r.made + ' contact' + (r.made === 1 ? '' : 's') + ' made.' : 'Every name already has a contact.'); render(); } catch (x) { toast(x.message, true); }
  };
  const mg = $('#cMerge');
  if (mg) mg.onclick = async () => {
    const opts = d.contacts.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => [String(c.id), c.name + (c.role ? ' (' + c.role + ')' : '')]);
    const v = await ask('Merge two contacts', 'The one you keep gets the other\'s names (as Also paid as), household bills, emails and documents. The other is archived. You can put it back from the History of changes.', [
      { name: 'keep', label: 'Keep', type: 'select', opts, required: true },
      { name: 'drop', label: 'Fold into it', type: 'select', opts, required: true },
      { name: 'reason', label: 'Note for the History' }], 'Merge');
    if (!v) return;
    try { await api('POST', 'suppliers', { action: 'merge', keep: +v.keep, drop: +v.drop, reason: v.reason || '' }); toast('Merged.'); render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-carch]', main).forEach(b => { b.onclick = async () => { if (await archiveIt('contact', +b.dataset.carch, 'this contact')) render(); }; });
  const add = $('#cAdd');
  if (add) add.onclick = async () => {
    const v = await ask('Add a contact', 'Emails are read only from the addresses you give here.', [
      { name: 'name', label: 'Name', required: true },
      { name: 'role', label: 'Role', type: 'select', opts: d.roles, value: 'Accountant' },
      { name: 'company', label: 'Company' },
      { name: 'emails', label: 'Email address(es)', help: 'Two or more: separate with a comma. For everyone at a firm, type its domain, e.g. @martinco.com.' },
      { name: 'phone', label: 'Phone' },
      { name: 'property_id', label: 'Property', type: 'select', opts: props }], 'Add');
    if (!v) return;
    try { await rec('add', 'contact', v); toast('Added. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
  const sg = $('#sgAdd');
  if (sg) sg.onclick = async () => {
    const items = $$('[data-sg]', main).filter(c => c.checked).map(c => ({ name: d.suggestions[+c.dataset.sg].name, role: $('[data-sr="' + c.dataset.sg + '"]', main).value }));
    if (!items.length) { toast('Tick at least one name.', true); return; }
    const v = await ask('Add ' + items.length + ' contact' + (items.length === 1 ? '' : 's'), '', [{ name: 'reason', label: 'Reason', value: 'people I deal with' }], 'Add');
    if (!v) return;
    try { const r = await api('POST', 'contacts', { items, reason: v.reason }); toast(r.added + ' added. Now add their email addresses.'); render(); } catch (x) { toast(x.message, true); }
  };
};

/* ---------------------------------------------------------------- Emails */
const KIND_PILL = { Deadline: 'bad', Appointment: 'warn', Expires: 'warn' };
function mailCard(m, d) {
  const f = m.facts || {}, dates = f.dates || [], amounts = f.amounts || [];
  const dealt = m.state === 'dealt';
  return '<div class="card mail' + (dealt ? ' dealt' : '') + '" data-m="' + m.id + '">' +
    '<div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">' + esc(m.subject) + '</h3>' + pill(m.category || 'General') + '</div>' +
    '<p class="muted small">' + esc(ukDate(m.sent)) + ' · from <b>' + esc(m.contact) + '</b>' + (m.company ? ' (' + esc(m.company) + ')' : '') +
    (m.role ? ' · ' + esc(m.role) : '') + (m.property ? ' · ' + esc(m.property) : '') + '</p>' +
    (m.points.length ? '<ul class="mailpoints">' + m.points.map(p => '<li>' + (p.startsWith('Asks you: ') ? '<b>Asks you:</b> ' + esc(p.slice(10)) : esc(p)) + '</li>').join('') + '</ul>'
      : '<p class="muted">Nothing stood out in the text. Open it in Gmail to read it.</p>') +
    (dates.length ? '<table class="grid small"><thead><tr><th style="width:34px"></th><th style="width:110px">Date</th><th style="width:120px">Kind</th><th>Reminder title</th><th>In the email</th></tr></thead><tbody>' +
      dates.map((x, i) => '<tr><td>' + (x.cert_id ? '✓' : (isAdmin() && !dealt ? '<input type="checkbox" data-dt="' + i + '">' : '')) + '</td><td>' + esc(ukDate(x.date)) +
        (x.year_guessed ? ' ' + pill('year guessed', 'warn') : '') + (!x.future ? ' <span class="muted small">(past)</span>' : '') + '</td><td>' +
        pill(x.kind, KIND_PILL[x.kind] || '') + '</td><td>' + (x.cert_id ? esc(x.title) + ' ' + pill('reminder added', 'ok') : '<input data-tt="' + i + '" value="' + esc(x.title) + '" style="width:100%">') +
        '</td><td class="muted small">' + esc(x.sentence) + '</td></tr>').join('') + '</tbody></table>' : '') +
    (amounts.length ? '<p class="small"><b>Amounts:</b> ' + amounts.map(a => esc(pounds(a.p)) + (a.label ? ' (' + esc(a.label) + ')' : '')).join(', ') + '</p>' : '') +
    (m.attachments.length ? '<p class="small"><b>Attachments:</b> ' + m.attachments.map((a, i) => esc(a.name) + ' <span class="muted">(' + Math.max(1, Math.round(a.size / 1024)) + ' KB)</span> ' +
      (a.kept ? pill('kept', 'ok') : (isAdmin() ? '<button class="small" data-keep="' + i + '">Keep as a document…</button>' : ''))).join(' · ') + '</p>' : '') +
    (dealt ? '<p class="small">' + pill('Dealt with', 'ok') + ' ' + esc(m.notes || '') + '</p>' : '') +
    '<div class="row">' + (isAdmin() && dates.some(x => !x.cert_id) && !dealt ? '<button data-adddates>Add ticked dates as reminders…</button>' : '') +
    (isAdmin() ? '<button data-open>Open in Gmail</button>' : '') +
    (isAdmin() ? (dealt ? '<button data-reopen>Needs attention again</button>' : '<button class="primary" data-dealt>Mark dealt with…</button>') : '') + '</div></div>';
}

SCREEN_FN.mail = async main => {
  const d = await api('GET', 'mail?show=' + ML.show);
  const g = d.google;
  const props = d.properties.map(p => [String(p.id), p.ref || p.address]);
  let head = '';
  if (!d.addresses) head = '<p class="pill warn">No contact has an email address yet.</p> <a data-go="contacts">Add your contacts first</a>.';
  else if (!g.connected) head = '<p>Not connected to Google. <a data-go="google">Connect on the Google account screen</a>, and tick "Read emails" on Google\'s page.</p>';
  else if (!g.can_gmail) head = '<p>' + pill('One more permission needed', 'warn') + ' To read emails, press <b>Connect</b> again on the <a data-go="google">Google account</a> screen and tick ' +
    '"Read emails from the people on your Contacts list". Google asks once; it stays read only.</p>';
  main.innerHTML = '<h1>Emails</h1>' +
    '<p class="muted">Emails from the ' + d.addresses + ' address' + (d.addresses === 1 ? '' : 'es') + ' on your <a data-go="contacts">Contacts</a> list. Read only: nothing is sent, ' +
    'changed or deleted in Gmail. Summaries are made on this PC by fixed rules; no email text leaves it. Only the summary, dates, amounts and attachment names are kept.</p>' +
    '<div class="card">' + head +
    (isAdmin() && d.addresses && g.can_gmail ? '<div class="row"><label class="row inline">Look back <select id="mDays" style="width:auto">' +
      [[30, '30 days'], [90, '3 months'], [180, '6 months'], [365, '12 months'], [730, '2 years']].map(o => '<option value="' + o[0] + '"' + (o[0] === ML.days ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
      '</select></label><button class="primary" id="mFetch">Check for new emails</button><span id="mMsg" class="muted"></span></div>' : '') + '</div>' +
    '<div class="row tabs">' + [['new', 'Needing attention (' + d.waiting + ')'], ['dealt', 'Dealt with (' + d.dealt + ')'], ['all', 'All']].map(t =>
      '<button data-show="' + t[0] + '" class="' + (ML.show === t[0] ? 'primary' : '') + '">' + esc(t[1]) + '</button>').join('') + '</div>' +
    (d.emails.length ? d.emails.map(m => mailCard(m, d)).join('') : '<div class="card"><p class="muted">' + (ML.show === 'new' ? 'Nothing needing attention.' : 'No emails here yet.') + '</p></div>');

  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  $$('[data-show]', main).forEach(b => { b.onclick = () => { ML.show = b.dataset.show; render(); }; });
  const post = body => api('POST', 'mail', body);
  const fb = $('#mFetch');
  if (fb) fb.onclick = async () => {
    ML.days = +$('#mDays').value;
    fb.disabled = true; $('#mMsg').textContent = 'Reading from Gmail…';
    try {
      const r = await post({ action: 'fetch', days: ML.days });
      toast(r.new + ' new email' + (r.new === 1 ? '' : 's') + ' read' + (r.already ? ', ' + r.already + ' already here' : '') + '.');
      ML.show = 'new'; render();
    } catch (x) { toast(x.message, true); fb.disabled = false; $('#mMsg').textContent = ''; }
  };
  $$('.card.mail', main).forEach(card => {
    const id = +card.dataset.m, m = d.emails.find(x => x.id === id);
    const b = sel => $(sel, card);
    if (b('[data-open]')) b('[data-open]').onclick = async () => {
      if (!window.bmpos) { window.open(m.link, '_blank', 'noopener'); return; }
      try { await post({ action: 'open', id }); toast('Opened in your web browser.'); } catch (x) { toast(x.message, true); }
    };
    if (b('[data-dealt]')) b('[data-dealt]').onclick = async () => {
      const v = await ask('Mark dealt with', esc(m.subject), [{ name: 'reason', label: 'What was done', placeholder: 'e.g. replied, paid, booked' }], 'Mark dealt with');
      if (!v) return;
      try { await post({ action: 'state', id, state: 'dealt', reason: v.reason }); toast('Marked dealt with. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
    };
    if (b('[data-reopen]')) b('[data-reopen]').onclick = async () => {
      try { await post({ action: 'state', id, state: 'new', reason: 'needs attention again' }); render(); } catch (x) { toast(x.message, true); }
    };
    if (b('[data-adddates]')) b('[data-adddates]').onclick = async () => {
      const picks = $$('[data-dt]', card).filter(c => c.checked).map(c => ({ index: +c.dataset.dt, title: $('[data-tt="' + c.dataset.dt + '"]', card).value }));
      if (!picks.length) { toast('Tick the dates to add.', true); return; }
      const v = await ask('Add ' + picks.length + ' reminder' + (picks.length === 1 ? '' : 's'),
        'They go on Certificates and reminders, with reminders 14, 7 and 1 days before; from there they can go to your Google Calendar.',
        [{ name: 'property_id', label: 'Property', type: 'select', opts: props, value: String(m.property_id || (props[0] || [''])[0]) },
          { name: 'reason', label: 'Reason', value: 'from ' + (m.contact || 'an email') }], 'Add');
      if (!v) return;
      picks.forEach(p => { p.property_id = +v.property_id; });
      try { const r = await post({ action: 'dates', id, picks, reason: v.reason }); toast(r.made.length + ' reminder' + (r.made.length === 1 ? '' : 's') + ' added. They can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
    };
    $$('[data-keep]', card).forEach(k => {
      k.onclick = async () => {
        const a = m.attachments[+k.dataset.keep];
        const v = await ask('Keep ' + a.name, 'It is copied from Gmail into your data folder and listed in the property\'s Documents.', [
          { name: 'title', label: 'Title', value: a.name.replace(/\.[^.]+$/, '') },
          { name: 'kind', label: 'Kind', type: 'select', opts: [''].concat(d.doc_kinds), value: '', help: 'Leave empty to let the program guess from the name.' },
          { name: 'property_id', label: 'Property', type: 'select', opts: props, value: String(m.property_id || (props[0] || [''])[0]) },
          { name: 'reason', label: 'Reason', value: 'from ' + (m.contact || 'an email') }], 'Keep');
        if (!v) return;
        try { await post(Object.assign({ action: 'keep', id, index: +k.dataset.keep }, v)); toast('Kept. It is on the property\'s Documents tab.'); render(); } catch (x) { toast(x.message, true); }
      };
    });
  });
};

/* 0.19.0: start() moved to the end of 15-forecast.js, now the last screen file. */
