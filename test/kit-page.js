'use strict';
// All parts of src/renderer/home/kit.js on one page, to look at them together and to try them by hand:
//   node test/kit-page.js FOLDER    pictures in light, dark, narrow, large, high contrast and with less motion
// kit.test.js opens the same page. It is not shipped.
const path = require('path');
const { mkdirSync } = require('fs');
const { playwright, serve, settle } = require('./access-checks');

/** Runs in the page. What it draws is the example that KIT.md and every new page can copy from. */
async function draw({ look, ease, only }) {
  const ui = await import('/home/kit.js'), { ICONS } = await import('/icons.js'), { applyEase } = await import('/ease.js'), { applyTheme } = await import('/themes.js');
  applyTheme('#FFB020', look);
  applyEase({ motion: 'less', ...ease });
  const { h, button, icon } = ui, view = document.getElementById('view'), said = (window.said = []);
  const did = (what) => (x) => void said.push(x === undefined || x instanceof Event ? what : [what, x]);
  const sign = (name) => icon(...ICONS[name]);

  const head = ui.head('Study', 'Cards, worksheets and guides from your own notes, one small step at a time.', ICONS.teach, button('Make cards', did('make'), 'flow'));
  const tabs = ui.tabs('Study', [['study', 'Study cards', 12], ['sheets', 'Worksheets'], ['guides', 'Study guides', 3]], 'study', did('tab'));
  const stats = ui.stats([{ value: '12', label: 'cards for today' }, { value: '86%', label: 'known at once', tone: 'good' }, { value: '9', label: 'days in a row' }]);
  const rows = ui.group('Your decks',
    ui.row({ mark: sign('cards'), title: 'Cell biology', sub: '48 cards · exam on Friday', acts: [button('Look at it', did('look'), 'quiet'), button('Learn 12', did('learn'), 'main')] }),
    ui.row({ mark: sign('cards'), title: 'Spanish verbs', sub: '120 cards · nothing for today', acts: [button('Look at it', did('look'), 'quiet'), button('Practice', did('practice'))] }));
  const switches = ui.section('While you study', { text: 'You can change this at any time. It counts from the next card.', act: button('Reset', did('reset'), 'quiet') }, ui.card(
    ui.switchRow({ mark: sign('sound'), title: 'Read the cards to me', sub: 'With the voice of Windows, which costs nothing.', on: true, change: did('read') }),
    ui.switchRow({ mark: sign('bell'), title: 'Remind me every evening', sub: 'At 7:00 PM, unless you have learned already.', on: false, change: did('remind') })));
  const name = ui.field('Name of the deck', ui.input({ placeholder: 'Chapter 4', maxlength: 80 }));
  const day = ui.field('Exam', ui.input({ value: 'soon' }), 'A day, such as March 14. Leave it empty if there is none.');
  const form = ui.section('New deck', {}, ui.card(
    ui.drop({ title: 'Drop your notes here', text: 'PDF, Word or plain text, up to 20 MB', accept: ['.pdf', '.docx', '.txt'], most: 20 * 1048576, take: did('files') }),
    ui.note('Your notes go to OpenAI once. The cards stay on this PC.', 'safe'),
    ui.fields(name, day,
      ui.field('How hard', ui.select('How hard', [['easy', 'Easy', 'The main words only'], ['usual', 'As in class', 'What a test would ask'], ['hard', 'Hard', 'Every detail']], 'usual', did('hard'))),
      ui.field('Cards', ui.seg('Cards', [[10, '10'], [20, '20'], [40, '40']], 20, did('cards')), 'Making 20 cards costs about 1 cent.')),
    ui.field('What matters to you (if you like)', ui.area({ placeholder: 'The names of the phases, and what happens in each' })),
    ui.acts({ away: button('Cancel', did('cancel'), 'quiet'), other: button('Choose cards myself', did('choose')), main: button('Make cards', () => day.wrong('I can’t find a day in “soon”. Try March 14.'), 'main') })));
  const stages = ui.section('Four stages of one job', {}, ui.steps(['Choose the files', 'Say what matters', 'Look it over', 'Save it'], { at: 3, across: true }),
    ui.card(ui.steps(['Open the invoice from Paper Mill', 'Copy the total into the table', 'Ask before I send it'], { at: 2 })));
  const cards = ui.section('Tools', { text: 'What an overview looks like.' }, ui.tools(
    ui.tool({ area: 'lab', sign: ICONS.bulb, title: 'Discover', text: '17 drawings to go into, move and measure.', used: Date.now(), open: did('lab'), pin: { on: true, set: did('pin') } }),
    ui.tool({ area: 'study', sign: ICONS.cards, title: 'Study', text: 'Cards that come back just before you forget them.', used: '12 cards for today', open: did('study'), pin: { on: false, set: did('pin') } }),
    ui.tool({ area: 'tutorials', sign: ICONS.clapper, title: 'Tutorials', text: 'I film how something is done, step by step.', used: Date.now() - 864e5, open: did('film'), pin: { on: false, set: did('pin') } }),
    ui.tool({ area: 'guides', sign: ICONS.book, title: 'Study guides', text: 'A whole subject on a few pages, with pictures.', open: did('guides'), pin: { on: false, set: did('pin') } })));
  const mini = h('div', { class: 'mini' }, ...[70, 92, 84, 60].map((w) => { const i = h('i', {}); i.style.width = `${w}%`; return i; }));
  const none = ui.empty('No decks yet', 'Give me your notes or name a topic, and I make cards from it.', { mark: sign('cards'), act: button('Make cards', did('make'), 'flow'),
    example: ui.example({ art: mini, title: 'How the heart works', text: '10 cards to try. Opens at once and costs nothing.', open: did('example') }) });
  const noting = ui.section('Notes', {}, ui.card(ui.note('The film is in your Videos folder.', 'good'), ui.note('Two pages could not be read. The rest is there.', 'bad'), ui.note('This takes about a minute.', 'wait'),
    ui.note('Say “next” to go on without the mouse.', 'tip'), ui.note('This page uses your OpenAI credit, about 1 cent for each deck.', 'cost', ui.link('See what I spent', did('cost'))), ui.note('Plain small print, for what needs no sign.')));
  const small = ui.drop({ title: 'Add another file', text: 'PDF, Word or plain text', accept: ['.pdf'], small: true, sign: ICONS.plus, take: did('files') });
  const doc = (window.doc = ui.reader({ title: 'Lease agreement.docx', text: '3 of 14 pages · changed yesterday', acts: [button('Find', () => doc.find('days'), 'quiet'), button('Save a copy', did('copy'))], blocks: [
    { as: 'title', text: 'Lease agreement' }, { text: 'This agreement is made between the owner and the tenant named on the last page. It begins on the first of March and runs for twelve months.' },
    { as: 'head', text: 'Notice period' }, { id: 'notice', tone: 'wait', note: 'Was 30 days in the older version', run: did('note'), text: 'Either side may end the agreement in writing, 45 days before the end of a month.' },
    { as: 'item', text: 'Letters count from the day they arrive.' }, { as: 'item', text: 'An email is enough if the other side answers it.' },
    { tone: 'bad', note: 'This is new, and it costs you money', text: 'The tenant pays 85 dollars for each visit of the caretaker.' }, { tone: 'good', note: 'In your favor', text: 'The deposit is paid back within 14 days.' },
    { as: 'quote', text: 'Small repairs up to 100 dollars are for the tenant to pay.' }] }));
  const sections = { head: [head, tabs, stats], rows, switches, form, stages, cards, none, noting, reader: ui.section('A document', {}, small, doc),
    trouble: [ui.notice({ what: 'I can’t reach OpenAI', means: 'Cards that are there already work without it.', acts: [button('Try again', did('again'), 'main')] }), ui.trouble({ what: 'The deck could not be opened', means: 'It is still in its folder. Nothing is lost.', again: did('again'), details: 'EBUSY: resource busy' })] };
  view.replaceChildren(...(only ? only.flatMap((k) => sections[k]) : Object.values(sections).flat()));
  view.dataset.area = 'study';
  window.ready = true;
  Object.assign(window, { ui, name, day });
}
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Kit</title><base href="/">
${['theme.css', 'panel.css', 'widgets.css', 'home/kit.css', 'home.css', 'settings.css'].map((f) => `<link rel="stylesheet" href="/${f}">`).join('')}
<style>body { grid-template: 0 1fr / 0 1fr !important; } #page { margin: 0 !important; border-radius: 0 !important; } .mini { display: grid; gap: 6px; width: 72%; padding: 10px; border-radius: 6px; background: var(--ink-2); } .mini i { height: 5px; border-radius: 3px; background: color-mix(in srgb, var(--area) 45%, transparent); }</style>
</head><body data-page="study" data-area="study"><main id="page"><i class="wash" aria-hidden="true"></i><div id="view"></div></main><div id="toast" class="toast" hidden></div></body></html>`;

/** Opens the page in Chromium. @returns { page, errors, close } */
async function open(options = {}) {
  const tool = playwright(), site = await serve(), browser = await tool.chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: options.width || 1000, height: options.height || 860 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.route('**/kit-page', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await page.goto(`${site.base}/kit-page`);
  await page.evaluate(draw, { look: 'light', ...options });
  await page.evaluate(() => document.fonts.ready);
  // Color transitions can begin late on a busy Windows renderer.
  await page.evaluate(() => document.fonts.ready);
  await settle(page);
  return { page, errors, close: async () => (await browser.close(), site.close()) };
}
module.exports = { open, draw };

if (require.main === module) (async () => {
  const dir = path.resolve(process.argv[2] || 'test-output/kit'), want = process.argv[3];
  mkdirSync(dir, { recursive: true });
  const all = { light: {}, dark: { look: 'dark' }, 'narrow-light': { width: 520 }, 'narrow-dark': { width: 520, look: 'dark' }, large: { ease: { text: 2 }, width: 900 }, contrast: { look: 'dark', ease: { contrast: 'high' } } };
  for (const [name, o] of Object.entries(all).filter(([k]) => !want || want.split(',').includes(k))) {
    const { page, errors, close } = await open(o);
    const tall = await page.evaluate(() => document.getElementById('page').scrollHeight);
    await page.setViewportSize({ width: o.width || 1000, height: tall });
    await page.waitForTimeout(400); // the serif is fetched when the first words in it come into sight
    await page.screenshot({ path: path.join(dir, `${name}.png`) });
    console.log(name, tall, errors.join(' | '));
    await close();
  }
})();
