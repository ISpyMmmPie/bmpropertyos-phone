/* 0.31.0: My progress (Home area). How complete the records are, one to-do list, books up to date, milestones and
   goals. Everything is worked out from the records by bmpos/progress.py; only goals are saved (as records). A short
   version of it sits at the top of Home. */
SCREENS.splice(SCREENS.findIndex(s => s[0] === 'home') + 1, 0, ['progress', 'My progress']);

const PG = { open: null };
const pgGo = k => { S.screen = k; if (typeof P !== 'undefined' && k === 'properties') P.prop = null; render(); };

function ring(pct, size, label) {
  const r = (size - 10) / 2, c = 2 * Math.PI * r, off = c * (1 - (pct || 0) / 100);
  const col = pct >= 100 ? 'var(--ok)' : pct >= 70 ? 'var(--brand2)' : pct >= 40 ? 'var(--accent)' : 'var(--bad)';
  return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="' + esc(label + ': ' + pct + '% complete') + '">' +
    '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" style="stroke:var(--track)" stroke-width="8"/>' +
    '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="8" stroke-linecap="round" ' +
    'stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
    '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="' + Math.round(size / 4.6) + '" font-weight="600" style="fill:var(--ink)">' + pct + '%</text></svg>';
}
const monthName = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : '';
const levelDot = l => '<span class="dot ' + esc(l) + '" title="' + esc({ problem: 'Needs doing now', soon: 'Due within 30 days', warning: 'Worth looking at', later: 'Coming up' }[l] || '') + '"></span>';

function todoRow(t) {
  return '<div class="todo"><div class="todo-l">' + levelDot(t.level) + '</div><div class="todo-m"><b>' + esc(t.what) + '</b>' +
    '<div class="muted small">' + esc([t.property, t.date ? ukDate(t.date) : '', t.detail].filter(Boolean).join(' · ')) + '</div></div>' +
    '<div class="todo-r"><button data-go="' + esc(t.go) + '">Do it now</button></div></div>';
}

SCREEN_FN.progress = async main => {
  const d = await api('GET', 'progress');
  const c = d.completeness;
  const rings = [['Everything', c.overall, null]].concat(c.properties.map(p => [p.name, p.pct, 'p' + p.id])).concat([['Household', c.household.pct, 'h']]);
  const missFor = k => k === 'h' ? c.household.missing : k && k[0] === 'p' ? (c.properties.find(p => 'p' + p.id === k) || {}).missing : null;
  const miss = PG.open ? missFor(PG.open) : null;
  const ms = d.milestones, got = ms.filter(m => m.done).length;
  main.innerHTML = '<div class="hero"><div><h1>My progress</h1><div class="sub">How complete your records are, what needs doing, and your goals.</div></div>' +
    '<div class="sub">' + (d.books_up_to ? 'Books up to date to <b>' + esc(monthName(d.books_up_to)) + '</b>' : 'Rent is not yet recorded for every let month') + '</div></div>' +
    '<div class="card"><h2>How complete your records are</h2><p class="muted small">Each ring counts the facts the program needs. Click a ring to see what is missing.</p>' +
    '<div class="rings">' + rings.map(r => '<button class="ringbox' + (r[2] && PG.open === r[2] ? ' on' : '') + '" data-ring="' + esc(r[2] || '') + '"' + (r[2] ? '' : ' disabled') + '>' +
      ring(r[1], r[2] ? 84 : 104, r[0]) + '<span>' + esc(r[0]) + '</span></button>').join('') + '</div>' +
    (miss ? '<div class="missing"><h3>Still to add</h3>' + (miss.length ? miss.map(m => '<div class="missrow"><span>' + esc(m.what) +
      (m.hint ? ' <span class="muted small">' + esc(m.hint) + '</span>' : '') + '</span><button data-go="' + esc(m.go) + '">Go there</button></div>').join('') : '<p>Nothing: this is complete.</p>') + '</div>' : '') +
    '</div>' +
    '<div class="cols"><div class="card"><h2>To do <span class="muted small">' + d.todo.length + '</span></h2>' +
      (d.todo.length ? d.todo.map(todoRow).join('') : '<p>Nothing to do. Well done.</p>') + '</div>' +
    '<div><div class="card"><h2>Goals</h2>' + (d.goals.length ? d.goals.map(g => '<div class="goal"><div class="goal-t"><b>' + esc(g.name) + '</b>' +
        (g.by_date ? '<span class="muted small">by ' + esc(monthName(g.by_date)) + (g.months_left != null && g.months_left >= 0 ? ', ' + g.months_left + ' months left' : '') + '</span>' : '') + '</div>' +
        '<div class="track"><div class="fill" style="width:' + (g.pct || 0) + '%"></div></div><div class="muted small">' + esc(g.words) + (g.pct != null ? ' · ' + g.pct + '%' : '') + '</div>' +
        (isAdmin() ? '<div class="goal-b"><a data-gedit="' + g.id + '">Change</a> · <a data-gdel="' + g.id + '">Remove</a></div>' : '') + '</div>').join('')
      : '<p class="muted">No goals yet. A goal shows how far you have come, for example a deposit for the next purchase or paying off a loan.</p>') +
      (isAdmin() ? '<p><button class="primary" id="gAdd">Add a goal</button></p>' : '') + '</div>' +
    '<div class="card"><h2>Milestones <span class="muted small">' + got + ' of ' + ms.length + '</span></h2><div class="miles">' +
      ms.map(m => '<div class="mile' + (m.done ? ' done' : '') + '"><span class="mk">' + (m.done ? '✓' : '') + '</span><div><b>' + esc(m.what) + '</b>' +
        (!m.done && m.hint ? '<div class="muted small">' + esc(m.hint) + '</div>' : '') + '</div></div>').join('') + '</div></div></div></div>';

  $$('[data-ring]', main).forEach(b => { b.onclick = () => { PG.open = PG.open === b.dataset.ring ? null : b.dataset.ring; SCREEN_FN.progress(main); }; });
  $$('[data-go]', main).forEach(b => { b.onclick = () => pgGo(b.dataset.go); });
  const goalForm = async g => {
    g = g || {};
    const v = await ask(g.id ? 'Change the goal' : 'Add a goal', 'Progress is worked out from your records each time.', [
      { name: 'name', label: 'Goal', value: g.name, required: true, placeholder: 'For example: deposit for the next purchase' },
      { name: 'kind', label: 'Measured by', type: 'select', value: g.kind || d.goal_kinds[0], opts: d.goal_kinds },
      { name: 'target', label: 'Target £ (for a debt: leave empty to pay it off)', value: g.target_p != null ? poundsRaw(g.target_p) : '' },
      { name: 'by_date', label: 'By (dd/mm/yyyy, optional)', value: g.by_date ? ukDate(g.by_date) : '' },
      { name: 'debt_id', label: 'The household debt (for "Pay off a household debt")', type: 'select', value: g.debt_id || '', opts: [['', '']].concat(d.debts.map(x => [x.id, x.name])) },
      { name: 'mortgage_id', label: 'The mortgage (for "Pay down a mortgage")', type: 'select', value: g.mortgage_id || '', opts: [['', '']].concat(d.mortgages.map(x => [x.id, x.name])) },
    ], g.id ? 'Save' : 'Add');
    if (!v) return;
    const values = { name: v.name, kind: v.kind, target_p: v.target, by_date: v.by_date, debt_id: v.debt_id, mortgage_id: v.mortgage_id };
    try {
      await api('POST', 'record', g.id ? { table: 'goal', action: 'update', id: g.id, values, reason: 'goal changed' } : { table: 'goal', action: 'add', values, reason: 'goal added' });
      toast(g.id ? 'Goal changed.' : 'Goal added.');
      SCREEN_FN.progress(main);
    } catch (x) { toast(x.message, true); }
  };
  if ($('#gAdd', main)) $('#gAdd', main).onclick = () => goalForm();
  $$('[data-gedit]', main).forEach(a => { a.onclick = () => goalForm(d.goals.find(g => g.id === +a.dataset.gedit)); });
  $$('[data-gdel]', main).forEach(a => { a.onclick = async () => {
    const v = await ask('Remove the goal', 'It can be put back from History of changes.', [{ name: 'reason', label: 'Why', required: true }], 'Remove');
    if (!v) return;
    try { await api('POST', 'record', { table: 'goal', action: 'archive', id: +a.dataset.gdel, reason: v.reason }); SCREEN_FN.progress(main); } catch (x) { toast(x.message, true); }
  }; });
};

/* the short version at the top of Home: the overall ring, the books, and the first three things to do */
(function () {
  const home = SCREEN_FN.home;
  SCREEN_FN.home = async main => {
    await home(main);
    let d;
    try { d = await api('GET', 'progress'); } catch (e) { return; }
    const box = document.createElement('div');
    box.className = 'card homeprog';
    box.innerHTML = '<div class="hp-ring">' + ring(d.completeness.overall, 92, 'Records complete') + '<div><b>Records ' + d.completeness.overall + '% complete</b>' +
      '<div class="muted small">' + (d.books_up_to ? 'Books up to date to ' + esc(monthName(d.books_up_to)) : 'Rent not yet recorded for every let month') + '</div>' +
      '<div class="muted small">' + d.milestones.filter(m => m.done).length + ' of ' + d.milestones.length + ' milestones</div>' +
      '<p><button id="hpMore">See my progress</button></p></div></div>' +
      '<div class="hp-todo"><h3>Next to do <span class="muted small">' + d.todo.length + ' in all</span>' + (d.todo.length > 3 ? ' <button class="small" id="hpAll">See all ' + d.todo.length + '</button>' : '') + '</h3>' +
      (d.todo.slice(0, 3).map(todoRow).join('') || '<p>Nothing to do. Well done.</p>') + '</div>';
    const hero = $('.hero', main);
    if (hero) hero.after(box); else main.prepend(box);
    $('#hpMore', box).onclick = () => pgGo('progress');
    const all = $('#hpAll', box); if (all) all.onclick = () => pgGo('progress');      // 0.67.0: the whole to-do list (checks, reminders, tax dates)
    $$('[data-go]', box).forEach(b => { b.onclick = () => pgGo(b.dataset.go); });
  };
})();
