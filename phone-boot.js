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
/* kept as it came from Drive: still encrypted when the laptop encrypted it (0.54.0) */
async function keepCopy(bytes) {
  try { const c = await caches.open(PCACHE); await c.put('copy.json', new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch (e) { /* not kept: works while open */ }
}
async function keptCopy() {
  try { const c = await caches.open(PCACHE); const r = await c.match('copy.json'); return r ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; }
}
async function forgetCopy() { try { await caches.delete(PCACHE); } catch (e) { /* nothing kept */ } await forgetKeys(); }

/* ---------------------------------------------------------------- 0.54.0: encrypted copies (bmpos/vault.py)
   Envelope: MAGIC 'BMPOSENC1' | key id (8) | salt (16) | nonce (12) | AES-256-GCM ciphertext + tag.
   Key: PBKDF2-HMAC-SHA256(passphrase, salt, 600,000) -> 40 bytes: the first 32 are the key, the last 8 the key id.
   The key is kept in this browser as a CryptoKey that cannot be read back out (IndexedDB); the passphrase is not kept. */
const VAULT = { MAGIC: new TextEncoder().encode('BMPOSENC1'), ITER: 600000, DB: 'bmpos-phone-keys' };
function toBytes(x) { return typeof x === 'string' ? new TextEncoder().encode(x) : x instanceof Uint8Array ? x : new Uint8Array(x); }
function isSealed(b) { return b.length > 61 && VAULT.MAGIC.every((v, i) => b[i] === v); }
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
function sealParts(b) { const m = VAULT.MAGIC.length; return { head: b.slice(0, m + 24), kid: b.slice(m, m + 8), salt: b.slice(m + 8, m + 24), nonce: b.slice(m + 24, m + 36), ct: b.slice(m + 36) }; }
function keyDb() {
  return new Promise((ok, bad) => { const r = indexedDB.open(VAULT.DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('keys'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
}
async function keyGet(kid) {
  try { const db = await keyDb(); return await new Promise(ok => { const q = db.transaction('keys').objectStore('keys').get(kid); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch (e) { return null; }
}
async function keyPut(kid, v) {
  try { const db = await keyDb(); await new Promise(ok => { const t = db.transaction('keys', 'readwrite'); t.objectStore('keys').put(v, kid); t.oncomplete = ok; t.onerror = ok; }); } catch (e) { /* kept for this visit only */ }
}
async function forgetKeys() { try { indexedDB.deleteDatabase(VAULT.DB); } catch (e) { /* none */ } PHONE.seal = null; }
async function deriveKey(passphrase, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: VAULT.ITER }, base, 320));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, kid: bits.slice(32) };
}
function askPassphrase(again) {
  return new Promise(ok => {
    const box = document.createElement('div');
    box.className = 'phpass';
    box.innerHTML = '<div class="card form" role="dialog" aria-modal="true" aria-labelledby="phpH"><h2 id="phpH">Data passphrase</h2>' +
      '<p>The laptop encrypts what it puts in your Google Drive. Type the data passphrase set on the laptop (Health and backups). It is asked for once on this phone.</p>' +
      (again ? '<p class="bad" role="alert">That passphrase does not open the copy. Try again.</p>' : '') +
      '<label>Passphrase<input type="password" id="phpIn" autocomplete="current-password"></label><p><button class="primary" id="phpGo">Open</button></p></div>';
    document.body.appendChild(box);
    const go = () => { const v = document.getElementById('phpIn').value; box.remove(); ok(v); };
    document.getElementById('phpGo').onclick = go;
    document.getElementById('phpIn').onkeydown = e => { if (e.key === 'Enter') go(); };
    document.getElementById('phpIn').focus();
  });
}
async function keyFor(parts) {
  const id = hex(parts.kid);
  let k = await keyGet(id), again = false;
  while (!k) {
    const pass = await askPassphrase(again);
    const d = await deriveKey(pass, parts.salt);
    if (hex(d.kid) === id) { k = { key: d.key, kid: parts.kid, salt: parts.salt }; await keyPut(id, k); } else again = true;
  }
  return k;
}
async function openSealed(bytes) {
  const p = sealParts(bytes), k = await keyFor(p);
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: p.nonce, additionalData: p.head }, k.key, p.ct); } catch (e) { throw new Error('The copy in Google Drive is damaged. Press Sync now on the laptop.'); }
  PHONE.seal = k;                                       // what the phone sends back is encrypted with the same key
  return new TextDecoder().decode(plain);
}
async function sealBytes(bytes) {
  const k = PHONE.seal; if (!k) return bytes;
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const head = new Uint8Array([...VAULT.MAGIC, ...k.kid, ...k.salt]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: head }, k.key, bytes));
  return new Uint8Array([...head, ...nonce, ...ct]);
}
async function copyText(raw) { const b = toBytes(raw); return isSealed(b) ? openSealed(b) : new TextDecoder().decode(b); }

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
    return new Uint8Array(await (await gfetch(DRIVE + '/' + f[0].id + '?alt=media')).arrayBuffer());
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
      const b = PHONE.seal ? new Blob([await sealBytes(new Uint8Array(await photos[i].arrayBuffer()))], { type: 'application/octet-stream' }) : photos[i];
      await this.upload(inbox, n, PHONE.seal ? 'application/octet-stream' : 'image/jpeg', b);
      names.push(n);
    }
    const e = Object.assign({}, entry, { photos: names });
    const body = await sealBytes(new TextEncoder().encode(JSON.stringify(e)));
    await this.upload(inbox, 'entry-' + entry.id + '.json', PHONE.seal ? 'application/octet-stream' : 'application/json', new Blob([body], { type: PHONE.seal ? 'application/octet-stream' : 'application/json' }));
    return true;
  },
  signIn: () => getToken(true),
  signOut() { if (PHONE.token && window.google && google.accounts) google.accounts.oauth2.revoke(PHONE.token, () => {}); PHONE.token = null; },
};
PHONE.drive = window.PHONE_FAKE || RealDrive;          // the tests give a pretend Drive; the real app never has one

/* ---------------------------------------------------------------- the copy */
async function refreshCopy() {
  const raw = toBytes(await PHONE.drive.loadCopy());
  useCopy(await copyText(raw));
  await keepCopy(raw);
  return PHONE.copy;
}

/* ---------------------------------------------------------------- what the screens ask for */
function copyKey(path) {
  const [name, q] = String(path).split('?');
  const pairs = Array.from(new URLSearchParams(q || '').entries()).filter(p => p[1] !== '').sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  return name + (pairs.length ? '?' + new URLSearchParams(pairs).toString() : '');
}
const LAPTOP_ONLY = 'That is done on the laptop. On the phone, use + Add to send rent, a repair, a receipt, a trip or a shared cost; it waits on the laptop for a tick.';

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
      try { useCopy(await copyText(kept)); return resolve(); } catch (e) { await forgetCopy(); }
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
