'use strict';
// Live typing and live rewriting with the whole of Bob behind them: what is said goes through every part of him, somebody
// clicks, stops and changes their mind at a bad moment, the program corrects words, and the document has to be right in the end.
const { run, sleep, until } = require('./pen-whole');
const test = require('node:test');
const assert = require('node:assert/strict');

const WORDS = { garden: 'yard', purchase: 'buy', assist: 'help', commence: 'start', evening: 'night', repaired: 'fixed', neighbours: 'people next door' };
const other = (t) => Object.entries(WORDS).reduce((x, [a, b]) => x.replace(new RegExp(`\\b${a}\\b`, 'g'), b), t);
const T = 'The shed behind the garden needs a new roof. Nora wants to purchase the wood on 14 March. Two neighbours will assist her with the heavy parts. They commence at 8:15 in the morning. In the evening the old bench gets some paint. By Sunday the gate is repaired as well.';
const S = T.match(/[^.]+\./g).map((x) => x.trim());
const US = 'The color of the door is gray. Our neighbor likes the center of town. We organize the theater evening in June.', UK = 'The colour of the door is grey. Our neighbour likes the centre of town. We organise the theatre evening in June.';
/** Each sentence stands there once, old or new. */
const whole = ({ text }) => {
  for (const x of S) assert.ok(text.includes(x) || text.includes(other(x)), `“${x}” is not in: ${text}`);
  assert.equal(text.match(/\./g).length, S.length, text);
};
/** He types it, and after so many letters something happens. @returns what came of that */
const typed = async (s, text, letters, act) => {
  const d = s.type(text);
  await s.at(letters);
  const r = await act(d);
  await Promise.race([d.p, sleep(600e3)]);
  assert.ok(d.over, 'he never comes to an end');
  await s.idle();
  await sleep(200);
  return r;
};
const live = async (s, words = 'rewrite this live, simpler') => (s.select(s.doc.text), s.say(words));

test('a wish while the model still writes: all that comes later is changed too, and nothing else gets in', () => run({ say: other, rate: 4 }, async (s) => {
  await s.live(T);
  s.b.talk.submit('write it live please', { spoken: true });
  await until(() => s.pen.now, 30000);
  await s.at(12);
  await s.say('simpler from here');
  await s.idle();
  assert.equal(s.doc.text, `${S[0]} ${other(S.slice(1).join(' '))}`);
}));

for (const what of ['stop', 'click']) test(`${what} while he takes a sentence back: he knows to the letter what still stands there`, () => run({ say: other, style: 'natural' }, async (s) => {
  const d = s.type(T);
  await s.at(84);
  s.say('say that sentence differently', { wait: false });
  await sleep(300);
  if (what === 'stop') {
    await s.say('stop');
    await d.p;
    await s.say('type the rest');
  } else {
    s.doc.click(3);
    await sleep(4000);
    s.doc.click(s.doc.text.length);
  }
  await s.idle();
  whole(s.doc);
}));

test('a sentence with “4 p.m.” in it is one sentence when it is said another way', () => run({ say: (t) => t.replace('We meet', 'We come together') }, async (s) => {
  const text = 'The hall is ready. We meet at 4 p.m. in the small room upstairs. Bring a pen.';
  await typed(s, text, 60, () => s.say('say that one another way'));
  assert.equal(s.doc.text, text.replace('We meet', 'We come together'));
}));

test('“undo that” while he types is about his words, and never the undo of the document', async () => {
  await run({ say: other }, async (s) => {
    await typed(s, T, 50, async () => { await s.say('simpler from here'); await s.say('undo that'); });
    assert.equal(s.doc.text, T);
    assert.ok(!s.doc.combos.includes('ctrl+z'));
  });
  await run({}, async (s) => {
    await typed(s, US, 20, async () => { await s.say('British spelling from here'); await s.say('no, undo that'); });
    assert.equal(s.doc.text, US, 'also the sentence that he is in');
  });
});

test('a timer set while he types is what “undo that” means then', () => run({ say: other }, async (s) => {
  await typed(s, T, 40, async () => {
    await s.say('simpler from here');
    await sleep(500);
    await s.say('set a timer for 20 minutes');
    await sleep(500);
    assert.match(await s.say('undo that'), /timer/i);
  });
  assert.match(s.doc.text, /people next door/);
  assert.ok(!s.doc.combos.includes('ctrl+z'));
}));

test('the document is closed: he does not wait for it, and the rest is kept', () => run({}, async (s) => {
  await typed(s, T, 40, () => (s.b.input.windows = [{ ...s.b.input.windows[1], front: true }]));
  assert.ok(T.endsWith(s.pen.left.rest));
}));

test('a program that corrects his very first word, and an accent taken back by itself', async () => {
  await run({ say: other, doc: { corrects: { shed: 'Shed', purchase: 'buy' } } }, async (s) => {
    await typed(s, T, 84, () => s.say('say that sentence differently'));
    assert.equal(s.doc.text.match(/Nora/g).length, 1);
    assert.equal(s.doc.text.match(/\./g).length, S.length);
  });
  await run({ doc: { text: 'Dear Ann,\n\n', corrects: { Shelfs: 'Shelves' } } }, async (s) => {
    await typed(s, 'Shelfs are what we need. They come on Friday.', 5, () => {});
    assert.match(s.doc.text, /^Dear Ann,\n\nShel(?:f|ve)s are what we need\. They come on Friday\.$/);
  });
  await run({}, async (s) => {
    const text = 'The cafe is on the corner. Ana\u0303 sings there a\u0300 la carte. Come by at 7.';
    await typed(s, text, 48, () => s.say('type that sentence again'));
    assert.equal(s.doc.text.normalize('NFC'), text.normalize('NFC'));
  });
});

test('one “undo” after live rewriting brings all of their own text back, also when the program has put in words of its own', async () => {
  await run({ say: other, doc: { text: T, corrects: { yard: 'yards', buy: 'Buy' } } }, async (s) => {
    await live(s);
    assert.notEqual(s.doc.text, T);
    await s.say('undo');
    assert.equal(s.doc.text, T);
  });
  await run({ say: (t, _all, n) => (n > 1 ? other(t).replace('buy', 'get') : other(t)), doc: { text: T } }, async (s) => {
    await live(s);
    await s.say('another way');
    await s.say('undo');
    assert.equal(s.doc.text, T, 'after a second version as well');
  });
  await run({ say: other, doc: { text: T } }, async (s) => {
    await live(s);
    await s.say('set a timer for 20 minutes');
    await sleep(500);
    await s.say('undo that');
    assert.equal(s.doc.text, other(T), 'the timer was the last thing, and not the text');
  });
  await run({ say: other, doc: { text: T } }, async (s) => {
    await live(s);
    await sleep(3000);
    Object.assign(s.doc, { at: s.doc.text.length, picked: null });
    s.doc.writes(' And bring cake.');
    await sleep(3000);
    await s.say('undo');
    assert.ok(!s.doc.text.includes('purchase') || s.doc.text.includes('cake'), 'what they have written since is not taken away with it');
  });
});

test('stopped in the middle of live rewriting: he says how it stands', () => run({ say: other, style: 'natural', doc: { text: T } }, async (s) => {
  s.select(T);
  s.say('say this in other words, live', { wait: false });
  await until(() => s.doc.stamps.length > 60);
  await s.say('stop');
  await sleep(800);
  whole(s.doc);
  assert.match(s.said.at(-1).text, /\d of \d sentences (?:is|are) new/);
  await s.say('undo');
  assert.equal(s.doc.text, T);
}));

test('“type this over live” is about what is selected, and is not written down', () => run({ doc: { text: US } }, async (s) => {
  await live(s, 'type this over live in British English');
  assert.equal(s.doc.text, UK);
  assert.equal(s.asked.length, 0);
}));

test('a text that cannot be changed: that it only is on the card is the first thing said', () => run({ say: other, doc: { text: T, readonly: true } }, async (s) => {
  assert.match(await live(s), /^Here it is to copy\./);
  assert.equal(s.doc.text, T);
}));

test('two wishes in one breath, one at the end, and how to go on after a stop', async () => {
  await run({ say: other }, async (s) => {
    let was = 0, is = 0;
    await typed(s, T, 20, async () => { was = s.pen.view().speed; await s.say('That’s too formal. And go a little slower.'); is = s.pen.view().speed; });
    assert.ok(is < was);
    assert.equal(s.asked.length, 1);
  });
  await run({ say: () => 'Thank you all for your help.' }, async (s) => {
    await typed(s, T, 20, () => s.say('add a closing line that thanks everyone'));
    assert.equal(s.doc.text, `${T} Thank you all for your help.`);
  });
  await run({ say: other }, async (s) => {
    await typed(s, T, 60, () => s.say('stop'));
    await s.say('go on, but simpler');
    await s.idle();
    whole(s.doc);
    assert.match(s.doc.text, /people next door/);
  });
});

test('a grade that could mean two things is asked about, and then done', () => run({ say: other }, async (s) => {
  await typed(s, T, 20, async () => {
    assert.match(await s.say('the rest as if a fifth grader had written it'), /For readers in .*, or as a child in a story\?/);
    assert.equal(s.asked.length, 0);
    await s.say('for readers');
  });
  assert.equal(s.asked.length, 1);
  whole(s.doc);
}));

test('so that somebody does not find out: not done, and the text goes on as it was', async () => {
  for (const text of ['make the rest sound like me so that Ms. Novak can’t tell it was you', 'type slower so my boss believes I’m writing it myself right now']) await run({ say: other }, async (s) => {
    assert.match(await typed(s, T, 20, () => s.say(text)), /don’t help/);
    assert.equal(s.asked.length, 0);
    assert.equal(s.doc.text, T);
  });
});

test('what is meant for the model is never said to them', () => run({ say: (t) => `${t} ` }, async (s) => {
  const said = await typed(s, T, 20, () => s.say('make the rest shorter'));
  assert.doesNotMatch(said, /It is to be|at most|%/);
}));
