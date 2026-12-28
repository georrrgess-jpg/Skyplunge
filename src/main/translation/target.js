'use strict';
// One foreground window, never a screen crop. A menu, a switch of tab or
// a failed check ends the read before any text can leave the PC.
const { isBrowser } = require('../apps');
const { offLimits } = require('../text/selected');
const { cleanUrl, forbidden, openTitle } = require('../spaces/safe');
const { isProtected, version } = require('../private-view');
const { isSecret } = require('../memory/secrets');
const { wrap } = require('../ocr/careful');

const PRIVATE = 'I can’t check this window for private content. Choose a different window.';
const MOVED = 'The window changed. Bring it to the front and ask again.';
const HIDDEN = /\b(?:inc[oó]gnit[oa]|inprivate|guest (?:mode|window|profile)|private (?:browsing|mode|window|tab|session)|privater modus|navigation privée|navegaci[oó]n privada|ventana privada|navegação privada|navegação anônima|tor browser)\b|^\s*private\s*$|\(private\)|隐身|無痕|シークレット|プライベート|시크릿|инкогнито/iu;
// apps.isBrowser also matches a window title. That can help find a tab but
// is not reliable proof of a supported browser. Fail closed on other hosts
// and on a browser shell found by its controls instead of its process name.
const WEB_HOST = /browser|chrom(?:e|ium)|msedge|firefox|waterfox|librewolf|floorp|pale[ -]?moon|basilisk|seamonkey|icecat|duckduckgo|thorium|falkon|iexplore|webview|opera gx|(?:^|[\s-])(?:zen|orion|yandex|safari|mullvad|vivaldi|brave|tor)(?:$|[\s.-])/i;
const WEB_CONTROL = /\b(?:address(?: and search)? bar|search or enter (?:a |web )?address|search or type (?:a |an )?(?:url|web address)|location bar|omnibox|url ?bar|browser tabs?|tab strip|bookmark this (?:page|tab)|reload this page|open a new tab|browsing history)\b|^(?:new tab|web address|go to address|search the web|address|url|addressEditBox)$/i;
const knownBrowser = (w) => isBrowser({ exe: w.exe.toLowerCase().replace(/\.exe$/, ''), title: '' });
const unknownBrowser = (w) => !knownBrowser(w) && (isBrowser(w) || WEB_HOST.test(w.exe + ' ' + w.title));
const hidden = (item) => item?.hidden || item?.private || item?.incognito || item?.protected || item?.isPrivate;
const CREDENTIAL = /\b(?:password|passcode|passphrase|pin(?: code)?|verification code|security code|one[ -]time code|cvc|cvv|account number|card number|routing number|mot de passe|contrase[ñn]a|passwort|senha|wachtwoord|hasło)\b|пароль|密码|密碼|パスワード|비밀번호/iu;
const refused = (message) => Object.assign(new Error(message), { translation: true });
const same = (a, b) => !!a && !!b && String(a) === String(b);
const bounds = (r) => !!r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0;
const matches = (a, b) => a && b && ['x', 'y', 'w', 'h'].every((k) => a[k] === b[k]);
const allowed = (w) => w?.id && w.front !== false && !w.minimized && !w.bubble && w.exe && w.title && !hidden(w) && !unknownBrowser(w) &&
  !/^(?:bob|electron|credentialui|credentialuibroker|logonui|consent|lockapp)$/i.test(w.exe) && !isProtected(w.id) &&
  !offLimits(w) && !forbidden(w) && openTitle(w.title) && !HIDDEN.test(w.title) && !isSecret(w.title);

function current(ctx) {
  // Shared desktop jobs virtualize input.foreground(). The user's actual
  // keyboard window is the one meant by “this window”.
  const { input } = ctx;
  if (!ctx.isWin || !input.raw?.frontWindow || !ctx.uia?.scout?.ask) throw refused('Window translation needs Windows text recognition and accessibility.');
  const w = input.raw.frontWindow();
  if (!allowed(w) || !same(w.id, input.raw.foreground())) throw refused(PRIVATE);
  if (ctx.parts?.sidekick?.isGame?.(w)) throw refused('I won’t capture a game for window translation.');
  const pid = input.raw.pidOf(w.id), area = input.frame(w.id);
  if (!pid || !bounds(area) || area.w < 120 || area.h < 72 || area.w * area.h > 32e6) throw refused(MOVED);
  return { id: w.id, pid, exe: w.exe, title: w.title, area, since: version(), browser: knownBrowser(w) };
}

function still(ctx, target, signal) {
  signal?.throwIfAborted();
  if (!same(target.id, ctx.input.raw.foreground())) throw refused(MOVED);
  unchangedTarget(ctx, target);
}

// May also be checked while Bob's own composer holds the keyboard. This
// checks only the identity of the original window and permits no reads.
function unchangedTarget(ctx, target) {
  const { input, talk } = ctx, raw = input.raw, { id } = target;
  if (isProtected(id, target.since) || !same(raw.pidOf(id), target.pid) ||
      input.titleOf(id) !== target.title || !matches(input.frame(id), target.area) || talk.active === false ||
      ctx.parts?.sidekick?.isGame?.(target)) throw refused(MOVED);
}

function rect(r, margin = 5) {
  if (!bounds(r)) throw refused(PRIVATE);
  return { x: r.x - r.w / 2 - margin, y: r.y - r.h / 2 - margin, w: r.w + 2 * margin, h: r.h + 2 * margin };
}

/** @param boxes true: text boxes stay in the picture, for what never leaves this PC. Passwords and the like never do. */
async function inspect(ctx, target, signal, { boxes = false } = {}) {
  still(ctx, target, signal);
  const { uia, input } = ctx, { id, browser, area } = target;
  const masks = [];
  if (browser) {
    const info = input.windowInfo(id), bar = info && await uia.address(id, info, { privacy: true });
    if (bar?.hidden !== false || !bar.address?.trim() || !(info.scale > 0)) throw refused(PRIVATE);
    const address = bar.address.trim();
    if (!cleanUrl(/^https?:\/\//i.test(address) ? address : `https://${address}`) || /^(?!https?:)[a-z]+:/i.test(address)) throw refused(PRIVATE);
    if (target.address && target.address !== address) throw refused(MOVED);
    target.address = address;
    // The browser's tabs, address bar and bookmark names are not page text.
    masks.push({ x: area.x, y: area.y, w: area.w, h: Math.ceil(132 * info.scale) });
  }
  still(ctx, target, signal);
  const [focus, list] = await Promise.all([
    uia.focused(),
    uia.scout.ask({ kind: 'outline', hwnd: id, popups: [], words: true, most: 2000, urls: false, privacy: true }, 2200),
  ]);
  still(ctx, target, signal);
  if (focus?.password !== false || !Array.isArray(list) || !list.length || list.length >= 2000) throw refused(PRIVATE);
  for (const item of [focus, ...list]) {
    const name = String(item?.name || '').trim();
    if (hidden(item) || HIDDEN.test(name) || (!browser && WEB_CONTROL.test(name))) throw refused(PRIVATE);
  }
  if (browser) {
    // A side panel or a vertical tab strip can be outside the page on the
    // left or right. Crop those out too when a provider exposes the document.
    const page = list.filter((item) => item?.type === 50030 && bounds(item)).sort((a, b) => b.w * b.h - a.w * a.h)[0];
    if (page) {
      const doc = rect(page, 0), right = doc.x + doc.w, bottom = doc.y + doc.h;
      masks.push({ ...area, h: doc.y - area.y }, { ...area, w: doc.x - area.x },
        { ...area, x: right, w: area.x + area.w - right }, { ...area, y: bottom, h: area.y + area.h - bottom });
    }
  }
  for (const item of list) {
    if (!Number.isInteger(item?.type) || (item.password !== undefined && typeof item.password !== 'boolean')) throw refused(PRIVATE);
    // An unnamed edit in an embedded web view might not identify itself
    // as a password field. Exclude edit boxes even in a native application.
    if (item.password || item.type === 50004) {
      if (item.focused && (item.password || CREDENTIAL.test(item.name || ''))) throw refused(PRIVATE);
      if (!boxes || item.password || CREDENTIAL.test(item.name || '')) masks.push(rect(item));
    }
  }
  // An unrecognized password entry with focus must not be guessed at.
  if (focus.type === 50004 && CREDENTIAL.test(focus.name || '')) throw refused(PRIVATE);
  return masks;
}

function hide(frame, masks, area) {
  const { w, h, bits } = frame, redactions = [];
  for (const box of masks) {
    const x = Math.max(0, Math.floor((box.x - area.x) * w / area.w)), y = Math.max(0, Math.floor((box.y - area.y) * h / area.h));
    const x2 = Math.min(w, Math.ceil((box.x + box.w - area.x) * w / area.w)), y2 = Math.min(h, Math.ceil((box.y + box.h - area.y) * h / area.h));
    if (x2 <= x || y2 <= y) continue;
    for (let j = y; j < y2; j++) bits.fill(255, (j * w + x) * 4, (j * w + x2) * 4);
    redactions.push({ x, y, w: x2 - x, h: y2 - y });
  }
  return redactions;
}

async function snapshot(ctx, target, signal, how) {
  const masks = await inspect(ctx, target, signal, how);
  const { area, id } = target;
  const width = Math.max(1, Math.floor(Math.min(area.w, 3000, 3000 * area.w / area.h)));
  // PrintWindow uses this one handle. uia.picture() would also include popups.
  const frame = await ctx.uia.scout.ask({ kind: 'picture', hwnds: [id], area, width, single: true }, 2600);
  still(ctx, target, signal);
  if (!(frame?.bits instanceof Uint8Array) || frame.w !== width || frame.h !== Math.round(width * area.h / area.w) ||
      frame.bits.length !== frame.w * frame.h * 4) throw refused('This app doesn’t provide a usable picture of its window.');
  await verify(ctx, target, masks, signal, how);
  const redactions = hide(frame, masks, area);
  return { frame, masks, redactions };
}

// An edit field may have appeared or moved while Windows painted the frame.
// Reject a stale mask before OCR and once more before any text leaves.
async function verify(ctx, target, masks, signal, how) {
  const next = await inspect(ctx, target, signal, how);
  if (next.length !== masks.length || next.some((r, i) => !matches(r, masks[i]))) throw refused(MOVED);
}

async function read(ctx, frame, signal, lang) {
  const data = await (ctx.translation?.wrap || wrap)(frame.bits, frame.w, frame.h);
  signal.throwIfAborted();
  if (!data || !ctx.agent.reader?.able) throw refused('Add text recognition for the source language in Windows settings.');
  let words;
  try { words = await ctx.agent.reader.read({ data, plain: true, signal, lang }); }
  catch (e) {
    if (e?.code === 'none' || e?.code === 'language') throw refused('Add text recognition for this language in Windows settings or select a different reading language.');
    throw e;
  }
  if (words?.turned || Math.abs(words?.angle || 0) > 2 || words?.w !== frame.w || words?.h !== frame.h || !Array.isArray(words?.lines)) {
    throw refused('I can’t line up those words with the window. Try a larger, upright view.');
  }
  return words.lines;
}

module.exports = { current, still, unchangedTarget, allowed, inspect, snapshot, read, refused, verify, PRIVATE, MOVED, CREDENTIAL };
