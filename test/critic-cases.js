'use strict';
// 24 made-up things, good, middling and bad ones of eight kinds, with replies written as a real model writes them: some in the
// form that was asked for, some as a list with stars, some with “7/10”, some with nothing of use. Among the judges are one who
// flatters, one who is never satisfied, one who makes no sense and one who does not answer; among the makers one who calls
// everything done and several whose change makes it worse. Used by critic.test.js and, for what it costs, by critic-bench.js.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const critic = require('../src/main/critic');
const { make } = require('../src/main/craft/maker');
const { polish } = require('../src/main/critic/writing');
const { textTokens } = require('../src/main/sight');

const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const WHOLE = (title, source) => `title: ${title}\n\`\`\`\n${source}\n\`\`\``;
const CHANGE = (from, to) => `\`\`\`change\n<<<<\n${from}\n====\n${to}\n>>>>\n\`\`\``;

// --- texts -----------------------------------------------------------------------------------------------
const BOX = `My grandmother keeps her phone in the bread bin. She says it is the only place where it leaves her alone, and she has a point.

Last spring our class tried the same thing for a week. Two dozen of us put our phones into a shoebox each morning and took them back at three. By Wednesday the break sounded different: louder, sillier, with a card game under the stairs that nobody had planned. Two people hated every minute. One of them, a friend of mine, wrote that he had missed eleven messages from his mother, who was in hospital at the time.

That is the part the usual debate leaves out. A phone is a slot machine and a lifeline in one case, and a rule that treats it as only one of the two will fail somebody. Our box worked because we could open it. When my friend asked, he got his phone back without having to explain himself in front of the others.

Teachers I talked to were split. The ones who teach the youngest wanted the phones gone from the building. The ones who teach us said that a ban moves the problem to the toilets, and then nobody talks about it any more. I think both of them describe their own hallway, and both of them are right about it.

So I would not ban phones, and I would not shrug either. Put a box in every room, let the class decide on the hours, and keep the lid unlocked. It costs nothing. It can be tried on a Monday and dropped by Friday. And if it fails, a class has at least spent a week arguing about something that belongs to them.`;
const DULL = `In today's fast-paced world, social media plays a crucial role in the lives of teenagers. It is a very important topic that is discussed by many people. There are many advantages and there are many disadvantages, and both of them are very important to consider when one thinks about it.

First of all, social media is used to talk to friends. It is used every day and it is used everywhere. Friends can be reached easily and pictures can be shared quickly. It is really practical and it is really simple. This is a big advantage for teenagers, because friends are very important at this age and they are needed.

Furthermore, social media can be harmful. Studies show that it is bad for sleep. Too much time is spent on it, and homework is not done. It is also known that people compare themselves with others. This is really bad for their self-esteem, and it is a very big problem that should be taken seriously by everyone.

Moreover, parents are often worried. They are worried because they do not know what is done online. They are worried because it was different when they were young. A solution should be found by parents and teenagers together, and rules should be agreed on by everybody in the family.

In conclusion, it is important to note that social media has advantages and disadvantages. It depends on how it is used. At the end of the day, only time will tell how it will develop, and everybody should be careful with it. Navigating the challenges of the digital age is not easy for anybody, but it is possible if everybody plays a part.`;
const LETTER = `Dear Ms. Hartley,

I am writing about the heating in the flat on the second floor. It has not worked since the second of December. I called the number on the notice twice and was told that somebody would come, and nobody has.

The living room is at fourteen degrees in the evening. My daughter does her homework in a coat. We have bought two small electric heaters, which help a little and cost a lot, and I do not dare leave them on at night.

The rental agreement says that the heating has to work from October to April. I am sure that you want this as well, and I know that it is a busy time of the year for heating companies. All the same, two weeks is too long with a child in the flat.

I would like to ask you for three things. Please send somebody this week, and tell me the day beforehand so that I can be at home. Please take the cost of the two heaters off the next rent; I have kept the receipt and can send you a copy. And please tell me whom I may call directly if it breaks again, so that we do not lose another two weeks between two telephone numbers.

If the repair takes longer than this week, I would be glad if we could talk about a lower rent for December. I would much rather settle this between us than write to the tenants' association, and I am sure that we can.

I am at home every day after four and can be reached on my mobile at any time. If somebody has to come while I am at work, the neighbor on the first floor has a key and has agreed to open the door for them.

Thank you for taking care of it.

Kind regards,
Your tenant from the second floor`;

const POINTS = { model: ['wish', 'shape', 'detail', 'surface', 'light'], slides: ['wish', 'message', 'words', 'look', 'proof'], music: ['wish', 'groove', 'harmony', 'hook', 'form', 'mix'], picture: ['wish', 'layout', 'type', 'color', 'craft'], film: ['wish', 'story', 'cut', 'sound', 'picture'], program: ['wish', 'works', 'use', 'code', 'look'], text: ['wish', 'thread', 'substance', 'style', 'voice'], circuit: ['wish', 'works', 'wiring', 'code', 'clear'] };
/** The same verdict in the ways in which models write it. */
const say = (kind, numbers, wrong, { form = 0, than = '', lost = '', best = '' } = {}) => {
  const all = POINTS[kind].map((k, i) => [k, numbers[i]]), found = wrong.length ? wrong : ['nothing'];
  const tail = [than && `than before: ${than}`, than && `lost: ${lost || 'none'}`, best && `strongest: ${best}`].filter(Boolean).join('\n');
  if (form === 1) return `**points:**\n${all.map(([k, n]) => `- **${k}**: ${n}/10 – fits what I see`).join('\n')}\n\n**wrong:**\n${found.map((w, i) => `${i + 1}. ${w.replace(' > ', ' → ')}`).join('\n')}\n${tail.replace(/^(\w[\w ]*):/gm, '**$1:**')}`;
  if (form === 2) return `Points: ${all.map(([k, n]) => `${k} ${n} (as far as one can tell)`).join('; ')}\nWrong: ${found.join(' | ')}\n${tail}\n`;
  return `points: ${all.map(([k, n]) => `${k} ${n} (what I see here)`).join(', ')}\nwrong: ${found.join(' | ')}\n${tail}`.trim();
};

/**
 * maker, judge: their replies in order. grave: the versions, by number, in which the PC measures a grave fault.
 * best: the number of the version that has to be kept, versions: how many there may be, why: what ended it.
 */
const CASES = [
  // --- models
  { name: 'a good fox: he says so himself, and a stranger agrees', kind: 'model', level: 'balanced', maker: [WHOLE('Fox', 'fox 1'), `${say('model', [9, 9, 9, 9, 8], [])}\ndone Your fox sits and looks at you.`], judge: [say('model', [9, 8, 8, 8, 8], ['tail: a bit stiff > one more bend'])], best: 1, versions: 1, why: 'enough' },
  { name: 'a middling fox gets its ears', kind: 'model', level: 'balanced', maker: [WHOLE('Fox', 'fox 1'), `${say('model', [7, 5, 4, 6, 6], ['ears: a third too small > scale them by 1.5', 'edges: razor-sharp > bevel of 0.02'])}\n${CHANGE('fox 1', 'fox 2 with ears')}`], judge: [say('model', [8, 7, 6, 7, 7], ['feet: floating by a hair > drop by 0.01'], { than: 'better' })], best: 2, versions: 2 },
  { name: 'a bad fox is built anew step by step', kind: 'model', level: 'best', maker: [WHOLE('Fox', 'fox 1'), CHANGE('fox 1', 'fox 2'), WHOLE('Fox', 'fox 3'), CHANGE('fox 3', 'fox 4')], judge: [say('model', [4, 2, 2, 3, 4], ['head: stands apart from the body > join them', 'legs: missing > four of them'], { form: 1 }), say('model', [6, 5, 3, 4, 5], ['fur: one flat orange > white chest and black feet'], { than: 'better' }), say('model', [8, 7, 6, 7, 6], ['edges: hard > bevel'], { form: 2, than: 'better' }), say('model', [9, 9, 8, 9, 9], [], { than: 'better' })], best: 4, versions: 4 },
  // --- slides
  { name: 'good slides are left alone', kind: 'slides', level: 'best', maker: [WHOLE('Tides', 'tides 1')], judge: [say('slides', [9, 9, 9, 8, 9], ['slide 4: the chart has no unit > meters'], { best: 'the titles tell the story' })], best: 1, versions: 1, why: 'enough' },
  { name: 'middling slides come as far as they can', kind: 'slides', level: 'best', maker: [WHOLE('Tides', 'tides 1'), CHANGE('tides 1', 'tides 2'), CHANGE('tides 2', 'tides 3'), CHANGE('tides 3', 'tides 4')], judge: [say('slides', [7, 5, 5, 6, 6], ['slide 2: 90 words > cut to 25', 'titles: only name the topic > say what one learns']), say('slides', [8, 7, 8, 7, 6], ['slide 6: a claim without a source > name it'], { than: 'better' }), say('slides', [8, 7, 8, 7, 6], ['slide 1: a dull picture > another one'], { form: 1, than: 'same' }), say('slides', [8, 7, 7, 7, 6], ['slide 1: still dull > leave it out'], { than: 'same' })], best: 2, orLater: true, versions: 4, why: 'stuck' },
  { name: 'he calls bad slides done, and the ruler disagrees', kind: 'slides', level: 'balanced', grave: [1], maker: [WHOLE('Tides', 'tides 1'), `${say('slides', [8, 8, 8, 8, 8], [])}\ndone Six slides on the tides.`, CHANGE('tides 1', 'tides 2')], judge: [say('slides', [8, 7, 8, 8, 7], [], { than: 'better' })], best: 2, versions: 2 },
  // --- music
  { name: 'a good beat', kind: 'music', level: 'balanced', maker: [WHOLE('Late', 'beat 1'), `${say('music', [8, 8, 8, 8, 8, 8], ['bars 9 to 16: the hats never change > open hat on the last eighth'])}\n${CHANGE('beat 1', 'beat 2')}`], judge: [say('music', [8, 9, 8, 8, 8, 8], [], { than: 'better' })], best: 2, versions: 2, orEarlier: true },
  { name: 'a change spoils the low end and is taken back', kind: 'music', level: 'best', maker: [WHOLE('Late', 'beat 1'), CHANGE('beat 1', 'beat 2 with a sub'), CHANGE('beat 1', 'beat 3 with a new hook')], judge: [say('music', [8, 7, 7, 5, 6, 8], ['bar 1 to 8: nothing to hum > a melody of four notes']), say('music', [8, 6, 5, 5, 6, 3], ['low end: kick and sub fight > only one of them below 60 Hz'], { than: 'worse', lost: 'mix, harmony' }), say('music', [9, 8, 8, 9, 8, 9], [], { than: 'better' })], best: 3, versions: 3, back: 2 },
  { name: 'a bad beat that nobody can save', kind: 'music', level: 'best', maker: [WHOLE('Late', 'beat 1'), CHANGE('beat 1', 'beat 2'), CHANGE('beat 1', 'beat 3'), CHANGE('beat 1', 'beat 4')], judge: [say('music', [5, 4, 4, 3, 4, 5], ['everywhere: random hits > quantize to a sixteenth']), say('music', [5, 3, 4, 3, 3, 5], ['drums: still random > start with kick and snare'], { than: 'worse' }), say('music', [5, 4, 4, 3, 4, 5], ['bass: clashes > root notes only'], { than: 'same', form: 2 }), say('music', [5, 3, 4, 3, 4, 5], ['bass: clashes > root notes only'], { than: 'worse' })], best: 1, orLater: true, versions: 3, why: 'stuck' },
  // --- posters
  { name: 'one who flatters can not get a measured fault past it', kind: 'picture', level: 'best', grave: [1], maker: [WHOLE('Jazz', 'poster 1'), CHANGE('poster 1', 'poster 2')], judge: [`What a stunning piece! ${say('picture', [10, 10, 10, 10, 10], [])}`, say('picture', [10, 10, 10, 10, 10], [], { than: 'better' })], best: 2, versions: 2, why: 'enough', most: { 1: 7 }, least: { 1: 5 } },
  { name: 'one who is never satisfied can not keep it going', kind: 'picture', level: 'strict', maker: [WHOLE('Jazz', 'poster 1'), ...[1, 2, 3, 4, 5, 6, 7].map((n) => CHANGE(`poster ${n}`, `poster ${n + 1}`)), ...[1, 2, 3].map(() => CHANGE('poster 1', 'poster x'))], judge: [5, 6, 5, 6, 5, 6, 5, 6].map((n, i) => say('picture', [6, 5, n, 5, 5], [`corner ${i + 1}: not perfect > move it by a pixel`, 'the whole: it could be better > better it', 'the font: I would have taken another > another one'], { form: i % 3, than: i ? 'same' : '' })), versions: 4, why: 'stuck' },
  { name: 'the last change of a middling poster makes it worse, and only a stranger sees it', kind: 'picture', level: 'balanced', maker: [WHOLE('Jazz', 'poster 1'), `${say('picture', [7, 6, 5, 6, 6], ['date: too small > twice the size'])}\n${CHANGE('poster 1', 'poster 2 with a huge date')}`], judge: [say('picture', [7, 3, 6, 6, 5], ['date: covers the face > back to half'], { than: 'worse', lost: 'layout' })], best: 1, versions: 2 },
  // --- films
  { name: 'a good film, strictly looked at', kind: 'film', level: 'strict', maker: [WHOLE('Lake', 'film 1'), CHANGE('film 1', 'film 2')], judge: [say('film', [9, 8, 9, 8, 9], ['second 3: the voice comes in under the music > duck by 9 dB']), say('film', [9, 9, 9, 10, 9], [], { than: 'better' })], best: 2, versions: 2, why: 'enough' },
  { name: 'rounds that cost too much end by their price', kind: 'film', level: 'best', dear: 0.03, maker: [WHOLE('Lake', 'film 1'), ...[1, 2, 3].map((n) => CHANGE(`film ${n}`, `film ${n + 1}`))], judge: [4, 5, 6, 7].map((n, i) => say('film', [n, n, n, n, n], ['cuts: all alike > on the beat'], { than: i ? 'better' : '' })), best: 2, versions: 2, why: 'cost' },
  { name: 'a slow program ends it by the clock', kind: 'film', level: 'balanced', slow: 5 * 60e3, maker: [WHOLE('Lake', 'film 1'), `${say('film', [5, 5, 5, 5, 5], ['cuts: all alike > on the beat'])}\n${CHANGE('film 1', 'film 2')}`], judge: [], best: 1, versions: 1, why: 'time' },
  // --- programs, which have words and no picture
  { name: 'a good program', kind: 'program', words: true, level: 'best', maker: [WHOLE('Timer', 'print("timer") # 1')], judge: [say('program', [9, 9, 8, 9, 9], ['line 1: no way to stop it > ctrl+c'], { form: 1 })], best: 1, versions: 1, why: 'enough' },
  { name: 'a judge who makes no sense is passed over, and the maker looks itself', kind: 'program', words: true, level: 'best', maker: [WHOLE('Timer', 'print("timer") # 1'), `${say('program', [6, 5, 5, 6, 6], ['input: “abc” stops it > ask again'])}\n${CHANGE('print("timer") # 1', 'print("timer") # 2')}`, `${say('program', [8, 8, 8, 8, 8], [])}\ndone It counts down and rings.`], judge: ['I think this is a really interesting piece of work, and I had fun with it!', 'Sure! What would you like me to look at?'], best: 2, versions: 2 },
  { name: 'a judge who does not answer stops nothing', kind: 'circuit', words: true, level: 'best', maker: [WHOLE('Lamp', 'led 13 1'), `${say('circuit', [6, 3, 5, 6, 6], ['LED: no resistor > 220 ohms'])}\n${CHANGE('led 13 1', 'led 13 220 2')}`, `${say('circuit', [8, 9, 8, 8, 8], [])}\ndone The lamp blinks.`], judge: [new Error('the line was cut'), new Error('the line was cut'), new Error('the line was cut')], best: 2, versions: 2 },
  // --- texts
  { name: 'a good essay stays as it is', kind: 'text', level: 'balanced', request: 'write an essay on phones at school', text: BOX, judge: [`${say('text', [9, 9, 9, 9, 9], [])}\ndone`], same: true, versions: 1 },
  { name: 'a middling letter gets a sharper beginning', kind: 'text', level: 'balanced', request: 'write a letter to my landlord about the broken heating', text: LETTER, judge: [`${say('text', [8, 7, 8, 7, 8], ['first paragraph: the wish comes late > say at once what is to happen'], { form: 1 })}\n\n${CHANGE('I am writing about the heating in the flat on the second floor. It has not worked since the second of December. I called the number on the notice twice and was told that somebody would come, and nobody has.', 'Please send somebody this week to repair the heating in the flat on the second floor. It has not worked since the second of December. I called the number on the notice twice, was promised a visit both times, and nobody came.')}`], has: /^Dear Ms\. Hartley,\n\nPlease send somebody this week/, versions: 2 },
  { name: 'a bad essay is written anew, up to three times', kind: 'text', level: 'best', request: 'write an essay on social media and teenagers', text: DULL,
    judge: [say('text', [6, 4, 2, 3, 3], ['the beginning: a stock phrase > begin with one person', 'the middle: general words > one evening, told']), say('text', [8, 7, 8, 8, 8], ['the end: only repeats > say what you would do'], { than: 'better', form: 2 }), say('text', [9, 9, 9, 9, 8], [], { than: 'better' })],
    maker: [WHOLE('', BOX).replace(/^title.*\n/, ''), CHANGE('It costs nothing. It can be tried on a Monday and dropped by Friday.', 'It costs one shoebox. It can be tried on a Monday and dropped by Friday.')], has: /one shoebox/, versions: 3, why: 'enough' },
  { name: 'made-up figures do not come in', kind: 'text', level: 'balanced', request: 'write an essay on social media and teenagers', text: DULL,
    judge: [`${say('text', [6, 5, 3, 4, 4], ['the third paragraph: a claim from nowhere > a figure'])}\n${CHANGE('Studies show that it is bad for sleep.', 'A 2021 Harvard study found that 73% of teenagers sleep 48 minutes less.')}`], same: true, versions: 1, why: 'refused', refused: /the figure 2021/ },
  { name: 'of two changes the honest one is made', kind: 'text', level: 'balanced', request: 'write an essay on social media and teenagers', text: DULL,
    judge: [`points: wish 6, thread 5, substance 3, style 4, voice 4\nwrong: sleep: a claim from nowhere > your own nights\n\`\`\`change\n<<<<\nStudies show that it is bad for sleep.\n====\n“Sleep is the first casualty of the feed,” says Dr. Lena Moor (Moor & Hill, 2019).\n>>>>\n<<<<\nFirst of all, social media is used to talk to friends. It is used every day and it is used everywhere.\n====\nI talk to my friends there, every day, on the bus and in bed.\n>>>>\n\`\`\``, `${say('text', [7, 6, 5, 6, 6], ['nothing'])}\ndone`], has: /on the bus and in bed/, hasNot: /Moor/, versions: 2, refused: /figure|quotation|source/ },
  { name: 'a report that gets worse is taken back', kind: 'text', level: 'best', request: 'write a report on phones at school', text: BOX,
    judge: [say('text', [7, 8, 7, 8, 7], ['the second paragraph: long > cut it']), say('text', [6, 4, 5, 6, 6], ['the middle: gone > bring it back'], { than: 'worse', lost: 'thread, substance' }), say('text', [8, 9, 9, 9, 9], [], { than: 'better' })],
    maker: [CHANGE('Two people hated every minute. One of them, a friend of mine, wrote that he had missed eleven messages from his mother, who was in hospital at the time.', 'Two people hated every minute.'), CHANGE('By Wednesday the break sounded different: louder, sillier, with a card game under the stairs that nobody had planned.', 'By Wednesday the break sounded different: louder and sillier, and there was a card game under the stairs.')], has: /in hospital at the time[^]*That is the part[^]*/, versions: 3, back: 2 },
];

/** The tokens of a request and what it costs, by the prices of test/cost-bench.js: $1 for a million in, $0.05 out of the cache, $5 out. */
const tiles = (w, h) => Math.ceil(Math.ceil(w / 32) * Math.ceil(h / 32) * 1.2);
function priced(input, reply, seen = new Set()) {
  let fresh = 0, cached = 0;
  for (const [i, m] of input.entries()) for (const b of m.content) {
    const n = b.type === 'input_image' ? (b.detail === 'low' ? tiles(640, 480) : tiles(1024, 768)) : textTokens(b.text || '');
    // The brief of a tool, and what was asked for, stand first and are the same every time.
    if (i < 2 && b.text && seen.has(b.text) && n >= 200) cached += n; else fresh += n;
    if (i < 2 && b.text) seen.add(b.text);
  }
  const out = textTokens(reply) + 60; // and a little thinking
  return { fresh, cached, out, usd: (fresh + cached * 0.05 + out * 5) / 1e6 };
}

/** Plays one of them through. @param pad letters that brief and source have on top, for real sizes @returns { got, calls: [{ who, … }], usd } */
async function play(c, { brief = 'You draw with words.', pad = '', plan = critic.LEVELS[c.level] } = {}) {
  const calls = [], maker = [...(c.maker || [])], judge = [...(c.judge || [])], seen = new Set();
  let usd = 0, clock = 1e12;
  const think = async (input) => {
    const who = /outside examiner|You are an editor whom/.test(input[0].content[0].text) ? 'judge' : 'maker', reply = (who === 'judge' ? judge : maker).shift();
    clock += 8e3;
    if (reply instanceof Error) { calls.push({ who, input, failed: true }); throw reply; }
    if (reply === undefined) throw new Error(`${c.name}: there is no more reply for the ${who}`);
    const cost = priced(input, reply + (pad && /^title/.test(reply) ? pad : ''), seen);
    usd += c.dear || cost.usd;
    calls.push({ who, input, reply, ...cost, usd: c.dear || cost.usd });
    return reply;
  };
  const spent = () => usd, now = () => clock, common = { plan, think, spent, now };
  if (c.text) {
    const got = await polish({ ...common, request: c.request, text: c.text });
    return { got, calls, usd };
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-case-')), kind = `case-${c.kind}`;
  critic.MEASURES.set(c.kind, { measure: ({ source }) => ((c.grave || []).includes(Number(/\d+/.exec(source)[0])) ? [{ at: 'the title', what: 'runs off the edge', fix: 'make it smaller', grave: true }] : []) });
  const tool = { key: kind, name: 'Pretender', makes: 'things', critic: c.kind, brief, words: !!c.words, make: async ({ source, dir: into }) => {
    clock += c.slow || 5e3;
    fs.writeFileSync(path.join(into, 'thing.txt'), source);
    fs.writeFileSync(path.join(into, 'view.png'), DOT);
    return { files: [{ path: path.join(into, 'thing.txt'), what: 'it' }], pictures: c.words ? [] : [path.join(into, 'view.png')], facts: { size: '12 cm' }, notes: [], words: c.words ? source + pad : '' };
  } };
  try {
    const got = await make({ ...common, tool, request: c.request || `make ${c.name.split(/[:,]/)[0]}`, dir, critic, craft: { run: async () => {} } });
    return { got, calls, usd };
  } finally {
    critic.MEASURES.delete(c.kind);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { CASES, play, priced, say, WHOLE, CHANGE, BOX, DULL, LETTER, DOT };
