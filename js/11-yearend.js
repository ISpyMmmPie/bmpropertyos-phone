/* BMPropertyOS 0.12.0: Quarters and year end. For one owner and tax year: the property figures in the four Making Tax
   Digital quarters (always adding up to the year on Owners and tax), and the year-end checklist (bmpos/yearend.py).
   Only the ticks you give are written. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'owners') + 1, 0, ['yearend', 'Quarters and year end']);
NAV_GROUPS.find(g => g[0] === 'Tax')[1].splice(1, 0, 'yearend');
NAV_ICON.yearend = '◫';
const YE = { year: null, person: null };
const YE_STATE = { done: ['Done', 'ok'], todo: ['To do', 'bad'], warn: ['Check', 'warn'], info: ['For information', ''] };
const Q_STATE = { ended: '', open: 'running now', future: 'not started' };

SCREEN_FN.yearend = async main => {
  const qs = [];
  if (YE.year) qs.push('year=' + encodeURIComponent(YE.year));
  if (YE.person) qs.push('person=' + YE.person);
  const d = await api('GET', 'yearend' + (qs.length ? '?' + qs.join('&') : ''));
  YE.year = d.year; YE.person = d.person_id;
  const years = d.tax_years.includes(d.year) ? d.tax_years : d.tax_years.concat([d.year]);
  let h = '<div class="hero"><div><div class="sub">Making Tax Digital quarters and the year-end checklist</div><h1>Quarters and year end</h1></div>' +
    '<div class="row">' + (d.people.length ? '<label>Owner <select id="yeP">' + d.people.map(p => '<option value="' + p.id + '"' + (p.id === d.person_id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    '<label>Tax year <select id="yeY">' + years.map(y => '<option' + (y === d.year ? ' selected' : '') + '>' + esc(y) + '</option>').join('') + '</select></label></div></div>';
  if (!d.people.length) { main.innerHTML = h + '<p>Add an owner on Owners and tax first.</p>'; return wireYe(main, d); }

  const q = d.quarterly, c = d.checklist;
  h += '<div class="card"><div class="row between"><h3>Quarterly totals: ' + esc(q.person) + ', ' + esc(q.tax_year) + '</h3>' +
    (q.agrees ? pill('Adds up to Owners and tax', 'ok') : pill('Does not agree with Owners and tax', 'bad')) + '</div>' +
    (q.mtd ? '<p class="small">' + esc(q.mtd.text) + '</p>' : '') +
    '<table class="grid"><thead><tr><th>Box</th><th>What</th>' + q.quarters.map(x => '<th class="num">' + esc(x.name) + '<div class="small muted">' +
      esc(ukDate(x.start)) + ' to ' + esc(ukDate(x.end)) + '</div><div class="small muted">due ' + esc(ukDate(x.due)) + (Q_STATE[x.state] ? ' · ' + Q_STATE[x.state] : '') + '</div></th>').join('') +
    '<th class="num">Year</th></tr></thead><tbody>' +
    q.rows.map(r => '<tr' + (r.year_p ? '' : ' class="muted"') + '><td>' + esc(r.box) + '</td><td>' + esc(r.label) + '</td>' +
      r.quarters.map((v, i) => '<td class="num' + (q.quarters[i].state === 'future' ? ' muted' : '') + '">' + esc(v) + '</td>').join('') + '<td class="num"><b>' + esc(r.year) + '</b></td></tr>').join('') +
    '</tbody></table><p class="muted small">' + esc(q.note) + ' Standard update periods (6 April to 5 July and so on). Source: ' + esc(q.source) + '.</p></div>';

  h += '<div class="card"><div class="row between"><h3>Year-end checklist</h3><div>' + pill(c.counts.done + ' done', 'ok') + ' ' +
    (c.counts.todo ? pill(c.counts.todo + ' to do', 'bad') : '') + ' ' + (c.counts.warn ? pill(c.counts.warn + ' to check', 'warn') : '') + '</div></div>' +
    (c.ended ? '' : '<p class="muted small">The year has not ended yet: the steps after the year are shown for information.</p>') +
    '<table class="grid"><tbody>' + c.items.map(i => '<tr><td style="width:140px">' + pill(YE_STATE[i.state][0], YE_STATE[i.state][1]) + '</td><td><b>' + esc(i.title) + '</b><div class="small muted">' + esc(i.detail) + '</div></td>' +
      '<td style="width:170px;text-align:right">' + (i.manual && isAdmin() ? (i.tick_id ? '<button data-untick="' + i.tick_id + '">Untick</button>' : '<button data-tick="' + esc(i.key) + '">Tick as done…</button>')
        : i.go && i.state !== 'done' && SCREEN_FN[i.go] && i.go !== 'yearend' ? '<button data-go="' + esc(i.go) + '">Go there</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';

  // 0.17.0: the bills that follow the return (bmpos/taxbills.py)
  const b = d.bills;
  h += '<div class="card"><div class="row between"><h3>Tax bills after the ' + esc(b.tax_year) + ' return</h3>' + statusPill(b.status) + '</div>' +
    (b.balancing == null ? '<p>' + esc(b.why || '') + '</p>' :
      '<div class="two"><div class="kv small"><div>Self Assessment tax for ' + esc(b.tax_year) + '</div><div>' + esc(b.sa_tax) + '</div>' +
      '<div>Student loan through Self Assessment</div><div>' + esc(b.student_loan) + '</div>' +
      '<div>Less payments on account already made</div><div>' + (isAdmin() ? '<a id="poaPaid">' + esc(b.poa_paid || 'none entered') + '</a>' : esc(b.poa_paid || 'none entered')) + '</div>' +
      '<div><b>Balancing payment</b></div><div><b>' + esc(b.balancing) + '</b></div>' +
      '<div>Each payment on account for ' + esc(b.next_year) + '</div><div>' + esc(b.poa_each) + '</div>' +
      '<div><b>To pay on 31 January</b></div><div><b>' + esc(b.jan) + '</b></div></div>' +
      '<div><p class="small">' + esc(b.poa_why) + '</p><p class="muted small">' + esc(b.why) + '</p>' + (b.coding_out ? '<p class="small">' + esc(b.coding_out) + '</p>' : '') + '</div></div>') +
    (b.timeline.length ? '<table class="grid"><tbody>' + b.timeline.map(t => '<tr><td style="width:160px">' + esc(longDate(t.date)) + '</td><td>' + esc(t.what) + '</td><td class="num" style="width:140px">' + esc(t.amount) + '</td></tr>').join('') + '</tbody></table>' : '') +
    (b.notes.length ? '<ul class="small">' + b.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') +
    '<p class="muted small">' + esc(b.source) + '. An estimate from your records until the return is done: the amounts to pay are on your HMRC statement.</p></div>';

  h += '<div class="card"><h3>Key dates for ' + esc(c.tax_year) + '</h3><table class="grid"><tbody>' +
    q.quarters.map(x => '<tr><td style="width:160px">' + esc(longDate(x.due)) + '</td><td>Quarterly update for ' + esc(x.name) + ' (only if Making Tax Digital applies to you that year)</td></tr>').join('') +
    c.dates.map(x => '<tr><td>' + esc(longDate(x.date)) + '</td><td>' + esc(x.what) + '</td></tr>').join('') + '</tbody></table>' +
    '<p class="muted small">Nothing is sent to HMRC from this program. Ticking "filed" records what you tell it.</p></div>';
  main.innerHTML = h;
  wireYe(main, d);
  const pp = $('#poaPaid');
  if (pp) pp.onclick = async () => {
    const v = await ask('Payments on account already made for ' + b.tax_year, 'From your HMRC statement: the two payments on account you made towards ' + b.tax_year + ' (31 January and 31 July). Enter 0 if none.', [
      { name: 'poa', label: 'Total paid (£)', required: true, value: b.poa_paid_p != null ? (b.poa_paid_p / 100).toFixed(2) : '' }, { name: 'reason', label: 'Reason', required: true }], 'Save');
    if (!v) return;
    try { await api('POST', 'record', { action: 'year', person_id: d.person_id, tax_year: b.tax_year, values: { poa_paid_p: v.poa }, reason: v.reason }); toast('Saved. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
  };
};

function wireYe(main, d) {
  const p = $('#yeP'), y = $('#yeY');
  if (p) p.onchange = () => { YE.person = +p.value; render(); };
  if (y) y.onchange = () => { YE.year = y.value; render(); };
  $$('[data-go]', main).forEach(b => { b.onclick = () => { S.screen = b.dataset.go; render(); }; });
  $$('[data-tick]', main).forEach(b => { b.onclick = async () => {
    const it = d.checklist.items.find(i => i.key === b.dataset.tick);
    const v = await ask(it.title, 'Records that this step is done for ' + esc(d.checklist.person) + ', ' + esc(d.checklist.tax_year) + '. It can be unticked.', [{ name: 'reason', label: 'Note (date, reference)', required: true }], 'Tick as done');
    if (!v) return;
    try { await api('POST', 'yearend', { action: 'tick', person_id: d.person_id, tax_year: d.year, item: it.key, reason: v.reason }); render(); } catch (x) { toast(x.message, true); }
  }; });
  $$('[data-untick]', main).forEach(b => { b.onclick = async () => {
    const v = await ask('Untick', 'The tick is taken off (it stays in the History of changes).', [{ name: 'reason', label: 'Reason', required: true }], 'Untick');
    if (!v) return;
    try { await api('POST', 'yearend', { action: 'untick', tick_id: +b.dataset.untick, reason: v.reason }); render(); } catch (x) { toast(x.message, true); }
  }; });
}

