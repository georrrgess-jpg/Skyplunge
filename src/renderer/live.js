// What a screen reader is told. One quiet region and one urgent one for each window, and nothing else speaks: words that
// change many times a second would be read out half a hundred times. The newest wins, and nothing is said twice in a row.
import { ease } from './ease.js';

const RANK = { questions: ['question'], answers: ['question', 'answer'], all: null };
let calmly = null, urgently = null, home = null, last = '', timer;
const region = (role, live) => {
  const el = document.createElement('div');
  el.className = 'only-read';
  el.setAttribute('role', role);
  el.setAttribute('aria-live', live);
  el.setAttribute('aria-atomic', 'true');
  document.body?.append(el);
  return el;
};

/** @param urgent for questions and what went wrong  @param kind 'question' | 'answer' | 'news', for what they chose to hear */
export function say(text, urgent = false, kind = urgent ? 'question' : 'news') {
  const words = String(text ?? '').trim(), wanted = RANK[ease().readerSays];
  if (!words || words === last || (wanted && !wanted.includes(kind))) return false;
  last = words;
  if (home !== document.body) (home = document.body), (calmly = urgently = null);
  calmly ||= region('status', 'polite');
  urgently ||= region('alert', 'assertive');
  const el = urgent ? urgently : calmly;
  el.textContent = '';
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = words), 60); // emptied first, or a change of one word is read as that word alone
  setTimeout(() => last === words && (last = ''), 4000);
  return true;
}
