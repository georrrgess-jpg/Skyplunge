'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wayfinding } = require('../src/main/daily/wayfinder');
const { moreOf } = require('../src/main/explain/wishes');
const more = require('../src/main/explain/more');

test('Bob understands page names and informal aliases without taking over operating system commands', () => {
  for (const [text, page] of [
    ['Hey Bob, take me to the study center', 'study'], ['Open your flash cards', 'study'],
    ['Show me the visual lesson screen', 'lessons'], ['Open the lesson studio', 'lessons'],
    ['Go to your budget tracker','coach'], ['Open your settings','settings'],
    ['Open my practice worksheets','sheets'], ['Pull up the study guide tab','guides'],
    ['Bring up the job manager','crew'], ['Show me your desktop buddy settings','play'],
  ]) assert.equal(wayfinding(text)?.page, page, text);
  for (const text of ['Open settings','Show history','Where is search?','Open privacy', 'Show me a picture of my study',
    'Open the calculator', 'Take me to my documents', 'Open my flashcards then send them', 'Help more', 'Open the camera']) {
    assert.equal(wayfinding(text), undefined, text);
  }
  assert.equal(wayfinding('Open your working ring settings')?.style,'Working');
  assert.deepEqual(wayfinding('Where is search?', 'study'), { tip:'locate', control:'search' });
  assert.equal(wayfinding('Help more', 'study'),undefined);
  assert.equal(wayfinding('Help more', 'study',true).tip,'focus');
  assert.equal(wayfinding('What can I say here?', 'study').tip,'tour');
});

test('guide commands require a direct request and the same foreground page through dispatch', () => {
  let focus = true;
  const win = { isVisible: () => true, isFocused: () => focus };
  const sent = [], opened = [], talk = {}, home = {
    pages: () => ['lessons','start','study'], window: () => win, page: (_, f) => { home.api = f; },
    tell: (...a) => sent.push(a), open: (page) => opened.push(page),
  };
  require('../src/main/parts/quick')({ home,talk,parts:{},settings:{ get() {} } });
  const run = (t) => talk.desktopCommand(t,'spoken').run();
  run('Open your working ring settings');
  assert.deepEqual(opened,['start#personalize-Working']);
  home.api.arrive('study');
  const t = 'Where are visual lessons?';
  const delayed = talk.desktopCommand(t,'spoken');
  focus = false;
  delayed.run();
  focus = true;
  assert.equal(sent.length,0);
  assert.match(talk.desktopCommand(t).run().answer,/directly/);
  assert.equal(sent.length,0);
  run(t);
  assert.equal(sent[0][1].orient.page,'lessons');
  assert.equal(sent[0][1].here,'study');
  assert.equal(sent[0][1].orient.tip,'locate');
  home.api.guiding(true);
  run('help more');
  assert.equal(sent[1][1].orient.tip, 'focus');
  home.api.arrive('start');
  assert.equal(talk.desktopCommand('help more','spoken'),undefined);
  run('Show me your visual lessons');
  assert.equal(opened.at(-1),'lessons');
  talk.asked = true;
  assert.equal(talk.desktopCommand(t,'spoken'),undefined);
});

test('standalone visual topics reuse the diagram board, mixed requests and screen references keep their normal path', () => {
  const agent = { lore: [] };
  more({ agent,talk: {} });
  for (const text of ['Explain air pressure visually','Give me a visual lesson on momentum','Teach me calculus with a diagram']) {
    assert.equal(agent.unseen([text]),true);
    assert.match(agent.lore[0]({texts:[text]}),/worked example/);
    assert.equal(agent.unseen([text,'where is the button?']),false);
  }
  for (const s of ['Explain this visually', 'Open my browser', 'Explain the selected file visually','Show me how do I click a link visually']) {
    assert.equal(agent.unseen([s]),false);
  }
  assert.equal(moreOf('Can you explain that visually?').kind, 'steps');
  assert.equal(moreOf('Help me more').kind, 'steps');
});
