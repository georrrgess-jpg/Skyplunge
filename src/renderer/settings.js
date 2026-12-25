// The settings page of Bob's window. home.js has put settings.html in place before it loads this, once.
import { Bob } from './bob.js';
import { THEMES, applyTheme } from './themes.js';
import { bob } from './home/him.js';
import { ago, arrows, icon, scene, toast } from './home/kit.js';
import { ICONS } from './icons.js';
import { tryIt } from './wake-try.js';
import { easier } from './settings-easier.js';

const $ = (id) => document.getElementById(id);
const call = (name, data) => bobApi.invoke(`settings:${name}`, data);

const INKS = { 'Bob’s colour': '', Red: '#FF4D5E', Yellow: '#FFD43B', Green: '#2BD576', Blue: '#3D8BFF', Purple: '#9B5CFF', Pink: '#FF5CA8', White: '#FFFFFF' };
const CHOICES = ['liveSpeed', 'liveSlips', 'voice', 'listening', 'conversation', 'pace', 'mouse', 'approval', 'check', 'units', 'look', 'wakeEase'], SWITCHES = ['liveOffer', 'launchAtLogin', 'wakeWord', 'wakeBare', 'wakeSound', 'learning', 'share', 'goOn', 'readAll', 'updates'];
const HELP = {
  liveSpeed: { steady: 'For a document you want typed out before your eyes. About 40 words a minute.', natural: 'For a document you want typed out before your eyes. About 60 words a minute.', quick: 'For a document you want typed out before your eyes. About 95 words a minute.' },
  wakeEase: { strict: 'Hardly ever by mistake. Say it clearly, and not from too far.', balanced: 'Right for most rooms and voices.', easy: 'For quiet or far voices. Other words will wake me now and then.' },
  voice: { natural: 'An AI voice from OpenAI. About 2¢ per minute that I talk, and free for what I have said before.', windows: 'The voice built into Windows. Free, but I can’t hear you while I talk.', off: 'Only in writing.' },
  listening: { thrifty: 'About 0.5¢ a minute of speech. Your words show up at each pause. While I work I still hear “stop” at once.', live: 'Your words show up while you speak. About 1.7¢ a minute, almost four times as much.' },
  conversation: { quick: 'You speak, I do it or answer. You pay only while one of us talks.', natural: 'Like on the phone: cut in whenever you like. 5¢ a minute while the line is open, pauses included, on top of the rest.' },
  pace: { smart: 'Cheap for every day. I may answer more slowly now and then. Only where I am always slow do I pay double for a quicker first reply.', fast: 'Full speed for every step. Costs about twice as much.', careful: 'Thinks first, for fiddly tasks. Not as cheap as Smart, by about half, and may answer more slowly.', saver: 'Cheapest, but may answer more slowly. Simple requests go to a smaller, less capable model.' },
  check: { long: 'A second look at long jobs before I say they are done.', always: 'A second look at every job. A little slower and dearer.', off: 'I say it is done as soon as I think it is.' },
  approval: { risky: 'Before sending, buying or deleting.', always: 'Before every click and keystroke.', never: 'I won’t check with you, even before sending or deleting.' },
};
const BROWSERS = { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox', brave: 'Brave', vivaldi: 'Vivaldi' };
let current = {}, ez = null, newest = null; // what is known about newer versions, see main/parts/updates.js

function show(s) {
  current = { ...current, ...s };
  applyTheme(current.accent, current.look);
  bob.accent = current.accent;
  $('shortcut').textContent = pretty(current.shortcut);
  $('s-key').classList.toggle('ok', !!current.hasKey);
  $('s-wake').hidden = !current.hasKey; // nothing to offer before he can do anything
  $('key').placeholder = current.hasKey ? `Saved, ending ${current.keyHint}` : 'sk-…';
  keyLabel();
  $('dropKey').hidden = !current.hasKey;
  if (current.version && !newest) $('versionSaid').textContent = `You have Bob ${current.version}`;
  for (const id of SWITCHES) $(id).checked = current[id];
  $('doze').value = String(current.doze);
  for (const id of ['budget', 'easyAfter', 'talkLimit', 'instructions', 'ownWords', 'town', 'inkSize']) if (document.activeElement !== $(id)) $(id).value = current[id];
  if (current.guessedTown) $('town').placeholder = `${current.guessedTown} (a guess)`;
  const there = [...new Set([...(current.browsers || []), current.browser].filter((k) => BROWSERS[k]))];
  $('browser').replaceChildren(new Option('The one Windows uses', ''), ...there.map((k) => new Option(BROWSERS[k], k)));
  $('browser').value = current.browser || '';
  for (const id of CHOICES) {
    for (const b of $(id).children) {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', b.dataset.v === current[id]);
    }
    if (HELP[id]) $(`${id}Help`).textContent = HELP[id][current[id]];
  }
  const natural = current.conversation === 'natural';
  if (natural && current.voice !== 'natural') $('conversationHelp').textContent = 'This needs “Natural” under How I answer. Until then we talk the quick way.';
  $('talkLine').hidden = !natural;
  $('talkHelp').textContent = `About ${Math.round(current.talkLimit / 0.05)} minutes. I say so before it runs out, and then we go on the quick way.`;
  $('easyHelp').textContent = current.easyAfter > 0 ? 'Per day. From there on I keep working, the cheapest way I can, until midnight. 0 switches this off.' : 'Off. I work the same way, however much the day has cost.';
  for (const b of $('accent').children) b.setAttribute('aria-checked', b.dataset.v === current.accent);
  for (const b of $('inkColour').children) b.setAttribute('aria-pressed', b.dataset.v === (current.inkColour || ''));
  const ink = current.inkColour || current.accent || THEMES[0].a;
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  $('sample').style.setProperty('--fill', ink);
  $('sample').classList.toggle('glass', !current.inkColour);
  $('sample').style.setProperty('--on', red * 0.299 + green * 0.587 + blue * 0.114 > 128 ? '#241138' : '#fff');
  $('sample').style.fontSize = `${current.inkSize}px`;
  ez?.show();
}

/** After credit was added the saved key is looked at once more, with nothing to type. */
function keyLabel() {
  $('saveKey').textContent = !current.hasKey ? 'Save key' : $('addCredit').hidden || $('key').value ? 'Replace key' : 'Check again';
}
$('key').oninput = keyLabel;
const pretty = (s = '') => s.replace('Control', 'Ctrl').split('+').join(' + ');
const cheer = () => {
  bob.setState('done');
  setTimeout(() => bob.setState('ready'), 1500);
};

async function set(patch) {
  const r = await call('set', patch);
  if (r.error) return show({}), r.error; // as it still is
  show(patch);
  return null;
}

/** As set, and says so when it did not work. What was typed is told that it is saved, for nothing else shows it. */
async function save(patch, said) {
  const error = await set(patch);
  if (error || said) toast(error || said);
}
const cash = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** A sum within its limits. What lies outside is brought back in, and that is said. */
const sum = (id, low, high, none) => ($(id).onchange = (e) => {
  const typed = Number(e.target.value), v = Math.max(low, Math.min(high, typed || none));
  e.target.value = v;
  save({ [id]: v }, typed !== v && `This can be from ${cash(low)} to ${cash(high)}. I set it to ${cash(v)}.`);
});

for (const { name, a, b, c } of THEMES) {
  const el = document.createElement('button');
  for (const [k, v] of Object.entries({ a, b, c })) el.style.setProperty(`--${k}`, v);
  el.dataset.v = a;
  const small = document.createElement('canvas');
  const him = new Bob(small, { size: 68, accent: a, still: true, body: 0.74 });
  him.draw(0);
  el.append(small, name);
  el.setAttribute('role', 'radio');
  el.onclick = () => (save({ accent: a }), cheer());
  $('accent').append(el);
}
for (const [name, v] of Object.entries(INKS)) {
  const el = document.createElement('button');
  el.style.setProperty('--c', v || 'var(--flow)');
  el.dataset.v = v;
  el.title = name;
  el.setAttribute('aria-label', name);
  el.onclick = () => save({ inkColour: v });
  $('inkColour').append(el);
}
// In a group of choices the arrow keys move along, as they do everywhere else.
for (const box of $('settings').querySelectorAll('[role=radiogroup]')) box.addEventListener('keydown', arrows);
for (const id of CHOICES) $(id).onclick = (e) => e.target.dataset.v && save({ [id]: e.target.dataset.v });
for (const id of SWITCHES) $(id).onchange = (e) => save({ [id]: e.target.checked });
sum('budget', 0.1, 100, 1);
sum('easyAfter', 0, 50, 0);
sum('talkLimit', 0.25, 50, 1);
$('inkSize').oninput = (e) => show({ inkSize: Number(e.target.value) });
$('inkSize').onchange = (e) => save({ inkSize: Number(e.target.value) });
$('town').onchange = (e) => save({ town: e.target.value.trim() }, 'Saved.');
$('openMeteo').onclick = (e) => (e.preventDefault(), call('weatherPage'));
$('instructions').onchange = (e) => save({ instructions: e.target.value }, 'Saved. I keep to it from now on.');
$('ownWords').onchange = (e) => save({ ownWords: e.target.value }, 'Saved. What I write for you takes after it.');
$('browser').onchange = (e) => save({ browser: e.target.value });
$('doze').onchange = (e) => save({ doze: Number(e.target.value) });
$('micId').onchange = (e) => save({ micId: e.target.value });

$('keyForm').onsubmit = async (e) => {
  e.preventDefault();
  const note = $('keyNote');
  const again = !$('addCredit').hidden && current.hasKey; // they have been away to add credit
  if (!$('key').value.trim() && !again) return $('key').focus();
  $('saveKey').disabled = true;
  $('saveKey').textContent = 'Checking…';
  bob.setState('thinking');
  const r = await call('key', $('key').value);
  $('addCredit').hidden = r.code !== 'quota';
  $('saveKey').disabled = false;
  note.className = `note ${r.ok ? 'good' : 'bad'}`;
  $('keySaid').textContent = r.ok ? 'Key works and is saved.' : r.message;
  if (r.ok) {
    $('key').value = '';
    show(await call('get'));
    cheer();
  } else {
    if (r.saved) $('key').value = '';
    show(await call('get'));
    bob.setState('error');
  }
};
$('getKey').onclick = () => call('keysPage');
$('addCredit').onclick = () => call('creditPage');
// Without a key he can do nothing, so it takes a second press.
$('dropKey').onclick = async (e) => {
  const b = e.currentTarget;
  if (b.dataset.sure) {
    await call('clearKey');
    $('keyNote').className = 'note';
    $('keySaid').textContent = 'Your key is gone from this PC.';
    $('addCredit').hidden = true;
    show(await call('get'));
    return $('key').focus();
  }
  b.dataset.sure = '1';
  b.textContent = 'Remove it? I can’t work without one';
  setTimeout(() => (delete b.dataset.sure, (b.textContent = 'Remove my key')), 4000);
};

$('shortcut').onclick = () => {
  const btn = $('shortcut');
  btn.textContent = 'Press the new keys';
  const onKey = async (e) => {
    e.preventDefault();
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
    removeEventListener('keydown', onKey, true);
    if (e.key === 'Escape') return show({});
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
    if (!mods.length) return (btn.textContent = 'Needs Ctrl, Alt or Shift');
    const key = e.code === 'Space' ? 'Space' : /^Key|^Digit/.test(e.code) ? e.code.replace(/^Key|^Digit/, '') : e.key;
    const error = await set({ shortcut: [...mods, key].join('+') });
    if (error) btn.textContent = error;
  };
  addEventListener('keydown', onKey, true);
};

// --------------------------------------------------------------- the version ---
const page = (name, data) => bobApi.invoke('home:call', { page: 'news', name, data }).then((r) => { if (!r?.ok) throw new Error(r?.message || 'I couldn’t look just now.'); return r.value; });
const visit = (name, part) => document.dispatchEvent(new CustomEvent('go', { detail: { name, part } }));
function versions(v) {
  if (!v?.version) return;
  newest = v;
  const there = v.newer && !v.doing, b = $('versionAct');
  $('versionSaid').textContent = v.doing === 'loading' ? `Fetching Bob ${v.newer?.version || ''}` : v.doing ? 'Starting the update' : there ? `Bob ${v.newer.version} is there` : `You have Bob ${v.version}`;
  $('versionHelp').textContent = v.doing === 'loading' ? `${Math.round(v.part * 100)} %. You can go on working.` : v.doing ? 'I’ll be back in a moment.' : there ? v.trouble || `You have ${v.version}. Updating takes about a minute, and I keep everything I know.` : v.looking ? 'Looking for a newer one.' : v.looked ? `The newest there is. Looked ${ago(v.looked).replace(/^(?:Just|Yesterday)/, (w) => w.toLowerCase())}.` : 'I haven’t looked for a newer one yet.';
  b.textContent = there ? (v.trouble ? 'Try again' : 'Update now') : 'Look now';
  b.classList.toggle('main', there);
  b.disabled = !!v.doing || v.looking;
}
$('versionAct').onclick = () => page(newest?.newer ? 'install' : 'check').then(versions).catch((e) => toast(e.message));
$('whatsNew').onclick = () => visit('news');
$('whatGoes').onclick = () => visit('privacy');
document.addEventListener('versions', (e) => versions(e.detail));
page('view').then(versions, () => {});

// ---------------------------------------------------------- finding things ---
ez = easier({ get: () => current, set: (patch) => save(patch), ask: (name, data) => bobApi.invoke('home:call', { page: 'easier', name, data }).then((r) => (r?.ok ? r.value : Promise.reject(new Error(r?.message || 'That didn’t work.')))) });
$('s-easier').replaceWith(ez.el);
const main = $('page'), sections = [...$('settings').querySelectorAll('section')];
// A sign and a light for each, so that the eye finds them before the words do
const SIGNS = { 's-key': ['key', 'files'], 's-wake': ['mic', 'memory'], 's-look': ['brush', 'skills'], 's-easier': ['ease', 'connections'], 's-voice': ['sound', 'web'], 's-work': ['shield', 'connections'], 's-cost': ['money', 'history'], 's-write': ['text', 'learned'], 's-you': ['memory', 'files'], 's-start': ['keys', 'web'] };
for (const s of sections) {
  const [sign, area] = SIGNS[s.id];
  s.dataset.area = area;
  s.querySelector('h2').prepend(icon(...ICONS[sign]));
}
$('wakeNote').prepend(icon(...ICONS.shield));
const trial = tryIt({ get: () => current, level: (l) => (bob.level = l) });
$('wakeTry').append(trial.el);
// Whoever goes elsewhere has stopped trying.
new IntersectionObserver(([e]) => e.isIntersecting || trial.stop()).observe($('wakeTry'));
document.addEventListener('visibilitychange', () => document.hidden && trial.stop());
$('settings').querySelector('.page-head').prepend(...scene(ICONS.settings));
$('jump').append(...sections.map((s) => {
  const a = document.createElement('a');
  a.textContent = s.dataset.short || s.querySelector('h2').textContent;
  a.href = `#${s.id}`;
  a.onclick = (e) => {
    e.preventDefault();
    if ($('find').value) search('');
    s.scrollIntoView();
  };
  return a;
}));

/** Marks the section being read. At the very end that is the last one, however short it is. */
function mark() {
  if ($('settings').hidden) return;
  const end = main.scrollTop + main.clientHeight > main.scrollHeight - 4;
  const seen = main.scrollTop < 8 ? sections[0] : end ? sections.at(-1) : sections.findLast((s) => !s.hidden && s.offsetTop - main.scrollTop < main.clientHeight * 0.45) || sections[0];
  [...$('jump').children].forEach((a, i) => (sections[i] === seen ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  const here = $('jump').children[sections.indexOf(seen)];
  $('jump').scrollLeft = here.offsetLeft + here.offsetWidth / 2 - $('jump').clientWidth / 2; // in a narrow window it is a row, longer than there is room for
}
main.addEventListener('scroll', mark, { passive: true });

function search(words) {
  $('find').value = words;
  const want = words.toLowerCase().split(/\s+/).filter(Boolean);
  document.body.classList.toggle('finding', want.length > 0);
  let hits = 0;
  for (const s of sections) {
    const title = s.querySelector('h2').textContent;
    for (const row of s.querySelectorAll('.line, .stack, #keyForm, .themes, .stage')) {
      const said = `${title} ${row.textContent} ${row.dataset.find || ''} ${row.getAttribute('aria-label') || ''}`.toLowerCase();
      const hit = !row.matches('.stage') && want.every((w) => said.includes(w));
      row.classList.toggle('hit', hit && want.length > 0);
      row.classList.toggle('miss', !hit && want.length > 0);
      hits += hit;
    }
  }
  $('none').hidden = !want.length || hits > 0;
}
$('find').oninput = (e) => search(e.target.value);
$('find').onkeydown = (e) => { // without a value: false would swallow every letter
  if (e.key === 'Escape') search('');
};
$('findAll').onclick = () => document.dispatchEvent(new CustomEvent('seek', { detail: $('find').value }));

async function listMics() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  $('micId').replaceChildren(new Option('Windows default', ''), ...mics.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
  $('micId').value = current.micId || '';
}

// The frame wears his colours too and hears of changes first: a channel has room for one listener.
document.addEventListener('settings', (e) => show(e.detail));
bobApi.on('level', (l) => (bob.level = l));
show(await call('get'));
navigator.mediaDevices.addEventListener('devicechange', listMics);
listMics();
mark();
