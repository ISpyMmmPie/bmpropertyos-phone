/* 0.63.0: "What do you want to do?" on Home.
   Plain choices for someone who has the paperwork but not the bookkeeping words. Each opens the screen that
   deals with it and shows how much is already waiting there (GET start). */
const START = [
  ['inbox', 'I have a bill, receipt or letter', 'Drop it in. The program reads it, fills in the details and links it to the right bill, payment and supplier.', 'inbox'],
  ['reconcile', 'I have a bank statement', 'Bring in the statement and tick off each line. Lines that match a bill you already have are matched for you.', 'bank_todo'],
  ['money', 'Rent came in, or I paid for something', 'Answer a few simple questions and it is recorded in the right place for the tax return.', null],
  ['repairs', 'Something needs fixing at a property', 'Note the problem, who is fixing it and what it cost. Quotes and invoices link to it.', 'jobs_open'],
  ['household', 'How are we doing this month?', 'See every bill and payment for the house this month, and what is left to save.', 'household_todo'],
  ['taxyear', 'Get ready for the tax return', 'Step by step, with every box filled in from your records and the papers behind each figure.', null],
];

function startCardHtml(n) {
  const badge = k => k && n && n[k] ? '<em>' + n[k] + ' waiting</em>' : '';
  return '<div class="card startcard"><h2>What do you want to do?</h2><p class="sub">Pick what is in front of you. You do not need to know where it goes.</p><div class="startgrid">' +
    START.filter(s => SCREEN_FN[s[0]]).map(s => '<button class="startbtn" data-start="' + esc(s[0]) + '"><b>' + esc(s[1]) + '</b>' + badge(s[3]) +
      '<span>' + esc(s[2]) + '</span></button>').join('') + '</div></div>';
}

const homeBefore45 = SCREEN_FN.home;
SCREEN_FN.home = async main => {
  await homeBefore45(main);
  if (!isAdmin() || $('.startcard', main)) return;
  let n = null;
  try { n = await api('GET', 'start'); } catch (x) { n = null; }
  if (S.screen !== 'home' && SCREEN_FN[S.screen]) return;
  const div = document.createElement('div');
  div.innerHTML = startCardHtml(n);
  const card = div.firstChild;
  const hero = $('.hero', main);
  if (hero && hero.nextSibling) main.insertBefore(card, hero.nextSibling); else main.prepend(card);
  $$('[data-start]', card).forEach(b => {
    b.onclick = () => {
      const k = b.dataset.start;
      if (k === 'money' && typeof runGuide === 'function') return runGuide('money');
      S.screen = k; render();
    };
  });
};
