'use strict';
// The browser extension on a real Windows, from inside Bob: the compiled relay, its registration in Windows, the installed
// Chrome and Edge with the extension loaded, and the pretend pages of link-world.js worked through in both. Then an update:
// the browser still runs the extension from before while Bob is a new one. Only for a test machine, as it registers the link.
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'test-output'), ROOT = path.join(__dirname, '..');
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

module.exports = async ({ app }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 450000);
  try {
    process.env.BENCH_THINKS ||= '300';
    const real = require('./real-browser'), { runReal, sum } = require('./link-bench'), { TASKS, FRESH } = require('./link-world');
    const browsers = ['chrome', 'edge'].filter((b) => real.program(b));
    check('there is a browser to test with', browsers.length, browsers.join(' and '));
    // Once for both, before they run side by side.
    require('../browser-extension/build').build(path.join(ROOT, 'dist/browser-63'));
    require('../browser-host/build').build(path.join(ROOT, 'dist/browser-host-63'));
    await Promise.all(browsers.map(async (browser) => {
      // Chrome with a window, Edge without: two windows would lie over one another, and a covered one draws nothing.
      const done = await runReal(ROOT, '', [...TASKS, ...FRESH], { browsers: 1, browser, headless: browser !== 'chrome' });
      const bad = done.filter((d) => !d.ok);
      fs.writeFileSync(path.join(OUT, `extension-${browser}.json`), JSON.stringify(done, null, 1));
      for (const d of bad) console.log(`      ${browser}: ${d.name}: ${d.why}`);
      // "card" in the name of a box is refused by the rule for card numbers, on purpose.
      check(`${browser}: the pretend pages through the real extension`, bad.every((d) => d.name === 'board with cards'),
        `${done.length - bad.length} of ${done.length}, ${sum(done, 'turns')} replies, ${sum(done, 'tokens')} tokens, ${(sum(done, 'ms') / 1000).toFixed(0)} s`);
    }));

    for (const browser of browsers) {
      const b = await real.start({ browser });
      try {
        const registered = b.setup.inspect(browser);
        check(`${browser}: the link stands in Windows and is Bob’s own`, registered.link === 'ours', registered.link);
        check(`${browser}: the version that runs is told`, b.host.detail(browser).running === require('../browser-extension/build').manifest('chromium').version, b.host.detail(browser).running);
        await b.allow();
        await b.reload();
        // For a moment the connection from before still counts, so what tells is an answer and not the state.
        const grants = await real.until(() => b.host.request(browser, { op: 'grants' }).catch(() => null), 'it answers again after Reload');
        check(`${browser}: after Reload every site is still allowed`, JSON.stringify(grants).includes('always'));
      } finally { await b.stop(); }
      check(`${browser}: taken out, nothing of it is left in Windows`, b.setup.inspect(browser).link === 'none', b.setup.inspect(browser).link);
    }
  } catch (e) {
    check('it ran to the end', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
