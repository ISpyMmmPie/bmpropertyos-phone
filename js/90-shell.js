/* 0.30.0: the new frame. Five areas instead of seven groups, an Everyday and a Full view for each person, plain
   names for the screens, help beside technical words, and drawn icons. Nothing here changes a figure: it only
   changes how the screens are reached and labelled. This file is loaded last (90-, after every screen file) and ends with start(). */

/* 0.56.0: Home, the four sections Joshua chose (17 Dec 2026), then settings. Each section has its own colour and its
   own menu, and they all read the same records. Every screen any file adds must be named here exactly once
   (tests/test_shell.py checks it). */
const AREAS = [
  ['Home', ['home', 'kpis', 'progress', 'inbox', 'phone', 'documents', 'checks', 'mail']],
  ['Tax Returns', ['taxyear', 'owners', 'sa100', 'compare', 'pay', 'travel', 'yearend', 'packs', 'rules']],
  ['Wealth Management', ['wealth', 'values', 'loans', 'forecast', 'scenarios', 'planner', 'retire']],
  ['Household and Running Costs', ['household', 'hhbills', 'hhspend', 'hhshared', 'hhpersonal', 'reconcile', 'import', 'drive', 'templates']],
  ['Properties', ['properties', 'money', 'renters', 'certs', 'repairs', 'agents', 'suppliers', 'contacts']],
  ['Settings', ['settings', 'users', 'google', 'diagnostics', 'updates', 'history', 'intake', 'developer']],
];
/* the four sections: a short key (for the colours in app.css), the screen each opens on, and what it is for */
const SECTIONS = [
  ['Tax Returns', 'tax', 'taxyear', 'Your returns, box by box, and everything behind them'],
  ['Wealth Management', 'wealth', 'wealth', 'What you own and owe, and where it is heading'],
  ['Household and Running Costs', 'household', 'household', 'Every bill and payment, from your bank statements'],
  ['Properties', 'props', 'properties', 'Lettings: tenancies, certificates, repairs and the agent'],
];
const SEC_LAST = {};                 // the screen last used in each section, so a section opens where you left it
function areaOf(screen) { return (AREAS.find(a => a[1].includes(screen)) || AREAS[0])[0]; }
function sectionOf(screen) { return SECTIONS.find(s => s[0] === areaOf(screen)) || null; }
/* what the Everyday view shows: day-to-day tasks only. The Full view shows everything. */
const EVERYDAY = new Set(['home', 'kpis', 'progress', 'inbox', 'phone', 'documents', 'checks', 'properties', 'certs', 'renters', 'repairs', 'contacts', 'household', 'hhbills', 'hhspend', 'hhshared', 'hhpersonal', 'money', 'reconcile', 'import', 'agents', 'travel', 'taxyear', 'owners', 'sa100', 'compare', 'wealth', 'values', 'loans', 'settings', 'users']);

/* 0.65.0: screens reached from another screen rather than the menu (one way in: Add documents takes every file and
   shows what waits behind these). They show in the menu only while open. */
const BEHIND = new Set(['import', 'drive', 'mail', 'intake', 'templates',
  'kpis', 'progress', 'checks',                    // 0.67.0: on Home (key figures, the to-do list and its checks)
  'users', 'google', 'diagnostics', 'developer',   // 0.67.0: tabs of Settings
  'owners', 'sa100', 'compare', 'yearend', 'packs', 'rules',   // 0.68.0: steps of the Tax year workspace
  'scenarios', 'planner', 'retire']);              // 0.68.0: tabs of Plans

/* 0.67.0: one screen with tabs, where each tab is the screen it always was: Settings (0.67.0), the Tax year
   workspace and its steps, and Plans (0.68.0). Not on the phone, which has its own tabs. */
function tabGroup(tabs, cls, phoneToo) {
  tabs.forEach(t => {
    const fn = SCREEN_FN[t[0]];
    if (!fn) return;
    SCREEN_FN[t[0]] = async main => {
      await fn(main);
      if (S.screen !== t[0] || $('.' + cls, main) || (!phoneToo && typeof PHONE !== 'undefined')) return;
      const bar = document.createElement('div');
      bar.className = 'tabs grouptabs ' + cls + ' noprint';
      bar.innerHTML = tabs.filter(x => SCREEN_FN[x[0]] && (x[0] !== 'developer' || isAdmin()))
        .map(x => '<a data-gtab="' + x[0] + '" class="' + (x[0] === t[0] ? 'on' : '') + '">' + esc(x[1]) + '</a>').join('');
      main.prepend(bar);
      $$('[data-gtab]', bar).forEach(a => { a.onclick = () => { S.screen = a.dataset.gtab; render(); }; });
    };
  });
}
const SET_TABS = [['settings', 'Settings'], ['users', 'Users and sign-in'], ['google', 'Google account'], ['diagnostics', 'Health and backups'],
  ['updates', 'Updates'], ['history', 'History of changes'], ['developer', 'Developer']];
tabGroup(SET_TABS, 'settabs');
tabGroup([['taxyear', 'The return, step by step'], ['owners', 'Tax summary'], ['sa100', 'Self Assessment figures'], ['compare', 'Compare with the accountants'],
  ['yearend', 'Quarters and year end'], ['packs', 'Accountant packs'], ['rules', 'Rules and sources']], 'taxtabs');
tabGroup([['forecast', 'Next 12 months'], ['planner', 'Buy another property'], ['scenarios', 'Sell, refinance or release equity'], ['retire', 'Retirement']], 'plantabs');

/* plain names for the screens (the old name stays in the help where it differs) */
const PLAIN_NAMES = { home: 'Home', checks: 'Things to check', owners: 'Tax summary', import: 'Bank imports', travel: 'Mileage and home use',
  yearend: 'Quarterly totals and year end', intake: 'Bring in a records file', history: 'History of changes', mail: 'Emails', diagnostics: 'Health and backups', suppliers: 'Spending by supplier', reconcile: 'Bank', forecast: 'Plans' };
SCREENS.forEach(s => { if (PLAIN_NAMES[s[0]]) s[1] = PLAIN_NAMES[s[0]]; });

NAV_GROUPS.length = 0;
AREAS.forEach(a => NAV_GROUPS.push([a[0], a[1].slice()]));

/* drawn icons (stroke, follow the text colour) */
const _ico = d => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICONS = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  kpis: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M14 20l2.5-3 2 1.5L21 14"/>',
  documents: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><circle cx="11.5" cy="13.5" r="2.5"/><path d="M13.3 15.3L16 18"/>',
  templates: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h3M13 12h3M8 16h8"/>',
  inbox: '<path d="M4 13l2.5-7.5h11L20 13v5.5H4z"/><path d="M4 13h4.5l1 2h5l1-2H20"/><path d="M12 3v7M9.5 7.5L12 10l2.5-2.5"/>',
  taxyear: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l1.5 1.5L12 7M8 13l1.5 1.5L12 12M14 8h3M14 13h3M8 18h9"/>',
  household: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M9 15h6M12 12v6"/>',
  hhbills: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  hhspend: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/>',
  hhshared: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M11 20c0-3 2.2-5 5-5s5 2 5 5"/>',
  hhpersonal: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  progress: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5H12z"/>',
  checks: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  properties: '<path d="M4 21V8l8-5 8 5v13"/><path d="M9 21v-6h6v6"/><path d="M9 10h.01M15 10h.01"/>',
  values: '<path d="M4 19l5-6 4 3 7-9"/><path d="M15 7h5v5"/>',
  certs: '<circle cx="12" cy="9" r="5"/><path d="M9 13.5L8 21l4-2 4 2-1-7.5"/>',
  renters: '<path d="M4 21V9l8-6 8 6v12z"/><path d="M9 14l2 2 4-4"/>',
  reconcile: '<path d="M4 7h12l-3-3"/><path d="M20 17H8l3 3"/><path d="M9 12l2 2 4-4"/>',
  suppliers: '<path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  repairs: '<path d="M14 7a4 4 0 0 0-5 5l-6 6 3 3 6-6a4 4 0 0 0 5-5l-3 3-3-3z"/>',
  contacts: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  money: '<path d="M16 6.5A4 4 0 0 0 9 9v9"/><path d="M6 13h7M6 18h11"/>',
  agents: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  loans: '<path d="M5 19L19 5"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  import: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  drive: '<path d="M8 3h8l6 11-4 7H6l-4-7z"/><path d="M8 3l6 11M2 14h12"/>',
  travel: '<path d="M5 17h14l-1.5-6h-11z"/><circle cx="8" cy="18" r="1.8"/><circle cx="16" cy="18" r="1.8"/><path d="M7 11l1.5-4h7L17 11"/>',
  owners: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  sa100: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12l2 2 4-4"/>',
  compare: '<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
  pay: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  yearend: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  packs: '<path d="M4 7l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/>',
  wealth: '<path d="M12 3l8 5v2H4V8z"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8M3 21h18"/>',
  retire: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  forecast: '<path d="M3 17l5-5 4 3 8-8"/><path d="M3 21h18"/>',
  scenarios: '<path d="M6 3v6a6 6 0 0 0 6 6h6"/><path d="M6 3v18M15 12l3 3-3 3"/>',
  planner: '<path d="M4 21V9l8-6 8 6v12"/><path d="M12 11v6M9 14h6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  intake: '<path d="M4 4h10l6 6v10H4z"/><path d="M12 11v6M9 14l3 3 3-3"/>',
  google: '<circle cx="12" cy="12" r="8"/><path d="M12 12h7"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  updates: '<path d="M12 21V9M7 14l5-5 5 5"/><path d="M4 3h16"/>',
  diagnostics: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
  rules: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 9h8M8 13h8M8 17h5"/><circle cx="17" cy="17" r="0.5"/>',
  users: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  developer: '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
};
Object.keys(ICONS).forEach(k => { NAV_ICON[k] = _ico(ICONS[k]); });

/* the view: Everyday or Full, kept for each person who signs in on this PC */
const VIEW_KEY = () => 'bmpos.view.' + ((S.state && S.state.user) || '');
function viewNow() {
  let v = null;
  try { v = localStorage.getItem(VIEW_KEY()); } catch (e) { /* no storage: use the default */ }
  return v === 'everyday' || v === 'full' ? v : (isAdmin() ? 'full' : 'everyday');
}
function setView(v) {
  try { localStorage.setItem(VIEW_KEY(), v); } catch (e) { /* the choice lasts until the program is closed */ }
  if (v === 'everyday' && !EVERYDAY.has(S.screen || 'home')) S.screen = 'home';
  render();
}

navHtml = function () {   // 0.56.0: the menu of the section you are in; the other sections are on the bar across the top
  const label = {}; SCREENS.forEach(s => { if (s[0] !== 'sep') label[s[0]] = s[1]; });
  if (!isAdmin()) delete label.developer;          // 0.36.0: the Developer page is for administrators
  const every = viewNow() === 'everyday';
  const used = new Set();
  const groups = NAV_GROUPS.map(g => [g[0], g[1].filter(k => label[k] && used.add(k) && (!every || EVERYDAY.has(k)) && (!BEHIND.has(k) || S.screen === k))]);
  const rest = Object.keys(label).filter(k => !used.has(k) && !every);
  if (rest.length) groups.push(['More', rest]);
  const sw = '<div class="viewswitch" role="group" aria-label="View"><button data-v="everyday" class="' + (every ? 'on' : '') + '" title="The day-to-day screens only">Everyday</button>' +
    '<button data-v="full" class="' + (every ? '' : 'on') + '" title="Every screen, including the planning and expert tools">Full</button></div>';
  const add = isAdmin() && typeof openAdd === 'function' ? '<button class="navadd" title="Add a bill, rent, a tenancy, a value, a mortgage or a property, step by step">+ Add</button>' : '';
  const shown = groups.filter(g => g[1].length);
  const here = (shown.find(g => g[1].includes(S.screen || 'home')) || shown[0] || [''])[0];
  const sec = SECTIONS.find(x => x[0] === here);
  // in a section: its screens, always open, under its name. Home and Settings fold away below (the four sections
  // are on the bar across the top). On Home or Settings: that area open, the other folded.
  const main = shown.filter(g => g[0] === here);
  const fold = shown.filter(g => g[0] !== here && !SECTIONS.some(x => x[0] === g[0]));
  const open = fold.some(g => g[0] === NAV_OPEN) ? NAV_OPEN : '';
  const item = k => '<a data-s="' + k + '" class="' + (S.screen === k ? 'on' : '') + '"><span class="ico">' + (NAV_ICON[k] || '•') + '</span><span class="lbl">' + esc(label[k]) +
    '</span><span class="count" id="cnt-' + k + '" hidden></span></a>';
  return sw + add +
    main.map(g => '<div class="navarea open here navsection"><div class="navgroup navsechead">' + esc(g[0]) + '</div>' +
      (sec ? '<div class="navsecwhat">' + esc(sec[3]) + '</div>' : '') + '<div class="navitems">' + g[1].map(item).join('') + '</div></div>').join('') +
    '<div class="navsep"></div>' +
    fold.map(g => '<div class="navarea' + (g[0] === open ? ' open' : '') + '">' +
      '<button class="navgroup navtoggle" data-area="' + esc(g[0]) + '" aria-expanded="' + (g[0] === open) + '"><span>' + esc(g[0]) + '</span><span class="chev">›</span></button>' +
      '<div class="navitems">' + g[1].map(item).join('') + '</div></div>').join('');
};

/* 0.56.0: the bar across the top: Home and the four sections, each in its own colour. The page takes the colour of
   the section you are in. Called by render() in 01-core.js. */
function sectionBar() {
  const page = document.querySelector('.page');
  if (!page || document.getElementById('secBar')) return;
  const scr = S.screen || 'home', sec = sectionOf(scr);
  document.body.dataset.section = sec ? sec[1] : (areaOf(scr) === 'Settings' ? 'settings' : 'home');
  if (sec) SEC_LAST[sec[1]] = scr;
  const every = viewNow() === 'everyday';
  const first = s => {
    const a = AREAS.find(x => x[0] === s[0])[1].filter(k => SCREEN_FN[k] && (!every || EVERYDAY.has(k)));
    return SEC_LAST[s[1]] && a.includes(SEC_LAST[s[1]]) ? SEC_LAST[s[1]] : a.includes(s[2]) ? s[2] : a[0];
  };
  const bar = document.createElement('nav');
  bar.id = 'secBar'; bar.className = 'secbar noprint'; bar.setAttribute('aria-label', 'Sections');
  bar.innerHTML = '<a data-sec-go="home" class="sechome' + (!sec && areaOf(scr) === 'Home' ? ' on' : '') + '" title="Home: everything at a glance">' + (NAV_ICON.home || '') + '<span>Home</span></a>' +
    SECTIONS.map(s => {
      const go = first(s);
      return go ? '<a data-sec-go="' + go + '" data-sec="' + s[1] + '" class="sec-' + s[1] + (sec && sec[1] === s[1] ? ' on' : '') + '" title="' + esc(s[3]) + '"><span class="secdot"></span><span>' + esc(s[0]) + '</span></a>' : '';
    }).join('');
  page.insertBefore(bar, page.firstChild);
  $$('[data-sec-go]', bar).forEach(a => { a.onclick = () => { NAV_OPEN = null; S.screen = a.dataset.secGo; if (typeof P !== 'undefined' && S.screen === 'properties') P.prop = null; render(); }; });
}
let NAV_OPEN = null;
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('.navtoggle');
  if (t) {                                   // open or close a section without leaving the page you are on
    const area = t.closest('.navarea'), was = area.classList.contains('open');
    $$('.navarea').forEach(a => { const tg = a.querySelector('.navtoggle'); if (!tg) return; a.classList.remove('open'); tg.setAttribute('aria-expanded', 'false'); });   // 0.56.0: the section's own menu stays open
    if (!was) { area.classList.add('open'); t.setAttribute('aria-expanded', 'true'); }
    NAV_OPEN = was ? '' : t.dataset.area;
    return;
  }
  if (e.target.closest && e.target.closest('.nav a[data-s]')) NAV_OPEN = null;   // going to a screen: its section stays open
  const b = e.target.closest && e.target.closest('.viewswitch button');
  if (b) setView(b.dataset.v);
  if (e.target.closest && e.target.closest('.navadd')) openAdd();
});

/* help beside technical words: a small (i) that explains the term in plain English on hover or tap */
const GLOSSARY = [
  [/\bSA105\b/, 'SA105 is the property pages of the Self Assessment tax return. The box numbers here match that form.'],
  [/\bSA100\b|Self Assessment/i, 'Self Assessment is the yearly tax return to HMRC. It is due online by 31 January after the tax year ends (5 April).'],
  [/finance cost/i, 'Mortgage interest relief: mortgage interest is not taken off the rent. Instead you get 20% of it off your tax bill (the "finance cost reduction").'],
  [/payments? on account/i, 'Advance payments towards next year\'s tax, due 31 January and 31 July, each half of this year\'s bill. Only needed when the bill is over £1,000.'],
  [/\bEnacted\b/, 'Enacted: set by law, for example a tax rate.'],
  [/\bAssumed\b/, 'Assumed: a figure the program has guessed or you have typed as a guess. Replace it with the real figure when you have it.'],
  [/\bEstimated\b/, 'Estimated: worked out from other figures (for example a value from house price data), not a confirmed figure.'],
  [/\bKnown\b/, 'Known: a real figure taken from your records or a document.'],
  [/\bLTV\b|loan to value|borrowed \(/i, 'Loan to value: how much is owed as a share of what the property is worth. Lower is safer and usually gets cheaper rates.'],
  [/\bERC\b|early repayment/i, 'Early repayment charge: a fee the lender charges if you pay off or move the mortgage during the fixed-rate period.'],
  [/\bSVR\b|standard variable/i, 'Standard variable rate: the lender\'s rate after a fixed deal ends, usually much higher. Most people remortgage before it starts.'],
  [/stress test|interest cover/i, 'The lender\'s test for buy-to-let: the rent must be a set amount above the mortgage interest at a higher test rate (often 125% or 145%).'],
  [/capital gains|\bCGT\b/i, 'Capital Gains Tax: tax on the profit when you sell a property that is not your home. Report and pay it within 60 days of completion.'],
  [/residence relief|\bPRR\b/i, 'Private residence relief: no Capital Gains Tax for the years a property was your main home, plus its last 9 months.'],
  [/\bLBTT\b|\bLTT\b|\bSDLT\b|stamp duty/i, 'The tax on buying property: Stamp Duty Land Tax in England and Northern Ireland, LBTT in Scotland, LTT in Wales.'],
  [/\bP60\b/, 'P60: the end-of-year certificate from an employer showing pay and tax for the tax year.'],
  [/\bPAYE\b/, 'PAYE: tax taken from pay by the employer before you are paid.'],
  [/savings allowance|dividend allowance|personal allowance/i, 'An allowance is the amount you can have each year before tax is due on it.'],
  [/\bvoids?\b/i, 'Void: a period when the property is empty and earns no rent.'],
  [/\byield\b/i, 'Yield: the year\'s rent as a share of the property\'s value or price.'],
  [/capital spend|improvements?/i, 'Improvements (capital spend): work that makes the property better than it was, such as an extension. Not taken off the rent for income tax, but taken off the gain when you sell.'],
  [/student loan/i, 'Student loan: Self Assessment adds repayments on unearned income such as rental profit once it is over £2,000 a year.'],
  [/basic rate|higher rate|tax band/i, 'Income tax bands: 20% basic rate, 40% higher rate, 45% additional rate, depending on your total income.'],
];
const _HELP_SEL = 'h1, h2, h3, th, label, .facts div span, dt, .kv b, .tabs a, .checkcard .t';
function addHelp(root) {
  (root || document).querySelectorAll(_HELP_SEL).forEach(el => {
    if (el.dataset.helped) return;
    el.dataset.helped = '1';
    const text = el.textContent || '';
    const hit = GLOSSARY.find(g => g[0].test(text));
    if (!hit) return;
    const s = document.createElement('span');
    s.className = 'help'; s.tabIndex = 0; s.setAttribute('role', 'note'); s.dataset.tip = hit[1]; s.setAttribute('aria-label', hit[1]); s.textContent = 'i';
    s.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); s.focus(); });
    const inp = el.tagName === 'LABEL' && el.querySelector('input, select, textarea');
    if (inp) el.insertBefore(s, inp); else el.appendChild(s);
  });
}
let _helpTimer = null;
new MutationObserver(() => { clearTimeout(_helpTimer); _helpTimer = setTimeout(() => addHelp(document.getElementById('app')), 120); })
  .observe(document.getElementById('app'), { childList: true, subtree: true });

start();
