// “Try it”: does he hear his name, and how well? For the settings and the
// welcome. The sound is only listened to in Bob's hidden page, as at rest; what
// comes here is how loud it is and how near each call came. Nothing is kept.
import { h, button } from './home/kit.js';
import { EASE } from './wake-ease.js';

const BARS = 28, TIMES = 3;
const CALLS = { hey: 'Hey Bob', okay: 'Okay Bob', hi: 'Hi Bob', hello: 'Hello Bob', yo: 'Yo Bob', wakeup: 'Wake up, Bob', bob: 'Bob' };
const LOUD = 0.12, SPOKEN = 5; // that loud for that many times is somebody speaking
const HOW = [[-1.5, 'loud and clear'], [-4, 'well'], [-Infinity, 'only just']];

/**
 * @param get() the settings as they are  @param level(v) hears how loud it is, for his face
 * @returns { el, stop }
 */
export function tryIt({ get, level = () => {} }) {
  const ask = async (name, data) => {
    const r = await bobApi.invoke('home:call', { page: 'wake', name, data });
    if (!r.ok) throw new Error(r.message);
  };
  const bars = h('div', { class: 'meter', 'aria-hidden': 'true' }, ...Array.from({ length: BARS }, () => h('i')));
  const said = h('p', { class: 'note', role: 'status' }, 'Say my name three times and see whether I would wake.'), go = button('Try it', () => (on ? stop() : start()));
  const el = h('div', { class: 'trial' }, h('div', { class: 'trial-line' }, h('div', { class: 'grow' }, bars, said), go));
  let on = false, heard = [], missed = 0, spoken = 0, silent = 0, loud = 0, answered = false;
  const say = (text) => (said.textContent = text);

  async function start() {
    [on, heard, missed, spoken, silent, answered] = [true, [], 0, 0, 0, false];
    go.textContent = 'Stop';
    say('One moment…');
    try {
      await ask('try', true);
      if (on) say('Say “Hey Bob” three times, the way you would call me, with a breath in between.');
    } catch (e) {
      stop(e.message);
    }
  }

  function stop(words = '') {
    if (!on) return;
    on = false;
    go.textContent = heard.length ? 'Try again' : 'Try it';
    say(words);
    show(0);
    ask('try', false).catch(() => {});
  }

  function show(now) {
    loud = Math.max(now, loud * 0.82);
    level(now && loud);
    [...bars.children].forEach((b, i) => {
      const lit = now > 0 && i / BARS < loud;
      b.classList.toggle('on', lit);
      b.style.scale = `1 ${lit ? 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + loud * 9)) : 0.12}`;
    });
  }

  function hears({ call, first, score }) {
    const { sure, still } = EASE[get().wakeEase] || EASE.balanced;
    const woken = first > sure && score > still;
    spoken = silent = 0;
    answered = true; // what they go on to say is no second try
    if (!woken) {
      missed++;
      return say(`That was close to “${CALLS[call]}”, but not close enough to wake me. ${get().wakeEase === 'easy' ? 'Try it a little slower.' : 'Say it a little clearer, or choose “Easily”.'}`);
    }
    heard.push({ first, score });
    const how = HOW.find(([least]) => score > least)[1];
    if (heard.length < TIMES) return say(`I heard “${CALLS[call]}”, ${how}. ${heard.length === 1 ? 'Twice more.' : 'Once more.'}`);
    stop(`I heard you all three times${missed ? `, and nearly ${missed === 1 ? 'once' : `${missed} times`} more` : ''}. ${how === 'only just' ? 'It was close, though. “Easily” would suit you.' : get().wakeWord ? 'You can call me from now on.' : 'Switch the listening on, and you can call me.'}`);
  }

  bobApi.on('home:event', ({ page, data }) => {
    if (page !== 'wake' || !on) return;
    if (data.over) return stop('That was a minute. Try again whenever you like.');
    if (data.broken) return stop(data.broken);
    if (data.call) return hears(data);
    show(data.level);
    // Somebody spoke and it was nothing like his name
    if (data.level > LOUD) [spoken, silent] = [spoken + 1, 0];
    else if (++silent === 20) {
      const other = !answered && spoken >= SPOKEN;
      [spoken, answered] = [0, false];
      if (other) say('I hear you, but that was not my name. Try “Hey Bob”.');
    }
  });
  return { el, stop };
}
