'use strict';
// Critic mode in the app: what they ask for and how it is answered, what the card shows, “fix the first two”, “no
// polishing”, their taste, what is kept and how it goes. The model is pretended; its replies are written like real ones.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { Craft } = require('../src/main/craft');
const planner = require('../src/main/crew/plan');
const { understand } = require('../src/main/critic/ask');
const { heard, keep, forKind } = require('../src/main/critic/taste');
const { say, WHOLE, CHANGE, BOX, DULL, DOT } = require('./critic-cases');

const PRETENDER = {
  key: 'pretend', name: 'Pretender', makes: 'pretend things', critic: 'picture', brief: 'You draw with words.', wants: (t) => /\bpretend thing\b/i.test(t), follows: (text) => /\b(?:darker|simpler|bigger)\b/.test(text),
  make: async ({ source, dir }) => {
    fs.writeFileSync(path.join(dir, 'thing.txt'), source);
    fs.writeFileSync(path.join(dir, 'view.png'), DOT);
    return { files: [{ path: path.join(dir, 'thing.txt'), what: 'it' }], pictures: [path.join(dir, 'view.png')], facts: { size: '12 cm' }, notes: [] };
  },
};
async function withCritic(t, { set = {}, window, dir } = {}) {
  const b = await bob(t, dir ? { dir } : {}), more = { ...set }, { get } = b.ctx.settings, sent = {}, captions = [];
  b.talk.on('caption', (c) => captions.push(c));
  Object.assign(b.ctx.settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  Object.assign(b.ctx, {
    craft: new Craft({ tools: new Map([[PRETENDER.key, PRETENDER]]) }), critic: window ? { window } : {}, listen: (_, channel, fn) => (sent[channel] = fn),
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (x) => x.toString() }, nativeImage: { createFromPath: () => ({ getSize: () => ({ width: 1, height: 1 }) }) } },
  });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  b.ctx.parts.critic = require('../src/main/parts/critic')(b.ctx);
  t.after(() => { planner.maker = null; require('../src/main/critic').shrink = null; });
  const asked = [], { create } = b.agent.socket; // every request that would cost something
  b.agent.socket.create = (body, how) => (asked.push(JSON.stringify(body)), create(body, how));
  return { ...b, captions, asked, critic: b.ctx.parts.critic, craft: b.ctx.parts.craft, sent, set: more, last: (kind = 'critic') => captions.findLast((c) => c.card?.type === kind) };
}
const POSTER = (n, wrong = ['date: too small > twice the size'], o) => say('picture', [n, n, n, n, n], wrong, o);

test('what they say when they want an honest opinion', () => {
  for (const [text, kind] of [['be a strict critic of this essay', 'text'], ['what would you improve about these slides', 'slides'], ['rate my beat', 'music'], ['rate my model', 'model'], ['rate my design', 'design'], ['tear it apart, be honest', 'any'], ['is this good enough for a client', 'any'],
    ['Bob, can you be brutally honest about my cover letter?', 'text'], ['roast my website', 'design'], ['critique this', 'any'], ['how would you rate my poster out of ten', 'picture'], ['what grade would my essay get?', 'text'], ['is this logo good enough to print', 'picture'], ['grade essay.docx', 'text'],
    ['what is wrong with my presentation', 'slides'], ['give me honest feedback on my mix, don’t hold back', 'music'], ['review my essay like a strict teacher', 'text'], ['would a client pay for this', 'any'], ['give the budget spreadsheet a critical review', 'sheet'], ['what do you think of my drawing', 'picture'], ['score this from 1 to 10', 'any'], ['look at my code critically', 'program'], ['how good is my photo', 'photo']]) {
    const w = understand(text);
    assert.ok(w?.do === 'judge', text);
    assert.equal(w.kind, kind, text);
  }
  assert.equal(understand('is this good enough for a client').use, 'a client');
  assert.equal(understand('grade essay.docx').name, 'essay.docx');
  assert.ok(understand('tear it apart, be honest').strict);
});

test('and what is about something else', () => {
  for (const text of ['rate this movie', 'what’s wrong with this', 'what’s wrong with my printer', 'rate this restaurant', 'is this good', 'is the milk still good', 'open my essay', 'be quiet', 'be strict', 'review the pull request', 'how can I improve my sleep', 'what is the score of the game', 'is this safe', 'check my email', 'read this page', 'what is missing on my shopping list', 'what do you think about cats',
    'grade 5 math worksheet', 'fix the first two', 'do them all', 'why only a 5', 'good as it is', 'no polishing', 'how strong is the wind', 'do you like music', 'what should I change in my diet', 'judge Judy', 'how good is this restaurant']) assert.equal(understand(text), null, text);
});

test('the many ways to ask for it, and what only sounds like it', () => {
  for (const text of [
    'can you tear my essay apart', 'what are the weaknesses of my essay', 'be my harshest critic', 'be brutal about my beat', 'how can I make my slides better', 'is my poster good', 'is my poster any good',
    'do you think my essay is good', 'do you think this is good enough to hand in', 'would you hand this in', 'am I ready to submit this', 'is this ready to submit', 'is this essay ready to hand in',
    'what would a professor say about my essay', 'what would my teacher say about this essay', 'give this a score', 'give my essay a grade', 'give me a score for my presentation', 'how many points would my essay get',
    'on a scale of one to ten how good is my logo', 'rate my presentation from 1 to 10', 'can you critique my design', 'please review my code strictly', 'point out everything wrong with my essay', 'find the weak spots in my essay',
    'find flaws in my argument', 'pick holes in my essay', 'what is bad about my poster', 'what do you honestly think of my website', 'I want your honest opinion on my cover letter', 'honest feedback on my beat please',
    'I need a second opinion on my logo', 'look at my slides as if you were an investor', 'judge my drawing', 'does my essay sound good', 'how does my beat look', 'is my mix good', 'is my model ready for a client',
    'act like a professor and grade my essay', 'pretend you are an art director and critique my poster', 'tell me what is wrong with my poster', 'tell me honestly how good my essay is', 'tell me how to improve my essay',
    'what should I improve in my essay', 'which part of my essay is the weakest', 'what could be better in my slides', 'any suggestions for my essay', 'how would you improve my poster', 'critique my portfolio',
    'be honest about my drawing', 'don’t sugarcoat it, how is my essay', 'is my resume good enough for google', 'be honest, is my beat any good', 'be honest and tell me what is wrong with my poster',
    'what would a client think of this', 'should I submit this essay',
  ]) assert.equal(understand(text)?.do, 'judge', text);
  for (const text of [
    'how can I make my computer faster', 'is my computer good', 'is my mic ready', 'is my meeting ready', 'what are the weaknesses of React', 'find flaws in my wall', 'rate my day', 'give this a try', 'give me a score update',
    'what would my teacher say', 'is this ready', 'would you do this', 'tell me what is wrong', 'tell me how to improve my English', 'any suggestions for dinner', 'find the weak spots in the enemy defence',
    'on a scale of one to ten how tired are you', 'is my file saved', 'is my email sent', 'does my mic work', 'is my document open', 'is my picture uploaded', 'is my code compiled', 'how does my calendar look',
    'what could be better than pizza', 'is my presentation tomorrow', 'is my resume attached', 'which part of Paris is the nicest', 'give my mom a call', 'review my calendar', 'be honest, do you like me',
    'be honest, are you human', 'tell me about my essay', 'how is my essay', 'how is my battery', 'tell me if it rains', 'do you think it will rain', 'would you say that again', 'can I print this', 'print this',
    'should I print this page', 'hand in my essay', 'submit my essay', 'find mistakes in my essay', 'what would you say to him', 'is my document ready', 'is the print ready', 'show me my slides', 'how to fix my printer',
    'what about my essay', 'any thoughts', 'any feedback from Dana', 'do you think so', 'is this photo good for my passport', 'act like a pirate', 'play my beat', 'play jazz', 'is this song by Queen', 'should I buy this',
    'are my friends ready to go', 'is dinner ready to be served', 'give me the score of the Suns game', 'how many points does LeBron have', 'how many points did the Suns get', 'is this good for my health',
  ]) assert.equal(understand(text), null, text);
});

test('what they say to a verdict', () => {
  const at = { verdict: true, working: true };
  for (const [text, what] of [['fix the first two', [1, 2]], ['Yes, do the first one', [1]], ['fix number 1 and 3', [1, 3]], ['fix all of them', 'all'], ['apply your suggestions', 'all'], ['fix the worst one', [1]], ['do the second and the third', [2, 3]]]) assert.deepEqual(understand(text, at), { do: 'fix', which: what }, text);
  assert.deepEqual([['why only a 5 for structure?', 'structure'], ['why is style so low', 'style'], ['why only 5', '']].map(([t]) => understand(t, at).point), ['structure', 'style', '']);
  assert.deepEqual(['better it once more', 'one more round', 'good as it is', 'leave it like that', 'just quick, no polishing', 'you don’t need to polish it'].map((t) => understand(t, at)?.do), ['again', 'again', 'good', 'good', 'hurry', 'hurry']);
  assert.equal(understand('fix the printer', at), null);
  for (const text of ['forget the first one', 'forget that', 'forget what I said', 'delete my essay', 'forget it', 'delete the first slide']) assert.equal(understand(text, at), null, text);
  assert.deepEqual(understand('forget the second one', { notes: true }), { do: 'forget', what: 'note', n: 2, say: '' });
  assert.deepEqual(['forget my taste', 'forget what I like in posters', 'delete everything you know about my taste', 'delete your verdict on the essay', 'delete all your verdicts'].map((s) => { const w = understand(s); return [w?.what, w?.kind]; }), [['taste', ''], ['taste', 'picture'], ['taste', ''], ['verdict', undefined], ['verdicts', undefined]]);
});

test('a strict verdict on a text: points, three things to better, and an offer', async (t) => {
  let asked = 0;
  const b = await withCritic(t, { window: async (kind) => (asked++, { title: 'Social media', kind: kind === 'any' ? 'text' : kind, words: DULL, pictures: [], files: [], file: '' }) });
  b.answers.push({ re: /outside examiner/, replies: [say('text', [6, 5, 3, 4, 4], ['the first sentence: a stock phrase > begin with one person', 'the third paragraph: a claim from nowhere > one of your own nights', 'the end: only repeats > say what you would do', 'the middle: passive > name who does it'], { best: 'the order is clear' })] });
  await b.talk.submit('be a strict critic of my essay');
  await until(() => b.last());
  const { card, text, acts } = b.last();
  assert.equal(asked, 1);
  assert.deepEqual([card.score, card.points.length, card.findings.length], ['4.5', 5, 3]);
  assert.deepEqual(card.points.map((p) => p.name), ['As asked', 'Structure', 'Substance', 'Style', 'Voice']);
  assert.match(text, /4\.5 out of 10\. The weakest place is the first sentence: a stock phrase\. Should I fix the first two\?/);
  assert.ok(acts.some((a) => a.label === 'Fix the first two' && a.send === 'island:critic'));
  const [job] = b.crew.past;
  assert.match(job.result, /## Better first\n1\. \*\*The first sentence\*\*: a stock phrase\. Begin with one person\./);
  assert.match(job.result, /This is an opinion, not a measurement\./);
  assert.equal(b.agent.offered?.request, 'Fix the first two');
  assert.ok(b.critic.inside.kept.manner.words > 200, 'how they write is known from now on, as figures');
  assert.ok(!JSON.stringify(b.critic.inside.kept.manner).includes('social'));
  // What was found is the ground of what comes next.
  await b.talk.submit('why only 5 for structure');
  assert.match(b.captions.at(-1).text, /^Structure got 5: what I see here\./);
  await b.talk.submit('fix the first two');
  await until(() => b.crew.past.length === 2);
  const told = b.crew.past[0].ask;
  assert.match(told, /a stock phrase[^]*a claim from nowhere/);
  assert.doesNotMatch(told, /only repeats/);
  assert.match(told, /do not send, submit or publish/);
});

test('what a judge can not see he does not pretend to', async (t) => {
  const b = await withCritic(t, { window: async () => ({ title: 'Night drive', kind: 'music', words: '', pictures: ['data:image/png;base64,AA=='], files: [], file: '', unheard: true }) });
  b.answers.push({ re: /outside examiner/, replies: [say('music', [6, 6, 6, 5, 4, 6], ['bars 1 to 32: the same all the way > drop out the drums at 17'])] });
  await b.talk.submit('rate my beat');
  await until(() => b.last());
  assert.match(b.asked[0], /You can not hear it/);
  assert.match(b.crew.past[0].result, /I can see the project but not hear it/);
  assert.ok(!b.last().acts.some((a) => /Fix/.test(a.label)), 'he can not mend a beat in their program');
  assert.ok(!b.agent.offered);
});

test('with nothing to judge he says what he needs, and pays nothing', async (t) => {
  const b = await withCritic(t, { window: async () => { throw Object.assign(new Error('I can’t find enough text there. Select it, and ask again.'), { plain: true }); } }), n = b.asked.length;
  await b.talk.submit('be a strict critic of this essay');
  assert.match(b.captions.at(-1).text, /Select it, and ask again/);
  assert.equal(b.asked.length, n);
});

test('a thing that he makes brings its points, its pictures and its rounds', async (t) => {
  const b = await withCritic(t, { set: { pace: 'best', ends: 'all' } });
  b.answers.push({ re: /outside examiner/, replies: [POSTER(5), POSTER(9, ['nothing'], { than: 'better' })] }, { re: /expert for Pretender/, replies: [WHOLE('Jazz', 'poster 1'), CHANGE('poster 1', 'poster 2')] });
  await b.talk.submit('make me a pretend thing for a jazz night');
  await until(() => b.last());
  const [p] = b.craft.list(), of = b.critic.of(p.id), { card, acts, text } = b.last();
  assert.equal(p.source, 'poster 2');
  assert.deepEqual([of.score, of.rounds.map((r) => r.score), of.points.length], [9, [5, 9], 5]);
  assert.ok(of.rounds.every((r) => fs.existsSync(r.picture) && r.url.startsWith('file:')));
  assert.deepEqual(card.pictures.map((x) => [x.label, x.score]), [['First version', '5'], ['Now', '9']]);
  assert.deepEqual(acts.map((a) => a.label), ['Open', 'Better it once more', 'Good as it is', 'See it all']);
  assert.match(b.crew.past[0].result, /I went over it once more, from 5 to 9 out of 10\. That is my own opinion\./);
  assert.ok(text);
  // “Better it once more”
  b.answers.push({ re: /Go on with “Jazz”/, replies: [CHANGE('poster 2', 'poster 3')] }, { re: /outside examiner/, replies: [POSTER(10, ['nothing'])] });
  await b.sent['island:critic']({ id: p.id, do: 'again' });
  await until(() => b.craft.list()[0].version === 2);
  assert.equal(b.craft.list()[0].source, 'poster 3');
  await until(() => b.critic.of(p.id).score === 10);
  // It goes when the thing goes, pictures too.
  const files = b.critic.of(p.id).rounds.map((r) => r.picture).filter(Boolean);
  assert.ok(files.length && of.rounds.every((r) => files.includes(r.picture) || !fs.existsSync(r.picture)), 'pictures of the round before are not left behind');
  b.craft.drop(p.id);
  assert.equal(b.critic.of(p.id), null);
  assert.ok(files.every((f) => !fs.existsSync(f)));
});

test('“no polishing” is heard in the wish and while he is at it', async (t) => {
  const b = await withCritic(t, { set: { critic: 'strict' } });
  b.answers.push({ re: /expert for Pretender/, replies: [WHOLE('Quick', 'poster 1')] });
  await b.talk.submit('make me a pretend thing, just a quick draft, no polishing');
  await until(() => b.craft.list().length);
  assert.equal(b.critic.of(b.craft.list()[0].id), null, 'nobody has looked at it, so there is no number');
  const wait = Promise.withResolvers(), { create } = b.agent.socket;
  b.answers.push({ re: /expert for Pretender/, replies: [WHOLE('Slow', 'poster 4')] }, { re: /outside examiner/, replies: [POSTER(4)] });
  b.agent.socket.create = async (body, how) => { if (/outside examiner/.test(JSON.stringify(body.input))) await wait.promise; return create(body, how); };
  await b.talk.submit('make me a pretend thing for tomorrow');
  await until(() => b.talk.jobs.asides.some((j) => j.detail === 'Looking at it as a critic'));
  await b.talk.submit('just quick, no polishing');
  assert.match(b.captions.at(-1).text, /No more polishing/);
  wait.resolve();
  await until(() => b.craft.list().length === 2);
  assert.equal(b.craft.list()[0].source, 'poster 4', 'the first version, though it only got a 4');
});

test('an essay beside is read once more before it is handed over', async (t) => {
  const b = await withCritic(t);
  b.answers.push({ re: /You are an editor whom/, replies: [`${say('text', [7, 7, 5, 6, 7], ['the end: thin > one sentence more'])}\n${CHANGE('It costs nothing. It can be tried on a Monday and dropped by Friday.', 'It costs one shoebox. It can be tried on a Monday and dropped by Friday.')}`] },
    { re: /The job: write an essay/, replies: [`Your essay on phones is ready.\n\n${BOX}`] });
  b.ctx.parts.crew.start({ kind: 'think', text: 'write an essay on phones at school', title: 'Phones at school' });
  await until(() => b.crew.past.length);
  const [p] = b.crew.past;
  assert.match(p.result, /one shoebox/);
  assert.equal(p.line, 'Your essay on phones is ready.');
  assert.deepEqual([b.critic.of(p.id).rounds.length, b.critic.of(p.id).score, b.critic.of(p.id).before], [2, 6.3, true], 'the number is that of the text before the change');
  // Short things and plain research are left alone.
  b.answers.push({ re: /The job: write a short note/, replies: ['Done.\n\nSee you at eight.'] });
  const n = b.asked.length;
  b.ctx.parts.crew.start({ kind: 'think', text: 'write a short note to Tim', title: 'Note' });
  await until(() => b.crew.past.length === 2);
  assert.equal(b.asked.length, n + 1);
});

test('when the second look breaks off, the text is there all the same', async (t) => {
  const b = await withCritic(t);
  b.answers.push({ re: /You are an editor whom/, replies: ['I really like this one!'] }, { re: /The job: write an essay/, replies: [`Your essay is ready.\n\n${BOX}`] });
  b.ctx.parts.crew.start({ kind: 'think', text: 'write an essay on phones at school', title: 'Phones' });
  await until(() => b.crew.past.length);
  assert.equal(b.crew.past[0].result.trim(), BOX);
  assert.equal(b.critic.of(b.crew.past[0].id), null);
});

test('what they like is learned from what they say, and can be deleted', async (t) => {
  assert.deepEqual(['too dark', 'Simpler please', 'less text', 'it’s way too busy', 'I like the round corners', 'never use exclamation marks'].map((s) => heard(s)?.key), ['light:1', 'detail:0', 'text:less', 'detail:0', 'said:the round corners', 'said:exclamation marks']);
  for (const s of ['make the tail longer', 'I like it', 'open Chrome', 'too late', 'what time is it', 'I love my dog', 'thanks']) assert.equal(heard(s), null, s);
  let notes = keep([], 'too dark', 'picture', 1);
  notes = keep(notes, 'make it bigger', 'picture', 2);
  assert.equal(forKind(notes, 'picture'), '- “too dark”', 'one “bigger” is about this one');
  notes = keep(notes, 'make it bigger', 'picture', 3);
  assert.match(forKind(notes, 'picture'), /make it bigger” \(2 times\)/);
  notes = keep(notes, 'too bright', 'picture', 4);
  assert.ok(!/too dark/.test(forKind(notes, 'picture')), 'the newer one counts');
  assert.equal(forKind(notes, 'music'), '');

  const b = await withCritic(t);
  b.answers.push({ re: /expert for Pretender/, replies: [WHOLE('Jazz', 'poster 1'), `${POSTER(8, ['nothing'])}\ndone Here it is.`, CHANGE('poster 1', 'poster 2'), `${POSTER(8, ['nothing'])}\ndone Darker now.`, WHOLE('Blues', 'poster 9'), `${POSTER(8, ['nothing'])}\ndone Here it is.`] });
  await b.talk.submit('make me a pretend thing for a jazz night');
  await until(() => b.craft.list().length === 1);
  await b.talk.submit('make it darker');
  await until(() => b.craft.list()[0].version === 2);
  await b.talk.submit('make me a pretend thing for a blues night');
  await until(() => b.craft.list().length === 2);
  assert.match(b.asked.findLast((s) => /blues night/.test(s)), /What they have said of such things before[^]*make it darker/i);
  assert.deepEqual(b.critic.taste.list().map((x) => x.name.toLowerCase()), ['make it darker']);
  await b.talk.submit('what do you know about my taste');
  assert.match(b.captions.at(-1).text, /for pictures: “make it darker”/i);
  await b.talk.submit('forget the first one');
  assert.match(b.captions.at(-1).text, /“make it darker” is forgotten/i);
  assert.deepEqual(b.critic.taste.list(), []);
  b.critic.learn('too bright', 'picture');
  b.critic.learn('too loud', 'music');
  await b.talk.submit('forget my taste in music');
  assert.deepEqual(b.critic.taste.list().map((x) => x.name), ['too bright']);
  await b.talk.submit('forget my taste');
  assert.deepEqual(b.critic.taste.list(), []);
  assert.ok(b.critic.list().length);
  await b.talk.submit('delete all your verdicts');
  assert.deepEqual([b.critic.list().length, b.craft.list().length], [0, 2], 'the things stay');
  b.set.learning = false;
  assert.equal(b.critic.learn('too bright', 'picture'), null, 'not when they do not want him to learn');
});

test('what is kept is locked away and there again the next day', async (t) => {
  const b = await withCritic(t);
  b.critic.learn('too dark', 'picture');
  b.critic.inside.kept.put({ id: 'x1', by: 'asked', where: 'file', kind: 'text', title: 'Essay', score: 6, points: [{ name: 'wish', score: 6, why: 'ok' }], findings: [], rounds: [] });
  const again = new (require('../src/main/critic/kept').Kept)({ db: require('../src/main/daily/common').record(b.ctx, 'critic'), dir: path.join(b.dir, 'critic') });
  assert.deepEqual([again.taste('picture'), again.get('x1').score], ['- “too dark”', 6]);
  assert.equal(b.critic.list()[0].name, 'Essay');
  b.critic.drop('x1');
  assert.equal(b.critic.of('x1'), null);
});

test('a long text that he types himself is measured before he says that it is done', async (t) => {
  const b = await withCritic(t), notes = [];
  b.agent.note = (s) => notes.push(s);
  b.agent.wish = 'write an essay on social media in Word';
  b.agent.emit('begin', { text: b.agent.wish });
  const [a, ...rest] = DULL.replace(/It is really practical/, 'Sales rose from 40 to 50, an increase of 20 percent. It is really practical').split(/(?=\n\nMoreover)/);
  b.agent.emit('did', { cmd: { op: 'type', text: a }, line: '' });
  b.agent.emit('did', { cmd: { op: 'type', text: rest.join('') }, line: '' });
  assert.equal(notes.length, 1);
  assert.match(notes[0], /25 percent, not 20/);
  b.agent.emit('begin', { text: 'x' });
  b.agent.emit('did', { cmd: { op: 'type', text: BOX }, line: '' });
  assert.equal(notes.length, 1, 'a good one is not held up');
});
