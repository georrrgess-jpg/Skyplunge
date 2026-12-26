'use strict';
// Run with node --test test/crew-preview-ui.js. Synthetic jobs, local files,
// no webcam, desktop capture, live service or real app window.
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

function preload(ease) {
  const heard = {};
  const jobs = ['draft', 'report'].map((id) => ({
    id, title: id, kind: 'hands', state: 'working', usd: 0, can: {}, steps: [], after: [],
  }));
  window.watch = [];
  window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
  window.bobApi = {
    ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send() {},
    async invoke(channel, { page, name, data } = {}) {
      if (channel === 'settings:get') return { look: 'dark', motion: 'less', accent: 'blue' };
      if (page === 'home' && name === 'start') return { page: 'crew', pages: ['crew', 'play'], state: { state: 'ready' } };
      if (page === 'home' && name === 'there') window.ready = true;
      if (page === 'crew' && name === 'state') return { ok: true, value: { jobs, past: [], lanes: 2, going: 2, active: true, saved: 0 } };
      if (page === 'crew' && name === 'look') window.watch.push(data);
      return { ok: true, value: {} };
    },
  };
}

test('Workshop clears both previews and retires its watch immediately on navigation', async () => {
  const browser = launch();
  try {
    const p = await browser.page();
    await p.open('home', 1160, 820, preload, easeOf({ motion: 'less' }, {}));
    await p.waitFor(() => window.watch.includes('draft'));
    await p.evaluate(() => {
      const example = document.createElement('canvas').toDataURL('image/png');
      window.framesForJobs = (src) => ['draft', 'report'].forEach((id) => tell('home:event', { page: 'crew', data: { shot: { id, src } } }));
      framesForJobs(example);
    });
    await p.waitFor(() => document.querySelector('.cw-shot[src]') && document.querySelector('.cw-view img[src]'));
    await p.evaluate(() => framesForJobs(''));
    await p.waitFor(() => !document.querySelector('.cw-shot[src], .cw-view img[src]'));
    await p.evaluate(() => tell('home:go', 'play'));
    await p.waitFor(() => document.body.dataset.page === 'play' && window.watch.at(-1) === null);
    assert.deepEqual(p.errors, []);
  } finally { await browser.close(); }
});
