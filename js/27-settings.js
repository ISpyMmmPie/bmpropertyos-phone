/* 0.36.0: a proper back end. Settings becomes one page in groups (with plain choices instead of typed codes) and a
   way into every back-office page; Users and sign-in lets an administrator add people and choose what they may do;
   the Developer page (administrators only) shows the program's health, the rules it works from with their sources
   and dates, the database, recorded faults and the stored settings. Nothing here changes a figure.
   Server side: bmpos/users.py, bmpos/devinfo.py, changes.SETTING_GROUPS. */

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'settings') + 1, 0, ['users', 'Users and sign-in']);
SCREENS.splice(SCREENS.findIndex(s => s[0] === 'diagnostics') + 1, 0, ['developer', 'Developer']);

const BACKOFFICE = [
  ['users', 'Users and sign-in', 'Who can sign in, what each person may do, and your password'],
  ['google', 'Google account', 'Connect Google for Drive, Calendar, Gmail and the second backup'],
  ['diagnostics', 'Health and backups', 'Back up now, see the backups and run the program\'s own checks'],
  ['updates', 'Updates', 'Apply an update pack, or undo the latest one'],
  ['history', 'History of changes', 'Every change with who and when, and a way to put it back'],
  ['intake', 'Bring in a records file', 'Bring in a records file made for you, ticking what to accept'],
  ['developer', 'Developer', 'Health, rules and sources, the database and recorded faults (administrators)'],
];

SCREEN_FN.settings = async main => {
  const d = await api('GET', 'settings');
  const admin = isAdmin();
  const tiles = BACKOFFICE.filter(t => t[0] !== 'developer' || admin);
  const field = s => {
    const id = 'set_' + s.key, v = s.value == null ? '' : s.value;
    const ctl = s.choices
      ? '<select id="' + id + '"' + (admin ? '' : ' disabled') + '>' + s.choices.map(c => '<option value="' + esc(c[0]) + '"' + (c[0] === v ? ' selected' : '') + '>' + esc(c[1]) + '</option>').join('') + '</select>'
      : '<input id="' + id + '" value="' + esc(v) + '"' + (admin ? '' : ' disabled') + '>';
    return '<div class="setrow" data-key="' + esc(s.key) + '"><div class="setlbl"><b>' + esc(s.label) + '</b><span class="muted small">' + esc(s.help) + '</span></div>' +
      '<div class="setctl">' + ctl + (admin ? '<button class="primary" data-save hidden>Save</button>' : '') + '</div></div>';
  };
  main.innerHTML = '<div class="hero"><div><h1>Settings</h1><div class="sub">How the program works for you. Every change is kept in History of changes, with a way to put it back.' +
    (admin ? '' : ' You can view these; an administrator can change them.') + '</div></div></div>' +
    '<div class="tiles">' + tiles.map(t => '<div class="tile go" data-go="' + t[0] + '"><b>' + (NAV_ICON[t[0]] || '') + ' ' + esc(t[1]) + '</b><div class="note">' + esc(t[2]) + '</div></div>').join('') + '</div>' +
    d.groups.map(g => {
      const rows = d.settings.filter(s => s.group === g[0]);
      return rows.length ? '<div class="card"><h3>' + esc(g[1]) + '</h3>' + rows.map(field).join('') + '</div>' : '';
    }).join('');
  $$('[data-go]', main).forEach(t => { t.onclick = () => { S.screen = t.dataset.go; render(); }; });
  $$('.setrow', main).forEach(r => {
    const inp = $('input, select', r), save = $('[data-save]', r), s = d.settings.find(x => x.key === r.dataset.key);
    if (!save) return;
    const changed = () => { save.hidden = inp.value === (s.value == null ? '' : s.value); };
    inp.oninput = changed; inp.onchange = changed;
    save.onclick = async () => {
      try { await api('POST', 'settings', { key: s.key, value: inp.value }); toast(s.label + ' changed. It can be put back from History of changes.'); await refresh(); }
      catch (x) { toast(x.message, true); }
    };
  });
};

SCREEN_FN.users = async main => {
  const d = await api('GET', 'users');
  const admin = isAdmin();
  const roleOpts = Object.entries(d.roles);
  main.innerHTML = '<div class="hero"><div><h1>Users and sign-in</h1><div class="sub">Who can sign in on this PC and what each person may do. Passwords are never shown or kept in History; only the fact that one was changed is recorded.</div></div></div>' +
    '<div class="card"><h3>You</h3><div class="facts"><div><span>Signed in as</span>' + esc(d.me.username) + '</div><div><span>You may</span>' + esc(d.roles[d.me.role] || d.me.role) + '</div>' +
    '<div><span>Kept signed in on this PC</span>' + (d.me.kept ? d.me.kept + ' time' + (d.me.kept > 1 ? 's' : '') : 'No') + '</div><div><span>Sign in with Google</span>' + (d.me.google ? 'Linked' : 'Not linked (Google account page)') + '</div></div>' +
    '<p class="row" style="margin-top:12px"><button id="myPw">Change my password</button></p></div>' +
    (admin ? '<div class="card"><div class="row between"><h3>Everyone who can sign in</h3><button class="primary" id="addUser">Add a person</button></div>' +
      '<table class="tbl"><thead><tr><th>User name</th><th>Name shown</th><th>May</th><th>Signs in</th><th>Google</th><th>Added</th><th></th></tr></thead><tbody>' +
      d.users.map(u => '<tr class="' + (u.active ? '' : 'muted') + '"><td><b>' + esc(u.username) + '</b>' + (u.username === d.me.username ? ' <span class="pill">you</span>' : '') + '</td><td>' + esc(u.full_name) +
        '</td><td><select data-role="' + esc(u.username) + '">' + roleOpts.map(o => '<option value="' + o[0] + '"' + (o[0] === u.role ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></td>' +
        '<td>' + (u.active ? '<span class="pill ok">Yes</span>' : '<span class="pill bad">Stopped</span>') + '</td><td>' + (u.google ? 'Linked' : '') + '</td><td>' + ukDate(u.created) + '</td>' +
        '<td class="nowrap"><button data-uname="' + esc(u.username) + '">Name</button>' +
        (u.username !== d.me.username ? ' <button data-reset="' + esc(u.username) + '">New password</button> ' +
          (u.active ? '<button data-stop="' + esc(u.username) + '">Stop signing in</button>' : '<button data-allow="' + esc(u.username) + '">Allow again</button>') : '') + '</td></tr>').join('') +
      '</tbody></table><p class="muted small">"Can view only" sees everything but cannot change anything. Stopping someone ends their kept sign-ins too. There is always at least one administrator.</p></div>' : '');
  const post = async (body, msg) => { try { await api('POST', 'users', body); toast(msg); render(); } catch (x) { toast(x.message, true); } };
  $('#myPw').onclick = async () => {
    const v = await ask('Change my password', 'At least ' + d.min_password + ' characters. Any "keep me signed in" on other PCs ends.', [
      { name: 'old', label: 'Current password', type: 'password', required: true }, { name: 'new', label: 'New password', type: 'password', required: true },
      { name: 'again', label: 'New password again', type: 'password', required: true }], 'Change it');
    if (!v) return;
    if (v.new !== v.again) { toast('The two new passwords are not the same.', true); return; }
    post({ action: 'password', old: v.old, new: v.new }, 'Password changed.');
  };
  if (!admin) return;
  $('#addUser').onclick = async () => {
    const v = await ask('Add a person', 'They sign in with this user name and password, and can change the password themselves under Users and sign-in.', [
      { name: 'username', label: 'User name', required: true }, { name: 'full_name', label: 'Name shown (optional)' },
      { name: 'role', label: 'They may', type: 'select', opts: roleOpts, value: 'viewer' },
      { name: 'password', label: 'First password (at least ' + d.min_password + ' characters)', type: 'password', required: true },
      { name: 'reason', label: 'Reason (for History)', value: 'new user' }], 'Add');
    if (v) post(Object.assign({ action: 'add' }, v), v.username + ' added.');
  };
  $$('[data-role]', main).forEach(s => { s.onchange = async () => {
    const v = await ask('Change what ' + s.dataset.role + ' may do', 'They are signed out of open windows and sign in again with the new access.', [{ name: 'reason', label: 'Reason (for History)', required: true }], 'Change');
    if (v) post({ action: 'role', username: s.dataset.role, role: s.value, reason: v.reason }, 'Changed.'); else render();
  }; });
  $$('[data-stop]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Stop ' + b.dataset.stop + ' signing in', 'Their user name stays in History. You can allow them again later.', [{ name: 'reason', label: 'Reason (for History)', required: true }], 'Stop');
    if (v) post({ action: 'stop', username: b.dataset.stop, reason: v.reason }, b.dataset.stop + ' can no longer sign in.');
  }; });
  $$('[data-allow]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Allow ' + b.dataset.allow + ' to sign in again', '', [{ name: 'reason', label: 'Reason (for History)', required: true }], 'Allow');
    if (v) post({ action: 'allow', username: b.dataset.allow, reason: v.reason }, 'Allowed again.');
  }; });
  $$('[data-reset]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('New password for ' + b.dataset.reset, 'Tell them the new password in person. They can change it under Users and sign-in.', [
      { name: 'password', label: 'New password', type: 'password', required: true }, { name: 'again', label: 'Again', type: 'password', required: true }], 'Set it');
    if (!v) return;
    if (v.password !== v.again) { toast('The two passwords are not the same.', true); return; }
    post({ action: 'reset', username: b.dataset.reset, password: v.password }, 'Password set.');
  }; });
  $$('[data-uname]', main).forEach(b => { b.onclick = async () => {
    const u = d.users.find(x => x.username === b.dataset.uname);
    const v = await ask('Name shown for ' + u.username, '', [{ name: 'full_name', label: 'Name shown', value: u.full_name }, { name: 'reason', label: 'Reason (for History)', value: 'name shown' }], 'Save');
    if (v) post({ action: 'name', username: u.username, full_name: v.full_name, reason: v.reason }, 'Saved.');
  }; });
};

const DEV_TABS = [['health', 'Health'], ['rules', 'Rules and sources'], ['database', 'Database'], ['faults', 'Faults recorded'], ['settings', 'Stored settings'], ['files', 'Program files']];
SCREEN_FN.developer = async main => {
  if (!isAdmin()) { main.innerHTML = '<div class="card"><p>Only an administrator can open the Developer page.</p></div>'; return; }
  const d = await api('GET', 'developer');
  const tab = P.devTab || 'health';
  const pill = (ok, t) => '<span class="pill ' + (ok ? 'ok' : 'bad') + '">' + esc(t) + '</span>';
  const body = {
    health: () => '<table class="tbl"><tbody>' + d.health.map(h => '<tr><td style="width:240px"><b>' + esc(h.item) + '</b></td><td style="width:110px">' + pill(h.ok, h.ok ? 'Fine' : 'Look at this') + '</td><td>' + esc(h.detail) + '</td></tr>').join('') + '</tbody></table>' +
      '<p class="row" style="margin-top:12px"><button id="devChecks">Run the program\'s own checks</button> <button id="devBackup">Back up now</button> <button id="devCopy">Copy a report for a fix</button></p><div id="devOut"></div>',
    rules: () => '<p class="muted">The rules are written into the program and were checked by hand on the date shown. They do not update by themselves: a change announced later needs an update. ' +
      'In force means law or published guidance; Announced means not yet law when checked; Assumed means no figure was published yet, so the last one is carried on.</p><table class="tbl"><thead><tr><th>Area</th><th>Rule</th><th>Status</th><th>Checked</th><th>Source</th></tr></thead><tbody>' +
      d.rules.map(r => '<tr><td class="nowrap">' + esc(r.area) + '</td><td><b>' + esc(r.rule) + '</b></td><td class="nowrap"><span class="pill ' + (r.status === 'In force' ? 'ok' : 'warn') + '">' + esc(r.status) + '</span></td><td class="nowrap">' + (r.checked ? ukDate(r.checked) : '') + '</td><td class="small">' + esc(r.source) + '</td></tr>').join('') + '</tbody></table>',
    database: () => '<div class="facts"><div><span>Version</span>' + esc(d.version) + ' (' + esc(d.released) + ')</div><div><span>Database layout</span>' + esc(d.layouts[0] ? d.layouts[0].version : '?') + '</div><div><span>Tables</span>' + d.tables.length + '</div><div><span>Rows in all</span>' + d.tables.reduce((a, t) => a + t.rows, 0).toLocaleString('en-GB') + '</div></div>' +
      '<div class="devcols"><div><h4>Tables (row counts only)</h4><table class="tbl"><tbody>' + d.tables.map(t => '<tr><td class="mono">' + esc(t.table) + '</td><td class="num">' + t.rows.toLocaleString('en-GB') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div><h4>Layouts, newest first</h4><table class="tbl"><thead><tr><th>Layout</th><th>Came in</th><th>With version</th></tr></thead><tbody>' + d.layouts.map(l => '<tr><td>' + l.version + '</td><td>' + esc(String(l.applied_at).replace('T', ' ')) + '</td><td>' + esc(l.program_version || '') + '</td></tr>').join('') + '</tbody></table></div></div>',
    faults: () => d.errors.length ? '<table class="tbl"><thead><tr><th>No.</th><th>When</th><th>Who</th><th>What went wrong</th></tr></thead><tbody>' + d.errors.map(e => '<tr><td>' + e.id + '</td><td class="nowrap">' + esc(String(e.at).replace('T', ' ')) + '</td><td>' + esc(e.who) + '</td><td class="mono small">' + esc(e.detail) + (e.before ? ' <span class="pill">before this version</span>' : '') + '</td></tr>').join('') + '</tbody></table>'
      : '<p class="muted">No faults recorded.</p>',
    settings: () => '<p class="muted">Every setting as stored. Change them on Settings, so the change is kept in History.</p><table class="tbl"><thead><tr><th>Key</th><th>Value</th><th>On Settings</th></tr></thead><tbody>' + d.settings.map(s => '<tr><td class="mono">' + esc(s.key) + '</td><td class="mono small">' + esc(s.value) + '</td><td>' + (s.editable ? 'Yes' : '') + '</td></tr>').join('') + '</tbody></table>',
    files: () => '<p class="muted">The screen files loaded, in order (each must also be listed in index.html and the self-check).</p><p class="mono small">' + d.screens_js.map(esc).join('<br>') + '</p>',
  };
  main.innerHTML = '<div class="hero"><div><h1>Developer</h1><div class="sub">For the administrator: how the program is, what it works from, and what it has recorded. Nothing here changes your figures.</div></div></div>' +
    '<div class="tabs">' + DEV_TABS.map(t => '<a data-dtab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + esc(t[1]) +
      (t[0] === 'faults' && d.errors.some(e => !e.before) ? '<span class="count bad">' + d.errors.filter(e => !e.before).length + '</span>' : '') + (t[0] === 'health' && d.health.some(h => !h.ok) ? '<span class="count bad">!</span>' : '') + '</a>').join('') + '</div>' +
    '<div class="card">' + body[tab]() + '</div>';
  $$('[data-dtab]', main).forEach(a => { a.onclick = () => { P.devTab = a.dataset.dtab; render(); }; });
  const out = $('#devOut');
  const c = $('#devChecks');
  if (c) c.onclick = async () => {
    c.disabled = true; out.innerHTML = '<p class="muted">Checking…</p>';
    try { const r = await api('POST', 'diagnostics', { action: 'run_checks' });
      out.innerHTML = '<table class="tbl" style="margin-top:12px"><tbody>' + r.checks.map(x => '<tr><td style="width:60px">' + esc(x.id) + '</td><td style="width:90px">' + pill(x.ok, x.ok ? 'passed' : 'FAILED') + '</td><td>' + esc(x.title) + '</td><td class="muted">' + esc(x.detail) + '</td></tr>').join('') + '</tbody></table>';
    } catch (x) { toast(x.message, true); }
    c.disabled = false;
  };
  const b = $('#devBackup');
  if (b) b.onclick = async () => { try { const r = await api('POST', 'backups', {}); toast('Backed up: ' + r.file); render(); } catch (x) { toast(x.message, true); } };
  const cp = $('#devCopy');
  if (cp) cp.onclick = async () => {
    const text = ['BMPropertyOS ' + d.version + ' (' + d.released + '), database layout ' + (d.layouts[0] ? d.layouts[0].version : '?')]
      .concat(d.health.map(h => h.item + ': ' + (h.ok ? 'fine' : 'LOOK') + ' - ' + h.detail))
      .concat(d.errors.slice(0, 10).map(e => 'fault ' + e.at + (e.before ? ' (before this version)' : '') + ': ' + e.detail)).join('\n');
    try { await navigator.clipboard.writeText(text); toast('Copied. It holds the version, the health list and the latest fault messages: read it before you send it.'); } catch (e) { toast('Could not copy.', true); }
  };
};
