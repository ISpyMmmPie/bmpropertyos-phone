/* BMPropertyOS 0.10.0: Google account. Connect opens Google's own page in your browser (you sign in and approve
   there); then look in your Drive folders and tick files to link to a property, and tick certificate and renewal
   dates to add to your Google Calendar (bmpos/google.py). Nothing is linked or added without a tick and a reason. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'intake') + 1, 0, ['google', 'Google account']);
NAV_GROUPS.find(g => g[0] === 'System')[1].splice(1, 0, 'google');
NAV_ICON.google = 'G';
const GG = { folderName: 'J & J Properties Lettings', folders: null, folder: null, files: null, ticked: new Set(), cal: null, calTicked: new Set(), polling: false };
const G_STATE = { new: ['Not in your calendar', ''], in_calendar: ['In your calendar', 'ok'], date_changed: ['Date changed: will move', 'warn'] };

async function gPost(body) { return api('POST', 'google', body); }

SCREEN_FN.google = async main => {
  const s = await api('GET', 'google');
  const fl = s.flow;
  let h = '<div class="hero"><div><div class="sub">Your Google Drive and Google Calendar</div><h1>Google account</h1></div>' +
    '<div class="sub">' + (s.connected ? 'Connected' + (s.email ? ' as ' + esc(s.email) : '') + (s.since ? ' since ' + esc(longDate(s.since.slice(0, 10))) : '') : 'Not connected') + '</div></div>';
  h += '<div class="card"><h3>Connection</h3>' +
    (s.client ? '<p class="muted small">Google sign-in file found in ' + esc(s.client.folder) + ' (project ' + esc(s.client.project) + '). Its secret is never shown or copied.</p>'
      : '<div class="warnbox"><p>' + esc(s.client_problem) + '</p></div>') +
    (s.client && s.client_problem ? '<div class="warnbox"><p>' + esc(s.client_problem) + '</p></div>' : '') +
    '<p>Connect opens Google\'s own sign-in page in your web browser. You sign in there (the program never sees your password) and choose what to allow:</p><ul>' +
    Object.values(s.scope_names).map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' +
    '<p class="muted small">Drive is read only: nothing in Drive can be changed, moved or deleted. Calendar events are added only when you tick dates below and confirm. ' +
    'The key Google gives back is encrypted by Windows for your sign-in on this PC and kept in the data folder, not in the database or backups.</p>' +
    (fl && fl.state === 'waiting' ? '<div class="warnbox"><p><b>Waiting for you to approve in the browser.</b> ' + esc(fl.message) + '</p><p class="small">If no window opened, open this address yourself: <span class="mono small" style="word-break:break-all">' + esc(fl.url) + '</span></p></div>' : '') +
    (fl && fl.state !== 'waiting' && fl.state !== 'connected' ? '<div class="warnbox"><p>' + esc(fl.message) + '</p></div>' : '') +
    (isAdmin() && s.client ? '<div class="row">' + (s.connected ? '<button id="gDisc">Disconnect</button><button id="gConn">Connect again</button>' : '<button class="primary" id="gConn">Connect to Google…</button>') + '</div>' : '') + '</div>';

  /* 0.11.0: sign in to BMPropertyOS itself with Google, and "keep me signed in" */
  const si = s.signin || {};
  h += '<div class="card"><h3>Sign in to BMPropertyOS with Google</h3>' +
    '<p>' + (si.linked ? pill('Linked', 'ok') + ' You (' + esc(S.state.user) + ') can sign in with the Google account ' + esc(si.email) + '. Your password still works too.'
      : 'Link your Google account to your user (' + esc(S.state.user) + '). The sign-in screen then shows <b>Sign in with Google</b>. Your password keeps working as well.') + '</p>' +
    '<p class="muted small">Only who you are is asked for (your Google account and email address). Nothing is kept from Google for this, so it never runs out; Google may just ask you to pick your account.</p>' +
    (isAdmin() && s.client ? '<div class="row">' + (si.linked ? '<button id="gUnlink">Stop signing in with Google</button>' : '<button class="primary" id="gLinkMe">Link my Google account…</button>') + '</div>' : '') +
    '<p class="small" style="margin-top:10px">Kept sign-ins: ' + (si.kept ? si.kept + ' PC' + (si.kept === 1 ? '' : 's') + ' or browser' + (si.kept === 1 ? '' : 's') + ' will open without asking for up to ' + si.keep_days + ' days.' : 'none.') +
    (si.kept ? ' <button id="gEndKept">Sign out everywhere</button>' : '') + '</p></div>';

  if (s.connected && s.can_drive) {
    h += '<div class="card"><h3>Google Drive: link documents to a property</h3>' +
      '<p class="muted small">Find a folder, then tick the files to link. A link to each file is added on the property\'s Documents tab; nothing is copied or changed in Drive.</p>' +
      '<div class="row"><input id="gFolder" value="' + esc(GG.folderName) + '" style="max-width:320px" placeholder="Folder name"><button id="gFind">Find folders</button></div>' +
      (GG.folders ? (GG.folders.length ? '<div class="row" style="flex-wrap:wrap;margin-top:8px">' + GG.folders.map(f => '<button data-folder="' + esc(f.id) + '"' + (GG.folder && GG.folder.id === f.id ? ' class="primary"' : '') + '>' + esc(f.name) + '</button>').join('') + '</div>'
        : '<p class="muted">No folder with that name.</p>') : '') +
      (GG.files ? gFiles() : '') + '</div>';
  }
  if (s.connected && s.can_calendar) {
    if (!GG.cal) { try { GG.cal = (await gPost({ action: 'calendar' })).items; } catch (x) { GG.cal = []; toast(x.message, true); } }
    h += '<div class="card"><h3>Google Calendar: certificate and renewal dates</h3>' +
      '<p class="muted small">Tick the dates to put in your calendar as all-day events with reminders (Google allows reminders up to four weeks before). A changed date moves the same event; nothing is added twice.</p>' +
      (GG.cal.length ? '<table class="grid"><thead><tr><th style="width:34px"></th><th style="width:110px">Due</th><th>What</th><th style="width:190px">Calendar</th></tr></thead><tbody>' +
        GG.cal.map(it => '<tr><td>' + (isAdmin() && it.state !== 'in_calendar' ? '<input type="checkbox" data-cal="' + esc(it.key) + '"' + (GG.calTicked.has(it.key) ? ' checked' : '') + '>' : '') + '</td>' +
          '<td>' + esc(ukDate(it.due)) + (it.past ? ' ' + pill('past', 'bad') : '') + '</td><td><b>' + esc(it.title) + '</b>' + (it.note ? '<div class="small muted">' + esc(it.note) + '</div>' : '') + '</td>' +
          '<td>' + pill(G_STATE[it.state][0], G_STATE[it.state][1]) + '</td></tr>').join('') + '</tbody></table>' +
        (isAdmin() ? '<div class="row" style="margin-top:8px"><button class="primary" id="gCalAdd">Add ticked to my Google Calendar…</button></div>' : '')
        : '<p class="muted">No dated certificates or fixed-rate ends yet.</p>') + '</div>';
  }
  main.innerHTML = h;

  const conn = $('#gConn');
  if (conn) conn.onclick = async () => {
    try { const r = await gPost({ action: 'connect' }); toast('Google\'s page has opened in your browser. Approve there, then come back.'); gPoll(); render(); } catch (x) { toast(x.message, true); }
  };
  const linkMe = $('#gLinkMe');
  if (linkMe) linkMe.onclick = async () => {
    try { await gPost({ action: 'link_signin' }); toast('Google\'s page has opened in your browser. Choose your account there, then come back.'); gPoll(); render(); } catch (x) { toast(x.message, true); }
  };
  const unlink = $('#gUnlink');
  if (unlink) unlink.onclick = async () => {
    const v = await ask('Stop signing in with Google', 'The sign-in screen will no longer accept your Google account for ' + esc(S.state.user) + '. Your password still works.', [], 'Stop');
    if (!v) return;
    try { await gPost({ action: 'unlink_signin' }); toast('Done.'); render(); } catch (x) { toast(x.message, true); }
  };
  const endKept = $('#gEndKept');
  if (endKept) endKept.onclick = async () => {
    const v = await ask('Sign out everywhere', 'Every PC and browser kept signed in as ' + esc(S.state.user) + ' will ask for a sign-in next time. This window stays open until you sign out.', [], 'Sign out everywhere');
    if (!v) return;
    try { const r = await gPost({ action: 'end_kept' }); toast(r.ended + ' ended.'); render(); } catch (x) { toast(x.message, true); }
  };
  const disc = $('#gDisc');
  if (disc) disc.onclick = async () => {
    const v = await ask('Disconnect from Google', 'Google is asked to cancel the key and it is deleted from this PC. Links already added stay; events already in your calendar stay.', [], 'Disconnect');
    if (!v) return;
    try { await gPost({ action: 'disconnect' }); GG.cal = null; GG.files = null; GG.folders = null; toast('Disconnected.'); render(); } catch (x) { toast(x.message, true); }
  };
  const find = $('#gFind');
  if (find) find.onclick = async () => {
    GG.folderName = $('#gFolder').value;
    try { GG.folders = (await gPost({ action: 'folders', name: GG.folderName })).folders; GG.files = null; render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-folder]', main).forEach(b => { b.onclick = async () => {
    GG.folder = GG.folders.find(f => f.id === b.dataset.folder);
    try { const r = await gPost({ action: 'files', folder: GG.folder.id }); GG.files = r; GG.ticked = new Set(); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-gfile]', main).forEach(c => { c.onchange = () => { c.checked ? GG.ticked.add(c.dataset.gfile) : GG.ticked.delete(c.dataset.gfile); }; });
  $$('[data-gkind]', main).forEach(sel => { sel.onchange = () => { GG.files.files.find(f => f.id === sel.dataset.gkind).kind = sel.value; }; });
  $$('[data-gsub]', main).forEach(a => { a.onclick = async () => {
    const f = GG.files.files.find(x => x.id === a.dataset.gsub);
    GG.folder = f; try { GG.files = await gPost({ action: 'files', folder: f.id }); GG.ticked = new Set(); render(); } catch (x) { toast(x.message, true); }
  }; });
  const link = $('#gLink');
  if (link) link.onclick = async () => {
    const files = GG.files.files.filter(f => GG.ticked.has(f.id)).map(f => ({ id: f.id, name: f.name, kind: f.kind, mimeType: f.mimeType }));
    if (!files.length) return toast('Tick the files to link first.', true);
    const v = await ask('Link ' + files.length + ' file' + (files.length === 1 ? '' : 's') + ' to a property', 'A link to each is added on the property\'s Documents tab. Each is in the History of changes and can be put back.',
      [{ name: 'property', label: 'Property', type: 'select', opts: GG.files.properties.map(p => [String(p.id), p.name]), required: true }, { name: 'reason', label: 'Reason', required: true }], 'Link');
    if (!v) return;
    try { const r = await gPost({ action: 'link', property_id: +v.property, drive_files: files, reason: v.reason }); toast(r.linked + ' linked.'); GG.files = await gPost({ action: 'files', folder: GG.folder.id }); GG.ticked = new Set(); render(); } catch (x) { toast(x.message, true); }
  };
  $$('[data-cal]', main).forEach(c => { c.onchange = () => { c.checked ? GG.calTicked.add(c.dataset.cal) : GG.calTicked.delete(c.dataset.cal); }; });
  const add = $('#gCalAdd');
  if (add) add.onclick = async () => {
    const keys = GG.cal.filter(it => GG.calTicked.has(it.key)).map(it => it.key);
    if (!keys.length) return toast('Tick the dates to add first.', true);
    const v = await ask('Add ' + keys.length + ' date' + (keys.length === 1 ? '' : 's') + ' to your Google Calendar',
      'These events will be written to your own Google Calendar now:<br>' + GG.cal.filter(it => GG.calTicked.has(it.key)).map(it => esc(ukDate(it.due) + ' · ' + it.title)).join('<br>'),
      [{ name: 'reason', label: 'Reason', required: true }], 'Add to my calendar');
    if (!v) return;
    try {
      const r = await gPost({ action: 'add_to_calendar', keys, reason: v.reason, confirm: true });
      toast(r.added + ' added, ' + r.moved + ' moved' + (r.unchanged ? ', ' + r.unchanged + ' already there' : '') + '.');
      GG.cal = null; GG.calTicked = new Set(); render();
    } catch (x) { toast(x.message, true); GG.cal = null; render(); }
  };
};

function gFiles() {
  const d = GG.files, fs = d.files;
  if (!fs.length) return '<p class="muted">This folder is empty.</p>';
  return '<h3 style="margin-top:12px">' + esc(GG.folder.name) + ' <span class="muted small">' + fs.length + ' items</span></h3>' +
    '<table class="grid"><thead><tr><th style="width:34px"></th><th>Name</th><th style="width:180px">Kind</th><th style="width:110px">Changed</th><th style="width:150px"></th></tr></thead><tbody>' +
    fs.map(f => { const folder = f.mimeType === 'application/vnd.google-apps.folder';
      return '<tr><td>' + (isAdmin() && !f.linked && !folder ? '<input type="checkbox" data-gfile="' + esc(f.id) + '"' + (GG.ticked.has(f.id) ? ' checked' : '') + '>' : '') + '</td>' +
        '<td>' + (folder ? '📁 <a data-gsub="' + esc(f.id) + '">' + esc(f.name) + '</a>' : esc(f.name)) + '</td>' +
        '<td>' + (folder || f.linked ? '' : '<select data-gkind="' + esc(f.id) + '">' + d.kinds.map(k => '<option' + (k === f.kind ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select>') + '</td>' +
        '<td>' + esc(ukDate((f.modifiedTime || '').slice(0, 10))) + '</td><td>' + (f.linked ? pill('Already linked', 'ok') : '') + '</td></tr>'; }).join('') +
    '</tbody></table>' + (isAdmin() ? '<div class="row" style="margin-top:8px"><button class="primary" id="gLink">Link ticked to a property…</button></div>' : '');
}

async function gPoll() {
  if (GG.polling) return;
  GG.polling = true;
  try {
    for (let i = 0; i < 160; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const s = await api('GET', 'google');
      if (!s.flow || s.flow.state !== 'waiting') { toast(s.flow ? s.flow.message : 'Done.', s.flow && s.flow.state !== 'connected'); if (S.screen === 'google') render(); break; }
    }
  } catch (e) { /* the screen shows the state when it is next opened */ } finally { GG.polling = false; }
}

/* 0.11.1: while the Google Cloud project is in Testing, Google ends the Drive and Calendar link every 7 days. A banner
   on every screen offers one click to reconnect, when it has ended or will within a day (asked at most every 30 min). */
async function gBanner() {
  if (!isAdmin()) return;
  if (!GG.health || Date.now() - GG.healthAt > 30 * 60 * 1000) {
    try { GG.health = await api('GET', 'google_health'); GG.healthAt = Date.now(); } catch (e) { return; }
  }
  const h = GG.health;
  let msg = '';
  if (h.state === 'ended') msg = 'Google has ended the link to your Drive and Calendar. It does this every 7 days while your Google project is in Testing.';
  else if (h.state === 'ok' && h.days_left !== null && h.days_left <= 1) msg = 'The link to your Google Drive and Calendar ends ' + (h.days_left < 0.5 ? 'within hours' : 'within a day') + ' (Google ends it every 7 days while your project is in Testing).';
  const page = document.querySelector('.page');
  if (!msg || !page || document.getElementById('gBanner')) return;
  const d = document.createElement('div');
  d.id = 'gBanner'; d.className = 'gbanner';
  d.innerHTML = '<span>' + esc(msg) + '</span><button class="primary" id="gRe">Reconnect Google</button>';
  page.insertBefore(d, page.firstChild);
  $('#gRe').onclick = async () => {
    try {
      await gPost({ action: 'connect' });
      d.querySelector('span').textContent = 'Google\'s page has opened in your web browser. Choose your account and press Allow, then come back here.';
      $('#gRe').disabled = true;
      await gPoll();
      GG.health = null; GG.cal = null;
      d.remove(); render();
    } catch (x) { toast(x.message, true); }
  };
}

