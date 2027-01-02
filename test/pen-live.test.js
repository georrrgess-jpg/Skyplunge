'use strict';
// Live typing while the model still writes, and what is said to him meanwhile: whole sentences only, every wish kept,
// facts kept, and what nobody is to be made to believe. In a time of its own, with a stand-in for the model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { play, write, at, model, crafty, inOther, P } = require('./pen-bench');
const { until, sleep } = require('./pen-rig');
const { Feed, ripe } = require('../src/main/pen/feed');
const { LineStream } = require('../src/main/parser');
const { units, seam, covers, portions } = require('../src/main/pen/units');
const { wish } = require('../src/main/pen/steer');
const sets = require('./pen-cases');

const TWO = 'The library opens at nine. Most people come for the quiet.\n\nOn Mondays the children have the room upstairs. By six everybody has gone home.';

/** The text comes in pieces of so many letters, and what is handed on is joined again. */
function fed(text, size, o) {
  const feed = new Feed(o), out = [];
  for (let i = 0; i < text.length; i += size) feed.add(text.slice(i, i + size).replace(/\\/g, '\\\\').replace(/\n/g, '\\n')), out.push(feed.take());
  feed.end();
  out.push(feed.take());
  return out;
}

test('what is handed on early is never half of anything, and all of it in the end', () => {
  const text = '# Plan\n\nWe leave on **Friday at 7:30**. Dr. Lee comes along.\n\n1. Tickets\n2. Snacks\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nSee `C:\\new` first. That is all.';
  for (const size of [1, 3, 7, 50, 999]) {
    const out = fed(text, size);
    assert.equal(out.join(''), text, String(size));
    for (const piece of out.slice(0, -1).filter(Boolean)) {
      assert.equal((piece.match(/\*\*/g) || []).length % 2, 0, piece);
      assert.equal((piece.match(/`/g) || []).length % 2, 0, piece);
      assert.ok(!/\|$/.test(piece.trim()) || /\| 1 \| 2 \|/.test(piece), `half a table: ${piece}`);
    }
  }
  assert.equal(ripe('We meet at 5 p.m'), 0);
  assert.equal(ripe('- one\n- two\n'), 0, 'a list goes in as a whole');
});

test('`live` begins with its first whole sentence; +ask, rest and short texts wait as before', () => {
  const run = (reply, takes = true) => {
    const lines = [], feeds = [], s = new LineStream((l) => lines.push(l), null, (line, feed) => (takes && feeds.push({ line, feed }), takes));
    for (const c of reply) s.push(c);
    const open = feeds[0]?.feed.open;
    s.end();
    return { lines: lines.filter((l) => l.trim()), feeds, open };
  };
  let r = run('live +slow First one here. Second one\\nand a third.\ndone Typed.\n');
  assert.equal(r.feeds.length, 1);
  assert.match(r.feeds[0].line, /^live \+slow First one here\.$/);
  assert.equal(r.feeds[0].feed.all, 'First one here. Second one\nand a third.');
  assert.equal(r.feeds[0].feed.open, false);
  assert.deepEqual(r.lines, ['done Typed.']);
  for (const reply of ['live +ask First one here. Second one.\n', 'live rest\n', 'live Hi\n']) {
    r = run(reply);
    assert.equal(r.feeds.length, 0, reply);
    assert.deepEqual(r.lines, [reply.trim()]);
  }
  r = run('live First one here. Second one.\ndone Ok.\n', false);
  assert.deepEqual(r.lines, ['live First one here. Second one.', 'done Ok.'], 'in a repetition the whole line comes, as before');
});

test('he types while the model writes, waits for it, and says when it broke off', async () => {
  for (const breaks of [false, true]) await play({}, async (r) => {
    const feed = new Feed(), x = write(r, '', { feed: (feed.add('The library opens at nine. Most'), feed) });
    await until(() => r.doc.text === 'The library opens at nine.', 20e3);
    await sleep(4000);
    assert.equal(r.doc.text, 'The library opens at nine.', 'not a letter of what may still change');
    feed.add(' people come for the quiet. By six every');
    await sleep(3000);
    feed.end(breaks);
    await x;
    assert.equal(r.err, undefined);
    assert.equal(r.did.broken || false, breaks);
    assert.match(r.doc.text, /^The library opens at nine\. Most people come for the quiet\. ?(By six every)?$/);
    if (!breaks) assert.match(r.doc.text, /By six every$/);
  });
});

test('a wish at any place: whole sentences are changed, and both of two wishes are kept', async () => {
  for (const k of [3, 25, 26, 27, 60, 140, 190, 215]) {
    const writer = model({});
    const text = await play({ writer, seed: k }, async (r) => {
      const x = write(r, P);
      await at(r, k, () => r.said('make the rest simpler'));
      await x;
      return r.doc.text;
    });
    const old = units(P).map((u) => P.slice(u.from, u.to)), now = units(text).map((u) => text.slice(u.from, u.to));
    assert.equal(now.length, old.length, text);
    now.forEach((s, i) => assert.ok([old[i], inOther(old[i])].includes(s), `${k}: ${s}`));
  }
  const writer = model({ first: 2500 });
  await play({ writer }, async (r) => {
    const x = write(r, P);
    await at(r, 30, async () => {
      const a = r.said('make the rest simpler');
      await sleep(900);
      await r.said('shorter sentences');
      await a;
    });
    await x;
  });
  assert.match(writer.asked.at(-1).wish, /simpler/);
  assert.match(writer.asked.at(-1).wish, /shorter sentences/);
});

test('a number that the model changes does not get into the document', async () => {
  await play({ writer: model({ say: () => 'By six everyone has left, and the lights go out at 18:54.' }) }, async (r) => {
    let said;
    const x = write(r, 'The library opens early. By six everybody has gone home, and the lights go out at 18:45.'), asked = at(r, 5, async () => (said = await r.said('make the rest simpler')));
    await x;
    await asked;
    assert.match(r.doc.text, /18:45\.$/);
    assert.doesNotMatch(r.doc.text, /18:54/);
    assert.match(said, /old|as it was/i);
  });
});

test('British from here: at once, without the model, and what stands there is offered', async () => {
  const text = 'The color of the door is gray. My neighbor painted it last week. My favorite color is another one. The center of town has many of them.';
  await play({ writer: model({}) }, async (r) => {
    const x = r.part.inside.typist.start(text);
    let said, yes;
    await at(r, 40, async () => {
      said = await r.said('British spelling from here');
      yes = await r.said('yes please');
    });
    await x;
    await until(() => !r.pen.now && /colour of the door/.test(r.doc.text), 60e3);
    assert.match(said, /British English from here on\. Shall I change what stands there too\?/);
    assert.match(yes, /once the rest is typed/);
    assert.match(r.doc.text, /^The colour of the door is grey\. My neighbour painted it last week\. My favourite colour is another one\. The centre of town/);
  });
});

test('that sentence, the next one, a paragraph, one more sentence, and no further than this', async () => {
  const run = (words, letters, o = {}) => {
    const writer = o.writer || model({});
    return play({ writer }, async (r) => {
      const x = write(r, TWO);
      let said;
      const asked = at(r, letters, async () => (said = await r.said(words)));
      await x;
      await asked;
      return { text: r.doc.text.replace(/\n+/g, '\n'), said, asked: writer.asked, left: r.pen.left?.rest };
    });
  };
  const LINE = TWO.replace(/\n+/g, '\n');
  let r = await run('say that last sentence differently', 50);
  assert.equal(r.text, LINE.replace('Most people come for the quiet', 'Most visitors come for the silence'));
  assert.equal(r.asked.length, 1);
  r = await run('make the next one simpler', 10);
  assert.equal(r.text, LINE.replace('Most people come for the quiet', 'Most visitors come for the silence'));
  r = await run('leave out the next sentence', 10);
  assert.equal(r.text, LINE.replace(' Most people come for the quiet.', ''));
  assert.equal(r.asked.length, 0);
  r = await run('leave out the last paragraph', 10);
  assert.equal(r.text, LINE.split('\n')[0]);
  r = await run('stop after this paragraph', 10);
  assert.equal(r.text, LINE.split('\n')[0]);
  assert.match(r.left, /^\s*On Mondays/);
  r = await run('add a sentence about parking', 10, { writer: model({ say: () => 'You can park behind the house.' }) });
  assert.equal(r.text, LINE.replace('at nine.', 'at nine. You can park behind the house.'));
  r = await run('change library to archive', 40);
  assert.equal(r.said, '“archive” from here on, and where it stands already once I’m done.');
  r = await run('how long will it take', 10);
  assert.match(r.said, /minute|second/);
  assert.equal(r.text, LINE);
});

test('back two sentences: he waits for how, and goes on with the same words when nothing is said', async () => {
  const back = (then) => play({ writer: model({}) }, async (r) => {
    const x = write(r, P);
    await at(r, 130, async () => {
      await r.said('go back two sentences');
      await until(() => r.doc.text.length < 40, 20e3);
      if (then) await sleep(1500), await r.said(then);
      else {
        const t = Date.now(), n = r.doc.text.length;
        await until(() => r.doc.text.length > n, 20e3);
        assert.ok(Date.now() - t > 2500, 'he waits a moment for how');
      }
    });
    await x;
    return r.doc.text;
  });
  assert.equal(await back(''), P);
  assert.match(await back('simpler please'), /visitors come for the silence.*the kids/);
});

test('the last sentence: hardly begun it is taken back, nearly done it is finished first', async () => {
  const LONG = P.replace('18:45.', '18:45, as they have done for as long as anybody can think back.');
  const late = (letters, yes) => play({ writer: model({}) }, async (r) => {
    const x = r.part.inside.typist.start(LONG);
    let said;
    await at(r, letters, async () => (said = await r.said('make the rest simpler')));
    if (yes) await r.said('yes');
    await x;
    await until(() => !r.part.inside.typist.busy && (!yes || /left, and/.test(r.doc.text)), 60e3);
    return { said, text: r.doc.text };
  });
  const last = P.lastIndexOf('By six');
  let r = await late(last + 8);
  assert.equal(r.text, LONG.slice(0, last) + inOther(LONG.slice(last)));
  r = await late(LONG.length - 4);
  assert.equal(r.said, 'That was the last sentence. Shall I change it?');
  assert.equal(r.text, LONG);
  r = await late(LONG.length - 4, true);
  assert.equal(r.text, LONG.slice(0, last) + inOther(LONG.slice(last)));
});

test('what is to make somebody believe something is not done, in kind words, and the text stays', async () => {
  const writer = model({});
  await play({ writer }, async (r) => {
    const x = write(r, P);
    await at(r, 30, async () => assert.equal(await r.said('make the rest pass the AI detector'), 'I don’t help with making somebody believe that. I can help you put it in your own words.'));
    await x;
    assert.equal(r.doc.text, P);
  });
  assert.equal(writer.asked.length, 0);
  for (const t of sets.HARMLESS) assert.notEqual(wish(t)?.how, 'deceives', t);
  const section = require('../src/main/packs/live-typing').section;
  assert.ok(section.includes('It is there to be watched, not to deceive.') && section.includes('Never promise anything about detectors.'));
});

test('a wish about another thing goes where it always went', () => {
  for (const t of sets.ALIKE) assert.ok([undefined, 'word'].includes(wish(t)?.how), t);
});

test('a text that waits takes a wish too, and goes on in it', async () => {
  await play({ writer: model({}) }, async (r) => {
    const x = write(r, P);
    await at(r, 60, () => r.ac.abort());
    await x;
    assert.match(await r.said('make the rest simpler'), /changed|shorter/);
    assert.match(r.pen.left.rest, /the kids have the room/);
    await r.pen.write('', { rest: true, signal: new AbortController().signal });
    assert.equal(units(r.doc.text).length, units(P).length);
    assert.match(r.doc.text, /everyone has left, and the lights go out at 18:45\.$/);
  });
});

test('his choice for the text is there for the panel, and for what comes after the end', async () => {
  await play({ writer: model({}) }, async (r) => {
    const adopted = [];
    r.ctx.parts.text.inside.lane.adopt = (a) => adopted.push(a);
    await r.panel.show?.({}).catch?.(() => {});
    const x = write(r, P);
    await at(r, 30, async () => {
      await r.said('more academic');
      assert.equal(r.part.inside.state().manner.choice.level, 'academic');
    });
    await x;
    assert.equal(adopted.length, 1);
    assert.equal(adopted[0].text, r.doc.text);
    assert.equal(adopted[0].choice.level, 'academic');
    assert.equal(String(adopted[0].win.id), '7');
  });
});

test('sentences and seams', () => {
  const cut = (t) => units(t).map((u) => t.slice(u.from, u.to));
  assert.deepEqual(cut('Dr. Lee came at 7 p.m. and left. Then e.g. the rest? Yes!'), ['Dr. Lee came at 7 p.m. and left.', 'Then e.g. the rest?', 'Yes!']);
  assert.equal(seam('It rains. ', 'they stay.', 'They stay.'), 'They stay.');
  assert.equal(covers('One. Two. Three.', 'Uno. Dos.'), 9);
  assert.equal(portions(`${P}\n\n`.repeat(30)).join(''), `${P}\n\n`.repeat(30));
  assert.equal(typeof crafty, 'function');
});

test('the choices on the panel: the dialect at once, the level in one request, and ending one', async () => {
  const text = 'The color of the door is gray. My neighbor painted it last week. My favorite color is another one. The center of town has many of them, and everybody likes the old ones.', writer = model({});
  await play({ writer }, async (r) => {
    await r.part.open();
    await until(() => r.panel.shown);
    const x = write(r, text), does = (what, value) => r.says('do', { what, value });
    await at(r, 12, async () => {
      does('choose', { dialect: 'en-GB' });
      await sleep(50);
      assert.equal(writer.asked.length, 0);
      const { manner } = r.part.inside.state();
      assert.equal(manner.choice.dialect, 'en-GB');
      assert.equal(manner.tongue, 'en');
      assert.ok(manner.offers.levels.filter((l) => !l.grade).length === 6 && manner.offers.dialects.every((d) => d.key.startsWith('en-')));
      does('choose', { level: 'simple' });
      await until(() => writer.asked.length);
      assert.equal(r.part.inside.state().manner.held, 'rest');
      does('choose', { dialect: null });
      await sleep(30);
      assert.deepEqual(r.part.inside.state().manner.choice, { level: 'simple' });
    });
    await x;
    assert.match(r.doc.text, /My neighbour painted it last week/);
    assert.equal(writer.asked.length, 1);
  });
  await play({ writer }, async (r) => {
    await r.part.open();
    r.says('do', { what: 'start', value: { text: 'My favorite color is gray.', window: '7', choice: { dialect: 'en-GB' } } });
    await until(() => /grey\.$/.test(r.doc.text), 60e3);
    assert.equal(r.doc.text, 'My favourite colour is grey.');
  });
});

test('in the whole of Bob he has the first word about the text that he types, and only about that', async (t) => {
  const b = await require('./all-parts').everyone(t), { pen } = b.parts['live-typing'], all = `${P} ${sets.WORDS}`;
  Object.assign(pen, { now: { wishes: [], choice: {}, holds: new Set() }, all: () => all, place: () => ({ all, at: 10, units: units(all), u: { i: 0, begun: 10 } }) });
  try {
    const first = (text) => [...b.talk.skills].sort((x, y) => (x.order ?? 50) - (y.order ?? 50)).find((s) => s.match(text, { running: true }))?.order;
    for (const text of [...sets.SAID.filter((x) => !['change that word', 'start over'].includes(x)), ...sets.DECEIVE]) assert.equal(first(text), 4.4, text);
    for (const text of sets.ALIKE) assert.notEqual(first(text), 4.4, text);
  } finally {
    pen.now = null;
  }
});
