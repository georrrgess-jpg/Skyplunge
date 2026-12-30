'use strict';
// Puts the finished text where their cursor is, in the place of the mark they have typed. It looks once more whether it is still
// the same window and whether the mark really stands in front of the cursor; if not, nothing is touched.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BACK_MS = 700;
const LANDS_MS = 250; // the space behind a mark was only just typed
const UNTYPED = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u; // what input.complete() doesn't type, such as an emoji of several parts

/** @returns '' when it is in, or why not: 'moved', 'mark', 'clipboard', 'refused' */
async function insert(ctx, text, { hwnd, mark = '', html = '' }) {
  const { input, clip, uia } = ctx, raw = input.raw;
  const here = () => String(raw.foreground()) === String(hwnd) && !input.blocked?.(hwnd);
  // Several lines, or many letters, go over the clipboard: an Enter that is typed would send a chat.
  const short = text.length <= 600 && !UNTYPED.test(text);
  if (!short && await clip.isSecret?.()) return 'clipboard';
  for (let i = 0; i < 40 && raw.anyKeyDown(); i++) await sleep(15);
  if (!here() || raw.anyKeyDown()) return 'moved';
  if (await uia.focusedIsPassword?.()) return 'refused';
  if (mark) {
    const seen = await Promise.resolve(uia.before(mark)).catch(() => null);
    if (seen === false) return 'mark';
    // A part of a page that says neither that it can be written in nor what stands in it: backspaces could do anything there.
    if (seen === null) { const f = await Promise.resolve(uia.focused?.({ value: false })).catch(() => null); if ([50026, 50003].includes(f?.type) && f.readonly !== false) return 'mark'; }
    if (!here()) return 'moved';
    const more = await away();
    if (!here()) return 'moved';
    if (text) text += more;
  }
  if (!text || (short && input.complete(hwnd, text))) return '';
  // What a password manager has put there would be gone for good.
  if (await clip.isSecret?.()) return put();
  try { await clip.put({ text, ...(html && { html }) }); } catch { return put(); }
  try {
    if (!here()) return put();
    await input.combo(['ctrl', 'v']);
    clip.pasted();
    return '';
  } finally { setTimeout(() => ctx.agent?.running || clip.giveBack?.(), BACK_MS).unref?.(); }
  /**
   * Takes the mark away, letter by letter as it stands there: the space behind it may not have arrived, or not count for the program, and then
   * one backspace too many would take a letter of theirs. @returns the spaces that they have typed behind it meanwhile
   */
  async function away() {
    const words = mark.trimEnd(), gap = [...mark].length - [...words].length, reads = () => Promise.resolve(uia.behind?.(mark.length + 40)).then((r) => r?.text ?? null).catch(() => null);
    const spaces = (t) => /[^\S\n]*$/.exec(t)[0].length;
    let seen = await reads();
    for (const end = Date.now() + LANDS_MS; seen !== null && spaces(seen) < gap && Date.now() < end; seen = await reads()) await sleep(30);
    const theirs = seen?.trimEnd().toLowerCase().endsWith(words.toLowerCase()) ? seen.trimEnd().slice(0, -words.length) : null;
    if (!here()) return '';
    if (theirs === null) { await input.taps('backspace', [...mark].length); return ''; }
    const there = spaces(seen);
    await input.taps('backspace', [...words].length + there);
    // It did arrive after all, so the first letter of the mark still stands there.
    const left = there < gap && here() ? await reads() : null, n = left === null ? 0 : [...words].findIndex((_, i, all) => left.toLowerCase().endsWith((theirs.slice(-20) + all.slice(0, i + 1).join('')).toLowerCase())) + 1;
    if (n > 0 && n <= gap && here()) await input.taps('backspace', n);
    return ' '.repeat(Math.max(0, there - gap));
  }
  /** Couldn't be put in after the mark was taken away: the mark comes back. */
  function put() { if (mark && here()) input.complete(hwnd, mark); return 'clipboard'; }
}

module.exports = { insert };
