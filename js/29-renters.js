/* 0.38.0: Renters' Rights (Properties area). For each let home in England, what the Renters' Rights Act 2025
   asks of a landlord, with what is on record: done, to do, late, or a point to know with the dates worked out for
   the tenancy. Dates are recorded on the property and tenancy (kept in History, can be put back); nothing else is
   changed. Server side: bmpos/renters.py (rules and sources, checked 8 December 2026). */

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'certs') + 1, 0, ['renters', 'Renters\' Rights']);

const RR_STATE = { done: ['Done', 'ok'], todo: ['To do', 'warn'], late: ['Late', 'bad'], info: ['To know', ''], check: ['Check date', 'warn'] };
const RR_FIELD = {
  info_sheet_on: ['tenancy', 'Information Sheet given on', 'The date you or your agent gave the tenant the Renters\' Rights Act Information Sheet 2026.'],
  written_info_on: ['tenancy', 'Written information given on', 'The date the tenant had the key terms in writing (it can be the signed tenancy agreement).'],
  last_rise_on: ['tenancy', 'Last rent rise took effect on', 'Leave empty if the rent has not gone up since the tenancy began.'],
  prs_registered_on: ['property', 'Registered on', 'The date you registered this property on the Private Rented Sector Database.'],
};

function rrItem(i, rowId, value) {
  const st = RR_STATE[i.state] || ['', ''];
  const btn = !isAdmin() || !i.field ? ''
    : i.field === 'prs_region' ? '<button data-rrregion="' + rowId + '">Choose the region</button>'
    : '<button data-rrf="' + i.field + '" data-rrid="' + rowId + '" data-rrv="' + esc(value || '') + '">' + (value ? 'Change the date' : 'Record the date') + '</button>';
  return '<tr class="rr-' + i.state + '"><td class="nowrap" style="width:90px">' + (st[0] ? '<span class="pill ' + st[1] + '">' + st[0] + '</span>' : '') + '</td>' +
    '<td><b>' + esc(i.title) + '</b><div class="small">' + esc(i.text) + '</div><div class="muted small">' + esc(i.source) + '</div></td>' +
    '<td class="nowrap" style="width:150px">' + btn + '</td></tr>';
}

SCREEN_FN.renters = async main => {
  const d = await api('GET', 'renters');
  const props = d.properties;
  const all = props.flatMap(p => (p.register ? [p.register] : []).concat(p.tenancies.flatMap(t => t.items)));
  const n = s => all.filter(i => i.state === s).length;
  main.innerHTML = '<div class="hero"><div><h1>Renters\' Rights</h1><div class="sub">What the Renters\' Rights Act 2025 asks of you as a landlord in England, ' +
    'for each tenancy, with what is on record. Most of it started on 1 May 2026. Record a date when something is done; nothing else is changed.</div></div></div>' +
    (props.length ? '<div class="tiles">' +
      '<div class="tile"><div class="muted">Late</div><div class="big">' + n('late') + '</div></div>' +
      '<div class="tile"><div class="muted">To do</div><div class="big">' + (n('todo') + n('check')) + '</div></div>' +
      '<div class="tile"><div class="muted">Done</div><div class="big">' + n('done') + '</div></div></div>' : '') +
    (props.length ? props.map(p => '<div class="card"><h3>' + esc(p.name) + (p.region ? ' <span class="muted small">' + esc(p.region) + '</span>' : '') + '</h3>' +
      (!p.england ? '<p class="muted">This home is in ' + esc(p.nation) + '. The Renters\' Rights Act covers England only, so nothing is checked here.</p>'
        : '<table class="tbl rr"><tbody>' + rrItem(p.register, p.id, p.registered_on) +
          (p.register.field === 'prs_registered_on' && isAdmin() ? '<tr><td></td><td colspan="2"><button data-rrregion="' + p.id + '">Change the region</button></td></tr>' : '') + '</tbody></table>' +
          (p.tenancies.length ? p.tenancies.map(t => '<h4>' + esc(t.tenants) + ' <span class="muted small">from ' + ukDate(t.start) + (t.end ? ' to ' + ukDate(t.end) : '') + '</span></h4>' +
            '<table class="tbl rr"><tbody>' + t.items.map(i => rrItem(i, t.id, i.field ? t[i.field] : '')).join('') + '</tbody></table>').join('')
            : '<p class="muted">No tenancy running: add one on the property\'s Tenancies tab.</p>')) + '</div>').join('')
      : '<div class="card"><p class="muted">No let homes yet. Once a property has a tenancy, its Renters\' Rights checks show here.</p></div>') +
    '<p class="muted small">A guide to the main duties, not legal advice. The rules are fixed in this release (checked 8 December 2026); every source is on Rules and sources.</p>';
  $$('[data-rrf]', main).forEach(b => { b.onclick = async () => {
    const f = RR_FIELD[b.dataset.rrf];
    const v = await ask(f[1], esc(f[2]) + ' Kept in History of changes and can be put back.',
      [{ name: 'date', label: 'Date', type: 'date', value: b.dataset.rrv }, { name: 'reason', label: 'Reason', required: true, value: 'recorded on Renters\' Rights' }], 'Save');
    if (!v) return;
    try { await rec('update', f[0], { [b.dataset.rrf]: v.date }, +b.dataset.rrid, v.reason); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-rrregion]', main).forEach(b => { b.onclick = async () => {
    const p = props.find(x => x.id === +b.dataset.rrregion);
    const v = await ask('Region', 'Registration opens region by region. Choose the region the property is in (as on GOV.UK).',
      [{ name: 'region', label: 'Region', type: 'select', value: p.region, opts: [['', 'Choose…']].concat(d.regions.map(r => [r, r])) },
       { name: 'reason', label: 'Reason', required: true, value: 'region for registration' }], 'Save');
    if (!v) return;
    try { await rec('update', 'property', { prs_region: v.region }, p.id, v.reason); toast('Saved.'); render(); } catch (x) { toast(x.message, true); }
  }; });
};
