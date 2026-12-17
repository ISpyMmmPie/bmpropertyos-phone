/* 0.43.0: How it looks. Three looks (Standard, Dark, High contrast) and larger text, kept for each person on this PC.
   The look is a class on the page (dark, hc, bigtext); app.css swaps the named colours for it. The sign-in screen
   uses the look of whoever signed in last on this PC. Nothing is stored on the server and no figures change. */
const LOOKS = [
  ['standard', 'Standard', 'The usual light screens.', ['#14324a', '#f4f7f9', '#2a8a82', '#e0973a']],
  ['dark', 'Dark', 'Light writing on dark screens, easier on the eyes in the evening.', ['#10283a', '#16232d', '#2f9488', '#e6a24c']],
  ['hc', 'High contrast', 'Black writing, stronger lines and underlined links.', ['#000000', '#ffffff', '#005a55', '#8f5200']],
];
function lookGet() {
  const u = S.state && S.state.user;
  let v = null;
  try { v = JSON.parse(localStorage.getItem(u ? 'bmpos.look.' + u : 'bmpos.look.last') || 'null'); } catch (e) { v = null; }
  v = Object.assign({ theme: 'standard', size: 'normal' }, v || {});
  if (!LOOKS.some(l => l[0] === v.theme)) v.theme = 'standard';
  return v;
}
function lookApply(v) {
  v = v || lookGet();
  const h = document.documentElement;
  h.classList.toggle('dark', v.theme === 'dark');
  h.classList.toggle('hc', v.theme === 'hc');
  h.classList.toggle('bigtext', v.size === 'large');
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', v.theme === 'hc' ? '#000000' : '#14324a');
}
function lookSave(v) {
  const u = S.state && S.state.user;
  try {
    if (u) localStorage.setItem('bmpos.look.' + u, JSON.stringify(v));
    localStorage.setItem('bmpos.look.last', JSON.stringify(v));
  } catch (e) { /* the look still changes for now */ }
  lookApply(v);
}
const renderBeforeLook = render;
render = async function () { lookApply(); return renderBeforeLook.apply(this, arguments); };
lookApply();

(function () {
  const settings = SCREEN_FN.settings;
  if (!settings) return;
  SCREEN_FN.settings = async main => {
    await settings(main);
    const c = document.createElement('div');
    c.className = 'card';
    c.id = 'lookCard';
    const draw = () => {
      const v = lookGet();
      c.innerHTML = '<h3>How it looks</h3><p class="small muted">Changes straight away. Kept for each person on this PC, so a second user can choose their own.</p>' +
        '<div class="looks">' + LOOKS.map(l => '<button class="lookbtn' + (v.theme === l[0] ? ' on' : '') + '" data-look="' + l[0] + '" title="' + esc(l[2]) + '">' +
          '<span class="lookprev"><i style="background:' + l[3][0] + '"></i><b style="background:' + l[3][1] + '"><span style="background:' + l[3][2] + ';width:70%"></span>' +
          '<span style="background:' + l[3][3] + ';width:45%"></span><span style="background:' + l[3][2] + ';width:85%;opacity:.5"></span></b></span>' +
          '<span>' + esc(l[1]) + '</span><span class="small muted" style="font-weight:400">' + esc(l[2]) + '</span></button>').join('') + '</div>' +
        '<div class="row"><span>Text size</span>' +
        '<button data-size="normal" class="chip' + (v.size !== 'large' ? ' on' : '') + '">Normal</button>' +
        '<button data-size="large" class="chip' + (v.size === 'large' ? ' on' : '') + '">Larger</button></div>';
      $$('[data-look]', c).forEach(b => { b.onclick = () => { lookSave(Object.assign(lookGet(), { theme: b.dataset.look })); draw(); toast('The look is now ' + LOOKS.find(l => l[0] === b.dataset.look)[1] + '.'); }; });
      $$('[data-size]', c).forEach(b => { b.onclick = () => { lookSave(Object.assign(lookGet(), { size: b.dataset.size })); draw(); }; });
    };
    draw();
    const tours = $('#tourSet', main);
    const before = tours && tours.closest('.card');
    if (before) main.insertBefore(c, before); else main.appendChild(c);
  };
})();
