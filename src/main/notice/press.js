'use strict';
// "Shall I press Send?", and they press Send themselves. That is no yes: it is done, by them, and must not be done once more.
// It counts only for the very button that he asks about, in the window it is in, and only once something has come of it. A press
// on anything else means nothing here, however close it is.
const { pick, plain, sameControl } = require('../outline');
const { labelRisk } = require('../risk');
const { complaint } = require('../aftermath');
const { sleep } = require('../input');

const PAD = 3; // so far beside it a press still counts
const COMES_MS = 1500; // so long what they pressed may take to show anything
const LOOKS = [50, 90, 130, 180, 240, 320, 420]; // between two looks for that
const PRESSED = new Set([50000, 50005, 50011, 50031, 50007, 50019]);

const LEAD = /^(?:(?:okay|ok|so|now|ready|it'?s ready|all set)[,.:!]? )?(?:(?:shall|should|can|may) i|do you want me to|want me to|would you like me to|(?:is it )?ok(?:ay)? (?:to|if i)|ready (?:to|for me to))\s+(?:now |go ahead and |then )*/i;

const within = (r, p, pad = PAD) => Math.abs(p.x - r.x) <= r.w / 2 + pad && Math.abs(p.y - r.y) <= r.h / 2 + pad;

/** The button that a question is about by its verb, when the window in front has just one of that name: "Send it to Dana?" and there is Send. */
function byVerb(items, question) {
  const asked = question.replace(LEAD, ''), verb = labelRisk(asked);
  if (!verb || !plain(asked).startsWith(plain(verb))) return null;
  const hits = items.filter((r) => PRESSED.has(r.type) && r.name && r.name.length < 40 && plain(r.name).split(' ')[0] === plain(verb).split(' ')[0]);
  return hits.length === 1 ? hits[0] : null;
}

/**
 * What they would have to press.
 * @param about { hit } when it is known, else { cmd, question }: the step that comes after the yes
 * @returns { name, x, y, w, h, type, id: the window, frame, title, boxes, send } or null
 */
async function targetOf(eyes, { hit, cmd, question = '', at = null }) {
  const now = eyes.now();
  if (!now.id || eyes.private(eyes.window(now.id))) return null;
  let it = hit;
  if (!it && cmd && ['press', 'click', 'double', 'key'].includes(cmd.op)) {
    const list = await eyes.inside(now.id), items = list?.items || [];
    if (cmd.op === 'press') {
      const got = cmd.names ? pick(items, cmd.names) : { item: (eyes.uia.numbered?.items || []).find((r) => r.id === cmd.id) };
      if (got?.item && !got.near) it = got.item; // "Send feedback" is not the Send he means
    }
    else if (['click', 'double'].includes(cmd.op) && at) {
      const p = at(cmd.x, cmd.y);
      it = items.filter((r) => within(r, p, 0) && PRESSED.has(r.type)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
    }
    it ||= byVerb(items, question);
  }
  if (!it || !Number.isFinite(it.x) || !it.w || !it.h) return null;
  const { name = '', x, y, w, h, type = 0, layer, automationId, url, on, rowLabel } = it, risky = labelRisk(name) || '';
  return { name: name || cmd?.label || cmd?.names?.[0] || '', x, y, w, h, type, layer, automationId, url, on, rowLabel, risky, id: now.id, title: now.title, boxes: now.boxes, frame: eyes.input.frame?.(now.id) || null, send: /^send\b/i.test(name) };
}

/** Where it is now, as its window may have been moved. */
function placed(eyes, t) {
  const f = t.frame && eyes.input.frame?.(t.id);
  return f && f.w === t.frame.w && f.h === t.frame.h ? { ...t, x: t.x + f.x - t.frame.x, y: t.y + f.y - t.frame.y } : t;
}

/** Whether this very press was on it. */
async function onIt(eyes, t, p) {
  const { input } = eyes, r = placed(eyes, t);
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
    const still = items.length ? items.some((r) => r.type === t.type && r.name === t.name && (!t.rowLabel || r.rowLabel === t.rowLabel) && (t.on === undefined || r.on === t.on) && sameControl({ ...t, front: r.front, frame: r.frame, password: r.password, help: r.help, rowKey: r.rowKey, layer: r.layer }, r) && Math.hypot(r.x - t.x, r.y - t.y) < 200) : null;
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
 * @param over () => whether the question is settled some other way  @returns { sure, doubt, at } or null
 */
function follow(eyes, hub, t, { over }) {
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
      if (busy) return;
      busy = true;
      const yes = await onIt(eyes, t, p).catch(() => false), got = yes && !over() ? await outcome(eyes, t, { over }).catch(() => null) : null;
      busy = false;
      if (over()) return end(null);
      if (got) end({ ...got, at: p.at });
    };
    hub.on('press', pressed);
    hub.on('over', check);
  });
}

module.exports = { targetOf, onIt, outcome, follow, within, byVerb, LEAD };
