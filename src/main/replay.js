'use strict';
// A quiet button may already have sent a message or started a download. Remember the input that actually
// went out, across replies and reconnects. That is a reason to check the result, never proof of success.
const { createHash } = require('node:crypto');
const { assess, labelRisk } = require('./risk');
const { plain } = require('./outline');
const { appOf } = require('./guides');
const { press } = require('./aim');

const KEEP = 12;
const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 24);
const REQUEST = {
  download: /\bdownload\b/i, send: /\b(?:send|post|publish|tweet)\b/i,
  purchase: /\b(?:buy|purchase|pay|order|book|reserve|donate|transfer)\b/i, submit: /\bsubmit\b/i,
};
const DOWNLOAD = /^(?:(?:free|direct|start|now) )?(?:download|herunterladen|telecharger|descargar|scarica|downloaden|baixar)\b(?! (?:settings|history|options|menu|folder|manager|page)\b)/;
const SEND = /^(?:send|post|publish|tweet|senden|absenden|versenden|envoyer|enviar|invia|verzenden|versturen|отправить|送信|发送|發送|보내기)/i;
const BUY = /^(?:buy|purchase|pay|place |(?:complete|confirm|finish) |order now|book now|bid now|reserve|donate|transfer|(?:jetzt )?(?:kaufen|bestellen|bezahlen)|acheter|payer|comprar|pagar|acquista|compra|paga|購入|支払|购买|購買|付款)/i;

function action(label) {
  if (!label) return null;
  const name = plain(label).replace(/ (?:button|link|icon)$/, '');
  if (DOWNLOAD.test(name)) return { kind: 'download', name };
  const verb = labelRisk(label);
  if (!verb || !name.startsWith(plain(verb))) return null;
  const kind = SEND.test(verb) ? 'send' : BUY.test(verb) ? 'purchase' : /^submit$/i.test(verb) ? 'submit' : '';
  return kind ? { kind, name } : null;
}

// Only the user's words can ask for extra copies. "Don't send twice" and "download all" give no such licence.
function copies(text, kind) {
  const clause = text.split(/[,.;]|\b(?:and|then)\b/i).find((s) => REQUEST[kind].test(s));
  if (!clause || /\b(?:not|never|don['’]?t|avoid|without)\b/i.test(text)) return 1;
  const m = /\b(?:twice|thrice|(?:two|three|\d+) times)\b/i.exec(clause)?.[0].toLowerCase();
  return !m ? 1 : /^(?:twice|two)/.test(m) ? 2 : /^(?:thrice|three)/.test(m) ? 3 : parseInt(m, 10);
}

const repeat = (s) => /\b(?:once more|again|retry|another copy)\b/i.test(s) && !/\b(?:not|never|don['’]?t|avoid|without)\b/i.test(s);
const AGAIN = /^(?:yes[, ]+)?(?:do it |try )?(?:once more|again|retry)[.! ]*$/i;

function requestedAgain(bob, old) {
  const about = REQUEST[old.kind];
  // A generic yes (or an automatic one with approval turned off) says nothing about a second copy.
  if (bob.granted && !bob.batch?.going && bob.settings.get('approval') !== 'never' && about.test(bob.grantedFor) && repeat(bob.grantedFor)) return true;
  return bob.goal?.said.slice(old.said).some((s) => s.how !== 'maybe' && repeat(s.text) && (about.test(s.text) || AGAIN.test(s.text)));
}

// LineStream splits long typing at arbitrary spaces. Hash the actual text incrementally, per
// job and window, so those cuts and the choice of paste/type/set make no difference.
const drafts = new WeakMap();
const address = (field) => /^(?:to|recipients?|cc|bcc)$/i.test(plain(field)) && plain(field).replace(/^recipients?$/, 'to');
const body = (text) => text.replace(/\r\n?/g, '\n');
function entered(bob, text, field = null, win = null) {
  const { ledger } = bob;
  if (!ledger) return;
  const id = String(win?.id ?? bob.input.foreground() ?? '');
  if (!drafts.has(ledger)) drafts.set(ledger, new Map());
  const all = drafts.get(ledger), draft = all.get(id) || {};
  all.set(id, draft);
  const key = field && address(field);
  if (key) draft[key] = text.trim() && digest(text.trim().toLowerCase());
  else {
    if (field !== null || !draft.hash) draft.hash = createHash('sha256');
    draft.hash.update(body(text));
  }
}

function payload(ledger, kind, window, title, tail) {
  const prior = ledger.effects?.findLast((p) => p.kind === kind && p.window === window && p.title === title);
  const draft = drafts.get(ledger)?.get(window) || {};
  // Older ledgers only have command lines. Never mix in another window's typing once tracking starts.
  if (!drafts.has(ledger) && !tail && ledger.lines.length) {
    for (const line of ledger.lines) {
      if (/^type .*\\n$/i.test(line)) continue;
      const m = /^set (.+?)\s*:\s?(.*)$/i.exec(line), key = m && address(m[1]);
      const text = m ? m[2] : /^(?:type|write|paste|fill|live) (.*)$/i.exec(line)?.[1];
      if (key) draft[key] = digest(text.trim().toLowerCase());
      else if (text !== undefined) draft.hash = createHash('sha256').update(text);
    }
  }
  const hash = draft.hash?.copy();
  const entry = hash || tail ? (hash || createHash('sha256')).update(body(tail)).digest('hex').slice(0, 24) : prior?.entry || digest('');
  const to = kind === 'send' ? ['to', 'cc', 'bcc'].map((k, i) => draft[k] ?? prior?.to?.[i] ?? '') : [];
  return { entry, to, draft };
}

/** Return a receipt to file only AFTER the click or key lands. No titles, UI text or message bodies in the receipt. */
function before(bob, { kind, name }, spot = {}, tail = '', win = null) {
  const { ledger, input, goal, batch } = bob, round = batch?.going;
  const title = digest(win?.title ?? input.foregroundTitle() ?? ''), window = String(win?.id ?? input.foreground() ?? '');
  const { x, y, mark, url } = spot;
  const { entry, to, draft } = payload(ledger, kind, window, title, tail);
  const item = {
    kind, name: name && digest(name), title, window, x, y, mark: mark && digest(mark),
    url: url && digest(url), entry, to, said: goal?.said.length || 0,
  };
  const old = (ledger.effects || []).findLast((p) => {
    if (p.kind !== kind || p.title !== title || p.window !== window || p.entry !== item.entry) return false;
    if (to.some((v, i) => v !== (p.to?.[i] || ''))) return false;
    if (p.url && item.url) return p.url === item.url;
    if (name && p.name && p.name !== item.name) return false;
    if (p.mark && item.mark) return p.mark === item.mark;
    return x == null || p.x == null || Math.hypot(x - p.x, y - p.y) <= 10;
  });
  // Each new round is deliberate. Replaying the block from its first line is a different matter.
  const another = round && old?.round === round && old.at < round.at;
  item.times = (old?.times || 0) + 1;
  if (old && !another && item.times > copies(goal?.text || '', kind) && !requestedAgain(bob, old)) {
    bob.granted = false;
    draft.hash = null; // rewriting a blocked draft using another method is still the same attempt
    const proof = batch?.proof || /^(?:until|expect) /i.test(ledger.lines.at(-1) || '');
    const check = kind === 'download' ? 'Check Downloads for the file or wait for it to arrive.' : 'Check the result before going on.';
    const saw = proof ? ' Review what you already waited for.' : '';
    throw Object.assign(new Error('Stopped a duplicate ' + kind + '. The earlier input already ran and may have worked.' + saw + ' ' + check + ' Do not try another way. Ask the user if a repeat is needed.'), { pushedBack: true });
  }
  return () => {
    bob.granted = false; // a later key in the very same line needs its own permission
    draft.hash = null;
    if (kind === 'send' && !win) bob.typed = '';
    if (round) Object.defineProperties(item, { round: { value: round }, at: { value: round.at } });
    ledger.effects = [...(ledger.effects || []).filter((p) => p !== old).slice(1 - KEEP), item];
  };
}

function button(bob, cmd, to, win = null) {
  if (['right', 'middle'].includes(cmd.how || cmd.op)) return;
  const hit = to.hit || to;
  if (bob.batch) bob.batch.target = { cmd, hit }; // what a question that comes now is about
  const what = action(hit.name) || action(hit.button) || action(cmd.name) || action(cmd.label);
  if (!what) return;
  if ((cmd.how || cmd.op) === 'double' && !/\bdouble[ -]?click\b/i.test(bob.request)) {
    bob.granted = false;
    throw Object.assign(new Error('A double click could do this twice. Nothing was clicked. Use a single click.'), { pushedBack: true });
  }
  return before(bob, what, { x: hit.x, y: hit.y, mark: to.mark || hit.mark, url: hit.url }, '', win);
}

// aim.js may resolve a number or a near name, or have to find the button again if it moved.
async function named(bob, cmd, batch) {
  let record;
  batch.beforePress = (hit) => { record = button(bob, cmd, hit); };
  try {
    const hit = await press(bob, cmd, batch);
    if (!hit?.on) record?.();
    return hit;
  } catch (e) {
    if (e.landed) record?.();
    throw e;
  } finally {
    batch.beforePress = null;
  }
}

/** Enter in an editor or search box is ordinary typing. Reuse the send check for chats and mail shortcuts. */
function keyboard(bob, cmd, focused, writing) {
  const what = action(focused);
  const tail = cmd.op === 'type' ? cmd.text.slice(0, -1) : '';
  if (what) return before(bob, what, {}, what.kind === 'send' || what.kind === 'submit' ? tail : '');
  if (writing) return;
  const question = assess(cmd, { windowTitle: bob.input.foregroundTitle(), app: appOf(bob.front()), typed: bob.typed, unseen: true });
  if (question?.startsWith('Send ')) return before(bob, { kind: 'send', name: '' }, {}, tail);
}

module.exports = { button, named, keyboard, entered };
