'use strict';
// A quiet button may already have sent a message or started a download. Remember the input that actually
// went out, across replies and reconnects. That is a reason to check the result, never proof of success.
const { createHash } = require('node:crypto');
const { assess, labelRisk } = require('./risk');
const { plain, short } = require('./outline');
const { Aborted } = require('./input');
const { complaint } = require('./aftermath');
const { appOf } = require('./guides');
const { press } = require('./aim');
const { refusal, silent } = require('./steps/waiting');
const { when } = require('./stakes');

const KEEP = 12;
const QUIET_MS = 3000; // before that a site may still be at it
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

/**
 * A choice is as much a part of what goes out as a text is: "Not for kids", a tick at the terms. Only one that has changed something
 * counts, so that ticking what is ticked already does not make a second message of the first.
 */
function chosen(bob, name, value) {
  const { ledger } = bob, id = String(bob.input.foreground() ?? '');
  if (!ledger || !name) return;
  if (!drafts.has(ledger)) drafts.set(ledger, new Map());
  const all = drafts.get(ledger), draft = all.get(id) || {};
  all.set(id, draft);
  draft.choices = new Map(draft.choices || []).set(plain(name), String(value));
}
/** The day and the time that were pressed on the way, and a date that was chosen: for the question before a booking. */
const choicesOf = (bob) => [...(drafts.get(bob.ledger)?.get(String(bob.input.foreground() ?? ''))?.choices || [])].filter(([k]) => k === 'day' || k === 'time').map(([, v]) => v);
const picked = (draft) => (draft.choices?.size ? digest([...draft.choices].map((c) => c.join('=')).sort().join('\n')) : '');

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
  return { entry, to, draft, choice: picked(draft) };
}

/** Return a receipt to file only AFTER the click or key lands. No titles, UI text or message bodies in the receipt. */
function before(bob, { kind, name }, spot = {}, tail = '', win = null) {
  const { ledger, input, goal, batch } = bob, round = batch?.going;
  const title = digest(win?.title ?? input.foregroundTitle() ?? ''), window = String(win?.id ?? input.foreground() ?? '');
  const { x, y, mark, url } = spot;
  const { entry, to, draft, choice } = payload(ledger, kind, window, title, tail);
  const item = {
    kind, name: name && digest(name), title, window, x, y, mark: mark && digest(mark), ...(choice && { choice }),
    url: url && digest(url), entry, to, said: goal?.said.length || 0,
  };
  const old = (ledger.effects || []).findLast((p) => {
    if (p.kind !== kind || p.title !== title || p.window !== window || p.entry !== item.entry || (p.choice || '') !== choice) return false;
    if (to.some((v, i) => v !== (p.to?.[i] || ''))) return false;
    if (p.url && item.url) return p.url === item.url;
    if (name && p.name && p.name !== item.name) return false;
    if (p.mark && item.mark) return p.mark === item.mark;
    return x == null || p.x == null || Math.hypot(x - p.x, y - p.y) <= 10;
  });
  // Each new round is deliberate. Replaying the block from its first line is a different matter.
  const another = round && old?.round === round && old.at < round.at;
  item.times = (old?.times || 0) + 1;
  const pressed = old && refused.has(old) && refused.get(old).no; // the page has said itself that it did not take it
  if (old && !another && !pressed && item.times > copies(goal?.text || '', kind) && !requestedAgain(bob, old)) {
    bob.granted = false;
    draft.hash = null; // rewriting a blocked draft using another method is still the same attempt
    const proof = batch?.proof || /^(?:until|expect) /i.test(ledger.lines.at(-1) || '');
    const check = kind === 'download' ? 'Check Downloads for the file or wait for it to arrive.' : 'Check the result before going on.';
    const saw = proof ? ' Review what you already waited for.' : '';
    throw Object.assign(new Error('Stopped a duplicate ' + kind + '. The earlier input already ran and may have worked.' + saw + ' ' + check + ' Do not try another way. Ask the user if a repeat is needed.'), { pushedBack: true, duplicate: true });
  }
  return () => {
    bob.granted = false; // a later key in the very same line needs its own permission
    draft.hash = null;
    if (kind === 'send' && !win) bob.typed = '';
    if (round) Object.defineProperties(item, { round: { value: round }, at: { value: round.at } });
    ledger.effects = [...(ledger.effects || []).filter((p) => p !== old).slice(1 - KEEP), item];
    if (kind !== 'download') refused.set(item, { press: bob.pressed, pays: kind === 'purchase' });
  };
}

// What was there before a press that sends something, for as long as the job is in memory. A receipt that was written down has none, and stands.
const refused = new WeakMap();
/**
 * "Please choose an audience" beside a form that is still there as it was: then the last press has sent nothing, and the next one is no
 * second message. Silence, a lost connection or a page that is still on its way say nothing of the kind. For money it takes more than
 * that the page wants something else filled in: it has to say itself that it did not go through.
 */
async function turnedDown(bob) {
  const last = bob.ledger?.effects?.at(-1), about = last && refused.get(last);
  if (!about?.press || about.no) return;
  const why = await refusal(bob, about.press).catch(() => '');
  about.no = about.pays ? why.split(' | ').some((l) => complaint(l) && !DOUBLE.test(l)) : !!why;
}

/** The same said in a box that came up and was closed: "Please say whether the clip is made for kids." */
const WANTS = /^please\b|\b(?:you (?:must|need to|have to)|(?:is|are) (?:required|missing|not valid|invalid)|choose|select|enter|fill in) /i, DOUBLE = /\b(?:already|again|twice|duplicate|progress|wait|moment|thank)/i;
function boxSaid(bob, words) {
  const last = bob.ledger?.effects?.at(-1), about = last && refused.get(last);
  if (about?.press && !about.pays && Date.now() - about.press.at < 15e3 && WANTS.test(words) && !DOUBLE.test(words)) about.no = true;
}

function button(bob, cmd, to, win = null) {
  if (['right', 'middle'].includes(cmd.how || cmd.op)) return;
  const hit = to.hit || to;
  if (bob.batch) bob.batch.target = { cmd, hit }; // what a question that comes now is about
  // "Tuesday", "16:20": buttons that are as much a part of the booking as the name in its form.
  const part = when(hit.name || cmd.name || cmd.label || '');
  if (part && !win) chosen(bob, part, hit.name || cmd.name || cmd.label);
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
  if (action(cmd.names?.[0])) await turnedDown(bob);
  const last = bob.ledger?.effects?.at(-1), about = last && refused.get(last);
  batch.beforePress = (hit) => { record = button(bob, cmd, hit); };
  const go = () => press(bob, cmd, batch).catch(async (e) => {
    // Pressed once, and the page has not stirred for a good while: only they can say whether it may be pressed again. It costs no reply to ask.
    if (!e.duplicate || !about?.press || about.asked || Date.now() - about.press.at < QUIET_MS || ['never'].includes(bob.settings.get('approval')) || !bob.consent) throw e;
    if (!(await silent(bob, about.press, batch.signal))) throw e;
    about.asked = true;
    const name = short(cmd.names?.[0] || 'it', 40), { yes, why } = await bob.consent(`“${name}” was pressed once, and nothing shows that it worked. Press it again?`);
    if (batch.signal.aborted) throw new Aborted();
    if (!yes) bob.refused = true;
    if (!yes) throw new Error(`the user did not want “${name}” pressed again${why ? ` (${why})` : ''}; do not retry`);
    await bob.yieldToUser(batch.signal);
    if (!(await silent(bob, about.press, batch.signal))) throw Object.assign(new Error(`The page has changed while they were asked, so “${name}” was not pressed again. Look at it first.`), { pushedBack: true });
    Object.assign(about, { no: true });
    bob.granted = true; // to just this press
    return press(bob, cmd, batch);
  });
  try {
    const hit = await go();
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

module.exports = { picked: choicesOf, button, named, keyboard, entered, chosen, boxSaid };
