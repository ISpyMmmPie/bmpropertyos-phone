/* 0.42.0: Key figures at a glance, a strip of them on Home, and short tours.
   - Key figures (Home area): every key figure in groups, each with a small chart where there is a run of months, what
     makes it up ("How it is worked out"), Known / Estimated / Unknown, and a click through to the screen behind it.
     Below, each property against the same figures (the matrix). Figures come from bmpos/kpis.py; nothing is saved.
   - Pin a figure (the star) to show it on Home. The choice is kept for each person on this PC.
   - Tours: the first time someone opens a screen that has one, a small box walks through it. "Show me how" plays it
     again; tours can be switched off (here, or in Settings), for each person on this PC. */

SCREENS.splice(SCREENS.findIndex(s => s[0] === 'progress'), 0, ['kpis', 'Key figures']);

const KPI_PIN_DEFAULT = ['left', 'roll', 'ltv', 'icr', 'next12'];
const userKey = k => 'bmpos.' + k + '.' + ((S.state && S.state.user) || '');
/* 0.50.0: was named store(), which replaced the JSON store() in 01-core.js for every screen (column widths and the repairs filter stopped being remembered) */
function ustore(k, v) { try { if (v === undefined) return localStorage.getItem(userKey(k)); localStorage.setItem(userKey(k), v); } catch (e) { /* no storage: lasts until closed */ } return null; }
function kpiPins() { try { const v = JSON.parse(ustore('pins') || 'null'); return Array.isArray(v) ? v : KPI_PIN_DEFAULT.slice(); } catch (e) { return KPI_PIN_DEFAULT.slice(); } }

/* a small chart for a run of months: bars above and below a line */
function spark(values, labels) {
  if (!values || !values.length) return '';
  const W = 120, H = 30, n = values.length, bw = W / n;
  const top = Math.max(0, ...values), bot = Math.min(0, ...values), span = (top - bot) || 1, zero = top / span * H;
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
    values.map((v, i) => { const h = Math.max(v ? 1 : 0, Math.abs(v) / span * H); return '<rect x="' + (i * bw + 1).toFixed(1) + '" y="' + (v >= 0 ? zero - h : zero).toFixed(1) + '" width="' + Math.max(1, bw - 2).toFixed(1) +
      '" height="' + h.toFixed(1) + '" fill="' + (v < 0 ? 'var(--bad)' : 'var(--brand2)') + '"><title>' + esc((labels || [])[i] || '') + ': ' + pounds(v) + '</title></rect>'; }).join('') +
    '<line x1="0" x2="' + W + '" y1="' + zero.toFixed(1) + '" y2="' + zero.toFixed(1) + '" stroke="var(--line)" stroke-width="0.6"/></svg>';
}

function kpiCard(k, pinned, small) {
  return '<div class="kcard ' + esc(k.level || '') + '" data-kgo="' + esc(k.go) + '" title="' + esc(k.why) + '">' +
    '<div class="row between"><span class="muted small">' + esc(k.label) + '</span>' + (small ? '' : '<button class="pin' + (pinned ? ' on' : '') + '" data-pin="' + esc(k.key) + '" title="' + (pinned ? 'Shown on Home: click to take it off' : 'Show this on Home') + '">' + (pinned ? '★' : '☆') + '</button>') + '</div>' +
    '<div class="kval">' + esc(k.value) + '</div>' +
    (k.spark ? spark(k.spark, k.spark_labels) : '') +
    '<div class="small muted">' + esc(k.note || '') + (k.basis !== 'Known' ? ' ' + pill(k.basis, k.basis === 'Unknown' ? 'bad' : 'warn') : '') + '</div>' +
    (small ? '' : '<details class="kwhy"><summary class="small">How it is worked out</summary><p class="small">' + esc(k.why) + '</p></details>') + '</div>';
}

function wireKpis(root) {
  $$('[data-kgo]', root).forEach(c => { c.onclick = e => { if (e.target.closest('details, .pin')) return; goTo(c.dataset.kgo); }; });
  $$('[data-pin]', root).forEach(b => { b.onclick = e => {
    e.stopPropagation();
    const k = b.dataset.pin, pins = kpiPins();
    ustore('pins', JSON.stringify(pins.includes(k) ? pins.filter(x => x !== k) : pins.concat([k])));
    render();
  }; });
}

const cellLevel = (v, warn, bad, low) => v == null ? '' : (low ? (v < bad ? 'bad' : v < warn ? 'warn' : 'ok') : (v > bad ? 'bad' : v > warn ? 'warn' : 'ok'));

SCREEN_FN.kpis = async main => {
  await loadP();
  const d = await api('GET', 'kpis?year=' + P.year), pins = kpiPins();
  main.innerHTML = '<div class="hero"><div><h1>Key figures</h1><div class="sub">Your portfolio at a glance. Click a figure to see the screen behind it; the star shows it on Home.</div></div>' + yearPicker(render) + '</div>' +
    d.groups.map(g => { const ks = d.kpis.filter(k => k.group === g.key); return ks.length ? '<div class="kgroup"><h3>' + esc(g.label) + '</h3><div class="kgrid">' + ks.map(k => kpiCard(k, pins.includes(k.key))).join('') + '</div></div>' : ''; }).join('') +
    '<div class="card kmatrix"><h3>Each property</h3><p class="small muted">Money is the last 12 months (' + esc(ukDate(d.last12.start)) + ' to ' + esc(ukDate(d.last12.end)) + '); values and loans as today. Green, amber and red use the same rules as the figures above.</p>' +
      (d.by_property.length ? '<div style="overflow-x:auto"><table class="grid fc"><thead><tr><th>Property</th><th class="num">Rent a month</th><th class="num">Value</th><th class="num">Loan to value</th><th class="num">Equity</th><th class="num">Gross yield</th>' +
        '<th class="num">Money in</th><th class="num">Left after costs and interest</th><th class="num">Interest cover</th><th class="num" title="Things to check about this property (others are about the household)">To check here</th><th>Each month</th></tr></thead><tbody>' +
        d.by_property.map(b => '<tr><td><a data-go="properties" data-prop="' + b.id + '">' + esc(b.name) + '</a><br><span class="small muted">' + esc(b.status || '') + '</span></td>' +
          '<td class="num">' + pRound(b.rent_month_p) + '</td><td class="num">' + (b.value_p == null ? pill('Unknown', 'bad') : pRound(b.value_p)) + '</td>' +
          '<td class="num ' + cellLevel(b.ltv == null ? null : +b.ltv, 75, 85) + '">' + (b.ltv == null ? '–' : esc(b.ltv) + '%') + '</td>' +
          '<td class="num">' + (b.equity_p == null ? '–' : pRound(b.equity_p)) + '</td><td class="num">' + (b.gross == null ? '–' : esc(b.gross) + '%') + '</td>' +
          '<td class="num">' + pRound(b.in_p) + '</td><td class="num ' + (b.left_p < 0 ? 'bad' : '') + '">' + pRound(b.left_p) + '</td>' +
          '<td class="num ' + cellLevel(b.icr == null ? null : +b.icr, 145, 125, true) + '">' + (b.icr == null ? '–' : esc(b.icr) + '%') + '</td>' +
          '<td class="num ' + (b.checks ? 'warn' : 'ok') + '">' + b.checks + '</td><td>' + spark(b.months) + '</td></tr>').join('') + '</tbody></table></div>'
        : '<p class="muted">No properties yet.</p>') + '</div>' +
    '<p class="small muted">Rules used for the colours: loan to value up to 75% green, over 75% amber, over 85% red (buy-to-let lenders usually lend up to 75%); interest cover 145% or more green, 125% to 145% amber, under 125% red (what lenders usually test). These are rules of thumb to help you notice things, not advice.</p>';
  wireKpis(main);
  wireGo(main);
};

/* Key figures on Home: the pinned ones, small */
(function () {
  const home = SCREEN_FN.home;
  SCREEN_FN.home = async main => {
    await home(main);
    if (!P.data || !P.data.properties || !P.data.properties.length) return;
    let d;
    try { d = await api('GET', 'kpis?year=' + P.year); } catch (e) { return; }
    const pins = kpiPins(), ks = pins.map(k => d.kpis.find(x => x.key === k)).filter(Boolean);
    const box = document.createElement('div');
    box.className = 'card glancehome';
    box.innerHTML = '<div class="row between"><h3>Key figures</h3><span><a data-kall>See all key figures</a></span></div>' +
      (ks.length ? '<div class="kgrid small">' + ks.map(k => kpiCard(k, true, true)).join('') + '</div>' : '<p class="muted small">None chosen. Open Key figures and click the star on the ones you want here.</p>');
    const after = $('.homeprog', main) || $('.hero', main);
    if (after) after.after(box); else main.prepend(box);
    wireKpis(box);
    $('[data-kall]', box).onclick = () => goTo('kpis');
  };
})();

/* ---------------------------------------------------------------- tours */
const TOURS = {
  home: [
    ['.hero', 'Home shows the whole portfolio. The year at the top right changes which tax year the money figures are for.'],
    ['.homeprog', 'How complete your records are, and the next three things to do. "See my progress" has the full list.'],
    ['.glancehome', 'Your key figures. Click one to see the screen behind it. Choose which ones show here on Key figures (the star).'],
    ['.homeadd', 'Add a bill, rent, a tenancy, a value or a mortgage step by step from here.'],
  ],
  kpis: [
    ['.kgroup', 'Each figure says what it is and where it comes from. Open "How it is worked out" to see what makes it up.'],
    ['.pin', 'Click the star to show a figure on Home. Click again to take it off.'],
    ['.kmatrix', 'Each property against the same figures, with green, amber and red to help you spot what needs a look.'],
  ],
  money: [
    ['.tiles', 'The year at a glance. Click a figure to see only those payments.'],
    ['.mchart', 'A bar for each month. Click a month to see only that month.'],
    ['#mSearch', 'Search by payee, description, amount or date. Click a payment to see or change it.'],
    ['#mView', 'The old grid is still here as the Spreadsheet view.'],
  ],
  forecast: [
    ['.answer', 'The answer first: what the next 12 months should leave, and the tightest month.'],
    ['.wigrid', 'Try a what-if: a rent change, a rate rise, an empty spell or a one-off cost. Nothing is saved.'],
    ['details.card', 'Every figure, month by month and where it comes from.'],
  ],
  retire: [
    ['#rtHead', 'The answer: income in retirement in today\'s money, and net worth in three cases.'],
    ['.tabs', 'Three steps: About you, Assumptions, The answer. Change a figure and press Work it out.'],
  ],
  planner: [
    ['.plancards', 'Your saved plans. Tick two or three and press Compare to see them side by side.'],
    ['.tabs', 'Four steps: the property, letting it, the loan and your cash, then the answer.'],
  ],
  scenarios: [
    ['.plancards', 'Your saved scenarios. Tick two or three and press Compare.'],
    ['.tabs', 'Four steps: the basics, your properties, buy sell or borrow, then the answer.'],
  ],
};

const TOUR = { screen: null, steps: [], i: 0 };
const toursOn = () => ustore('tours') !== 'off';
function tourEnd(markSeen) {
  $$('.tourhi').forEach(e => e.classList.remove('tourhi'));
  const b = $('#tourbox'); if (b) b.remove();
  if (markSeen && TOUR.screen) ustore('tour.' + TOUR.screen, 'seen');
  TOUR.screen = null;
}
function tourShow() {
  $$('.tourhi').forEach(e => e.classList.remove('tourhi'));
  const [sel, text] = TOUR.steps[TOUR.i], el = $(sel);
  if (el) { el.classList.add('tourhi'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  let b = $('#tourbox');
  if (!b) { b = document.createElement('div'); b.id = 'tourbox'; b.className = 'tourbox noprint'; b.setAttribute('role', 'dialog'); document.body.appendChild(b); }
  const last = TOUR.i === TOUR.steps.length - 1;
  b.innerHTML = '<div class="small muted">Show me how · ' + (TOUR.i + 1) + ' of ' + TOUR.steps.length + '</div><p>' + esc(text) + '</p>' +
    '<div class="row between"><button class="link" id="tourOff">Stop showing tours</button><span><button id="tourClose">Close</button> ' + (TOUR.i ? '<button id="tourBack">Back</button> ' : '') +
    '<button class="primary" id="tourNext">' + (last ? 'Done' : 'Next') + '</button></span></div>';
  $('#tourNext').onclick = () => { if (last) tourEnd(true); else { TOUR.i++; tourShow(); } };
  $('#tourClose').onclick = () => tourEnd(true);
  const bk = $('#tourBack'); if (bk) bk.onclick = () => { TOUR.i--; tourShow(); };
  $('#tourOff').onclick = () => { ustore('tours', 'off'); tourEnd(true); toast('Tours are off. Switch them on again in Settings, or press Show me how on a screen.'); };
}
function tourStart(screen) {
  const steps = (TOURS[screen] || []).filter(s => $(s[0]));
  if (!steps.length) return;
  TOUR.screen = screen; TOUR.steps = steps; TOUR.i = 0;
  tourShow();
}
function tourButton(main, screen) {
  if (!TOURS[screen] || $('.tourbtn', main)) return;
  const b = document.createElement('button');
  b.className = 'tourbtn noprint'; b.textContent = 'Show me how'; b.title = 'A short tour of this screen';
  b.onclick = () => tourStart(screen);
  const hero = $('.hero', main);
  /* 0.83.0: never inside another button (Show the full tables): a click on it would press both */
  let at = hero && (hero.lastElementChild || hero);
  if (at && at.tagName === 'BUTTON') {
    const w = document.createElement('div');
    w.className = 'row noprint'; at.replaceWith(w); w.appendChild(at); at = w;
  }
  if (hero) at.appendChild(b); else main.prepend(b);
}
Object.keys(TOURS).forEach(k => {
  const fn = SCREEN_FN[k];
  if (!fn) return;
  SCREEN_FN[k] = async main => {
    tourEnd(false);
    await fn(main);
    if (S.screen !== k && !(k === 'home' && !SCREEN_FN[S.screen])) return;
    tourButton(main, k);
    if (toursOn() && ustore('tour.' + k) !== 'seen') setTimeout(() => { if (!TOUR.screen && $('.hero', main)) { ustore('tour.' + k, 'seen'); tourStart(k); } }, 400);  /* 0.63.0: shown by itself once per screen only; Show me how brings it back */
  };
});
/* 0.83.0: a tour ends when another screen opens, however it was reached (the bar at the top and links too, not only the menu) */
const renderBeforeTour = render;
render = async function () { if (TOUR.screen && S.screen !== TOUR.screen) tourEnd(false); return renderBeforeTour.apply(this, arguments); };

/* Settings: tours on or off, and show them all again */
(function () {
  const settings = SCREEN_FN.settings;
  if (!settings) return;
  SCREEN_FN.settings = async main => {
    await settings(main);
    const c = document.createElement('div');
    c.className = 'card';
    c.innerHTML = '<h3>Tours</h3><p class="small muted">A short tour the first time you open a screen. Kept for each person on this PC.</p>' +
      '<div class="row"><label><input type="checkbox" id="tourSet"' + (toursOn() ? ' checked' : '') + '> Show tours</label>' +
      '<button id="tourAgain">Show all the tours again</button></div>';
    main.appendChild(c);
    $('#tourSet').onchange = e => { ustore('tours', e.target.checked ? 'on' : 'off'); toast(e.target.checked ? 'Tours are on.' : 'Tours are off.'); };
    $('#tourAgain').onclick = () => { Object.keys(TOURS).forEach(k => ustore('tour.' + k, '')); ustore('tours', 'on'); $('#tourSet').checked = true; toast('Each tour will show again the next time you open its screen.'); };
  };
})();
