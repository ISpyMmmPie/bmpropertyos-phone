/* 0.37.0: where the return figures come from. Click any SA105 box on the tax summary to see every payment in it,
   its share and the rule for the box; the costs usually allowed but with nothing recorded for the year are listed
   under the summaries (a list only: nothing is added); Rules and sources (Tax) lists every rule the program uses,
   with its source and the date it was checked. Server side: bmpos/explain.py, devinfo.rules(). */

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'sa100') + 1, 0, ['rules', 'Rules and sources']);

async function boxDialog(person, year, box) {
  let d;
  try { d = await api('GET', 'taxbox?person=' + person + '&year=' + encodeURIComponent(year) + '&box=' + encodeURIComponent(box)); }
  catch (x) { toast(x.message, true); return; }
  const g = d.guide, m = $('#modal');
  const money2 = p => p == null ? '' : (p < 0 ? '−' : '') + '£' + (Math.abs(p) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const lines = d.lines.length
    ? '<table class="tbl"><thead><tr><th>Date</th><th>Property</th><th>Category</th><th>Paid to or from</th><th class="num">Full amount</th><th class="num">Share</th><th class="num">In this box</th></tr></thead><tbody>' +
      d.lines.map(l => '<tr><td class="nowrap">' + ukDate(l.date) + '</td><td>' + esc(l.property) + '</td><td>' + esc(l.category) + (l.worked_out ? ' <span class="pill">worked out</span>' : '') +
        (l.basis ? ' <span class="pill warn">' + esc(l.basis) + '</span>' : '') + '</td><td>' + esc(l.payee) + (l.details ? '<div class="muted small">' + esc(l.details) + '</div>' : '') + '</td>' +
        '<td class="num">' + money2(l.full_p) + '</td><td class="num">' + esc(l.share) + '</td><td class="num"><b>' + money2(l.part_p) + '</b></td></tr>').join('') +
      '</tbody><tfoot><tr><td colspan="6"><b>Total</b></td><td class="num"><b>' + esc(d.total) + '</b></td></tr></tfoot></table>'
    : (d.properties ? '<p>' + d.properties.map(esc).join(', ') + '</p>' : '<p class="muted">Nothing recorded in this box for ' + esc(d.tax_year) + '.</p>');
  const worked = d.worked ? '<div class="kv small"><div>Losses brought forward</div><div>' + money2(d.worked.loss_bf) + '</div><div>Losses used this year</div><div>' + esc(d.worked.figures.loss_used) +
    '</div><div>Loss to carry forward</div><div>' + esc(d.worked.figures.loss_cf) + '</div><div>Finance costs brought forward</div><div>' + money2(d.worked.fc_bf) + '</div></div>' : '';
  m.innerHTML = '<div class="card form" role="dialog" aria-modal="true" style="max-width:1000px;width:94vw"><h2>Box ' + esc(d.box) + ': ' + esc(d.label) + '</h2>' +
    '<p class="muted">' + esc(d.person) + ', ' + esc(d.tax_year) + (d.pounds != null && d.box !== '1' ? ' · the box shows <b>£' + d.pounds.toLocaleString('en-GB') + '</b>' : '') + '</p>' +
    '<div class="two"><div><h4>What goes in it</h4><p class="small">' + esc(g.what) + '</p></div>' + (g.not_ ? '<div><h4>What does not</h4><p class="small">' + esc(g.not_) + '</p></div>' : '') + '</div>' +
    '<p class="muted small">Source: ' + esc(g.source) + '. A guide to how the program adds up your records, not tax advice.</p>' +
    (d.allowance ? '<p class="warnnote gnote">This owner claims the £1,000 property allowance this year, so costs are not used.</p>' : '') +
    '<div style="max-height:52vh;overflow:auto">' + lines + '</div>' + worked +
    (d.rounding ? '<p class="small">' + esc(d.rounding) + ' ' + (d.agrees ? '<span class="pill ok">Agrees with the box</span>' : '<span class="pill bad">Does not agree: tell me</span>') + '</p>' : '') +
    '<div class="row"><button id="bxMoney">Open Money in and out</button><button class="primary" id="bxOk">Close</button></div></div>';
  m.hidden = false;
  const close = () => { m.hidden = true; m.innerHTML = ''; };
  $('#bxOk').onclick = close;
  $('#bxMoney').onclick = () => { close(); S.screen = 'money'; render(); };
  m.onkeydown = e => { if (e.key === 'Escape') close(); };
}

async function missedPanel(el, year) {
  let r;
  try { r = await api('GET', 'missed?year=' + encodeURIComponent(year)); } catch (x) { return; }
  const live = r.missed.filter(m => !m.fine), fine = r.missed.length - live.length;
  el.innerHTML = '<div class="card"><h3>Costs usually allowed, with nothing recorded for ' + esc(r.tax_year) + '</h3>' +
    (live.length ? '<p class="muted small">A list to look at, not a claim: nothing is added. If there was a cost, add it on Money in and out (or Mileage and use of home); if there was none, mark it fine with a reason.</p>' +
      '<table class="tbl"><tbody>' + live.map(m => '<tr><td style="width:120px">' + esc(m.property) + '</td><td><b>' + esc(m.title) + '</b><div class="muted small">' + esc(m.why) + '</div></td>' +
        '<td class="nowrap">' + (isAdmin() ? '<button data-mfine="' + esc(m.key) + '">None this year</button>' : '') + '</td></tr>').join('') + '</tbody></table>'
      : !r.let ? '<p class="muted">No rent is recorded for ' + esc(r.tax_year) + ', so there is nothing to check yet.</p>'
      : '<p class="muted">Nothing to look at: each usual cost has something recorded' + (fine ? ', or is marked as none this year (' + fine + ')' : '') + '.</p>') + '</div>';
  $$('[data-mfine]', el).forEach(b => { b.onclick = async () => {
    const v = await ask('No such cost this year', 'This hides it for this year and property. It is kept in History of changes and can be put back.', [{ name: 'reason', label: 'Reason', required: true, value: 'none this year' }], 'Mark it');
    if (!v) return;
    try { await api('POST', 'checks', { action: 'fine', key: b.dataset.mfine, reason: v.reason }); toast('Marked.'); missedPanel(el, year); } catch (x) { toast(x.message, true); }
  }; });
}

(function () {
  const owners = SCREEN_FN.owners;
  SCREEN_FN.owners = async main => {
    await owners(main);
    $$('tr[data-box]', main).forEach(tr => {
      tr.classList.add('boxlink'); tr.title = 'Click to see what makes up this box';
      tr.onclick = () => boxDialog(tr.dataset.bperson, tr.dataset.byear, tr.dataset.box);
    });
    const holder = document.createElement('div'); holder.className = 'noprint';
    const firstDoc = $('.docpanel', main);
    if (firstDoc && firstDoc.parentNode) firstDoc.parentNode.parentNode.insertBefore(holder, firstDoc.parentNode); else main.appendChild(holder);
    missedPanel(holder, P.tyear);
  };
})();

SCREEN_FN.rules = async main => {
  const d = await api('GET', 'rules');
  const area = P.rulesArea || 'boxes';
  main.innerHTML = '<div class="hero"><div><h1>Rules and sources</h1><div class="sub">What the program works from: what goes in each box of the property pages, and every tax rule and letting guide with its source and the date it was checked. ' +
    'The rules are fixed in each release; a change announced later needs an update.</div></div></div>' +
    '<div class="tabs"><a data-ra="boxes" class="' + (area === 'boxes' ? 'on' : '') + '">The property boxes (SA105)</a><a data-ra="rules" class="' + (area === 'rules' ? 'on' : '') + '">Tax rules and letting guides</a></div>' +
    '<div class="card">' + (area === 'boxes'
      ? '<table class="tbl"><thead><tr><th>Box</th><th>What goes in it</th><th>What does not</th><th>Source</th></tr></thead><tbody>' +
        d.boxes.map(b => '<tr><td><b>' + esc(b.box) + '</b></td><td class="small">' + esc(b.what) + '</td><td class="small">' + esc(b.not_) + '</td><td class="small muted">' + esc(b.source) + '</td></tr>').join('') + '</tbody></table>' +
        '<p class="muted small">On the tax summary (Tax summary), click any box to see the payments that make it up.</p>'
      : '<p class="muted small">In force: law or published guidance. Announced: not yet law when checked. Assumed: no figure published yet, so the last one is carried on. Not a law: usual practice or a mortgage condition.</p>' +
        '<table class="tbl"><thead><tr><th>Area</th><th>Rule</th><th>Status</th><th>Checked</th><th>Source</th></tr></thead><tbody>' +
        d.rules.map(r => '<tr><td class="nowrap">' + esc(r.area) + '</td><td><b>' + esc(r.rule) + '</b></td><td class="nowrap"><span class="pill ' + (r.status === 'In force' ? 'ok' : 'warn') + '">' + esc(r.status) + '</span></td><td class="nowrap">' + (r.checked ? ukDate(r.checked) : '') + '</td><td class="small">' + esc(r.source) + '</td></tr>').join('') + '</tbody></table>') +
    '<p class="muted small">A guide to how the program works, not tax or legal advice. Check anything you are unsure of with your accountant or HMRC.</p></div>';
  $$('[data-ra]', main).forEach(a => { a.onclick = () => { P.rulesArea = a.dataset.ra; render(); }; });
};
