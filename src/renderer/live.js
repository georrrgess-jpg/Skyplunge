// What a screen reader is told. One quiet region and one urgent one for each window, and nothing else speaks: words that
// change many times a second would be read out half a hundred times. Each region has a queue of its own, so that a step can
// never take the place of a question: of the steps that wait only the newest is said, questions and answers always are, and
// nothing is said twice in a row.
import { ease } from './ease.js';

const RANK = { questions: ['question'], answers: ['question', 'answer'], all: null };
const GAP_MS = 500; // between two of them, or the reader leaves out the first
let calmly = null, urgently = null, home = null, last = '', forget;
const region = (role, live) => {
  const el = document.createElement('div');
  el.className = 'only-read';
  el.setAttribute('role', role);
  el.setAttribute('aria-live', live);
  el.setAttribute('aria-atomic', 'true');
  document.body?.append(el);
  return { el, waits: [], timer: 0 };
};
function next(r) {
  if (r.timer || !r.waits.length) return;
  r.el.textContent = ''; // emptied first, or a change of one word is read as that word alone
  r.timer = setTimeout(() => {
    r.el.textContent = r.waits.shift().words;
    r.timer = setTimeout(() => ((r.timer = 0), next(r)), GAP_MS);
  }, 60);
}

/** Remove both visible and queued speech when an account leaves this window. */
export function clearAnnouncements() {
  clearTimeout(forget);
  last = '';
  for (const r of [calmly, urgently]) if (r) {
    clearTimeout(r.timer);
    r.timer = 0;
    r.waits.length = 0;
    r.el.textContent = '';
  }
}

/** @param urgent for questions and what went wrong  @param kind 'question' | 'answer' | 'news', for what they chose to hear */
export function say(text, urgent = false, kind = urgent ? 'question' : 'news') {
  const words = String(text ?? '').trim(), wanted = RANK[ease().readerSays];
  if (!words || words === last || (wanted && !wanted.includes(kind))) return false;
  last = words;
  if (home !== document.body) (home = document.body), (calmly = urgently = null);
  calmly ||= region('status', 'polite');
  urgently ||= region('alert', 'assertive');
  const r = urgent ? urgently : calmly;
  if (kind === 'news') r.waits = r.waits.filter((x) => x.kind !== 'news');
  r.waits.push({ words, kind });
  next(r);
  clearTimeout(forget);
  forget = setTimeout(() => (last = ''), 4000);
  return true;
}
