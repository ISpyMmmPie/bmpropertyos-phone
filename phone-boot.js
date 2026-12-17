/* BMPropertyOS phone app (0.53.0): loaded before the screens. The screens are the laptop's own (js/*.js); they ask
   api() for each page, and api() asks window.bmpos.call when it exists (01-core.js). Here window.bmpos.call answers
   from the phone copy (copy.json, written into your Google Drive by the laptop: bmpos/phonecopy.py) instead of the
   laptop's engine. Nothing on the phone changes a record: a change is sent as an entry to the Drive Inbox and waits
   on the laptop for a tick (bmpos/phonelink.py), as the first phone app did.

   Google: your own sign-in, in this browser, with Google's sign-in library. Read only for Drive (to find the copy the
   laptop made), plus "files this app makes" (to put entries in the Inbox). The sign-in lasts about an hour; the copy
   is kept on the phone so the screens open without a signal. Nothing is sent anywhere else. */
'use strict';

const PHONE = {
  copy: null, token: null, tokenAt: 0, ready: null, why: '', drive: null,
  SCOPES: 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file',
  FOLDER_MIME: 'application/vnd.google-apps.folder',
};

/* ---------------------------------------------------------------- keeping the copy on the phone */
const PCACHE = 'bmpos-phone-copy';
async function keepCopy(text) {
  try { const c = await caches.open(PCACHE); await c.put('copy.json', new Response(text, { headers: { 'Content-Type': 'application/json' } })); } catch (e) { /* not kept: works while open */ }
}
async function keptCopy() {
  try { const c = await caches.open(PCACHE); const r = await c.match('copy.json'); return r ? await r.text() : null; } catch (e) { return null; }
}
async function forgetCopy() { try { await caches.delete(PCACHE); } catch (e) { /* nothing kept */ } }

function useCopy(text) {
  const c = JSON.parse(text);
  if (c.schema !== 'bmpos.phone.copy' || c.format !== 1) throw new Error('This copy was made by a different BMPropertyOS. Update the phone app or the laptop.');
  PHONE.copy = c;
  return c;
}

/* ---------------------------------------------------------------- Google Drive (your own sign-in) */
function gisLoaded() {
  return new Promise((ok, bad) => {
    if (window.google && google.accounts && google.accounts.oauth2) return ok();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => bad(new Error('Could not reach Google. Check the signal and try again.'));
    document.head.appendChild(s);
  });
}

function getToken(interactive) {
  return gisLoaded().then(() => new Promise((ok, bad) => {
    const cfg = window.PHONE_CONFIG || {};
    if (!cfg.client_id) return bad(new Error('The phone app has no Google client id yet (phone-config.js).'));
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cfg.client_id, scope: PHONE.SCOPES, prompt: interactive ? '' : 'none',
      callback: r => {
        if (r.error) return bad(new Error(r.error_description || r.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...PHONE.SCOPES.split(' '))) return bad(new Error('Both Google Drive permissions are needed: tick them both.'));
        PHONE.token = r.access_token; PHONE.tokenAt = Date.now(); ok(r.access_token);
      },
      error_callback: e => bad(new Error(e && e.type === 'popup_closed' ? 'Sign-in was closed before it finished.' : 'Google sign-in did not finish.')),
    });
    tc.requestAccessToken();
  }));
}

async function gfetch(url, opts) {
  if (!PHONE.token || Date.now() - PHONE.tokenAt > 50 * 60000) await getToken(true);
  const o = Object.assign({}, opts || {});
  o.headers = Object.assign({ Authorization: 'Bearer ' + PHONE.token }, o.headers || {});
  const r = await fetch(url, o);
  if (r.status === 401) { PHONE.token = null; throw new Error('Google sign-in ended. Press Refresh to sign in again.'); }
  if (!r.ok) {
    let msg = r.status;
    try { const j = await r.json(); msg = (j.error && j.error.message) || msg; } catch (e) { /* no detail */ }
    throw new Error('Google Drive said: ' + msg);
  }
  return r;
}
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
async function dfind(q) {
  const r = await gfetch(DRIVE + '?' + new URLSearchParams({ q: q + ' and trashed = false', fields: 'files(id,name,modifiedTime)', orderBy: 'modifiedTime desc', pageSize: '10' }));
  return (await r.json()).files || [];
}

/* The real Drive: the same folder and files the laptop uses (bmpos/phonelink.py GoogleDrive). */
const RealDrive = {
  async folder() {
    const f = await dfind("appProperties has { key='bmpos' and value='phone' } and mimeType = '" + PHONE.FOLDER_MIME + "'");
    if (!f.length) throw new Error('No "BMPropertyOS Phone" folder in this Google account yet. On the laptop, open Home > Phone, turn the phone link on and press Sync now.');
    return f[0].id;
  },
  async loadCopy() {
    const folder = await this.folder();
    const f = await dfind("'" + folder + "' in parents and appProperties has { key='bmpos' and value='copy' }");
    if (!f.length) throw new Error('The laptop has not made the phone copy yet. Update BMPropertyOS on the laptop to 0.53.0 or later and press Sync now on Home > Phone.');
    return (await gfetch(DRIVE + '/' + f[0].id + '?alt=media')).text();
  },
  async inbox() {
    const folder = await this.folder();
    const f = await dfind("'" + folder + "' in parents and name = 'Inbox' and mimeType = '" + PHONE.FOLDER_MIME + "'");
    if (f.length) return f[0].id;
    const r = await gfetch(DRIVE + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Inbox', mimeType: PHONE.FOLDER_MIME, parents: [folder] }) });
    return (await r.json()).id;
  },
  async upload(parent, name, mime, blob) {
    const meta = new Blob([JSON.stringify({ name, parents: [parent], mimeType: mime })], { type: 'application/json' });
    const fd = new FormData(); fd.append('metadata', meta); fd.append('file', blob);
    const r = await gfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body: fd });
    return (await r.json()).id;
  },
  /* photos first, the entry last, so the laptop never reads an entry whose photos are still on the way */
  async sendEntry(entry, photos) {
    const inbox = await this.inbox();
    const names = [];
    for (let i = 0; i < photos.length; i++) {
      const n = 'entry-' + entry.id + '-' + (i + 1) + '.jpg';
      await this.upload(inbox, n, 'image/jpeg', photos[i]);
      names.push(n);
    }
    const e = Object.assign({}, entry, { photos: names });
    await this.upload(inbox, 'entry-' + entry.id + '.json', 'application/json', new Blob([JSON.stringify(e)], { type: 'application/json' }));
    return true;
  },
  signIn: () => getToken(true),
  signOut() { if (PHONE.token && window.google && google.accounts) google.accounts.oauth2.revoke(PHONE.token, () => {}); PHONE.token = null; },
};
PHONE.drive = window.PHONE_FAKE || RealDrive;          // the tests give a pretend Drive; the real app never has one

/* ---------------------------------------------------------------- the copy */
async function refreshCopy() {
  const text = await PHONE.drive.loadCopy();
  useCopy(text);
  await keepCopy(text);
  return PHONE.copy;
}

/* ---------------------------------------------------------------- what the screens ask for */
function copyKey(path) {
  const [name, q] = String(path).split('?');
  const pairs = Array.from(new URLSearchParams(q || '').entries()).filter(p => p[1] !== '').sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return name + (pairs.length ? '?' + new URLSearchParams(pairs).toString() : '');
}
const LAPTOP_ONLY = 'That is done on the laptop. On the phone, use + Add to send rent, a repair, a receipt or a trip; it waits on the laptop for a tick.';

window.bmpos = {
  phone: true,
  async call(method, path, body) {
    await PHONE.ready;
    if (method === 'POST') {
      if (path === 'logout') { PHONE.drive.signOut(); await forgetCopy(); PHONE.copy = null; location.reload(); return { status: 200, json: { ok: true } }; }
      if (path === 'resume') return { status: 401, json: { error: 'Not signed in.' } };
      return { status: 400, json: { error: LAPTOP_ONLY } };
    }
    if (!PHONE.copy) return { status: 401, json: { error: 'Please sign in.', signin: true } };
    const k = copyKey(path), a = PHONE.copy.answers;
    if (Object.prototype.hasOwnProperty.call(a, k)) return { status: 200, json: JSON.parse(JSON.stringify(a[k])) };
    if (PHONE.copy.refused && PHONE.copy.refused[k]) return { status: 400, json: { error: PHONE.copy.refused[k] } };
    if (/^(docfile|docview|jobfiles|docinbox|intake|mail|bank|driveinbox|google|templates|phone|packs)\b/.test(k))
      return { status: 400, json: { error: 'Files kept on the laptop open there. Google Drive links open in Drive on the phone.' } };
    PHONE.missing = (PHONE.missing || []).concat([k]);
    return { status: 400, json: { error: 'This view is not in the phone copy. Open it on the laptop (or press Refresh if the laptop has synced since).' } };
  },
};

/* ---------------------------------------------------------------- opening: the copy kept here, or sign in */
function bootScreen(msg, err) {
  const app = document.getElementById('app');
  app.innerHTML = '<div class="signin phonesign"><div class="signin-brand"><img src="icon.svg" alt=""><div><b>BMPropertyOS</b><span>On your phone</span></div></div>' +
    '<div class="card form"><h2>Sign in with Google</h2><p>Use the Google account the laptop syncs to. The figures come from the copy your laptop puts in your Google Drive; changes you make here go to the laptop for a tick.</p>' +
    '<p><button class="primary google" id="phGo"><b>G</b> Sign in with Google</button></p>' +
    '<p class="' + (err ? 'bad' : 'muted') + '" id="phMsg" role="status">' + (msg || '') + '</p></div>' +
    '<p class="muted small signin-foot">Phone app ' + (window.PHONE_BUILD || '') + '. Only you can see your figures: they stay in your Google Drive.</p></div>';
}

PHONE.ready = new Promise(resolve => {
  const go = async () => {
    const kept = await keptCopy();
    if (kept) {
      try { useCopy(kept); return resolve(); } catch (e) { await forgetCopy(); }
    }
    bootScreen('');
    const wire = () => {
      document.getElementById('phGo').onclick = async () => {
        document.getElementById('phMsg').textContent = 'Signing in…';
        try {
          await PHONE.drive.signIn();
          document.getElementById('phMsg').textContent = 'Fetching the copy from your Google Drive…';
          await refreshCopy();
          resolve();
        } catch (x) { bootScreen(x.message, true); wire(); }
      };
    };
    wire();
  };
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
