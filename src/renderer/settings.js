import { Bob } from './bob.js';

const $ = (id) => document.getElementById(id);
const bob = new Bob($('bob'), { size: 210 });
const call = (name, data) => bobApi.invoke(`settings:${name}`, data);

const COLOURS = { Amber: '#FFB020', Coral: '#FF8A65', Rose: '#FF8FB1', Mint: '#5FD9A0', Sky: '#62BDFF', Lilac: '#B79CFF' };
const HELP = {
  voice: { natural: 'An AI voice from OpenAI. About 2¢ per minute that he talks', windows: 'The voice built into Windows. Free, but he can’t hear you while he talks', off: 'Text only' },
  pace: { fast: 'Quickest replies', careful: 'Thinks before each step. Slower, better at fiddly tasks', saver: 'About half the cost, a little slower' },
  approval: { risky: 'Before sending, buying or deleting', always: 'Before every click and keystroke', never: 'I won’t check with you, even before sending or deleting' },
};
let current = {};

function show(s) {
  current = { ...current, ...s };
  document.documentElement.style.setProperty('--bob', current.accent);
  bob.accent = current.accent;
  $('combo').textContent = pretty(current.shortcut);
  $('shortcut').textContent = pretty(current.shortcut);
  $('wake').disabled = !current.hasKey;
  $('key').placeholder = current.hasKey ? `Saved, ending ${current.keyHint}` : 'sk-…';
  $('saveKey').textContent = current.hasKey ? 'Replace key' : 'Save key';
  if (current.version) $('version').textContent = `Bob ${current.version}`;
  for (const id of ['launchAtLogin']) $(id).checked = current[id];
  for (const id of ['budget', 'instructions']) if (document.activeElement !== $(id)) $(id).value = current[id];
  for (const id of ['voice', 'pace', 'mouse', 'approval']) {
    for (const b of $(id).children) {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', b.dataset.v === current[id]);
    }
    if (HELP[id]) $(`${id}Help`).textContent = HELP[id][current[id]];
  }
  for (const b of $('accent').children) b.setAttribute('aria-pressed', b.dataset.v === current.accent);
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

for (const [name, v] of Object.entries(COLOURS)) {
  const b = document.createElement('button');
  b.style.setProperty('--c', v);
  b.dataset.v = v;
  b.title = name;
  b.setAttribute('aria-label', name);
  b.onclick = () => (set({ accent: v }), cheer());
  $('accent').append(b);
}
for (const id of ['voice', 'pace', 'mouse', 'approval']) $(id).onclick = (e) => e.target.dataset.v && set({ [id]: e.target.dataset.v });
for (const id of ['launchAtLogin']) $(id).onchange = (e) => set({ [id]: e.target.checked });
$('budget').onchange = (e) => {
  const v = Math.max(0.1, Math.min(100, Number(e.target.value) || 1));
  e.target.value = v;
  set({ budget: v });
};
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

async function listMics() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  $('micId').replaceChildren(new Option('Windows default', ''), ...mics.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
  $('micId').value = current.micId || '';
}

addEventListener('mousemove', (e) => bob.lookAt((e.clientX - 150) / 320, (e.clientY - 230) / 260));
bobApi.on('settings', show);
bobApi.on('level', (l) => (bob.level = l));
show(await call('get'));
if (current.onboarded) {
  $('hello').textContent = 'Hey, it’s Bob.';
  $('intro').textContent = 'Try “open Spotify”, “show me how to crop this” or “find me a flight to Montreal”.';
}
navigator.mediaDevices.addEventListener('devicechange', listMics);
listMics();
