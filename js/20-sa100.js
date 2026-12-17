/* BMPropertyOS 0.27.0: Self Assessment figures. For one owner and tax year: every page of the return the program can
   fill (SA102 employment, SA105 property, SA100 interest and dividends, reliefs, capital gains), the whole Income Tax
   calculation and what is left to pay (bmpos/sa100.py). Prepared for checking: nothing is sent to HMRC. */
'use strict';

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'yearend') + 1, 0, ['sa100', 'Self Assessment figures']);
NAV_GROUPS.find(g => g[0] === 'Tax')[1].splice(2, 0, 'sa100');
NAV_ICON.sa100 = '▤';
const SA = { year: null, person: null };

function saPounds(v, count) { return v == null ? '<span class="muted">Unknown</span>' : (count ? '' : '£') + Number(v).toLocaleString('en-GB'); }

SCREEN_FN.sa100 = async main => {
  const qs = [];
  if (SA.year) qs.push('year=' + encodeURIComponent(SA.year));
  if (SA.person) qs.push('person=' + SA.person);
  const d = await api('GET', 'sa100' + (qs.length ? '?' + qs.join('&') : ''));
  SA.year = d.year; SA.person = d.person_id;
  const years = d.tax_years.includes(d.year) ? d.tax_years : d.tax_years.concat([d.year]);
  let h = '<div class="hero"><div><div class="sub">The whole return, prepared for checking</div><h1>Self Assessment figures</h1></div>' +
    '<div class="row">' + (d.people.length ? '<label>Owner <select id="saP">' + d.people.map(p => '<option value="' + p.id + '"' + (p.id === d.person_id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' : '') +
    '<label>Tax year <select id="saY">' + years.map(y => '<option' + (y === d.year ? ' selected' : '') + '>' + esc(y) + '</option>').join('') + '</select></label></div></div>';
  if (!d.people.length) { main.innerHTML = h + '<p>Add an owner on Owners and tax first.</p>'; return wireSa(main, d); }
  const r = d.ret;
  h += '<div class="card"><div class="row between"><h3>' + esc(r.person) + ', ' + esc(r.tax_year) + '</h3><div>' + pill('Prepared, not sent to HMRC', 'warn') + ' ' + statusPill(r.status) + '</div></div>' +
    '<p class="small">' + esc(r.not_sent) + '</p>' +
    (r.summary ? '<div class="two"><div class="kv small">' + r.summary.map(x => '<div>' + (x.bold ? '<b>' + esc(x.label) + '</b>' : esc(x.label)) + '</div><div>' + (x.bold ? '<b>' + esc(x.value) + '</b>' : esc(x.value)) + '</div>').join('') + '</div>' +
      '<div><div><div class="sub">To pay for the year through Self Assessment</div><div class="big">' + esc(r.total_due) + '</div></div>' +
      '<p class="small">' + esc(r.poa_why) + '</p><p class="muted small">' + esc(r.why) + '</p></div></div>'
      : '<p>' + esc(r.why || '') + '</p>') +
    (isAdmin() ? '<p class="small">Savings interest: <a id="saInt">' + (r.year_row.interest_p == null ? 'not entered' : esc(pounds(r.year_row.interest_p))) + '</a> · Dividends: <a id="saDiv">' +
      (r.year_row.dividends_p == null ? 'not entered' : esc(pounds(r.year_row.dividends_p))) + '</a></p>' : '') + '</div>';
  if (r.calc && r.calc.length) {
    h += '<div class="card"><h3>How the Income Tax is worked out</h3><table class="grid"><thead><tr><th>Income, in the order it is taxed</th><th class="num">Income</th><th class="num">Tax</th></tr></thead><tbody>' +
      r.calc.map(c => '<tr><td>' + esc(c.label) + '</td><td class="num">' + esc(c.income) + '</td><td class="num">' + esc(c.tax) + '</td></tr>').join('') +
      '</tbody></table><p class="muted small">The Personal Allowance is set against pay first, then the property profit, then savings, then dividends. Source: ' + esc(r.source) + '.</p></div>';
  }
  h += r.pages.map(pg => '<div class="card"><div class="row between"><h3>' + esc(pg.title) + '</h3>' + statusPill(pg.status) + '</div>' +
    '<table class="grid"><thead><tr><th style="width:80px">Box</th><th>What</th><th class="num">£ (whole pounds)</th></tr></thead><tbody>' +
    pg.boxes.map(b => '<tr' + (b.pounds ? '' : ' class="muted"') + '><td>' + esc(b.box) + '</td><td>' + esc(b.label) + '</td><td class="num">' + saPounds(b.pounds, b.count) + '</td></tr>').join('') +
    '</tbody></table>' + (pg.note ? '<p class="muted small">' + esc(pg.note) + '</p>' : '') + '</div>').join('');
  h += '<div class="card"><h3>Notes</h3><ul class="small">' + r.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '<li>' + esc(r.forms_note) + '</li></ul>' +
    '<p class="muted small">Nothing is sent to HMRC from this program. These figures are for you or your accountant to check and copy into the return.</p></div>';
  main.innerHTML = h;
  wireSa(main, d);
  const edit = (id, field, title, help) => {
    const a = $(id);
    if (!a) return;
    a.onclick = async () => {
      const cur = r.year_row[field];
      const v = await ask(title + ' for ' + r.tax_year, help, [{ name: 'amt', label: 'Amount for the year (£)', required: true, value: cur != null ? (cur / 100).toFixed(2) : '' },
        { name: 'reason', label: 'Reason', required: true }], 'Save');
      if (!v) return;
      try { await api('POST', 'record', { action: 'year', person_id: d.person_id, tax_year: r.tax_year, values: { [field]: v.amt }, reason: v.reason }); toast('Saved. It can be put back from the History of changes.'); render(); } catch (x) { toast(x.message, true); }
    };
  };
  edit('#saInt', 'interest_p', 'Savings interest', 'Interest from banks and building societies, before any tax, from the interest statements. Leave out ISA interest. Enter 0 if none.');
  edit('#saDiv', 'dividends_p', 'Dividends', 'Dividends from UK companies, from the dividend vouchers. Leave out dividends inside an ISA. Enter 0 if none.');
};

function wireSa(main, d) {
  const p = $('#saP'), y = $('#saY');
  if (p) p.onchange = () => { SA.person = +p.value; render(); };
  if (y) y.onchange = () => { SA.year = y.value; render(); };
}

/* 0.28.0: start() moved to the end of 21-retire.js, now the last screen file. */
