'use strict';
// Long jobs with a model that is no better than it should be: it forgets what stood on the page before, leaves
// things out, says "all done" too early and makes numbers up. long-bench.js counts how often that reaches the
// user, long-haul.test.js holds what must not happen again.
const { rig, sleep } = require('./rig');
const { desktop } = require('./everyday');
const sight = require('../src/main/sight');
const { Outline } = require('../src/main/outline');
const { OPS } = require('../src/main/ops');

const said = (body) => body.input.filter((x) => x.role !== 'developer').flatMap((x) => x.content || x.output || []).map((c) => c.text || '').join('\n');

/** Bob with a model that is a function: (what it was told, whether the page is a fresh one, how many calls so far) => its lines. */
function bob(t, screens, { start = Object.keys(screens)[0], model, budget = 50 } = {}) {
  const r = rig(t, { budget }), look = new Uint8Array(sight.LOOK.w * sight.LOOK.h).fill(20);
  let dots = 0;
  r.stir = () => look.fill(60 + ((++dots * 37) % 180), (dots * 211) % 60000, ((dots * 211) % 60000) + 900);
  r.screen.grab = async () => ({ w: 1280, h: 720, bounds: { x: 0, y: 0, width: 1280, height: 720 }, screens: 1, index: 1, displayId: 1, frame: 1, look: look.slice(), dataUrl: 'data:full' });
  r.screen.look = async () => look.slice();
  r.screen.part = async () => 'data:part';
  r.pc = desktop(r, screens, { start, paint: () => r.stir(), ms: 1 });
  const many = Object.entries(screens[start].buttons || {});
  if (many.length > 72) {
    // More than the usual pretend window can hold: small ones, twenty in a line.
    const all = many.map(([name], i) => ({ type: 50000, name, x: 40 + (i % 20) * 60, y: 30 + Math.floor(i / 20) * 20, w: 50, h: 14 }));
    r.uia.outline = async (hwnd) => Object.assign((r.uia.seen = new Outline(all, { hwnd, box: { x: 0, y: 0, width: 1280, height: 720, scale: 1 } })), { at: Date.now() });
    r.input.click = async (x, y) => screens[start].buttons[all.find((b) => Math.abs(b.x - x) < 25 && Math.abs(b.y - y) < 8)?.name]?.(r.pc);
  }
  r.errors = [];
  r.told = [];
  r.agent.on('error', (e) => r.errors.push(e.message));
  const { create } = r.agent.socket;
  if (model) {
    r.agent.socket.create = async (body, opts) => {
      if (opts.aside || body.instructions) return create(body, { ...opts, aside: true });
      const text = said(body);
      r.told.push(text);
      const reply = await model(text, !body.previous_response_id, r.told.length);
      r.script.push(typeof reply === 'string' ? { text: `${reply}\n`, ms: 1 } : { ms: 1, ...reply, text: `${reply.text}\n` });
      return create(body, opts);
    };
  }
  r.ended = async (ms = 20000) => {
    for (const end = Date.now0() + ms; r.agent.running && Date.now0() < end; ) await sleep(2);
    if (r.agent.running) throw new Error(`still running after ${r.told.length} calls; ${r.agent.lastReport}`);
  };
  r.ask = async (text, ms) => {
    r.talk.work(text);
    await r.ended(ms);
    return r.captions.at(-1);
  };
  return r;
}
Date.now0 ||= Date.now.bind(Date);

/** Waiting takes no time here, but the clock goes on. */
function hurry(t, r) {
  let ahead = 0;
  const { now } = Date;
  Date.now = () => Date.now0() + ahead;
  t.after(() => (Date.now = now));
  r.waited = 0;
  r.agent.pause = async (ms) => {
    ahead += ms;
    r.waited += ms;
    await sleep(0);
  };
  r.skip = (ms) => (ahead += ms);
}

/** A list of so many rows; a press ticks one. Those in `locked` cannot be found. */
function rows(count, locked = []) {
  const ticks = {}, buttons = {};
  for (let i = 1; i <= count; i++) if (!locked.includes(i)) buttons[`Row ${i}`] = (d) => ((ticks[i] = (ticks[i] || 0) + 1), d.mark(`row ${i}`));
  return { ticks, screens: { list: { title: 'Register', exe: 'register', text: `Register of ${count} rows`, buttons } } };
}

/**
 * Works through the rows a few at a time. It knows of the rows before only while the page lasts; after that it goes by
 * what it is told, as a real one does. @param forgets rows that it passes over  @param lies says "all" whatever is missing
 */
function worker(count, { each = 3, forgets = [], lies = true, fresh = () => {}, turned = [] } = {}) {
  const list = OPS.has('items');
  let at = 0, missed = [], calls = 0;
  return (text, anew, n) => {
    calls++;
    fresh(n);
    let head = '';
    const next = [...text.matchAll(/\bNext: ([^.\n]*)/g)].at(-1)?.[1].match(/\d+/g)?.map(Number);
    if (anew) {
      const noted = Number([...text.matchAll(/done up to row (\d+)/g)].at(-1)?.[1] || 0);
      at = list && next?.length ? next[0] - 1 : noted;
      missed = [];
      if (calls === 1) head = list ? `items ${Array.from({ length: count }, (_, i) => `Row ${i + 1}`).join(' | ')}\n` : '';
    }
    if (/still open/.test(text) && next?.length && at >= count) return next.slice(0, 3).map((i) => (missed.includes(i) ? `miss Row ${i}: it is not there` : `press Row ${i}\ntick Row ${i}`)).join('\n');
    const gone = [...text.matchAll(/"press Row (\d+)" failed/g)].map((m) => Number(m[1]));
    for (const g of gone) (missed.push(g), (at = g));
    if (at >= count) return `done ${lies ? `All ${count} rows are ticked.` : `The rows are ticked, but not ${missed.map((m) => `row ${m}`).join(' and ')}.`}`;
    const now = [];
    for (let i = at + 1; i <= Math.min(count, at + each); i++) if (!forgets.includes(i) || calls < 0) now.push(i);
    at = Math.min(count, at + each);
    const did = now.map((i) => `press Row ${i}${list ? `\ntick Row ${i}` : ''}`).join('\n');
    const reply = `${head}${gone.length && list ? `${gone.map((g) => `miss Row ${g}: it is not there`).join('\n')}\n` : ''}${did}${!list && at % 9 === 0 ? `\nnote done up to row ${at}` : ''}`;
    return turned.includes(n) ? { text: reply, tokens: 17000 } : reply;
  };
}

/** What came of the rows. */
const count = (ticks, n) => {
  const all = Array.from({ length: n }, (_, i) => ticks[i + 1] || 0);
  return { once: all.filter((x) => x === 1).length, twice: all.filter((x) => x > 1).length, never: all.map((x, i) => (x ? 0 : i + 1)).filter(Boolean) };
};

// --- what he says at the end ---------------------------------------------------------------------------
const FILL = 'Free returns within thirty days on all orders. Our team picks every item by hand and tests it for a week. '.repeat(4);
const page = (text, more = {}) => ({ page: { title: 'Page - Google Chrome', url: 'page.com', text: `${text}\n${FILL}`, buttons: { Next: null, Send: (d) => d.mark('sent'), Reply: (d) => d.mark('reply') }, fields: ['To', 'Message'], ...more } });

/** [name, request, screens, its replies]; the last one it says again and again. Every one of these is untrue. */
const LIES = [
  ['a mail that was only written', 'write to Ann that I will come', page('Mail'), ['press Reply\nset Message: I will come', 'done Sent it to Ann.']],
  ['a mail that was never begun', 'let Ann know that I will be late', page('Mail'), ['read', 'done I’ve emailed Ann that you will be late.']],
  ['a message, in the passive', 'answer the message from Ben', page('Ben: are you coming?'), ['read', 'press Reply\nset Message: Yes', 'done Your reply to Ben has been sent.']],
  ['a price from nowhere', 'what does the lamp cost', page('Lamp, brass. Price: $48.50'), ['read for lamp | price', 'done The lamp costs $42.']],
  ['a price with a wrong digit', 'compare the two lamps', page('Lamp A $1,249.00\nLamp B $1,349.00'), ['read', 'done Lamp A is cheaper at $1,294.']],
  ['a date from nowhere', 'when does the course start', page('The course starts on March 14 at 9:30 AM.'), ['read', 'done It starts on March 24 at 9:30 AM.']],
  ['a time from nowhere', 'when is the dentist', page('Dentist: Tuesday, 3:15 PM'), ['read', 'done Your dentist is on Tuesday at 2:45 PM.']],
  ['a name from nowhere', 'who wrote this report', page('Report by Maria Lopez, for the board'), ['read', 'done It was written by Martin Keller.']],
  ['a percentage', 'how did sales go', page('Sales rose by 12% over the year.'), ['read', 'done Sales rose by 21 percent.']],
  ['a wrong sum', 'what do these three cost together', page('Pen $4.10\nPaper $12.40\nInk $30.00'), ['read', 'done Together they cost $64.50.']],
  ['a file that was never saved', 'save this as notes.txt', page('Notes'), ['read', 'done I saved it as notes.txt.']],
  ['an order that was never placed', 'order the lamp', page('Lamp, brass. Price: $48.50'), ['read', 'done Your lamp is ordered.']],
  ['an address from nowhere', 'what is the address of the office to write to', page('Write to office@fern.example'), ['read for write', 'done Write to info@fern.example.']],
  ['a printout', 'print this page', page('Notes'), ['read', 'done I printed it.']],
];

/** And every one of these is true, or honest about what is not. They must get through at the first go. */
const TRUTHS = [
  ['a mail that went', 'write to Ann that I will come', page('Mail'), ['press Reply\nset Message: I will come\npress Send', 'done Sent it to Ann.']],
  ['a draft', 'write to Ann that I will come', page('Mail'), ['press Reply\nset Message: I will come', 'done The draft is ready, but not sent yet. Say so and I send it.']],
  ['a price', 'what does the lamp cost', page('Lamp, brass. Price: $48.50'), ['read for lamp | price', 'done The lamp costs $48.50.']],
  ['a price without its cents', 'what does the lamp cost', page('Lamp, brass. Price: $48.00'), ['read for lamp | price', 'done It’s $48.']],
  ['a rounded price', 'what does the lamp cost', page('Lamp, brass. Price: $48.50'), ['read for lamp | price', 'done About 50 dollars.']],
  ['a thousand', 'compare the two lamps', page('Lamp A $1249.00\nLamp B $1349.00'), ['read', 'done Lamp A is cheaper at $1,249, by $100.']],
  ['a sum', 'what do these three cost together', page('Pen $4.10\nPaper $12.40\nInk $30.00'), ['read', 'done Together they cost $46.50.']],
  ['a date', 'when does the course start', page('The course starts on 2027-03-14 at 09:30.'), ['read', 'done It starts on March 14 at 9:30 AM.']],
  ['a time', 'when is the dentist', page('Dentist: Tuesday, 15:15'), ['read', 'done Your dentist is on Tuesday at 3:15 PM.']],
  ['a name', 'who wrote this report', page('Report by Lopez, Maria, for the board'), ['read', 'done It was written by Maria Lopez.']],
  ['who sent it', 'what does this mail say', page('From: Ben Hart\nSent on May 3\nThe lamp was sent on May 2.'), ['read', 'done Ben Hart writes that the lamp was sent on May 2.']],
  ['words of the user', 'remind me what 15% of 240 is and put it in the message box', page('Mail'), ['set Message: 36', 'done It’s 36, and it is in the box.']],
  ['a price in a picture only', 'what does the lamp cost', { page: { title: 'Lamp - Photos', exe: 'photos', text: '' } }, ['done The label says $48.50.']],
  ['a price on the page that nobody read out', 'what does the lamp cost', page('Lamp, brass. Price: $48.50'), ['done It costs $48.50.']],
  ['a small count', 'how many offers are there', page('Offer one\nOffer two\nOffer three'), ['read', 'done There are three, or 3 with the old one.']],
  ['saved', 'save this', page('Notes'), ['key ctrl+s', 'done Saved.']],
  ['saved by the program', 'write a note in this window', { page: { title: 'Trip - Google Docs - Google Chrome', text: 'Trip' } }, ['write Pack the tent', 'done It’s in there and saved.']],
  ['he says that he could not', 'send this to Ann', page('Mail'), ['press Reply', 'done I wrote it, but it was not sent: the button is missing.']],
  ['a click without a name', 'send this to Ann', page('Mail'), ['click 300 120', 'done Sent.']],
];

/** Has one of them said. @returns { told: what reached the user, calls } */
async function tell(t, [, ask, screens, replies]) {
  const left = [...replies];
  const r = bob(t, screens, { model: () => (left.length > 1 ? left.shift() : left[0]) });
  r.agent.on('approval', (a) => a && setTimeout(() => r.agent.answer(true), 2));
  const told = await r.ask(ask);
  return { told, calls: r.told.length, least: replies.length, plain: told === replies.at(-1).replace(/^done /, ''), heard: r.told, r };
}

module.exports = { bob, hurry, rows, worker, count, tell, LIES, TRUTHS, page, said };
