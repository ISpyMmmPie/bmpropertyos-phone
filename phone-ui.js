/* BMPropertyOS phone app (0.53.0): loaded after the screens. Lays the laptop's screens out for a phone: a bar at
   the top (menu, page name, how old the copy is, Refresh), the menu as a drawer, tabs at the bottom for the four
   areas used most, and + Add for the entries that go to the laptop for a tick. Screens that only make sense on
   the laptop are taken off the menu. Nothing here changes how a screen works out its figures. */
'use strict';

const PHONE_SCREENS = new Set(['home', 'kpis', 'progress', 'documents', 'checks', 'properties', 'values', 'certs', 'renters', 'repairs',
  'contacts', 'money', 'suppliers', 'agents', 'loans', 'travel', 'taxyear', 'owners', 'sa100', 'compare', 'pay', 'yearend', 'rules', 'wealth',
  'retire', 'forecast', 'scenarios', 'planner', 'history', 'household', 'hhbills', 'hhspend', 'hhshared', 'hhpersonal']);
for (let i = SCREENS.length - 1; i >= 0; i--) if (SCREENS[i][0] === 'sep' || !PHONE_SCREENS.has(SCREENS[i][0])) SCREENS.splice(i, 1);

const PH_TABS = [['home', 'Home', 'home'], ['taxyear', 'Tax', 'taxyear'], ['wealth', 'Wealth', 'wealth'], ['household', 'Household', 'household'], ['properties', 'Properties', 'properties']];   // 0.61.0: Household on the phone too

function copyAge() {
  const c = PHONE.copy;
  if (!c) return '';
  const d = new Date(c.made_at), mins = Math.round((Date.now() - d.getTime()) / 60000);
  const when = mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago' : mins < 1440 ? Math.round(mins / 60) + ' h ago' :
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return 'Laptop copy ' + when;
}

function phoneChrome() {
  const shell = $('.shell');
  if (!shell) return;
  document.body.classList.add('phone');
  const label = {}; SCREENS.forEach(s => { label[s[0]] = s[1]; });
  const name = label[S.screen || 'home'] || 'BMPropertyOS';
  let top = $('.phtop');
  if (!top) {
    top = document.createElement('div');
    top.className = 'phtop';
    shell.parentNode.insertBefore(top, shell);
  }
  top.innerHTML = '<button class="phmenu" aria-label="Menu">' + _ico('<path d="M4 7h16M4 12h16M4 17h16"/>') + '</button>' +
    '<div class="phname"><b>' + esc(name) + '</b><span id="phAge">' + esc(copyAge()) + '</span></div>' +
    '<button class="phrefresh" aria-label="Refresh from the laptop copy">' + _ico('<path d="M20 12a8 8 0 1 1-2.3-5.7L20 8"/><path d="M20 3v5h-5"/>') + '</button>';
  let bar = $('.phtabs');
  if (!bar) { bar = document.createElement('nav'); bar.className = 'phtabs'; document.body.appendChild(bar); }
  const area = s => (AREAS.find(a => a[1].includes(s)) || [''])[0];
  const here = area(S.screen || 'home');
  bar.innerHTML = PH_TABS.map(t => '<button data-tab="' + t[0] + '" class="' + (area(t[0]) === here && here !== '' ? 'on' : '') + '">' + (NAV_ICON[t[2]] || '') + '<span>' + esc(t[1]) + '</span></button>').join('') +
    '<button data-tab="menu">' + _ico('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>') + '<span>More</span></button>';
  if (!$('.phadd')) {
    const b = document.createElement('button');
    b.className = 'phadd'; b.setAttribute('aria-label', 'Add'); b.textContent = '+';
    b.onclick = () => phoneAdd();
    document.body.appendChild(b);
  }
  $('.phmenu', top).onclick = () => document.body.classList.toggle('navopen');
  $('.phrefresh', top).onclick = phoneRefresh;
  $$('button', bar).forEach(b => { b.onclick = () => {
    if (b.dataset.tab === 'menu') { document.body.classList.toggle('navopen'); return; }
    document.body.classList.remove('navopen');
    S.screen = b.dataset.tab; if (typeof P !== 'undefined' && b.dataset.tab === 'properties') P.prop = null; render();
  }; });
  let veil = $('.phveil');
  if (!veil) { veil = document.createElement('div'); veil.className = 'phveil'; document.body.appendChild(veil); veil.onclick = () => document.body.classList.remove('navopen'); }
  $$('.nav a[data-s]').forEach(a => a.addEventListener('click', () => document.body.classList.remove('navopen')));
  const so = $('#signOut'); if (so) so.textContent = 'Sign out of Google';
  // the laptop and the phone app should be the same version: say so when they are not
  const lv = PHONE.copy && PHONE.copy.app_version, pv = window.PHONE_BUILD;
  if (lv && pv && lv !== pv && !$('#phVer')) {
    const n = document.createElement('div'); n.id = 'phVer'; n.className = 'banner';
    n.textContent = 'The laptop has BMPropertyOS ' + lv + ' and this phone app is ' + pv + '. Some screens may differ until the phone app is updated to match.';
    const pg = $('.page'); if (pg) pg.insertBefore(n, pg.firstChild);
  }
  // a row whose Open button is off the side of a narrow screen opens with a tap anywhere on it
  $$('#main tr').forEach(tr => {
    const b = tr.querySelector('[data-open], [data-prop], [data-stmt], [data-sup]');
    if (!b || tr.dataset.phrow) return;
    tr.dataset.phrow = '1'; tr.classList.add('phrow');
    tr.addEventListener('click', e => { if (!e.target.closest('button, a, input, select, textarea, label')) b.click(); });
  });
}

async function phoneRefresh() {
  const b = $('.phrefresh'); if (b) b.classList.add('spin');
  try { await refreshCopy(); toast('Up to date: ' + copyAge().replace('Laptop copy ', 'the laptop copy from ') + '.'); render(); }
  catch (x) { toast(x.message, true); }
  finally { if (b) b.classList.remove('spin'); }
}

const _render = render;
render = async function () {
  // tours are for the laptop: off on the phone unless switched on there (Settings) after this
  if (S.state && typeof ustore === 'function' && ustore('phone.tours') !== 'set') { ustore('tours', 'off'); ustore('phone.tours', 'set'); }
  await _render();
  if (S.state) phoneChrome();
};

/* Documents: a Google Drive link opens in Drive; a file kept on the laptop opens there. */
docButtons = function (d) {
  return d.link ? '<a class="button" href="' + esc(d.link) + '" target="_blank" rel="noopener">Open</a>' : (d.has_file || d.file_sha ? '<span class="muted small">On the laptop</span>' : '');
};
viewDoc = function () { toast('Files kept on the laptop open there. Google Drive links open in Drive.', true); };

/* ---------------------------------------------------------------- + Add: entries for the laptop to tick */
const ADD_KINDS = { rent: 'Rent received', repair: 'A repair', receipt: 'A receipt', trip: 'A trip', shared: 'A shared cost' };
const pad2 = n => (n < 10 ? '0' : '') + n;
const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, x => (x + 256).toString(16).slice(1)).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
function pence(s, required) {
  s = String(s || '').replace(/[£,\s]/g, '');
  if (!s) return required ? { error: 'An amount is needed.' } : { p: null };
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return { error: 'Type an amount like 12.50' };
  const [w, f] = s.split('.');
  const p = parseInt(w, 10) * 100 + (f ? parseInt((f + '0').slice(0, 2), 10) : 0);
  if (required && p === 0) return { error: 'An amount is needed.' };
  return { p };
}

function shrinkPhoto(file) {
  return new Promise((ok, bad) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : bad(new Error('That photo could not be read.')), 'image/jpeg', 0.75);
    };
    img.onerror = () => { URL.revokeObjectURL(url); bad(new Error('That file is not a photo this phone can read.')); };
    img.src = url;
  });
}

function addForm(kind) {
  const pf = PHONE.copy.answers.portfolio || { properties: [], categories: [], tenancies: [] };
  const props = (pf.properties || []).filter(p => !p.archived);
  const popts = props.map(p => '<option value="' + p.id + '">' + esc(p.ref || p.address) + '</option>').join('');
  const f = (id, label, html) => '<label>' + esc(label) + html + '<span class="err" data-err="' + id + '"></span></label>';
  const inp = (id, attrs) => '<input id="pa_' + id + '" ' + (attrs || '') + '>';
  const date = (label) => f('date', label, inp('date', 'type="date" value="' + todayIso() + '" max="' + todayIso() + '"'));
  let h = kind === 'shared' ? '' : f('property', 'Property', '<select id="pa_property">' + popts + '</select>');
  if (kind === 'shared') {          // 0.61.0: one of you paid; the other owes their part (Household > Shared costs)
    const ppl = ((PHONE.copy.answers.hhshared || {}).people || []);
    const po = sel => ppl.map((p, i) => '<option value="' + p.id + '"' + (i === sel ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('');
    h += f('what', 'What for (for example Fuel)', inp('what', 'maxlength="120"')) + date('Date') + f('amount', 'Whole cost (£)', inp('amount', 'inputmode="decimal"')) +
      f('owed_to', 'Who paid', '<select id="pa_owed_to">' + po(0) + '</select>') + f('owed_by', 'Who owes their part', '<select id="pa_owed_by">' + po(1) + '</select>') +
      f('split', 'Split', '<select id="pa_split"><option value="half">Half each</option><option value="all">All theirs</option><option value="part">Their part (type it below)</option></select>') +
      f('owed', 'Their part (£), only if typed', inp('owed', 'inputmode="decimal"'));
  } else if (kind === 'rent') {
    const ten = (pf.tenancies || []).find(t => !t.end && !t.archived);
    h += date('Date received') + f('amount', 'Amount received (£)', inp('amount', 'inputmode="decimal" value="' + (ten && ten.rent_p ? (ten.rent_p / 100).toFixed(2) : '') + '"')) +
      f('paid_by', 'Paid by', '<select id="pa_paid_by"><option value="agent">Letting agent (after their fees)</option><option value="tenant">Tenant directly</option></select>') +
      f('fees', 'Agent fees taken off (£, if known)', inp('fees', 'inputmode="decimal"'));
  } else if (kind === 'repair') {
    h += f('title', 'What needs fixing', inp('title', 'maxlength="120"')) + date('Date reported') +
      f('status', 'Where it is up to', '<select id="pa_status"><option value="reported">Reported</option><option value="booked">Booked in</option><option value="done">Done</option></select>') +
      f('supplier', 'Who is fixing it (optional)', inp('supplier', 'maxlength="80"')) +
      f('amount', 'Cost (£, optional)', inp('amount', 'inputmode="decimal"')) +
      f('basis', 'Cost is', '<select id="pa_basis"><option value="estimate">A quote or guess</option><option value="actual">The final bill</option></select>');
  } else if (kind === 'receipt') {
    const cats = (pf.categories || []).filter(c => c.kind === 'out');
    h += f('supplier', 'Shop or supplier', inp('supplier', 'maxlength="80"')) + date('Date on the receipt') +
      f('amount', 'Total (£)', inp('amount', 'inputmode="decimal"')) + f('vat', 'VAT in it (£, optional)', inp('vat', 'inputmode="decimal"')) +
      f('category', 'What it was for', '<select id="pa_category"><option value="">Not sure, decide on the laptop</option>' +
        cats.map(c => '<option value="' + esc(c.code) + '">' + esc(c.label) + '</option>').join('') + '</select>');
  } else {
    h += date('Date of the trip') + f('from', 'From', inp('from', 'maxlength="80" value="Home"')) + f('to', 'To', inp('to', 'maxlength="80"')) +
      f('miles', 'Miles one way', inp('miles', 'inputmode="decimal"')) +
      '<label class="keepbox"><input type="checkbox" id="pa_return" checked> There and back</label>' +
      f('reason', 'Reason', inp('reason', 'maxlength="120"'));
  }
  h += f('note', 'Note (optional)', '<textarea id="pa_note" maxlength="1000"></textarea>');
  if (kind !== 'trip' && kind !== 'shared') h += f('photos', 'Photos (optional, up to 6)', '<input id="pa_photos" type="file" accept="image/*" capture="environment" multiple>');
  return h;
}

function readAdd(kind) {
  const v = id => { const el = $('#pa_' + id); return el ? String(el.value).trim() : ''; };
  const errs = {};
  const e = { schema: 'bmpos.phone.entry', version: 1, id: newId(), created_at: new Date().toISOString(), created_by: '', kind,
    property_id: v('property') || null, date: v('date'), amount_pence: null, amount_basis: 'actual', fields: {}, note: v('note'), photos: [] };
  if (!e.property_id && kind !== 'shared') errs.property = 'Choose the property.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) errs.date = 'Choose a date.';
  else if (e.date > todayIso()) errs.date = 'That date is in the future.';
  const amt = (id, req) => { const r = pence(v(id), req); if (r.error) errs[id] = r.error; return r.p == null ? null : r.p; };
  if (kind === 'shared') {
    if (!v('what')) errs.what = 'Say what it was for.';
    e.amount_pence = amt('amount', true);
    if (v('owed_to') === v('owed_by')) errs.owed_by = 'Choose the other person.';
    const part = v('split') === 'part' ? amt('owed', true) : null;
    if (part != null && e.amount_pence != null && part > e.amount_pence) errs.owed = 'Their part cannot be more than the whole cost.';
    e.fields = { what: v('what'), owed_to: v('owed_to'), owed_by: v('owed_by'), split: v('split'), owed_pence: part };
  } else if (kind === 'rent') {
    e.amount_pence = amt('amount', true); e.fields = { paid_by: v('paid_by'), fees_deducted_pence: amt('fees', false) };
  } else if (kind === 'repair') {
    if (!v('title')) errs.title = 'Say what needs fixing.';
    e.amount_pence = amt('amount', false); e.amount_basis = v('basis') || 'estimate';
    e.fields = { title: v('title'), status: v('status'), supplier: v('supplier') };
  } else if (kind === 'receipt') {
    if (!v('supplier')) errs.supplier = 'Say where it was from.';
    e.amount_pence = amt('amount', true);
    const vat = amt('vat', false);
    if (vat != null && e.amount_pence != null && vat > e.amount_pence) errs.vat = 'VAT cannot be more than the total.';
    e.fields = { supplier: v('supplier'), category: v('category') || null, vat_pence: vat };
  } else {
    const miles = v('miles');
    if (!/^\d{1,4}(\.\d)?$/.test(miles) || parseFloat(miles) <= 0) errs.miles = 'Type the miles, like 12 or 12.4';
    if (!v('to')) errs.to = 'Where did you go?';
    if (!v('reason')) errs.reason = 'Say why, for your tax records.';
    e.fields = { from: v('from') || 'Home', to: v('to'), miles, return_trip: !!($('#pa_return') || {}).checked, reason: v('reason') };
  }
  return { e, errs };
}

function phoneAdd(kind) {
  const m = $('#modal');
  if (!kind) {
    m.innerHTML = '<div class="card form phsheet" role="dialog" aria-modal="true"><h2>Add</h2><p class="muted">It goes to BMPropertyOS on your laptop, where you tick it in.</p><div class="phkinds">' +
      Object.keys(ADD_KINDS).map(k => '<button data-kind="' + k + '">' + esc(ADD_KINDS[k]) + '</button>').join('') + '</div>' +
      '<p><button id="paCancel">Cancel</button></p></div>';
    m.hidden = false;
    $$('[data-kind]', m).forEach(b => { b.onclick = () => phoneAdd(b.dataset.kind); });
    $('#paCancel').onclick = () => { m.hidden = true; m.innerHTML = ''; };
    return;
  }
  m.innerHTML = '<div class="card form phsheet" role="dialog" aria-modal="true"><h2>' + esc(ADD_KINDS[kind]) + '</h2><form id="paForm" class="form" novalidate>' + addForm(kind) +
    '<p class="row"><button class="primary" type="submit" id="paSend">Send to the laptop</button><button type="button" id="paBack">Back</button></p></form></div>';
  m.hidden = false;
  $('#paBack').onclick = () => phoneAdd();
  /* 0.83.0: a message about a box goes as soon as it is filled in */
  $('#paForm').addEventListener('input', ev => { const s = ev.target.closest('label') && $('.err', ev.target.closest('label')); if (s) s.textContent = ''; });
  $('#paForm').onsubmit = async ev => {
    ev.preventDefault();
    $$('.err', m).forEach(x => { x.textContent = ''; });
    const { e, errs } = readAdd(kind);
    const files = Array.from((($('#pa_photos') || {}).files) || []);
    if (files.length > 6) errs.photos = 'Up to 6 photos.';
    if (Object.keys(errs).length) { Object.entries(errs).forEach(([k, t]) => { const x = $('[data-err="' + k + '"]', m); if (x) x.textContent = t; }); return; }
    const btn = $('#paSend'); btn.disabled = true; btn.textContent = 'Sending…';
    try {
      const photos = [];
      for (const f of files) photos.push(await shrinkPhoto(f));
      await PHONE.drive.sendEntry(e, photos);
      m.hidden = true; m.innerHTML = '';
      toast('Sent. It is waiting on the laptop (Home > Phone) for you to tick.');
    } catch (x) {
      btn.disabled = false; btn.textContent = 'Send to the laptop';
      const el = $('[data-err="photos"]', m) || $('[data-err="note"]', m); if (el) el.textContent = 'Not sent: ' + x.message;
    }
  };
}
