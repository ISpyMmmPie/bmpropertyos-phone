/* 0.45.0: Suppliers. What you have spent with each contact, year by year, with every payment (click one to see it and
   its invoice), their repair jobs and the reminders they look after. Figures come from the server (bmpos/suppliers.py):
   a payment counts for a supplier when its "Paid to or from" is exactly their name, company or an "Also paid as" name. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'money') + 1, 0, ['suppliers', 'Suppliers']);

const supTy = d => { const y = +d.slice(0, 4), md = d.slice(5); const s = md >= '04-06' ? y : y - 1; return s + '-' + String((s + 1) % 100).padStart(2, '0'); };

function supBars(years, sel) {
  if (!years.length) return '';
  const ys = years.slice().reverse(), max = Math.max(1, ...ys.map(y => y.p)), W = 70, H = 90;
  return '<svg class="mchart" viewBox="0 0 ' + (ys.length * W) + ' ' + (H + 34) + '" style="max-width:' + (ys.length * W) + 'px" role="img" aria-label="Spent each tax year">' +
    ys.map((y, i) => { const h = Math.max(2, Math.round(y.p / max * H)), on = sel === y.year;
      return '<g data-sy="' + y.year + '" style="cursor:pointer" class="mbar' + (on ? ' on' : '') + (sel && !on ? ' dim' : '') + '"><title>' + y.year + ': ' + pounds(y.p) + '</title>' +
        '<rect x="' + (i * W) + '" y="0" width="' + W + '" height="' + (H + 34) + '" fill="transparent"/>' +
        '<rect x="' + (i * W + 17) + '" y="' + (H - h) + '" width="36" height="' + h + '" rx="2" fill="var(--bad)"/>' +
        '<text x="' + (i * W + 35) + '" y="' + (H + 15) + '" text-anchor="middle" font-size="11" fill="var(--muted)">' + y.year + '</text>' +
        '<text x="' + (i * W + 35) + '" y="' + (H + 29) + '" text-anchor="middle" font-size="10" fill="var(--muted)">' + pShort(y.p) + '</text></g>'; }).join('') +
    '<line x1="0" y1="' + H + '" x2="' + (ys.length * W) + '" y2="' + H + '" stroke="var(--line)"/></svg>';
}

async function supplierPage(main, id) {
  await loadP();
  const d = await api('GET', 'suppliers?id=' + id), c = d.contact, sel = P.supYear || '';
  const shown = d.payments.filter(r => !sel || supTy(r.date) === sel);
  const thisY = (d.years.find(y => y.year === P.year) || { p: 0 }).p;
  const groups = {};
  shown.forEach(r => { const k = supTy(r.date); (groups[k] = groups[k] || []).push(r); });
  const rows = Object.keys(groups).sort().reverse().map(k => '<div class="mgroup"><div class="mhead"><b>Tax year ' + k + '</b><span class="muted small">' + groups[k].length +
    ' payment' + (groups[k].length === 1 ? '' : 's') + '</span><span class="grow"></span><span class="outv">' + pounds(groups[k].reduce((a, r) => a + r.amount_p, 0)) + '</span></div>' +
    groups[k].map(r => '<div class="mrow" data-sp="' + r.id + '" tabindex="0"><div class="mdate" style="min-width:92px">' + ukDate(r.date) + '</div><div class="mwho"><b>' + esc(r.description || r.cat_label) + '</b>' +
      '<div class="muted small">' + esc(r.cat_label) + (r.property ? ' · ' + esc(r.property) : '') + (r.docs ? ' · ' + r.docs + ' document' + (r.docs === 1 ? '' : 's') : ' · no invoice kept') + '</div></div>' +
      (r.basis ? pill(r.basis, 'warn') : '') + '<div class="mamt out">−' + pounds(r.amount_p) + '</div></div>').join('') + '</div>').join('');
  main.innerHTML = '<p class="noprint"><button id="supBack">← All suppliers</button> <button data-rec="contact:' + c.id + '">Everything connected to them</button></p><div class="hero"><div><h1>' + esc(c.name) + '</h1><div class="sub">' + esc(c.role) +
    (c.company && c.company !== c.name ? ' · ' + esc(c.company) : '') + (c.emails ? ' · ' + esc(c.emails) : '') + (c.phone ? ' · ' + esc(c.phone) : '') + '</div></div>' +
    '<div class="row">' + yearPicker(render) + '</div></div>' +
    '<div class="tiles">' +
      '<div class="tile"><div class="muted">Spent in ' + esc(P.year) + '</div><div class="big">' + pounds(thisY) + '</div></div>' +
      '<div class="tile"><div class="muted">Spent in all</div><div class="big">' + pounds(d.total_p) + '</div><div class="note">' + d.payments.length + ' payments</div></div>' +
      '<div class="tile"><div class="muted">Repair jobs</div><div class="big">' + d.jobs.length + '</div></div>' +
      '<div class="tile"><div class="muted">Invoices kept</div><div class="big">' + d.documents.length + '</div><div class="note">' + d.payments.filter(r => !r.docs).length + ' payments without one</div></div></div>' +
    (d.years.length ? '<div class="card"><div class="row between"><h3>Each tax year</h3><span class="muted small">' + (sel ? 'showing ' + esc(sel) + ' · <a id="supAll">show every year</a>' : 'click a year to see only that year') + '</span></div>' +
      supBars(d.years, sel) + (d.by_cat.length ? '<p class="small muted">By category: ' + d.by_cat.map(x => esc(x.label) + ' ' + pounds(x.p)).join(' · ') + '</p>' : '') + '</div>' : '') +
    '<div class="card"><h3>Payments</h3>' + (rows || '<p class="muted">No payments to this supplier are recorded. If they appear under another name in Money in and out, link that name on the Suppliers page.</p>') +
      '<p class="muted small">Click a payment to see it, change it or open its invoice. Counted as theirs: payments to ' + d.names.map(n => '"' + esc(n) + '"').join(', ') + '.</p></div>' +
    (d.jobs.length ? '<div class="card"><h3>Repair jobs</h3>' + d.jobs.map(j => '<p>' + ukDate(j.reported) + ' · <b>' + esc(j.title) + '</b> · ' + esc(j.property) + ' · ' + esc(j.status) + '</p>').join('') + '<p class="small"><a data-go="repairs">Open Repairs</a></p></div>' : '') +
    (d.certs.length ? '<div class="card"><h3>Reminders they look after</h3>' + d.certs.map(x => '<p><b>' + esc(x.title) + '</b> · ' + esc(x.property) + (x.due ? ' · next due ' + ukDate(x.due) : '') + '</p>').join('') + '</div>' : '');
  $('#supBack').onclick = () => { P.supplier = null; P.supYear = ''; render(); };
  const all = $('#supAll'); if (all) all.onclick = () => { P.supYear = ''; render(); };
  $$('[data-sy]', main).forEach(g => { g.onclick = () => { P.supYear = P.supYear === g.dataset.sy ? '' : g.dataset.sy; render(); }; });
  $$('[data-go]', main).forEach(a => { a.onclick = () => { S.screen = a.dataset.go; render(); }; });
  $$('[data-sp]', main).forEach(el => {
    const open = () => { closeMoneyDrawer(); el.classList.add('on'); moneyDrawer(d.payments.find(r => r.id === +el.dataset.sp), render); };
    el.onclick = open; el.onkeydown = e => { if (e.key === 'Enter') open(); };
  });
}

SCREEN_FN.suppliers = async main => {
  closeMoneyDrawer();
  if (P.supplier) return supplierPage(main, P.supplier);
  await loadP();
  const d = await api('GET', 'suppliers?year=' + P.year);
  const paid = d.suppliers.filter(s => s.count), none = d.suppliers.filter(s => !s.count);
  const opts = d.suppliers.map(s => [s.id, s.name]);
  main.innerHTML = '<div class="hero"><div><h1>Spending by supplier</h1><div class="sub">What you have spent with each of your contacts. Click one to see every payment and invoice.</div></div>' +
    '<div class="row">' + yearPicker(render) + '</div></div>' +
    '<div class="card"><table class="grid" style="table-layout:auto;width:100%"><thead><tr><th>Supplier</th><th>Role</th><th class="num">' + esc(P.year) + '</th><th class="num">In all</th><th class="num">Payments</th><th>Last paid</th></tr></thead><tbody>' +
    paid.map(s => '<tr class="go" data-sup="' + s.id + '" style="cursor:pointer"><td><b>' + esc(s.name) + '</b></td><td class="small">' + esc(s.role) + '</td><td class="num">' + (s.year_p ? pounds(s.year_p) : '<span class="muted">-</span>') +
      '</td><td class="num">' + pounds(s.all_p) + '</td><td class="num">' + s.count + '</td><td>' + ukDate(s.last) + '</td></tr>').join('') +
    '</tbody></table>' + (paid.length ? '' : '<p class="muted">No payments match a contact yet.</p>') +
    (none.length ? '<p class="muted small">No payments recorded to: ' + none.map(s => '<a data-sup="' + s.id + '">' + esc(s.name) + '</a>').join(', ') + '.</p>' : '') + '</div>' +
    (d.unlinked.length ? '<div class="card"><h3>Paid to, but not one of your contacts (' + d.unlinked.length + ')</h3>' +
      '<p class="muted small">These names are in "Paid to or from" in Money in and out. If one is a contact under another name, link it: its payments then count as theirs. Only the contact\'s "Also paid as" changes. To make a new supplier, add them in Contacts first.</p>' +
      '<table class="grid" style="table-layout:auto;width:100%"><thead><tr><th>Paid to</th><th class="num">' + esc(P.year) + '</th><th class="num">In all</th><th class="num">Payments</th><th>Last paid</th><th></th></tr></thead><tbody>' +
      d.unlinked.map((u, i) => '<tr><td>' + esc(u.payee) + '</td><td class="num">' + (u.year_p ? pounds(u.year_p) : '-') + '</td><td class="num">' + pounds(u.all_p) + '</td><td class="num">' + u.count +
        '</td><td>' + ukDate(u.last) + '</td><td style="white-space:nowrap;overflow:visible;max-width:none;width:1%">' + (isAdmin() && opts.length ? '<button data-ulink="' + i + '">Link to a contact</button>' : '') + '</td></tr>').join('') +
      '</tbody></table></div>' : '');
  $$('[data-sup]', main).forEach(el => { el.onclick = () => { P.supplier = +el.dataset.sup; P.supYear = ''; render(); }; });
  $$('[data-ulink]', main).forEach(b => {
    b.onclick = async () => {
      const u = d.unlinked[+b.dataset.ulink];
      const v = await ask('Link "' + u.payee + '" to a contact', esc(u.count + ' payment' + (u.count === 1 ? '' : 's') + ', ' + pounds(u.all_p) + ' in all. They will count as this contact\'s. Nothing else changes.'), [
        { name: 'contact', label: 'Contact', type: 'select', opts }, { name: 'reason', label: 'Reason (kept in the History of changes)' }], 'Link');
      if (!v) return;
      try { await api('POST', 'suppliers', { action: 'link', contact: v.contact, payee: u.payee, reason: v.reason }); toast('Linked. It can be put back from the History of changes.'); render(); }
      catch (x) { toast(x.message, true); }
    };
  });
};

/* leaving the Suppliers screen from the menu goes back to the list next time */
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.nav')) { P.supplier = null; P.supYear = ''; } });
