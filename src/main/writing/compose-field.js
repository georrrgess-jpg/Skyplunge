'use strict';
// Bind dictation to one editable UIA field and the exact preceding text.
// Never navigate, paste through the clipboard, or search for a lost passage.
const { version, isProtected } = require('../private-view');
const { assess } = require('../risk');
const { context, MAX, paragraph } = require('./context');
const { createHash } = require('node:crypto');

const same = (a, b) => !!a && !!b && String(a) === String(b);
const sameField = (a, b) => a && b && same(a.hwnd, b.hwnd) &&
  ['pid', 'exe', 'id', 'name', 'type', 'app', 'field'].every((k) => a[k] === b[k]);
const sameCaret = (a, b) => a === b || a && b && ['x', 'y', 'w', 'h'].every((k) => a[k] === b[k]);
const verify = (a, b) => sameField(a, b) && a.window === b.window && a.text === b.text && sameCaret(a.caret, b.caret);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A follow-up needs to recognize the same cursor, not retain the rest of
// the user's paragraph, field label or document title in the session.
function fingerprint(t) {
  const { hwnd, pid, exe, id, name, type, app, field, window, text, caret } = t;
  const data = [String(hwnd), pid, exe, id, name, type, app, field, window, text, caret];
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function here(ctx, t) {
  const { input } = ctx, { raw } = input;
  return same(t.hwnd, raw.foreground()) && raw.pidOf(t.hwnd) === t.pid && !raw.ownWindow?.(t.hwnd) &&
    !isProtected(t.hwnd, t.since) && !input.protectedGame?.(t.hwnd) && !input.share?.work?.() &&
    !ctx.eyes?.locked && !ctx.eyes?.asleep;
}

async function pin(ctx) {
  if (typeof ctx.uia?.writingMatch !== 'function') return null;
  const since = version();
  const t = await context(ctx, { suggest: false, letters: MAX });
  if (!t || t.password !== false || t.readonly !== false || !t.id || !here(ctx, { ...t, since })) return null;
  return { ...t, since };
}

// Input sends a real Enter for LF. That could submit a message or run a
// search. Keep the list inline everywhere except a native document editor.
function format(t, words) {
  const text = words.replace(/\r\n?/g, '\n');
  if (!text.trim() || /[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(text)) return '';
  if (!text.includes('\n')) return text;
  if (t.field === 'document' && t.type === 50030 && /^(?:winword|notepad|wordpad)$/.test(t.exe) &&
      !assess({ op: 'type', text }, { windowTitle: t.window, elementName: t.name, app: t.app })) return text;
  return text.replace(/(^|\n+)[•*-] /g, (_, gap) => gap ? '  • ' : '• ').replace(/\n+/g, ' ');
}

async function select(ctx, t, text, guard) {
  const { uia } = ctx;
  // The ordinary scribe can ignore spaces. A rewrite must check the exact
  // range and the runtime identity on both sides of selecting it.
  if (await uia.writingMatch(t, text) !== true) return false;
  guard();
  if (await uia.writingMatch(t, text, { select: true }) !== true) return false;
  guard();
  return await uia.writingMatch(t, text, { selected: true }) === true;
}

async function write(ctx, t, words, previous, signal, guard) {
  const { input } = ctx, text = format(t, words);
  if (!text) return null;
  // Releasing a chord need not release its modifiers at the same time.
  for (let i = 0; i < 20 && input.raw.anyKeyDown?.(); i++) {
    guard();
    await wait(20);
  }
  if (input.raw.anyKeyDown?.() || !verify(t, await pin(ctx))) return null;
  guard();
  if (previous && !await select(ctx, t, previous.text, guard)) return null;
  const prefix = !previous ? t.text : t.text.length < MAX && t.text.endsWith(previous.text) ? t.text.slice(0, -previous.text.length) : null;
  let target, written = '';
  // One native SendInput batch at a time, with a new UIA check between
  // batches. Never retry text if the app is slow or has changed it.
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 12) {
    const piece = chars.slice(i, i + 12).join('');
    guard();
    if (input.raw.anyKeyDown?.()) return null;
    await input.type(piece, signal);
    written += piece;
    guard();
    for (let read = 0; ; read++) {
      target = await pin(ctx);
      guard();
      if (!sameField(t, target) || t.window.replace(/^\*/, '') !== target.window.replace(/^\*/, '')) return null;
      if (prefix === null ? target.text.endsWith(paragraph(written, MAX)) : target.text === paragraph(prefix + written, MAX)) break;
      if (read === 2) return null;
      await wait(35);
      guard();
    }
  }
  if (await ctx.uia.writingMatch(target, text) !== true) return null;
  guard();
  return { fingerprint: fingerprint(target), text };
}

module.exports = { pin, verify, write, here, fingerprint };
