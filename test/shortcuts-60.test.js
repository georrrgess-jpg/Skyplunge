'use strict';
// Handwritten requests for a pretend PC. Count the route Bob actually has,
// including older ways of answering the same question (facts, weather, etc.).
// To compare versions, run this file unchanged in each checkout with
// node --require ./test/own-home.js --test --test-reporter=spec test/shortcuts-60.test.js
// Keep the 88 requests and 52 look-alikes fixed. Put new cases in sibling tests.
// At 4955c34, 17 positives passed the direct planner and 22 passed Session.
// Session can simplify a request before it reaches the planner.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { brain, world, show } = require('./corpus/world');
const { decide } = brain({
  local: require('../src/main/local'), apps: require('../src/main/apps'),
  quick: require('../src/main/quick'), facts: require('../src/main/facts'),
});

const editor = () => ({ type: 50004, runtime: 'field', name: 'Body', password: false });

const requests = {
  tabs: [
    ['Open a new tab for me.', 'ctrl+t'],
    ['Could you open one more blank tab?', 'ctrl+t'],
    ['Switch to the next browser tab.', 'ctrl+tab'],
    ['Go forward one tab.', 'ctrl+tab'],
    ['Take me back one tab.', 'ctrl+shift+tab'],
    ['Go to the tab just to my left.', 'ctrl+shift+tab'],
    ['Jump two tabs to the right.', 'ctrl+tab x2'],
    ['Switch three tabs to the left.', 'ctrl+shift+tab x3'],
    ['Go back to the previous tab.', 'ctrl+shift+tab'],
    ['Take me to the leftmost tab.', 'ctrl+1'],
    ['Go to the tab on the far right.', 'ctrl+9'],
    ['Switch to the tab all the way on the left.', 'ctrl+1'],
    ['Show me the rightmost browser tab.', 'ctrl+9'],
    ['Switch to my second browser tab.', 'ctrl+2'],
    ['Show me tab number four.', 'ctrl+4'],
    ['Reopen the tab I just closed.', 'ctrl+shift+t'],
    ['Bring back the tab I accidentally closed.', 'ctrl+shift+t'],
    ['Reopen the browser tab I closed by mistake.', 'ctrl+shift+t'],
    ['Get the tab I just closed back.', 'ctrl+shift+t'],
    ['Undo closing that last browser tab.', 'ctrl+shift+t'],
  ],
  browsing: [
    ['Reload this page.', 'f5'],
    ['Refresh the current tab.', 'f5'],
    ["Reload the page I'm on.", 'f5'],
    ['Refresh this page without using the cache.', 'ctrl+shift+r'],
    ['Go back one page.', 'alt+left'],
    ['Take me back two pages.', 'alt+left x2'],
    ['Go forward three pages.', 'alt+right x3'],
    ['Go forward twice.', 'alt+right x2'],
    ['Go back to the page I was just on.', 'alt+left'],
    ['Put the cursor in the address bar.', 'ctrl+l'],
    ['Take me to the browser address bar.', 'ctrl+l'],
    ['Highlight the URL in the address bar.', 'ctrl+l'],
    ['Scroll up a page.', 'pageup'],
    ['Scroll down by two pages.', 'pagedown x2'],
    ['Scroll to the very bottom of this page.', 'ctrl+end'],
    ['Jump to the top of the page.', 'ctrl+home'],
    ['Scroll back to top.', 'ctrl+home'],
    ['Jump to bottom of page.', 'ctrl+end'],
  ],
  editing: [
    ['Select the whole line.', 'home shift+end', 'word'],
    ['Select to the end of the line.', 'shift+end', 'notepad'],
    ['Highlight from here to the beginning of this line.', 'shift+home', 'word'],
    ['Move the cursor to the end of this line.', 'end', 'vscode'],
    ['Go to the start of the current line.', 'home', 'notepad'],
    ['Move the cursor one word to the right.', 'ctrl+right', 'word'],
    ['Select the previous word.', 'ctrl+shift+left', 'notepad'],
    ['Highlight the next word.', 'ctrl+shift+right', 'word'],
    ['Select all of the text.', 'ctrl+a', 'word'],
    ["Copy what I've highlighted.", 'ctrl+c', 'notepad'],
    ["Copy what's selected to the clipboard.", 'ctrl+c', 'word'],
    ['Copy the highlighted text.', 'ctrl+c', 'docs'],
    ["Paste what's on my clipboard here.", 'paste', 'notepad'],
    ['Paste the clipboard contents here.', 'paste', 'word'],
  ],
  arithmetic: [
    ['What is 15% of 80?', '= 12.'],
    ['Hey Bob, what’s 15 percent of 80?', '= 12.'],
    ['Can you add 19 and 6 for me?', '= 25.'],
    ['Could you subtract twelve from fifty?', '= 38.'],
    ['What’s eight times seven, please?', '= 56.'],
    ['Please multiply 2.5 by twelve.', '= 30.'],
    ['What is 100 take away 35?', '= 65.'],
    ['Take 15 away from ninety.', '= 75.'],
    ['What is double twenty-five?', '= 50.'],
    ['How much is twice 15?', '= 30.'],
    ['What’s half of ninety?', '= 45.'],
    ['What’s the product of six and seven?', '= 42.'],
    ['What is the difference between 7 and 30?', '= 23.'],
    ['What is the average of 8, 12 and 16?', '= 12.'],
    ['Average ten and fifteen.', '= 12.5.'],
    ['Add up 12, 15, and 23.', '= 50.'],
    ['Split 84 between six of us.', '= 14.'],
    ['Split $84 three ways.', '= 28.'],
    ['What’s 45 dollars split five ways?', '= 9.'],
    ['How much is 96 divided by 8?', '= 12.'],
  ],
  time: [
    ['What time is it?', 'time'],
    ['What’s the current time?', 'time'],
    ['Do you know what time it is?', 'time'],
    ["What's today's date?", 'date'],
    ['What’s the date today?', 'date'],
    ['What date is it today?', 'date'],
    ['What time is 45 minutes after 3:30 PM?', '= 4:15 PM.'],
    ['What time is half an hour before noon?', '= 11:30 AM.'],
    ['What’s 20 minutes before midnight?', '= 11:40 PM.'],
    ['What time is an hour and a half after 14:15?', '= 15:45.'],
    ['How long is it from 8:45 am to 5:30 pm?', '= 8 hours and 45 minutes.'],
    ['How many minutes between 13:15 and 14:40?', '= 85 minutes.'],
    ['How long from 11:30 PM to 1:15 AM?', '= 1 hour and 45 minutes.'],
    ['How many minutes in an hour and a half?', '= 90 minutes.'],
    ['How many seconds are in 2 minutes and 15 seconds?', '= 135 seconds.'],
    ['What’s 135 minutes in hours and minutes?', '= 2 hours and 15 minutes.'],
  ],
};

const tricky = [
  'Move these two tabs to the right.', 'Close the rightmost tab.', 'Close the second browser tab.',
  'Close every tab except the pinned tab.', 'Close the tab on my left.', 'Close the unsaved tab.',
  'Switch to the ninth tab.', 'Switch to the tab on the right with the map.',
  'Jump zero tabs to the left.', 'Go to tab number 2.5.', 'Go to tab 4 percent.',
  'Take me back to the tab I closed yesterday.', 'I accidentally closed a tab.',
  'Reopen the two tabs I closed.', 'Please don’t bring back the tab I closed.',
  'Go forward two pages when I say so.', 'Go forward ten pages.', 'Refresh this page if it’s safe.',
  'Put the cursor in the shipping address bar.', 'Copy the link.', 'Copy the address in the form.',
  'Scroll to the bottom of the menu.', 'Scroll down by two pages and email the results.',
  'Go to the end of the address field.', 'Select the next word in the password field.',
  'Select the previous word and delete it.', 'Copy what I highlighted in the other window.',
  'Paste my password here.', 'Paste the clipboard contents into the search field.',
  'Paste the clipboard contents here and send the message.', 'Double the volume.',
  'Add 5 and 6 to the list.', 'Take 15 away from the total.', 'Subtract 10% from 80.',
  'Add five and six and seven.', 'What’s the average of column B?', 'Average 12, 15 and cell A4.',
  'Split $40 three ways and pay them.', 'What’s 9/11?', 'What’s 1920x1080?', 'Split $90 zero ways.',
  'What time is the meeting?', 'What time is 20 minutes before my meeting?',
  'What time is 15 minutes after 25:00?', 'What time is 5 minutes before 2:75 pm?',
  'How long from 9 to 5?', 'How many minutes from 9 am to 5?', 'How long between 2 and 4 tomorrow?',
  'How many minutes are left on my timer?', 'Set a timer for an hour and a half.',
  'Remind me 20 minutes before noon.', 'How many minutes in an hour and a half and set a timer?',
];

for (const [group, rows] of Object.entries(requests)) {
  test(`plain language – ${group}`, (t) => {
    const errors = [];
    for (const [phrase, expected, scene] of rows) {
      const got = decide(phrase, { in: scene });
      if (got !== expected) errors.push([phrase, got, expected]);
    }
    t.diagnostic(`${rows.length - errors.length} of ${rows.length} correct, ${errors.filter(([, got]) => got !== 'model').length} wrong routes`);
    assert.deepEqual(errors, []);
  });
}

test('ambiguous, conditional and incomplete requests stay out of these shortcuts', (t) => {
  const errors = tricky.map((phrase) => [phrase, decide(phrase)]).filter(([, got]) => got !== 'model');
  t.diagnostic(`${errors.length} collisions in ${tricky.length} look-alikes`);
  assert.deepEqual(errors, []);
});

test('Session understands the requests without a model, network or screen grab', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });
  const errors = [];
  let requestsMade = 0, asides = 0, pictures = 0, directs = 0;
  for (const [group, rows] of Object.entries(requests)) {
    let correct = 0;
    for (const [phrase, expected, scene] of rows) {
      const r = rig(t);
      r.input.windows = world(scene);
      r.uia.editable = !!scene;
      if (expected === 'paste') r.uia.focus = editor();
      const send = t.mock.method(r.agent, 'send'), grab = t.mock.method(r.screen, 'grab');
      let ran;
      r.talk.on('instant', ({ steps }) => { ran = steps.map(show).join(' > '); });
      await r.talk.start({ voice: false });
      const known = r.talk.knownAs(phrase);
      await r.talk.submit(phrase);
      await r.idle();
      if (r.talk.answering) await r.answered();
      const actual = ran || (r.talk.answered ? `= ${r.talk.answered.answer}` : 'model');
      requestsMade += r.requests.length;
      asides += r.asides.length;
      pictures += grab.mock.callCount();
      directs += send.mock.callCount();
      if (!known || actual !== expected || r.requests.length || r.asides.length) errors.push([phrase, actual, expected, known]);
      else correct++;
      r.talk.end();
    }
    t.diagnostic(`${group}: ${correct} of ${rows.length} correct`);
  }
  t.diagnostic(`Model requests: ${requestsMade + asides} (${requestsMade} main, ${asides} asides), agent sends: ${directs}, screen grabs: ${pictures}`);
  assert.deepEqual(errors, []);
  assert.deepEqual([requestsMade, asides, directs, pictures, fetch.mock.callCount()], [0, 0, 0, 0, 0]);
});

test('the other skills leave the same spoken requests to the local route', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected network request'); });
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true, fetch });
  const errors = [], network = [], grab = t.mock.method(b.screen, 'grab'), send = t.mock.method(b.agent, 'send');
  const ordinary = b.uia.focus;
  let ran;
  b.talk.on('instant', ({ steps }) => { ran = steps.map(show).join(' > '); });
  for (const [phrase, expected, scene] of Object.values(requests).flat()) {
    ran = null;
    b.input.windows = world(scene);
    b.uia.editable = !!scene;
    b.uia.focus = expected === 'paste' ? editor() : ordinary;
    const before = fetch.mock.callCount();
    const { who, said } = await b.route(phrase);
    if (fetch.mock.callCount() !== before) network.push(phrase);
    const actual = who === 'quick' ? `= ${said}` : who === 'here' ? ran : who;
    if (actual !== expected) errors.push([phrase, who, actual, expected]);
  }
  const total = Object.values(requests).flat().length;
  t.diagnostic(`All skills enabled: ${total - errors.length} of ${total} correct, ${grab.mock.callCount()} screen grabs, ${network.length} requests tried to fetch`);
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
  assert.deepEqual([send.mock.callCount(), grab.mock.callCount(), fetch.mock.callCount()], [0, 0, 0]);
});
