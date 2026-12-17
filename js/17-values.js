/* BMPropertyOS 0.20.1: Property values. What each property is worth, as dated valuations you choose to save, from
   HM Land Registry (the price paid moved forward by the UK House Price Index, and sold prices nearby) and from the
   estimates in Zoopla's emails (bmpos/valuation.py). A look-up saves nothing; the latest saved value is used by
   Scenarios. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'scenarios'), 0, ['values', 'Property values']);
NAV_GROUPS[0][1].splice(NAV_GROUPS[0][1].indexOf('scenarios'), 0, 'values');
NAV_ICON.values = '£';
const VAL = { res: {}, busy: null, open: {} };
const vM = p => (p == null ? '' : fcMoney(p));
const vPounds = p => (p / 100).toFixed(2);

async function vSave(pid, value_p, source, valued_on, method, extra) {
  const v = await ask('Save this value', esc(vM(value_p)) + ' from ' + esc(source) + ', valued on ' + esc(ukDate(valued_on)) +
    '. It becomes the value Scenarios use, until a later one is saved. It can be put back from the History of changes.',
    [{ name: 'reason', label: 'Reason', required: true }], 'Save');
  if (!v) return;
  try {
    await api('POST', 'record', { action: 'add', table: 'valuation', reason: v.reason,
      values: Object.assign({ property_id: pid, value_p: vPounds(value_p), source, valued_on, method }, extra || {}) });
    toast('Saved. It can be put back from the History of changes.'); render();
  } catch (x) { toast(x.message, true); }
}

function vLookup(p, r) {
  if (!r) return '';
  const ix = r.indexed, nb = r.nearby;
  let h = '<div class="card"><h4>Land Registry estimates for ' + esc(r.property) + '</h4>' +
    '<p class="small muted">Sent to HM Land Registry: the postcode ' + esc(r.sent.postcode) + ' and the sector ' + esc(r.sent.sector) + '. ' +
    'Area: ' + esc(r.district) + '; compared with ' + esc(r.kind_label.toLowerCase()) + '; the index runs to ' + esc(r.latest_month) + '.</p>';
  if (r.own_sales.length) {
    h += '<p>Land Registry\'s record of this property: ' + r.own_sales.map(s => esc(vM(s.price_p) + ' on ' + ukDate(s.date) + ' (' + s.type + ')')).join('; ') + '.' +
      ((!p.price_p || !p.bought) && isAdmin() ? ' <button data-fill="' + p.id + '">Put the latest one on the property as the price paid</button>' : '') + '</p>';
  }
  h += '<table class="grid fc"><thead><tr><th>Estimate</th><th class="num">Value</th><th>How</th><th></th></tr></thead><tbody>';
  h += '<tr><td>Price paid, moved forward by the index</td><td class="num"><b>' + (ix ? vM(ix.value_p) : '–') + '</b></td><td class="small" style="white-space:normal;min-width:260px;width:440px">' + esc(ix ? ix.method : 'Not possible: see the notes.') + '</td>' +
    '<td>' + (ix && isAdmin() ? '<button data-vsave="ix:' + p.id + '">Save</button>' : '') + '</td></tr>';
  h += '<tr><td>Similar sales nearby (the middle one)</td><td class="num"><b>' + (nb.value_p != null ? vM(nb.value_p) : '–') + '</b>' +
    (nb.value_p != null ? '<br><span class="small muted">' + esc(vM(nb.low_p) + ' to ' + vM(nb.high_p)) + '</span>' : '') + '</td>' +
    '<td class="small" style="white-space:normal;min-width:260px;width:440px">' + esc(nb.method || 'No similar sales nearby in the last 24 months.') + '</td><td>' + (nb.value_p != null && isAdmin() ? '<button data-vsave="nb:' + p.id + '">Save</button>' : '') + '</td></tr></tbody></table>';
  if (nb.sales && nb.sales.length) {
    h += '<details><summary>The ' + nb.sales.length + ' most recent of the ' + nb.count + ' sales compared</summary><table class="grid fc"><thead><tr><th>Street</th><th>Type</th><th>Sold</th><th class="num">Price</th><th class="num">Moved to ' + esc(nb.to_month) + '</th></tr></thead><tbody>' +
      nb.sales.map(s => '<tr><td>' + esc(s.street) + ' <span class="small muted">' + esc(s.postcode) + '</span></td><td>' + esc(s.type) + '</td><td>' + esc(ukDate(s.date)) + '</td><td class="num">' + vM(s.price_p) + '</td><td class="num">' + vM(s.indexed_p) + '</td></tr>').join('') + '</tbody></table></details>';
  }
  if (r.notes.length) h += '<ul>' + r.notes.map(n => '<li class="warn-text">' + esc(n) + '</li>').join('') + '</ul>';
  h += '<p class="small muted">' + esc(r.attribution) + ' These are estimates from sold prices, not a valuation of your home: its condition, size and improvements are not known to them.</p></div>';
  return h;
}

SCREEN_FN.values = async main => {
  const d = await api('GET', 'valuations');
  main.innerHTML = '<h1>Property values</h1>' +
    '<p class="muted">What each property is worth. Look up free estimates from HM Land Registry, or use the estimates in Zoopla\'s emails, and save the one you want with a reason. ' +
    'The latest saved value is used by <a data-go="scenarios">Scenarios</a>. Nothing is saved until you press Save.</p>' +
    d.properties.map(p => {
      const last = p.valuations[0];
      const zs = p.zoopla.slice().sort((a, b) => (b.likely - a.likely) || (b.sent > a.sent ? 1 : -1));
      return '<div class="card"><h3>' + esc(p.name) + '</h3>' +
        '<p>' + (last ? 'Latest value: <b>' + vM(last.value_p) + '</b> on ' + esc(ukDate(last.valued_on)) + ' (' + esc(last.source) + ')' : '<span class="pill warn">No value saved yet</span>') +
        (p.price_p ? ' · Price paid ' + vM(p.price_p) + (p.bought ? ' on ' + esc(ukDate(p.bought)) : '') : ' · <span class="warn-text">No price paid on the property</span>') + '</p>' +
        (isAdmin() ? '<div class="row"><button class="primary" data-look="' + p.id + '"' + (VAL.busy === p.id ? ' disabled' : '') + '>' + (VAL.busy === p.id ? 'Asking Land Registry… (up to a minute)' : 'Look up Land Registry estimates') + '</button>' +
          ' <button data-man="' + p.id + '">Add a value from an agent, surveyor or yourself</button></div>' +
          '<p class="small muted">The look-up sends this property\'s postcode' + (p.postcode ? ' (' + esc(p.postcode) + ')' : '') + ' to HM Land Registry, and nothing else.</p>' : '') +
        vLookup(p, VAL.res[p.id]) +
        '<h4>From Zoopla\'s emails</h4>' + (zs.length ? '<table class="grid fc"><tbody>' + zs.slice(0, 12).map((z, i) => '<tr><td>' + esc(ukDate(z.sent)) + '</td><td class="num"><b>' + vM(z.value_p) + '</b></td>' +
          '<td class="small" style="white-space:normal;min-width:260px;width:440px">' + esc(z.sentence) + (z.link ? ' <a href="' + esc(z.link) + '" target="_blank" rel="noopener">Open in Gmail</a>' : '') + '</td>' +
          '<td>' + (isAdmin() ? '<button data-zsave="' + p.id + ':' + i + '">Save</button>' : '') + '</td></tr>').join('') + '</tbody></table>' +
          '<p class="small muted">Every amount of £20,000 or more found in an email from Zoopla, with the sentence it was in. Pick the one that is the estimate of this home.</p>'
          : '<p class="small muted">No Zoopla emails read yet. On <a data-go="contacts">Contacts</a> add Zoopla with the address @zoopla.co.uk, then read your emails on <a data-go="mail">Emails</a>.</p>') +
        '<h4>Saved values</h4>' + (p.valuations.length ? '<table class="grid fc"><thead><tr><th>Valued on</th><th class="num">Value</th><th>Source</th><th>How</th><th></th></tr></thead><tbody>' +
          p.valuations.map(v => '<tr><td>' + esc(ukDate(v.valued_on)) + '</td><td class="num">' + vM(v.value_p) + '</td><td>' + esc(v.source) + '</td><td class="small" style="white-space:normal;min-width:260px;width:440px">' + esc(v.method || v.notes || '') + '</td>' +
            '<td>' + (isAdmin() ? '<button data-varch="' + v.id + '">Archive</button>' : '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="small muted">None yet.</p>') +
        '</div>';
    }).join('') + (d.properties.length ? '' : '<p class="muted">No properties yet.</p>');
  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  $$('[data-look]', main).forEach(b => { b.onclick = async () => {
    const pid = +b.dataset.look; VAL.busy = pid; render();
    try { VAL.res[pid] = await api('POST', 'valuationlookup', { property_id: pid }); } catch (x) { toast(x.message, true); }
    VAL.busy = null; render();
  }; });
  const byId = id => d.properties.find(p => p.id === id);
  $$('[data-vsave]', main).forEach(b => { b.onclick = () => {
    const [which, id] = b.dataset.vsave.split(':');
    const pid = +id, r = VAL.res[pid]; if (!r) return;
    const today = new Date().toISOString().slice(0, 10);
    const e = which === 'ix' ? [r.indexed.value_p, 'Land Registry: indexed price', r.indexed.method] : [r.nearby.value_p, 'Land Registry: nearby sales', r.nearby.method];
    vSave(pid, e[0], e[1], today, e[2] + ' ' + r.attribution);
  }; });
  $$('[data-zsave]', main).forEach(b => { b.onclick = () => {
    const [pid, i] = b.dataset.zsave.split(':').map(Number);
    const zs = byId(pid).zoopla.slice().sort((a, c) => (c.likely - a.likely) || (c.sent > a.sent ? 1 : -1));
    const z = zs[i];
    vSave(pid, z.value_p, 'Zoopla estimate', z.sent.slice(0, 10), 'Zoopla\'s estimate in its email "' + z.subject.slice(0, 120) + '": ' + z.sentence, { mail_id: z.mail_id, link: z.link });
  }; });
  $$('[data-fill]', main).forEach(b => { b.onclick = async () => {
    const pid = +b.dataset.fill, s = VAL.res[pid].own_sales[0];
    const v = await ask('Put the price paid on the property', 'Land Registry records ' + esc(vM(s.price_p)) + ' on ' + esc(ukDate(s.date)) + '. This fills the property\'s "Price paid" and "Bought on" where they are empty.',
      [{ name: 'reason', label: 'Reason', required: true, value: 'from Land Registry\'s record of the sale' }], 'Put it on');
    if (!v) return;
    const values = {};
    const p = byId(pid);
    if (!p.price_p) values.price_p = vPounds(s.price_p);
    if (!p.bought) values.bought = s.date;
    try { await api('POST', 'record', { action: 'update', table: 'property', id: pid, values, reason: v.reason }); toast('Done. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-man]', main).forEach(b => { b.onclick = async () => {
    const pid = +b.dataset.man;
    const v = await ask('Add a value', 'For example an estate agent\'s or surveyor\'s valuation, or your own figure.',
      [{ name: 'value', label: 'Value £', required: true }, { name: 'valued_on', label: 'Valued on', type: 'date', value: new Date().toISOString().slice(0, 10) },
       { name: 'source', label: 'From', type: 'select', opts: d.sources.filter(s => !s.startsWith('Land Registry') && s !== 'Zoopla estimate'), value: 'Estate agent' },
       { name: 'notes', label: 'Notes' }, { name: 'reason', label: 'Reason', required: true }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'add', table: 'valuation', reason: v.reason, values: { property_id: pid, value_p: v.value, valued_on: v.valued_on, source: v.source, notes: v.notes } });
      toast('Saved. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-varch]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Archive this value', 'It can be put back from the History of changes.', [{ name: 'reason', label: 'Reason', required: true }], 'Archive');
    if (!v) return;
    try { await api('POST', 'record', { action: 'archive', table: 'valuation', id: +b.dataset.varch, reason: v.reason }); toast('Archived.'); render(); } catch (x) { toast(x.message, true); }
  }; });
};
