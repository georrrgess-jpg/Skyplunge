// What the small windows do in a day, for motion-film.js: the task list, widgets, the list while he is taught, guides and
// drawings on the screen, the board for pictures, notes beside the text. To look at the pictures of it:
//   node test/motion-film-cards.js <folder> [which]     (needs ImageMagick)
'use strict';
const path = require('node:path'), fs = require('node:fs');
const { easeOf } = require('../src/main/ease');
const { COLOURS, FONTS, WINDOWS } = require('../src/main/widgets/look');
const { filmed, shoot } = require('./motion-film');

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), json = JSON.stringify;
function preload({ ease, themes, at, res }) {
  const heard = {};
  window.sent = [];
  window.res = res;
  window.tell = (channel, data) => (heard[channel] || []).forEach((f) => f(data));
  window.bobApi = {
    ease, on: (channel, f) => (heard[channel] ||= []).push(f),
    async invoke(channel, r) {
      if (!at) return { ok: true };
      if (channel.startsWith('settings:')) return { ok: true, saved: true, accent: '#FFB020', look: 'dark', shortcut: 'Ctrl+Alt+Space', voice: 'natural', hasKey: true, keyHint: '…a1b2', onboarded: at !== 'welcome' };
      if (r?.name === 'start' && r.page === 'home') return { page: at, pages: ['start', 'study'], state: { state: 'ready' }, now: null };
      if (r?.name === 'there') return void (window.ready = true);
      return { ok: true, value: structuredClone(window.res[`${r?.page}.${r?.name}`] ?? null) };
    },
    send(channel, data) { window.sent.push([channel, data]); if (/ready$/.test(channel)) { window.ready = true; if (channel === 'widgets:ready') window.tell('widgets:env', { themes, h12: true }); } },
  };
}

// --- tasks ---
const task = (id, title, more = {}) => ({ id, title, prompt: '', when: '', kind: 'todo', on: true, ...more });
const TASKS = [task('a', 'Check the diagrams'), task('b', 'Clean the desk'), task('c', 'Call the bank'), task('d', 'Take a break', { kind: 'timer', when: '5 minutes', timer: { ms: 300000, left: 300000 } })];
const DONE = { done: 1 }, JOB = task('j', 'Collect the prices', { kind: 'job', prompt: 'Collect the prices' }), done = (list, ...ids) => list.map((t) => (ids.includes(t.id) ? { ...t, ...DONE } : t));
const list = (items) => `tell('tasks:list', { h12: true, items: ${json(items)}.map((t) => (t.done ? { ...t, done: Date.now() } : t)) });`;
const open = (items) => `tell('tasks:place', { max: innerHeight - 48 }); ${list(items)} tell('tasks:show', { ids: [] }); tell('tasks:hover', true);`;
const click = (what) => `document.querySelector(${json(what)}).click();`;
const LIVE = (at, of, text) => ({ ...JOB, live: { state: 'running', at, of, text } });

// --- widgets ---
const note = (id, title, x, more = {}) => ({ id, title, kind: 'note', folded: false, data: { text: 'Leave at noon' }, fit: { width: 208 }, look: { size: 'm', colour: '#115599', paper: '', font: '' }, place: { x, y: 16, h: 'l', v: 't' }, ...more });
const things = (id, x, items, more) => note(id, 'Groceries', x, { kind: 'list', data: { items }, fit: null, ...more });
const MILK = { text: 'Milk', id: 'm1' }, BREAD = { text: 'Bread', id: 'm2' }, EGGS = { text: 'Eggs', id: 'm3' }, tick = (x) => ({ ...x, done: true });
const widgets = (...items) => `tell('widgets:list', ${json({ items })});`;
const LONGER = 'Leave at noon, and take the blue bag, the tickets and something to eat for the train.';

// --- the rest ---
const teach = (what, ...steps) => `tell('teach:${what}', ${json({ steps })});`;
const [NEW, TITLE, SAVE] = [{ kind: 'press', text: 'Click New' }, { kind: 'type', text: 'Type the title' }, { kind: 'press', text: 'Click Save' }];
const video = (kind, a, b, more = {}) => `tell('video:show', ${json({ kind, title: 'Export', words: [a, b], at: null, ...more })});`;
const draw = (o) => `tell('draw', ${json(o)});`, CIRCLE = { op: 'circle', x: 300, y: 200, r: 60 };
const spot = (n, x, y, label, more = {}) => draw({ op: 'spot', n, total: 4, act: 'click', label, x, y, w: 120, h: 40, ...more });
const board = (id, title, size, more = {}) => `tell('canvas:look', { dark: true }); tell('canvas:show', ${json({ id, kind: 'picture', title, room: {}, actions: [], seat: null, waiting: { title: `Painting ${title}`, size }, ...more })});`;
const SVG = (w, h, colour) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${colour}"/></svg>`;
const picture = (id, title, w, h, colour, more = {}) => board(id, title, [w, h], { waiting: null, svg: SVG(w, h, colour), ...more });
const { render } = require('../src/main/drawing');
const told = (id, i, title, text, scene, more = {}) => `tell('canvas:show', ${json({ id, kind: 'diagram', talks: true, title: 'How a kettle works', scene, room: {}, actions: [], seat: null })}); tell('canvas:talk', ${json({ id, title: 'How a kettle works', i, n: 3, titles: ['Water', 'Heat', 'Steam'], text, marks: [], ms: 9000, at: 0, playing: false, over: false, path: ['How a kettle works'], terms: [], speed: 1, level: 3, ...more })});`;
const [WATER, HEAT] = [render('flow The water', ['Tap > Kettle', 'Kettle > Element'], {}).scene, render('flow The heat', ['Element > Water', 'Water > Bubbles', 'Bubbles > Steam', 'Steam > Switch'], {}).scene];
const over = (what) => `document.querySelector('${what}').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));`;
const TITLED = video('ask', 'Your choice', 'How long shall it be?') + "document.querySelector('footer button').title = 'Stop'; document.querySelectorAll('footer button')[1].title = 'Leave this step out';";
const card = (kind, more) => `tell('signs:card', ${json({ id: kind, kind, ...more })});`;

// --- what he does meanwhile: small Bobs and cards under the bar, and all of it on one sheet ---
const thread = (id, title, state, more = {}) => ({ id, title, state, kind: 'answer', note: '', cost: 0.004, sources: [], actions: ['copy', 'more', 'stop'], ago: 5000, ...more });
const NOW = '.map((t) => ({ ...t, started: Date.now() - t.ago, ended: /done|failed/.test(t.state) ? Date.now() : undefined }))';
const threads = (...l) => `tell('threads', { list: ${json(l)}${NOW} });`;
const ONE = 'It opens at nine.', FULL = 'The museum on King Street is open until eight tonight, and the last tickets are sold at seven fifteen. On Mondays it stays closed, and children under twelve do not pay. The café inside closes one hour earlier, at seven.';
const LOOKS = thread('q1', 'When does the museum open?', 'working', { note: 'Reading' }), HAS = (text) => ({ ...LOOKS, state: 'done', text, note: '' }), WANTS = thread('q2', 'Tidy the downloads', 'asking', { text: 'May I move 14 old installers to the Recycle Bin?', actions: ['stop'] });
const ASKS = `tell('deck:asks', { q2: { question: 'May I move 14 old installers to the Recycle Bin?' } });`;
const AWAKE = "tell('mode', { typing: false, voice: true, muted: false }); tell('state', { state: 'ready' });";
const PLAN = ['Open the site', 'Pick a Friday', 'Fill in the form', 'Show you the price'], MAIN = thread('job', 'Book the hall', 'working', { kind: 'job', ago: 20000, text: '', job: { can: { pause: true } } });
const all = (what, at, asks, ...l) => `tell('deck:${what}', ((state) => (${what === 'show' ? "{ focus: '', state }" : 'state'}))({ threads: ${json(l)}${NOW}, plan: ${json({ steps: PLAN, at })}, main: 'job', began: [Date.now() - 20000, Date.now() - 12000, Date.now() - 4000, Date.now() - 900].slice(0, ${at}), asks: ${json(asks)}, now: Date.now() }));`;
// --- the introduction, and learning with cards in his window ---
const STUDY = { decks: [{ id: 'd', name: 'Biology', all: 8, due: 4, stages: [4, 2, 1, 1] }], days: [], history: [], weak: [], exams: [], tests: [], can: { sheet: true }, minutes: 0, up: false, hasKey: true };
const study = (more) => `tell('home:event', { page: 'study', data: ${json({ ...STUDY, ...more })} });`;
const ASK = { name: 'Biology', step: 1, id: 'c1', done: 1, left: 7, topic: 'Cells', way: 'choice', q: 'Which part of the cell makes most of its energy?', options: ['The nucleus', 'The mitochondria', 'The membrane', 'The ribosome'] };
const TYPED = { ...ASK, step: 2, id: 'c2', done: 2, left: 6, way: 'type', q: 'What do plants take from the air to make sugar?', options: null };
const RIGHT = { way: 'choice', id: 'c1', topic: 'Cells', q: ASK.q, a: 'The mitochondria', mark: 'right', options: ASK.options, picked: 1, right: 1, say: 'They turn sugar and oxygen into what the cell runs on.' }, MISSED = { ...RIGHT, mark: 'wrong', picked: 2 };
const PAIR = (...done) => ({ name: 'Biology', board: 0, boards: 1, ms: 4000, done: done.length, all: 3, left: ['Heart', 'Lung', 'Liver'].map((text, i) => ({ text, done: done.includes(i) })), right: ['Takes in air', 'Pumps blood', 'Cleans blood'].map((text, i) => ({ text, done: done.includes([1, 0, 2][i]) })) });
const EXAM = (i, more = {}) => ({ id: 'x', name: 'Biology', i, n: 3, answered: i, left: 600000, list: [0, 1, 2].map((k) => ({ done: k < i })), item: { way: 'choice', topic: 'Cells', q: [ASK.q, 'Which gas do plants give off in daylight?', 'What carries oxygen in the blood?'][i], options: [ASK.options, ['Oxygen', 'Nitrogen', 'Carbon dioxide'], ['Plasma', 'Red cells', 'White cells', 'Platelets']][i], picked: null, said: '', ...more } });
const FLIP = { ...ASK, way: 'flip', options: null }, onward = "document.querySelector('.next button:last-child').click();";
const WAITS = (id, title) => thread(id, title, 'waiting', { kind: 'job', job: { can: { first: true } } });

const PAGES = {
  tasks: { size: [420, 640], over: 'section#panel' }, widgets: { size: [900, 460] }, teach: { size: [420, 520], over: 'section#panel' }, video: { size: [420, 560], over: 'section#panel' },
  overlay: { size: [900, 520], ignore: '#veil, .veil, .glint, .wave' }, canvas: { size: [1200, 760], ignore: '.aurora, .aurora *, #dry, #wet' }, 'writing-card': { size: [420, 380] },
  island: { size: [620, 520], ignore: '#island, #island *, .dk-head' }, 'deck-view': { size: [1200, 760] }, home: { size: [1160, 780], over: 'main#page', ignore: 'main#page, .wash, .rays, .orbit, .stars svg, canvas, [role=timer]' },
};
/** name: [page, before, change, { again: [picture, change] }] */
const CASES = {
  'tasks-open': ['tasks', '', open(TASKS)],
  'tasks-close': ['tasks', open(TASKS), "tell('tasks:hide');"],
  'tasks-add': ['tasks', open(TASKS), list([...TASKS, task('e', 'Buy stamps')])],
  'tasks-tick': ['tasks', open(TASKS), `${click('[data-id="b"] .mark')} ${list(done(TASKS, 'b'))}`],
  'tasks-tick-said': ['tasks', open(TASKS), list(done(TASKS, 'b'))],
  'tasks-tick-second': ['tasks', open(done(TASKS, 'b')), `${click('[data-id="a"] .mark')} ${list(done(TASKS, 'a', 'b'))}`],
  'tasks-tick-last': ['tasks', open([TASKS[0]]), `${click('[data-id="a"] .mark')} ${list(done([TASKS[0]], 'a'))}`],
  'tasks-untick': ['tasks', open(done(TASKS, 'b')), `${click('[data-id="b"] .mark')} ${list(TASKS)}`],
  'tasks-two-ticks': ['tasks', open(TASKS), `${click('[data-id="a"] .mark')} ${list(done(TASKS, 'a'))}`, { again: [6, `${click('[data-id="c"] .mark')} ${list(done(TASKS, 'a', 'c'))}`] }],
  'tasks-change-of-mind': ['tasks', open(TASKS), `${click('[data-id="b"] .mark')} ${list(done(TASKS, 'b'))}`, { again: [9, `${click('[data-id="b"] .mark')} ${list(TASKS)}`] }],
  'tasks-delete': ['tasks', open(TASKS), click('[data-id="b"] .bin')],
  'tasks-undo': ['tasks', open(TASKS) + click('[data-id="b"] .bin'), `${click('.gone .link')} ${list(TASKS)}`],
  'tasks-edit': ['tasks', open(TASKS), click('[data-id="a"] .words')],
  'tasks-edit-ends': ['tasks', open(TASKS) + click('[data-id="a"] .words'), click('.edit .foot .gap + .link')],
  'tasks-edit-next': ['tasks', open(TASKS) + click('[data-id="a"] .words'), click('[data-id="c"] .words')],
  'tasks-job-starts': ['tasks', open([...TASKS, JOB]), list([...TASKS, LIVE(1, 4, 'Opening the page')])],
  'tasks-job-step': ['tasks', open([...TASKS, LIVE(1, 4, 'Opening the page')]), list([...TASKS, LIVE(2, 4, 'Reading the table')])],
  'tasks-job-ends': ['tasks', open([...TASKS, LIVE(4, 4, 'Writing it down')]), list([...TASKS, { ...JOB, done: 1, last: { how: 'done', at: 1, text: 'Nine prices' } }])],
  'tasks-rings': ['tasks', open(TASKS), list(TASKS.map((t) => (t.id === 'd' ? { ...t, live: { state: 'ringing' } } : t)))],
  'tasks-clear': ['tasks', open(done(TASKS, 'a', 'b')), `${list(TASKS.slice(2))} tell('tasks:gone', { ids: ['a', 'b'], text: 'Cleared 2 tasks' });`],
  'tasks-told': ['tasks', open(TASKS), "tell('tasks:told', { text: 'I have put it on your list', ids: [] });"],
  'widget-new': ['widgets', widgets(note('a', 'Travel', 16)), widgets(note('a', 'Travel', 16), things('b', 260, [MILK, BREAD]))],
  'widget-gone': ['widgets', widgets(note('a', 'Travel', 16), note('b', 'Boat', 260)), widgets(note('a', 'Travel', 16))],
  'widget-fold': ['widgets', widgets(note('a', 'Travel', 16)), widgets(note('a', 'Travel', 16, { folded: true }))],
  'widget-fold-right': ['widgets', widgets(note('a', 'Travel', 16, { place: { x: 24, y: 24, h: 'r', v: 'b' } })), widgets(note('a', 'Travel', 16, { place: { x: 24, y: 24, h: 'r', v: 'b' }, folded: true }))],
  'widget-unfold': ['widgets', widgets(note('a', 'Travel', 16, { folded: true })), widgets(note('a', 'Travel', 16))],
  'widget-fold-turn': ['widgets', widgets(note('a', 'Travel', 16)), widgets(note('a', 'Travel', 16, { folded: true })), { again: [6, widgets(note('a', 'Travel', 16))] }],
  'widget-text': ['widgets', widgets(note('a', 'Travel', 16)), widgets(note('a', 'Travel', 16, { data: { text: LONGER } }))],
  'widget-look': ['widgets', widgets(note('a', 'Travel', 16)), click('.w-paint')],
  'widget-look-ends': ['widgets', widgets(note('a', 'Travel', 16)) + click('.w-paint'), click('.w-paint')],
  'widget-size': ['widgets', widgets(note('a', 'Travel', 16)), widgets(note('a', 'Travel', 16, { look: { size: 'l', colour: '#115599', paper: '', font: '' } }))],
  'widget-item': ['widgets', widgets(things('b', 60, [MILK, BREAD])), widgets(things('b', 60, [MILK, BREAD, EGGS]))],
  'widget-item-first': ['widgets', widgets(things('b', 60, [MILK, BREAD])), widgets(things('b', 60, [EGGS, MILK, BREAD]))],
  'widget-item-gone': ['widgets', widgets(things('b', 60, [MILK, BREAD, EGGS])), widgets(things('b', 60, [MILK, EGGS]))],
  'widget-tick': ['widgets', widgets(things('b', 60, [MILK, BREAD, EGGS])), widgets(things('b', 60, [tick(MILK), BREAD, EGGS]))],
  'widget-arrange': ['widgets', widgets(note('a', 'Travel', 16), note('b', 'Boat', 260)), "tell('widgets:arrange', { side: 'right' });"],
  'teach-first': ['teach', teach('show'), teach('steps', NEW)],
  'teach-step': ['teach', teach('show', NEW, TITLE), teach('steps', NEW, TITLE, SAVE)],
  'teach-back': ['teach', teach('show', NEW, TITLE), teach('steps', NEW)],
  'video-next': ['video', video('missing', 'I do not see the button “Export”.', 'What is it called here? It is at the top right in the video.'), video('hand', 'Sign in yourself, please.', '')],
  'video-back': ['video', video('hand', 'Sign in yourself, please.', ''), video('taste', 'How long shall it be?', 'In the video it is 30 seconds. Type another length, or say it.', { value: '30' })],
  'teach-quick': ['teach', teach('show', NEW), teach('steps', NEW, TITLE), { again: [5, teach('steps', NEW, TITLE, SAVE)] }],
  'guide-first': ['overlay', '', spot(1, 120, 120, 'Open the menu')],
  'guide-next': ['overlay', spot(1, 120, 120, 'Open the menu'), draw({ op: 'spot', done: true }), { again: [14, spot(2, 560, 300, 'Now choose where the copy should go')] }],
  'guide-words': ['overlay', spot(1, 120, 120, 'Open the menu'), spot(2, 120, 120, 'Press it once more, and hold it until the list has come up', { act: 'double' })],
  'guide-late': ['overlay', spot(1, 120, 120, 'Open the menu'), draw({ op: 'spot', late: 'Take your time. Say “show me again” to see it once more.' })],
  'guide-ends': ['overlay', spot(4, 120, 120, 'Open the menu'), draw({ op: 'spot', end: true, count: 4 })],
  'guide-off': ['overlay', spot(1, 120, 120, 'Open the menu'), draw({ op: 'spot', off: true })],
  draw: ['overlay', '', draw(CIRCLE) + draw({ op: 'text', x: 520, y: 220, label: 'Look here' })],
  'draw-clear': ['overlay', draw(CIRCLE) + draw({ op: 'bubble', x: 520, y: 220, label: 'Look here' }), "tell('clear');"],
  'draw-restyle': ['overlay', draw({ op: 'bubble', x: 520, y: 260, label: 'Look here' }) + draw(CIRCLE), "tell('style', { which: 'all', color: '#ff4455', scale: 1.6 });"],
  'draw-second-label': ['overlay', draw({ op: 'bubble', x: 420, y: 260, label: 'This one first' }), draw({ op: 'bubble', x: 430, y: 270, label: 'And this one after it' })],
  'board-open': ['canvas', '', board('p1', 'A teapot', [960, 640])],
  'board-other': ['canvas', picture('p1', 'A teapot', 960, 640, '#3f7f6a'), picture('p2', 'A tall tower', 600, 900, '#7a4f9a')],
  'board-wait-other': ['canvas', board('p1', 'A teapot', [960, 640]), board('p2', 'A tall tower', [600, 900])],
  'board-ready': ['canvas', board('p1', 'A teapot', [960, 640]), picture('p1', 'A teapot', 960, 640, '#3f7f6a', { actions: [{ id: 'x', label: 'Another one' }, { id: 'y', label: 'Make it larger' }] })],
  'board-turn': ['canvas', picture('p1', 'A teapot', 960, 640, '#3f7f6a'), picture('p2', 'A tall tower', 600, 900, '#7a4f9a'), { again: [6, picture('p3', 'A wide river', 1200, 500, '#446a9a')] }],
  'board-bigger': ['canvas', picture('p1', 'A teapot', 600, 400, '#3f7f6a'), "tell('canvas:view', { how: 'bigger' });"],
  'board-shelf': ['canvas', picture('p1', 'A teapot', 960, 640, '#3f7f6a'), "tell('canvas:shelf', { list: [], font: '' });"],
  'board-tells': ['canvas', told('k', 0, 'Water', 'You fill the kettle with cold water.', WATER), told('k', 1, 'Heat', 'The element under it gets hot and passes that heat on to the water, which begins to move and to make small bubbles.', HEAT, { terms: [{ of: 'Element', text: 'A wire that gets hot when current runs through it' }] })],
  'board-close': ['canvas', picture('p1', 'A teapot', 960, 640, '#3f7f6a'), "tell('canvas:close');"],
  'tip-comes': ['video', TITLED, over('footer button'), { frames: 60 }],
  'tip-next': ['video', TITLED + over('footer button'), over('footer button + button')],
  'offer-comes': ['writing-card', '', card('offer', { title: 'Put this in a table?', words: 'Four names with a number each.', yes: 'Do it', no: 'Not now' })],
  'offer-goes': ['writing-card', card('offer', { title: 'Put this in a table?', words: 'Four names with a number each.', yes: 'Do it', no: 'Not now' }), "tell('signs:card', null);"],
  'answer-hangs': ['island', AWAKE, threads(LOOKS)],
  'answer-comes': ['island', AWAKE + threads(LOOKS), threads(HAS(ONE)), { frames: 80 }],
  'answer-more': ['island', AWAKE + threads(HAS(FULL)), click('.dk [data-what="more"]')],
  'answer-less': ['island', AWAKE + threads(HAS(FULL)) + 'setTimeout(() => ' + click('.dk [data-what="more"]').replace(';', '') + ', 700);', click('.dk [data-what="more"]')],
  'answer-pinned': ['island', AWAKE + threads(HAS(FULL)), click('.dk [data-what="pin"]')],
  'answer-second': ['island', AWAKE + threads(HAS(FULL)), threads(HAS(FULL), { ...HAS(ONE), id: 'q3', title: 'And on Sundays?' }), { frames: 80 }],
  'answer-shut': ['island', AWAKE + threads(HAS(FULL)), click('.dk .dk-close')],
  'question-comes': ['island', AWAKE + threads(LOOKS), ASKS + threads(LOOKS, WANTS)],
  'question-answered': ['island', AWAKE + ASKS + threads(LOOKS, WANTS), click('.dk [data-what="yes"]') + threads(LOOKS, { ...WANTS, state: 'working', text: '', note: 'Moving' })],
  'all-opens': ['deck-view', '', all('show', 2, {}, MAIN, LOOKS)],
  'all-step': ['deck-view', all('show', 2, {}, MAIN, LOOKS), all('state', 3, {}, MAIN, LOOKS)],
  'all-more': ['deck-view', all('show', 2, {}, MAIN, LOOKS), all('state', 2, {}, MAIN, LOOKS, thread('q3', 'What does a taxi cost?', 'working'))],
  'all-answer': ['deck-view', all('show', 2, {}, MAIN, LOOKS), all('state', 2, {}, MAIN, HAS(FULL))],
  'all-question': ['deck-view', all('show', 2, {}, MAIN, LOOKS, WANTS), all('state', 2, { q2: { question: 'May I move 14 old installers to the Recycle Bin?' } }, MAIN, LOOKS, WANTS)],
  'all-goes': ['deck-view', all('show', 2, {}, MAIN, LOOKS, WANTS), all('state', 2, {}, MAIN, LOOKS)],
  'all-waits': ['deck-view', all('show', 2, {}, MAIN, LOOKS, WAITS('w1', 'Print the invitations'), WAITS('w2', 'Order the cake')), all('state', 2, {}, MAIN, LOOKS, WAITS('w2', 'Order the cake'))],
  'all-closes': ['deck-view', all('show', 2, {}, MAIN, LOOKS), "tell('deck:hide');"],
  'study-begins': ['home:study', '', study({ quiz: ASK })],
  'study-right': ['home:study', study({ quiz: ASK }), study({ quiz: { ...ASK, held: true, last: RIGHT } })],
  'study-missed': ['home:study', study({ quiz: ASK }), study({ quiz: { ...ASK, held: true, last: MISSED } })],
  'study-next': ['home:study', study({ quiz: { ...ASK, held: true, last: MISSED } }), study({ quiz: { ...TYPED, last: MISSED } })],
  'study-hint': ['home:study', study({ quiz: TYPED }), study({ quiz: { ...TYPED, hint: 'It is what we breathe out.' } })],
  'study-turn': ['home:study', study({ quiz: FLIP }), study({ quiz: { ...FLIP, back: { a: 'The mitochondria', from: 'Cells burn sugar in the mitochondria.' } } })],
  'study-pair': ['home:study', study({ pairs: PAIR() }), study({ pairs: PAIR(0) })],
  'study-exam': ['home:study', study({ exam: EXAM(0) }), study({ exam: EXAM(1) })],
  'study-picks': ['home:study', study({ exam: EXAM(0) }), study({ exam: EXAM(0, { picked: 1 }) })],
  'study-over': ['home:study', study({ quiz: { ...ASK, held: true, last: RIGHT } }), study({ result: { name: 'Biology', done: 8, right: 6, almost: 0, wrong: 2, missed: ['c2'], text: '' } })],
  'welcome-next': ['home:welcome', '', onward],
  'welcome-last': ['home:welcome', onward, onward],
  'welcome-back': ['home:welcome', onward, "document.querySelector('.next button').click();"],
  'offer-other': ['writing-card', card('dot', { count: 3 }), card('mark', { mark: { kind: 'spelling', words: 'recieve', fix: ['receive'] } })],
};

/** A page with its rig, at rest. @param motion as in the settings: 'auto' or 'less' */
async function stand(browser, t, name, { motion = 'auto', textSize = 100, look = 'dark' } = {}) {
  const [file, at] = name.split(':'), { size } = PAGES[file], p = await filmed(browser, t, file, ...size, preload, { at, res: { 'study.view': STUDY, 'study.covers': {}, 'welcome.canWake': true }, ease: easeOf({ motion, textSize }), themes: { colours: COLOURS, fonts: FONTS, windows: WINDOWS } });
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await p.evaluate(async (look) => {
    document.documentElement.style.background = look === 'dark' ? '#2b3d58' : '#c9d4e2';
    for (const to of ['settings', 'tasks:settings', 'widgets:settings']) window.tell(to, { look, accent: '#FFB020', inkSize: 21, inkColour: '', styleKit: {} });
    await document.fonts.ready;
  }, look);
  await wait(300);
  return p;
}
/** @param what the name of a case, or [page, before, change, { again }] */
async function film(browser, t, what, o = {}) {
  const [name, before, change, more = {}] = Array.isArray(what) ? what : CASES[what], p = await stand(browser, t, name, o), run = (code) => `() => { ${code} }`;
  if (before) await p.evaluate(run(before)), await wait(o.rest ?? 1100);
  const again = more.again && [].concat(Array.isArray(more.again[0]) ? more.again : [more.again]).map(([i, code]) => [i, run(code)]), { size: [width, height], over, ignore } = PAGES[name.split(':')[0]];
  const r = await shoot(p, run(change), { over, ignore, clip: { x: 0, y: 0, width, height }, ...more, again, ...o });
  return { ...r, errors: p.errors, page: p };
}
module.exports = { CASES, PAGES, film, stand, wait, says: { task, TASKS, JOB, LIVE, done, list, open, click, note, things, tick, widgets, MILK, BREAD, EGGS, teach, NEW, TITLE, SAVE, draw, spot, CIRCLE, board, picture, card } };

if (require.main === module) (async () => {
  const [, , to, which] = process.argv, KINDS = ['popIn', 'popOut', 'jumps', 'cuts', 'spill'], all = Object.fromEntries([...KINDS.map((k) => [k, 0]), ['rough', 0], ['changes', 0]]), kicks = [];
  if (!to) return console.log('node test/motion-film-cards.js <folder> [which]');
  fs.mkdirSync(to, { recursive: true });
  const browser = require('./ui-browser').launch();
  try {
    for (const name of Object.keys(CASES).filter((n) => !which || new RegExp(which).test(n))) {
      let r;
      try { r = await film(browser, null, name, { sheet: process.env.SHEETS === '0' ? undefined : path.join(path.resolve(to), `${name}.png`), frames: 36 }); } catch (e) { console.log(name.padEnd(20), 'FAILED', e.message.slice(0, 300)); continue; }
      const { errors, page, ...m } = r;
      if (errors?.length) console.log('   errors', errors.slice(0, 2));
      await page.close?.();
      for (const k of KINDS) all[k] += m[k].length;
      all.changes++;
      if (m.kick) kicks.push(m.kick);
      if (KINDS.some((k) => m[k].length)) all.rough++;
      console.log(name.padEnd(20), `${m.ms} ms, kick ${m.kick} (most ${m.most}: ${m.quickest})`, ...KINDS.filter((k) => m[k].length).map((k) => `\n   ${k} ${m[k].length}: ${m[k].slice(0, 6).map((x) => `${x.at} ms ${x.name} ${x.way || ''}`).join(' | ')}`), errors.length ? `\n   ERROR ${errors[0]}` : '');
    }
    kicks.sort((a, b) => a - b);
    console.log(json({ ...all, kick: kicks[kicks.length >> 1] }));
  } finally { await browser.close(); }
})();
