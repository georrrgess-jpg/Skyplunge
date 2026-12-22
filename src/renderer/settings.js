import { Bob } from './bob.js';
import { THEMES, applyTheme } from './themes.js';

const $ = (id) => document.getElementById(id);
const bob = new Bob($('bob'), { size: 196, body: 0.68 });
const call = (name, data) => bobApi.invoke(`settings:${name}`, data);

const INKS = { 'Bob’s colour': '', Red: '#FF4D5E', Yellow: '#FFD43B', Green: '#2BD576', Blue: '#3D8BFF', Purple: '#9B5CFF', Pink: '#FF5CA8', White: '#FFFFFF' };
const CHOICES = ['voice', 'pace', 'mouse', 'approval', 'units'];
const HELP = {
  voice: { natural: 'An AI voice from OpenAI. About 2¢ per minute that he talks', windows: 'The voice built into Windows. Free, but he can’t hear you while he talks', off: 'Text only' },
  pace: { smart: 'Quick first reply, then half price for the steps after it', fast: 'Full speed for every step. Costs about twice as much', careful: 'Thinks first, for fiddly tasks. Cheaper for small requests, dearer for long jobs, and may answer more slowly', saver: 'Cheapest, but may answer more slowly. Simple requests go to a smaller, less capable model' },
  approval: { risky: 'Before sending, buying or deleting', always: 'Before every click and keystroke', never: 'I won’t check with you, even before sending or deleting' },
};
let current = {};

function show(s) {
  current = { ...current, ...s };
  applyTheme(current.accent);
  bob.accent = current.accent;
  $('combo').textContent = pretty(current.shortcut);
  $('shortcut').textContent = pretty(current.shortcut);
  $('wake').disabled = !current.hasKey;
  $('s-key').classList.toggle('ok', !!current.hasKey);
  $('s-wake').hidden = !current.hasKey; // nothing to offer before he can do anything
  $('key').placeholder = current.hasKey ? `Saved, ending ${current.keyHint}` : 'sk-…';
  $('saveKey').textContent = current.hasKey ? 'Replace key' : 'Save key';
  if (current.version) $('version').textContent = `Bob ${current.version}`;
  for (const id of ['launchAtLogin', 'wakeWord']) $(id).checked = current[id];
  for (const id of ['budget', 'instructions', 'town', 'inkSize']) if (document.activeElement !== $(id)) $(id).value = current[id];
  if (current.guessedTown) $('town').placeholder = `${current.guessedTown} (a guess)`;
  for (const id of CHOICES) {
    for (const b of $(id).children) {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', b.dataset.v === current[id]);
    }
    if (HELP[id]) $(`${id}Help`).textContent = HELP[id][current[id]];
  }
  for (const b of $('accent').children) b.setAttribute('aria-checked', b.dataset.v === current.accent);
  for (const b of $('inkColour').children) b.setAttribute('aria-pressed', b.dataset.v === (current.inkColour || ''));
  const ink = current.inkColour || current.accent || THEMES[0].a;
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  $('sample').style.setProperty('--fill', ink);
  $('sample').style.setProperty('--on', red * 0.299 + green * 0.587 + blue * 0.114 > 128 ? '#241138' : '#fff');
  $('sample').style.fontSize = `${current.inkSize}px`;
}

const pretty = (s = '') => s.replace('Control', 'Ctrl').split('+').join(' + ');
const cheer = () => {
  bob.setState('done');
  setTimeout(() => bob.setState('ready'), 1500);
};

async function set(patch) {
  const r = await call('set', patch);
  if (r.error) return r.error;
  show(patch);
  return null;
}

for (const { name, a, b, c } of THEMES) {
  const el = document.createElement('button');
  for (const [k, v] of Object.entries({ a, b, c })) el.style.setProperty(`--${k}`, v);
  el.dataset.v = a;
  const small = document.createElement('canvas');
  const him = new Bob(small, { size: 68, accent: a, still: true, body: 0.74 });
  him.draw(0);
  el.append(small, name);
  el.setAttribute('role', 'radio');
  el.onclick = () => (set({ accent: a }), cheer());
  $('accent').append(el);
}
for (const [name, v] of Object.entries(INKS)) {
  const el = document.createElement('button');
  el.style.setProperty('--c', v || 'var(--flow)');
  el.dataset.v = v;
  el.title = name;
  el.setAttribute('aria-label', name);
  el.onclick = () => set({ inkColour: v });
  $('inkColour').append(el);
}
// In a group of choices the arrow keys move along, as they do everywhere else.
for (const box of document.querySelectorAll('[role=radiogroup]')) {
  box.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...box.children], at = all.indexOf(document.activeElement);
    if (!step || at < 0) return;
    e.preventDefault();
    const next = all[(at + step + all.length) % all.length];
    next.focus();
    next.click();
  });
}
for (const id of CHOICES) $(id).onclick = (e) => e.target.dataset.v && set({ [id]: e.target.dataset.v });
for (const id of ['launchAtLogin', 'wakeWord']) $(id).onchange = (e) => set({ [id]: e.target.checked });
$('budget').onchange = (e) => {
  const v = Math.max(0.1, Math.min(100, Number(e.target.value) || 1));
  e.target.value = v;
  set({ budget: v });
};
$('inkSize').oninput = (e) => show({ inkSize: Number(e.target.value) });
$('inkSize').onchange = (e) => set({ inkSize: Number(e.target.value) });
$('town').onchange = (e) => set({ town: e.target.value.trim() });
$('openMeteo').onclick = (e) => (e.preventDefault(), call('weatherPage'));
$('instructions').onchange = (e) => set({ instructions: e.target.value });
$('micId').onchange = (e) => set({ micId: e.target.value });

$('keyForm').onsubmit = async (e) => {
  e.preventDefault();
  const note = $('keyNote');
  if (!$('key').value.trim()) return $('key').focus();
  $('saveKey').disabled = true;
  $('saveKey').textContent = 'Checking…';
  bob.setState('thinking');
  const r = await call('key', $('key').value);
  $('saveKey').disabled = false;
  note.className = `note ${r.ok ? 'good' : 'bad'}`;
  note.textContent = r.ok ? 'Key works and is saved.' : r.message;
  if (r.ok) {
    $('key').value = '';
    show(await call('get'));
    cheer();
  } else {
    show({});
    bob.setState('error');
  }
};
$('getKey').onclick = () => call('keysPage');
$('wake').onclick = () => call('wake');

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

/** The first time there are two things to do and a button to press; the rest can wait. */
function firstRun(on) {
  document.body.classList.toggle('first', on);
  fitBob();
}
/** As large as there is room for him */
const narrow = matchMedia('(max-width: 760px)'), low = matchMedia('(max-height: 560px)');
const fitBob = () => bob.resize(narrow.matches ? 92 : low.matches ? 124 : document.body.classList.contains('first') ? 236 : 196);
narrow.onchange = low.onchange = fitBob;
$('more').onclick = () => {
  firstRun(false);
  $('find').focus();
};

// ---------------------------------------------------------- finding things ---
const main = document.querySelector('main'), sections = [...main.querySelectorAll('section')];
$('nav').append(...sections.map((s) => {
  const a = document.createElement('a');
  a.textContent = s.querySelector('h2').textContent;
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
  const end = main.scrollTop + main.clientHeight > main.scrollHeight - 4;
  const seen = main.scrollTop < 8 ? sections[0] : end ? sections.at(-1) : sections.findLast((s) => s.offsetTop - main.scrollTop < main.clientHeight * 0.3) || sections[0];
  [...$('nav').children].forEach((a, i) => (sections[i] === seen ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  const here = $('nav').children[sections.indexOf(seen)];
  $('nav').scrollLeft = here.offsetLeft + here.offsetWidth / 2 - $('nav').clientWidth / 2; // in a narrow window it is a row, longer than there is room for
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
$('find').onkeydown = (e) => e.key === 'Escape' && search('');

async function listMics() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  $('micId').replaceChildren(new Option('Windows default', ''), ...mics.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
  $('micId').value = current.micId || '';
}

addEventListener('mousemove', (e) => {
  const at = $('bob').getBoundingClientRect();
  bob.lookAt((e.clientX - at.x - at.width / 2) / 380, (e.clientY - at.y - at.height / 2) / 300);
});
$('bob').onclick = () => bob.poke();
bobApi.on('settings', show);
bobApi.on('level', (l) => (bob.level = l));
show(await call('get'));
bob.setState('wave');
setTimeout(() => bob.setState('ready'), 2200);
firstRun(!current.onboarded);
if (current.onboarded) {
  $('hello').textContent = 'Hey, it’s Bob.';
  $('intro').textContent = 'Try “open YouTube in Chrome”, “what’s the weather?” or “draw me a cat”.';
}
navigator.mediaDevices.addEventListener('devicechange', listMics);
listMics();
mark();
