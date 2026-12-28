'use strict';
// "Shall I press Send?", and they press Send themselves. That is no yes: it is done, by them, and must not be done once more.
// It counts only for the very button that he asks about, in the window it is in, and only once something has come of it. A press
// on anything else means nothing here, however close it is.
const { pick, plain, sameControl } = require('../outline');
const { labelRisk } = require('../risk');
const { complaint } = require('../aftermath');
const { sleep } = require('../input');

const PAD = 3; // so far beside it a press still counts
const HIT_MS = 300; // so long the look at what is under the pointer may take
const COMES_MS = 1500; // so long what they pressed may take to show anything
const LOOKS = [50, 90, 130, 180, 240, 320, 420]; // between two looks for that
const PRESSED = new Set([50000, 50005, 50011, 50031, 50007, 50019]);

const BUTTON = 50000;
const OPS = new Set(['press', 'click', 'double', 'key']);

const LEAD = /^(?:(?:okay|ok|so|now|ready|it'?s ready|all set)[,.:!]? )?(?:(?:shall|should|can|may) i|do you want me to|want me to|would you like me to|(?:is it )?ok(?:ay)? (?:to|if i)|ready (?:to|for me to))\s+(?:now |go ahead and |then )*/i;

const within = (r, p, pad = PAD) => Math.abs(p.x - r.x) <= r.w / 2 + pad && Math.abs(p.y - r.y) <= r.h / 2 + pad;

/** The button that a question is about by its verb, when the window in front has just one of that name: "Send it to Dana?" and there is Send. */
function byVerb(items, question) {
  const asked = question.replace(LEAD, ''), verb = labelRisk(asked);
  if (!verb || !plain(asked).startsWith(plain(verb))) return null;
  const hits = items.filter((r) => PRESSED.has(r.type) && r.name && r.name.length < 40 && plain(r.name).split(' ')[0] === plain(verb).split(' ')[0]);
  return hits.length === 1 ? hits[0] : null;
}

/** Which of these things a step or a question is about, or null. */
function among(eyes, items, { cmd, question = '', at = null }) {
  if (!cmd || !OPS.has(cmd.op)) return null;
  let it = null;
  if (cmd.op === 'press') {
    const got = cmd.names ? pick(items, cmd.names) : { item: (eyes.uia.numbered?.items || []).find((r) => r.id === cmd.id) };
    if (got?.item && !got.near) it = got.item; // "Send feedback" is not the Send he means
  } else if (['click', 'double'].includes(cmd.op) && at) {
    const p = at(cmd.x, cmd.y);
    it = items.filter((r) => within(r, p, 0) && PRESSED.has(r.type)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  }
  return it || byVerb(items, question);
}

/** Whether two titles are of the same page. Windows and tabs count their news and their minutes in them. */
const flat = (title) => String(title || '').toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim();
const samePage = (a, b) => a === b || flat(a) === flat(b);

/** Their press with what was under the pointer at that moment: a moment later it may be gone. */
function glimpse(eyes, p) {
  const now = eyes.now();
  if (now.id && p.on?.id === now.id) now.title = eyes.titleThen(now.id, p);
  p.title ??= now.title; // the page it was on: a press leads to another one
  const look = p.mouse && eyes.uia.lookAt && !eyes.private(eyes.window(now.id));
  return { p, now, hit: look ? Promise.resolve(eyes.uia.lookAt(p.x, p.y)).catch(() => null) : Promise.resolve(null) };
}

/**
 * What was under the pointer, as something to look for later. A press lands on the words of a button as often as on the button.
 * @param label what the model calls it, for one without a name; `real` is the name that the window gives it
 */
function pressed(hit, { p, now }, label = '') {
  const real = hit?.button || hit?.name || '', name = real || label;
  if (!hit || hit.password || hit.off || !name) return null; // a grey button does nothing
  return { name, real, type: hit.button ? hit.buttonType || BUTTON : hit.type, x: hit.x ?? p.x, y: hit.y ?? p.y, w: hit.w || 1, h: hit.h || 1, on: hit.button ? undefined : hit.on, loose: true, risky: labelRisk(name) || '', id: now.id, title: now.title, boxes: now.boxes };
}

/**
 * What they would have to press.
 * @param about { hit } when it is known, else { cmd, question }: the step that comes after the yes
 * @returns { name, x, y, w, h, type, id: the window, frame, title, boxes, send } or null
 */
async function targetOf(eyes, { hit, cmd, question = '', at = null }) {
  const now = eyes.now();
  if (!now.id || eyes.private(eyes.window(now.id))) return null;
  const it = hit || among(eyes, (cmd && OPS.has(cmd.op) && (await eyes.inside(now.id))?.items) || [], { cmd, question, at });
  if (!it || !Number.isFinite(it.x) || !it.w || !it.h) return null;
  const { name: real = '', x, y, w, h, type = 0, layer, automationId, url, on, rowLabel } = it, name = real || cmd?.label || cmd?.names?.[0] || '', risky = labelRisk(name) || '';
  return { name, real, x, y, w, h, type, layer, automationId, url, on, rowLabel, risky, id: now.id, title: now.title, boxes: now.boxes, frame: eyes.input.frame?.(now.id) || null, send: /^send\b/i.test(name) };
}

/** Where it is now, as its window may have been moved. */
function placed(eyes, t) {
  const f = t.frame && eyes.input.frame?.(t.id);
  return f && f.w === t.frame.w && f.h === t.frame.h ? { ...t, x: t.x + f.x - t.frame.x, y: t.y + f.y - t.frame.y } : t;
}

/** Whether this very press was on it. */
async function onIt(eyes, t, p) {
  const { input } = eyes, r = placed(eyes, t);
  if (p.title !== undefined && !samePage(p.title, t.title)) return false; // another tab of that window, and something else in this place
  if (!p.mouse) {
    // Enter or Space on the button itself, or the shortcut that sends.
    const down = (keys) => !!input.holding?.(keys);
    if (eyes.now().id !== t.id) return false;
    if (t.send && (down(['ctrl', 'enter']) || down(['alt', 's']))) return true;
    if (!down(['enter']) && !down(['space'])) return false;
    const f = await eyes.quietly(() => eyes.uia.focused?.());
    return !!f && !f.password && f.type === t.type && plain(f.name || '') === plain(t.name) && Number.isFinite(f.x) && within(r, f);
  }
  if (!within(r, p)) return false;
  const under = input.windowAt?.(p.x, p.y);
  if (under === undefined || under === null) return eyes.now().id === t.id;
  return [t.id, String(t.layer || ''), ...t.boxes].includes(String(under));
}

/**
 * What came of their press on it.
 * @returns { sure: something came of it, doubt: what the window says that went wrong }, or null when a box asks them something first and it is still open
 */
async function outcome(eyes, t, { over = () => false } = {}) {
  const from = Date.now();
  for (let i = 0; !over(); i++) {
    await sleep(LOOKS[Math.min(i, LOOKS.length - 1)]);
    const now = eyes.now(), box = now.boxes.some((b) => !t.boxes.includes(b));
    if (!eyes.there(t.id) || (!t.risky && !box && i > 1)) return { sure: true, doubt: '' }; // a plain button has done its work
    if (now.id === t.id && box) continue; // "Are you sure?" is theirs to answer as well
    eyes.forget();
    const list = await eyes.inside(t.id), items = list?.items || [];
    const still = items.length ? items.some((r) => r.type === t.type && r.name === t.real && (!t.rowLabel || r.rowLabel === t.rowLabel) && (t.on === undefined || r.on === t.on) && (t.loose || sameControl({ ...t, name: t.real, front: r.front, frame: r.frame, password: r.password, help: r.help, rowKey: r.rowKey, layer: r.layer }, r)) && Math.hypot(r.x - t.x, r.y - t.y) < 200) : null;
    const other = eyes.title(t.id) !== t.title;
    if (still === false || (other && still === null) || (other && i > 1)) {
      const doubt = list ? complaint([...(list.headings || []), ...(list.notes || [])].map((n) => n.name).join('\n')) : '';
      return { sure: true, doubt };
    }
    if (Date.now() - from > COMES_MS) return { sure: false, doubt: list ? complaint((list.notes || []).map((n) => n.name).join('\n')) : '' };
  }
  return null;
}

/**
 * Waits for their own press of it.
 * @param over () => whether the question is settled some other way  @param early presses that came before it was known what to look for
 * @param landed the one among them that is known to have been on it  @returns { sure, doubt, at } or null
 */
function follow(eyes, hub, t, { over, early = [], landed = null }) {
  return new Promise((resolve) => {
    const release = hub.hold();
    let busy = false;
    const end = (how) => {
      hub.off('press', pressed);
      hub.off('over', check);
      release();
      resolve(how);
    };
    const check = () => over() && end(null);
    const pressed = async (p) => {
      if (over()) return end(null);
      p.title ??= eyes.titleThen(t.id, p);
      if (busy) return;
      busy = true;
      const yes = p === landed || await onIt(eyes, t, p).catch(() => false), got = yes && !over() ? await outcome(eyes, t, { over }).catch(() => null) : null;
      busy = false;
      if (over()) return end(null);
      if (got) end({ ...got, at: p.at });
    };
    hub.on('press', pressed);
    hub.on('over', check);
    (async () => {
      for (const p of landed ? [landed] : early) await pressed(p);
    })();
  });
}

/**
 * Finds out what they would have to press, and follows it. Who knows what they want presses before that is found out: it may take
 * half a second in a large window, and then the button is gone already. So what they press meanwhile counts as well.
 * @param what async () => what targetOf needs  @param seen presses from just before, as glimpse() gives them, on the page in question
 * @returns { t, done: what follow() gives } or null
 */
async function seek(eyes, hub, what, { over, seen = [] }) {
  const early = [...seen], { id: from, title } = eyes.now(), release = hub.hold(), note = (p) => early.push(glimpse(eyes, p));
  hub.on('press', note);
  try {
    const about = await what(), t = over() ? null : await targetOf(eyes, about);
    for (const one of [...early].reverse()) {
      if (over()) return null;
      const under = one.now.id === from && (seen.includes(one) || samePage(one.now.title, title)) ? pressed(await Promise.race([one.hit, sleep(HIT_MS)]), one) : null;
      const it = under && (about.hit ? plain(about.hit.name || '') === plain(under.name) && about.hit : among(eyes, [under], about));
      if (!it || !within(it, one.p)) continue;
      // Another "Delete" may be left, of the row that he means. It is told by its place then, as any press is.
      const left = eyes.title(from) === one.now.title && ((await eyes.inside(from))?.items || []).some((r) => r.type === under.type && plain(r.name) === plain(under.name));
      if (!left && !over()) return { t: under, done: follow(eyes, hub, under, { over, landed: one.p }) };
    }
    return t && !over() ? { t, done: follow(eyes, hub, t, { over, early: early.map((one) => one.p) }) } : null;
  } finally {
    hub.off('press', note);
    release();
  }
}

module.exports = { targetOf, outcome, follow, seek, glimpse, pressed, within, samePage };
