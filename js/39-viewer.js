/* BMPropertyOS 0.52.0: documents shown inside the program, not in a web browser.
   - A file kept here, or a Google Drive link (fetched read only; Google Docs/Sheets come as a PDF): GET docview.
   - PDFs are drawn page by page with pdf.js (vendor/pdfjs, Apache 2.0), loaded the first time one is shown and run
     on the page itself (no separate worker, no eval), so it works the same in the desktop window and the browser.
   - Photos are shown as they are. Anything else, or a link to another website, can still open in the browser.
   Nothing is saved by viewing, except "Keep a copy here" (asks first, recorded in the History of changes). */
'use strict';

const VW = { lib: null };
const isDriveLink = l => /^https:\/\/(drive|docs)\.google\.com\//.test(l || '');

function loadScript(src) {
  return new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
}

async function pdfLib() {
  if (VW.lib) return VW.lib;
  if (!window.pdfjsWorker) await loadScript('vendor/pdfjs/pdf.worker.min.js');   // the worker code on this page: no separate worker
  if (!window.pdfjsLib) await loadScript('vendor/pdfjs/pdf.min.js');
  VW.lib = window.pdfjsLib;
  return VW.lib;
}

function b64bytes(b64) {
  const s = atob(b64), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

/* Draw every page of a PDF into box, fitted to its width. zoom 1 = fit width. */
async function drawPdf(box, bytes, zoom, info) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: false, useSystemFonts: true }).promise;
  box.innerHTML = '';
  const w = Math.max(320, box.clientWidth - 24);
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = (w / base.width) * zoom;
    const vp = page.getViewport({ scale: scale * (window.devicePixelRatio || 1) });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    c.style.width = Math.floor(vp.width / (window.devicePixelRatio || 1)) + 'px';
    c.className = 'vwpage'; c.dataset.page = n;
    box.appendChild(c);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
  if (info) info.textContent = doc.numPages + (doc.numPages === 1 ? ' page' : ' pages');
  return doc.numPages;
}

/* 0.81.0: save a copy. The desktop window asks where to put it; a browser puts it in Downloads. */
function saveBytes(name, mime, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' })), a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 600000);          // kept while the "Save as" window is open
}
const canSave = d => d.has_file || !!d.file_sha || isDriveLink(d.link);
async function saveDocs(ids, btn) {
  if (btn) btn.disabled = true;
  if (ids.length > 1) toast('Collecting ' + ids.length + ' files…');
  try {
    const r = await api('GET', ids.length > 1 ? 'docsave?ids=' + ids.join(',') : 'docsave?id=' + ids[0]);
    saveBytes(r.name, r.mime, b64bytes(r.b64));
    if (r.left_out.length) toast(r.files + ' in the zip. ' + r.left_out.length + ' could not be fetched: see "Not included" inside it.', true);
  } catch (x) { toast(x.message, true); }
  if (btn) btn.disabled = false;
}

/* Show one document over everything. */
async function viewDoc(id, inbox, packFile) {
  const v = document.createElement('div');
  v.className = 'viewer docviewer';
  v.innerHTML = '<div class="card vwcard"><div class="row between vwbar"><b id="vwTitle">Loading…</b><span class="row" style="gap:6px">' +
    '<span class="small muted" id="vwInfo"></span><span id="vwZoom" hidden><button data-z="-1" title="Smaller">−</button> <button data-z="1" title="Bigger">+</button></span>' +
    '<span id="vwMore"></span><button id="vwClose">Close</button></span></div><div class="vwbody" id="vwBody"><p class="muted">Fetching the document…</p></div></div>';
  document.body.appendChild(v);
  const shut = () => { v.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') shut(); };
  document.addEventListener('keydown', key);
  $('#vwClose', v).onclick = shut;
  v.onclick = e => { if (e.target === v) shut(); };
  const body = $('#vwBody', v), info = $('#vwInfo', v), more = $('#vwMore', v);
  let r;
  try { r = await api('GET', packFile ? 'docview?pack=' + encodeURIComponent(packFile) : inbox ? 'docview?inbox=' + inbox : 'docview?id=' + id); } catch (x) { body.innerHTML = '<p class="bad">' + esc(x.message) + '</p>'; return; }
  $('#vwTitle', v).textContent = r.title || 'Document';
  const btns = [];
  if (r.where === 'inbox' && window.bmpos) btns.push('<button id="vwIb">Open on this PC</button>');
  if (r.where === 'kept' && window.bmpos) btns.push('<button id="vwPc" title="Open it in the PC\'s own program">Open on this PC</button>');
  if (r.where === 'drive' && isAdmin()) btns.push('<button id="vwKeep" title="Keep a copy in BMPropertyOS, so it shows without Google">Keep a copy here</button>');
  if (r.ok) btns.push('<button id="vwSave" title="Save a copy of this file">Download</button>');
  if (r.link) btns.push('<button id="vwLink">Open in browser</button>');
  more.innerHTML = btns.join(' ');
  if ($('#vwSave', v)) $('#vwSave', v).onclick = () => r.id ? saveDocs([r.id], $('#vwSave', v)) : saveBytes(r.name, r.mime, b64bytes(r.b64));
  if ($('#vwPc', v)) $('#vwPc', v).onclick = () => openKept(r.id);
  if ($('#vwIb', v)) $('#vwIb', v).onclick = async () => { try { await api('POST', 'docinbox', { action: 'open', id: r.inbox }); } catch (x) { toast(x.message, true); } };
  if ($('#vwLink', v)) $('#vwLink', v).onclick = async () => {
    if (!window.bmpos) { window.open(r.link, '_blank', 'noopener'); return; }
    try { await api('POST', 'open_link', { id: r.id }); toast('Opened in your web browser.'); } catch (x) { toast(x.message, true); }
  };
  if ($('#vwKeep', v)) $('#vwKeep', v).onclick = async () => {
    try { await api('POST', 'docview', { action: 'keep', id: r.id }); toast('A copy is kept here now. The link stays as well.'); $('#vwKeep', v).remove(); }
    catch (x) { toast(x.message, true); }
  };
  if (!r.ok) { body.innerHTML = '<p class="warn">' + esc(r.error) + '</p>'; return; }
  info.textContent = [r.kind, r.doc_date ? ukDate(r.doc_date) : '', r.where === 'drive' ? 'from Google Drive' : r.where === 'inbox' ? 'in the Document inbox' : r.where === 'pack' ? 'in the packs folder' : 'kept here'].filter(Boolean).join(' · ');
  if ((r.mime || '').startsWith('image/')) {
    body.innerHTML = '<img alt="' + esc(r.title) + '" src="data:' + esc(r.mime) + ';base64,' + r.b64 + '">';
    return;
  }
  const bytes = b64bytes(r.b64);
  let zoom = 1;
  const draw = async () => {
    try { const n = await drawPdf(body, bytes.slice(), zoom, null); info.textContent = info.textContent.replace(/ · \d+ pages?$/, '') + ' · ' + n + (n === 1 ? ' page' : ' pages'); }
    catch (x) { body.innerHTML = '<p class="bad">This PDF could not be shown: ' + esc(x.message || String(x)) + '</p>'; }
  };
  $('#vwZoom', v).hidden = false;
  $$('[data-z]', v).forEach(b => { b.onclick = () => { zoom = Math.max(0.5, Math.min(3, zoom + (+b.dataset.z) * 0.25)); draw(); }; });
  await draw();
}
