// Browser link: how he stands with the browsers at the top, setting one up in a list that ticks itself off, and below
// that the tabs, the sites and what was read today. All page strings go to text nodes. Never copy a capability into the DOM.
import { link, picture } from './browserlink-art.js';
import { ICONS } from '../icons.js';

const NAMES = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' };
const PERMISSION = { ask: 'Ask first', never: 'Never', always: 'Always here', once: 'This time' };
const STANDS = { connected: 'Connected', waiting: 'Waiting', attention: 'Needs a hand', off: 'Not set up', blocked: 'Not possible', missing: 'Not on this PC' };

export async function mount(el, { call, on, ui }) {
  const id = await call('enter'), { h, icon } = ui;
  const ask = (name, data) => call(name, { id, data });
  const heading = (label) => h('h2', {}, label);
  const tag = (cls, ...kids) => h('div', { class: 'bl-' + cls }, ...kids);
  const note = (s) => h('p', {}, s);
  const title = (s) => h('strong', {}, s);
  const row = (label, body, ...controls) => tag('row', tag('body', title(label), body && note(body)), ...controls);
  const button = (label, onclick, style = '') => h('button', { type: 'button', class: ('btn ' + style).trim(), onclick }, label);
  const field = (name, props = {}) => h('input', { type: 'text', autocomplete: 'off', spellcheck: false, placeholder: name, 'aria-label': name, ...props });
  const nameOf = (t) => t.origin.replace(/^https:\/\//, '');
  const select = (name, values) => h('select', { 'aria-label': name }, values.map(([value, label]) => h('option', { value: String(value) }, label)));
  const act = (s, op, args = {}, style = '') => button(s, () => perform({ op, ...args }), style);
  let state = await ask('view'), closed = false, turn = 0, sending = false, section = 'Tabs', drawn = '', shown = '';

  const top = tag('top'), browsers = tag('browsers'), stage = tag('stage'), status = h('div', { class: 'bl-feedback', role: 'status', 'aria-live': 'polite' });
  const nav = h('div', { class: 'seg', role: 'group', 'aria-label': 'Browser link sections' }), end = button('Stop', () => perform({ op: 'stop' }), 'bl-stop');
  const bar = tag('bar', nav, end);
  const query = field('Find a tab by its contents', { type: 'search', maxlength: 120 });
  const search = h('form', { class: 'bl-line', onsubmit: (e) => {
    e.preventDefault();
    if (query.value.trim()) perform({ op: 'find', query: query.value.trim() });
    else query.focus();
  } }, query, h('button', { type: 'submit', class: 'btn' }, 'Find tab'));
  const sections = ['Tabs', 'Site access', 'Today'].map((name) => h('button', { type: 'button', onclick: () => {
    if (name === 'Site access' && state.connected.length) perform({ op: 'grants' }, name);
    else { section = name; draw(); }
  } }, name));
  nav.append(...sections);
  el.classList.add('browserlink-page');
  el.append(ui.head('Browser link', 'I read and work in the tabs you already have open.'), top, status, browsers, bar, stage);

  // --- the top: how it stands, or the setting up ------------------------------------------------
  /** @param small stands over it while something is under way */
  const says = (what, text, small = '') => [h('h2', { class: 'bl-state', tabindex: '-1' }, small && h('span', { class: 'bl-eyebrow' }, small), small && ' ', h('span', {}, what)), text && note(text)];
  function hero() {
    const { state: how, title: what, text, button: b } = state.hero || { state: 'new', title: 'Let me work in your tabs', text: '', button: null };
    const main = b && act(b.label, b.op, b.browser ? { browser: b.browser } : {}, 'main');
    const guided = b && ['reload', 'resume'].includes(b.op) && act('Show me where', b.op, { browser: b.browser, how: 'guide' });
    const box = h('section', { class: 'bl-hero' }, tag('words', ...says(what, text), b && tag('acts', main, guided)), link(how));
    box.dataset.state = how;
    return box;
  }
  function question({ id: flow }, q) {
    return h('section', { class: 'bl-ask' }, ...says(q.title, 'This is all that happens:'),
      h('ol', { class: 'bl-plan' }, ...q.lines.map((l) => h('li', { class: l.done ? 'done' : '' }, h('span', {}, l.text, l.done && h('small', {}, ' Done already.'))))),
      tag('fine', note(q.note), q.where && note(q.where)),
      ui.acts({ away: act('Not now', 'later', {}, 'quiet'), other: act('Guide me', 'guide', { id: flow }), main: act('Do it for me', 'do', { id: flow }, 'main') }));
  }
  const DOING = { setup: (n) => 'Connecting ' + n, reload: (n) => 'Updating my extension in ' + n, remove: (n) => 'Taking me out of ' + n };
  function going(f) {
    const at = f.steps.findIndex((s) => s.state === 'now'), now = f.steps[at], mine = f.mode === 'do', stopped = f.phase === 'stopped', gone = f.kind === 'remove';
    const first = f.steps.find((s) => s.state !== 'done') || f.steps[0], step = now || first;
    const list = h('ol', { class: 'bl-steps' }, ...f.steps.map((s, i) => h('li', { class: s.state, 'aria-current': s.state === 'now' ? 'step' : null },
      h('span', { class: 'bl-mark', 'aria-hidden': 'true' }, s.state === 'done' ? icon(...ICONS.check) : String(i + 1)),
      h('div', {}, title(s.label), s.state === 'done' && h('span', { class: 'bl-far' }, ', done'),
        s.state === 'now' && !mine && note(s.hint),
        s.state === 'now' && !mine && ['page', 'folder'].includes(s.id) && !f.picking && act('Copy again', 'copy', {}, 'quiet')))));
    const what = stopped ? 'Paused' : mine ? 'I’m on it' : gone ? 'This one is yours' : now ? 'Your turn' : 'One moment';
    const text = f.why || (mine ? 'Leave the mouse for a moment. If you take it, I’ll show you the rest.' : gone ? 'I’ve taken my link out of Windows. Only you can remove an extension.' : 'I watch the page, and tick each step off when it’s done.');
    const acts = stopped ? { away: act('Close', 'later', {}, 'quiet'), other: !gone && act('Guide me', 'guide', { id: f.id }), main: act(gone ? 'Show me again' : 'Go on', gone ? 'guide' : 'do', { id: f.id }, 'main') } :
      { away: button('Stop', () => perform({ op: 'stop' }), 'quiet bl-halt'), other: mine ? act('Show me instead', 'guide', { id: f.id }) : !gone && f.steps.some((s) => s.state !== 'done') && act('Do the rest for me', 'do', { id: f.id }) };
    return h('section', { class: 'bl-flow' + (mine && !stopped ? ' mine' : '') }, ...says(what, text, DOING[f.kind](f.name)),
      tag('flowBody', list, h('figure', { class: 'bl-picture' }, picture(f.browser, { step: step.id, picking: f.picking }))), ui.acts(acts));
  }
  function done(f) {
    const gone = f.kind === 'remove';
    const again = (op) => async () => { await perform({ op: 'later' }); perform({ op }, 'Tabs'); };
    return h('section', { class: 'bl-hero bl-done', 'data-state': gone ? 'new' : 'connected' }, tag('words', ...says(gone ? 'Removed' : 'Connected to ' + f.name, String(f.result?.text || '').replace(/^(?:Connected|Removed)\. /, ''))), link(gone ? 'new' : 'connected'),
      !gone && tag('try', heading('Try this first'), h('div', { class: 'says' },
        ui.say(icon(...ICONS.window), 'Show my tabs', again('tabs'), 'Only the addresses'),
        ui.say(icon(...ICONS.page), 'Sum up my tabs', again('summary'), 'Sites you allow'),
        tag('hear', icon(...ICONS.mic), h('span', {}, '“Read this tab”', h('small', {}, 'With a page in front'))))),
      ui.acts({ main: act('Done', 'later') }));
  }
  /** The big part is only built anew when it is another one. While steps are ticked off it stays, and only what is new moves. */
  function drawTop() {
    const f = state.flow, key = !f ? 'hero' + state.hero?.state + state.hero?.title : [f.id, f.phase === 'ask' || f.phase === 'done' ? f.phase : 'going'].join();
    const was = top.firstElementChild, ticked = new Set([...top.querySelectorAll('.bl-steps li.done')].map((li) => li.querySelector('strong').textContent)), before = top.querySelector('.bl-picture')?.innerHTML;
    const next = !f ? hero() : f.phase === 'ask' && state.question ? question(f, state.question) : f.phase === 'done' ? done(f) : f.phase === 'ask' ? hero() : going(f);
    if (was && key === drawn && was.outerHTML === next.outerHTML) return;
    const place = keep(top);
    top.replaceChildren(next);
    if (key !== drawn) { if (drawn) ui.arrive(next, { time: 300 }); }
    else {
      for (const li of next.querySelectorAll('.bl-steps li')) {
        const name = li.querySelector('strong').textContent;
        if (li.className === 'done' && !ticked.has(name)) ui.play(li.querySelector('.bl-mark'), [{ transform: 'scale(.6)' }, { transform: 'scale(1.12)', offset: .6 }, { transform: 'none' }], { time: 300 });
        if (li.className === 'now' && !was.querySelector('li.now strong')?.textContent.startsWith(name)) ui.arrive(li.lastElementChild, { y: 4 });
      }
      const art = next.querySelector('.bl-picture');
      if (art && art.innerHTML !== before) ui.arrive(art, { y: 0, x: 8 });
    }
    // The keyboard goes along, to what is said and not to a button: a key held too long on "Connect" must not be the answer.
    if (place && key !== drawn) next.querySelector('.bl-state').focus({ preventScroll: true });
    else place?.();
    drawn = key;
  }

  // --- the browsers -------------------------------------------------------------------------------
  const GLYPH = ['M3 4h18v16H3zM3 9h18', 'M6 6.5h.2m2.4 0h.2'];
  function tiles() {
    const all = state.tiles || [];
    const list = tag('tiles', ...all.map((t) => {
      // What the top says about this one already is not said a second time here.
      const up = !state.flow && ['almost', 'attention'].includes(state.hero?.state) && (state.hero.button?.browser === t.id || state.hero.text === t.text);
      const linked = state.configured.includes(t.id), more = up || ['off', 'missing', 'connected'].includes(t.state) ? '' : t.text;
      const where = t.state !== 'missing' && t.profiles > 1 && t.profile ? 'Profile “' + t.profile + '”' : '';
      const it = h('article', { class: 'bl-tile', 'aria-label': t.name }, tag('head', tag('glyph', icon(...GLYPH)), h('div', {}, title(t.name), h('p', { class: 'bl-stands' }, STANDS[t.state]))),
        where && note(where), more && note(more),
        tag('foot', t.todo && !up && act(t.state === 'off' ? 'Connect' : t.todo.label, t.todo.op, { browser: t.id }),
          linked && tag('small', act('Check', 'check', { browser: t.id }, 'quiet'), act('Remove link', 'remove', { browser: t.id }, 'quiet'))));
      for (const b of it.querySelectorAll('button')) b.setAttribute('aria-label', b.textContent.includes(t.name) ? b.textContent : b.textContent + ': ' + t.name);
      it.dataset.browser = t.id;
      it.dataset.state = t.state;
      return it;
    }));
    const c = state.check;
    return [heading('Your browsers'), list,
      c && h('section', { class: 'bl-check', 'aria-label': 'Check-up' }, tag('line', heading(c.name + ', step by step'), act('Close', 'later', {}, 'quiet')),
        h('ul', {}, ...c.rows.map((r) => h('li', { class: r.ok ? 'ok' : 'no' }, h('span', { class: 'bl-mark', 'aria-hidden': 'true' }, icon(...(r.ok ? ICONS.check : ['M12 6.5v7m0 4v.2']))), h('span', {}, r.text)))),
        c.todo && tag('acts', act(c.todo.label, c.todo.op, { browser: c.browser }, 'main'))),
      !state.connected.length && ui.notes('What you decide', [
        [icon(...ICONS.guard), 'Which sites I may read', 'Allow a site once or always, or never. I ask at each new one.'],
        [icon(...ICONS.close), 'What stays closed', 'Private windows, and banking, payment, health and password pages.'],
        [icon(...ICONS.undo), 'When it ends', 'Remove link takes everything out again. Do that before you uninstall me.']])];
  }
  function access() {
    return [heading('Site access'),note('Always here lets Bob read and use this site on request. He still asks before sending, buying, deleting or signing in. One-time access ends with the tab task or after five idle minutes. Reset a site to ask again.'),
      ...state.grants.map((g) => row(nameOf(g),NAMES[g.browser] + ' · ' + PERMISSION[g.permission],
        act('Reset to Ask','revoke',{ browser:g.browser,origin:g.origin }))),
      !state.grants.length && note(state.connected.length ? 'No saved decisions in connected browsers.' : 'Connect your browser to review site choices.'),
      row('Saved form values',state.remembered + ' saved on this PC. You review every fill.',state.remembered > 0 && act('Forget values','forget'))];
  }
  function today() {
    return [heading('What Bob read today'),note('Only the site, browser, time and counts are kept in this activity record.'),
      !state.sites.length && tag('notice','No pages read today.'),
      ...state.sites.map((s) => row(nameOf(s),NAMES[s.browser] + ' · ' + s.characters.toLocaleString() + ' characters · ' + s.controls + ' controls · ' + s.tables + ' tables',
        tag('meta',s.reads + (s.reads === 1 ? ' read' : ' reads'),note(new Date(s.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}))))),
      !!state.sites.length && act('Clear today’s activity','clear')];
  }
  function table(t) {
    const lines = t.sample.map((r,i) => h('tr',{},r.map((cell) => h(i === 0 && t.header ? 'th' : 'td',{},cell))));
    const op = select('Apply to every row',[['trim','Trim spaces'],['extract','Keep column'],['sum','Add numbers'],['upper','Uppercase'],['lower','Lowercase'],['reset','Original rows']]);
    const cols = select('Column',Array.from({length:t.sourceWidth || t.width},(_,i) => [i,'Column ' + (i+1)]));
    return tag('panel',tag('line',heading('Excel preview'),act(t.complete ? 'Save new workbook' : 'Save partial copy','export',{},'main')),
      note(t.count + ' rows · ' + t.pages + ' page(s)' + (t.complete ? '' : ' · Partial result') + (t.overlaps ? ' · ' + t.overlaps + ' overlapping rows kept' : '')),
      t.reason && note(t.reason),tag('grid',h('table',{},h('tbody',{},lines))),
      note('Preview shows up to six rows and eight columns. Changes apply to the local copy.'),
      tag('line',op,cols,button('Apply to every row',()=>perform({op:'apply',operation:op.value,column:Number(cols.value)}))));
  }
  function control(e) {
    const kind = e.ref + ' · ' + e.role;
    if (e.role !== 'textbox') return row(e.name,kind, e.role !== 'combobox' && act('Press','click',{ref:e.ref}));
    const input = field('Value for ' + e.name,{maxlength:4000});
    const submit = (op) => () => input.value.trim() ? perform({op,ref:e.ref,value:input.value}) : input.focus();
    return tag('field',title(e.name),note(kind),tag('line',input,button('Fill',submit('fill')),button('Remember',submit('remember'),'quiet'),
      e.saved && act('Use saved value','reuse',{ref:e.ref},'main')));
  }
  function sheet(s) {
    const filter = field('Filter page controls',{ type:'search' }), list = tag('controls');
    const update = () => {
      const found = s.controls.filter((e) => (e.name + ' ' + e.role + ' ' + e.ref).toLowerCase().includes(filter.value.toLowerCase()));
      list.replaceChildren(...found.map(control));
      if (!found.length) list.append(note('No matching controls.'));
    };
    filter.oninput = update;
    update();
    return tag('panel',tag('eyebrow',NAMES[s.browser] + ' · ' + nameOf(s)),heading(s.title || nameOf(s)),
      tag('line',act('Read again','read',{tab:ref(s)}),act('Scroll up','scroll',{direction:'up'}),act('Scroll down','scroll',{direction:'down'})),
      ...s.tables.map((t,index) => {
        const limit = field('Page limit',{type:'number',min:1,max:30,value:'12'});
        return tag('box',title('Table ' + (index+1) + ' · ' + t.size + ' rows'),note(t.headings.join(' · ')),
          tag('line',t.more && h('label',{},'Up to ',limit,' pages'),button('Collect for Excel',()=>perform({ op:'table',index,limit:t.more ? Number(limit.value) : 1 }),'main')));
      }),
      h('details',{open:s.purpose === 'read'},h('summary',{},'Page text'),tag('text',s.text || 'No text available.')),
      !!s.controls.length && h('details',{open:s.purpose === 'reuse'},h('summary',{},s.controls.length + ' numbered controls'),filter,list));
  }
  const ref = ({ browser,origin,tabId }) => ({ browser,origin,tabId });
  function work() {
    const list = state.results || state.tabs;
    return [tag('line',heading('Your tabs'),act('List tabs','tabs'),act('Summarize locally','summary')),
      search,note('Search and summaries include only sites you have opened to Bob. Read any other tab separately.'),
      tag('line',act('Combine with OpenAI','summary',{model:true},'quiet'),note('Sends allowed titles and excerpts after you confirm.')),
      state.table && table(state.table),state.sheet && sheet(state.sheet),
      state.headline && tag('notice',state.headline),
      state.results && !list.length && note('No matching tabs.'),
      !state.results && !list.length && !state.busy && tag('notice',title('Try saying'),note('“Find the tab with the invoice” or “Copy this table to Excel, all twelve pages.”')),
      ...list.map((t) => row(t.title || nameOf(t),[NAMES[t.browser],t.title && nameOf(t),t.active && 'Active',t.permission && PERMISSION[t.permission],t.summary || t.excerpt].filter(Boolean).join(' · '),
        act(t.permission === 'ask' ? 'Ask for access' : 'Read tab','read',{tab:ref(t)})))];
  }
  /** Where the keyboard was, by the words on the button. @returns puts it back there, or null when it was elsewhere */
  function keep(box) {
    const was = document.activeElement, name = box.contains(was) && was !== box && (was.getAttribute('aria-label') || was.textContent);
    if (!name) return null;
    return () => {
      const again = [...box.querySelectorAll('button,input,select,summary')].find((b) => (b.getAttribute('aria-label') || b.textContent) === name);
      (again || box.querySelector('.main, .btn') || sections[0]).focus({ preventScroll: true });
    };
  }
  function draw() {
    if (closed) return;
    const f = state.flow, linked = !!state.connected.length;
    const some = linked || state.sites.length || state.grants.length || state.remembered || state.sheet || state.table;
    if (!linked && section === 'Tabs') section = 'Today';
    status.textContent = state.message || state.warning || (state.busy ? 'Checking the browser…' : '');
    drawTop();
    // While something is being set up, and until its result has been seen, there is nothing else to look at.
    browsers.hidden = !!f || !state.supported;
    bar.hidden = stage.hidden = !!f || !some;
    end.hidden = !(state.busy || state.sheet || state.tabs.length || state.results || state.table);
    sections[0].hidden = !linked;
    sections.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === section)));
    const back = [keep(browsers), keep(stage)];
    const next = tag('browsers', ...tiles().filter(Boolean));
    if (next.innerHTML !== browsers.innerHTML) browsers.replaceChildren(...next.childNodes);
    // Built anew only for something new: they may be in the middle of typing a value there.
    const { tabs, results, sheet: open, table: rows, sites, grants, remembered, busy, connected, headline } = state;
    const key = JSON.stringify([section, tabs, results, open, rows, sites, grants, remembered, busy, connected, headline]);
    if (key !== shown) stage.replaceChildren(...({ Tabs: work, 'Site access': access, Today: today })[section]().filter(Boolean));
    shown = key;
    stage.setAttribute('aria-busy', String(state.busy));
    if (state.busy) stage.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    back.forEach((fn) => fn?.());
  }
  async function perform(args, destination = section) {
    if (closed || (sending && args.op !== 'stop')) return;
    const mine = ++turn;
    sending = true;
    // An answer about setting up shows at the top at once. Only work in a tab takes long enough for a word.
    const slow = !['later', 'copy', 'do', 'guide', 'setup'].includes(args.op);
    if (slow) status.textContent = args.op === 'stop' ? 'Stopping…' : 'Working…';
    if (slow && !state.flow) end.hidden = false;
    stage.setAttribute('aria-busy', 'true');
    try {
      const next = await ask('act',{ ...args,revision:state.revision });
      if (closed || mine !== turn) return;
      state = next;
      section = destination;
      draw();
    } catch (e) { if (!closed && mine === turn) status.textContent = e.message; }
    finally { if (turn === mine) { sending = false; stage.removeAttribute('aria-busy'); } }
  }
  // They come back from the browser: what they did there may have changed how it stands.
  const watch = new AbortController();
  addEventListener('focus', () => again(), { signal: watch.signal });
  function leave() {
    if (closed) return;
    closed = true;
    watch.abort();
    turn++;
    el.replaceChildren();
    el.classList.remove('browserlink-page');
    call('leave',id).catch(() => {});
  }
  async function again() {
    if (closed) return;
    const mine = turn;
    try {
      const next = await ask('view');
      if (closed || mine !== turn) return;
      if (sending) { if (next.message) status.textContent = next.message; return; }
      if (next.results || next.sheet || (next.tabs.length && !state.tabs.length) || (next.connected.length && !state.connected.length)) section = 'Tabs';
      state = next;
      draw();
    } catch (e) { if (!closed) status.textContent = e.message; }
  }
  on(({ expired, refresh } = {}) => {
    if (expired) { leave(); el.append(note('Reopen Browser link for this account.')); return; }
    if (refresh) return again();
  });
  draw();
  return leave;
}
