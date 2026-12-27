// "Accessibility" in the settings: everything that makes him easier to see, hear, speak to and handle, each with a sample
// that shows at once what it does. settings.js puts it behind "Look". What each of them is stands in main/ease.js.
import { arrows, icon, toast } from './home/kit.js';
import { ICONS } from './icons.js';

const PARTS = [
  ['See', 'eye', 'see', [
    { k: 'textSize', as: 'range', min: 100, max: 200, step: 5, t: 'Size of my text', find: 'bigger larger font zoom low vision', help: (v, w) => (v ? `${v} percent, in all my windows` : `As Windows has it: ${w.windows} percent`), of: (v, w) => v || Math.min(200, w.windows) },
    { k: 'contrast', as: 'one', of3: { auto: 'As Windows', high: 'High' }, t: 'Contrast', find: 'high contrast colours visible low vision', help: { auto: 'I follow the contrast themes of Windows.', high: 'Stronger text and a line round everything you can press.' } },
    { k: 'typeface', as: 'one', of3: { usual: 'Usual', easy: 'Easier to read' }, t: 'Letters', find: 'font dyslexia hyperlegible typeface', help: { usual: 'The letters I always write in.', easy: 'Wider apart, and l, I and 1 can’t be mixed up.' } },
    { k: 'motion', as: 'one', of3: { auto: 'As Windows', less: 'Less' }, t: 'Movement', find: 'animation reduce motion dizzy vestibular', help: { auto: 'Less when Windows has animation effects off.', less: 'Things fade in and out. Nothing slides, grows or bounces.' } },
    { k: 'glass', as: 'one', of3: { auto: 'As Windows', solid: 'Solid' }, t: 'See-through windows', find: 'transparency opaque blur solid', help: { auto: 'Your desktop shines through a little.', solid: 'Nothing shines through.' } },
    { k: 'seen', as: 'switch', t: 'Show my windows to other programs', find: 'magnifier zoom remote help screen share record', help: 'For Windows Magnifier, remote help and recordings. I see myself then, too.' },
  ]],
  ['Captions', 'text', 'captions', [
    { k: 'captions', as: 'one', of3: { off: 'Off', his: 'What I say', both: 'Both of us' }, t: 'Whose words', find: 'subtitles deaf hard of hearing live words', help: { off: 'Say “captions on” whenever you need them.', his: 'Word for word, as I say them.', both: 'What I say, and what I heard you say.' } },
    { k: 'captionSize', as: 'range', min: 18, max: 48, step: 2, t: 'Their size', find: 'subtitles bigger', help: (v) => `${v} pixels` },
    { k: 'captionLook', as: 'one', of3: { dark: 'White on black', light: 'Black on white', yellow: 'Yellow on black' }, t: 'Their look', find: 'subtitles colour yellow', help: () => 'Whatever my own look is, these stay as they are.' },
    { k: 'captionPlace', as: 'one', of3: { bottom: 'Bottom', top: 'Top' }, t: 'Where they stand', find: 'subtitles place', help: () => 'Or drag them where you want them.' },
    { k: 'captionLines', as: 'one', of3: { 2: 'Two', 3: 'Three' }, t: 'How many lines', find: 'subtitles', number: true, help: () => 'More of them stay up longer.' },
  ]],
  ['Sounds and my voice', 'ear', 'hear', [
    { k: 'flash', as: 'switch', t: 'Light for what has a sound', find: 'flash visual alerts deaf timer', help: 'The edge of the screen lights up for timers, questions and trouble.', try: ['flash', 'Show me'] },
    { k: 'signalSounds', as: 'switch', t: 'Sounds for what you’d have to see', find: 'audio cues blind', help: 'Short ones for heard, asking, done, trouble and microphone off.', try: ['signal', 'Play one'] },
    { k: 'voiceSpeed', as: 'range', min: 0.7, max: 1.5, step: 0.05, t: 'How fast I speak', find: 'speed slower faster voice pace', help: (v) => (v < 0.9 ? 'Slowly' : v < 1.05 ? 'A little slower than usual' : v < 1.2 ? 'My usual pace' : v < 1.35 ? 'Quickly' : 'Very quickly'), try: ['hear', 'Hear me'] },
    { k: 'voiceVolume', as: 'range', min: 0.3, max: 1.5, step: 0.05, t: 'How loud I am', find: 'volume louder quieter voice', help: (v) => `${Math.round(v * 100)} percent. The rest of your PC stays as it is.` },
  ]],
  ['Speak and read', 'clock', 'speak', [
    { k: 'patience', as: 'one', of3: { quick: 'Quick', relaxed: 'Relaxed', patient: 'Patient', endless: 'As long as you like' }, t: 'How long I wait when you pause', find: 'stutter slow speech cut off interrupt time', help: { quick: 'I answer as soon as I think you’re done.', relaxed: 'A second and a half of quiet.', patient: 'Three seconds of quiet. A thin line on my bar shows how much is left.', endless: 'I don’t start until you say “that’s all”.' } },
    { k: 'stay', as: 'one', of3: { 1: 'As usual', 2: 'Twice as long', 0: 'Until you close them' }, order: [1, 2, 0], t: 'How long my messages stay', find: 'time timeout disappear read slowly', number: true, help: () => 'Answers, notices and captions, before they go by themselves.' },
  ]],
  ['Move and press', 'hand', 'press', [
    { k: 'roomy', as: 'switch', t: 'Bigger buttons', find: 'targets tremor touch large', help: 'More room for everything that can be pressed, and more space between.' },
    { act: 'numbers', t: 'Work without a mouse', find: 'numbers grid voice hands free voice access', help: 'Say “show numbers” and then the number to press, such as “press 14”. “Show the grid” reaches any place on the screen. “Scroll down” and “press and hold” work, too.', try: ['numbers', 'Show numbers'] },
  ]],
  ['Without looking', 'speak', 'reader', [
    { k: 'describe', as: 'switch', t: 'Tell me what is on the screen', find: 'blind describe low vision narrator', help: 'For “where am I”, “what’s on my screen” and “what is this”: in words, from top to bottom, with the names of the buttons.' },
    { k: 'readerSays', as: 'one', of3: { all: 'Everything', answers: 'Answers', questions: 'Questions' }, t: 'What your screen reader hears from me', find: 'narrator nvda jaws announcements', help: { all: 'All I do, step by step.', answers: 'My answers and questions, not each step.', questions: 'Only what needs an answer. Best when I speak myself.' } },
  ]],
];
const KEYED = { Control: 'Ctrl', Super: 'Win', ' ': 'Space' };
const pretty = (k) => k.split('+').map((x) => KEYED[x] || x).join(' + ');

let n = 0;
const el = (tag, set = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(set)) k in e && k !== 'role' ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kids.filter((x) => x !== null && x !== undefined));
  return e;
};

/** @param section where it goes  @param how { get(): the settings, set(patch), ask(name, data): the main process, keysAt: where the keys that can be chosen go } @returns { show } */
export function easier(section, { get, set, ask, keysAt = null }) {
  const shows = [];
  let about = { windows: 100, keys: {}, deeds: {}, refused: {}, reader: false };

  function row(r) {
    const id = `ez${++n}`, help = el('small', { id: `${id}h` }), title = el('span', { id: `${id}t` }, r.t);
    const words = el('span', {}, title, help), extra = r.try && el('button', { className: 'btn', type: 'button', textContent: r.try[1], onclick: () => ask(r.try[0]).then((x) => r.act && x?.none && toast('Nothing on this window can be pressed.')) });
    const said = (v) => (help.textContent = typeof r.help === 'function' ? r.help(v, about) : typeof r.help === 'object' ? r.help[v] || '' : r.help || '');
    let control = null;
    if (r.as === 'switch') control = el('input', { type: 'checkbox', className: 'switch', onchange: () => set({ [r.k]: control.checked }) });
    if (r.as === 'range') {
      control = el('input', { type: 'range', min: r.min, max: r.max, step: r.step, oninput: () => said(Number(control.value)), onchange: async () => {
        const value = Number(control.value);
        if (await set({ [r.k]: value }) || Number(control.value) !== value) return;
        const saved = get()[r.k];
        control.value = r.of ? r.of(saved, about) : saved;
      } });
      control.setAttribute('aria-describedby', help.id);
    }
    if (r.as === 'one') {
      control = el('div', { className: 'seg', role: 'radiogroup', onkeydown: arrows }, ...(r.order || Object.keys(r.of3)).map((v) => [String(v), r.of3[v]]).map(([v, words]) => el('button', { type: 'button', role: 'radio', textContent: words, 'data-v': v, onclick: () => set({ [r.k]: r.number ? Number(v) : v }) })));
    }
    if (control) control.id = r.k;
    const ends = r.k === 'textSize' && el('span', { className: 'range' }, el('i', { className: 's', 'aria-hidden': 'true' }, 'A'), control, el('i', { className: 'l', 'aria-hidden': 'true' }, 'A'));
    control?.setAttribute('aria-labelledby', title.id);
    if (r.as === 'switch' && r.help) control.setAttribute('aria-describedby', help.id);
    said(r.k ? get()[r.k] : '');
    if (r.k) shows.push((s) => {
      const v = r.of ? r.of(s[r.k], about) : s[r.k];
      if (r.as === 'switch') control.checked = !!v;
      if (r.as === 'range' && document.activeElement !== control) control.value = v;
      if (r.as === 'range') control.setAttribute('aria-valuetext', typeof r.help === 'function' ? r.help(s[r.k], about) : String(v));
      if (r.as === 'one') for (const b of control.children) b.setAttribute('aria-checked', b.dataset.v === String(v));
      said(s[r.k]);
    });
    return el('div', { className: `line${r.as === 'one' && Object.keys(r.of3).length > 3 ? ' wide' : ''}`, 'data-find': r.find }, words, el('span', { className: 'does' }, extra, ends || control));
  }

  // Each part shows what it does: writing, a caption, a button in the size it has.
  const SAMPLES = {
    see: () => el('div', { className: 'ez-sample', 'aria-hidden': 'true' }, el('small', {}, 'This is how I look now'), el('b', {}, 'Your meeting is at three.'), el('span', {}, 'I put it in your calendar. Shall I remind you ten minutes before?'), el('span', { className: 'btn' }, 'Remind me')),
    captions: () => {
      const text = el('p', { className: 'ez-caption', 'aria-hidden': 'true' });
      shows.push((s) => {
        text.dataset.wears = s.captionLook;
        text.dataset.off = s.captions === 'off';
        text.style.fontSize = `${Math.min(34, s.captionSize || 26)}px`;
        text.replaceChildren(...(s.captions === 'both' ? [el('b', {}, 'You'), 'What’s next today? '] : []), el('b', {}, 'Bob'), s.captions === 'off' ? 'Captions are off.' : 'Your meeting is at three.');
      });
      return text;
    },
  };

  // --- keys ---
  const keyList = el('ul', { className: 'ez-keys' });
  let waits = '';
  function drawKeys() {
    if (keyList.parentElement) keyList.parentElement.style.display = Object.keys(about.deeds).length ? '' : 'none';
    keyList.replaceChildren(...Object.entries(about.deeds).map(([deed, words]) => {
      const k = about.keys[deed], on = waits === deed;
      const b = el('button', { type: 'button', className: `keycap${k ? '' : ' none'}`, 'aria-label': `${words}: ${k ? pretty(k) : 'no keys'}. Change`, textContent: on ? 'Press the keys…' : k ? pretty(k) : 'Set keys', onclick: () => ((waits = on ? '' : deed), drawKeys(), keyList.querySelector(`[data-deed="${deed}"]`)?.focus()), onblur: () => waits === deed && b.isConnected && setTimeout(() => waits === deed && document.activeElement?.dataset.deed !== deed && ((waits = ''), drawKeys())) });
      b.dataset.deed = deed;
      b.onkeydown = (e) => { if (on) take(e, deed); };
      const drop = k && !on ? el('button', { type: 'button', className: 'icon-btn', 'aria-label': `Remove the keys for: ${words}`, title: 'Remove', onclick: () => setKey(deed, '') }, icon(...ICONS.close)) : null;
      return el('li', { className: 'line' }, el('span', {}, words, about.refused[deed] ? el('small', { className: 'bad' }, 'Another program uses these keys.') : null), el('span', { className: 'does' }, b, drop));
    }));
  }
  function take(e, deed) {
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return (waits = ''), drawKeys(), keyList.querySelector(`[data-deed="${deed}"]`)?.focus();
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    const key = e.code === 'Space' ? 'Space' : /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[e.key] || e.key;
    const held = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
    if (!held.length) return toast('Hold Ctrl, Alt or Shift as well.');
    setKey(deed, [...held, key].join('+'));
  }
  async function setKey(deed, keys) {
    waits = '';
    try {
      about = { ...about, ...(await ask('key', { deed, keys })) };
    } catch (e) {
      toast(String(e.message || e).replace(/^.*Error: /, ''));
    }
    drawKeys();
    keyList.querySelector(`[data-deed="${deed}"]`)?.focus();
  }

  const reader = el('div', { className: 'ez-reader', hidden: true }, el('span', {}, 'A screen reader is running. Who does the talking?'), el('button', { type: 'button', className: 'btn', textContent: 'You speak', onclick: () => ask('share', 'speak').then(toast) }), el('button', { type: 'button', className: 'btn', textContent: 'Leave it to the reader', onclick: () => ask('share', 'leave').then(toast) }));
  section.append(
    ...PARTS.map(([title, sign, id, rows]) => {
      const h = el('h3', { id: `easier-${id}` }, icon(...ICONS[sign]), title);
      return el('div', { className: 'card ez', role: 'group', 'aria-labelledby': h.id }, h, id === 'reader' ? reader : null, SAMPLES[id]?.() || null, ...rows.map(row));
    }));
  (keysAt || section).append(el('div', { className: 'card ez', role: 'group', 'aria-labelledby': 'easier-keys', 'data-find': 'shortcuts keyboard hotkey keys' }, el('h3', { id: 'easier-keys' }, icon(...ICONS.keyboard), 'Keys that work everywhere'), keyList));

  function show(s = get()) {
    for (const fn of shows) fn(s);
    reader.hidden = !about.reader;
  }
  drawKeys();
  const load = () => ask('view').then((v) => { if (v) (about = { ...about, ...v }), drawKeys(), show(); }).catch(() => {});
  load();
  return { show };
}
