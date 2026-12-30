// The real floating island in a temporary, offline Chromium profile. Only the
// renderer sees the synthetic requests. No desktop, capture or model is used.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { look, settle, faint, nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');

let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

async function open(t, width = 620, height = 560, size = 100, theme = 'dark') {
  const p = await browser.page(t);
  const ease = easeOf({ textSize: size, typeface: size === 200 ? 'easy' : 'usual', motion: 'less', contrast: theme === 'high' ? 'high' : 'auto' });
  await p.open('island', width, height, (ease) => {
    const listeners = {};
    window.actions = [];
    window.reports = [];
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = {
      ease,
      on(channel, fn) { (listeners[channel] ||= []).push(fn); },
      send(channel, data) {
        if (channel === 'island:ready') window.ready = true;
        else if (channel === 'island:rect') window.area = data;
        else if (channel === 'island:shows') reports.push(data);
        else actions.push([channel, data]);
      },
    };
  }, ease);
  await p.evaluate(async (look) => {
    window.by = (id) => document.getElementById(id);
    window.settings = { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: look === 'light' ? 'light' : 'dark', sessionSaver: true };
    window.mode = { typing: false, voice: true, muted: false };
    tell('settings', settings);
    tell('mode', mode);
    tell('state', { state: 'ready' });
    await document.fonts.ready;
  }, theme);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

// A button within the Chromium viewport can still be outside the smaller
// region where Electron accepts clicks, clipped by a drawer or under a layer.
async function reachable(p, ...ids) {
  await settle(p);
  const bad = await p.evaluate((ids) => ids.filter((id) => {
    const el = by(id), r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const hit = parseFloat(getComputedStyle(el).getPropertyValue('--hit'));
    return !el.contains(at) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
      r.width < hit || r.height < hit || r.left < area.x || r.right > area.x + area.width ||
      r.top < area.y || r.bottom > area.y + area.height || r.bottom > innerHeight || r.right > innerWidth;
  }), ids);
  assert.deepEqual(bad, []);
}

async function readable(p, contrast = 4.5) {
  await settle(p);
  assert.deepEqual((await nameless(p)).bad, []);
  const seen = await p.evaluate(look);
  assert.deepEqual(seen.small, []);
  assert.deepEqual(seen.cut, []);
  assert.deepEqual(await faint(p, reader, seen.words, contrast), []);
}

test('a reviewed shortcut inserts a draft, ordinary choices still run, open or wait for more words', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    tell('pages', ['coach', 'crew']);
    tell('ideas', ['What’s on my screen?']);
    tell('mode', { ...mode, typing: true });
  });
  const selected = () => p.evaluate(() => {
    const option = by(by('text').getAttribute('aria-activedescendant'));
    return [option.querySelector('span').textContent, option.querySelector('small').textContent, by('go').ariaLabel];
  });
  const enter = () => p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('#palette li span')].filter((s) => s.textContent === 'What’s on my screen?').length), 1);
  await p.type('/open the run dialog');
  assert.deepEqual(await selected(), ['Open the Run dialog', 'Review draft', 'Review draft']);
  assert.deepEqual(await p.evaluate(() => [by('go').dataset.action, by('tips').children[1].innerText]), ['draft', 'Enter review draft']);
  await readable(p);
  await enter();
  assert.deepEqual(await p.evaluate(() => [actions, document.activeElement.id, by('text').value]), [[], 'text', 'Open the Run dialog']);
  assert.equal(await p.evaluate(() => by('go').dataset.action), 'send');
  await enter();
  // A suggestion is never promoted to a freshly typed, privileged command.
  assert.deepEqual(await p.evaluate(() => actions), [['island:submit', 'Open the Run dialog']]);
  await p.type('/draw a flowchart');
  assert.deepEqual(await selected(), ['Draw a flowchart', 'Add your words', 'Add your words']);
  await enter();
  assert.equal(await p.evaluate(() => by('text').value), 'Draw a flowchart of ');
  await p.keyboard.press('Escape');
  await p.type('/summarize');
  assert.deepEqual(await selected(), ['Summarize this page', 'Run now', 'Run now']);
  await enter();
  await p.type('/cost coach');
  assert.deepEqual((await selected()).map((s) => s.replace(' coach', '')), ['Cost', 'Open page', 'Open page']);
  assert.equal(await p.evaluate(() => by('go').dataset.action), 'page');
  await enter();
  assert.deepEqual(await p.evaluate(() => actions.slice(1)), [['island:submit', 'Summarize this page'], ['island:keys', null], ['island:home', 'coach']]);
});

test('typing, keyboard focus and explicit consent survive updates and forced-colour resizing', async (t) => {
  const p = await open(t, 920, 760, 200);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
  await p.waitFor(() => matchMedia('(forced-colors: active)').matches);
  await p.evaluate(() => tell('mode', { ...mode, typing: true }));
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => by('text').getAttribute('aria-activedescendant')), 'line1');
  await p.evaluate(() => tell('mode', { ...mode, typing: true, muted: true }));
  assert.equal(await p.evaluate(() => by('text').getAttribute('aria-activedescendant')), 'line1');
  await p.type('yes');
  await p.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    tell('state', { state: 'asking' });
    tell('approval', { id: 8, question: 'Permanently delete the 14 files?' });
  });
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => [actions, by('hint').innerText, by('text').ariaInvalid, by('text').selectionEnd]), [[], 'Retype yes or no', 'true', 3]);
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'go');
  await p.evaluate(() => tell('call', { on: true, left: 4, usd: 1.04 }));
  for (const width of [368, 920]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 760, deviceScaleFactor: 1, mobile: false });
    await p.waitFor(() => by('island').classList.contains('wrap-tools') === (innerWidth === 368));
    await reachable(p, 'stop', 'no', 'yes', 'go', 'mic');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.id, by('text').value, actions]), ['go', 'yes', []]);
  }
  await p.evaluate(() => { tell('state', { state: 'off' }); tell('state', { state: 'ready' }); tell('mode', { ...mode, typing: true }); });
  assert.deepEqual(await p.evaluate(() => [by('text').ariaLabel, by('text').ariaInvalid, by('text').hasAttribute('aria-describedby')]), ['Message Bob', null, false]);
});

test('at 200% an answer, jobs and the composer stay usable together', async (t) => {
  const p = await open(t, 320, 480, 200);
  await p.evaluate(() => {
    tell('jobs', { items: [
      { id: 1, state: 'background', phase: 'attention', title: 'Send the agenda' },
      { id: 2, state: 'background', title: 'Read my notes' },
    ] });
    tell('hover', true);
    tell('caption', { kind: 'done', text: 'Here is your updated summary. '.repeat(16), acts: [{ label: 'Show in folder', send: 'island:show' }] });
  });
  await p.waitFor(() => by('foot').checkVisibility());
  for (const typing of [false, true]) {
    await p.evaluate((typing) => tell('mode', { ...mode, typing }), typing);
    await settle(p);
    assert.deepEqual(await p.evaluate(() => ['jobList', 'caption'].filter((id) => {
      const el = by(id);
      return el.clientHeight < 80 || el.scrollWidth > el.clientWidth + 1 || el.scrollHeight <= el.clientHeight;
    })), []);
    assert.equal(await p.evaluate(() => by('jobList').querySelector('.attention em').getBoundingClientRect().bottom <= by('jobList').getBoundingClientRect().bottom), true);
    if (typing) {
      await reachable(p, 'text', 'go');
      assert.equal(await p.evaluate(() => document.activeElement.id), 'text');
    }
  }
});

test('listening, waiting and a confirmed stop are distinct, with no stray success mark or leaked local answer', async (t) => {
  const p = await open(t);
  const status = () => p.evaluate(() => [by('over').textContent, by('line').textContent]);
  assert.deepEqual(await status(), ['Cheapest today', 'I’m listening']);
  await p.evaluate(() => { tell('hearing', true); tell('transcript', { text: 'Open my notes' }); });
  assert.deepEqual(await status(), ['Listening', 'Open my notes']);
  await p.evaluate(() => tell('hearing', false));
  assert.deepEqual(await status(), ['You said', 'Open my notes']);
  await p.evaluate(() => {
    tell('mode', { ...mode, muted: true });
    tell('transcript', { text: 'A delayed result' });
    tell('mode', mode);
  });
  assert.deepEqual(await status(), ['Cheapest today', 'I’m listening']);
  await p.evaluate(() => {
    tell('asked', 'Open my notes');
    tell('state', { state: 'acting', detail: 'Opening Notes' });
    tell('caption', { kind: 'done', text: 'Stopped.', voice: '' });
    tell('state', { state: 'ready' });
  });
  assert.deepEqual(await status(), ['Open my notes', 'Stopped']);
  assert.deepEqual(await p.evaluate(() => [by('island').classList.contains('stopped'), by('success').hidden, by('island').classList.contains('open')]), [true, true, false]);
  await p.evaluate(() => tell('caption', { kind: 'ask', text: 'Which notebook?' }));
  assert.deepEqual(await status(), ['Open my notes', 'Your turn']);
  await p.evaluate(() => tell('deaf', 'No microphone'));
  assert.equal((await status())[1], 'Type a reply');
  await p.evaluate(() => {
    tell('caption', { kind: 'done', local: true, text: 'Private receipt $18.91' });
    tell('caption', { kind: 'clear' });
  });
  assert.equal((await status())[1], 'No microphone');
  assert.equal(await p.evaluate(() => JSON.stringify(reports).includes('$18.91')), false);
  await p.evaluate(() => tell('mode', { ...mode, voice: false }));
  assert.equal((await status())[1], 'Mic off');
  await p.evaluate(() => { tell('deaf', ''); tell('mode', mode); tell('caption', { kind: 'done', text: 'Saved.', success: true }); });
  assert.equal(await p.evaluate(() => by('success').hidden), false);
});

for (const [width, height, size, theme] of [[620, 560, 100, 'dark'], [486, 540, 150, 'light'], [720, 760, 200, 'light'], [368, 560, 200, 'high'], [320, 480, 200, 'dark']]) {
  test('Stop, the job list and a long decision at ' + size + '% in ' + width + 'px ' + theme, async (t) => {
    const p = await open(t, width, height, size, theme);
    await p.evaluate(() => {
      tell('state', { state: 'off' });
      tell('ears', 'on');
      tell('tasks:count', 99);
      tell('hover', true);
    });
    await p.waitFor(() => by('island').classList.contains('near'));
    assert.deepEqual(await p.evaluate(() => ['line', 'over', 'combo'].filter((id) => by(id).scrollWidth > by(id).clientWidth + 1)), []);
    assert.match(await p.evaluate(() => by('over').innerText), /Cheapest (way )?today/);
    await p.evaluate(() => {
      tell('pages', ['coach', 'review', 'evidence', 'camera', 'crew']);
      tell('state', { state: 'ready' });
    });
    await reachable(p, 'all', 'costCoach');
    await readable(p, theme === 'high' ? 7 : 4.5);
    await p.evaluate(() => by('costCoach').click());
    assert.deepEqual(await p.evaluate(() => actions), [['island:home', 'coach']]);
    await p.evaluate(() => {
      tell('hover', false);
      tell('mode', { ...mode, muted: true });
      tell('call', { on: true, left: 3, usd: 1.17 });
      tell('asked', 'Sort the travel receipts');
      tell('state', { state: 'acting', detail: 'Reading receipt 4' });
      tell('plan', { at: 2, steps: ['Find receipts', 'Read amounts', 'Save the summary'] });
      tell('jobs', { items: [
        { id: 1, state: 'running', title: 'Sort receipts' },
        { id: 2, state: 'background', phase: 'resume', title: 'Compare three laptops' },
        { id: 3, state: 'background', phase: 'attention', title: 'Send the agenda' },
        { id: 4, state: 'background', title: 'Check the prices' },
        { id: 5, state: 'waiting', title: 'Order printer paper' },
      ] });
    });
    await p.waitFor(() => by('more').checkVisibility());
    await reachable(p, 'more', 'stop', 'mic');
    await readable(p, theme === 'high' ? 7 : 4.5);
    assert.deepEqual(await p.evaluate(() => [by('line').clientWidth > 80, by('callSum').innerText, by('jobList').clientHeight > 60, by('jobList').scrollWidth <= by('jobList').clientWidth + 1]), [true, '3 min left', true, true]);
    await p.evaluate(() => {
      by('stop').click();
      tell('state', { state: 'asking' });
      tell('approval', { id: 2, local: true, question: 'Permanently delete the 14 files in “C:\\Projects\\' + 'Old versions\\'.repeat(100) + '2019”?' });
    });
    await reachable(p, 'stop', 'no', 'yes');
    assert.equal(await p.evaluate(() => by('about').querySelector('.fact span').textContent), 'C:\\Projects\\' + 'Old versions\\'.repeat(100) + '2019');
    await readable(p, theme === 'high' ? 7 : 4.5);
    assert.deepEqual(await p.evaluate(() => {
      const no = by('no').getBoundingClientRect(), yes = by('yes').getBoundingClientRect();
      return [by('hint').hidden, by('yesWord').innerText, no.right <= yes.left || no.bottom <= yes.top, by('approvalText').clientHeight > 75, by('approvalText').tabIndex, by('costCoach').hidden];
    }), [true, 'Delete 14 files', true, true, 0, true]);
    assert.equal(await p.evaluate(() => JSON.stringify(reports).includes('2019')), false);
    await p.evaluate(() => {
      tell('mode', { ...mode, muted: true, typing: true });
      tell('mode', { ...mode, typing: true });
    });
    assert.equal(await p.evaluate(() => document.activeElement.id), 'no');
    await reachable(p, 'stop', 'no', 'yes', 'text', 'go');
    await p.evaluate(() => by('approvalText').focus());
    await p.keyboard.press('ArrowDown');
    await p.waitFor(() => by('approvalText').scrollTop > 0);
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'no');
    await p.keyboard.press('Escape');
    await p.type('Keep my draft');
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.id, by('text').ariaInvalid, by('text').value]), ['text', 'true', 'Keep my draft']);
    await p.evaluate(() => {
      tell('approval', null);
      tell('plan', null);
      tell('jobs', { items: [] });
      tell('call', null);
      tell('tasks:count', 0);
      tell('state', { state: 'ready' });
    });
    assert.deepEqual(await p.evaluate(() => [document.activeElement.id, by('text').ariaInvalid, by('text').value, actions]), ['text', null, 'Keep my draft', [['island:home', 'coach'], ['island:stop', null]]]);
    await p.evaluate(() => {
      tell('mode', mode);
      tell('state', { state: 'asking' });
      tell('approval', { id: 3, question: 'You’ve spent $2.04 this session. Keep going?' });
    });
    await reachable(p, 'stop', 'no', 'yes');
    assert.deepEqual(await p.evaluate(() => [by('risk').innerText, by('yesWord').innerText, by('approval').dataset.risk]), ['You’ve reached your limit', 'Keep going', 'money']);
    await readable(p, theme === 'high' ? 7 : 4.5);
  });
}

test('“was that for me?” is a quiet line with a Yes and a No, and takes nothing away that is being read', async (t) => {
  const p = await open(t), ask = { kind: 'say', maybe: true, voice: '', text: '“Can you make it a bit bigger”: was that for me?', acts: [{ label: 'Yes', send: 'island:maybe', data: true }, { label: 'No', send: 'island:maybe', data: false }] };
  const show = (c) => p.evaluate((x) => tell('caption', x), c), press = (label) => p.evaluate((l) => [...document.querySelectorAll('#acts button, #notes button')].find((b) => b.textContent === l && !b.closest('[hidden]')).click(), label);
  await show(ask);
  await readable(p);
  if (process.env.BOB_SHOT) require('node:fs').writeFileSync(process.env.BOB_SHOT, await p.screenshot());
  await press('No');
  await show(ask);
  await press('Yes');
  assert.deepEqual(await p.evaluate(() => actions), [['island:maybe', false], ['island:maybe', true]]);
  await show(ask);
  await show({ kind: 'clear', maybe: true });
  await settle(p);
  assert.equal(await p.evaluate(() => by('island').classList.contains('open')), false);
  await show({ kind: 'done', text: 'Your train leaves at nine from platform four.' });
  await show(ask);
  assert.match(await p.evaluate(() => by('notes').innerText), /was that for me/);
  await show({ kind: 'clear', maybe: true });
  assert.deepEqual(await p.evaluate(() => [by('notes').innerText.trim(), by('caption').textContent, by('caption').hidden]), ['', 'Your train leaves at nine from platform four.', false]);
});
