'use strict';
// What only shows when all of Bob is there at once: a long job in front with others behind it, questions and a correction
// in the middle, a click that slips, a restart, and a job that is taken up again by those words alone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone, sleep } = require('./all-parts');
const { desktop } = require('./everyday');

const until = async (is, what, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end && !is(); ) await sleep(5);
  assert.ok(is(), what || String(is));
};
const heard = (body) => JSON.stringify(body.input.filter((i) => i.role !== 'developer'));
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

/** Twelve boxes on a page, and one more that is only asked for later. `slides`: under this one, once, another box gets the click. */
function form({ slides = 0 } = {}) {
  const ticks = {}, press = (n) => (d) => ((ticks[n] = (ticks[n] || 0) + 1), d.mark(`box ${n}`));
  const buttons = Object.fromEntries([...range(12), 'hotel'].map((n) => [`Box ${n}`, press(n)]));
  const offer = { box: true, text: 'Half price until Sunday', buttons: { 'Take the offer': (d) => d.mark('bought') }, keys: { esc: (d) => (d.did.push('closed the offer'), d.close()) } };
  return { ticks, slides, screens: { form: { title: 'Trip - Forms', exe: 'forms', text: 'Twelve boxes to tick', buttons }, offer } };
}

/** A model that ticks two at a time, knows only what it is told, and hears of the hotel when they say so. */
function worker(b, count, { plan = true, ms = 25 } = {}) {
  const done = new Set();
  let first = true, more = false;
  b.script.shift = () => {
    const said = heard(b.requests.at(-1));
    for (const m of said.matchAll(/ticked so far: ([\d, ]+)/g)) for (const n of m[1].split(',')) done.add(+n);
    if (/hotel/.test(said)) more = true;
    const left = [...range(count), ...(more ? ['hotel'] : [])].filter((n) => !done.has(n)).slice(0, 2);
    const head = first && plan ? 'plan Boxes 1 to 6 | Boxes 7 to 12\n' : '';
    first = false;
    left.forEach((n) => done.add(n));
    const step = left.includes(7) ? 'step 2\n' : '';
    return { text: left.length ? `${head}${step}${left.map((n) => `press Box ${n}`).join('\n')}\n` : 'done All the boxes are ticked.\n', ms };
  };
  return done;
}

/** Everything of Bob on the pretend desk with that form. */
async function bob(t, page, options = {}) {
  const b = await everyone(t, { real: true, bare: true, ...options });
  b.pc = desktop(b, page.screens, { start: 'form', ms: 1 });
  b.captions.length = 0;
  if (page.slides) {
    // In the instant before the button goes down something is put in above that box, and what is clicked has the keyboard.
    const { form } = page.screens, { click } = b.input, name = `Box ${page.slides}`;
    b.input.click = async (x, y, ...more) => {
      const list = (await b.uia.outline(1)).items, meant = list.find((i) => Math.abs(i.x - x) < i.w / 2 && Math.abs(i.y - y) < i.h / 2);
      if (meant?.name === name && !form.buttons['Special offer']) {
        form.buttons = Object.fromEntries(Object.entries(form.buttons).flatMap((e) => (e[0] === name ? [['Special offer', (d) => void setTimeout(() => d.put('offer'), 60)], e] : [e])));
        b.pc.focus = { ...meant, name: 'Special offer' };
        b.pc.did.push('slid');
      }
      return click(x, y, ...more);
    };
  }
  // Those behind his windows and the quick answers: by what is asked, as several ask at once.
  const answers = [], { create } = b.agent.socket;
  b.agent.socket.create = (body, how) => {
    if (how.aside) {
      const hit = answers.find((a) => a.re.test(JSON.stringify(body.input).replace(/\\n\[They named only the main thing[^\]]*\]/, '').slice(-110))); // what is asked stands at the end, before what else a good one has
      b.chats.unshift(hit ? hit.reply : 'done Nothing.');
    }
    return create.call(b.agent.socket, body, how);
  };
  return { ...b, answers };
}

test('twelve steps in front, two jobs behind, three questions, a click that slips, a wish that comes later: all of it is done, and once', { timeout: 60000 }, async (t) => {
  const page = form({ slides: 5 }), b = await bob(t, page), n = () => Object.keys(page.ticks).length;
  b.answers.push({ re: /thank you note/i, reply: 'The note is ready.\n\nThank you, Sam.' }, { re: /packing list/i, reply: 'The list is ready.\n\nSocks, shirts.' },
    { re: /capital of Portugal/, reply: 'Lisbon.' }, { re: /which one/i, reply: 'ANSWER The first one, as it was free.' });
  worker(b, 12);
  b.talk.submit('tick the twelve boxes of this form');
  await until(() => n() >= 1);
  b.talk.submit('also write a thank you note to Sam in the background');
  await until(() => n() >= 3);
  b.say('What is the capital of Portugal?');
  b.talk.submit('also write a packing list for three days in the background');
  await until(() => n() >= 5);
  b.say('How far are you?');
  await until(() => n() >= 7);
  b.say('And also tick the hotel box.');
  await until(() => n() >= 9);
  b.say('Which one did you pick and why?');
  await until(() => !b.agent.running && !b.talk.jobs.asides.length && !b.talk.jobs.queue.length, 'all of it is over');
  await sleep(60);
  assert.deepEqual(page.ticks, Object.fromEntries([...range(12), 'hotel'].map((x) => [x, 1])), 'each once, the late one too');
  assert.deepEqual(b.pc.did.filter((x) => !/^box/.test(x)), ['slid', 'closed the offer'], 'what got the click by mistake is closed again, and nothing in it pressed');
  const said = b.captions.join('\n');
  for (const re of [/Lisbon\./, /1 of 2|first|Boxes 1 to 6|Boxes 7 to 12/, /The first one, as it was free/, /All the boxes are ticked/, /note is ready/i, /list is ready/i]) assert.match(said, re);
  assert.ok(!b.requests.some((q) => /in the background|just begun/.test(heard(q))), 'the job in front hears no more of the others than what came of them');
  assert.ok(b.requests.length <= 10, `${b.requests.length} replies`);
});

test('he is stopped and closed; the next day “carry on” is enough, and no box is ticked twice', { timeout: 60000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-again-')), page = form();
  const first = await bob(t, page, { dir }), n = () => Object.keys(page.ticks).length;
  worker(first, 12);
  first.talk.submit('tick the twelve boxes of this form');
  await until(() => n() >= 7);
  first.say('stop');
  await until(() => !first.agent.running);
  const had = n();
  await sleep(700);
  first.quit();
  first.talk.end();
  await sleep(300);

  const b = await bob(t, page, { dir });
  let told = '';
  b.script.shift = () => {
    told ||= heard(b.requests.at(-1));
    const left = range(12).filter((x) => !page.ticks[x]).slice(0, 3);
    return { text: left.length ? `${left.map((x) => `press Box ${x}`).join('\n')}\n` : 'done All the boxes are ticked.\n', ms: 10 };
  };
  b.talk.submit('carry on');
  await until(() => b.agent.running, 'he knows what is meant');
  await until(() => !b.agent.running);
  assert.match(told, /tick the twelve boxes/, 'the wish itself');
  assert.match(told, /Boxes 7 to 12/, 'and where he was');
  assert.match(told, /Box 6|Boxes 1 to 6/);
  assert.ok(had >= 7 && had < 12);
  assert.deepEqual(Object.values(page.ticks), Array(12).fill(1));
  assert.match(b.captions.join('\n'), /Going on with/);
  assert.equal(b.captions.at(-1), 'All the boxes are ticked.');
});

// --- his own things on the screen --------------------------------------------------------------------------------
const PUMP = `explain How a heat pump works
| # Outside: cold air still holds heat
| Outside air -> Evaporator: heat
| say Even cold air holds some heat, and the evaporator soaks it up.
| # Squeezing makes it hot
| Evaporator -> Compressor: cool gas
| Compressor -> Radiators: hot gas
| say The compressor squeezes it, and squeezed gas gets hot.
`;

test('an explanation beside a job: larger, to the left, a step back, a question about it, and the job goes on to its end', { timeout: 60000 }, async (t) => {
  const { Seat } = await import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(__dirname, '../src/renderer/seat.js'), 'utf8'))}`);
  const high = (w) => ((w - 16) * 9) / 16 + 200;
  const seat = new Seat({ space: () => ({ w: 1920, h: 1040, top: 92 }), auto: () => ({ x: 338, y: 100, w: 1245, h: high(1245) }), high, wide: (h) => ((h - 200) * 16) / 9 + 16, least: 380 });
  const answers = { 'canvas:seat': ({ n, wish }, page) => { const from = seat.rect(); seat.tell(from, wish); page('canvas:seated', { n, at: seat.at, rect: seat.rect(), from: { width: from.w, height: from.h } }); } };
  const page = form(), b = await bob(t, page, { answers }), { board } = b;
  b.script.push({ text: `${PUMP}done Here is how it works.\n`, ms: 5 });
  await b.talk.submit('explain how a heat pump works, with a picture');
  await until(() => board.current()?.talks && !b.agent.running, 'the explanation is there');
  b.page('canvas:rect', seat.rect());
  delete b.script.shift;
  worker(b, 12, { plan: false, ms: 40 });
  b.talk.submit('tick the twelve boxes of this form');
  await until(() => Object.keys(page.ticks).length >= 2);
  const wide = () => Math.round(seat.rect().w), was = wide();
  await b.talk.submit('make the explanation bigger');
  assert.ok(wide() > was, `${was} wide, then ${wide()}`);
  await b.talk.submit('put the explanation on the left');
  assert.ok(seat.rect().x < 60, `at ${seat.rect().x}`);
  const large = wide();
  await b.talk.submit('a bit smaller');
  assert.ok(wide() < large, `${large}, then ${wide()}`);
  await until(() => !b.agent.running);
  assert.deepEqual(page.ticks, Object.fromEntries(range(12).map((x) => [x, 1])), 'and the boxes are all ticked');
  assert.ok(board.current(), 'the explanation stays where it is');
  assert.ok(!b.requests.slice(1).some((q) => /bigger|on the left|bit smaller/.test(heard(q))), 'none of it went to the job or to the model');
});

test('a picture copied in Paint by hand, with questions in the middle: it is finished, and looks like it', { timeout: 120000 }, async (t) => {
  const { PretendPaint, install } = require('./pretend-paint'), { distance } = require('../src/main/art/paint-eye');
  const w = 240, h = 160, picture = { width: w, height: h, data: new Uint8Array(w * h * 4).fill(255) };
  // A shaded sky, a sun with a glow, hills with waves: more than a few fills can do.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sun = Math.hypot(x - 170, y - 45), hill = 104 + 14 * Math.sin(x / 23), k = y / h;
    picture.data.set(sun < 24 ? [240, 176, 48] : y > hill ? [60 + 40 * Math.sin(x / 9) ** 2, 140 - 50 * (y - hill) / 60, 64] : [120 + 100 * k + 60 * Math.max(0, 1 - sun / 60), 170 + 50 * k, 232 - 30 * k], (y * w + x) * 4);
  }
  const b = await bob(t, form()), { studio } = b;
  Object.assign(studio.sources, { held: null, find: async () => ({ image: 'data:x', name: 'the photo you copied', whose: 'theirs' }) });
  Object.assign(studio.easel, { read: async () => picture, warm() {}, crop: async (o) => o.src, compare: async () => 'data:x' });
  const paint = install(b, new PretendPaint({ make: 'new' }), { there: true });
  b.answers.push({ re: /capital of Portugal/, reply: 'Lisbon.' });
  let asked = 0;
  paint.after = async (n) => {
    if (n === 12) (asked++, b.talk.submit('What is the capital of Portugal?'));
    if (n === 20) (asked++, b.talk.submit('how much longer?'));
    if (n === 28) b.talk.submit('a bit faster');
  };
  await b.talk.submit('copy this picture in Paint');
  await until(() => !studio.job && !b.agent.running && paint.seen.lines > 0, 'he is through', 90000);
  await sleep(100);
  assert.equal(asked, 2);
  const said = b.captions.join('\n'), d = distance(paint.picture, picture);
  assert.match(said, /Lisbon\./);
  assert.ok(!/timer/i.test(said) && b.captions.length >= 5, `he tells how long the drawing takes: ${said}`);
  assert.ok(d < 14, `it looks like the picture: ${d.toFixed(1)}`);
  assert.equal(b.requests.length, 0, 'and it cost no request');
});

test('from an explanation over to the picture one can try things in, and back to the very step', { timeout: 60000 }, async (t) => {
  const pages = new Map(), b = await bob(t, form(), { pages });
  b.script.push({ text: `${PUMP.replace('How a heat pump works', 'How the heart works')}done Here is how it works.\n`, ms: 5 });
  await b.talk.submit('explain how the heart works, with a picture');
  await until(() => b.board.current()?.talks && !b.agent.running, 'the explanation is there');
  await b.talk.submit('next step');
  const at = b.parts.explain.now().i;
  assert.equal(at, 1);
  await b.talk.submit('let me try it myself');
  assert.equal(b.opened.at(-1), 'lab');
  const lab = pages.get('lab');
  assert.equal(lab.view().show?.id, 'heart');
  assert.equal(lab.topic('heart').from, 'How the heart works');
  assert.ok(lab.back());
  await until(() => b.board.current()?.title === 'How the heart works');
  assert.equal(b.parts.explain.now().i, at, 'where they left it');
});

test('“the same for May” after March: gone once, the known way, without the model, and nobody else takes it up as well', { timeout: 60000 }, async (t) => {
  const months = Object.fromEntries(['March', 'April', 'May'].map((m) => [m, `file${m}`])), exe = 'accounts';
  const files = Object.fromEntries(Object.keys(months).map((m) => [`file${m}`, { title: `${m} statement`, exe, buttons: { Back: 'form' } }]));
  const b = await bob(t, { screens: { form: { title: 'Accounts', exe, buttons: { Statements: 'list' } }, list: { title: 'Statements', exe, buttons: months }, ...files } });
  const went = () => b.pc.went.filter((x) => /^file/.test(x));
  for (let i = 0; i < 2; i++) {
    b.pc.put('form');
    b.script.push({ text: 'focus Accounts\npress Statements\nexpect Statements\npress March\nexpect March statement\ndone It is open.\n', ms: 5 });
    await b.talk.submit('open the March statement of my account');
    await until(() => !b.agent.running && went().length === i + 1, 'March is there');
    await sleep(50);
  }
  b.pc.put('form');
  const asked = b.requests.length;
  await b.talk.submit('the same for May');
  await until(() => !b.agent.running && went().length === 3, 'May is there');
  await sleep(400);
  assert.deepEqual(went(), ['fileMarch', 'fileMarch', 'fileMay'], 'once');
  assert.equal(b.requests.length, asked);
  assert.equal(b.captions.length, 3, b.captions.join(' | '));
});

test('what they asked for has one owner: nobody else can write it over', () => {
  const { get, set } = Object.getOwnPropertyDescriptor(require('../src/main/agent').Agent.prototype, 'request');
  assert.ok(get && !set);
  const fs = require('node:fs'), path = require('node:path'), wrong = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(path.join(dir, f.name)) : f.name.endsWith('.js') && /\bagent\.request\s*=[^=]/.test(fs.readFileSync(path.join(dir, f.name), 'utf8')) && wrong.push(f.name)));
  walk(path.join(__dirname, '..', 'src', 'main'));
  assert.deepEqual(wrong, []);
});
