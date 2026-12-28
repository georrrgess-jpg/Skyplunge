// What a person sees and presses in the browser. Only a direct press here can ask the browser for a site, and the
// question which the browser then shows is its own. The panel may close behind that question; session.js finishes it.
'use strict';
const api = globalThis.browser || globalThis.chrome;
const get = (id) => document.getElementById(id);
const ticket = /^#[\da-f-]{36}$/i.test(location.hash) ? location.hash.slice(1) : '';
const send = (type, extra = {}) => api.runtime.sendMessage({ type, ...(ticket && { ticket }), ...extra });
const EVERY = ['https://*/*'];
const { understand, twins, KINDS } = bobSites;

const SIGN = 'http://www.w3.org/2000/svg';
function sign(name) {
  const svg = document.createElementNS(SIGN, 'svg'), use = document.createElementNS(SIGN, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}
function make(tag, words = '', extra = {}) {
  const el = Object.assign(document.createElement(tag), extra);
  el.append(...[words].flat());
  return el;
}

// ------------------------------------------------------- the words before a yes ---
const ASKS = ['ask', 'He still asks in his own window before he sends, buys, publishes, deletes or switches something.'];
const WORDS = {
  site: (host) => ({
    name: 'Always on ' + host + '?', yes: 'Always here',
    says: [['read', 'Bob can read, click, scroll and fill in ordinary fields there without asking about each step.'], ASKS,
      ['lock', 'He stays out of pages for signing in, paying, banking and health, and never touches a password or card field.'],
      ['send', 'When you give him a task there, text from the page can go to OpenAI.']],
  }),
  hand: (host, what) => ({
    name: 'Let Bob into ' + host + '?', yes: 'Let him in',
    says: [['lock', (what ? 'This is ' + what + '. ' : 'Some pages here are private. ') + 'Bob stays out of those unless you say so yourself.'],
      ['read', 'He could then read them. Where a password, a card or a code is typed, he still stays out.'],
      ['ask', 'On private pages he asks before every press and every field.'],
      ['send', 'When you give him a task there, text from the page, such as names or amounts, can go to OpenAI.']],
  }),
  all: () => ({
    name: 'Turn on All sites?', yes: 'Turn on',
    says: [['read', 'Bob can read, click, scroll and fill in ordinary fields on every https site, without asking about each step.'], ASKS,
      ['lock', 'Banks, payments, health, password managers, government IDs and sign-in pages stay out. So do private windows and every site you set to Never.'],
      ['send', 'When you give him a task, text from the page he works on can go to OpenAI.']],
  }),
};

// -------------------------------------------------------------- small helpers ---
const dots = [];
function wakeDots() {
  for (const canvas of document.querySelectorAll('.bob')) if (canvas.checkVisibility?.() ?? canvas.offsetParent) dots.push([bobDot(canvas, { size: canvas.width }), canvas]);
  document.addEventListener('pointermove', (e) => {
    for (const [dot, canvas] of dots) {
      const r = canvas.getBoundingClientRect();
      dot.look((e.clientX - r.left - r.width / 2) / 220, (e.clientY - r.top - r.height / 2) / 220);
    }
  });
}
const mood = (name) => dots.forEach(([dot]) => dot.mood(name));

/** One of a few, side by side. Arrows go from one to the next, and only a press chooses. */
function choice(box, options, value, pick) {
  const key = JSON.stringify(options);
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.replaceChildren(make('i'), ...options.map(([id, words]) => {
      const button = make('button', words, { type: 'button' });
      button.setAttribute('role', 'radio');
      button.dataset.id = id;
      return button;
    }));
  }
  const buttons = [...box.querySelectorAll('button')], mark = box.querySelector('i');
  for (const button of buttons) {
    const on = button.dataset.id === value;
    button.setAttribute('aria-checked', on);
    button.tabIndex = on || (!buttons.some((b) => b.dataset.id === value) && button === buttons[0]) ? 0 : -1;
    button.onclick = (event) => event.isTrusted && button.dataset.id !== value && pick(button.dataset.id);
    button.onkeydown = (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      buttons[(buttons.indexOf(button) + step + buttons.length) % buttons.length].focus();
    };
  }
  const chosen = buttons.find((b) => b.dataset.id === value);
  mark.hidden = !chosen;
  if (chosen) {
    mark.style.width = chosen.offsetWidth + 'px';
    mark.style.transform = 'translateX(' + chosen.offsetLeft + 'px)';
  }
}

let gone;
function toast(words, undo) {
  clearTimeout(gone);
  const box = get('toast');
  box.replaceChildren();
  if (!words) return;
  box.append(make('span', words));
  if (undo) box.append(make('button', 'Undo', { onclick: (event) => { if (event.isTrusted) { toast(); undo(); } } }));
  gone = setTimeout(() => box.replaceChildren(), undo ? 9000 : 4500);
}

/** Opens the words under a section, and goes on only from a press on its button. */
function sure({ name, says, yes }, after, go) {
  const box = get('sure'), from = document.activeElement;
  toast();
  after.after(box);
  get('sure-name').textContent = name;
  get('sure-says').replaceChildren(...says.map(([icon, words]) => make('li', [sign(icon), make('span', words)])));
  get('sure-yes').textContent = yes;
  box.hidden = true;
  void box.offsetHeight; // so that it opens anew in another place
  box.hidden = false;
  const main = get('manage');
  main.classList.add('deciding');
  main.querySelector('.about')?.classList.remove('about');
  after.classList.add('about');
  const close = () => {
    box.hidden = true;
    main.classList.remove('deciding');
  };
  get('sure-no').onclick = () => {
    close();
    draw();
    // Back to where they were, also when that was drawn anew.
    (from?.isConnected ? from : after.querySelector('button'))?.focus({ preventScroll: true });
  };
  get('sure-yes').onclick = (event) => {
    if (!event.isTrusted) return;
    close();
    go();
  };
  get('sure-name').focus({ preventScroll: true });
}

// ------------------------------------------------------- asking the browser ---
/** Has to begin straight from the press: the browser allows its question only then. */
async function permit(wish, origins, done) {
  toast();
  send('intend', wish).catch(() => {}); // in case the panel closes behind the browser's question
  let yes = false;
  try { yes = await api.permissions.request({ origins }); } catch { /* said below */ }
  if (!yes) {
    await send('drop').catch(() => {});
    toast('Your browser did not give access, so nothing has changed.');
  } else {
    const answer = await send('settle').catch(() => null);
    toast(answer?.ok ? done : answer?.error || 'That could not be saved. Try again.');
  }
  await load();
}
const patterns = (origins) => origins.map((origin) => origin + '/*');
const allow = (origins, how, done) => permit({ what: 'site', origins, choice: how }, patterns(origins), done);

async function refuse(origins, name) {
  const was = saved(origins);
  const answer = await send('never', { origins }).catch(() => null);
  toast(answer?.ok ? 'Bob stays out of ' + name + '.' : answer?.error || 'That could not be saved. Try again.', answer?.ok && (() => back(origins, was, name)));
  await load();
}
async function remove(origins, name) {
  const was = saved(origins);
  let failed = '';
  for (const origin of origins) {
    const answer = await send('revoke', { origin }).catch(() => null);
    if (!answer?.ok) failed = answer?.error || 'That could not be removed. Try again.';
  }
  toast(failed || (state.all ? name + ' follows All sites again.' : 'Bob asks before he works on ' + name + ' again.'), !failed && was && (() => back(origins, was, name)));
  await load();
}
const saved = (origins) => {
  const had = state.sites.find((s) => origins.includes(s.origin));
  return had && (had.permission === 'never' ? 'never' : had.permission === 'always' ? (had.hand ? 'hand' : 'always') : '');
};
function back(origins, was, name) {
  if (was === 'never') refuse(origins, name);
  else if (was) allow(origins, was, name + ' is back in Always here.');
  else remove(origins, name);
}

// ---------------------------------------------------------- the panel itself ---
let state, tab, wants = 'always', open = false;
const single = location.hash === '#sites';
const bare = (origin) => new URL(origin).hostname.replace(/^www\./, '');
const DID = { read: () => 'Read the page', scroll: () => 'Scrolled', video: () => 'Looked at the video', click: (n) => 'Pressed “' + n + '”', fill: (n) => 'Filled in “' + n + '”', enter: () => 'Searched', show: () => 'Went to a tab', open: () => 'Opened a tab', shut: () => 'Closed a tab', mark: () => 'Marked sentences' };
const DREW = { read: 'read', scroll: 'read', click: 'press', enter: 'press', fill: 'fill', mark: 'read' };
const ago = (at) => {
  const minutes = Math.floor((Date.now() - at) / 60000);
  return minutes < 1 ? 'now' : minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h';
};

async function load() {
  if (!single) [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const [line, answer] = await Promise.all([send('status'), send('state', { tabId: tab?.id })]);
  if (!answer?.ok) throw new Error();
  state = { ...answer.result, connected: !!line?.connected, waiting: !!line?.waiting };
  draw();
}

function draw() {
  const { connected, waiting, asking, working, all } = state, busy = working.at(-1);
  mood(!connected ? 'asleep' : asking ? 'asking' : busy ? (['click', 'fill', 'enter'].includes(busy.op) ? 'working' : 'looking') : 'idle');
  get('state').textContent = !connected ? 'Bob is asleep' : asking ? 'Bob is asking you' : busy ? 'Bob is at work' : 'Bob is here';
  get('connection').textContent = waiting ? 'Looking for him on this PC…' : !connected ? 'Start Bob on this PC to wake him.' :
    asking ? 'Answer in the tab that he opened.' : busy ? 'On ' + busy.host + (working.length > 1 ? ' and ' + (working.length - 1) + ' more' : '') : 'Connected to this PC';
  get('connect').hidden = connected || waiting;
  get('halt').hidden = !busy;
  drawNews();
  drawHere();
  get('all').classList.toggle('on', all);
  get('all-switch').setAttribute('aria-checked', all);
  get('all-says').textContent = all ? 'On. Banks, payments, health and sign-in pages stay out.' :
    state.stuck ? 'Off. Your browser still lists the permission; remove it in its settings for Bob.' : 'Let Bob work on every https site, without asking for each one.';
  drawRecent();
  drawSites();
}

function drawNews() {
  const box = get('news'), held = state.paused, early = state.early;
  box.hidden = !held.length && !early.length;
  if (box.hidden) return;
  const names = [...new Set((held.length ? held : early).map(bare))];
  const list = names.slice(0, 3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : '');
  box.replaceChildren(held.length ?
    make('p', 'Your browser has put ' + list + ' on hold as well. Allow ' + (names.length > 1 ? 'them' : 'it') + ' again to keep Always here.') :
    make('p', 'New: on your sites in Always here (' + list + ') Bob can do harmless steps without asking. He still asks before he sends, buys, publishes, deletes or switches something. Until you press OK, he asks each time.'),
  make('button', held.length ? 'Allow again' : 'OK', { className: 'primary', onclick: async (event) => {
    if (!event.isTrusted) return;
    if (held.length) await regain(held);
    else {
      await send('agree');
      await load();
    }
  } }));
}
async function regain(origins) {
  const yes = await api.permissions.request({ origins: patterns(origins) }).catch(() => false);
  if (yes) await send('settle');
  await load();
}

function drawHere() {
  const site = state.site, box = get('here'), pick = get('here-choice'), anyway = get('here-anyway');
  box.hidden = single;
  if (single) return;
  pick.hidden = anyway.hidden = true;
  if (!site?.origin) {
    get('here-name').textContent = 'This page';
    const told = understand(tab?.url || ''), secret = tab?.incognito;
    get('here-says').textContent = secret ? 'Bob stays out of private windows.' : told.why ? told.why.replace(/^That/, 'This').replace(' Type a site such as nytimes.com.', '') : 'Bob cannot work here.';
    return;
  }
  const { host, permission, kind, out, left, hand, chosen, origin } = site, what = KINDS[kind], origins = twins(host).map((h) => 'https://' + h);
  get('here-name').textContent = host;
  const covered = state.all && !chosen;
  const says = permission === 'never' ? 'Bob stays out of this site.' :
    left === 'field' ? 'He left this page alone, because a password, a card or a code is typed here.' :
    out === 'kind' ? 'This is ' + what + ', so Bob stays out.' :
    out || left ? 'Bob stays out of this page. It looks like one for signing in, paying, banking or health.' :
    permission === 'once' ? 'Only this time. He asks before each step until the task ends.' :
    permission === 'ask' ? 'Bob asks you before he reads this site.' :
    kind ? 'You let him in. He asks before every press and every field here.' :
    hand ? 'He works here, on its private pages too. There he asks before every step.' :
    state.early.includes(origin) && !state.all ? 'He may read here and asks before each step.' :
    'He reads, clicks and fills in. He asks before he sends, buys or deletes.';
  get('here-says').textContent = says;
  const locked = out === 'kind' && permission !== 'never';
  if (!locked) {
    pick.hidden = false;
    choice(pick, [['', state.all ? 'All sites' : 'Ask first'], ['always', 'Always here'], ['never', 'Never']],
      permission === 'never' ? 'never' : chosen === 'always' ? 'always' : '', (id) => {
        if (id === 'never') refuse(origins, host);
        else if (!id) remove(origins.filter((o) => state.sites.some((s) => s.origin === o)), host);
        else sure(kind ? WORDS.hand(host, what) : WORDS.site(host), box, () => allow(origins, kind ? 'hand' : 'always', 'Bob can always work on ' + host + '.'));
      });
  }
  if (locked || ((out || left === 'words') && !hand && permission !== 'never')) {
    anyway.hidden = false;
    anyway.textContent = locked ? 'Let him in anyway' : 'Let him work on such pages here';
    anyway.onclick = (event) => event.isTrusted && sure(WORDS.hand(host, what), box, () => allow(origins, 'hand', 'You let Bob into ' + host + '.'));
  }
  box.classList.toggle('covered', covered);
}

function drawRecent() {
  const list = state.recent.slice(0, single ? 8 : 3);
  get('recent').hidden = !list.length;
  get('recent-list').replaceChildren(...list.map((r) => {
    const words = DID[r.op]?.(r.name || 'something') || 'Worked';
    const where = r.host === state.site?.host ? '' : ' · ' + r.host.replace(/^www\./, '');
    return make('li', [sign(DREW[r.op] || 'tab'), make('span', words + where, { title: words + ' on ' + r.host }), make('time', ago(r.at))]);
  }));
}

/** nytimes.com and www.nytimes.com are one site to a person. */
function groups() {
  const map = new Map();
  for (const s of state.sites) {
    const key = [bare(s.origin), s.permission, !!s.hand, !!s.paused, !!s.retry].join();
    const group = map.get(key) || { ...s, name: bare(s.origin), origins: [] };
    group.origins.push(s.origin);
    map.set(key, group);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
function drawSites() {
  const list = groups(), find = get('kept-find');
  get('kept').hidden = !list.length;
  get('kept-name').textContent = list.length === 1 ? '1 site of your own' : list.length + ' sites of your own';
  get('kept-open').setAttribute('aria-expanded', open);
  get('kept-list').hidden = !open;
  if (!open || document.activeElement?.matches?.('#sites select')) return;
  find.hidden = list.length < 8;
  const word = find.hidden ? '' : find.value.trim().toLowerCase();
  const fits = list.filter((s) => s.name.includes(word));
  get('sites').replaceChildren(...fits.map((s) => {
    const note = s.retry ? 'Blocked. It could not be removed yet.' : s.paused ? 'On hold until you allow it again' : s.hand ? 'With private pages' : s.permission === 'once' ? 'For the task that is running' : '';
    const name = make('span', [s.name, ...(note ? [make('small', note)] : [])], { className: 'name' });
    const row = make('li', name);
    if (s.permission !== 'once' && !s.retry) {
      const how = make('select', [new Option('Always here', 'always'), new Option('Never', 'never')], { value: s.permission });
      how.value = s.permission;
      how.setAttribute('aria-label', 'What Bob may do on ' + s.name);
      how.onchange = (event) => {
        if (!event.isTrusted) return;
        how.blur();
        if (how.value === 'never') return refuse(s.origins, s.name);
        how.value = 'never';
        const kind = bobSites.kindOf(s.name);
        sure(kind ? WORDS.hand(s.name, KINDS[kind]) : WORDS.site(s.name), get('kept'), () => allow(s.origins, kind ? 'hand' : 'always', 'Bob can always work on ' + s.name + '.'));
      };
      row.append(how);
    }
    const away = make('button', s.retry ? 'Try again' : sign('cross'), { className: s.retry ? 'small' : 'away', title: 'Remove ' + s.name, onclick: () => remove(s.origins, s.name) });
    away.setAttribute('aria-label', 'Remove ' + s.name);
    row.append(away);
    return row;
  }));
  if (!fits.length) get('sites').append(make('li', 'No site of that name here.', { className: 'none' }));
}

// ------------------------------------------------------------ adding a site ---
function look() {
  const text = get('add-text').value, box = get('add-says'), yes = get('add-yes'), it = understand(text);
  choice(get('add-choice'), [['always', 'Always here'], ['never', 'Never']], wants, (id) => {
    wants = id;
    look();
  });
  yes.disabled = !it.ok;
  yes.textContent = it.ok && it.kind && wants === 'always' ? 'Add it anyway' : 'Add';
  box.classList.toggle('no', !it.ok && !!text.trim());
  box.replaceChildren();
  if (!text.trim()) box.append('Type or paste it, and see here how it is understood.');
  else if (!it.ok) {
    box.append(it.why + ' ');
    if (it.instead) box.append(make('button', 'Use ' + it.instead, { type: 'button', className: 'link', onclick: () => { get('add-text').value = it.instead; look(); } }));
  } else {
    box.append(make('b', it.host), it.also ? ' and ' + it.also + '. ' : '. ');
    box.append(wants === 'never' ? 'Bob will stay out of it, with All sites on as well.' : it.kind ? 'This is ' + it.what + '. Bob stays out of those unless you add one yourself.' :
      'He reads, clicks and fills in there, and asks before he sends, buys or deletes. Text from its pages can go to OpenAI when you give him a task there.');
  }
  return it;
}
function add(event) {
  event.preventDefault();
  const it = look();
  if (!event.isTrusted || !it.ok) return;
  const done = () => {
    get('add-text').value = '';
    look();
  };
  if (wants === 'never') refuse(it.origins, it.host).then(done);
  else if (it.kind) sure(WORDS.hand(it.host, it.what), get('add'), () => allow(it.origins, 'hand', 'You let Bob into ' + it.host + '.').then(done));
  else allow(it.origins, 'always', it.host + ' is in Always here.').then(done);
}

// ---------------------------------------------------------- starting it up ---
async function panel() {
  get('manage').hidden = false;
  document.body.classList.toggle('page', single);
  wakeDots();
  get('page').parentElement.hidden = single;
  open = single;
  get('halt').onclick = async () => {
    await send('halt');
    toast('Bob has stopped.');
    await load();
  };
  get('connect').onclick = async () => {
    await send('connect');
    await load();
  };
  get('all-switch').onclick = async (event) => {
    if (!event.isTrusted) return;
    if (!state.all) return sure(WORDS.all(), get('all'), () => permit({ what: 'all' }, EVERY, 'All sites is on.'));
    const before = state.sites.filter((s) => s.permission === 'always' && !s.paused).map((s) => s.origin);
    const answer = await send('all-off');
    // The browser can take single sites back together with all of them. They were allowed one by one, so ask for them again.
    if (before.length) await api.permissions.request({ origins: patterns(before) }).catch(() => {});
    await send('settle');
    toast(answer?.ok ? 'All sites is off. Bob asks for each site again.' : answer?.error);
    await load();
  };
  get('add-open').onclick = () => {
    const form = get('add-form');
    form.hidden = !form.hidden;
    get('add-open').setAttribute('aria-expanded', !form.hidden);
    if (form.hidden) return;
    const here = state.site?.host && !saved(['https://' + state.site.host]) ? state.site.host : '';
    get('add-this').hidden = !here;
    get('add-this').textContent = 'Use this tab';
    get('add-this').onclick = () => {
      get('add-text').value = here;
      look();
    };
    look();
    get('add-text').focus();
  };
  get('add-text').oninput = look;
  get('add-form').onsubmit = add;
  get('kept-open').onclick = () => {
    open = !open;
    drawSites();
  };
  get('kept-find').oninput = drawSites;
  get('page').onclick = async () => {
    await api.tabs.create({ url: api.runtime.getURL('access.html#sites') });
    window.close();
  };
  let soon;
  api.runtime.onMessage.addListener((message) => {
    if (message?.type !== 'changed') return;
    clearTimeout(soon);
    soon = setTimeout(() => load().catch(() => {}), 60);
  });
  await load();
  if (!state.connected && !state.waiting) {
    // Opening this panel is the moment to look for Bob once more.
    await send('connect');
    await load();
  }
}

// --------------------------------------------- the question for a new site ---
async function question() {
  const expired = 'This question has closed. Ask Bob again.';
  const finish = (words, face = 'idle') => {
    get('choices').hidden = true;
    get('answer').textContent = words;
    get('dismiss').hidden = false;
    mood(face);
  };
  document.body.classList.add('page');
  get('request').hidden = false;
  get('dismiss').onclick = () => window.close();
  wakeDots();
  const answer = await send('inspect').catch(() => null);
  if (!answer?.ok) return finish(expired);
  mood('asking');
  const { origin } = answer.result, choices = document.querySelectorAll('[data-choice]');
  get('site').textContent = origin.replace('https://', '');
  for (const button of choices) button.onclick = async (event) => {
    if (!event.isTrusted) return;
    const pick = button.dataset.choice;
    // Straight from the press, before anything is waited for.
    const asked = pick === 'once' || pick === 'always' ? api.permissions.request({ origins: [origin + '/*'] }) : true;
    choices.forEach((el) => { el.disabled = true; });
    try {
      if (!await asked) {
        await send('choose', { choice: 'cancel' });
        return finish('Your browser did not give access, so nothing has changed.');
      }
      const answer = await send('choose', { choice: pick });
      if (!answer?.ok) return finish(answer?.error || expired);
      finish(pick === 'never' ? 'Bob stays out of this site. You can change that under his icon.' : pick === 'cancel' ? 'Not now, then.' : 'He can work there now. If he has stopped meanwhile, ask him again.');
      setTimeout(() => window.close(), pick === 'never' ? 2600 : 900);
    } catch { finish('That could not be confirmed. Look at the site settings of your browser.'); }
  };
}

(ticket ? question() : panel()).catch(() => {
  if (ticket) return;
  get('connection').textContent = 'Close this and open it again.';
});
