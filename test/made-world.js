'use strict';
// A pretend PC on which several things are made in several programs at once, in made-up time: the session, the coordinator, the
// jobs, the tools' part, the critic and the shelf are Bob's own; the programs, and what a model writes, are not. For
// test/together-90.test.js and test/together-bench.js.
//
// What is assumed of the rest of the world:
// - A model answers after 0.9 s and then writes 110 tokens a second, the small one 180. What it thinks first ("low": 120 tokens) takes
//   as long as what it writes. The server keeps a cache as OpenAI describes it (Server of cost-bench.js).
// - A program takes as long as PROGRAMS says, each time. A source is as long as the ones that the real tools get, and so is the brief.
// - A picture of what came out is 1024 x 768 when it goes to the model.
// - On the screen (as up to 8.3) a thing takes as many turns as SCREEN says, each with a new picture. That is a guess, and a low one:
//   nobody models a fox with the mouse in 24 looks.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { mock } = require('node:test');
const { Server, textTokens } = require('./cost-bench'); // before the time is made up: it holds on to the clock
const { pass } = require('./tasks-world');
const { bob } = require('./crew-rig');
const { Craft } = require('../src/main/craft');
const planner = require('../src/main/crew/plan');

const FIRST = 900, EACH = { 'gpt-6-luna': 1000 / 180 }, USUAL = 1000 / 110, THINKING = { none: 0, low: 120, medium: 400 }; // ms
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const WORDS = 'light shape edge tone group value scale layer point curve colour frame beat note step line weight space order side'.split(' ');
/** So many tokens of words that differ. */
const prose = (n, seed = 1) => { let out = ''; for (let i = 0; i < n; i++) out += `${WORDS[(i * 7 + seed * 3 + Math.floor(i / 13)) % WORDS.length]}${i % 11 === 10 ? '.\n' : ' '}`; return out.trim(); };

// key: [name, what it is for, seconds in the program, tokens of a source, tokens of its brief, files, kind of the first one]
const PROGRAMS = {
  blender: ['Blender', /\b(?:blender|3d|low-poly|render(?!s? of (?:it|the))|sculpt)\b|\bmodel (?:of|the (?!prices|data))|^model /i, 18, 2200, 3300, ['fox.blend', 'fox.png'], 'model', 'model'],
  music: ['the music studio', /\b(?:beat|song|track|melody|jingle|soundtrack|loop|bassline)\b/i, 5, 1100, 2900, ['beat.wav', 'beat.mid'], 'sound', 'sound'],
  picture: ['the picture studio', /\b(?:poster|flyer|logo|banner|cover|thumbnail|diagram|infographic)\b/i, 3, 1300, 2600, ['poster.png'], 'picture', 'picture'],
  slides: ['the slide studio', /\b(?:slides?|deck|presentation)\b/i, 4, 1900, 3000, ['deck.pptx'], 'slides', 'slides'],
  film: ['the film studio', /\b(?:video|film|trailer|reel)\b/i, 22, 800, 2700, ['film.mp4'], 'film', 'film'],
  chart: ['Jupyter', /\b(?:notebook|chart|plot|flash ?cards)\b/i, 6, 700, 2200, ['chart.png'], 'picture', 'chart'],
};
const MAKES = { blender: '3D models, scenes, renders, animations', music: 'songs, beats, melodies, MIDI', picture: 'posters, logos, pictures', slides: 'slides, presentations', film: 'videos, film edits', chart: 'charts, notebooks, analyses of data' };
const SCREEN = { blender: 24, music: 20, picture: 14, slides: 12, film: 20, chart: 10, into: 6, other: 8 };
const SETTLES = 600; // ms until the screen is still after a click
const LONG = { essay: 950, story: 900, caption: 60, research: 420, other: 500 }; // tokens of what is written

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(Object.assign(new Error('aborted'), { code: 'aborted' }));
  const timer = setTimeout(() => { signal?.removeEventListener('abort', off); resolve(); }, ms), off = () => { clearTimeout(timer); reject(Object.assign(new Error('aborted'), { code: 'aborted' })); };
  signal?.addEventListener('abort', off, { once: true });
});

/** A tool that writes its source down, after the time that its program takes. */
function tool(key, log) {
  const [name, wants, seconds, , brief, files, kind, critic] = PROGRAMS[key];
  return {
    key, name, makes: MAKES[key], critic, find: { places: [] }, asks: '', missing: `${name} isn’t on this PC.`, alone: false,
    brief: `How to work with ${name}.\n${prose(brief, key.length)}`, wants: (t) => wants.test(t), follows: () => true, check: () => [],
    async make({ source, dir, run, inputs = [], program }) {
      const at = Date.now();
      await run(program.file, [String(seconds * 1000)]);
      log.push({ key, from: at, to: Date.now(), inputs: inputs.map((i) => i.name) });
      for (const f of files) fs.writeFileSync(`${dir}/${f}`, f.endsWith('.png') ? PNG : `${source}\n${f}`);
      fs.writeFileSync(`${dir}/look.png`, PNG);
      return { files: files.map((f) => ({ path: `${dir}/${f}`, what: f.endsWith('.png') ? 'a picture of it' : 'the thing itself', kind: f.endsWith('.png') ? 'picture' : f.endsWith('.mid') ? 'midi' : kind })), pictures: [`${dir}/look.png`], facts: { parts: 12 + source.length % 7 }, notes: [] };
    },
  };
}

/** What a model would write. @returns the text, or null for a job on the screen */
function writes(body, state) {
  const all = body.input.map((m) => (m.content || m.output || []).map?.((c) => c.text || '').join('\n') || ''), text = all.join('\n'), head = all[0] || '', last = all.at(-1);
  const expert = /You are Bob's expert for ([^.]+)\./.exec(head)?.[1];
  if (/You are an outside examiner/.test(head)) return `points: ${[...head.matchAll(/^(\w+)\b[^\n]*/gm)].slice(0, 0).join('')}\nscore: 8.2\nwrong: edges: a little hard > soften them\nthan before: better\nlost: none`;
  if (expert) {
    const key = Object.keys(PROGRAMS).find((k) => PROGRAMS[k][0] === expert), [, , , tokens] = PROGRAMS[key], project = /^Go on with “/m.test(all[1] || '');
    const change = '```change\n<<<<\nfirst line\n====\nfirst line\n' + prose(120, state.n) + '\n>>>>\n```';
    if (/That did not work/.test(last)) return change;
    if (/It ran\./.test(last)) return state.looked[text.length] ? 'score: 9\nwrong: nothing\ndone It is ready.' : ((state.looked[text.length] = 1), `score: 6.5\nwrong: edges: too hard > soften them\n${change}`);
    if (project) return change;
    return `title: ${(/Asked for: (?:[a-z]+ )?(?:me )?(?:an? |the )?([^.\n]{3,40})/i.exec(all[1])?.[1] || key).trim()}\n\`\`\`\nfirst line\n${prose(tokens, key.length + 5)}\n\`\`\``;
  }
  if (/split|takes? a request apart|number \| /i.test(head) && state.plan) return state.plan;
  const asked = (all[1] || last).slice(0, 600), kind = /\b(essay|article|report)\b/i.test(asked) ? 'essay' : /\b(story)\b/i.test(asked) ? 'story' : /\bcaption\b/i.test(asked) ? 'caption' : /\b(?:research|find|compare|best|cheapest)\b/i.test(asked) ? 'research' : 'other';
  return `Here is what you wanted.\n\n# ${kind[0].toUpperCase()}${kind.slice(1)}\n\n${prose(LONG[kind], 3).replace(/\.\n/g, (m, i) => (i % 5 ? '. ' : '.\n\n'))}${kind === 'research' || /\breport\b/i.test(asked) ? '\n\n## Sources\n- [One](https://example.com/one)\n- [Two](https://example.org/two)' : ''}`;
}

const KIND = /\b(?:(essay|article|report)|(story)|(caption))\b/i;
/** What the old way does for a wish in front: a look and a click each, or a text of so many tokens that is typed. @returns ['click', 'click', 950, …] */
function looks(text) {
  const out = [], clicks = (n) => out.push(...Array(n).fill('click'));
  for (const part of text.split('\n')[0].split(/,\s*(?:and )?|\b(?:and|then|while you)\b/i).map((p) => p.trim()).filter((p) => p.length > 4)) {
    const p = Object.keys(PROGRAMS).find((k) => PROGRAMS[k][1].test(part)), written = /^(?:write|draft)\b/i.test(part) && KIND.exec(part);
    if (/^(?:put|insert|add|place|import|open|load)\b/i.test(part)) clicks(SCREEN.into);
    else if (written) { clicks(2); out.push(LONG[written[1] ? 'essay' : written[2] ? 'story' : 'caption']); }
    else if (p) clicks(SCREEN[p]);
    else if (!out.length) clicks(SCREEN.other); // words that only go on with the part before take no time of their own
  }
  return out;
}

/**
 * @param o { level: 'cheapest' | 'balanced' | 'best', tools: which of PROGRAMS are here, before: Bob as he was, without tools, plan: what the planner would answer,
 *   real: { key: one of Bob's own tools instead of the pretend one }, says: (what the model is told) => its answer, or '' for the usual one }
 */
async function world(t, { level = 'balanced', tools = Object.keys(PROGRAMS), before = false, plan = '', more = {}, real = {}, says = null } = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1.75e12 });
  const after = [], b = await inTime(bob({ after: (f) => after.push(f) }, { ends: 'all' })); // what he tells of a job that ends is looked at here
  const values = { budget: 100, pace: { cheapest: 'saver', balanced: 'smart', best: 'best' }[level], ...more }, { settings } = b.ctx, { get } = settings;
  Object.assign(settings, { get: (k) => (k in values ? values[k] : get(k)), set: (p) => Object.assign(values, p) });
  const server = new Server(), made = [], state = { n: 0, looked: {}, plan }, asked = [], shots = { n: 0 };
  if (!before) {
    b.ctx.craft = new Craft({
      tools: new Map(tools.map((k) => [k, real[k] || tool(k, made)])), finder: { where: async (x) => ({ file: `${x.key}.exe` }) },
      run: async (file, [ms], { signal } = {}) => (await sleep(Number(ms), signal), { code: 0, out: '', err: '' }),
    });
    await b.ctx.craft.look();
    b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  }
  b.screen.grab = async () => ({ w: 1280, h: 720, screens: 1, index: 1, dataUrl: `img:1280:720:${shots.n}`, look: new Uint8Array(400).fill(shots.n * 37 % 250) });
  b.input.windows = [{ id: 7, title: 'Studio', exe: 'studio', front: true }];
  b.input.click = async () => { shots.n++; await sleep(SETTLES); };
  b.input.type = async () => { shots.n++; await sleep(SETTLES); };
  let left = [], of = '';
  b.agent.socket.create = async (body, { onDelta, aside, signal, beforeSend }) => {
    beforeSend?.();
    const from = Date.now(), parts = (body.input || []).flatMap((i) => (Array.isArray(i.content) ? i.content : i.output || []));
    state.n++;
    let text;
    if (aside) text = says?.(JSON.stringify(body.input)) || writes(body, state);
    else {
      const wish = b.agent.wish || b.talk.jobs.current?.text || '';
      if (wish !== of) [of, left] = [wish, looks(wish)]; // a conversation that begins a fresh page is still about the same
      if (b.agent.ledger) b.agent.ledger.gain = b.agent.ledger.turns; // the pretend screen has nothing on it that could show how far he is
      const now = left.shift();
      text = now === 'click' ? `click ${100 + (state.n * 13) % 900} ${120 + (state.n * 7) % 500} Tool ${state.n}\nlook` : now ? `type ${prose(now, 4).replace(/\n/g, '\\n')}\nlook` : 'done That is done.';
    }
    const pictures = parts.filter((c) => c.image_url).length, priced = { ...body, input: body.input.map((i) => ({ ...i, ...(Array.isArray(i.content) && { content: i.content.map((c) => (/^data:/.test(c.image_url || '') ? { ...c, image_url: `img:${c.detail === 'low' ? '640:480' : '1024:768'}:${state.n}` } : c)) }) })) };
    const reply = server.answer(priced, text), each = EACH[body.model] || USUAL, effort = body.input.findLast((i) => i.type === 'configuration_update')?.reasoning.effort || body.reasoning?.effort;
    const mine = { at: from, aside: !!aside, model: body.model, pictures, text, body };
    asked.push(mine);
    await sleep(FIRST + (THINKING[effort] || 0) * each, signal);
    for (const line of text.match(/[^]{1,400}/g)) { await sleep(textTokens(line) * each, signal); onDelta(aside ? 'text' : 'tool', line); }
    if (!aside) onDelta('written', '');
    mine.to = Date.now();
    return { ...reply, output: aside ? [{ type: 'message', content: [{ text }] }] : [{ type: 'custom_tool_call', call_id: `c${reply.id}` }] };
  };
  const told = [];
  b.talk.on('caption', (c) => ['done', 'say'].includes(c.kind) && told.push({ at: Date.now(), ...c }));
  const { jobs } = b.talk, idle = () => !b.agent.running && !b.talk.busy && !jobs.asides.length && !jobs.queue.length && !jobs.held.length && !jobs.saying && !jobs.planning.size;
  const over = async (most = 40 * 60e3) => { let still = 0; assert.ok(await pass(() => (still = idle() ? still + 1 : 0) > 60, most), 'the jobs should have come to an end'); };
  return {
    ...b, values, server, made, state, asked, told, jobs, craft: b.ctx.parts.craft, shots, over, pass: (ok, most = 10 * 60e3) => pass(ok, most), sleep,
    /** Says something, and lets the time pass until he has answered. */
    async tell(text) { const p = b.talk.submit(text); let done = false; p.then(() => (done = true), () => (done = true)); await pass(() => done, 60e3); return told.at(-1)?.text || ''; },
    usd: () => server.bills.reduce((n, x) => n + x.usd, 0),
    tokens: () => server.bills.reduce((n, x) => ({ in: n.in + x.total, cached: n.cached + x.cached, out: n.out + x.out }), { in: 0, cached: 0, out: 0 }),
    async end() { b.talk.end?.(); planner.maker = null; mock.timers.reset(); for (const f of after.reverse()) await f(); },
  };
}
/** Awaits something while the made-up time goes on. */
async function inTime(p) {
  let out, bad, done = false;
  p.then((v) => { out = v; done = true; }, (e) => { bad = e; done = true; });
  await pass(() => done, 60e3);
  if (bad) throw bad;
  return out;
}

module.exports = { world, inTime, PROGRAMS, SCREEN, looks, prose };
