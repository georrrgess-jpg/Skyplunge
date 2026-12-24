// The introduction, the first time he is started: who he is, his key, his voice, how to call him, and a first try.
// Each step fits on one screen and can be passed over, but for the key.
import { Bob } from '../bob.js';
import { THEMES } from '../themes.js';
import { ICONS } from '../icons.js';
import { tryIt } from '../wake-try.js';

const FIRST = [['sun', 'What’s the weather this weekend?', 'files'], ['brush', 'Draw me a lighthouse at sunset', 'memory'], ['eye', 'What’s on my screen?', 'web']];
const BARS = 28;
const tinted = (area, el) => ((el.dataset.area = area), el);

export async function mount(el, { call, on, ui }) {
  const { h, icon, row, say, toggle, seg, keys } = ui;
  const set = (name, data) => window.bobApi.invoke(`settings:${name}`, data);
  let s = await set('get'), at = 0, quiet = () => {};
  const canvas = h('canvas', { 'aria-hidden': 'true' }), bob = new Bob(canvas, { accent: s.accent, size: 300, body: 0.7 });
  canvas.onclick = () => bob.poke();
  const cheer = () => (bob.setState('done'), setTimeout(() => bob.setState('ready'), 1500));

  // --- the steps: a heading, words, something to do, and the button that leads on ---
  const hello = () => ({
    title: 'Hi, I’m Bob.',
    text: 'Tell me what you want done and I do it on your screen, with your mouse, in your own programs. You can watch, and stop me at any moment.',
    body: [h('div', { class: 'card' },
      tinted('connections', row({ mark: icon(...ICONS.shield), title: 'I ask first', sub: 'Before I send, buy or delete anything, I tell you exactly what will happen.' })),
      tinted('skills', row({ mark: icon(...ICONS.brush), title: 'Which light suits me?', sub: lights() })))],
    next: 'Let’s begin',
  });
  function lights() {
    const box = h('div', { class: 'lights', role: 'radiogroup', 'aria-label': 'Bob’s colours' }, ...THEMES.map(({ name, a, b }) => h('button', {
      role: 'radio', title: name, 'aria-label': name, 'aria-checked': String(a === s.accent), style: `background: linear-gradient(135deg, ${a}, ${b})`,
      onclick: (e) => {
        s.accent = a;
        for (const x of box.children) x.setAttribute('aria-checked', String(x === e.currentTarget));
        bob.accent = a;
        set('set', { accent: a });
        cheer();
      },
    })));
    box.addEventListener('keydown', ui.arrows);
    return box;
  }

  const key = () => {
    const box = h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'OpenAI API key', placeholder: s.hasKey ? `Saved, ending ${s.keyHint}` : 'sk-…' });
    const label = () => (box.value || !s.hasKey ? 'Check it' : 'Check again');
    const save = h('button', { class: 'btn' }, label()), note = h('p', { class: 'note', role: 'status' }, 'Kept encrypted on this PC and sent only to OpenAI.');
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
    return {
      title: 'I need a key to think with',
      text: 'A key is a long password that lets me use OpenAI on your account. You pay them for what I do, often only a few cents a day, and I show what each job costs.',
      body: [tinted('files', h('div', { class: 'card' }, h('ol', { class: 'steps-in' },
        h('li', {}, h('span', {}, 'Put a little credit on an OpenAI account', h('small', {}, 'The smallest amount goes a long way. ChatGPT Plus does not count here.')), out('Add credit', 'creditPage')),
        h('li', {}, h('span', {}, 'Make a key there and copy it', h('small', {}, 'OpenAI shows it only once.')), out('Get a key', 'keysPage')),
        h('li', {}, h('form', { class: 'bar', onsubmit: check }, box, save))))), note],
      next: 'Next', ready: () => s.hasKey, first: box,
    };
  };

  const voice = () => {
    const bars = h('div', { class: 'meter', 'aria-hidden': 'true' }, ...Array.from({ length: BARS }, () => h('i')));
    const said = h('p', { class: 'note', role: 'status' }, 'Say something. The bar should move with your voice.');
    quiet = listen(bars, said, (v) => (bob.level = v));
    return {
      title: 'Talk to me like to a person',
      text: 'Whole sentences, half sentences, changes of mind. You can also talk over me at any time, or just type.',
      body: [h('div', { class: 'card' },
        h('div', { class: 'row' }, h('div', { class: 'grow' }, bars, said)),
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, 'How I answer'), h('div', { class: 'sub' }, 'My natural voice is an AI voice and costs about 2¢ a minute.')),
          seg('How Bob answers', [['natural', 'Natural'], ['windows', 'Windows'], ['off', 'Text only']], s.voice, (v) => ((s.voice = v), set('set', { voice: v })))))],
      next: 'Next',
    };
  };

  const calling = () => {
    const trial = s.canWake && tryIt({ get: () => s, level: (v) => (bob.level = v) });
    if (trial) quiet = trial.stop;
    return {
      title: 'Call me from anywhere',
      text: 'I rest at the top of your screen, out of the way, until you want me.',
      body: [h('div', { class: 'card' },
        s.canWake && tinted('skills', row({ mark: icon(...ICONS.mic), title: 'By my name', sub: 'Say “Hey Bob” and what you want in one breath. Until then the sound stays on this PC and is not kept.', acts: [toggle(s.wakeWord, 'Listen for “Hey Bob” while Bob rests', async (v) => {
          const r = await set('set', { wakeWord: v });
          if (r?.error) throw new Error(r.error);
          s.wakeWord = v;
          if (v) cheer();
        })] })),
        trial && h('div', { class: 'row' }, h('div', { class: 'grow' }, trial.el)),
        tinted('web', row({ mark: icon(...ICONS.keys), title: 'With the keyboard', sub: 'Press it again and I rest.', acts: [keys(s.shortcut)] })),
        tinted('memory', row({ mark: icon(...ICONS.close), title: 'To stop me at once', sub: 'Whatever I am doing, I let go of the mouse.', acts: [keys('Esc+Esc')] })))],
      next: 'Next',
    };
  };

  const tryOut = () => ({
    title: 'Now try me',
    text: 'Click one of these and watch me do it.',
    body: [h('div', { class: 'says' }, ...FIRST.map(([mark, text, area]) => tinted(area, say(icon(...ICONS[mark]), text, () => call('run', text))))),
      h('p', { class: 'note after' }, 'Later, press ', keys(s.shortcut), ' in any program and just say what you want. I am never perfect. Look over what I do when it matters.')],
    next: 'Show me around', last: true,
  });

  // --- the frame around them ---
  const STEPS = [hello, key, voice, calling, tryOut];
  const way = h('div', { class: 'way', role: 'img' }, ...STEPS.map(() => h('i'))), inner = h('div', { class: 'stepIn' });
  const back = h('button', { class: 'btn quiet big', onclick: () => go(at - 1) }, 'Back'), next = h('button', { class: 'btn main big', onclick: () => (at === STEPS.length - 1 ? call('done') : go(at + 1)) });
  let step;
  const onward = () => (next.disabled = !(step.ready?.() ?? true));
  function go(i) {
    quiet();
    quiet = () => {};
    bob.level = 0;
    at = i;
    step = STEPS[i]();
    // A new element each time, so that it comes in from the side it belongs to
    const fresh = h('div', { class: 'stepIn' }, h('h1', { tabindex: '-1' }, step.title), h('p', {}, step.text), ...step.body);
    el.querySelector('.stepIn').replaceWith(fresh);
    [...way.children].forEach((x, n) => x.classList.toggle('on', n <= i));
    way.setAttribute('aria-label', `Step ${i + 1} of ${STEPS.length}`);
    back.hidden = !i;
    next.textContent = step.next;
    next.classList.toggle('main', !step.last);
    onward();
    (step.first || fresh.firstChild).focus({ preventScroll: true });
  }
  el.append(h('div', { class: 'welcome' }, h('div', { class: 'sky-line rim' }, h('i', { class: 'rays' }), canvas, h('i', { class: 'pool' })), h('div', { class: 'steps' }, h('div', {}, way, inner, h('div', { class: 'next' }, back, next)))));
  s.canWake = await call('canWake').catch(() => false);
  go(s.onboarded && !s.hasKey ? 1 : 0); // they know him already, only the key is gone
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
