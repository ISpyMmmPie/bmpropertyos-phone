/* 0.32.0: the Add guides. One "+ Add" button (top of the menu, and on Home) opens a short step-by-step guide for an
   owner, a property, a tenancy, a mortgage, money in or out, or a property value. Each step asks only what the
   program cannot work out; what it can is filled in (and says where it came from), and optional fields sit behind
   "More details". Nothing is saved until the last step, where everything is shown together first.
   The server side is bmpos/guided.py; it saves each piece exactly as the old forms do. */
const GD = { k: null };
const gdToday = () => new Date().toISOString().slice(0, 10);
const gdProps = () => (GD.k.properties || []).map(p => [p.id, p.name]);
const gdProp = id => (GD.k.properties || []).find(p => String(p.id) === String(id)) || null;
const gdDefaultProp = () => {
  const cur = typeof P !== 'undefined' && P && P.prop ? P.prop : null;
  if (cur && gdProp(cur)) return String(cur);
  return GD.k.properties.length === 1 ? String(GD.k.properties[0].id) : '';
};
const gdMoney = v => v === '' || v == null ? '' : '£' + Number(String(v).replace(/[£,\s]/g, '')).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const GUIDE_LIST = [
  ['money', 'Money in or out', 'A bill you paid, rent received, or any other payment'],
  ['tenancy', 'A tenancy', 'New tenants, or a renewal'],
  ['valuation', 'What a property is worth', 'A new value from an agent, a website or your own estimate'],
  ['mortgage', 'A mortgage', 'A loan secured on one of the properties'],
  ['property', 'A property', 'A new property, with its owners, value, mortgage and tenants in one go'],
  ['people', 'An owner', 'Someone who owns a share of the properties'],
];

/* ---------- the guides: steps of fields. A field: {name, label, type, opts, help, more, need, show(a), money} */
function guideSteps(kind, a) {
  const k = GD.k, L = k.lists;
  const tenancyFields = pre => [
    { name: pre + 'tenants', label: 'Tenants\' names', need: true },
    { name: pre + 'start', label: 'Tenancy starts', type: 'date', need: true },
    { name: pre + 'rent_p', label: 'Rent £', money: true, need: true },
    { name: pre + 'freq', label: 'Paid', type: 'select', opts: L.freqs },
    { name: pre + 'due_day', label: 'Due on day of the month', help: 'Filled in from the start date.' },
    { name: pre + 'end', label: 'Fixed term ends (if there is one)', type: 'date', more: true },
  ];
  const depositFields = pre => [
    { name: pre + 'deposit_p', label: 'Deposit £ (leave empty if none)', money: true, hint: 'cap' },
    { name: pre + 'deposit_held', label: 'Deposit held by', type: 'select', opts: L.held.map(x => [x, x || 'Choose…']) },
    { name: pre + 'scheme', label: 'Protected with', type: 'select', opts: L.schemes.map(x => [x, x || 'Choose…']) },
    { name: pre + 'scheme_ref', label: 'Protection reference', more: true, help: 'Not needed if the letting agent holds it in their own scheme account.' },
  ];
  const mortgageFields = pre => [
    { name: pre + 'lender', label: 'Lender', need: true, list: k.lenders },
    { name: pre + 'kind', label: 'Type', type: 'select', opts: L.loan_kinds },
    { name: pre + 'balance_p', label: 'Balance owed £', money: true },
    { name: pre + 'balance_date', label: 'Balance on', type: 'date' },
    { name: pre + 'rate_pct', label: 'Interest rate %' },
    { name: pre + 'fixed_until', label: 'Fixed rate ends (if fixed)', type: 'date' },
    { name: pre + 'payment_p', label: 'Monthly payment £', money: true },
    { name: pre + 'term_end', label: 'Term ends (last payment)', type: 'date', help: 'On the offer or the annual statement. Not the same as the end of the fixed rate.' },
    { name: pre + 'revert_rate_pct', label: 'Lender\'s standard rate after the deal %', more: true },
    { name: pre + 'payment_day', label: 'Paid on day of the month', more: true },
    { name: pre + 'account_ref', label: 'Account or sub-account (last 4 digits are enough)', more: true },
    { name: pre + 'product', label: 'Product name', more: true },
    { name: pre + 'start_date', label: 'Taken out on', type: 'date', more: true },
    { name: pre + 'original_p', label: 'Amount first borrowed £', money: true, more: true },
    { name: pre + 'purpose', label: 'Loan is for', type: 'select', opts: L.purposes.map(x => [x, x || 'Choose…']), more: true },
  ];
  const propField = { name: 'property_id', label: 'Property', type: 'select', opts: [['', 'Choose…']].concat(gdProps()), need: true };
  if (kind === 'people') return [
    { title: 'Who owns the properties?', help: 'Type each owner\'s name. You can add more later.', fields: [
      { name: 'name1', label: 'Owner', need: true }, { name: 'name2', label: 'Another owner (optional)' }, { name: 'name3', label: 'Another owner (optional)', more: true },
      { name: 'nation', label: 'Where they pay tax', type: 'select', opts: L.nations }] }];
  if (kind === 'property') return [
    { title: 'Where is it?', fields: [
      { name: 'address', label: 'Address (first line and town)', need: true },
      { name: 'postcode', label: 'Postcode', hint: 'nation' },
      { name: 'nation', label: 'Nation', type: 'select', opts: L.nations, help: 'Filled in from the postcode where it can be. It decides which stamp duty and deposit rules apply.' },
      { name: 'ref', label: 'Short name (for example "Flat 2")', more: true },
      { name: 'ptype', label: 'Type', type: 'select', opts: L.ptypes.map(x => [x, x || 'Choose…']), more: true }] },
    { title: 'Buying it', help: 'Needed for Capital Gains Tax when it is sold. Leave empty if you do not have them to hand.', fields: [
      { name: 'bought', label: 'Completion date', type: 'date' },
      { name: 'price_p', label: 'Price paid £', money: true },
      { name: 'buy_costs_p', label: 'Buying costs £ (stamp duty, solicitor, survey)', money: true, more: true }] },
    { title: 'Who owns it?', help: 'Filled in with the split on your other properties. The shares must add up to 100.', skip: () => k.owners.length < 2,
      fields: k.owners.map(o => ({ name: 'share_' + o.id, label: o.name + ' %', value: k.split[String(o.id)] || '' })) },
    { title: 'What is it worth now?', help: 'Your best idea is fine: you can update it any time on Property values. Leave empty to add later.', fields: [
      { name: 'value_p', label: 'Value £', money: true },
      { name: 'value_source', label: 'Where the figure comes from', type: 'select', opts: L.val_sources, value: 'Own estimate' }] },
    { title: 'Is there a mortgage on it?', fields: [
      { name: 'has_mortgage', label: 'Mortgage', type: 'select', opts: [['no', 'No'], ['yes', 'Yes']] }].concat(
      mortgageFields('m_').map(f => Object.assign(f, { show: a => a.has_mortgage === 'yes', need: f.need && a.has_mortgage === 'yes' }))) },
    { title: 'Is it let?', fields: [
      { name: 'status', label: 'It is', type: 'select', opts: L.statuses.filter(s => s !== 'Sold'), value: 'Let' }].concat(
      tenancyFields('t_').concat(depositFields('t_')).map(f => Object.assign(f, { show: a => a.status === 'Let', need: f.need && a.status === 'Let' }))) },
  ];
  if (kind === 'tenancy') return [
    { title: 'Which property, and who?', fields: [propField].concat(tenancyFields('')) },
    { title: 'The deposit', fields: depositFields('') },
  ];
  if (kind === 'mortgage') return [
    { title: 'The mortgage', help: 'From the latest statement or the offer.', fields: [propField].concat(mortgageFields('')) }];
  if (kind === 'valuation') return [
    { title: 'What a property is worth', fields: [propField,
      { name: 'value_p', label: 'Value £', money: true, need: true },
      { name: 'valued_on', label: 'Valued on', type: 'date', value: gdToday() },
      { name: 'source', label: 'Where the figure comes from', type: 'select', opts: L.val_sources, value: 'Own estimate' },
      { name: 'method', label: 'How it was worked out', more: true }] }];
  if (kind === 'money') return [
    { title: 'Money in or out?', fields: [
      { name: 'way', label: 'This is', type: 'select', opts: [['out', 'Money out: a bill or cost I paid'], ['in', 'Money in: rent or other income']] },
      { name: 'payee', label: 'Paid to / received from', list: k.payees, hint: 'payee', help: 'Type the supplier or payer: if you have recorded them before, the rest is filled in from last time.' },
      propField,
      { name: 'date', label: 'Date paid', type: 'date', value: gdToday(), need: true },
      { name: 'amount_p', label: 'Amount £', money: true, need: true },
      { name: 'cat', label: 'What it was for', type: 'select', need: true, opts: () => [['', 'Choose…']].concat(k.categories.filter(c => c.kind === (a.way || 'out')).map(c => [c.code, c.label])) },
      { name: 'description', label: 'Description', more: true },
      { name: 'tenancy_id', label: 'Tenancy', type: 'select', more: true, opts: () => { const p = gdProp(a.property_id); return [['', '']].concat(p && p.tenancy ? [[p.tenancy.id, p.tenancy.tenants]] : []); } },
      { name: 'mortgage_id', label: 'Mortgage', type: 'select', more: true, opts: () => { const p = gdProp(a.property_id); return [['', '']].concat(p ? p.mortgages.map(m => [m.id, m.name]) : []); } }] }];
  return [];
}

/* fill in what can be worked out, after a field changes */
async function guideFill(kind, a, name, notes) {
  const pre = (name.match(/^(t_|m_)/) || [''])[0];
  const base = name.slice(pre.length);
  if (name === 'postcode' && a.postcode) {
    const r = await api('GET', 'guide?postcode=' + encodeURIComponent(a.postcode));
    if (r.nation) { a.nation = r.nation; notes.nation = 'Filled in from the postcode (' + r.nation + '). Change it if that is wrong.'; }
    else notes.nation = 'This postcode area crosses a border, or is not a full postcode: choose the nation.';
  }
  if (name === 'property_id' && kind === 'tenancy') {
    const p = gdProp(a.property_id);
    if (p && p.last_rent && !a.rent_p) { a.rent_p = p.last_rent; a.freq = p.last_freq || a.freq; notes.rent_p = 'Filled in from the last tenancy at this property.'; }
    if (p && p.last_held && !a.deposit_held) a.deposit_held = p.last_held;
    if (p && p.last_scheme && !a.scheme) a.scheme = p.last_scheme;
  }
  if (base === 'balance_p' && a[name] && !a[pre + 'balance_date']) a[pre + 'balance_date'] = gdToday();
  if (base === 'start' && a[name] && !a[pre + 'due_day']) a[pre + 'due_day'] = String(+a[name].slice(8, 10));
  if (base === 'rent_p' || base === 'freq' || (name === 'property_id' && kind === 'tenancy') || name === 'nation') {
    const rent = a[pre + 'rent_p'];
    if (rent) {
      const nation = kind === 'property' ? a.nation : (gdProp(a.property_id) || {}).nation;
      const r = await api('GET', 'guide?rent=' + encodeURIComponent(rent) + '&freq=' + encodeURIComponent(a[pre + 'freq'] || 'Monthly') + '&nation=' + encodeURIComponent(nation || ''));
      notes[pre + 'deposit_p'] = r.cap ? r.rule + ': up to £' + Number(r.cap).toLocaleString('en-GB', { minimumFractionDigits: 2 }) + '.' : r.rule;
    }
  }
  if (name === 'payee' && a.payee) {
    const r = await api('GET', 'guide?payee=' + encodeURIComponent(a.payee));
    if (r.last) {
      const c = GD.k.categories.find(x => x.code === r.last.cat);
      if (c) { a.way = c.kind; a.cat = c.code; }
      if (r.last.property_id) a.property_id = String(r.last.property_id);
      if (r.last.tenancy_id) a.tenancy_id = String(r.last.tenancy_id);
      if (r.last.mortgage_id) a.mortgage_id = String(r.last.mortgage_id);
      if (!a.amount_p) a.amount_p = r.last.amount;
      if (r.last.varied) notes.payee = 'Recorded ' + r.last.times + ' times under different kinds of payment (' + r.last.kinds.slice(0, 4).map(x => x.label.replace(/ \(.*\)$/, '') + ' ' + x.times).join(', ') + '): choose what this one is for.';
      else notes.payee = 'Filled in from last time (recorded ' + r.last.times + (r.last.times === 1 ? ' time' : ' times') + ', latest ' + ukDate(r.last.date) + '): ' + (c ? c.label : '') + '. Change anything that is different.';
    } else notes.payee = 'Not recorded before: choose what it was for, and next time it will be filled in.';
  }
  if (name === 'way') { const c = GD.k.categories.find(x => x.code === a.cat); if (c && c.kind !== a.way) a.cat = ''; if (a.way === 'in' && !a.cat) a.cat = 'rent'; }
  if (name === 'cat' && a.cat === 'rent' && !a.tenancy_id) { const p = gdProp(a.property_id); if (p && p.tenancy) a.tenancy_id = String(p.tenancy.id); }
}

function guideField(f, a, note) {
  const v = a[f.name] == null ? (f.value == null ? '' : f.value) : a[f.name];
  const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
  const lab = '<span>' + esc(f.label) + (f.need ? ' <b class="req" title="Needed">*</b>' : '') + '</span>';
  let input;
  if (f.type === 'select') input = '<select name="' + esc(f.name) + '">' + opts.map(o => { const ov = Array.isArray(o) ? o[0] : o, ol = Array.isArray(o) ? o[1] : o;
    return '<option value="' + esc(ov) + '"' + (String(ov) === String(v) ? ' selected' : '') + '>' + esc(ol) + '</option>'; }).join('') + '</select>';
  else input = '<input name="' + esc(f.name) + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' + (f.money ? ' inputmode="decimal"' : '') +
    (f.list ? ' list="dl-' + esc(f.name) + '"' : '') + ' autocomplete="off">' +
    (f.list ? '<datalist id="dl-' + esc(f.name) + '">' + f.list.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' : '');
  return '<label class="gfield' + (f.more ? ' more' : '') + '">' + lab + input + (note ? '<span class="gnote">' + esc(note) + '</span>' : '') +
    (f.help ? '<span class="muted small">' + esc(f.help) + '</span>' : '') + '</label>';
}

function guideSummary(kind, a) {
  const steps = guideSteps(kind, a).filter(s => !(s.skip && s.skip()));
  const rows = [];
  steps.forEach(s => s.fields.forEach(f => {
    if (f.show && !f.show(a)) return;
    let v = a[f.name] == null ? f.value : a[f.name];
    if (v === '' || v == null) return;
    const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
    if (f.type === 'select' && opts) { const o = opts.find(o => String(Array.isArray(o) ? o[0] : o) === String(v)); if (o) v = Array.isArray(o) ? o[1] : o; }
    if (f.type === 'date') v = ukDate(v);
    if (f.money) v = gdMoney(v);
    rows.push([s.title, f.label.replace(/ £.*$| £$/, '').replace(/ \(.*\)$/, ''), v]);
  }));
  let last = '';
  return '<table class="gsum">' + rows.map(r => { const h = r[0] !== last ? '<tr><th colspan="2">' + esc(r[0]) + '</th></tr>' : ''; last = r[0];
    return h + '<tr><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>'; }).join('') + '</table>';
}

function guideAnswers(kind, a) {
  const pick = (pre, keys) => { const o = {}; keys.forEach(x => { if (a[pre + x] != null && a[pre + x] !== '') o[x] = a[pre + x]; }); return o; };
  const T = ['tenants', 'start', 'end', 'rent_p', 'freq', 'due_day', 'deposit_p', 'scheme', 'scheme_ref', 'deposit_held'];
  const M = ['lender', 'kind', 'balance_p', 'balance_date', 'rate_pct', 'fixed_until', 'payment_p', 'term_end', 'revert_rate_pct', 'payment_day', 'account_ref', 'product', 'start_date', 'original_p', 'purpose'];
  if (kind === 'people') return { names: [a.name1, a.name2, a.name3].filter(Boolean), nation: a.nation || 'England' };
  if (kind === 'property') {
    const out = pick('', ['address', 'postcode', 'nation', 'ref', 'ptype', 'bought', 'price_p', 'buy_costs_p', 'value_p', 'value_source', 'status']);
    if (GD.k.owners.length >= 2) { out.shares = {}; GD.k.owners.forEach(o => { out.shares[o.id] = a['share_' + o.id] != null ? a['share_' + o.id] : (GD.k.split[String(o.id)] || ''); }); }
    else if (GD.k.owners.length === 1) out.shares = { [GD.k.owners[0].id]: '100' };
    if (a.value_p) out.valued_on = gdToday();
    if (a.has_mortgage === 'yes') out.mortgage = pick('m_', M);
    if ((a.status || 'Let') === 'Let' && a.t_tenants) out.tenancy = pick('t_', T);
    return out;
  }
  if (kind === 'tenancy') return Object.assign({ property_id: a.property_id }, pick('', T));
  if (kind === 'mortgage') return Object.assign({ property_id: a.property_id }, pick('', M));
  if (kind === 'valuation') return pick('', ['property_id', 'value_p', 'valued_on', 'source', 'method']);
  if (kind === 'money') return pick('', ['date', 'property_id', 'tenancy_id', 'cat', 'amount_p', 'description', 'payee', 'mortgage_id']);
}

async function runGuide(kind, preset) {
  GD.k = await api('GET', 'guide');
  if (kind !== 'people' && !GD.k.owners.length) { toast('First, who owns the properties?'); kind = 'people'; }
  if (['tenancy', 'mortgage', 'valuation', 'money'].includes(kind) && !GD.k.properties.length) { toast('First, add a property.'); kind = 'property'; }
  const a = Object.assign({}, preset || {});
  if (!a.property_id) a.property_id = gdDefaultProp();
  const title = (GUIDE_LIST.find(g => g[0] === kind) || [0, 'Add'])[1];
  let step = 0, more = false;
  const notes = {};
  if (kind === 'tenancy' && a.property_id) { try { await guideFill(kind, a, 'property_id', notes); } catch (e) { /* only a suggestion */ } }
  const m = $('#modal');
  const steps = () => guideSteps(kind, a).filter(s => !(s.skip && s.skip()));
  const collect = () => $$('[name]', m).forEach(el => { a[el.name] = el.value; });
  const draw = () => {
    const ss = steps(), last = step >= ss.length;
    const s = ss[step];
    if (!last) s.fields.forEach(f => { if (a[f.name] == null && f.value != null) a[f.name] = f.value; });
    const fields = last ? [] : s.fields.filter(f => !f.show || f.show(a));
    const hasMore = fields.some(f => f.more);
    m.innerHTML = '<div class="card form guide" role="dialog" aria-modal="true"><div class="gsteps">' +
      ss.concat([{ title: 'Check and save' }]).map((x, i) => '<span class="' + (i < step ? 'done' : i === step ? 'on' : '') + '" title="' + esc(x.title) + '"></span>').join('') +
      '<em>' + esc(title) + ' · step ' + (step + 1) + ' of ' + (ss.length + 1) + '</em></div><h2>' + esc(last ? 'Check and save' : s.title) + '</h2>' +
      (last ? '<p>Nothing is saved until you press Save. Each part can be put back from History of changes.</p>' + guideSummary(kind, a) +
        '<label class="gfield"><span>Note for History (optional)</span><input name="_reason" placeholder="For example: from the completion statement"></label>'
        : (s.help ? '<p class="muted">' + esc(s.help) + '</p>' : '') + '<div class="gfields' + (more ? ' showmore' : '') + '">' + fields.map(f => guideField(f, a, notes[f.name])).join('') + '</div>' +
          (hasMore ? '<p><a class="gmore">' + (more ? 'Fewer details' : 'More details') + '</a></p>' : '')) +
      '<p class="muted" id="gMsg"></p><div class="row">' + (step ? '<button id="gBack">Back</button>' : '') +
      '<button class="primary" id="gNext">' + (last ? 'Save' : 'Next') + '</button><button id="gNo">Cancel</button></div></div>';
    m.hidden = false;
    const first = $('input, select', m); if (first && !last) first.focus();
    $$('[name]', m).forEach(el => { el.onchange = async () => { collect(); try { await guideFill(kind, a, el.name, notes); } catch (e) { /* a suggestion is never needed */ } draw(); }; });
    if ($('.gmore', m)) $('.gmore', m).onclick = () => { collect(); more = !more; draw(); };
    $('#gNo').onclick = () => { m.hidden = true; m.innerHTML = ''; };
    if ($('#gBack', m)) $('#gBack').onclick = () => { collect(); step--; draw(); };
    $('#gNext').onclick = async () => {
      collect();
      if (!last) {
        const miss = fields.find(f => f.need && !String(a[f.name] == null ? '' : a[f.name]).trim());
        if (miss) { $('#gMsg').textContent = miss.label.replace(/ £$/, '') + ' is needed.'; return; }
        if (kind === 'property' && s.title === 'Who owns it?') {
          const tot = GD.k.owners.reduce((t, o) => t + (+a['share_' + o.id] || 0), 0);
          if (Math.abs(tot - 100) > 0.001) { $('#gMsg').textContent = 'The shares add up to ' + tot + ', not 100.'; return; }
        }
        step++; more = false; draw(); return;
      }
      $('#gNext').disabled = true;
      try {
        const r = await api('POST', 'guide', { guide: kind, answers: guideAnswers(kind, a), reason: a._reason || '' });
        m.hidden = true; m.innerHTML = '';
        const n = Object.values(r.saved).reduce((t, v) => t + v.length, 0);
        toast('Saved: ' + n + ' record' + (n === 1 ? '' : 's') + '. You can put ' + (n === 1 ? 'it' : 'them') + ' back from History of changes.');
        render();
        if (kind === 'people' && !GD.k.properties.length) runGuide('property');
      } catch (x) { $('#gNext').disabled = false; $('#gMsg').textContent = x.message; }
    };
    m.onkeydown = e => { if (e.key === 'Escape') { m.hidden = true; m.innerHTML = ''; } };
  };
  draw();
}

async function openAdd() {
  if (!isAdmin()) return toast('Only an administrator can add records.', true);
  const k = await api('GET', 'guide');
  const m = $('#modal');
  const first = !k.owners.length || !k.properties.length;
  m.innerHTML = '<div class="card form guide" role="dialog" aria-modal="true"><h2>What would you like to add?</h2>' +
    (first ? '<p class="gnote">' + (!k.owners.length ? 'Start with the owners, then the first property: the guide takes you through both.' : 'Next, add your first property.') + '</p>' : '') +
    '<div class="gchoose">' + GUIDE_LIST.map(g => '<button data-g="' + g[0] + '"><b>' + esc(g[1]) + '</b><span>' + esc(g[2]) + '</span></button>').join('') + '</div>' +
    '<div class="row"><button id="gNo">Cancel</button></div></div>';
  m.hidden = false;
  $('#gNo').onclick = () => { m.hidden = true; m.innerHTML = ''; };
  $$('[data-g]', m).forEach(b => { b.onclick = () => runGuide(b.dataset.g); });
  m.onkeydown = e => { if (e.key === 'Escape') { m.hidden = true; m.innerHTML = ''; } };
}

/* an Add button on Home as well as in the menu */
(function () {
  const home = SCREEN_FN.home;
  SCREEN_FN.home = async main => {
    await home(main);
    if (!isAdmin()) return;
    const hero = $('.hero', main);
    if (hero && !$('.homeadd', hero)) {
      const b = document.createElement('button');
      b.className = 'primary homeadd'; b.textContent = '+ Add'; b.title = 'Add a bill, rent, a tenancy, a value, a mortgage or a property, step by step';
      b.onclick = openAdd;
      (hero.lastElementChild || hero).appendChild(b);
    }
  };
})();
