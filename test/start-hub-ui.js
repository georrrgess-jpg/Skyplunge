'use strict';
// Local headless Chromium only. Every answer, task, approval and cost is synthetic.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./ui-browser');
const { look, nameless, faint, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

let browser, reader, folder;
test.before(async () => {
  browser = launch();
  reader = await browser.page();
  if (process.env.BOB_START_CAPTURE) {
    const base = path.join(__dirname, '..', 'test-output');
    fs.mkdirSync(base, { recursive: true });
    folder = fs.mkdtempSync(path.join(base, 'start-'));
    console.log(folder);
  }
});
test.after(() => browser?.close());
async function capture(p, name) {
  if (folder) fs.writeFileSync(path.join(folder, name + '.png'), await p.screenshot());
}

function fixture({ settings, ease, approvals }) {
  const pages = 'start crew history review evidence rules spaces study camera widgets privacy settings paperwork guard translation sidekick play dinner paper coach'.split(' ');
  const events = Array.from({ length: 7 }, (_, i) => ({
    title: 'Planning session ' + (i + 1), start: Date.now() + (5 + 30 * i) * 60000, end: Date.now() + (20 + 30 * i) * 60000,
  }));
  const question = 'Move the draft to the shared project folder under ' + 'reports'.repeat(8) + ' and notify the whole team?';
  const view = {
    pages, state: 'ready', hints: [], tasks: [{ id: '1', kind: 'todo', title: 'Pack the diagrams' }], events,
    headline: 'One task today. Planning starts in five minutes.', jobs: [], spent: { session: 0.04, month: 0.52 },
    week: Array.from({ length: 7 }, (_, i) => ({ day: '2026-10-1' + i, jobs: 0, usd: 0 })),
    needs: approvals ? [{ id: 'q1', icon: 'bell', title: question, sub: 'The file will be visible to everyone.',
      acts: [{ label: 'No', call: ['crew', 'answer', false] }, { label: 'Yes', call: ['crew', 'answer', true], main: true }] }] : [],
    ideas: [
      { text: 'Open my study setup', icon: 'layout', why: 'A saved setup', draft: true },
      { text: 'What’s on my screen?', icon: 'eye', why: 'I look and explain it' },
      { text: 'Help me focus for 25 minutes', icon: 'clock', why: 'Work and breaks in turn' },
    ],
  };
  const heard = {};
  window.sent = [];
  window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
  window.hub = {
    view, settings, question,
    draft: (text) => document.dispatchEvent(new CustomEvent('start-draft', { detail: { text } })),
    message: (data) => tell('home:event', { page: 'start', data }),
    runs: () => sent.filter(([key]) => key === 'start.run').map(([, data]) => data),
  };
  window.bobApi = {
    ease, on: (channel, fn) => (heard[channel] ||= []).push(fn),
    send: (channel, data) => sent.push([channel, data]),
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw new Error(channel);
      const { page, name, data } = req, key = page + '.' + name;
      sent.push([key, data]);
      if (key === 'home.start') return { page: 'start', pages, state: { state: 'ready' }, now: null };
      if (key === 'home.there') window.ready = true;
      if (key === 'start.run' && hub.delay) return new Promise((resolve) => {
        hub.release = (value) => resolve({ ok: true, value });
      });
      if (key === 'crew.answer' && hub.delayDecision) return new Promise((resolve) => {
        hub.releaseDecision = () => resolve({ ok: true, value: null });
      });
      const values = {
        'home.there': null, 'start.view': view, 'start.due': 1, 'start.run': { taken: true },
        'play.view': { active: false, accent: settings.accent }, 'crew.answer': null,
      };
      if (!Object.hasOwn(values, key) && name !== 'leave') throw new Error('Unexpected call ' + key);
      return { ok: true, value: structuredClone(values[key]) };
    },
  };
}

async function open(t, { w = 1160, h = 824, approvals = false, ...extra } = {}) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look: 'dark', motion: 'less', accent: '#FFB020', hasKey: true, onboarded: true, styleKit: { pins: ['play'] }, ...extra };
  await p.open('home', w, h, fixture, { settings, ease: easeOf(settings, {}, { zoomed: true }), approvals });
  assert.equal(await p.evaluate(() => navigator.onLine), false);
  await p.waitFor(() => !!document.querySelector('.ask input'));
  await p.evaluate(async () => {
    await document.fonts.ready;
    window.box = document.querySelector('.ask input');
  });
  await settle(p);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

for (const [w, h, extra] of [[1160, 824, {}], [460, 560, { look: 'light' }], [560, 700, { contrast: 'high', textSize: 200, typeface: 'easy' }]]) {
  test('Start suggestions stay beside the input and approvals stay legible at ' + w, async (t) => {
    const p = await open(t, { w, h, ...extra, approvals: true });
    await capture(p, 'start-' + w);
    await p.evaluate(() => box.focus());
    await p.type('/');
    await settle(p);
    await capture(p, 'tools-' + w);
    assert.deepEqual((await nameless(p)).bad, []);
    const bounds = await p.evaluate(() => {
      const menu = document.querySelector('.start-suggest').getBoundingClientRect(), input = box.getBoundingClientRect();
      return { width: menu.width, left: menu.left, right: menu.right, top: menu.top, bottom: menu.bottom, height: menu.height,
        x: input.x, y: input.y, w: input.width, end: input.bottom, n: document.querySelectorAll('#start-options [role=option]').length };
    });
    assert.ok(bounds.n > 30 && bounds.height > 100 && bounds.right <= w && bounds.bottom <= h && bounds.top >= 0, JSON.stringify(bounds));
    assert.ok(Math.abs(bounds.left - bounds.x) < 1 && Math.abs(bounds.width - bounds.w) < 1, JSON.stringify(bounds));
    assert.ok(bounds.top >= bounds.end || bounds.bottom <= bounds.y);
    const before = await p.evaluate(look);
    // The last row is cut off by the edge of the list: what stands below that edge is not to be seen, and the box would be measured in its place.
    const inSight = before.words.filter((w) => !(/^(?:Draft|Open)$/.test(w.text) && w.y + w.h / 2 > bounds.bottom - 2));
    assert.deepEqual(await faint(p, reader, inSight, extra.contrast ? 7 : 4.5), []);
    await p.keyboard.press('End');
    assert.ok(await p.evaluate(() => {
      const last = document.querySelector('#start-options [aria-selected=true]');
      return last === last.parentNode.lastChild && last.id === box.getAttribute('aria-activedescendant') && box === document.activeElement;
    }));
    await p.keyboard.press('Escape');
    assert.ok(await p.evaluate(() => box.value === '/' && box.getAttribute('aria-expanded') === 'false' && !box.hasAttribute('aria-activedescendant')));
    await p.evaluate(() => document.querySelector('.start-shortcuts:not(.start-times) button:last-child').click());
    await settle(p);
    await capture(p, 'approval-' + w);
    assert.ok(await p.evaluate(() => {
      const title = document.querySelector('.needs .title'), rect = title.getBoundingClientRect();
      return title.textContent === hub.question && rect.right <= innerWidth && title.scrollWidth <= title.clientWidth + 1 &&
        title.scrollHeight <= title.clientHeight + 1 && document.activeElement === document.querySelector('.needs h2');
    }));
    const seen = await p.evaluate(look);
    assert.deepEqual([seen.small, seen.cut], [[], []]);
    assert.ok(seen.wide <= 1);
    assert.deepEqual(await faint(p, reader, seen.words, extra.contrast ? 7 : 4.5), []);
    assert.deepEqual(await p.evaluate(() => sent.filter(([key]) => key === 'start.run' || key === 'crew.answer')), []);
  });
}

test('normal typing keeps Enter. Explicit choices and duration presets prepare text only', async (t) => {
  const p = await open(t);
  await p.evaluate(() => box.focus());
  await p.type('Take a screenshot');
  assert.ok(await p.evaluate(() => box.getAttribute('aria-expanded') === 'true' && !box.hasAttribute('aria-activedescendant')));
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => hub.runs()), [{ text: 'Take a screenshot', direct: 'typed' }]);
  await p.type('tim');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => box.value), 'Set a timer for ');
  await p.keyboard.press('Enter');
  await capture(p, 'times');
  await p.evaluate(() => document.querySelector('.start-times button:nth-child(3)').click());
  assert.equal(await p.evaluate(() => box.value), 'Set a timer for 25 minutes');
  assert.equal(await p.evaluate(() => hub.runs().length), 1);
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => hub.runs()[1]), 'Set a timer for 25 minutes');
  await p.type('/remind');
  await p.keyboard.press('Enter');
  await p.evaluate(() => document.querySelector('.start-times button:first-child').click());
  assert.equal(await p.evaluate(() => box.value), 'Remind me in 15 minutes to ');
  await p.type('take a break');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => hub.runs()[2]), { text: 'Remind me in 15 minutes to take a break', direct: 'typed' });
});

test('a pointer can select an option without submitting the draft or an approval behind it', async (t) => {
  const p = await open(t, { w: 1024, h: 480, approvals: true });
  const cdp = p.context().newCDPSession();
  await p.evaluate(() => box.focus());
  await p.type('/run menu');
  await settle(p);
  await capture(p, 'short-window');
  const center = await p.evaluate(() => {
    const el = document.querySelector('.start-result'), r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...center });
  }
  assert.deepEqual(await p.evaluate(() => [box.value, box === document.activeElement, box.getAttribute('aria-expanded')]), ['Open the Run dialog', true, 'false']);
  assert.deepEqual(await p.evaluate(() => sent.filter(([key]) => key === 'start.run' || key === 'crew.answer')), []);
});

test('starting to type from Home keeps the first character and Ctrl+F moves to the tool catalogue', async (t) => {
  const p = await open(t);
  const cdp = p.context().newCDPSession();
  for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', {
    type, key: 't', code: 'KeyT', windowsVirtualKeyCode: 84, text: type === 'keyDown' ? 't' : '',
  });
  assert.equal(await p.evaluate(() => box.value), 't');
  await p.type('im');
  assert.equal(await p.evaluate(() => box.getAttribute('aria-expanded')), 'true');
  for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', {
    type, key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, modifiers: 2,
  });
  assert.deepEqual(await p.evaluate(() => [document.activeElement.matches('.capabilities input'), box.value, box.getAttribute('aria-expanded')]), [true, 'tim', 'false']);
  assert.deepEqual(await p.evaluate(() => hub.runs()), []);
});

test('no-match slash queries never run and selecting Play only opens its page', async (t) => {
  const p = await open(t);
  await p.evaluate(() => box.focus());
  await p.type('/zzzzz');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => box.value), '/zzzzz');
  await p.evaluate(() => box.select());
  await p.type('/desktop play');
  await p.keyboard.press('Enter');
  await p.waitFor(() => !!document.querySelector('.play-home'));
  assert.deepEqual(await p.evaluate(() => sent.filter(([key]) => key === 'start.run' || key === 'play.enter')), []);
  assert.equal(await p.evaluate(() => !!document.querySelector('.start-suggest:not(.parting *)')), false);
});

test('Windows shortcuts and Paint start as reviewed drafts, with no desktop calls from the palette', async (t) => {
  const p = await open(t);
  await p.evaluate(() => box.focus());
  for (const [text, draft] of [['/run', 'Open the Run dialog'], ['/search windows', 'Open Windows Search'], ['/ms paint', 'In Paint, draw ']]) {
    await p.evaluate(() => box.select());
    await p.type(text);
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => box.value), draft);
    assert.deepEqual(await p.evaluate(() => hub.runs()), []);
  }
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => hub.runs()), []);
  await p.type('an apple');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => hub.runs()), [{ text: 'In Paint, draw an apple', direct: 'typed' }]);
});

test('every review-only command needs a separate send and keeps its non-direct origin in Home', async (t) => {
  const p = await open(t);
  const entries = await p.evaluate(async () => (await import('./palette.js')).COMMANDS.filter((c) => c.review));
  assert.ok(entries.length >= 9);
  await p.evaluate(() => box.focus());
  for (const [i, c] of entries.entries()) {
    await p.type('/' + c.text);
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => [box.value, hub.runs().length]), [c.say, i], c.text);
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => hub.runs().at(-1)), c.say, c.text);
  }
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => box.value), '');
});

test('credentials stay out of Start recall, draft replacement and Back navigation', async (t) => {
  const p = await open(t);
  await p.evaluate(() => box.focus());
  await p.type('Read the news');
  await p.keyboard.press('Enter');
  await p.type('API key: synthetic-example-only');
  await p.keyboard.press('Enter');
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => box.value), 'Read the news');
  await p.keyboard.press('ArrowDown');
  await p.type('refresh_token=synthetic-example-only');
  await p.evaluate(() => hub.draft('Take a screenshot'));
  assert.equal(await p.evaluate(() => box.value), 'refresh_token=synthetic-example-only');
  await p.evaluate(() => {
    hub.view.typed = 'access_token=synthetic-example-from-setup';
    document.querySelector('.cap-choice[data-area=play]').click();
  });
  await p.waitFor(() => !!document.querySelector('.play-home'));
  await p.evaluate(() => document.querySelector('#strip button').click());
  await p.waitFor(() => !!document.querySelector('.ask input'));
  assert.equal(await p.evaluate(() => document.querySelector('.ask input').value), '');
});

test('an early answer wins over a late acknowledgement, including a newly edited identical draft', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { hub.delay = true; box.focus(); });
  await p.type('First draft');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Enter');
  await p.evaluate(() => {
    hub.message({ answer: { asked: 'First draft', text: 'Finished locally' } });
    box.select();
  });
  await p.type('First draft');
  await p.evaluate(() => hub.release({ taken: true, stays: true }));
  await p.waitFor(() => !document.querySelector('.ask [aria-busy]'));
  assert.deepEqual(await p.evaluate(() => [hub.runs().length, box.value, document.querySelector('.reply p').textContent]), [1, 'First draft', 'Finished locally']);
  await p.keyboard.press('Enter');
  await p.evaluate(() => hub.release({ taken: false }));
  assert.equal(await p.evaluate(() => box.value), 'First draft');
});

test('an incoming request cannot unlock a decision that is still in flight', async (t) => {
  const p = await open(t, { approvals: true });
  await p.evaluate(() => {
    hub.delayDecision = true;
    document.querySelector('.needs button').click();
    hub.view.needs.push({ id: 'q2', icon: 'flow', title: 'A different request', acts: [{ label: 'View', go: 'crew' }] });
    hub.message({});
  });
  await p.waitFor(() => document.querySelectorAll('.needs .row').length === 2);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.needs button')].map((b) => b.disabled)), [true, true, false]);
  await p.evaluate(() => {
    document.querySelector('.needs .main').click();
    hub.view.needs.shift();
    hub.releaseDecision();
  });
  await p.waitFor(() => document.querySelectorAll('.needs .row').length === 1);
  assert.deepEqual(await p.evaluate(() => sent.filter(([key]) => key === 'crew.answer')), [['crew.answer', false]]);
});

test('Lately expands a long local result with the keyboard and keeps it open across updates', async (t) => {
  const p = await open(t, { w: 560, h: 700, textSize: 200 });
  await p.evaluate(() => {
    hub.view.jobs = [{ id: 42, at: Date.now(), text: 'Summarize the chapter',
      said: 'The first section covers how to arrange your workspace.\nThe second sets out the next steps.' }];
    hub.message({});
  });
  await p.waitFor(() => !!document.querySelector('.start-history'));
  await p.evaluate(() => document.querySelector('.start-history summary').focus());
  await p.keyboard.press('Enter');
  await p.waitFor(() => !!document.querySelector('.start-history[open]'));
  await p.evaluate(() => { hub.view.jobs[0].said += ' Read chapter three.'; hub.message({}); });
  await p.waitFor(() => document.querySelector('.start-history[open] p')?.innerText.includes('chapter three'));
  assert.ok(await p.evaluate(() => document.activeElement.matches('.start-history summary')));
  await capture(p, 'recent');
  assert.deepEqual(await p.evaluate(() => hub.runs()), []);
});

test('a reviewed draft has no direct privilege and never replaces private input or enters request history', async (t) => {
  const p = await open(t);
  await p.evaluate(() => box.focus());
  await p.type('Take notes');
  await p.evaluate(() => hub.draft('Come out and play'));
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => box.value), 'Take notes');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => hub.runs()), ['Come out and play']);
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => box.value), '');
  await p.type('Fill out my application');
  await p.evaluate(() => hub.draft('Set a timer for '));
  assert.equal(await p.evaluate(() => box.value), 'Fill out my application');
});

test('day context, full agenda, the cheapest way today and suggestions respond to updates without starting work', async (t) => {
  const p = await open(t, { sessionSaver: true });
  await capture(p, 'today');
  assert.equal(await p.evaluate(() => document.querySelector('.start-saver').innerText), 'Cheapest way today');
  await p.evaluate(() => {
    document.dispatchEvent(new CustomEvent('mood', { detail: { state: 'off' } }));
    document.querySelector('.start-shortcuts:not(.start-times) button:last-child').click();
  });
  assert.deepEqual(await p.evaluate(() => [box.value, document.querySelector('.start-saver').innerText]), ['Start a meeting', 'Cheapest way today']);
  await p.evaluate(() => {
    tell('settings', { ...hub.settings, sessionSaver: false });
    document.querySelector('.whole-day').click();
  });
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.start-saver').hidden, document.querySelectorAll('.day-list .event').length]), [true, 7]);
  await p.evaluate(() => document.querySelector('.says').scrollIntoView());
  await settle(p);
  await capture(p, 'examples');
  await p.evaluate(() => document.querySelector('.says .say').click());
  assert.equal(await p.evaluate(() => box.value), 'Open my study setup');
  await p.evaluate(() => document.querySelector('.start-edit').click());
  assert.equal(await p.evaluate(() => box.value), 'What’s on my screen?');
  assert.deepEqual(await p.evaluate(() => hub.runs()), []);
  await p.evaluate(() => document.querySelector('.start-edit + .say').click());
  assert.deepEqual(await p.evaluate(() => hub.runs()), ['What’s on my screen?']);
  await p.evaluate(() => tell('settings', { ...hub.settings, styleKit: { ideas: false } }));
  assert.ok(await p.evaluate(() => ![...document.querySelectorAll('.ideas')].some((el) => el.checkVisibility())));
});
