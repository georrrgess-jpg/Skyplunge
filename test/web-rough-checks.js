'use strict';
// The jobs of ./rough-web.js as checks: each is done, without agreeing to anything, and with no more replies of the model
// than a page that has nothing in its way takes. Run by web-harness.js.
const { sensible, JOBS } = require('./rough-web');

module.exports = ({ check, assert, web, browser, Helper }) => {
  /** @returns what came of it and what the model was told, one text for each reply */
  async function work(ask, words = 'When and how?') {
    const told = [], helper = new Helper({ browser, ask: (b) => (told.push(b.input.at(-1).content.map((c) => c.text || '').join('\n')), ask(b)) });
    try {
      const r = await helper.run(words);
      return { ...r, told, cookies: (await browser.session.cookies.get({})).map((c) => `${c.name}=${c.value}`).join(';') };
    } finally {
      helper.close();
      await browser.session.clearStorageData();
    }
  }

  for (const [name, plan, more] of JOBS) {
    check(`on a bad day: ${name}`, async () => {
      const ask = sensible({ ...plan, ways: plan.ways.map((w) => web.origin + w) }), began = Date.now(), r = await work(ask);
      assert.match(r.spoken, plan.goal);
      if (more) assert.ok(more(r, { cookies: r.cookies, sent: web.sent }), JSON.stringify([r.sources, r.result, r.cookies, web.sent]));
      assert.ok(ask.turns <= 1 + plan.ways.length, `${ask.turns} replies`);
      assert.ok(Date.now() - began < 14000, `${Date.now() - began} ms`);
    });
  }

  check('a window that the job is about is left alone', async () => {
    const r = await work(sensible({ goal: /Join our newsletter/, ways: [`${web.origin}/letter`] }), 'Sign me up for their newsletter');
    assert.match(r.told.join('\n'), /Get 10% off/);
  });

  check('a search without a hit is told, and one with hits is not', async () => {
    let n = 0;
    const r = await work(async () => [`go ${web.origin}/none?q=zzz`, `go ${web.origin}/none?q=drill`, 'done Three drills.'][n++], 'Find drills');
    assert.match(r.told[1], /The search found nothing/);
    assert.doesNotMatch(r.told[2], /The search found nothing/);
  });

  check('a page that is not there says so', async () => {
    let n = 0;
    const r = await work(async () => [`go ${web.origin}/gone`, 'done It is gone.'][n++]);
    assert.match(r.told[1], /There is no such page/);
    assert.equal(r.sources.length, 0);
  });
};
