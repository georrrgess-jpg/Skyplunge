'use strict';
// An examination of rewriting, level, dialect and sentences, by somebody who built none of it: node test/wording-exam.js [first] [second] [name of a case]
// Each case of corpus/wording-exam-*.js is a text on the screen, what its owner says, what a model might answer (right or
// flawed), and what has to have come of it. It goes through the whole Bob of all-parts.js. WRONG=1 tells what went wrong,
// ALL=1 what came of every case. The model is a stand-in: how well a real one words things is not tried here.
const { someone, sleep } = require('./a-turn');
const { editor } = require('./pretend-editor');

const GIVEN = /<text (\w{8})>\n([^]*?)\n<\/text \1>/;
/** Says the steps of one case. @returns what its `ok` looks at */
async function examine(c, over = []) {
  const s = await someone({ after: (f) => over.push(f) }, { windows: [c.window || 'Letter - Notepad', 'Inbox - Google Chrome'] }), { b } = s;
  const e = editor(b, { text: c.text, selected: c.selected ?? c.text, ...c.editor }), all = [], text = b.parts.text.inside;
  let replies = [], n = 0;
  const own = { ...c.settings }, set = b.agent.settings, { get } = set, put = set.set?.bind(set);
  set.get = (k) => (Object.hasOwn(own, k) ? own[k] : get.call(set, k));
  set.set = (o) => (Object.assign(own, structuredClone(o)), put?.(o));
  b.agent.socket.create = async (body, { onDelta } = {}) => {
    const said = body.input?.at(-1)?.content?.[0]?.text || '', given = GIVEN.exec(said)?.[2], mine = given != null;
    all.push({ brief: body.instructions || '', said, told: `${body.instructions}\n${said}`, given, mine });
    const one = mine ? replies[Math.min(n++, replies.length - 1)] : 'done', out = !mine ? 'done' : typeof one === 'function' ? one(given, said, body.instructions) : one ?? given;
    onDelta?.('text', out);
    return { usage: { input_tokens: 10, output_tokens: 10 }, output: [{ type: 'message', content: [{ text: out }] }] };
  };
  const r = { s, b, e, own, was: c.text, steps: [], all, card: text.card, lane: text.lane, text: () => e.text };
  for (const step of c.steps) {
    const { say, model = [], select, at } = typeof step === 'string' ? { say: step } : step;
    if (at) b.input.windows.forEach((w, i) => (w.front = i === at)), (b.input.title = b.input.windows[at].title);
    if (select) e.select(select);
    replies = [].concat(model), n = 0;
    const from = all.length, before = e.text, t = await Promise.race([s.turn(say), sleep(4000).then(() => null)]);
    await sleep(15);
    const asked = all.slice(from);
    r.steps.push({ say, before, text: e.text, asked: asked.filter((a) => a.mine), others: asked.filter((a) => !a.mine), said: t?.said || '', where: t?.where || 'hangs', handed: t?.handed || [], log: t?.log || [], card: text.card.now && { ...text.card.now }, shown: text.card.shown });
  }
  r.last = r.steps.at(-1);
  return r;
}

async function main() {
  const words = process.argv.slice(2), sets = ['first', 'second'].filter((n) => !words.length || words.includes(n) || !['first', 'second'].some((x) => words.includes(x)));
  const names = words.filter((w) => !/^(?:first|second)$/.test(w)), over = [];
  for (const set of sets) {
    let cases;
    try { cases = require(`./corpus/wording-exam-${set}`); } catch { continue; }
    cases = cases.filter((c) => !names.length || names.some((n) => c.name.includes(n)));
    let right = 0;
    for (const c of cases) {
      let why, r;
      try { r = await examine(c, over), (why = c.ok(r)); } catch (x) { why = `breaks: ${x.stack.split('\n').slice(0, 3).join(' ')}`; }
      for (const f of over.splice(0)) await f();
      if (why === true) right++;
      if (why !== true && process.env.WRONG) console.log(`WRONG ${c.name}: ${why}`);
      if (process.env.ALL || (why !== true && process.env.WRONG)) for (const q of r?.steps || []) console.log(`   “${q.say}” ${q.where}, ${q.asked.length}+${q.others.length} asked | said: ${q.said.slice(0, 260)}${q.text === q.before ? ' | text as before' : `\n      ${JSON.stringify(q.text.slice(0, 420))}`}${q.asked[1] ? `\n      mend: ${q.asked[1].said.split('not right yet. ')[1]?.slice(0, 300)}` : ''}`);
    }
    console.log(`${set}: ${right} of ${cases.length} cases right`);
  }
}
if (require.main === module) main().then(() => process.exit());
module.exports = { examine };
