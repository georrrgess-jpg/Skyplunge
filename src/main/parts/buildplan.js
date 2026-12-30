'use strict';
// Building something of wood together: "help me build a bookshelf", "how do I build a desk, 140 by 70". The finished thing
// stands there in 3D with its measures, then it comes together step by step, with the parts list, the way to saw it, what to
// buy, the tools and what to mind. Ten things are worked out on this PC and cost nothing (../buildplan/pieces.js); for others
// the model says where each piece goes, and the PC checks it (../buildplan/own.js).
//
//   start({ what }) 'a bookshelf, 80 by 200 in oak'  @returns { answer, known } or null when nobody builds that of wood
//   say(act) does one thing to it: next, back, step, joint, size, wood, print, pdf ... see during() in ../buildplan/says.js
const path = require('path');
const { saveNew } = require('../save-once');
const { fileName } = require('./canvas');
const { KNOWN, plan: work, usual } = require('../buildplan/pieces');
const { scene } = require('../buildplan/scene');
const { lines } = require('../buildplan/words');
const { page } = require('../buildplan/page');
const { woodIn, WOODS, SIZES } = require('../buildplan/stock');
const says = require('../buildplan/says');
const own = require('../buildplan/own');
const { Once, dataIn } = require('../text/once');

const KNOW = 'a bookshelf, a wall shelf, a desk, a table, a bench, a birdhouse, a planter box, a picture frame, a storage box and a step stool';
const PLAN_USD = 0.02, BACK = 20; // what a plan by the model may cost at most, and how many changes can be undone
const NAMES = { w: 'wide', h: 'high', d: 'deep' }, IN = 25.4;
const cents = (usd) => (usd ? ` That cost ${usd < 0.001 ? 'less than 0.1' : (usd * 100).toFixed(1)}¢.` : '');
const a = (word) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

module.exports = function buildplanPart(ctx) {
  const { app, agent, talk, settings } = ctx;
  let state = null, asked = 0; // { id, o: what was wished for, plan, said, past }
  const holo = () => ctx.parts?.holo;
  /** The plan that stands there now, or null: the hologram may be about something else by now */
  const now = () => (state && holo()?.current?.()?.plan ? state : null);
  const at = () => holo().current().plan;
  // Whoever builds saws for half an hour, or looks something up in another window, and then says "next". As long as nothing
  // else was asked for or put on the board since, that is still about the plan, however long ago it was.
  let last = null; // the request that was the last one about it
  const mine = () => (last = talk.request || 0);
  const near = () => !!holo().attention().near || (last !== null && (talk.request || 0) - last <= 1 && !ctx.parts.canvas?.attention?.().fresh);
  const once = new Once({ socket: agent.socket, settings, session: () => agent.thrift?.session, spend: (usd, kind, session) => ((asked += usd), talk.addCost?.(usd, true, null, kind, session)) });
  /** Inches where wood is sold in inches */
  const region = () => (/^(?:US|CA|LR)$/.test(app?.getLocaleCountryCode?.() || 'US') ? 'in' : 'cm');
  const caption = (text) => talk.emit?.('caption', { kind: 'done', text });

  // ------------------------------------------------------------------- what is shown ---
  const make = ({ id, o, made }) => (id === 'own' ? own.toPlan(made, o) : work(id, o));
  async function show(next, { again = false } = {}) {
    const plan = make(next), m = scene(plan), up = now();
    mine();
    state = { ...next, plan, past: again ? up?.past || [] : [] };
    if (again && up) (m.plan.i = Math.min(at().i, plan.steps.length - 1)), holo().replace(m);
    else if (up) holo().replace(m);
    else await holo().show(m);
    return plan;
  }
  /** Works it out once more, and says what is different. */
  async function change(o, text = '') {
    const was = state, before = was.plan;
    if (was.id === 'own') return stretch(o);
    was.past.push({ o: was.o, id: was.id });
    if (was.past.length > BACK) was.past.shift();
    const plan = await show({ ...was, o: { ...was.o, ...o } }, { again: true });
    // A shelf cannot be 9 metres wide, and what was not possible is not asked for again.
    for (const k of plan.kept) k.axis ? (state.o[k.axis] = k.mm) : (state.o.wood = k.instead);
    return `${text || differs(before, plan)}${limits(plan)}`;
  }
  const num = (u, mm) => { const n = u.round(mm) / (u.inches ? IN : 10); return String(Number(n.toFixed(u.inches ? 2 : 1))); };
  const unitOf = (u) => (u.inches ? 'inches' : 'centimeters');
  function differs(old, plan) {
    const { u } = plan, moved = [0, 1, 2].filter((i) => Math.abs(plan.size[i] - old.size[i]) > 0.6).map((i) => `${num(u, plan.size[i])} ${unitOf(u)} ${NAMES['whd'[i]]}`);
    if (moved.length) return `Now it is ${moved.join(' and ')}. I worked out every piece again.`;
    if (old.o.wood !== plan.o.wood) return `Now it is ${plan.wood.name}.`;
    if (old.u.kind !== plan.u.kind) return `Now in ${unitOf(u)}, with the boards that are sold that way.`;
    return 'It stays as it is.';
  }
  /** What was wished for and cannot be */
  const limits = (plan) => plan.kept.map((k) => (k.axis ? ` ${num(plan.u, k.mm)} ${unitOf(plan.u)} is as far as I plan it ${NAMES[k.axis]}.` : ` ${WOODS[k.wood].name[0].toUpperCase()}${WOODS[k.wood].name.slice(1)} is not right for this, so I took ${WOODS[k.instead].name}.`)).join('');

  /** A plan by the model gets wider without it: only where that cannot be done does it say so. */
  async function stretch(o) {
    const was = state;
    if (o.wood || o.kind) {
      was.past.push({ o: was.o, made: was.made, id: 'own' });
      return differs(was.plan, await show({ ...was, o: { ...was.o, ...o } }, { again: true }));
    }
    let parts = was.made.parts;
    for (const [k, axis] of ['w', 'h', 'd'].entries()) if (o[axis]) parts = parts && own.stretch(parts, k, o[axis] - was.plan.size[k]);
    const wrong = parts ? own.mend(parts, was.made) : [];
    if (/tip over|break off/.test(wrong[0])) return `I leave it as it is. In that size ${wrong[0].replace(/^[A-Z]/, (c) => c.toLowerCase())}.`;
    if (!parts || wrong.length) return `That does not work out with this one: a piece in the middle is in the way. Ask me for ${a(`${was.what}`)} in that size, and I plan it anew.`;
    was.past.push({ o: was.o, made: was.made, id: 'own' });
    return differs(was.plan, await show({ ...was, made: { ...was.made, parts } }, { again: true }));
  }

  /** Where the graphics cannot do 3D, the plan is as good on paper. @returns what to say then, or null when it stands there or they have closed it */
  async function flat(plan, since) {
    if (now() || !(holo().gaveUp?.() >= since)) return null;
    const saved = await pdf().catch(() => '');
    return `This PC can’t show it in 3D. ${lines.first(plan)} ${saved ? `You have the whole plan on paper. ${saved}` : 'I could not make a PDF of it either.'}`;
  }

  // ------------------------------------------------------------------- how it begins ---
  /** What to say of the finished thing, with at most one question */
  function first(plan, { sized, wooded }) {
    const ask = sized && wooded ? 'Say next, and we begin.' : sized ? `Is ${plan.wood.name} all right?` : wooded ? 'Does that size suit you?' : `Does that size suit you, and ${plan.wood.name}?`;
    return `${lines.first(plan)}${limits(plan)} ${ask}`;
  }
  async function start({ what = '' } = {}) {
    const text = says.clean(what), found = says.wish(text) || says.wish(`help me build ${/^(?:an?|the|some|my) /i.test(text) ? '' : 'a '}${text}`) || says.thing(text);
    if (!found || !holo()) return null;
    const kind = region(), wood = woodIn(text);
    if (!found.known) return plan({ ...found, text }, { kind, wood });
    const size = says.sizesIn(found.rest || text, found.id, { kind, base: usual(found.id, kind, found.said) }), o = { ...size, kind: size.kind || kind, wood, said: found.said.toLowerCase(), shelves: says.shelvesIn(text), hole: says.holeIn(text) };
    if (/\b(?:kids?|child(?:ren)?|toddlers?)\b/i.test(text) && found.id === 'stool' && !size.h) o.h = 240;
    const since = Date.now(), p = await show({ id: found.id, o, what: found.what }), paperOnly = await flat(p, since);
    if (paperOnly) return { answer: paperOnly };
    agent.remember('bob', `(Showed a building plan in 3D: ${p.title}, ${p.u.size(p.size.map((v) => p.u.round(v)))}, ${p.wood.name})`);
    return { answer: first(p, { sized: !!(size.w || size.h || size.d), wooded: !!wood && !p.kept.some((k) => k.wood) }), known: `(A building plan for ${a(p.title.toLowerCase())} stands on the screen)` };
  }

  /** Something that is not known by heart. One question to the model, and at most one more for what cannot be put right here. */
  async function plan(found, { kind, wood }) {
    const { text } = found, name = found.said.toLowerCase();
    if (!settings.key?.()) return { answer: `For ${a(name)} I need your OpenAI key. By heart I know ${KNOW}.` };
    if (Number.isFinite(agent.limit) && (agent.spent || 0) + PLAN_USD > agent.limit) return { answer: `${a(name)[0].toUpperCase()}${a(name).slice(1)} I would have to work out with the model, and that would go over your limit for today. By heart I know ${KNOW}.` };
    const inches = /\binch|\bfeet\b|\bfoot\b|\bft\b|"/.test(text) || (kind === 'in' && !/\b(?:cm|centimet|met(?:er|re))/.test(text)), sizes = SIZES[inches ? 'in' : 'cm'], from = asked, epoch = talk.epoch;
    talk.emit?.('caption', { kind: 'say', text: `I’ll plan ${a(name)}. It costs about 1¢.`, voice: `I'll plan ${a(name)}.` });
    const ask = async (material, line) => {
      try {
        return own.read(await once.data(own.BRIEF(inches), material, line, { read: (t) => dataIn(t) || { none: true } }));
      } catch (e) {
        return console.error('Build plan:', e.message), null;
      }
    };
    const good = (m) => (m ? (m.parts.forEach((p) => own.snap(p, sizes)), own.mend(m.parts, m)) : ['nothing usable']);
    let made = await ask({ wish: text }, `Plan ${a(name)} as they wish. Where no size is given, take a usual one.`), wrong = good(made);
    if (made && wrong.length && asked - from < PLAN_USD * 0.7) {
      const better = await ask({ wish: text, plan: JSON.stringify({ ...made, parts: made.parts.map(({ name: n, step, l, w, t, lie, at: p, turn }) => ({ name: n, step: step + 1, l, w, t, lie, at: p, ...(turn && { turn }) })) }), wrong: wrong.slice(0, 12).join('\n') }, 'Write the whole plan once more with these faults put right.'), rest = good(better);
      if (better && rest.length < wrong.length) (made = better), (wrong = rest);
    }
    const paid = cents(asked - from);
    if (talk.epoch !== epoch) return null; // they have stopped it
    if (!made || wrong.length > Math.max(1, made.parts.length * 0.15)) return { answer: `I could not work out a plan for ${a(name)} that holds together, so I don’t show you one.${paid} By heart I know ${KNOW}.` };
    if (wrong.length) made.notes = [`I am not sure about this: ${wrong[0].replace(/ at \[.*?\]/, '')}. Look at it before you saw.`, ...made.notes];
    if (says.HEAVY.test(name)) made.safety = ['Someone can get hurt if this gives way. Have a carpenter look at the plan before you build it.', ...made.safety];
    made.notes = [...made.notes, 'The model made this plan, and I checked that the pieces fit together. Whether it is strong enough I cannot judge.'];
    const since = Date.now(), p = await show({ id: 'own', made, o: { kind: inches ? 'in' : 'cm', wood: wood || (made.outside ? 'larch' : 'pine') }, what: name }), paperOnly = await flat(p, since);
    if (paperOnly) return { answer: `${paperOnly}${paid}` };
    agent.remember('bob', `(Showed a building plan in 3D that the model made: ${p.title})`);
    return { answer: `${lines.first(p)}${paid} Say next, and we begin.`, known: `(A building plan for ${a(name)} stands on the screen)` };
  }

  // ---------------------------------------------------------------- what is done with it ---
  const go = (i, more = {}) => (Object.assign(at(), { i, joint: more.joint ?? null }), holo().page('plan', { i, ...more }));
  function joint(other, k = null) {
    const p = at(), list = p.steps[p.i]?.joints || [];
    if (!list.length) return p.i < 0 ? 'Say next first: each step has its own joints.' : 'Nothing is joined in this step.';
    const was = list.findIndex((j) => j.k === p.joint), j = k !== null ? list.find((x) => x.k === k) || list[0] : list[other || was >= 0 ? (was + 1) % list.length : 0];
    go(p.i, { joint: j.k });
    return `${j.says[0].replace(/ \([A-Z]+\)/g, '')}. ${j.says[1]}`;
  }
  const NUDGE = (mm, inches) => (inches ? (mm >= 8 * IN ? IN : IN / 4) : mm >= 600 ? 50 : mm >= 300 ? 20 : 10);
  /** @param w what they want, see during() in ../buildplan/says.js  @returns what to say */
  async function say(w) {
    if (!now()) return null;
    const { plan: p } = state, { u } = p, i = at().i, n = p.steps.length, size = { w: p.size[0], h: p.size[1], d: p.size[2] };
    if (p.what === 'frame') Object.assign(size, { w: state.o.w || usual('frame', u.kind).w, h: state.o.h || usual('frame', u.kind).h });
    switch (w.act) {
      case 'next':
        if (i >= n - 1) return at().joint !== null && at().joint !== undefined ? (go(i), 'That was the last step. Enjoy it.') : (go(-1), 'That was the last step. Enjoy what you have built.');
        return go(i + 1), lines.step(p, i + 1);
      case 'back': return i < 0 ? 'That is the beginning.' : i === 0 ? (go(-1), 'Here is the finished thing again.') : (go(i - 1), lines.step(p, i - 1));
      case 'again': return i < 0 ? first(p, { sized: true, wooded: true }) : lines.step(p, i);
      case 'step': return go(w.i), `${w.most ? `There are only ${n} steps. ` : ''}${lines.step(p, w.i)}`;
      case 'whole': return go(i), '';
      case 'overview': return go(-1), `Here is the finished ${p.title.toLowerCase()}.`;
      case 'joint': return joint(w.other, w.k);
      case 'tab': {
        go(i, { tab: w.tab });
        const screws = p.hardware.filter((h) => /screw|nail/i.test(h.name) && !/wall|bracket|clip|strap/i.test(h.name)).map((h) => `${h.n} ${h.name[0].toLowerCase()}${h.name.slice(1)}`);
        if (w.about === 'tools') return `You need: ${p.tools.map((t) => t[0].toLowerCase() + t.slice(1)).join('; ')}.`;
        if (w.about === 'screws') return screws.length ? `${screws.join(' and ')}. A few more than you need are in that.` : 'No screws, only glue.';
        if (w.about === 'waste') return lines.waste(p);
        if (w.about === 'pieces') return `${p.pieces.reduce((s, q) => s + q.n, 0)} pieces: ${p.pieces.map((q) => `${q.n > 1 ? `${q.n} times ` : ''}${q.name.toLowerCase()}`).join(', ')}.`;
        return `${p.buy.length === 1 ? 'One board' : `${p.buy.length} boards`}${screws.length ? `, ${screws.join(' and ')}` : ''}, glue and sandpaper. The list is there.`;
      }
      case 'measure': {
        const of = String(w.of || '').trim().toLowerCase(), one = p.pieces.find((q) => q.letter.toLowerCase() === of || q.name.toLowerCase() === of || q.name.toLowerCase() === of.replace(/(?:ves|s)$/, (x) => (x === 'ves' ? 'f' : ''))) || p.pieces.find((q) => of.length > 3 && of.includes(q.name.toLowerCase()));
        if (one) return `${one.name}: ${u.size([one.l, one.w])}, ${u.len(one.t)} thick${one.n > 1 ? `, ${one.n} times` : ''}.`;
        return /^(?:it|this|that|all of it|whole)/.test(of) || of.includes(p.title.toLowerCase()) ? lines.first(p) : null;
      }
      case 'load': return `That I can’t judge: it depends on the wood, the screws${p.what === 'wallshelf' ? ' and most of all your wall' : ''}. Use sound wood, glue every joint, and try it carefully first.`;
      case 'price': return `I don’t know the prices in your shop. You need ${p.buy.length === 1 ? 'one board' : `${p.buy.length} boards`}, and the list is under To buy.`;
      case 'size': {
        const got = says.sizesIn(w.text, state.id === 'own' ? 'desk' : state.id, { kind: u.kind, base: size, order: p.order });
        const { kind, ...only } = got;
        return Object.keys(only).length ? change({ ...only }) : null;
      }
      case 'grow': {
        const long = p.order?.[0] || 'w', axis = w.axis === 'l' ? (long === 'h' ? 'h' : 'w') : w.axis === 's' ? (p.order?.[1] === 'd' ? 'w' : 'h') : w.axis, all = axis === 'all' ? ['w', 'h', 'd'] : [axis];
        const by = w.mm ?? (w.n !== undefined ? w.n * (u.inches ? IN : 10) : null), tidy = (v) => { const s = u.inches ? IN : 10; return Math.round(v / s) * s; };
        return change(Object.fromEntries(all.map((x) => [x, w.times ? size[x] * w.times : by !== null ? size[x] + w.way * by : tidy(size[x] * (1 + w.way * 0.12 * w.k)) || size[x]])));
      }
      case 'shelves': {
        const had = at().shelves;
        if (!had) return null;
        const cells = p.parts.filter((q) => q.name === 'Upright').length + 1, want = Math.max(1, Math.min(12, w.n ?? had / cells + w.by));
        const text = `Now ${want === 1 ? 'one shelf' : `${want} shelves`}${cells > 1 ? ' on each side' : ''}, and ${want + 1} rows.`;
        return change({ shelves: want }, text);
      }
      case 'hole': return change({ hole: w.value }, `The hole is ${u.len(w.value)} now.`);
      case 'wood': return state.o.wood === w.value || p.o.wood === w.value ? `It is ${p.wood.name} already.` : change({ wood: w.value });
      case 'unit': {
        if (u.kind === w.value) return `It is in ${unitOf(u)} already.`;
        // To the nearest that a tape in that unit shows, so that it is 32 inches and not 31.5
        const s = w.value === 'in' ? IN : 10;
        return change({ kind: w.value, ...(state.id === 'own' ? {} : Object.fromEntries(['w', 'h', 'd'].map((x) => [x, Math.round(size[x] / s) * s]))) }, `Now in ${w.value === 'in' ? 'inches' : 'centimeters'}, with the boards that are sold that way.`);
      }
      case 'undo': {
        const old = state.past.pop();
        if (!old) return null;
        await show({ ...state, ...old }, { again: true });
        return state.past.length ? 'One step back.' : 'It is as it was.';
      }
      case 'print': return print();
      case 'pdf': return pdf();
      case 'close': return holo().close(), '';
      default: return null;
    }
  }

  // ------------------------------------------------------------------------ on paper ---
  /** What puts it on paper; a test takes its place. */
  const paper = () => api.paper || require('../sheets/paper');
  async function pdf() {
    const { plan: p } = state, data = await paper().pdf(page(p), { title: p.title });
    if (Buffer.from(data).subarray(0, 5).toString() !== '%PDF-') throw new Error('the page did not become a PDF');
    const { file } = await saveNew(path.join(app.getPath('documents'), 'Bob', `${fileName(`Plan ${p.title}`)}.pdf`), Buffer.from(data));
    state.file = file;
    return `Saved in your Documents, in Bob: ${path.basename(file)}.`;
  }
  async function print() {
    const went = await paper().print(page(state.plan));
    return went ? 'It is on its way to the printer.' : 'Not printed, then.';
  }

  /** Pressed in the panel. It is done without a word, as they see it; only what they cannot see is said. */
  async function press(m) {
    if (!now() || !m) return;
    mine();
    const p = at(), { plan: made } = state;
    try {
      if (m.do === 'next') {
        const text = await say({ act: 'next' });
        if (/last step/.test(text)) caption(text);
      } else if (m.do === 'back') await say({ act: 'back' });
      else if (m.do === 'step') go(Math.max(0, Math.min(p.steps.length - 1, Number(m.i) || 0)));
      else if (m.do === 'joint') joint(false, Number(m.k));
      else if (m.do === 'wood' && WOODS[m.value]) await change({ wood: m.value });
      else if (m.do === 'unit') await say({ act: 'unit', value: m.value === 'in' ? 'in' : 'cm' });
      else if (m.do === 'size') {
        const by = Math.sign(Number(m.by)), i = ['w', 'h', 'd'].indexOf(m.axis);
        if (m.axis === 'shelves') return void (await say({ act: 'shelves', by }));
        if (i < 0 || !by) return;
        const base = made.what === 'frame' ? state.o[m.axis] || usual('frame', made.u.kind)[m.axis] : made.size[i], step = NUDGE(by < 0 ? base - 1 : base, made.u.inches), to = Math.round(base / step) * step;
        const text = await change({ [m.axis]: Math.abs(to - base) > 1 && Math.sign(to - base) === by ? to : to + by * step });
        if (state.plan.kept.length) caption(text);
      } else if (m.do === 'pdf') caption(await pdf());
      else if (m.do === 'print') await print();
      else if (m.do === 'solid') {
        const { file } = await holo().solid('glb', { size: 0, by: holo().current().by });
        caption(`Saved as a 3D file in your Documents, in Bob: ${path.basename(file)}. It has its real size.`);
      }
    } catch (e) {
      console.error('Build plan:', e.message);
      caption(m.do === 'pdf' ? 'I could not make the PDF.' : m.do === 'print' ? e.message : 'That did not work.');
    }
  }

  // ------------------------------------------------------------------- what they say ---
  talk.use?.({
    order: 7.9, // before the hologram, in whose window it stands: "next" and "make it wider" are about the plan then
    match(text, { wasAsked } = {}) {
      const up = now(), found = says.wish(text);
      if (found) return { care: 'soon', run: () => start({ what: text }) };
      if (!up || wasAsked) return null;
      const w = says.during(text, { i: at().i, steps: up.plan.steps.length, joint: at().joint, near: near(), id: up.id, past: up.past.length > 0 });
      if (!w) return null;
      return {
        care: ['next', 'back', 'close', 'print', 'pdf', 'undo'].includes(w.act) ? 'soon' : 'now',
        run: async () => {
          mine();
          const answer = await say(w).catch((e) => (console.error('Build plan:', e.message), w.act === 'pdf' ? 'I could not make the PDF.' : w.act === 'print' ? e.message : 'That did not work.'));
          if (answer && ['size', 'grow', 'wood', 'shelves', 'unit'].includes(w.act)) agent.remember('bob', `(Changed the building plan: ${answer})`);
          return answer === null || answer === undefined ? null : { answer };
        },
      };
    },
  });

  /** What the model is told when they ask about it in their own words */
  agent.lore?.push(({ fresh }) => {
    if (!now() || !(fresh || near())) return '';
    const { plan: p } = state, { i } = at();
    return `That hologram is your building plan "${p.title}", ${p.u.size(p.size.map((v) => p.u.round(v)))} (wide, high, deep) in ${p.wood.name}. ${i < 0 ? 'They look at the finished thing.' : `They are at step ${i + 1} of ${p.steps.length}: ${p.steps[i].title}. ${p.steps[i].text}`} Pieces: ${p.pieces.map((q) => `${q.letter} ${q.n}x ${q.name} ${u3(p, q)}`).join('; ')}.`;
  });
  const u3 = (p, q) => p.u.size([q.l, q.w, q.t]);

  const api = { start, say, press, now: () => (now() ? { ...at(), title: state.plan.title } : null), plan: () => now()?.plan || null, paper: null, once, names: Object.keys(KNOWN) };
  return api;
};
