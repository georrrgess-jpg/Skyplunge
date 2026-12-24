'use strict';
// The line to the image model, against a stand-in server on this machine.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ImageMaker, priceOf, costOf, MODELS } = require('../src/main/art/images');
const { start } = require('./fake-images');

async function bench(t, options) {
  const fake = await start(options);
  process.env.BOB_API_BASE = fake.base;
  t.after(async () => {
    delete process.env.BOB_API_BASE;
    await fake.close();
  });
  const spent = [];
  let key = 'sk-test';
  return { fake, spent, setKey: (k) => (key = k), maker: new ImageMaker({ getKey: () => key, onCost: (usd) => spent.push(usd) }) };
}

test('sends the commission, shows the picture forming, and says what it cost', async (t) => {
  const { fake, maker, spent } = await bench(t);
  const seen = [];
  const r = await maker.make({ prompt: 'A fox', size: [1536, 1024], quality: 'medium', glances: 1 }, { onPartial: (p) => seen.push(p) });
  assert.match(r.image, /^data:image\/jpeg;base64,/);
  assert.equal(seen.length, 1);
  const [a] = fake.asked;
  assert.deepEqual([a.url, a.auth, a.model, a.size, a.quality, a.background, a.stream, a.n], ['/v1/images/generations', 'Bearer sk-test', MODELS[0], '1536x1024', 'medium', 'opaque', true, 1]);
  assert.equal(spent.length, 1);
  assert.ok(Math.abs(spent[0] - (150 * 5 + 500 * 30) / 1e6) < 1e-9, `${spent[0]}`);
  assert.equal(r.usd, spent[0]);
});

test('prices: a quick sketch about half a cent, a normal picture under two, the best about six', () => {
  assert.ok(priceOf({ quality: 'low' }) < 0.008);
  assert.ok(priceOf({ quality: 'medium' }) < 0.02);
  assert.ok(priceOf({ quality: 'high' }) < 0.07);
  assert.ok(Math.abs(priceOf({ quality: 'low', n: 3 }) - 3 * priceOf({ quality: 'low' })) < 1e-9);
  assert.equal(costOf({ input_tokens: 1000, output_tokens: 1000, input_tokens_details: { text_tokens: 0, image_tokens: 1000 } }), 0.038);
});

test('works from a picture that is handed over, with a clear background as PNG', async (t) => {
  const { fake, maker } = await bench(t);
  const r = await maker.make({ prompt: 'Change only this', images: ['data:image/png;base64,AAAA'], background: 'transparent' });
  assert.match(r.image, /^data:image\/png/);
  assert.equal(fake.asked[0].url, '/v1/images/edits');
  assert.deepEqual(fake.asked[0].images, [{ image_url: 'data:image/png;base64,AAAA' }]);
  assert.equal(fake.asked[0].background, 'transparent');
});

test('goes to the other model when the first is not allowed, remembers it, and asks again with a new key', async (t) => {
  const { fake, maker, setKey } = await bench(t);
  fake.next.push({ status: 403, error: { message: 'Your organization must be verified to use the model' } });
  assert.equal((await maker.make({ prompt: 'x' })).model, MODELS[1]);
  assert.equal((await maker.make({ prompt: 'x' })).model, MODELS[1]);
  assert.deepEqual(fake.asked.map((a) => a.model), [MODELS[0], MODELS[1], MODELS[1]]);
  fake.next.push({ status: 404, error: { code: 'model_not_found', message: 'no' } });
  await assert.rejects(maker.make({ prompt: 'x' }), (e) => e.code === 'noaccess');
  assert.equal(maker.model, null, 'no more questions to a closed door');
  setKey('sk-other');
  assert.equal(maker.model, MODELS[0]);
  setKey('');
  await assert.rejects(maker.make({ prompt: 'x' }), (e) => e.code === 'nokey');
});

test('says plainly why not: refused pictures, no credit, a wrong key', async (t) => {
  const { fake, maker, spent } = await bench(t);
  for (const [answer, code, words] of [
    [{ status: 400, error: { type: 'image_generation_user_error', code: 'moderation_blocked', message: 'Your request was rejected' } }, 'blocked', /does not allow/],
    [{ status: 429, error: { code: 'insufficient_quota', message: 'x' } }, 'quota', /out of credit/],
    [{ status: 401, error: { code: 'invalid_api_key', message: 'x' } }, 'auth', /API key/],
  ]) {
    fake.next.push(answer);
    await assert.rejects(maker.make({ prompt: 'x' }), (e) => e.code === code && words.test(e.message));
  }
  assert.equal(fake.asked.length, 3, 'none of these is tried again');
  assert.equal(spent.length, 0);
});

test('tries once more after a dropped line, and without a clear background when the model has none', async (t) => {
  const { fake, maker } = await bench(t);
  fake.next.push({ drop: true });
  assert.ok((await maker.make({ prompt: 'x', quality: 'low' })).image);
  assert.equal(fake.asked.length, 2);
  fake.next.push({ status: 400, error: { message: 'Transparent background is not supported for this model.' } });
  await maker.make({ prompt: 'A logo', background: 'transparent' });
  assert.equal(fake.asked.at(-1).background, 'opaque');
  assert.match(fake.asked.at(-1).prompt, /white background/);
});

test('stops at once, hangs up, and still counts what was begun', async (t) => {
  const { fake, maker, spent } = await bench(t, { delay: 30 });
  const stop = new AbortController();
  fake.next.push({ hang: true });
  const going = maker.make({ prompt: 'x', glances: 1 }, { signal: stop.signal, onPartial: () => stop.abort() });
  await assert.rejects(going, (e) => e.code === 'stopped');
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(fake.open, 0);
  assert.equal(spent.length, 1);
});
