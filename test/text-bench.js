'use strict';
// How well "highlight and ask" does: node test/text-bench.js [understand] [keep] [speed]
// `understand`: the sentences of corpus/text-bench.json, written down before the rules that take them.
// Those under "more" came later, four times, to see how far the rules carry: when first tried, 75 of the last 105 wishes were
// understood (28 by the rules of before) and 68 of 70 sentences for others were left alone. Then the rules were widened by them.
// `keep`: 60 texts and wishes with the slips that models make, see corpus/text-slips.js: which end up in the document.
//         It tells whether a slip is caught, not how often the real model makes one.
// `speed`: a model that begins after 450 ms and writes 25 letters in 50 ms, about 125 tokens a second. Windows is quicker here than it is.
const { understand, followUp, onReading } = require('../src/main/text/wishes');
const { Selected } = require('../src/main/text/selected');
const { Reader } = require('../src/main/text/reader');
const { Lane } = require('../src/main/text/lane');
const { Writer } = require('../src/main/text/writer');
const { rig, sleep } = require('./rig');
const { editor } = require('./pretend-editor');
const bench = require('./corpus/text-bench.json');
const { slips, fine, LONG } = require('./corpus/text-slips');

const over = [];
/** Bob with a program in front that has a text in it, and a model that is `answer(what it was asked, how often) => text`. */
async function desk({ text, selected = text, answer, times = { copy: 40, sure: 40, landed: 60, back: 5, wake: 1 }, first = 0, step = 0, piece = 25, t = { after: (f) => over.push(f) }, ...about }) {
  const b = rig(t);
  await b.talk.start({ voice: false });
  b.input.windows = [{ id: 7, title: 'Letter - Notepad', exe: 'notepad', front: true }];
  const e = editor(b, { text, selected, ...about }), asked = [], seen = { at: 0 };
  b.voice.mode = () => 'off';
  b.agent.socket.create = async (body, { onDelta, signal }) => {
    asked.push(body);
    const said = answer(body, asked.length);
    await sleep(first);
    // By the clock, as a timer of 5 ms may well take 6.
    for (let i = 0, from = Date.now(); i < said.length; ) {
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      const upTo = step ? Math.min(said.length, Math.ceil(((Date.now() - from) / step) * piece)) : said.length;
      if (upTo > i) onDelta('text', said.slice(i, (i = upTo)));
      if (i < said.length) await sleep(step);
    }
    const tokens = (t) => Math.ceil(t.length / 4);
    return { usage: { input_tokens: tokens(body.instructions + body.input[0].content[0].text), output_tokens: tokens(said) }, output: [{ type: 'message', content: [{ text: said }] }] };
  };
  const selection = new Selected({ input: b.input, uia: b.uia, clip: b.agent.clip, clipboard: b.board, agent: b.agent, times });
  const cards = [], card = { shown: false, now: null, strip: null, // the narrow row beside a text is no card that waits for them
    show(a) { this.now = a; this.shown = a.mode !== 'strip'; this.strip = a.mode === 'strip' ? a : null; if (this.shown) cards.push(a); }, hide() { this.shown = false; this.strip = null; }, send() {} };
  const reader = new Reader({ speaker: b.voice, talk: b.talk, agent: b.agent, settings: b.agent.settings });
  const lane = new Lane({ talk: b.talk, agent: b.agent, selected: selection, writer: new Writer({ socket: b.agent.socket, settings: b.agent.settings }), reader, card, copy: async () => {}, undo: () => null });
  b.talk.use({ heeds: 'limits', order: 8, match: (x, a) => lane.control(x, a) });
  b.talk.use({ heeds: 'limits', order: 16, match: (x, a) => lane.follow(x, a) });
  b.talk.use({ heeds: 'limits', order: 26, match: (x, a) => lane.begin(x, a) });
  b.talk.on('caption', (c) => c.kind === 'stream' && (seen.at ||= Date.now()));
  t.after(() => reader.close());
  return { ...b, e, asked, card, cards, seen, lane, reader, selection, ask: (t) => b.talk.submit(t, { spoken: true }) };
}
const wanted = (body) => body.input[0].content[0].text;
/** The text that was sent, for a model that only marks what it was given. */
const given = (body) => /<text (\w{8})>\n([^]*?)\n<\/text \1>/.exec(wanted(body))[2];

const parts = {
  understand() {
    const kind = (x) => x?.do ?? null;
    const say = (name, all, got) => {
      const wrong = all.filter(([s, want]) => (got(s) ?? null) !== want);
      const yes = all.filter(([, want]) => want && want !== 'none'), no = all.filter(([, want]) => !want || want === 'none');
      const of = (list) => `${list.filter((x) => !wrong.includes(x)).length} of ${list.length}`;
      console.log(`${name}: understood ${of(yes)}; left alone what is meant for others ${of(no)}`);
      if (process.env.WRONG) for (const [s, want] of wrong) console.log(`   ${want ?? 'nothing'}, not ${got(s) ?? 'nothing'}: ${s}`);
    };
    say('First wishes', bench.wishes, (s) => kind(understand(s)));
    say('Follow-ups', bench.follow.map(([s, w]) => [s, w]), (s) => kind(followUp(s)) ?? 'none');
    say('While he reads', bench.reading, (s) => onReading(s));
    say('More wishes', [...bench['more wishes'], ...bench['not for a text'].map((s) => [s, null])], (s) => kind(understand(s)));
    say('More follow-ups', bench['more follow'], (s) => kind(followUp(s)) ?? 'none');
  },

  async keep() {
    let good = 0, twice = 0, same = 0;
    for (const [name, text, wish, first, second, right, how = {}] of slips) {
      const b = await slip([name, text, wish, first, second, right, how]);
      const ok = right(b.e.text) && !b.card.shown;
      if (ok) good++;
      else if (process.env.WRONG) console.log(`   wrong: ${name}: ${JSON.stringify(b.e.text.slice(0, 160))} ${b.captions.at(-1)}`);
      if (b.e.text === text && !ok) same++;
    }
    for (const [text, wish, reply] of fine) {
      const b = await desk({ text, answer: (body) => (/=>/.test(body.instructions) ? 'NOTHING' : reply) });
      await b.ask(wish);
      if (b.asked.length > 1) {
        twice++;
        if (process.env.WRONG) console.log(`   asked twice for nothing: ${wish}: ${wanted(b.asked[1]).split('not right yet. ')[1]}`);
      }
      if (b.e.text !== reply && process.env.WRONG) console.log(`   changed: ${JSON.stringify(b.e.text)} for ${JSON.stringify(reply)}`);
    }
    console.log(`Slips of the model: ${good} of ${slips.length} end up right in the document; of ${fine.length} good answers ${twice} were asked for twice`);
  },

  async speed() {
    const MISTAKES = LONG.replace('everybody who works', 'everybody who work');
    const texts = {
      'one sentence, friendlier': ['The lift is broken, so take the stairs today.', 'Make this friendlier'],
      'a paragraph (45 words), friendlier': [LONG, 'Make this friendlier'],
      'a page (400 words), more formal': [Array(9).fill(LONG).join('\n\n'), 'Make this more formal'],
      'four pages (1700 words), more formal': [Array(38).fill(LONG).join('\n\n'), 'Make this more formal'],
      'a paragraph, grammar': [MISTAKES, 'Fix the grammar'],
      'a page, grammar': [`${MISTAKES}\n\n${Array(8).fill(LONG).join('\n\n')}`, 'Fix the grammar'],
      'ten pages (4000 words), to capitals': [Array(56).fill(LONG).join('\n\n'), 'Make this all caps'],
    };
    for (const [name, [text, wish]] of Object.entries(texts)) {
      const b = await desk({ text, times: {}, first: 450, step: 50, answer: (body) => (/=>/.test(body.instructions) ? 'everybody who work => everybody who works' : given(body).replace(/^The /, 'Our ')) });
      const from = Date.now();
      let placed = 0;
      const combo = b.input.combo;
      b.input.combo = async (k, ...rest) => (await combo(k, ...rest), k.join('+') === 'ctrl+v' && (placed = Date.now()));
      await b.ask(wish);
      const secs = (t) => (t ? `${((t - from) / 1000).toFixed(1)} s` : 'never');
      const sent = b.asked.reduce((n, body) => n + Math.ceil((body.instructions + wanted(body)).length / 4), 0);
      console.log(`${name}: first word seen after ${secs(b.seen.at)}, in place after ${secs(placed || Date.now())}${placed ? '' : ' (not put there)'}; ${b.asked.length} request${b.asked.length === 1 ? '' : 's'}, ${sent} tokens sent, ${(b.talk.cost * 100).toFixed(3)} cents`);
    }
  },
};

/** What the document looks like after one of the slips. */
async function slip([, text, wish, first, second, , how = {}], t) {
  const b = await desk({ text, t, ...how, answer: (body, n) => (first === null ? given(body).split('\n').map((l) => (l.trim() ? `${l.replace(/[.!]$/, '')} *!` : l)).join('\n') : typeof first === 'object' ? (/=>/.test(body.instructions) ? first.fix : first.all) : n === 1 ? first : second) });
  await b.ask(wish);
  return b;
}

if (require.main === module) {
  const names = process.argv.slice(2);
  require('../src/main/text/wishes').understand('Make this friendlier'); // the rules get ready once
  (async () => {
    for (const [name, run] of Object.entries(parts)) if (!names.length || names.includes(name)) await run();
    for (const f of over) f();
    process.exit();
  })();
}

module.exports = { desk, slip, wanted, given };
