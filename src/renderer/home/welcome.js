// The introduction, the first time he is started, in three steps: who he is and his key, how to talk to him, a first try.
// Each fits on one screen and can be passed over, but for the key.
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { easierHere } from './easier.js';

const FIRST = [['sun', 'What’s the weather this weekend?', 'files'], ['brush', 'Draw me a lighthouse at sunset', 'memory'], ['eye', 'What’s on my screen?', 'web']];
const BARS = 28;
const tinted = (area, el) => ((el.dataset.area = area), el);

export async function mount(el, { call, on, ui, go: visit }) {
  const { h, icon, row, say, toggle, seg, keys } = ui, tried = new Set();
  const set = (name, data) => window.bobApi.invoke(`settings:${name}`, data);
  let s = await set('get'), at = 0, quiet = () => {};
  const canvas = h('canvas', { 'aria-hidden': 'true' }), bob = new Bob(canvas, { accent: s.accent, size: 300, body: 0.7 });
  canvas.onclick = () => bob.poke();
  const cheer = () => (bob.setState('done'), setTimeout(() => bob.setState('ready'), 1500));

  // --- the steps: a heading, words, something to do, and the button that leads on ---
  const key = () => {
    const box = h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'OpenAI API key', placeholder: s.hasKey ? `Saved, ending ${s.keyHint}` : 'sk-…' });
    const label = () => (box.value || !s.hasKey ? 'Check it' : 'Check again');
    const save = h('button', { class: 'btn' }, label()), note = h('p', { class: 'note', role: 'status' }, s.hasKey ? 'You are all set. I can think.' : 'Kept encrypted on this PC and sent only to OpenAI. Often I cost a few cents a day, and I show what each job costs.');
    const out = (words, name) => h('button', { type: 'button', class: 'btn', onclick: () => set(name) }, words);
    box.oninput = () => (save.textContent = label());
    const check = async (e) => {
      e?.preventDefault();
      if (!box.value.trim() && !s.hasKey) return box.focus();
      save.disabled = true;
      save.textContent = 'Checking…';
      bob.setState('thinking');
      const r = await set('key', box.value);
      save.disabled = false;
      s = await set('get');
      if (r.ok || r.saved) box.value = '';
      box.placeholder = s.hasKey ? `Saved, ending ${s.keyHint}` : 'sk-…';
      save.textContent = label();
      note.className = `note ${r.ok ? 'good' : 'bad'}`;
      note.textContent = r.ok ? 'That works. I can think now.' : r.message;
      onward();
      if (!r.ok) return bob.setState('error');
      cheer();
      next.focus();
    };
    const known = s.onboarded && !s.hasKey; // they know him already, only the key is gone
    return {
      title: known ? 'I need a key to think with' : 'Hi, I’m Bob.',
      text: known ? 'It lets me use OpenAI on your account. Without one I can’t do much.' : 'Tell me what you want done, and I do it on your screen, in your own programs. I ask before I send, buy or delete anything. First I need a key, to think with OpenAI on your account.',
      body: [tinted('files', h('div', { class: 'card' }, h('ol', { class: 'steps-in' },
        h('li', {}, h('span', {}, 'Put a little credit on an OpenAI account', h('small', {}, 'The smallest amount goes a long way. A ChatGPT plan does not count here.')), out('Add credit', 'creditPage')),
        h('li', {}, h('span', {}, 'Make a key there and copy it', h('small', {}, 'OpenAI shows it only once.')), out('Get a key', 'keysPage')),
        h('li', {}, h('form', { class: 'bar', onsubmit: check }, box, save))))), note,
        h('p', { class: 'note after' }, h('button', { type: 'button', class: 'link easier', onclick: () => visit('settings', 's-easier') }, 'Make me easier to see, read or use'))],
      next: 'Next', ready: () => s.hasKey, waits: 'First I need a key', first: known ? box : null, wants: () => box.focus(),
    };
  };

  const talking = () => {
    const bars = h('div', { class: 'meter', 'aria-hidden': 'true' }, ...Array.from({ length: BARS }, () => h('i')));
    const said = h('p', { class: 'note', role: 'status' }, 'Say something. The bar should move with your voice.');
    quiet = listen(bars, said, (v) => (bob.level = v));
    return {
      title: 'Talk to me like to a person',
      text: 'Whole sentences, half sentences, changes of mind. Talk over me at any time, or just type.',
      body: [h('div', { class: 'card' },
        h('div', { class: 'row' }, h('div', { class: 'grow' }, bars, said)),
        s.canWake && tinted('skills', row({ mark: icon(...ICONS.mic), title: 'Call me with “Hey Bob”', sub: 'And what you want, in one breath. Until then the sound stays on this PC and is not kept.', acts: [toggle(s.wakeWord, 'Listen for “Hey Bob” while Bob rests', async (v) => {
          const r = await set('set', { wakeWord: v });
          if (r?.error) throw new Error(r.error);
          s.wakeWord = v;
          if (v) cheer();
        })] })),
        tinted('web', row({ mark: icon(...ICONS.keys), title: 'Or with the keyboard', sub: h('span', {}, 'From any program. Press ', keys('Esc+Esc'), ' to stop me at once.'), acts: [keys(s.shortcut)] })),
        tinted('connections', row({ mark: icon(...ICONS.sound), title: 'How I answer', sub: 'My natural voice is an AI voice, about 2¢ a minute.', acts: [seg('How Bob answers', [['natural', 'Natural'], ['windows', 'Windows'], ['off', 'Text']], s.voice, (v) => ((s.voice = v), set('set', { voice: v })))] })))],
      next: 'Next',
    };
  };

  const tryOut = () => {
    const said = h('p', { class: 'note after', role: 'status' }), way = [...FIRST].map(([mark, text, area]) => {
      const b = tinted(area, say(icon(...ICONS[mark]), text, () => ((said.className = 'note after'), said.replaceChildren('One moment'), call('run', text).then((r) => r?.taken || said.replaceChildren(), () => said.replaceChildren('That did not reach me. Try it once more.')))));
      b.classList.toggle('done', tried.has(text));
      b.dataset.says = text;
      return b;
    });
    told = (t) => {
      if (!t.failed) tried.add(t.tried);
      way.find((b) => b.dataset.says === t.tried)?.classList.toggle('done', !t.failed);
      said.className = `note after ${t.failed ? 'bad' : 'good'}`;
      said.replaceChildren(...(t.failed ? [t.text || 'That did not work. Try another one.'] : [t.text && h('span', { class: 'answer' }, t.text), 'That worked. Try another, or have a look around.'].filter(Boolean)));
      if (!t.failed) cheer();
    };
    return {
      title: 'Now try me',
      text: 'Press one of these, or say it.',
      body: [h('div', { class: 'says' }, ...way), said,
        h('p', { class: 'note' }, 'Later, press ', keys(s.shortcut), ' in any program and just say what you want. I am not perfect, so look over what I do when it matters.')],
      next: 'Open my window', last: true,
    };
  };

  // --- the frame around them ---
  const STEPS = [key, talking, tryOut];
  const way = h('div', { class: 'way', role: 'img' }, ...STEPS.map(() => h('i'))), inner = h('div', { class: 'stepIn' });
  const back = h('button', { class: 'btn quiet big', onclick: () => (at ? go(at - 1) : call('done')) }, 'Back'), next = h('button', { class: 'btn main big', onclick: () => (!(step.ready?.() ?? true) ? step.wants() : at === STEPS.length - 1 ? call('done') : go(at + 1)) });
  let step, told = () => {};
  on((t) => t.tried && told(t));
  /** The button that leads on is always in the same place. While something is missing it says what, and a press leads there. */
  const onward = () => {
    const free = step.ready?.() ?? true;
    next.textContent = free ? step.next : step.waits;
    next.classList.toggle('main', free);
    back.hidden = !at && s.hasKey;
  };
  function go(i) {
    quiet();
    quiet = told = () => {};
    bob.level = 0;
    at = i;
    step = STEPS[i]();
    // A new element each time, so that it comes in from the side it belongs to
    const fresh = h('div', { class: 'stepIn' }, h('h1', { tabindex: '-1' }, step.title), h('p', {}, step.text), ...step.body, i ? null : easierHere(h, s));
    el.querySelector('.stepIn').replaceWith(fresh);
    [...way.children].forEach((x, n) => x.classList.toggle('on', n <= i));
    way.setAttribute('aria-label', `Step ${i + 1} of ${STEPS.length}`);
    back.textContent = i ? 'Back' : 'Look around first'; // what he can do without a key stands on the start page, and that he needs one
    onward();
    (step.first || fresh.firstChild).focus({ preventScroll: true });
  }
  el.append(h('div', { class: 'welcome' }, h('div', { class: 'sky-line rim' }, h('i', { class: 'rays' }), canvas, h('i', { class: 'pool' })), h('div', { class: 'steps' }, h('div', {}, way, inner, h('div', { class: 'next' }, back, next)))));
  s.canWake = await call('canWake').catch(() => false);
  go(0);
  const look = (e) => bob.lookAt((e.clientX - innerWidth * 0.21) / 420, (e.clientY - innerHeight / 2) / 320);
  addEventListener('mousemove', look);
  bob.setState('wave');
  setTimeout(() => bob.setState('ready'), 2200);
  return () => {
    quiet();
    bob.stop();
    removeEventListener('mousemove', look);
  };
}

/** Shows that the microphone hears. The sound goes nowhere: only how loud it is gets looked at, here. @returns a way to stop */
function listen(bars, said, loud) {
  let stream, room, timer, over = false;
  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      said.textContent = 'I can’t hear a microphone. Plug one in, or allow it in Windows under Privacy, Microphone. You can also type to me.';
      return;
    }
    if (over) return stream.getTracks().forEach((t) => t.stop());
    room = new AudioContext();
    const meter = room.createAnalyser(), wave = new Float32Array((meter.fftSize = 1024));
    room.createMediaStreamSource(stream).connect(meter);
    let level = 0, heard = 0;
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const now = Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 7);
      level = Math.max(now, level * 0.82);
      loud(level);
      [...bars.children].forEach((b, i) => {
        const lit = i / BARS < level;
        b.classList.toggle('on', lit);
        b.style.scale = `1 ${lit ? 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + level * 9)) : 0.12}`;
      });
      if (level > 0.22 && ++heard === 6) said.textContent = 'I hear you, loud and clear.';
    }, 50);
  })();
  return () => {
    over = true;
    clearInterval(timer);
    stream?.getTracks().forEach((t) => t.stop());
    room?.close();
  };
}
