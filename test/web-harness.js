'use strict';
// Runs in Electron, started by web-pages.test.js: the real background browser
// and the real helper on pages of web-world.js, with a scripted model.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { start, scripted } = require('./web-world');
const rough = require('./rough-web');

const out = process.env.WEB_OUT, only = process.env.WEB_ONLY || '';
app.setPath('userData', path.join(out, 'user'));
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const { Browser } = require('../src/main/web/browser');
  const { Helper } = require('../src/main/web/helper');
  const web = await start(), bad = await rough.start();
  const answers = { download: true }, questions = [], saved = [], checks = [];
  const browser = new Browser({ ask: async (q) => (questions.push(q), answers.download), downloads: () => path.join(out, 'downloads'), allow: [...web.allow, ...bad.allow], workArea: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), onSaved: (s) => saved.push(s) });
  fs.mkdirSync(path.join(out, 'downloads'), { recursive: true });
  const at = (p) => web.origin + p;
  /** One job. @returns what came of it, with the requests that were made */
  async function job(text, replies, options = {}) {
    const bodies = [], steps = [];
    const helper = new Helper({ browser, ask: scripted(replies, bodies), accounts: () => options.accounts || [], limits: options.limits, on: { step: (s) => steps.push(s), user: options.user, account: options.account } });
    try {
      const result = await helper.run(text, options.signal);
      return { ...result, bodies, steps, helper, last: (n = -1) => bodies.at(n).input.at(-1).content.map((c) => c.text || '').join('\n') };
    } finally {
      if (!options.keep) helper.close();
    }
  }
  require('./web-checks')({ check: (name, fn) => checks.push({ name, fn }), assert, web, browser, job, at, answers, questions, saved, out });
  require('./web-rough-checks')({ check: (name, fn) => checks.push({ name, fn }), assert, web: bad, browser, Helper });
  for (const { name, fn } of checks.filter((c) => c.name.includes(only))) {
    const began = Date.now();
    let problem = '', timer;
    const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error('took too long')), 30000)));
    try {
      await Promise.race([fn(), late]);
    } catch (e) {
      problem = String(e.stack || e).slice(0, 3000);
    }
    clearTimeout(timer);
    console.log(`CHECK ${JSON.stringify({ name, problem, ms: Date.now() - began })}`);
  }
  browser.close();
  web.close();
  bad.close();
  app.exit(0);
});
