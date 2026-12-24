'use strict';
// Tasks that come every hour and wait for something: the model is only paid when there is something new.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { TaskList } = require('../src/main/tasks/list');
const { Runner } = require('../src/main/tasks/runner');
const { News, waits, words, factsIn } = require('../src/main/tasks/news');

const HOUR = 3600e3, BIKE = 'https://shop.example.com/bike';
const every = { type: 'every', ms: HOUR, from: 1 };
let visits = 1;
const page = (price, extra = '') => {
  visits++;
  return `<html><head><title>x</title></head><body><script>var visit=${visits}</script><p>${'A sturdy road bike with twelve gears. '.repeat(8)}</p><b>$${price}</b><i>Updated ${visits + 1} minutes ago, 10:${10 + visits}</i>${extra}</body></html>`;
};

function set(t, { html = page(499), mails = null } = {}) {
  const r = rig(t), list = new TaskList('/nowhere/tasks.json');
  list.save = () => {};
  const b = { ...r, list, html, box: mails, fetched: [], said: [], later: 0 };
  b.news = new News({
    now: () => Date.now() + b.later, safe: (u) => u,
    fetch: async (u) => (b.fetched.push(u), { ok: b.html !== null, headers: new Map([['content-type', 'text/html']]), text: async () => b.html }),
    mail: () => b.box && { list: async () => ({ mails: b.box.map((key) => ({ key })), failed: b.broken ? ['no'] : [] }) },
  });
  b.runner = new Runner({
    list, agent: r.agent, talk: r.talk, settings: r.agent.settings, news: b.news, presence: () => 'here',
    wake: async () => r.talk.start({ voice: false }), rest() {}, tell: (x) => b.said.push(x), notify() {}, chime() {},
    ANNOUNCE_MS: 20, ANSWER_MS: 150, LINGER_MS: 20, LOOK_MS: 4,
  });
  b.run = async (task, text) => {
    if (text) b.script.push({ text });
    b.runner.run(task.id, {});
    for (let i = 0; i < 800 && (b.runner.current || b.runner.queue.length); i++) await sleep(5);
    return b.requests.length;
  };
  return b;
}
const LOOKED = `open ${BIKE}\ndone It is still $499.\n`;

test('a page that says the same is not shown to the model again, and one that says something else is', async (t) => {
  const b = set(t);
  await b.talk.start();
  const task = b.list.add({ title: 'Bike', prompt: 'check the bike in the shop and tell me if the price changes', when: every });
  assert.equal(await b.run(task, LOOKED), 1);
  assert.equal(b.fetched.length, 0);
  b.html = page(499);
  assert.equal(await b.run(task, LOOKED), 2, 'what the page said while he was at it is not known the first time');
  const told = b.said.length;
  for (let i = 0; i < 3; i++) {
    b.html = page(499);
    assert.equal(await b.run(task), 2);
  }
  assert.equal(b.said.length, told, 'and nobody is told about it');
  assert.deepEqual([task.last.how, task.last.text, task.last.usd], ['done', 'It is still $499.', 0]);
  b.html = page(449);
  assert.equal(await b.run(task, `open ${BIKE}\ndone It is $449 now.\n`), 3);
  b.html = page(449, '<p>Sold out</p>');
  assert.equal(await b.run(task, `open ${BIKE}\ndone It is $449, but sold out.\n`), 4);
  assert.equal(await b.run(task), 4);
  b.later = 24 * HOUR;
  assert.equal(await b.run(task, `open ${BIKE}\ndone It is $449.\n`), 5, 'once a day he looks himself');
});

test('whenever the free look cannot tell, he does it as usual', async (t) => {
  const cases = [
    [null, LOOKED],
    ['<html><body><div id="app"></div></body></html>', LOOKED],
    [page(499), `open ${BIKE}\ndone Nothing new.\n`],
    [page(499), `open ${BIKE}\nopen https://other.example.com\ndone It is still $499.\n`],
  ];
  for (const [html, answer] of cases) {
    const b = set(t, { html });
    await b.talk.start();
    const task = b.list.add({ title: 'Bike', prompt: 'check the bike in the shop and tell me if the price drops', when: every });
    for (let i = 1; i <= 4; i++) assert.equal(await b.run(task, answer), i);
  }
});

test('for new mail the unread ones are compared, and what comes in while he is at work is not lost', async (t) => {
  const b = set(t, { mails: ['a 1', 'a 2'] });
  await b.talk.start();
  const task = b.list.add({ title: 'Mail', prompt: 'let me know when there is a new mail that looks urgent', when: every });
  b.script.push({ text: 'done Nothing urgent.\n' });
  const going = b.run(task);
  await sleep(30);
  b.box = ['a 3', 'a 1', 'a 2'];
  assert.equal(await going, 1);
  assert.equal(await b.run(task, 'done One of them is urgent.\n'), 2);
  assert.equal(await b.run(task), 2);
  b.box = ['a 3'];
  assert.equal(await b.run(task), 2, 'some were read');
  b.broken = true;
  assert.equal(await b.run(task, 'done Nothing.\n'), 3, 'an account that does not answer may have something');
});

test('only for what waits for something and comes often', () => {
  const is = (prompt, when = every) => waits({ prompt, when });
  for (const p of ['check the shop and tell me if the price drops', 'let me know when there is a new mail from Dana', 'watch the page and tell me if it changes']) assert.ok(is(p), p);
  for (const p of ['tell me the price of bitcoin', 'check my mail and reply to anything new', 'if there is a new file, move it to the archive', 'open the news', 'check if it rains and remind me of the umbrella']) assert.ok(!is(p), p);
  assert.ok(!is('tell me if the price drops', { type: 'day', n: 1, times: [540], anchor: '2020-01-01' }));
  assert.equal(words('<p>Now 5&nbsp;pieces</p><script>x</script> 10:42 pm, 3 minutes ago'), 'Now 5 pieces ,');
  assert.deepEqual(factsIn('It was $1,299.00 in 2026, now 8 left'), ['1,299.00']);
  const list = new TaskList('/nowhere/tasks.json');
  list.save = () => {};
  const task = list.add({ title: 'x', prompt: 'x', when: every });
  assert.equal(list.mark(task.id, { seen: { url: 5, print: 'x', at: 1 } }).seen, undefined, 'a broken file does no harm');
});
