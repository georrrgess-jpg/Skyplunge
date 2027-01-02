// What makes Bob easier to see and use, put on in every window: `data-…` and --text on the root, which theme.css goes by.
// The main process sends it on a channel of its own (src/main/ease.js), and the preload has it before the first frame.
// theme.js loads this, so a window that wears his colours has it without a line of its own.
const AS = { text: 1, factor: 1, contrast: 'auto', motion: 'auto', glass: 'auto', typeface: 'usual', roomy: false, stay: 1, flash: false, readerSays: 'all', captions: { who: 'off', size: 26, place: 'bottom', look: 'dark', lines: 2 } };
const media = (q) => globalThis.matchMedia?.(q);
const ASKED = ['(prefers-reduced-motion: reduce)', '(prefers-contrast: more)', '(prefers-reduced-transparency: reduce)'], [slow, strong, solid] = ASKED.map(media);
const ears = new Set();
let now = { ...AS };

/** What counts just now: { text, contrast, motion, … }, see src/main/ease.js */
export const ease = () => now;
/** Whether things should stand still, by Windows or by the setting. Ask each time: it can change while a window is open. */
export const calm = () => now.motion === 'less' || !!slow?.matches;
/** Hears of every change. @returns a function that ends it */
export const onEase = (fn) => (ears.add(fn), () => ears.delete(fn));
/** How long words may stay that would stay for `ms`: Infinity when they are closed by hand. */
export const lasts = (ms) => (now.stay === 0 ? Infinity : ms * (now.stay || 1));

export function applyEase(next) {
  now = { ...now, ...next };
  const root = globalThis.document?.documentElement;
  if (root?.dataset) {
    const put = (name, on) => (on ? (root.dataset[name] = on) : delete root.dataset[name]);
    put('contrast', (now.contrast === 'high' || (now.contrast === 'auto' && strong?.matches)) && 'high');
    put('motion', calm() && 'less');
    put('glass', (now.glass === 'solid' || now.contrast === 'high' || (now.glass === 'auto' && solid?.matches)) && 'solid');
    put('type', now.typeface === 'easy' && 'easy');
    put('roomy', now.roomy && 'on');
    put('text', now.text >= 1.5 && 'large');
    root.style?.setProperty?.('--text', String(now.text));
  }
  for (const fn of ears) fn(now);
}
// The ears are objects of their own, which nobody reads: Chromium does not tell of a change that somebody has already seen in
// .matches of that very object, and what moves asks calm() with every picture. The marks on the root then stayed as they were.
for (const m of ASKED.map(media)) m?.addEventListener?.('change', () => applyEase({}));
const api = globalThis.window?.bobApi;
api?.on?.('ease', applyEase);
applyEase(api?.ease || {});
