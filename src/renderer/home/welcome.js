// The introduction, the first time he is started, in three steps: who he is and his key, how to talk to him, a first try.
// Each fits on one screen and can be passed over, but for the key.
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { easierHere } from './easier.js';
import { listen } from './mic-check.js';
import { arrive, swap, swapText } from '../motion.js';

const FIRST = [['sun', 'What’s the weather this weekend?', 'files'], ['brush', 'Draw me a lighthouse at sunset', 'memory'], ['eye', 'What’s on my screen?', 'web']];
const BARS = 28;
const tinted = (area, el) => ((el.dataset.area = area), el);

export async function mount(el, { call, on, ui }) {
  const { h, icon, row, say, toggle, seg, keys } = ui, tried = new Set();
  const set = (name, data) => window.bobApi.invoke(`settings:${name}`, data);
  const s = await set('get');
  let at = 0, quiet = () => {}, leaving = false, reset;
  const canvas = h('canvas', { 'aria-hidden': 'true' }), bob = new Bob(canvas, { accent: s.accent, size: 300, body: 0.7 });
  canvas.onclick = () => bob.poke();
  const mood = (state, duration) => {
    clearTimeout(reset);
    bob.setState(state);
    if (duration) reset = setTimeout(() => bob.setState('ready'), duration);
  };
  const cheer = () => mood('done', 1500);

  // --- the steps: a heading, words, something to do, and the button that leads on ---
  const key = () => {
    const hint = () => !s.hasKey ? 'sk-…' : /^…?[\w-]{4}$/.test(s.keyHint) ? `Saved, ending ${s.keyHint}` : 'Saved key';
    const box = h('input', { class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'OpenAI API key', 'aria-describedby': 'keyStatus', placeholder: hint() });
    const label = () => (box.value.trim() || !s.hasKey ? 'Check key' : 'Check again');
    const save = h('button', { class: 'btn', type: 'submit' }, label());
    const note = h('p', { id: 'keyStatus', class: 'note', role: 'status' }, s.hasKey ? 'A key is saved on this PC. You can check it again or go on.' : '');
    const tell = (words, kind = '') => {
      note.className = `note ${kind}`;
      if (note.textContent !== words) note.textContent = words;
      if (words && document.activeElement === box) reveal(note);
    };
    const out = (words, name) => h('button', { type: 'button', class: 'btn', onclick: () =>
      set(name).catch(() => box.isConnected && ui.toast('I couldn’t open that page. Try again.')) }, words);
    // Only one key can be saved at a time. A new edit, even back to the same text, is a different draft.
    let pendingCheck;
    box.oninput = () => {
      if (pendingCheck) pendingCheck.edited = true;
      problem.textContent = '';
      box.removeAttribute('aria-invalid');
      if (!save.disabled) save.textContent = label();
      tell(save.disabled ? 'I’m still checking the previous key.' : '');
      onward();
    };
    const check = async (e) => {
      e?.preventDefault();
      if (leaving || save.disabled || !box.isConnected) return;
      problem.textContent = '';
      if (!box.value.trim() && !s.hasKey) {
        box.setAttribute('aria-invalid', 'true');
        box.focus();
        tell('Paste your OpenAI key here, then press Check key.', 'bad');
        return;
      }
      const attempt = pendingCheck = { edited: false };
      const current = () => pendingCheck === attempt && box.isConnected && !leaving;
      box.removeAttribute('aria-invalid');
      if (document.activeElement === save || document.activeElement === next) box.focus();
      save.disabled = true;
      save.textContent = 'Checking…';
      tell('Checking your key…');
      mood('thinking');
      onward();
      let result, fresh;
      try {
        result = await set('key', box.value);
        if (current() && !attempt.edited) fresh = await set('get');
      } catch {
        // Neither IPC errors nor provider messages are safe to repeat alongside a key.
      }
      if (!current()) return;
      pendingCheck = null;
      save.disabled = false;
      if (attempt.edited) {
        save.textContent = label();
        mood('ready');
        tell('Your edit hasn’t been checked. Check the key again.');
        onward();
        return;
      }
      if (typeof fresh?.hasKey === 'boolean') {
        s.hasKey = fresh.hasKey;
        s.keyHint = fresh.keyHint;
        box.placeholder = hint();
      }
      const confirmed = fresh?.hasKey === true && (result?.ok === true || result?.saved === true);
      if (confirmed) box.value = '';
      save.textContent = label();
      onward();
      if (!confirmed || result.ok !== true) {
        mood('error');
        if (result?.code === 'auth') {
          box.setAttribute('aria-invalid', 'true');
          tell('OpenAI didn’t accept that key. Copy it again or make a new one.', 'bad');
        } else if (result?.code === 'quota') {
          tell(`${confirmed ? 'Key saved. ' : ''}There’s no OpenAI credit left. Add credit, then check again.`, 'bad');
        } else if (result?.code === 'permission') {
          tell('That key needs more permissions. Check its access on OpenAI and try again.', 'bad');
        } else tell('I couldn’t confirm the key. Please try again.', 'bad');
        return;
      }
      if (result.but) {
        tell('Key saved. I can’t listen with this key, but you can type to me.', 'bad');
        mood('ready');
      } else {
        tell('That works. Your key is saved.', 'good');
        cheer();
      }
      if (document.activeElement === box) next.focus();
    };
    const known = s.onboarded && !s.hasKey; // they know him already, only the key is gone
    return {
      title: known ? 'I need a key to think with' : 'Hi, I’m Bob.',
      text: known ? 'It lets me use OpenAI on your account. Without one I can’t do much.' : 'Tell me what you want done, and I do it on your screen, in your own programs. I ask before I send, buy or delete anything. First I need a key, to think with OpenAI on your account.',
      body: [tinted('files', h('div', { class: 'card' }, h('ol', { class: 'steps-in' },
        h('li', {}, h('span', {}, 'Put a little credit on an OpenAI account', h('small', {}, 'The smallest amount goes a long way. A ChatGPT plan does not count here.')), out('Add credit', 'creditPage')),
        h('li', {}, h('span', {}, 'Make a key there and copy it', h('small', {}, 'OpenAI shows it only once.')), out('Get a key', 'keysPage')),
        h('li', {}, h('form', { class: 'bar', onsubmit: check }, box, save))))), note,
        h('p', { class: 'note' }, 'Kept encrypted on this PC and sent only to OpenAI. Often I cost a few cents a day, and I show what each job costs.')],
      get next() { return box.value.trim() ? 'Use saved key' : 'Next'; },
      get waits() { return save.disabled ? 'Checking…' : box.value.trim() ? 'Check key' : 'Enter key'; },
      ready: () => s.hasKey, checking: () => save.disabled, wants: check,
      cancel() {
        if (!save.disabled) return;
        pendingCheck = null;
        save.disabled = false;
        save.textContent = label();
        tell('');
        mood('ready');
        onward();
      },
    };
  };

  // Keep rapid arrow-key choices in order. Remember the last saved value for a failed change.
  const pending = new Map();
  const choice = (name) => pending.get(name)?.value ?? s[name];
  const choose = async (name, value) => {
    const previous = pending.get(name);
    const work = (async () => {
      await previous?.work;
      try {
        const reply = await set('set', { [name]: value });
        if (reply?.error) return false;
        s[name] = value;
        return true;
      } catch { return false; }
    })();
    pending.set(name, { value, work });
    const saved = await work;
    if (pending.get(name)?.work !== work) return;
    pending.delete(name);
    if (!leaving && el.isConnected) step.settled?.(name, saved);
  };
  const talking = () => {
    const bars = h('div', { class: 'meter', 'aria-hidden': 'true' }, ...Array.from({ length: BARS }, () => h('i')));
    const said = h('p', { class: 'note', role: 'status' }, 'Say something. The bar should move with your voice.');
    const failed = h('p', { class: 'note bad after', role: 'status' });
    const wake = s.canWake && toggle(choice('wakeWord'), 'Listen for “Hey Bob” while I rest', (v) => choose('wakeWord', v));
    const ways = [['natural', 'Natural'], ['windows', 'Windows'], ['off', 'Text']];
    const voice = seg('How I answer', ways, choice('voice'), (v) => choose('voice', v));
    quiet = listen(bars, (words, press) => said.replaceChildren(words, ...(press ? [' ', h('button', { type: 'button', class: 'link', onclick: () => bobApi.invoke('home:call', { page: 'trouble', name: 'mend', data: press.help }).catch(() => said.isConnected && ui.toast('I couldn’t open that setting. Try again.')) }, press.label)] : [])), (v) => (bob.level = v));
    return {
      settled(name, saved) {
        if (saved) {
          failed.textContent = '';
          if (name === 'wakeWord' && s.wakeWord) cheer();
          return;
        }
        if (name === 'wakeWord') wake.setAttribute('aria-checked', String(!!s.wakeWord));
        else {
          const focused = voice.contains(document.activeElement);
          [...voice.children].forEach((button, i) => {
            const picked = ways[i][0] === s.voice;
            button.setAttribute('aria-checked', String(picked));
            button.tabIndex = picked ? 0 : -1;
            if (picked && focused) button.focus();
          });
        }
        failed.textContent = `I couldn’t save ${name === 'wakeWord' ? 'the “Hey Bob” setting' : 'your voice choice'}. Please try again.`;
        if (voice.contains(document.activeElement) || document.activeElement === wake) reveal(failed);
      },
      title: 'Talk to me like to a person',
      text: 'Whole sentences, half sentences, changes of mind. Talk over me at any time, or just type.',
      body: [h('div', { class: 'card' },
        h('div', { class: 'row' }, h('div', { class: 'grow' }, bars, said)),
        s.canWake && tinted('skills', row({ mark: icon(...ICONS.mic), title: 'Call me with “Hey Bob”', sub: 'And what you want, in one breath. Until then the sound stays on this PC and is not kept.', acts: [wake] })),
        tinted('web', row({ mark: icon(...ICONS.keys), title: 'Or with the keyboard', sub: h('span', {}, 'From any program. Press ', keys('Esc+Esc'), ' to stop me at once.'), acts: [keys(s.shortcut)] })),
        tinted('connections', row({ mark: icon(...ICONS.sound), title: 'How I answer', sub: 'My natural voice is an AI voice, about 2¢ a minute.', acts: [voice] }))), failed],
      next: 'Next',
    };
  };

  const tryOut = () => {
    let running = false;
    const run = async (text) => {
      if (running || leaving || !said.isConnected) return;
      running = true;
      problem.textContent = '';
      said.className = 'note after';
      said.replaceChildren('One moment');
      try {
        const reply = await call('run', text);
        if (reply?.taken || !running) return;
      } catch { /* Show a retry below without repeating an IPC error. */ }
      if (running && said.isConnected && !leaving) {
        said.className = 'note after bad';
        said.replaceChildren('I couldn’t start that. Please try again.');
        if (way.includes(document.activeElement)) reveal(said);
      }
      running = false;
    };
    const said = h('p', { class: 'note after', role: 'status' }), way = [...FIRST].map(([mark, text, area]) => {
      const b = tinted(area, say(icon(...ICONS[mark]), text, () => run(text)));
      b.classList.toggle('done', tried.has(text));
      b.dataset.says = text;
      return b;
    });
    told = (t) => {
      if (leaving) return;
      running = false;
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
        h('p', { class: 'note' }, 'I can make things too: a 3D model, a beat, a poster, slides. You find them in the Studio, one of the tabs in the Workshop.'),
        h('p', { class: 'note' }, 'Later, press ', keys(s.shortcut), ' in any program and just say what you want. I am not perfect, so look over what I do when it matters.')],
      next: 'Done',
    };
  };

  // --- the frame around them ---
  const STEPS = [key, talking, tryOut];
  const way = h('div', { id: 'welcomeProgress', class: 'way', role: 'img' }, ...STEPS.map(() => h('i'))), inner = h('div', { class: 'stepAt' });
  const back = h('button', { class: 'btn quiet big', onclick: () => (at ? go(at - 1) : finish()) }, 'Back');
  const next = h('button', { class: 'btn main big', onclick: () => (!(step.ready?.() ?? true) ? step.wants() : at === STEPS.length - 1 ? finish() : go(at + 1)) });
  const footer = h('div', { class: 'next' }, back, next);
  const problem = h('p', { class: 'note after bad', role: 'status' });
  let step, told = () => {};
  on((t) => t.tried && told(t));
  // Chromium can scroll a tab stop into the viewport but leave it behind the sticky buttons.
  function reveal(item) {
    if (!footer.contains(item) && item.getBoundingClientRect().bottom > footer.getBoundingClientRect().top) item.scrollIntoView({ block: 'center' });
  }
  async function finish() {
    if (leaving) return;
    step.cancel?.();
    leaving = true;
    problem.textContent = '';
    for (const button of [back, next]) button.setAttribute('aria-disabled', 'true');
    try {
      await call('done');
    } catch {
      if (!el.isConnected) return;
      leaving = false;
      for (const button of [back, next]) button.removeAttribute('aria-disabled');
      problem.textContent = 'I couldn’t finish setup. Please try again.';
      if (footer.contains(document.activeElement)) reveal(problem);
    }
  }
  /** The button that leads on is always in the same place. While something is missing it says what, and a press leads there. */
  const onward = () => {
    const free = step.ready?.() ?? true;
    swapText(next, free ? step.next : step.waits);
    next.disabled = !free && step.checking();
    next.classList.toggle('main', free);
    const had = !back.hidden;
    back.hidden = !at && s.hasKey;
    if (!had && !back.hidden) arrive(back, { y: 0 });
  };
  function go(i) {
    if (leaving) return;
    quiet();
    quiet = told = () => {};
    bob.level = 0;
    mood('ready');
    problem.textContent = '';
    const from = at;
    at = i;
    step = STEPS[i]();
    const fresh = h('div', { class: 'stepIn' }, h('h1', { tabindex: '-1', 'aria-describedby': 'welcomeProgress' }, step.title), h('p', {}, step.text), ...step.body, problem);
    // The one before fades where it stands, and the next comes from the side it belongs to
    if (!inner.children.length) inner.replaceChildren(fresh);
    else swap(inner, () => inner.replaceChildren(fresh), { x: i < from ? -24 : 24, y: 0, delay: 50 });
    [...way.children].forEach((x, n) => x.classList.toggle('on', n <= i));
    way.setAttribute('aria-label', `Step ${i + 1} of ${STEPS.length}`);
    swapText(back, i ? 'Back' : 'Look around first'); // what he can do without a key stands on the start page, and that he needs one
    onward();
    fresh.querySelector('h1').focus();
  }
  el.append(h('div', { class: 'welcome' }, h('div', { class: 'sky-line rim' }, h('i', { class: 'rays' }), canvas, h('i', { class: 'pool' })), h('div', { class: 'steps', onfocusin: (e) => reveal(e.target) }, h('div', {}, way, easierHere(ui, s), inner, footer))));
  s.canWake = await call('canWake').catch(() => false);
  go(0);
  const look = (e) => bob.lookAt((e.clientX - innerWidth * 0.21) / 420, (e.clientY - innerHeight / 2) / 320);
  addEventListener('mousemove', look);
  mood('wave', 2200);
  return () => {
    leaving = true;
    clearTimeout(reset);
    quiet();
    bob.stop();
    removeEventListener('mousemove', look);
  };
}
