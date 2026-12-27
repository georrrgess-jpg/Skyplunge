'use strict';
// Synthetic events in the offline renderer harness. No real key, account, voice or clipboard.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { settle } = require('./access-checks');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser?.close());

function preload({ settings, ease }) {
  const heard = {}, pages = ['start', 'play', 'crew'];
  window.sent = [];
  window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
  window.mode = (typing) => tell('mode', { typing, voice: true, muted: false });
  window.configure = (hasKey) => tell('settings', { ...settings, hasKey });
  window.startEvent = (data) => tell('home:event', { page: 'start', data });
  window.box = () => document.querySelector('.ask input, #text');
  window.reset = () => tell('account-changed');
  window.oldVisible = () => /oldcase/i.test(document.body.innerHTML) ||
    Array.from(document.querySelectorAll('input,textarea')).some((el) => /oldcase/i.test(el.value));
  window.view = {
    pages, state: 'ready', hints: [], tasks: [], events: [], jobs: [], needs: [], ideas: [],
    spent: { session: 0.1, month: 0.1 }, week: Array.from({ length: 7 }, (_, i) => ({ day: '2026-10-1' + i, jobs: 0, usd: 0 })),
  };
  window.bobApi = {
    ease, on: (channel, fn) => (heard[channel] ||= []).push(fn),
    send(channel, data) {
      if (channel === 'island:ready') window.ready = true;
      sent.push([channel, data]);
    },
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw new Error(channel);
      const { page, name, data } = req, key = page + '.' + name;
      sent.push([key, data]);
      if (key === 'home.start') return { page: 'start', pages, state: { state: 'ready' }, now: null };
      if (key === 'home.there') window.ready = true;
      const responses = {
        'home.there': null, 'start.view': view, 'start.run': { taken: true, stays: true }, 'start.due': 0,
        'play.view': { active: false, accent: settings.accent }, 'crew.answer': null,
      };
      if (!Object.hasOwn(responses, key) && name !== 'leave') throw new Error(key);
      const value = structuredClone(responses[key]);
      if (window.hold === key) {
        window.hold = '';
        return new Promise((resolve) => {
          window.release = (ok = true) => resolve(ok ? { ok, value } : { ok, message: 'oldcase failed' });
        });
      }
      return { ok: true, value };
    },
  };
}

async function open(t, page, hasKey = true) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look: 'dark', motion: 'less', accent: '#FFB020', hasKey, onboarded: true };
  await p.open(page, page === 'home' ? 1100 : 620, 760, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  if (page === 'island') {
    await p.evaluate((key) => { configure(key); tell('state', { state: 'ready' }); mode(true); }, hasKey);
    await p.waitFor(() => document.activeElement === box());
  } else await p.waitFor(() => !!box());
  await p.evaluate(() => box().focus());
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

async function submit(p, words) {
  await p.type(words);
  await p.keyboard.press('Enter');
  await p.waitFor(() => !box().value);
}

for (const page of ['island', 'home']) {
  test(page + ' never brings a private draft forward through first key setup', async (t) => {
    const p = await open(t, page, false);
    await p.type('access_token=oldcase-synthetic-only');
    await p.evaluate(() => configure(true));
    assert.equal(await p.evaluate(() => box().value), '');
    await p.keyboard.press('ArrowUp');
    assert.equal(await p.evaluate(() => {
      document.execCommand('undo');
      return oldVisible();
    }), false);
  });

  test(page + ' keeps an ordinary first setup draft, then erases sent and unsent words when the key changes', async (t) => {
    const p = await open(t, page, false);
    await p.type('oldcase note');
    await p.evaluate(() => configure(true));
    assert.equal(await p.evaluate(() => box().value), 'oldcase note');
    await p.keyboard.press('Enter');
    await p.waitFor(() => !box().value);
    await p.keyboard.press('ArrowUp');
    assert.equal(await p.evaluate(() => box().value), 'oldcase note');
    await p.keyboard.press('ArrowDown');
    await p.type('API key: oldcase-synthetic-only');
    await p.evaluate((page) => {
      if (page === 'island') { mode(false); tell('state', { state: 'off' }); }
      configure(false);
      reset();
      configure(true);
      if (page === 'island') { tell('state', { state: 'ready' }); mode(true); }
    }, page);
    await p.waitFor(() => !!box());
    await p.evaluate(() => box().focus());
    assert.equal(await p.evaluate(() => box().value), '');
    await p.keyboard.press('ArrowUp');
    assert.equal(await p.evaluate(() => box().value), '');
    assert.equal(await p.evaluate(() => {
      document.execCommand('undo');
      return oldVisible();
    }), false);
    await submit(p, 'Make a fresh note');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('ArrowUp');
    assert.equal(await p.evaluate(() => box().value), 'Make a fresh note');
  });
}

test('an emptied bar also forgets the native Undo and Redo stack across account replacement', async (t) => {
  const p = await open(t, 'island');
  await p.type('oldcase deleted draft');
  await p.evaluate(() => { box().select(); document.execCommand('delete'); });
  assert.equal(await p.evaluate(() => box().value), '');
  assert.equal(await p.evaluate(() => {
    reset();
    box().focus();
    document.execCommand('undo');
    return box().value;
  }), '');
  await p.type('oldcase unsent draft');
  await p.evaluate(() => document.execCommand('undo'));
  assert.equal(await p.evaluate(() => box().value), '');
  assert.equal(await p.evaluate(() => {
    reset();
    box().focus();
    document.execCommand('redo');
    return box().value;
  }), '');
});

test('island retires old actions, answer history, pending approvals, plan, jobs and screen reader queues', async (t) => {
  const p = await open(t, 'island');
  const previous = await p.evaluate(() => {
    tell('ideas', ['oldcase suggestion']);
    tell('asked', 'oldcase prompt');
    tell('caption', { kind: 'done', text: 'oldcase reply',
      acts: [{ label: 'oldcase action', send: 'island:home', data: 'crew#oldcase' }] });
    window.stale = document.querySelector('#acts button.main');
    tell('caption', { kind: 'say', text: 'oldcase notice' });
    tell('plan', { at: 1, steps: ['oldcase step'] });
    tell('jobs', { items: [{ id: 'oldcase', title: 'oldcase job', detail: 'oldcase detail', state: 'waiting' }] });
    window.oldJob = document.querySelector('#jobList .title');
    tell('approval', { id: 'oldcase', question: 'Delete oldcase sample?' });
    return [!!stale, !!oldJob, document.getElementById('question').textContent];
  });
  assert.deepEqual(previous, [true, true, 'Delete oldcase sample?']);
  await p.evaluate(() => {
    reset();
    window.flashes = [];
    new MutationObserver(() => {
      if (oldVisible()) flashes.push(document.querySelector('.only-read')?.textContent);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    stale.click();
    oldJob.click();
    document.getElementById('last').click();
    tell('caption', { kind: 'keep' });
  });
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => {
    const { line, ...rest } = sent.filter(([name]) => name === 'island:shows').at(-1)[1];
    return [
      oldVisible(), box().getAttribute('aria-label'), box().getAttribute('aria-describedby'),
      !!document.querySelector('#acts button,#jobList li,#notes li'),
      sent.filter(([name]) => ['island:answer', 'island:home', 'island:submit'].includes(name)),
      /oldcase/i.test(line), rest,
    ];
  }), [false, 'Message Bob', null, false, [], false,
    { jobs: [], answer: '', plan: [], at: 0, question: '', notes: [], under: '' }]);
  await p.evaluate(() => tell('caption', { kind: 'done', text: 'Fresh reply' }));
  await p.waitFor(() => [...document.querySelectorAll('.only-read')].some((el) => el.textContent.includes('Fresh reply')));
  assert.deepEqual(await p.evaluate(() => flashes), []);
});

test('Start retires the current answer and ignores an acknowledgement or action from an earlier account', async (t) => {
  const p = await open(t, 'home');
  await p.evaluate(() => {
    view.needs = [{ id: 'oldcase', title: 'Approve oldcase?', sub: 'oldcase warning', icon: 'bell',
      acts: [{ label: 'Approve', call: ['crew', 'answer', true] }] }];
    startEvent({});
    window.hold = 'start.run';
  });
  await p.waitFor(() => !!document.querySelector('.needs button'));
  await p.type('oldcase request');
  await p.keyboard.press('Enter');
  await p.waitFor(() => !!window.release);
  await p.evaluate(() => {
    window.stale = document.querySelector('.needs button');
    startEvent({ answer: { asked: 'oldcase request', text: 'oldcase reply' } });
    tell('home:event', { page: 'home', data: { now: { title: 'oldcase work', since: Date.now(), usd: 0,
      others: [{ id: 'oldcase', state: 'waiting', title: 'oldcase job' }] } } });
    window.staleJob = document.querySelector('.present .job-link');
  });
  assert.equal(await p.evaluate(() => document.querySelector('.reply p').textContent), 'oldcase reply');
  assert.deepEqual(await p.evaluate(() => {
    const prev = box();
    view.needs = [];
    reset();
    stale.click();
    staleJob.click();
    return [prev.isConnected, prev.value, oldVisible()];
  }), [false, '', false]);
  await p.waitFor(() => !!box());
  await p.evaluate(() => { release(); box().focus(); });
  await settle(p);
  await p.keyboard.press('ArrowUp');
  assert.deepEqual(await p.evaluate(() => [oldVisible(), box().value, sent.filter(([name]) => name.startsWith('crew.'))]), [false, '', []]);
});

test('Start clears drafts and capability searches in Back history without navigating away from another tool', async (t) => {
  const p = await open(t, 'home');
  await submit(p, 'oldcase sent');
  await p.type('oldcase draft');
  await p.evaluate(() => document.querySelector('.capabilities input').focus());
  await p.type('oldcase search');
  await p.evaluate(() => tell('home:go', 'play'));
  await p.waitFor(() => !!document.querySelector('.play-home'));
  await p.evaluate(() => reset());
  await settle(p);
  assert.equal(await p.evaluate(() => !!document.querySelector('.play-home')), true);
  await p.evaluate(() => document.querySelector('#strip button').click());
  await p.waitFor(() => !!box());
  await p.evaluate(() => box().focus());
  await p.keyboard.press('ArrowUp');
  assert.deepEqual(await p.evaluate(() => [oldVisible(), box().value, document.querySelector('.capabilities input').value]), [false, '', '']);
  await p.type('Fresh draft');
  await p.evaluate(() => tell('home:go', 'play'));
  await p.waitFor(() => !!document.querySelector('.play-home'));
  await p.evaluate(() => document.querySelector('#strip button').click());
  await p.waitFor(() => !!box());
  assert.equal(await p.evaluate(() => box().value), 'Fresh draft');
});

test('Start supersedes an in-flight view and its queued events when accounts change', async (t) => {
  const p = await open(t, 'home');
  await p.evaluate(() => tell('home:go', 'play'));
  await p.waitFor(() => !!document.querySelector('.play-home'));
  await p.evaluate(() => {
    view.typed = 'oldcase queued draft';
    window.hold = 'start.view';
    document.querySelector('#strip button').click();
  });
  await p.waitFor(() => !!window.release);
  await p.evaluate(() => {
    startEvent({ answer: { asked: 'oldcase queued', text: 'oldcase queued answer' } });
    view.typed = '';
    reset();
  });
  await p.waitFor(() => !!box());
  await p.evaluate(() => { box().focus(); release(); });
  await p.type('Fresh account');
  await settle(p);
  assert.deepEqual(await p.evaluate(() => [oldVisible(), box().value, document.activeElement === box()]), [false, 'Fresh account', true]);
});
