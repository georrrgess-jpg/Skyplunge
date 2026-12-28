'use strict';
// Puts the finished text where their cursor is, in the place of the mark they have typed. It looks once more whether it is still
// the same window and whether the mark really stands in front of the cursor; if not, nothing is touched.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BACK_MS = 700;

/** @returns '' when it is in, or why not: 'moved', 'mark', 'clipboard', 'refused' */
async function insert(ctx, text, { hwnd, mark = '', html = '' }) {
  const { input, clip, uia } = ctx, raw = input.raw;
  const here = () => String(raw.foreground()) === String(hwnd) && !input.blocked?.(hwnd);
  // Several lines, or many letters, go over the clipboard: an Enter that is typed would send a chat.
  const short = text.length <= 600 && !/[\n\t]/.test(text);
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
    await input.taps('backspace', [...mark].length);
    if (!here()) return 'moved';
  }
  if (short && input.complete(hwnd, text)) return '';
  try { await clip.put({ text, ...(html && { html }) }); } catch { return put(); }
  try {
    if (!here()) return put();
    await input.combo(['ctrl', 'v']);
    clip.pasted();
    return '';
  } finally { setTimeout(() => ctx.agent?.running || clip.giveBack?.(), BACK_MS).unref?.(); }
  /** Couldn't be put in after the mark was taken away: the mark comes back. */
  function put() { if (mark && here()) input.complete(hwnd, mark); return 'clipboard'; }
}

module.exports = { insert };
