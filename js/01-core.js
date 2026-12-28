/* BMPropertyOS screens: the frame, sign-in, and the system screens (Home, Settings, History, Updates, Diagnostics).
   Plain JavaScript, no framework. Every figure and rule comes from the engine; the screens only show and ask. */
'use strict';

const S = { state: null, screen: 'home', csrf: null };

/* ---------------------------------------------------------------- talking to the engine */
// Desktop app: down the private pipe (window.bmpos, from preload.js). Browser version: /api/ on 127.0.0.1.
async function api(method, path, body, files) {
  let r;
  if (window.bmpos) {
    r = await window.bmpos.call(method, path, body || null, files || null);
  } else {
    const o = { method, headers: {}, credentials: 'same-origin' };
    if (S.csrf) o.headers['X-CSRF'] = S.csrf;
    if (body || files) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(Object.assign({}, body || {}, files ? { files } : {})); }
    const res = await fetch('/api/' + path, o);
    r = { status: res.status, json: await res.json().catch(() => ({})) };
  }
  const j = r.json || {};
  if (r.status === 401 && j.signin && path !== 'state') { S.state = null; render(); }
  if (r.status >= 400) throw new Error(j.error || ('Error ' + r.status));
  return j;
}

function fileToB64(file) {
  return new Promise((ok, bad) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1] || '');
    fr.onerror = () => bad(new Error('The file could not be read.'));
    fr.readAsDataURL(file);
  });
}

/* ---------------------------------------------------------------- small helpers */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, el) => (el || document).querySelector(sel);
const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
const isAdmin = () => S.state && S.state.role === 'admin';
function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('bmpos.' + k) || 'null'); localStorage.setItem('bmpos.' + k, JSON.stringify(v)); } catch (e) { return null; } }

function toast(text, bad) {
  const t = $('#toast');
  t.textContent = text; t.className = bad ? 'bad' : ''; t.style.display = 'block';
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.style.display = 'none'; }, bad ? 7000 : 3500);
}

/* A small form in a window. fields: [{name,label,type,value,required}]. Resolves with the values, or null if cancelled. */
function ask(title, text, fields, okLabel) {
  /* 0.63.0: a reason for the History is never a must: left empty, the dialog's own title is kept as the reason */
  fields = fields.map(f => f.name === 'reason' ? Object.assign({}, f, { required: false, label: String(f.label).replace(/\s*\(for (the )?History\)/i, '') + ' (optional)' }) : f);
  return new Promise(done => {
    const m = $('#modal');
    m.innerHTML = '<div class="card form" role="dialog" aria-modal="true"><h2>' + esc(title) + '</h2>' +
      (text ? '<p>' + text + '</p>' : '') +
      fields.map(f => '<label>' + esc(f.label) + (f.type === 'select'
        ? '<select name="' + esc(f.name) + '">' + (f.opts || []).map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === String(f.value == null ? '' : f.value) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>'
        : '<input name="' + esc(f.name) + '" type="' + (f.type || 'text') + '" value="' + esc(f.value == null ? '' : f.value) + '"' + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>') +
        (f.help ? '<span class="muted small">' + esc(f.help) + '</span>' : '') + '</label>').join('') +
      '<p class="muted" id="askMsg"></p><div class="row"><button class="primary" id="askOk">' + esc(okLabel || 'OK') + '</button><button id="askNo">Cancel</button></div></div>';
    m.hidden = false;
    const first = $('input', m); if (first) first.focus();
    const close = v => { m.hidden = true; m.innerHTML = ''; done(v); };
    $('#askNo').onclick = () => close(null);
    const go = () => {
      const v = {};
      for (const f of fields) {
        v[f.name] = $('[name="' + f.name + '"]', m).value;
        if (f.required && !v[f.name].trim()) { $('#askMsg').textContent = f.label + ' is needed.'; return; }
        if (f.name === 'reason' && v.reason.trim().length < 3) v.reason = title;
      }
      close(v);
    };
    $('#askOk').onclick = go;
    m.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName !== 'SELECT') go(); if (e.key === 'Escape') close(null); };
  });
}

/* A grid: columns [{key,label,width,edit,num,render}], rows [{...}]. Click an editable cell to change it in place
   (Enter saves, Esc cancels), drag a column heading's edge to resize; widths are remembered per grid. */
function grid(id, cols, rows, onEdit, rowClass) {
  const widths = store('w.' + id) || {};
  // 0.7.0: every list of 8 or more rows gets a search box; every heading sorts when clicked (as in Estate Ledger's registers)
  let h = (rows.length >= 8 ? '<div class="gridtools noprint"><input class="gridsearch" data-for="' + esc(id) + '" placeholder="Search these ' + rows.length + ' rows…"><span class="muted small" data-count="' + esc(id) + '"></span></div>' : '') +
    '<div class="gridwrap"><table class="grid" id="' + esc(id) + '"><colgroup>' + cols.map(c => '<col style="width:' + (widths[c.key] || c.width || 160) + 'px">').join('') + '</colgroup><thead><tr>';
  h += cols.map((c, i) => '<th data-i="' + i + '"' + (c.label ? ' title="Click to sort"' : '') + '>' + esc(c.label) + '<span class="sortmark"></span><span class="grip" title="Drag to resize"></span></th>').join('') + '</tr></thead><tbody>';
  if (!rows.length) h += '<tr><td colspan="' + cols.length + '" class="muted">Nothing yet.</td></tr>';
  rows.forEach((r, ri) => {
    h += '<tr data-r="' + ri + '" class="' + esc(rowClass ? rowClass(r) : '') + '">' + cols.map(c => {
      const v = c.render ? c.render(r) : esc(r[c.key]);
      const sv = c.raw ? c.raw(r) : r[c.key];
      const cls = [(c.edit && onEdit && isAdmin()) ? 'edit' : '', c.num ? 'num' : ''].join(' ').trim();
      return '<td data-k="' + esc(c.key) + '" data-v="' + esc(sv == null || typeof sv === 'object' ? '' : sv) + '" class="' + cls + '"' + (c.edit && onEdit && isAdmin() ? ' title="Click to change"' : '') + '>' + v + '</td>';
    }).join('') + '</tr>';
  });
  h += '</tbody></table></div>';
  setTimeout(() => wireGrid(id, cols, rows, onEdit), 0);
  return h;
}

function wireGrid(id, cols, rows, onEdit) {
  const t = document.getElementById(id); if (!t) return;
  const body = $('tbody', t);
  const search = document.querySelector('.gridsearch[data-for="' + id + '"]');
  if (search) search.oninput = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    $$('tr[data-r]', body).forEach(tr => { const txt = tr.textContent.toLowerCase(); const ok = words.every(w => txt.includes(w)); tr.hidden = !ok; if (ok) shown++; });
    const c = document.querySelector('[data-count="' + id + '"]'); if (c) c.textContent = words.length ? shown + ' shown' : '';
  };
  $$('th', t).forEach(th => {
    th.onclick = e => {
      if (e.target.classList.contains('grip') || !cols[+th.dataset.i].label) return;
      const i = +th.dataset.i, dir = th.dataset.dir === 'asc' ? 'desc' : 'asc';
      $$('th', t).forEach(x => { delete x.dataset.dir; $('.sortmark', x).textContent = ''; });
      th.dataset.dir = dir; $('.sortmark', th).textContent = dir === 'asc' ? ' ▲' : ' ▼';
      const val = tr => { const td = tr.children[i]; return td ? (td.dataset.v !== '' ? td.dataset.v : td.textContent) : ''; };
      const trs = $$('tr[data-r]', body);
      trs.sort((a, b) => {
        const x = val(a), y = val(b), nx = parseFloat(x), ny = parseFloat(y);
        const c = (!isNaN(nx) && !isNaN(ny) && /^-?[\d.]+$/.test(x) && /^-?[\d.]+$/.test(y)) ? nx - ny : String(x).localeCompare(String(y), 'en-GB', { numeric: true });
        return dir === 'asc' ? c : -c;
      });
      trs.forEach(tr => body.appendChild(tr));
    };
  });
  $$('th .grip', t).forEach(g => {
    g.onmousedown = e => {
      e.preventDefault();
      const th = g.parentElement, i = +th.dataset.i, col = $$('col', t)[i], x0 = e.clientX, w0 = col.getBoundingClientRect().width || th.offsetWidth;
      const move = ev => { col.style.width = Math.max(50, w0 + ev.clientX - x0) + 'px'; };
      const up = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
        const w = store('w.' + id) || {}; w[cols[i].key] = parseInt(col.style.width, 10); store('w.' + id, w);
      };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    };
  });
  if (!onEdit) return;
  $$('td.edit', t).forEach(td => {
    td.onclick = () => {
      if (td.classList.contains('editing')) return;
      const row = rows[+td.parentElement.dataset.r], key = td.dataset.k, col = cols.find(c => c.key === key) || {};
      const rawv = col.raw ? col.raw(row) : row[key], old = rawv == null ? '' : String(rawv), shown = td.innerHTML;
      td.classList.add('editing');
      const opts = typeof col.opts === 'function' ? col.opts(row) : col.opts;
      td.innerHTML = opts ? '<select>' + opts.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + (String(v) === old ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>'
        : '<input value="' + esc(old) + '">';
      const inp = $('input, select', td); inp.focus(); if (inp.select) inp.select();
      let busy = false;
      const finish = async save => {
        if (busy) return; busy = true;
        if (save && inp.value !== old) {
          try { await onEdit(row, key, inp.value); return; } catch (x) { toast(x.message, true); }
        }
        td.classList.remove('editing'); td.innerHTML = shown; busy = false;
      };
      inp.onkeydown = e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
      if (opts) inp.onchange = () => finish(true);
      inp.onblur = () => finish(true);
    };
  });
}

/* ---------------------------------------------------------------- the frame */
const SCREENS = [
  ['home', 'Home'], ['properties', 'Properties'], ['money', 'Money in and out'], ['owners', 'Owners and tax'], ['sep'],
  ['settings', 'Settings'], ['history', 'History of changes'], ['sep'],
  ['updates', 'Updates'], ['diagnostics', 'Diagnostics'],
];

async function start() {
  try { S.state = await api('GET', 'state'); S.csrf = S.state.csrf; } catch (e) { S.state = null; }
  if (!S.state && !S.resumeTried) {           // 0.11.0: "Keep me signed in on this PC" (once per opening)
    S.resumeTried = true;
    try { await api('POST', 'resume', {}); S.state = await api('GET', 'state'); S.csrf = S.state.csrf; } catch (e) { S.state = null; }
  }
  render();
}
const refresh = start;            // after a change: read the state again (name, version) and redraw

/* 0.7.0: the side menu in groups, as in Estate Ledger. A screen not named in a group goes under "More". */
const NAV_GROUPS = [['Portfolio', ['home', 'properties', 'checks']], ['Money', ['money', 'agents', 'loans', 'import', 'travel']],
  ['Compliance', ['certs', 'repairs']], ['Tax', ['owners']], ['System', ['settings', 'history', 'updates', 'diagnostics']]];
const NAV_ICON = { home: '▦', properties: '⌂', checks: '✓', money: '£', agents: '≡', loans: '%', import: '⇩', travel: '➚', certs: '◷', repairs: '⚒',
  owners: '¶', settings: '⚙', history: '↺', updates: '⇪', diagnostics: 'ⓘ' };
function navHtml() {
  const label = {}; SCREENS.forEach(s => { if (s[0] !== 'sep') label[s[0]] = s[1]; });
  const used = new Set(), groups = NAV_GROUPS.map(g => [g[0], g[1].filter(k => label[k] && used.add(k))]);
  const rest = Object.keys(label).filter(k => !used.has(k));
  if (rest.length) groups.push(['More', rest]);
  return groups.filter(g => g[1].length).map(g => '<div class="navgroup">' + esc(g[0]) + '</div>' + g[1].map(k =>
    '<a data-s="' + k + '" class="' + (S.screen === k ? 'on' : '') + '"><span class="ico">' + (NAV_ICON[k] || '•') + '</span><span class="lbl">' + esc(label[k]) +
    '</span><span class="count" id="cnt-' + k + '" hidden></span></a>').join('')).join('');
}
async function navCounts() {
  try {
    const c = await api('GET', 'counts');
    const put = (k, n, bad) => {
      const el = document.getElementById('cnt-' + k);
      if (el && n) {
        el.textContent = n; el.hidden = false; el.className = 'count' + (bad ? ' bad' : '');
        const ar = el.closest('.navarea'); if (ar) ar.classList.add('hasnew');   // 0.48.0: a dot on a closed section
      }
    };
    put('certs', c.reminders, false); put('checks', c.checks, c.problems > 0); put('home', c.checks, c.problems > 0); put('intake', c.intake, false); put('mail', c.mail, false); put('phone', c.phone, false);
  } catch (e) { /* the menu works without its numbers */ }
}

async function render() {
  const app = $('#app');
  if (!S.state) return renderSignIn(app);
  // 0.48.0: redrawing after a click keeps your place. If the page shows the same heading afterwards (the same
  // screen), it goes back to where you were scrolled; a different page starts at the top. The menu keeps its place.
  const oldNav = $('.nav'), navY = oldNav ? oldNav.scrollTop : 0, oldH1 = $('#main h1'), headWas = oldH1 ? oldH1.textContent : null;
  const y = window.scrollY, keepH = document.documentElement.scrollHeight;
  document.body.style.minHeight = keepH + 'px';           // stops the page shrinking (and jumping) while it loads
  app.innerHTML =
    '<div class="shell"><nav class="nav"><div class="brand"><img src="icon.svg" alt=""><div><b>' + esc(S.state.business_name) + '</b><span>Property OS</span></div></div>' +
    navHtml() +
    '<div class="navfoot"><div>' + esc(S.state.user) + (isAdmin() ? '' : ' (view only)') + '</div><div class="ver">version ' + esc(S.state.program_version) + '</div>' +
    '<button id="signOut">Sign out</button></div></nav><div class="page">' +
    (S.state.test_copy ? '<div class="banner">TEST COPY: changes here do not touch the live data.</div>' : '') +
    '<main class="main" id="main"><p class="muted">Loading…</p></main></div></div>';
  $$('.nav a').forEach(a => { a.onclick = () => { S.screen = a.dataset.s; if (typeof P !== 'undefined' && a.dataset.s === 'properties') P.prop = null; render(); }; });
  navCounts();
  if (typeof sectionBar === 'function') sectionBar();   // 0.56.0: Home and the four sections across the top
  if (typeof gBanner === 'function') gBanner();      // 0.11.1: Reconnect Google when the weekly link has ended
  if (typeof yearBar === 'function') yearBar();      // 0.13.0: the return being prepared and the day-to-day year
  $('#signOut').onclick = async () => { try { await api('POST', 'logout', {}); } catch (e) { /* signed out anyway */ } S.state = null; S.csrf = null; if (typeof CMP !== 'undefined') CMP.file = CMP.read = CMP.pdf = null; render(); };
  const nav = $('.nav'); if (nav) nav.scrollTop = navY;
  try { await (SCREEN_FN[S.screen] || SCREEN_FN.home)($('#main')); } catch (x) { $('#main').innerHTML = '<div class="card"><p class="pill bad">Could not show this screen</p><p>' + esc(x.message) + '</p></div>'; }
  document.body.style.minHeight = '';
  const h1 = $('#main h1');
  window.scrollTo(0, headWas !== null && h1 && h1.textContent === headWas ? Math.min(y, document.documentElement.scrollHeight) : 0);
}

async function renderSignIn(app) {
  let setup = { needs_user: false };
  try { setup = await api('GET', 'setup'); } catch (e) { /* the engine explains below */ }
  app.innerHTML = '<div class="signin"><div class="signin-brand"><img src="icon.svg" alt=""><div><b>BMPropertyOS</b><span>Property operating system</span></div></div>' +
    '<div class="card form"><h2>' + (setup.needs_user ? 'Set up your sign-in' : 'Sign in') + '</h2>' +
    (setup.needs_user ? '<p>This is the first time BMPropertyOS has been opened on this PC. Choose a user name and a password (at least 10 characters). You become the administrator.</p>' : '') +
    (setup.google_signin ? '<p><button id="gSignIn" class="google"><b>G</b> Sign in with Google</button></p>' +
      '<p class="muted small">Opens Google\'s own page in your web browser. Choose your account there, then come back here.</p><div class="or"><span>or with your password</span></div>' : '') +
    '<label>User name<input type="text" id="u" autocomplete="username"></label>' +
    '<label>Password<input type="password" id="p" autocomplete="' + (setup.needs_user ? 'new-password' : 'current-password') + '"></label>' +
    (setup.needs_user ? '' : '<label class="keepbox"><input type="checkbox" id="keep" checked> Keep me signed in on this PC for ' + (setup.keep_days || 30) + ' days</label>') +
    '<p><button class="primary" id="go">' + (setup.needs_user ? 'Create and sign in' : 'Sign in') + '</button></p>' +
    '<p id="msg" class="muted" role="status"></p></div>' +
    '<p class="muted small signin-foot">Signing out ends "keep me signed in" on this PC. Version ' + esc(setup.version || '') + '</p></div>';
  const keep = () => !!($('#keep') && $('#keep').checked);
  const go = async () => {
    try {
      await api('POST', setup.needs_user ? 'setup' : 'login', { username: $('#u').value, password: $('#p').value, keep: keep() });
      await start();
    } catch (x) { $('#msg').textContent = x.message; }
  };
  const gb = $('#gSignIn');
  if (gb) gb.onclick = async () => {
    gb.disabled = true;
    try {
      const r = await api('POST', 'google_login', { action: 'start', keep: keep() });
      $('#msg').textContent = 'Waiting for Google in your browser…';
      for (let i = 0; i < 200; i++) {
        await new Promise(ok => setTimeout(ok, 1500));
        const c = await api('POST', 'google_login', { action: 'check', ticket: r.ticket });
        if (c.ok) { await start(); return; }
      }
      $('#msg').textContent = 'Nothing came back from Google. Try again.';
    } catch (x) { $('#msg').textContent = x.message; }
    gb.disabled = false;
  };
  $('#go').onclick = go;
  $('#p').onkeydown = e => { if (e.key === 'Enter') go(); };
  $('#u').focus();
}

/* ---------------------------------------------------------------- the screens */
const SCREEN_FN = {};

SCREEN_FN.home = async main => {
  main.innerHTML = '<h1>Home</h1><div class="card"><p>This is the first build of the property operating system. ' +
    'The property areas (register, ownership, tenancies, money, mortgages, tax) are added one at a time, each after its specification and worked examples are agreed.</p>' +
    '<p class="muted">Data folder: <span class="mono">' + esc(S.state.data_folder) + '</span></p></div>';
};

SCREEN_FN.settings = async main => {
  const d = await api('GET', 'settings');
  main.innerHTML = '<h1>Settings</h1><p class="muted">Click a value to change it. Every change is kept in the History of changes, with a way to put it back.</p>' +
    grid('settingsGrid', [{ key: 'label', label: 'Setting', width: 220 }, { key: 'value', label: 'Value', width: 420, edit: true }, { key: 'help', label: 'Note', width: 320 }],
      d.settings, async (row, key, value) => {
        await api('POST', 'settings', { key: row.key, value });
        toast(row.label + ' changed. It can be put back from the History of changes.');
        await refresh();
      });
};

SCREEN_FN.history = async main => {
  const d = await api('GET', 'history');
  const show = v => v == null ? '<span class="muted">(empty)</span>' : esc(typeof v === 'string' ? v : JSON.stringify(v));
  main.innerHTML = '<h1>History of changes</h1><p class="muted">Every change, with who made it, when, and the value before and after. Put back a change to restore the value before it; putting back is itself recorded.</p>' +
    grid('historyGrid', [
      { key: 'id', label: 'No.', width: 60, num: true }, { key: 'at', label: 'When', width: 160, render: r => esc(String(r.at).replace('T', ' ')) }, { key: 'who', label: 'Who', width: 110 },
      { key: 'what', label: 'What', width: 190 }, { key: 'before', label: 'Before', width: 200, render: r => show(r.before) },
      { key: 'after', label: 'After', width: 200, render: r => show(r.after) },
      { key: 'reason', label: 'Reason / note', width: 200, render: r => esc(r.reason) + (r.reverses ? ' <span class="pill">puts back no. ' + r.reverses + '</span>' : '') },
      { key: 'act', label: '', width: 110, render: r => r.reversed_by ? '<span class="pill">put back (' + r.reversed_by + ')</span>' : (isAdmin() ? '<button data-undo="' + r.id + '">Put back</button>' : '') },
    ], d.changes, null, r => r.reversed_by ? 'reversed' : '');
  setTimeout(() => $$('[data-undo]', main).forEach(b => {
    b.onclick = async () => {
      const v = await ask('Put back change ' + b.dataset.undo, 'The value goes back to what it was before this change. This is recorded as a new change.', [{ name: 'reason', label: 'Reason', required: true }], 'Put back');
      if (!v) return;
      try { await api('POST', 'undo', { id: +b.dataset.undo, reason: v.reason }); toast('Put back.'); await refresh(); } catch (x) { toast(x.message, true); }
    };
  }), 0);
};

SCREEN_FN.updates = async main => {
  const d = await api('GET', 'updates');
  const waiting = d.waiting || [];
  main.innerHTML = '<h1>Updates</h1>' +
    '<div class="card"><div class="kv"><div>Version in use</div><div><b>' + esc(d.version) + '</b></div>' +
    '<div>Updates folder</div><div class="mono">' + esc(d.folder || '(not set: see Settings)') + '</div></div></div>' +
    '<div class="card"><h3>Waiting in the Updates folder</h3>' +
    (waiting.length ? grid('waitingGrid', [{ key: 'file', label: 'File', width: 240 }, { key: 'title', label: 'What it is', width: 260 },
      { key: 'version', label: 'Brings', width: 80 }, { key: 'state', label: 'State', width: 260, render: r => '<span class="pill ' + (r.state === 'ready' ? 'ok' : r.state === 'refused' ? 'bad' : '') + '">' + esc(r.state) + '</span> ' + esc(r.reason || '') },
      { key: 'act', label: '', width: 90, render: r => r.state === 'ready' && isAdmin() ? '<button data-open="' + esc(r.sha) + '">Open</button>' : '' }], waiting) : '<p class="muted">None.</p>') +
    (isAdmin() ? '<p class="row"><label class="row" style="gap:6px">Or choose an update file: <input type="file" id="packFile" accept=".zip" style="width:auto"></label></p>' : '') +
    '</div><div id="packBox"></div>' +
    '<div class="card"><h3>Updates applied</h3>' + grid('appliedGrid', [{ key: 'at', label: 'When', width: 160 }, { key: 'title', label: 'Update', width: 260 },
      { key: 'from_version', label: 'From', width: 70 }, { key: 'version', label: 'To', width: 70 },
      { key: 'status', label: 'State', width: 200, render: r => '<span class="pill ' + (r.status === 'confirmed' ? 'ok' : r.status === 'failed' ? 'bad' : 'warn') + '">' + esc({ confirmed: 'In place, checked', pending: 'Waiting for its check', failed: 'Taken off', undone: 'Undone' }[r.status] || r.status) + '</span>' },
      { key: 'by', label: 'By', width: 100 }], d.applied || []) +
    (d.can_undo && isAdmin() ? '<p style="margin-top:10px"><button class="danger" id="undoUpd">Undo the latest update</button> <span class="muted">Puts the program files back as they were before it. The data is not touched.</span></p>' : '') +
    '</div>';
  const show = async (body, files) => {
    try { const r = await api('POST', 'updates', Object.assign({ action: 'inspect' }, body), files); showPack(r.pack); } catch (x) { toast(x.message, true); }
  };
  $$('[data-open]', main).forEach(b => { b.onclick = () => show({ sha: b.dataset.open }); });
  const pf = $('#packFile');
  if (pf) pf.onchange = async () => { const f = pf.files[0]; if (f) show({}, [{ field: 'file0', filename: f.name, b64: await fileToB64(f) }]); };
  const ub = $('#undoUpd');
  if (ub) ub.onclick = async () => {
    const v = await ask('Undo the latest update', 'The program files go back to the version before it, and the program restarts. Your data is not touched.', [], 'Undo it');
    if (!v) return;
    try { const r = await api('POST', 'updates', { action: 'undo' }); toast(r.restarting ? 'Undone. The program is restarting…' : 'Undone. Close the program and open it again.'); } catch (x) { toast(x.message, true); }
  };
};

function showPack(p) {
  const box = $('#packBox');
  box.innerHTML = '<div class="card"><h3>' + esc(p.title) + '</h3><div class="kv">' +
    '<div>Brings version</div><div><b>' + esc(p.version) + '</b> (needs ' + esc(p.requires.join(' or ')) + ' installed first)</div>' +
    '<div>What changed</div><div>' + esc(p.notes || '-') + '</div>' +
    (p.proof ? '<div>Proved before sending</div><div>' + esc(p.proof) + '</div>' : '') +
    '<div>Files</div><div>' + p.files.map(f => '<span class="mono">' + esc(f.path) + '</span> <span class="pill">' + esc(f.what) + '</span>').join('<br>') + '</div>' +
    '<div>Check code</div><div class="check">' + esc(p.check) + '</div></div>' +
    (p.problems.length ? '<p class="pill bad" style="margin-top:10px">' + esc(p.problems[0]) + '</p>' :
      '<p style="margin-top:12px">Make sure the check code above is the one in the note that came with the file. If it differs, do not apply it.</p>' +
      '<div class="row"><input id="chk" placeholder="Type the check code" style="width:200px"><button class="primary" id="applyBtn">Back up, apply and restart</button></div>') +
    '</div>';
  const b = $('#applyBtn');
  if (b) b.onclick = async () => {
    b.disabled = true;
    try {
      const r = await api('POST', 'updates', { action: 'apply', token: p.token, check: $('#chk').value });
      box.innerHTML = '<div class="card"><p class="pill ok">Applied</p><p>The database was backed up first. ' +
        (r.restarting ? 'The program is restarting and will check itself; this screen comes back by itself.' : 'Close the program and open it again: it checks itself as it starts.') + '</p></div>';
    } catch (x) { toast(x.message, true); b.disabled = false; }
  };
}

/* 0.18.0: the second backup copy, in a "BMPropertyOS backups" folder in Google Drive (bmpos/drivebackup.py) */
function driveHtml(d) {
  if (!d) return '';
  const when = d.at ? d.at.replace('T', ' at ') : '';
  const last = d.ok ? '<span class="pill ok">Last copy ' + esc(when) + '</span> ' + esc(d.file || '') :
    d.at ? '<span class="pill bad">Last try failed ' + esc(when) + '</span> ' + esc(d.error || '') + (d.last_ok ? ' (last good copy ' + esc(d.last_ok.replace('T', ' at ')) + ')' : '') : '<span class="pill warn">No copy in Google Drive yet</span>';
  const how = !d.connected ? 'Connect Google on the Google account screen, and tick "Save backup copies" on Google\'s page.' :
    !d.can_backup ? 'One more permission needed: press Connect again on the Google account screen and tick "Save backup copies in a BMPropertyOS backups folder".' :
    d.setting === 'daily' ? 'Once a day when the program starts, and when you press the button. The newest ' + d.keep + ' are kept; older ones go to Drive\'s bin.' :
    'Turned off on Settings ("Second backup in Google Drive"). The button still works.';
  return '<h4 style="margin:14px 0 4px">Second copy in Google Drive</h4><p>' + last + '</p><p class="muted small">Folder "' + esc(d.folder) + '" in your Google Drive. ' + esc(how) +
    ' Only the program\'s own files there can be seen or changed by it.</p>' + (isAdmin() && d.can_backup ? '<p><button id="driveBackup">Back up to Google Drive now</button></p>' : '');
}
/* 0.54.0: data protection (bmpos/vault.py) */
function protHtml(p) {
  if (!p) return '';
  const bl = p.bitlocker || {};
  const blPill = bl.ok === true ? '<span class="pill ok">BitLocker on</span>' : bl.ok === false ? '<span class="pill bad">BitLocker ' + esc(bl.state) + '</span>' : '<span class="pill warn">BitLocker not known</span>';
  const ins = p.install || {};
  const addon = p.addon ? '<span class="pill ok">Encryption add-on installed</span>' :
    ins.state === 'running' ? '<span class="pill warn">Installing the add-on…</span>' :
    '<span class="pill bad">Encryption add-on missing</span>' + (ins.state === 'failed' ? ' <span class="muted small">' + esc(ins.detail || '') + '</span>' : '');
  const key = p.error ? '<span class="pill bad">' + esc(p.error) + '</span>' : p.set ? '<span class="pill ok">Files leaving this PC are encrypted</span> <span class="muted small">passphrase set ' + esc((p.set_at || '').replace('T', ' at ')) + '</span>' :
    '<span class="pill warn">No data passphrase yet: Drive backups and the phone copy are not encrypted</span>';
  const adm = isAdmin();
  return '<div class="card" id="protCard"><h3>Data protection</h3>' +
    '<p>' + blPill + ' <span class="muted small">' + esc(bl.detail || ('Drive ' + (bl.drive || '') + ': the database, kept documents and backups on this PC are encrypted by Windows.')) + '</span>' + (adm ? ' <button id="blAgain" class="small">Check again</button>' : '') + '</p>' +
    '<p>' + addon + (adm && !p.addon && ins.state !== 'running' ? ' <button id="addonGo">Install the encryption add-on</button>' : '') + '</p>' +
    '<p>' + key + '</p>' +
    '<p class="muted small">Once a passphrase is set, the copies sent to Google Drive (daily backup, phone overview and phone copy) are encrypted with AES-256 using a key made from it. Your phone asks for the same passphrase once. This PC keeps the key, protected by your Windows sign-in, so you are not asked again here. Write the passphrase down somewhere safe: a Drive backup restored on a new PC needs it.</p>' +
    (adm && p.addon ? '<div class="form" style="max-width:520px"><label>' + (p.set ? 'New data passphrase' : 'Data passphrase') + ' (at least ' + p.min_passphrase + ' characters)<input type="password" id="vp1" autocomplete="new-password"></label>' +
      '<label>Type it again<input type="password" id="vp2" autocomplete="new-password"></label><p><button class="primary" id="vpSet">' + (p.set ? 'Change passphrase' : 'Set passphrase') + '</button>' +
      (p.set ? ' <button id="vpTest">Test I remember it</button>' : '') + '</p></div>' : '') + '</div>';
}
function wireProt() {
  const re = async (body, msg) => { try { const r = await api('POST', 'backups', body); if (msg) toast(msg(r)); render(); } catch (x) { toast(x.message, true); } };
  const a = $('#blAgain'); if (a) a.onclick = () => re({ action: 'bitlocker' });
  const g = $('#addonGo'); if (g) g.onclick = () => { g.disabled = true; re({ action: 'install_addon' }, () => 'Installing. This page shows when it has finished (press Check again or reopen it).'); };
  const s = $('#vpSet'); if (s) s.onclick = () => re({ action: 'passphrase', passphrase: $('#vp1').value, again: $('#vp2').value }, () => 'Passphrase set. From now on, what goes to Google Drive is encrypted.');
  const t = $('#vpTest'); if (t) t.onclick = async () => { try { const r = await api('POST', 'backups', { action: 'check_passphrase', passphrase: $('#vp1').value }); toast(r.right ? 'Yes, that is the current passphrase.' : 'No, that is not the current passphrase.', !r.right); } catch (x) { toast(x.message, true); } };
}
SCREEN_FN.diagnostics = async main => {
  const [d, b, a] = await Promise.all([api('GET', 'diagnostics'), api('GET', 'backups'), api('GET', 'audit')]);
  const kv = [['Version', d.version + ' (' + d.released + ')'], ['Running as', d.running_as], ['Python', d.python], ['System', d.platform],
    ['Program folder', d.program_folder], ['Data folder', d.data_folder], ['Database', d.database + ' (' + Math.round(d.database_bytes / 1024) + ' KB)'],
    ['Database layout', 'version ' + d.layout_version], ['Audit log', d.audit_chain]];
  main.innerHTML = '<h1>Health and backups</h1><div class="card"><div class="kv">' + kv.map(r => '<div>' + esc(r[0]) + '</div><div class="mono">' + esc(r[1]) + '</div>').join('') + '</div>' +
    (isAdmin() ? '<p style="margin-top:12px"><button id="runChecks">Run checks now</button> <button id="copyDiag">Copy diagnostic report</button></p>' : '') + '<div id="checks"></div></div>' +
    '<div class="card"><h3>Backups</h3><p class="muted">Taken at every start (the latest ' + '30 kept by default), before every update, and when asked. Folder: <span class="mono">' + esc(b.folder) + '</span></p>' +
    (isAdmin() ? '<p><button id="mkBackup">Back up now</button></p>' : '') +
    driveHtml(b.drive) + (b.drive && b.drive.encrypted ? '<p class="muted small">The last Drive copy was encrypted.</p>' : '') +
    grid('backupGrid', [{ key: 'file', label: 'File', width: 420 }, { key: 'at', label: 'When', width: 170 }, { key: 'bytes', label: 'Size (KB)', width: 100, num: true, render: r => Math.round(r.bytes / 1024) }], b.backups.slice(0, 50)) + '</div>' +
    protHtml(b.protection) + '<div class="card"><h3>Audit log (latest 300)</h3>' + grid('auditGrid', [{ key: 'id', label: 'No.', width: 60, num: true }, { key: 'at', label: 'When', width: 160 }, { key: 'who', label: 'Who', width: 110 }, { key: 'action', label: 'What', width: 200 }, { key: 'detail', label: 'Detail', width: 400 }], a.entries) + '</div>';
  wireProt();
  const rc = $('#runChecks');
  if (rc) rc.onclick = async () => {
    rc.disabled = true; $('#checks').innerHTML = '<p class="muted">Checking…</p>';
    try {
      const r = await api('POST', 'diagnostics', { action: 'run_checks' });
      $('#checks').innerHTML = '<table class="grid" style="margin-top:12px"><tbody>' + r.checks.map(c => '<tr><td style="width:60px">' + esc(c.id) + '</td><td style="width:90px"><span class="pill ' + (c.ok ? 'ok' : 'bad') + '">' + (c.ok ? 'passed' : 'FAILED') + '</span></td><td>' + esc(c.title) + '</td><td class="muted">' + esc(c.detail) + '</td></tr>').join('') + '</tbody></table>';
    } catch (x) { toast(x.message, true); }
    rc.disabled = false;
  };
  const cd = $('#copyDiag');
  if (cd) cd.onclick = async () => {
    const text = kv.map(r => r[0] + '\t' + r[1]).join('\n');
    try { await navigator.clipboard.writeText(text); toast('Copied. Paste it when asking for a fix.'); } catch (e) { toast('Could not copy: select the details and copy them by hand.', true); }
  };
  const db2 = $('#driveBackup');
  if (db2) db2.onclick = async () => { db2.disabled = true; try { const r = await api('POST', 'backups', { action: 'drive' }); toast('Copied to Google Drive: ' + r.file); render(); } catch (x) { toast(x.message, true); db2.disabled = false; } };
  const mb = $('#mkBackup');
  if (mb) mb.onclick = async () => { try { const r = await api('POST', 'backups', {}); toast('Backed up: ' + r.file); render(); } catch (x) { toast(x.message, true); } };
};

/* start() runs at the end of the last screen file (02-property.js), once every screen is defined. */
