// The settings page of Bob's window: one part at a time beside a list of them, and a search over all. home.js has put
// settings.html in place before it loads this, once. The browser keeps a module that failed as failed for good, so nothing
// that can fail for a moment stands outside of a function here: init() reads the settings and may be asked again.
import { Bob } from './bob.js';
import { THEMES, applyTheme } from './themes.js';
import { bob } from './home/him.js';
import { ago, arrive, arrows, button, empty, flow, h, icon, keys, marker, notice, scene, toast } from './home/kit.js';
import { held, part, swapText } from './motion.js';
import { onEase } from './ease.js';
import { ICONS } from './icons.js';
import { tryIt } from './wake-try.js';
import { easier } from './settings-easier.js';
import { BROWSERS, HELP, INKS } from './settings-parts.js';
import { showTrouble } from './settings-trouble.js';
import { showTold } from './settings-told.js';
import { atMouse } from './settings-ring.js';

const $ = (id) => document.getElementById(id);
const call = (name, data) => bobApi.invoke(`settings:${name}`, data);

const CHOICES = ['liveStyle', 'voice', 'listening', 'conversation', 'pace', 'mouse', 'approval', 'check', 'critic', 'forward', 'units', 'look', 'wakeEase', 'callMe', 'ends'], SWITCHES = ['narrate', 'craftOpen', 'claudeCode', 'suggest', 'proof', 'proofCloud', 'marks', 'rewriteStrip', 'liveOffer', 'launchAtLogin', 'wakeWord', 'wakeBare', 'wakeSound', 'learning', 'quicker', 'sayTimes', 'share', 'goOn', 'readAll', 'updates'];
let current = {}, ez = null, mouse = null, often = null, newest = null; // what is known about newer versions, see main/parts/updates.js
const drafts = new Set(); // a settings broadcast must not overwrite a pending or failed text edit

// He himself stands beside the way to his colors, so that one sees what they are now.
const small = document.createElement('canvas'), me = new Bob(small, { size: 44, still: true, body: 0.74 });
small.setAttribute('aria-hidden', 'true');
$('styleEditor').closest('.line').prepend(small);

function show(s) {
  current = { ...current, ...s };
  applyTheme(current.accent, current.look);
  bob.accent = current.accent;
  $('shortcut').replaceChildren(keys(current.shortcut || ''));
  $('shortcut').setAttribute('aria-label', `Change the shortcut, now ${pretty(current.shortcut)}`);
  $('s-key').classList.toggle('ok', !!current.hasKey);
  $('s-wake').hidden = !current.hasKey; // nothing to offer before he can do anything
  $('jump').querySelector('[href="#s-wake"]')?.toggleAttribute('hidden', !current.hasKey);
  $('key').placeholder = !current.hasKey ? 'sk-…' : current.keyHint ? `Saved, ending ${current.keyHint}` : 'Saved';
  keyLabel();
  $('dropKey').hidden = !current.hasKey;
  if (current.version && !newest) $('versionSaid').textContent = `You have Bob ${current.version}`;
  for (const id of SWITCHES) $(id).checked = current[id];
  $('mannerNow').textContent = mannerWords(current.mannerSaid || '');
  $('doze').value = String(current.doze);
  for (const [id, one] of [['askOverMinutes', 'minute'], ['askOverCents', 'cent']]) {
    // A limit that they have named by voice may be none of those that stand here.
    const box = $(id), v = String(current[id] || 0);
    if (![...box.options].some((o) => o.value === v)) box.add(new Option(`Over ${v} ${one}s`, v), 1);
    box.value = v;
  }
  // Which ones there are is asked only once the page is looked at. Until then the chosen one stands there without its name.
  if (current.micId && ![...$('micId').options].some((o) => o.value === current.micId)) $('micId').add(new Option('The one you chose', current.micId));
  $('micId').value = current.micId || '';
  for (const id of ['budget', 'easyAfter', 'talkLimit', 'instructions', 'ownWords', 'town', 'inkSize']) {
    if (!drafts.has(id) && document.activeElement !== $(id)) $(id).value = current[id];
  }
  if (current.guessedTown) $('town').placeholder = `${current.guessedTown} (a guess)`;
  const there = [...new Set([...(current.browsers || []), current.browser].filter((k) => BROWSERS[k]))];
  $('browser').replaceChildren(new Option('The one Windows uses', ''), ...there.map((k) => new Option(BROWSERS[k], k)));
  $('browser').value = current.browser || '';
  $('liveStyle').lastElementChild.hidden = !current.liveOwn?.speed; // nothing of theirs before they have turned something
  for (const id of CHOICES) {
    // What goes by a pace of before has the step that is nearest to it, and keeps the pace until another is pressed.
    const is = id === 'pace' ? { careful: 'best' }[current.pace] || current.pace : id === 'liveStyle' ? current.liveStyle || { steady: 'calm', quick: 'quick' }[current.liveSpeed] || 'natural' : current[id];
    for (const b of $(id).children) {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', b.dataset.v === is);
    }
    if (HELP[id]) $(`${id}Help`).textContent = HELP[id][id === 'pace' ? current.pace : is];
  }
  const natural = current.conversation === 'natural';
  if (natural && current.voice !== 'natural') $('conversationHelp').textContent = 'This needs “Natural” under How I answer. Until then we talk the quick way.';
  $('talkLine').hidden = !natural;
  $('talkHelp').textContent = `About ${Math.round(current.talkLimit / 0.05)} minutes. I say so before it runs out, and then we go on the quick way.`;
  $('easyHelp').textContent = current.easyAfter > 0 ? 'Per day. From there on I keep working, the cheapest way I can, until midnight. 0 switches this off.' : 'Off. I work the same way, however much the day has cost.';
  me.accent = current.accent;
  me.draw(0);
  for (const b of $('inkColour').children) b.setAttribute('aria-pressed', b.dataset.v === (current.inkColour || ''));
  const ink = current.inkColour || current.accent || THEMES[0].a;
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  $('sample').style.setProperty('--fill', ink);
  $('sample').classList.toggle('glass', !current.inkColour);
  $('sample').style.setProperty('--on', red * 0.299 + green * 0.587 + blue * 0.114 > 128 ? '#241138' : '#fff');
  $('sample').style.fontSize = `${current.inkSize}px`;
  ez?.show();
  // One Tab stop per choice. Arrow keys already move and select within the group.
  for (const group of $('settings').querySelectorAll('[role=radiogroup]')) {
    const chosen = group.querySelector('[aria-checked=true]') || group.firstElementChild;
    for (const b of group.children) b.tabIndex = b === chosen ? 0 : -1;
  }
  usual();
  often?.show();
  mouse?.show();
}

/** What was changed can be seen, and goes back with one press. main.js sends what is usual along with the settings. */
const PLAIN = [...CHOICES, ...SWITCHES, 'ring', 'ringSigns', 'askMenu', 'doze', 'askOverMinutes', 'askOverCents', 'easyAfter', 'budget', 'talkLimit', 'inkSize', 'textSize', 'contrast', 'typeface', 'motion', 'glass', 'seen', 'captions', 'captionSize', 'captionLook', 'captionPlace', 'captionLines', 'flash', 'signalSounds', 'voiceSpeed', 'voiceVolume', 'patience', 'stay', 'roomy', 'describe', 'readerSays'].filter((id) => id !== 'launchAtLogin');
function usual() {
  for (const id of PLAIN) {
    const row = $(id)?.closest('.line');
    if (!row) continue;
    const other = !!current.usual && id in current.usual && current[id] !== current.usual[id];
    if (other === row.classList.contains('changed')) continue;
    row.classList.toggle('changed', other);
    if (!other) row.querySelector('.usual')?.remove();
    else {
      if (row.tagName === 'LABEL') row.htmlFor = id; // or its first button would count as what it names
      row.querySelector('small').after(h('button', { type: 'button', class: 'link usual', onclick: (e) => (e.preventDefault(), save({ [id]: current.usual[id] }), $(id).focus?.()) }, 'Back to usual'));
    }
  }
}

/** After credit was added the saved key is looked at once more, with nothing to type. */
function keyLabel() {
  if ($('saveKey').disabled) return;
  $('saveKey').textContent = !current.hasKey ? 'Save key' : $('key').value ? 'Replace key' : $('addCredit').hidden ? 'Check key' : 'Check again';
}
const keyHelp = $('keySaid').textContent;
$('key').oninput = () => {
  keyLabel();
  if ($('keyNote').classList.contains('good')) keyNote(keyHelp);
};
const pretty = (s = '') => s.replace('Control', 'Ctrl').split('+').join(' + ');
const cheer = () => {
  bob.setState('done');
  setTimeout(() => bob.setState('ready'), 1500);
};

async function set(patch) {
  const failed = 'I couldn’t save that change. Please try again.';
  const r = await call('set', patch).catch(() => ({ error: failed }));
  if (!r || (r.ok === false && !r.error)) return show({}), failed;
  if (r.error) return show({}), r.error; // as it still is
  show(patch);
  return null;
}

/** As set, and says so when it did not work. What was typed is told that it is saved, for nothing else shows it. */
async function save(patch, said) {
  const error = await set(patch);
  if (error || said) toast(error || said);
  // A focused spinner or slider normally keeps its value across broadcasts.
  // A failed write must restore even the control still holding focus.
  const active = document.activeElement;
  if (error && active.matches('input[type=number], #inkSize') && Number(active.value) === patch[active.id]) active.value = current[active.id];
  return !error;
}
const cash = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** A sum within its limits. What lies outside is brought back in, and that is said. */
const sum = (id, low, high, none) => ($(id).onchange = (e) => {
  const typed = Number(e.target.value), v = Math.max(low, Math.min(high, typed || none));
  e.target.value = v;
  save({ [id]: v }, typed !== v && `This can be from ${cash(low)} to ${cash(high)}. I set it to ${cash(v)}.`);
});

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
sum('budget', 0.1, 100, 5);
sum('easyAfter', 0, 50, 0);
sum('talkLimit', 0.25, 50, 5);
$('inkSize').oninput = (e) => { $('sample').style.fontSize = `${e.target.value}px`; };
$('inkSize').onchange = (e) => save({ inkSize: Number(e.target.value) });
onEase(() => current.usual && show({}));
// A text field fires change on blur. Keep its draft through that blur, with a
// retry next to the field until the same edit is acknowledged.
function keepText(id, said) {
  const field = $(id);
  let request = 0, retry, pending;
  async function write() {
    if (pending === field.value) return; // pressing Retry may also have blurred the field
    const mine = ++request, value = field.value;
    pending = value;
    drafts.add(id);
    const error = await set({ [id]: id === 'town' ? value.trim() : value });
    if (mine !== request) return;
    pending = undefined;
    if (value !== field.value) return;
    if (!error) {
      drafts.delete(id);
      retry?.remove();
      field.removeAttribute('aria-describedby');
      if (document.activeElement !== field) field.value = current[id];
      return toast(said);
    }
    retry ||= h('div', { class: 'save-retry' }, h('span', { id: id + '-error', role: 'status' }),
      button('Try again', () => { field.focus(); write(); }));
    field.closest('label').after(retry);
    field.setAttribute('aria-describedby', id + '-error');
    retry.firstChild.textContent = error + ' Your edit is still here.';
  }
  field.onchange = write;
}
keepText('town', 'Saved.');
$('openMeteo').onclick = (e) => (e.preventDefault(), call('weatherPage'));
keepText('instructions', 'Saved. I keep to it from now on.');
keepText('ownWords', 'Saved. What I write for you takes after it.');
$('browser').onchange = (e) => save({ browser: e.target.value });
$('doze').onchange = (e) => save({ doze: Number(e.target.value) });
for (const id of ['askOverMinutes', 'askOverCents']) $(id).onchange = (e) => save({ [id]: Number(e.target.value) });
$('micId').onchange = (e) => save({ micId: e.target.value });

function keyNote(text, kind = '') {
  $('keyNote').className = `note ${kind}`.trim();
  $('keySaid').textContent = text;
}

// Service diagnostics and local write failures can include a key or a full
// file path. Keep the helpful account errors, never echo those details.
const keyMessage = (text) => /\bsk-[\w-]{6,}|[a-z]:\\|\\\\[^\\]+\\/i.test(text) ? 'There was a problem with your key. Please try again.' : text;

// Checking and removing are mutually exclusive. An IPC failure may contain
// private data, so only display a message meant for this form.
async function changeKey(action) {
  const field = $('key'), save = $('saveKey'), drop = $('dropKey'), removing = action === 'clearKey';
  if (save.disabled) return;
  const submitted = field.value;
  if (document.activeElement === save || document.activeElement === drop) field.focus({ preventScroll: true });
  cancelRemoval();
  save.disabled = drop.disabled = true;
  if (removing) drop.textContent = 'Removing…';
  else save.textContent = 'Checking…';
  keyNote(removing ? 'Removing the saved key…' : 'Checking with OpenAI…');
  bob.setState('thinking');
  try {
    const result = await call(action, removing ? undefined : submitted);
    if (removing) {
      if (result?.error || result?.ok === false) throw Error();
      show(await call('get').catch(() => ({ hasKey: false, keyHint: '' })));
      $('addCredit').hidden = true;
      keyNote(current.hasKey ? 'Your saved key was removed. Another key is still available.' : 'Your key is gone from this PC.');
      bob.setState('ready');
      return;
    }
    const { ok, saved, code, message, but } = result;
    $('addCredit').hidden = code !== 'quota';
    if (ok || saved) {
      if (field.value === submitted) field.value = '';
      // Main broadcasts the change as well. A failed refresh must not turn
      // an acknowledged save into an invitation to submit the same key again.
      show(await call('get').catch(() => ({ hasKey: true, keyHint: '' })));
    }
    if (!ok) {
      keyNote(keyMessage(message) || 'I couldn’t check your key. Please try again.', 'bad');
      bob.setState('error');
    } else if (but) {
      keyNote(`The key is right and saved. ${keyMessage(but)}`, 'bad');
      bob.setState('ready');
    } else {
      keyNote(field.value ? 'The submitted key is saved. Your new edit hasn’t been checked.' : 'Key works and is saved.', 'good');
      cheer();
    }
  } catch {
    keyNote(removing ? 'I couldn’t confirm the key was removed. Please try again.' : 'I couldn’t check your key. Please try again.', 'bad');
    bob.setState('error');
  } finally {
    save.disabled = drop.disabled = false;
    drop.textContent = 'Remove my key';
    keyLabel();
  }
}
$('keyForm').onsubmit = (e) => {
  e.preventDefault();
  if ($('saveKey').disabled) return;
  if (!$('key').value.trim() && !current.hasKey) {
    keyNote('Enter an OpenAI key first.', 'bad');
    return $('key').focus();
  }
  changeKey('key');
};
$('getKey').onclick = () => call('keysPage');
$('addCredit').onclick = () => call('creditPage');
// Without a key he can do nothing, so it takes a second press.
$('dropKey').onclick = (e) => {
  const b = e.currentTarget;
  if (b.dataset.sure) return changeKey('clearKey');
  b.dataset.sure = '1';
  b.textContent = 'Remove it? I can’t work without one';
};
// The question stays until it is answered, left or taken back with Escape.
function cancelRemoval() {
  delete $('dropKey').dataset.sure;
  $('dropKey').textContent = 'Remove my key';
}
$('dropKey').onblur = cancelRemoval;
$('dropKey').onkeydown = (e) => {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  if (e.key === 'Escape' && e.currentTarget.dataset.sure) e.stopPropagation(), cancelRemoval();
};

// The new keys are pressed on the button itself. Escape, or going elsewhere, leaves things as they were.
const KEYS_HELP = $('shortcutHelp').textContent;
let takes = null;
$('shortcut').onclick = () => {
  if (takes) return;
  const btn = $('shortcut'), help = $('shortcutHelp'), hear = (words, bad) => ((help.textContent = words), help.classList.toggle('bad', !!bad));
  const over = (words) => (removeEventListener('keydown', takes, true), btn.removeEventListener('blur', left), (takes = null), btn.classList.remove('takes'), show({}), hear(words || KEYS_HELP, !!words));
  const left = () => over();
  takes = async (e) => {
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return over();
    const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return void (mods.length && btn.replaceChildren(keys(`${mods.join('+')}+…`)));
    if (!mods.length || (mods.length === 1 && mods[0] === 'Shift' && e.key.length === 1)) return hear('Hold Ctrl or Alt as well, so that it does not get in the way when you type.', true);
    const key = e.code === 'Space' ? 'Space' : /^Key|^Digit/.test(e.code) ? e.code.replace(/^Key|^Digit/, '') : e.key.replace(/^Arrow/, '');
    const error = await set({ shortcut: [...mods, key].join('+') });
    over(error);
    if (!error) toast(`${pretty(current.shortcut)} wakes me from now on.`);
  };
  btn.classList.add('takes');
  btn.replaceChildren('Press the new keys');
  hear('Hold Ctrl or Alt and press another key. Esc leaves it as it is.');
  btn.addEventListener('blur', left);
  addEventListener('keydown', takes, true);
};

// --------------------------------------------------------------- the version ---
const page = (name, data) => bobApi.invoke('home:call', { page: 'news', name, data }).then((r) => { if (!r?.ok) throw new Error(r?.message || 'I couldn’t look just now.'); return r.value; });
/** What holds for all that he writes, in a few words. */
const mannerWords = (words) => (words ? `${words[0].toUpperCase()}${words.slice(1)}, for all that I write, rewrite and type for you.` : 'As your text is. Choose how simple or how expert I write, and which English.');
const visit = (name, part) => document.dispatchEvent(new CustomEvent('go', { detail: { name, part } }));
function versions(v) {
  if (!v?.version) return;
  newest = v;
  const there = v.newer && !v.doing, b = $('versionAct');
  $('versionSaid').textContent = v.doing === 'loading' ? `Fetching Bob ${v.newer?.version || ''}` : v.doing ? 'Starting the update' : there ? `Bob ${v.newer.version} is ready to install` : `You have Bob ${v.version}`;
  $('versionHelp').textContent = v.doing === 'loading' ? `${Math.round(v.part * 100)} %. You can go on working.` : v.doing ? 'I’ll be back in a moment.' : there ? v.trouble || `You have ${v.version}. Updating takes about a minute, and I keep everything I know.` : v.looking ? 'Looking for a newer one.' : v.looked ? `The newest there is. Looked ${ago(v.looked).replace(/^(?:Just|Yesterday)/, (w) => w.toLowerCase())}.` : 'I haven’t looked for a newer one yet.';
  b.textContent = there ? (v.trouble ? 'Try again' : 'Update now') : 'Check for updates';
  b.classList.toggle('main', !!there);
  b.disabled = !!v.doing || v.looking;
}
$('versionAct').onclick = () => page(newest?.newer ? 'install' : 'check').then(versions).catch((e) => toast(e.message));
$('whatsNew').onclick = () => visit('news');
$('openWriting').onclick = () => visit('writing');
$('openManner').onclick = () => visit('writing', { open: 'manner' });
$('openStudio').onclick = () => visit('studio', 'programs');
$('openProof').onclick = () => visit('proof');
$('openTemplates').onclick = () => visit('templates');
$('penOpen').onclick = () => bobApi.invoke('home:call', { page: 'typing', name: 'open' }).then((r) => r?.ok || toast('I couldn’t open the controls just now.'));
$('openCost').onclick = () => visit('coach');
$('whatGoes').onclick = () => visit('privacy');
document.addEventListener('versions', (e) => versions(e.detail));
page('view').then(versions, () => {});

// --------------------------------------------------- one part at a time ---
ez = easier($('s-easier'), { keysAt: $('s-keys'), get: () => current, set: (patch) => save(patch), ask: (name, data) => bobApi.invoke('home:call', { page: 'easier', name, data }).then((r) => (r?.ok ? r.value : Promise.reject(new Error(r?.message || 'That didn’t work.')))) });
mouse = atMouse($('s-ring'), { get: () => current, set: (patch) => save(patch), ask: (name, data) => bobApi.invoke('home:call', { page: 'ring', name, data }).then((r) => { if (!r?.ok) throw new Error(r?.message || 'That didn’t work.'); return r.value; }) });
const main = $('page'), sections = [...$('settings').querySelectorAll(':scope > section')];
// A sign for each, so that the eye finds them in the list before the words do
const SIGNS = { 's-often': ['settings'], 's-look': ['brush'], 's-voice': ['sound'], 's-wake': ['mic'], 's-work': ['hand'], 's-write': ['text'], 's-cost': ['money'], 's-you': ['person'], 's-easier': ['ease'], 's-ring': ['ring'], 's-key': ['key'], 's-keys': ['keyboard'], 's-start': ['gift'] };
/** What stands together under one name in the list. */
const TOGETHER = { 's-key': ['s-key', 's-keys', 's-start'] }, NAMES = { 's-often': 'Often changed', 's-wake': 'Hey Bob', 's-key': 'Keys and updates' };
const heading = $('settings').querySelector('.page-head');
heading.prepend(...scene(ICONS.settings));
// The static sound wave follows the chosen accent. No animation runs at rest.
const envelope = [4,8,12,7,15,23,36,27,12,9,18,32,50,43,21,14,10,23,38,25,13,9,17,30,52,62,45,26,19,11,6,12,24,34,22,11,7,16,9,4];
heading.append(h('div', { class: 'voice-print', 'aria-hidden': 'true' }, envelope.map(height => h('i', { style: 'height:' + height + 'px' }))));
$('wakeNote').prepend(icon(...ICONS.shield));
const trial = tryIt({ get: () => current, level: (l) => (bob.level = l) });
$('wakeTry').append(trial.el);
// Whoever goes elsewhere has stopped trying.
new IntersectionObserver(([e]) => e.isIntersecting || trial.stop()).observe($('wakeTry'));
document.addEventListener('visibilitychange', () => document.hidden && trial.stop());

/** The few that people change most, on top of all: the same rows as in the parts below, whose controls they press. */
function showOften(box) {
  const pairs = ['micId', 'voice', 'pace', 'look'].map((id) => {
    const of = $(id), row = of.closest('.line').cloneNode(true), mine = row.querySelector(`#${id}`);
    for (const el of [row, ...row.querySelectorAll('[id]')]) el.removeAttribute('id');
    row.querySelector('.usual')?.remove();
    row.classList.remove('changed');
    const sign = { micId: 'mic', voice: 'sound', pace: 'money', look: 'moon' }[id];
    row.querySelector('span').prepend(h('i', { class: 'setting-symbol', 'aria-hidden': 'true' }, icon(...ICONS[sign])));
    if (mine.matches('select')) mine.onchange = () => ((of.value = mine.value), of.onchange({ target: of }));
    else {
      mine.onclick = (e) => e.target.dataset.v && [...of.children].find((b) => b.dataset.v === e.target.dataset.v).click();
      mine.addEventListener('keydown', arrows);
    }
    return { of, row, mine, help: row.querySelector('small') };
  });
  const keyless = h('div', {});
  const links = [
    ['s-key', 'keyboard', 'Wake shortcut', () => (current.shortcut || 'Off').replace('Control', 'Ctrl').replaceAll('+', ' + ')],
    ['s-wake', 'mic', 'Hey Bob', () => current.wakeWord ? 'Listening enabled' : 'Off'],
    ['s-work', 'hand', 'Ask before acting', () => ({ always: 'Every step', risky: 'Risky steps', never: 'Never' }[current.approval] || 'Risky steps')],
  ].map(([id, sign, title, value]) => {
    const readout = h('span', {});
    const open = () => {
      turn(id);
      const head = $(id).querySelector('h2');
      head.tabIndex = -1;
      head.focus({ preventScroll: true });
    };
    return { readout, value, jump: h('button', { class: 'setting-jump', onclick: open },
      icon(...ICONS[sign]), h('small', {}, title), readout, icon('M9 6l6 6-6 6')) };
  });
  box.append(h('h2', {}, 'Often changed'), keyless, h('div', { class: 'card' }, ...pairs.map((p) => p.row)),
    h('div', { class: 'setting-links', role: 'group', 'aria-label': 'More settings' }, links.map(x => x.jump)));
  return {
    rowOf: (id) => pairs.find((p) => p.of.id === id).row, keyless,
    show() {
      for (const item of links) item.readout.textContent = item.value();
      for (const { of, mine, help } of pairs) {
        help.textContent = of.closest('.line').querySelector('small').textContent;
        if (mine.matches('select')) mine.replaceChildren(...[...of.options].map((o) => o.cloneNode(true))), (mine.value = of.value);
        else [...of.children].forEach((b, i) => (mine.children[i].setAttribute('role', 'radio'), mine.children[i].setAttribute('aria-checked', b.getAttribute('aria-checked')), (mine.children[i].tabIndex = b.tabIndex)));
      }
      if (!!current.hasKey === !keyless.firstChild) return;
      keyless.replaceChildren(...(current.hasKey ? [] : [notice({ what: 'I have no OpenAI key yet', means: 'With one I can think. It takes about two minutes, and you pay OpenAI only for what you use.', acts: [button('Add your key', () => (turn('s-key'), $('key').focus()), 'flow')] })]));
    },
  };
}
often = showOften($('s-often'));

/** The parts of the list, each with the blocks of the page that it shows. */
const parts = [$('s-often'), ...sections.filter((s) => !TOGETHER['s-key'].slice(1).includes(s.id))].map((first) => ({ id: first.id, blocks: (TOGETHER[first.id] || [first.id]).map($), name: NAMES[first.id] || first.querySelector('h2').textContent }));
const partOf = (el) => parts.find((p) => p.blocks.some((b) => b.contains(el)));
let here = parts[0], searching = false;
const links = parts.map((p) => h('a', { href: `#${p.id}`, onclick: (e) => {
  e.preventDefault();
  if ($('find').value) search('');
  turn(p.id);
  if (e.detail) return;
  const head = p.blocks[0].querySelector('h2'); // the keyboard goes along
  head.tabIndex = -1;
  head.focus({ preventScroll: true });
} }, icon(...ICONS[SIGNS[p.id][0]]), h('span', {}, p.name)));
$('jump').append(...links);
// Compact windows get a complete list instead of half a tab at the edge.
const chapter = h('select', { class: 'input setting-chapter', 'aria-label': 'Settings section',
  onchange: event => turn(event.target.value) }, parts.map(p => h('option', { value: p.id }, p.name)));
$('jump').after(chapter);
const glide = marker($('jump'), () => $('jump').querySelector('[aria-current]'));

/** Shows one part. The others stay in the page, out of sight and out of the way, so that the search and Ctrl K find what is in them. */
function turn(id) {
  const to = partOf($(id));
  if (!to) return;
  const other = to !== here, by = Math.sign(parts.indexOf(to) - parts.indexOf(here));
  const goes = other && !searching && main.contains(to.blocks[0]) && !document.body.classList.contains('finding') ? here.blocks.map(held) : []; // a chapter goes the way the list goes
  here = to;
  const finding = document.body.classList.contains('finding'); // then all of them are open
  for (const p of parts) for (const b of p.blocks) b.inert = p !== here && !finding;
  $('told').inert = here !== parts[0];
  parts.forEach((p, i) => (p === here && !finding ? links[i].setAttribute('aria-current', 'true') : links[i].removeAttribute('aria-current')));
  chapter.value = here.id;
  lead();
  if (other) main.scrollTop = 0;
  if (!goes.some(Boolean)) return;
  for (const old of goes) part(old, { y: by * -7, time: 90 });
  for (const b of here.blocks) arrive(b, { y: by * 10, delay: 20 });
}
/** The mark in the list goes to the part that is open. */
function lead() {
  const link = links[parts.indexOf(here)];
  glide();
  $('jump').scrollLeft = link.offsetLeft + link.offsetWidth / 2 - $('jump').clientWidth / 2; // in a narrow window it is a row, longer than there is room for
}
// Bob and Ctrl K lead to a setting by its name: home.js scrolls to a part, or lights up a row. What holds it opens first.
for (const s of [...sections, $('s-often')]) s.scrollIntoView = (how) => (turn(s.id), Element.prototype.scrollIntoView.call(s, how));
new MutationObserver((all) => {
  const row = all.find((m) => m.target.classList.contains('found') && !/\bfound\b/.test(m.oldValue))?.target, block = row && partOf(row);
  if (!block || block === here) return;
  turn(block.id);
  row.scrollIntoView({ block: 'center' });
  if (!document.querySelector('dialog[open]')) row.querySelector('[role=radio][tabindex="0"], input, select, textarea, button:not(.usual)')?.focus({ preventScroll: true });
}).observe($('settings'), { subtree: true, attributeFilter: ['class'], attributeOldValue: true });

$('showKeys').onclick = () => {
  const open = $('allKeys').hidden;
  $('allKeys').hidden = !open;
  $('showKeys').setAttribute('aria-expanded', String(open));
  $('showKeys').textContent = open ? 'Hide them' : 'Show all keys';
};

// ---------------------------------------------------------- finding things ---
/** What is set on a page of its own. Only the search shows these. */
const ELSEWHERE = [
  ['Check a link', 'Warns you of pages and messages that look like a trick.', 'guard', 'scam guard phishing fraud safe links warning'],
  ['Browser link', 'Which sites I may work on in your own browser, and what I read there today.', 'browserlink', 'extension chrome edge firefox sites permissions tabs activity'],
  ['Photo search', 'Whether I go through your photos, in which folders, and face groups.', 'photos', 'pictures album faces people duplicates'],
  ['Rewind', 'Whether I keep the words that were on your screen, and for how long.', 'rewind', 'screen history find again'],
  ['What I know about you', 'Read it, change it, or switch remembering off.', 'memory', 'remember forget facts names'],
  ['Your accounts', 'Your calendar, mail and files elsewhere.', 'connections', 'google microsoft outlook gmail calendar connect sign in'],
  ['What leaves this PC', 'And when, and what stays.', 'privacy', 'data send openai security'],
];
$('s-else').append(h('h2', {}, 'On other pages'), h('div', { class: 'card' }, ...ELSEWHERE.map(([name, text, to, find]) => h('div', { class: 'line', 'data-find': find }, h('span', {}, name, h('small', {}, text)), button('Open', () => visit(to))))));

/** Two letters in a row that both have: enough to find what was meant behind a slip of the keys. */
const pairsOf = (text) => new Set([...text.toLowerCase().matchAll(/(?=(\p{L}{2}))/gu)].map((m) => m[1]));
/** The three settings that come nearest to words no setting has, or else those most people look for. */
function nearest(words) {
  const want = pairsOf(words), rows = [...$('settings').querySelectorAll('section:not([hidden]) .line:not([hidden]) > span:first-child')];
  const likely = rows.map((x) => {
    const name = [...x.childNodes].filter((n) => n.nodeType === 3 || n.nodeName === 'B' || n.nodeName === 'SPAN').map((n) => n.textContent).join('').trim(), has = pairsOf(name);
    return { name, at: x.closest('.line'), fits: has.size ? [...want].filter((p) => has.has(p)).length / Math.max(want.size, 1) : 0 };
  }).filter((x) => x.name && x.fits >= 0.4).sort((a, b) => b.fits - a.fits);
  const picked = [...new Map(likely.map((x) => [x.name, x])).values()].slice(0, 3);
  return picked.length ? picked : ['s-look', 's-voice', 's-easier'].map((id) => ({ name: $(id).querySelector('h2').textContent, at: $(id) }));
}
const nothing = (words) => empty(`No setting for “${words.slice(0, 40)}”`, 'Perhaps you mean one of these.', {
  mark: icon(...ICONS.search),
  act: h('span', { class: 'near' }, ...nearest(words).map((x) => button(x.name, () => {
    search('');
    turn(partOf(x.at).id);
    const section = x.at.matches('section');
    const target = section ? x.at.querySelector('h2') : x.at.querySelector('[role=radio][aria-checked=true], input, select, textarea') || x.at.querySelector('button:not(.usual)');
    if (target && section) target.tabIndex = -1;
    target?.focus({ preventScroll: true });
    x.at.scrollIntoView({ block: section ? 'start' : 'center' });
    if (section) return;
    x.at.classList.add('found');
    setTimeout(() => x.at.classList.remove('found'), 1800);
  }))),
  says: [button('Search everywhere', () => document.dispatchEvent(new CustomEvent('seek', { detail: $('find').value })), 'quiet')],
});
let telling = null;
/** What is left of the settings moves together, and what does not fit goes. */
function search(words) {
  searching = true;
  const rows = () => [...$('settings').querySelectorAll(':scope > *, #jump > a, :scope > * > .card > .line')];
  try { flow($('settings'), () => sift(words), { rows }); } finally { searching = false; }
}
function sift(words) {
  $('find').value = words;
  const want = words.toLowerCase().split(/\s+/).filter(Boolean);
  document.body.classList.toggle('finding', want.length > 0);
  let hits = 0;
  const found = new Set();
  for (const s of [...sections, $('s-else')]) {
    const title = `${s.querySelector('h2').textContent} ${s.dataset.find || ''}`;
    for (const row of s.querySelectorAll('.line, .stack, #keyForm, .stage')) {
      const said = `${title} ${row.textContent} ${row.dataset.find || ''} ${row.getAttribute('aria-label') || ''}`.toLowerCase();
      const hit = !row.matches('.stage, [hidden]') && !s.hidden && want.length > 0 && want.every((w) => said.includes(w));
      row.classList.toggle('hit', hit);
      row.classList.toggle('miss', !hit && want.length > 0);
      if (hit) hits++, found.add(partOf(s));
    }
  }
  // While one looks for something, the list says in which parts it is.
  parts.forEach((p, i) => (links[i].hidden = p.blocks[0].hidden || (want.length > 0 && !found.has(p))));
  turn(here.id);
  clearTimeout(telling);
  telling = setTimeout(() => swapText($('found'), want.length && hits ? `${hits} found` : ''), 400);
  const none = want.length > 0 && !hits;
  if (none) $('none').replaceChildren(nothing(words.trim()));
  $('none').hidden = !none;
}
$('find').oninput = (e) => search(e.target.value);
$('find').onkeydown = (e) => { // without a value: false would swallow every letter
  if (e.key === 'Escape' && e.target.value) e.preventDefault(), search('');
};
new ResizeObserver(lead).observe($('jump')); // it is there, or as wide as it is now

async function listMics() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  $('micId').replaceChildren(new Option('Windows default', ''), ...mics.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
  $('micId').value = current.micId || '';
  often.show();
}

// The frame wears his colours too and hears of changes first: a channel has room for one listener.
document.addEventListener('settings', (e) => show(e.detail));
bobApi.on('level', (l) => (bob.level = l));
const lineOf = (id) => $(id).closest('.line');
search(''); // which also opens the first part

let whole = false, heard = false;
/** Reads how everything is set. If that fails, the next visit asks again. */
export async function init() {
  show(await call('get'));
  if (whole) return;
  whole = true;
  showTold($('told'));
  showTrouble({ hear: [lineOf('micId'), often.rowOf('micId')], sound: [lineOf('voice'), often.rowOf('voice')], key: [$('keyForm').querySelector('.field'), often.keyless], keys: [lineOf('shortcut')] });
}

/** The page has come into sight. Asking for the microphones starts Chromium's audio service, so nobody who only passes by does. */
export function shown() {
  if (heard) return;
  heard = true;
  navigator.mediaDevices.addEventListener('devicechange', () => listMics().catch(() => {}));
  listMics().catch(() => {}); // without the list the one that is chosen still stands there
}
