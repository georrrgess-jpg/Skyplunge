'use strict';
// Whatever the program or the user does while he types live: no letter goes to a wrong place, and what
// stands there in the end is the text. The program is a stand-in (./pen-paper.js), so what Word itself answers is not tested here.
require('./own-home');
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { Pen } = require('../src/main/pen/pen');
const { fits, mending, differences, cutBack, bare } = require('../src/main/pen/match');
const { paper, penOn } = require('./pen-paper');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (is, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) if (is()) return true; return false; };
const TEXT = 'The morning market opens before the sun is properly up, and the first people there are always the bakers. They bring bread, and they "talk" about the weather... Then the others come, one by one.\nBy noon it is over, and only the pigeons are left.';
const plain = (s) => s.replace(/[“”]/g, '"').replace(/’/g, "'").replace(/…/g, '...');

/** Types TEXT quickly into such a program, while something happens. */
async function type(o = {}, during, how = {}) {
  const doc = paper(o), pen = penOn(Pen, doc, how), stop = new AbortController(), text = how.text || TEXT;
  let got, error;
  const done = pen.write(text, { signal: stop.signal, speed: 2400, ...how.write }).then((r) => (got = r), (e) => (error = e));
  await until(() => pen.now || error);
  for (let i = 0; i < (how.quick ?? 3); i++) pen.steer('faster');
  if (during) await during(doc, pen, stop);
  await done;
  if (o.slow) await until(() => !doc.queue.length);
  doc.end();
  return { doc, pen, got, error, text: plain(doc.text) };
}

describe('live typing', { concurrency: 6 }, () => {
  test('an ordinary program: typed, compared, the same', async () => {
    const r = await type({ signs: true });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
    assert.deepEqual(r.got.wrong, []);
  });

  test('a slow program is waited for, and nothing is lost in it', async () => {
    const r = await type({ slow: 22 }, async (doc) => {
      let most = 0;
      for (let i = 0; i < 60; i++) (most = Math.max(most, doc.queue.length)), await sleep(40);
      assert.ok(most < 40, `never far ahead of it: ${most}`);
    });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
  });

  test('a program that hangs gets no letters until it answers again', async () => {
    const r = await type({}, async (doc) => {
      await until(() => doc.text.length > 60);
      doc.hangs = true;
      await sleep(700);
      const { length } = doc.text;
      await sleep(400);
      assert.equal(doc.text.length, length);
      doc.hangs = false;
    });
    assert.equal(r.text, TEXT);
  });

  test('words that the program changes by itself are put right, also when it insists', async () => {
    const r = await type({ corrects: { bakers: 'makers', noon: 'moon', they: 'the' } });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
    assert.ok(r.got.mended > 0, 'some of them only in the end');
  });

  test('letters that never arrive are typed again', async () => {
    const r = await type({ drops: (n) => n % 61 === 40 });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
  });

  test('a click somewhere else: not one letter goes there, and he goes on where he was', async () => {
    const r = await type({}, async (doc, pen) => {
      await until(() => doc.text.length > 90);
      doc.click(10);
      const { text } = doc;
      assert.ok(await until(() => pen.now.yields, 500));
      await sleep(200);
      assert.equal(doc.text, text);
    });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
  });

  test('the cursor moves without anybody noticing: what went astray is taken back', async () => {
    for (const at of [20, 60]) {
      const r = await type({}, async (doc) => {
        await until(() => doc.text.length > 110);
        doc.at = at;
      });
      assert.equal(r.text, TEXT, `to ${at}`);
    }
  });

  test('letters of theirs that look like his own stay when the cursor had moved', async () => {
    // Behind the very letters that he has typed last, where the ones that went astray cannot be told from theirs by looking at them.
    for (const [text, at] of [['We saw them open the market once.', 'We saw them open the market o'], ['It is the first people of all.', 'It is the first p']]) {
      const start = `${text}\n`, r = await type({ text: start }, async (doc) => {
        await until(() => doc.text.endsWith(at.slice(-9)) && doc.text.length > start.length + 9);
        doc.at = at.length;
      });
      assert.equal(r.text, start + TEXT, at);
    }
  });

  test('letters that nobody can call his or theirs are left where they are, and he says so', async () => {
    // The text can be read here, but not what follows the cursor.
    const r = await type({ text: 'A line of theirs that ends in the first people\n', behind: null }, async (doc) => {
      const { behind } = doc;
      doc.behind = async (n) => { const got = await behind(n); return got && { text: got.text, readonly: false }; };
      await until(() => doc.text.length > 130);
      doc.at = 20;
    }, { blindly: true });
    assert.ok(r.doc.text.startsWith('A line of theirs that '.slice(0, 20)));
    assert.equal(r.doc.taken || '', '');
  });

  // The cursor goes just before a letter or just before a look, and on a slow PC a look takes as long as several letters. Before a
  // letter some of them land in the bar and come out again; before a look he mostly stops in time, and there is nothing to take out.
  for (const [when, late] of [['letter', 3], ['letter', 40], ['look', 3], ['look', 40]]) {
    test(`the address bar has its address back when the cursor goes there, and the letters come in the document once it is back: just before a ${when}, looks take ${late} ms`, async () => {
      let bar = null, next = '';
      const url = 'https://example.org/letter';
      const r = await type({ late: () => late }, async (doc, pen) => {
        const { behind } = doc, { type: into, combo } = doc.input, jumps = (what) => next === what && ([bar, next] = [url, '']);
        let astray = 0, cleared = 0, asked = 0;
        pen.agent.inBrowser = () => true;
        pen.now.eye.often = true;
        pen.behind = async (n, how) => (jumps('look'), bar === null ? behind(n, how) : null); // it completes what is typed, which is selected then
        doc.input.type = async (s) => {
          jumps('letter');
          if (bar === null) return into(s);
          astray += s.length;
          bar = bar === url ? s : bar + s;
        };
        doc.input.combo = async (k) => (bar === null ? combo(k) : k[0] === 'backspace' ? void (bar = bar.slice(0, -1)) : undefined);
        pen.bar = async (typed) => {
          asked++;
          if (bar === null || bar === url) return 0;
          const n = bar.length;
          assert.ok(typed.endsWith(bar));
          cleared += n;
          bar = url;
          return n;
        };
        await until(() => doc.text.length > 70);
        next = when;
        const so = () => `${astray} letters went astray, ${cleared} were taken out, he looked at the bar ${asked} times, ${pen.now.yields ? 'waits for them' : 'types'}; ${doc.text.length} letters are in the document`;
        assert.ok(await until(() => asked && pen.now.yields), so());
        assert.ok(astray <= 5 && (astray || when === 'look'), so());
        assert.equal(cleared, astray, so());
        const { length } = doc.text;
        await sleep(300);
        assert.deepEqual([bar, doc.text.length], [url, length], so());
        bar = null;
        doc.input.emit('user', { x: 1, y: 1, pressed: true });
      });
      assert.equal(r.error, undefined);
      assert.equal(r.text, TEXT);
    });
  }

  test('they write something themselves: he waits, and goes on once they are done', async () => {
    const r = await type({}, async (doc, pen) => {
      await until(() => doc.text.length > 90);
      doc.writes('zz');
      await until(() => pen.now.yields, 500);
      await sleep(250);
      assert.ok(doc.text.endsWith('zz'));
      doc.input.emit('user', { x: 1, y: 1, pressed: true });
      doc.text = doc.text.slice(0, -2);
      doc.at -= 2;
    });
    assert.equal(r.text, TEXT);
  });

  test('they put a word right further up in the line, and it stays as they want it', async () => {
    const r = await type({}, async (doc) => {
      await until(() => doc.text.length > 75);
      doc.input.emit('user', { x: 1, y: 1, pressed: true });
      doc.text = doc.text.replace('opens', 'begins');
      doc.at = doc.text.length;
    });
    assert.equal(r.text, TEXT.replace('opens', 'begins'));
    assert.equal(r.got.mended, 0, 'theirs is no mistake');
  });

  test('words that they have selected are not typed over', async () => {
    const r = await type({}, async (doc, pen) => {
      await until(() => doc.text.length > 90);
      doc.click(0);
      doc.picked = [4, 11];
      await sleep(250);
      assert.ok(doc.text.includes('morning'));
      doc.click(doc.text.length);
      pen.steer('on');
    });
    assert.equal(r.text, TEXT);
  });

  test('another window comes up, for longer than a moment: nothing goes there, and he goes on afterwards', async () => {
    const r = await type({}, async (doc, pen) => {
      await until(() => doc.text.length > 60);
      doc.input.window = 9; // the stand-in throws when a key goes there
      await sleep(500);
      assert.equal(pen.view().state, 'away');
      doc.input.window = 7;
    }, { times: { away: 200 } });
    assert.equal(r.error, undefined);
    assert.equal(r.text, TEXT);
  });

  test('told to go on, he brings the document back to the front and finds his place', async () => {
    const r = await type({}, async (doc, pen) => {
      await until(() => doc.text.length > 60);
      pen.steer('wait');
      await sleep(80);
      doc.input.window = 9;
      doc.at = 5;
      await sleep(100);
      pen.steer('on');
    });
    assert.deepEqual(r.doc.input.focused, [7]);
    assert.equal(r.text, TEXT);
  });

  test('where nothing can be read he stops at a click, and goes on only when he is told to', async () => {
    const r = await type({ blind: true }, async (doc, pen) => {
      await until(() => doc.text.length > 60);
      doc.click(doc.text.length);
      const { text } = doc;
      await until(() => pen.now.unsure, 1500);
      await sleep(150);
      assert.equal(doc.text, text);
      pen.steer('on');
    });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, null, 'and he does not claim that he has compared it');
  });

  test('where copying is the only way to look, it is asked once and tells the place', async () => {
    let asked = 0;
    const doc = { blind: true };
    const r = await type(Object.assign(doc, { copied: async function () { asked++; return r_.text.slice(0, r_.at); } }), async (d, pen) => {
      r_ = d;
      await until(() => d.text.length > 60);
      d.click(12);
      await sleep(400);
      assert.equal(asked, 1);
      assert.ok(pen.now.yields);
      d.click(d.text.length);
    });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
  });
  let r_ = null;

  test('the keyboard goes to another box of a program that cannot be read', async () => {
    let box = 'document';
    const r = await type({ blind: true, field: async () => box }, async (doc, pen) => {
      await until(() => doc.text.length > 40);
      await sleep(500);
      box = 'comment';
      assert.ok(await until(() => pen.now?.yields, 3000));
      const { text } = doc;
      await sleep(100);
      assert.equal(doc.text, text);
      box = 'document';
      pen.steer('on');
    });
    assert.equal(r.text, TEXT);
  });

  test('pause and stop count within one letter', async () => {
    for (const how of ['wait', 'stop']) {
      const r = await type({}, async (doc, pen, stop) => {
        await until(() => doc.text.length > 50);
        const { keys } = doc;
        if (how === 'wait') pen.steer('wait');
        else stop.abort();
        await sleep(200);
        if (how === 'wait') {
          assert.ok(doc.keys - keys <= 1);
          pen.steer('on');
        }
      }, { quick: 1, settings: { liveSlips: 'none' } });
      if (how === 'wait') assert.equal(r.text, TEXT);
      else assert.ok(TEXT.startsWith(r.text) && r.pen.left.rest === TEXT.slice(r.text.length));
    }
  });

  test('a job that was stopped goes on in a new one at exactly that place, slip and all', async () => {
    const doc = paper(), pen = penOn(Pen, doc), stop = new AbortController();
    const done = pen.write(TEXT, { signal: stop.signal, speed: 2400 });
    await until(() => pen.now);
    pen.steer('faster');
    await until(() => pen.now.stray.length && doc.text.length > 20, 20000);
    doc.input.emit('user', { x: 1, y: 1, pressed: true }); // so that the slip stays
    stop.abort();
    await assert.rejects(done, { name: 'Aborted' });
    assert.ok(pen.left.wrong > 0 && !TEXT.startsWith(doc.text));
    const { text } = doc;
    Object.assign(doc, { text: 'Quite another letter, and nothing of it here.', at: 5 });
    const again = penOn(Pen, doc);
    again.left = JSON.parse(JSON.stringify(pen.left)); // as it is read from the disk
    await assert.rejects(again.write('', { rest: true, signal: new AbortController().signal }), /has to be right after “/);
    assert.ok(again.left.rest, 'and it is still there');
    Object.assign(doc, { text, at: 3 }); // they have been somewhere else in it meanwhile
    const second = again.write('', { rest: true, signal: new AbortController().signal, speed: 2400 });
    await until(() => again.now);
    for (let i = 0; i < 3; i++) again.steer('faster');
    await second;
    assert.equal(doc.text, TEXT);
    assert.equal(again.left, null);
  });

  test('back a sentence: it goes, and is typed again, also where three dots are one sign', async () => {
    const r = await type({ signs: true }, async (doc, pen) => {
      await until(() => doc.text.includes('Then the others'));
      pen.steer('back');
      await until(() => doc.text.length < 165);
      assert.match(plain(doc.text), /^The morning/);
      await until(() => /come, one/.test(doc.text));
      pen.steer('back');
      pen.steer('back');
      await until(() => !/talk/.test(doc.text));
    }, { quick: 2 });
    assert.equal(r.text, TEXT);
    assert.equal(r.got.sure, true);
  });

  test('the rest is changed while he types, and an ending as well', async () => {
    let r = await type({}, async (doc, pen) => {
      await until(() => doc.text.length > 110);
      const { left } = pen.view(), rest = TEXT.slice(-left);
      await sleep(60); // he is further by now
      assert.ok(pen.rewrite(rest.replace('Then the others come, one by one.', 'Nobody else comes.'), { from: left }));
      pen.steer('ending', 'See you at the market');
    }, { quick: 1 });
    assert.equal(r.text, TEXT.replace('Then the others come, one by one.', 'Nobody else comes.').replace(/By noon.*/, 'See you at the market.'));
    r = await type({}, async (doc, pen) => {
      await until(() => /By noon it/.test(doc.text));
      pen.steer('ending', 'That is all.'); // he is in the last sentence already
    }, { quick: 1 });
    assert.equal(r.text, TEXT.replace(/By noon.*/, 'That is all.'));
  });

  test('the rest is reworded: he finishes his sentence and waits there for the new words', async () => {
    const r = await type({}, async (doc, pen) => {
      await until(() => /opens/.test(doc.text));
      const part = pen.ahead();
      assert.ok(part.text.startsWith(' They bring'));
      await until(() => /bakers\.$/.test(doc.text));
      await sleep(200);
      assert.match(doc.text, /bakers\.$/);
      assert.ok(part.give(' All is well.')); // the words come with the space that stands before them
      assert.ok(part.free());
    });
    assert.equal(r.text, TEXT.replace(/They bring[^]*/, 'All is well.'));
  });

  test('the rest at once: in one piece when it is long, and still the same text', async () => {
    const text = `${TEXT}\n\n${TEXT}\n\n${TEXT}`;
    const r = await type({ slow: 1 }, async (doc, pen) => {
      await until(() => doc.text.length > 30);
      pen.steer('rest');
    }, { text });
    assert.equal(r.text.replace(/\n+/g, '\n'), text.replace(/\n+/g, '\n'));
  });

  test('several pages, in a program that lags, corrects and is clicked in', async () => {
    const text = ['Anna', 'Jonas', 'Marie', 'Peter'].map((who, i) => `${who} came ${i + 2} hours late. ${TEXT.replace(/bakers|noon|pigeons|others/g, (w) => `${w} of ${who}`)}`).join('\n');
    const r = await type({ slow: 4, signs: true, corrects: { bakers: 'Bakers' }, drops: (n) => n % 211 === 0 }, async (doc) => {
      await until(() => doc.text.length > 240, 20000);
      doc.click(33);
      await sleep(500);
      doc.click(doc.text.length);
    }, { text, quick: 4 });
    assert.equal(r.text, text);
  });

  test('two words side by side that the program insists on are both put right in the end', async () => {
    // Only the words around it tell one place from another here, and those have just been put right themselves.
    const text = ['Anna', 'Jonas', 'Marie'].map((who) => `${who} is late. ${TEXT.replace(/bakers|noon/g, (w) => `${w} of ${who}`)}`).join('\n');
    const r = await type({ corrects: { bakers: 'Bakers', bread: 'Bread' } }, null, { text, quick: 4 });
    assert.equal(r.text, text);
    assert.equal(r.got.sure, true);
  });

  test('they click elsewhere just as he takes a slip back: nothing of the slip stays behind', async () => {
    let caught = 0;
    for (const seed of [11, 5]) {
      const r = await type({ slow: 25 }, async (doc) => {
        const { combo } = doc.input;
        doc.input.combo = async (keys) => {
          await combo(keys);
          if (caught || keys.at(-1) !== 'backspace' || doc.text.length < 90 || !doc.queue.length) return;
          caught++;
          doc.click(33); // the key is still on its way, and takes a letter there
        };
        await until(() => !doc.input.combo || doc.text.length >= TEXT.length - 3, 25000);
      }, { seed, write: { speed: 700, slips: 12 } });
      assert.equal(r.text, TEXT);
      if (caught) break;
    }
    assert.equal(caught, 1);
  });

  test('a line break that sends the message stops him', async () => {
    const r = await type({ sends: true, app: 'outlook' }, null, { text: 'A first line of it.\nAnd a second one.' });
    assert.match(r.error?.message || '', /may have sent it/);
    assert.deepEqual(r.doc.sent, ['A first line of it.']);
    assert.equal(r.doc.text, '');
    const chat = await type({ sends: true, app: 'whatsapp' }, null, { text: 'A first line of it.\nAnd a second one.' });
    assert.equal(chat.text, 'A first line of it.\nAnd a second one.');
  });

  test('an editor that indents by itself does not indent twice', async () => {
    const text = 'Things to do:\n- one\n  - deeper\n  - and more\n- two';
    const r = await type({ indents: true, app: 'notepad' }, null, { text });
    assert.equal(r.text, text);
  });

  test('what would become a list or a menu goes in as it is', async () => {
    const text = 'a) not a list\nSee /now and (c) 2024... done';
    const r = await type({ lists: true, signs: true, app: 'notion' }, null, { text });
    assert.equal(r.doc.text, text);
    assert.equal(r.doc.list, 0);
  });

  test('never into a password box', async () => {
    const doc = paper(), pen = penOn(Pen, doc);
    pen.secret = async () => true;
    await assert.rejects(pen.write(TEXT, {}), /password box/);
    assert.equal(doc.text, '');
  });

  test('nor into one that they have clicked in while he waited, where nothing on the page can be read', async () => {
    for (const waits of [true, false]) {
      const doc = paper(), pen = penOn(Pen, doc, { blindly: true, times: { givesUp: 3000 } });
      let there = false;
      pen.secret = async () => there;
      const done = pen.write(TEXT, { speed: 2400 }).then(() => null, (e) => e);
      await until(() => doc.text.length > 40);
      if (waits) pen.steer('wait');
      await sleep(80);
      doc.click(doc.text.length);
      there = true;
      const { length } = doc.text;
      await sleep(waits ? 150 : 400);
      pen.steer('on');
      assert.match((await done)?.message || '', waits ? /password box, so the typing stopped/ : /password box, so the typing stopped|user/);
      assert.equal(doc.text.length, length, 'not one more letter');
      assert.ok(pen.left.words > 5, 'and what is left is kept');
    }
  });
});

test('what a program makes of quotes and dashes is no mistake, another word is', () => {
  assert.equal(fits('He said: “it’s late” – and…', 'He said: "it\'s late" - and...'), true);
  assert.equal(fits('It was teh cat', 'It was the cat'), false);
  assert.equal(fits('ab', 'ab'), null, 'too little to tell');
  assert.deepEqual(mending('It was the cat and the dog ', 'It was teh cat and teh dog '), { cut: 19, put: 'eh cat and teh dog ', was: 'he cat and the dog ' });
  assert.equal(mending('Something else entirely', 'It was the cat and the dog'), null);
  assert.equal(cutBack('Well… I went home. And so', 'Well... I went home.', ' And so').letters, 7);
  assert.deepEqual(differences('one two three four five six', 'one two tree four five six').map((d) => [d.want, d.have]), [['three', 'tree']]);
  assert.deepEqual(differences('are there now for you', 'are therenow for you').map((d) => [d.want, d.have]), [['there now', 'therenow']]);
  assert.equal(bare('a\u00a0b\u200b c'), 'abc');
});
