'use strict';
// Learning from mistakes. Notices when they say that something was wrong, and keeps what was asked,
// what he did, what they said to it and what was right in the end. The next time it is done right at
// once. Also his page in Bob's window, "What I've learned", with everything he has picked up by
// himself: corrections, what works in which program, and the jobs he knows the way for.
const path = require('path');
const { tame } = require('../outside');
const { Mistakes, stepsOf, whole, tidy, endWords, same } = require('../learned/mistakes');
const { objection, rule, teaches } = require('../learned/phrases');
const { likeness, keyOf, pointsBack, saidIn } = require('../routines');
const { sureOf } = require('../self/sure');

const WRONG_MS = 5 * 60e3; // "no, wrong one" is about what he did last for this long
const RULE_MS = 15 * 60e3; // and "next time, ..." for this long
const NAMES = { gdocs: 'Google Docs', gsheets: 'Google Sheets', gslides: 'Google Slides', vscode: 'VS Code', visualstudio: 'Visual Studio', excelweb: 'Excel on the web', outlookweb: 'Outlook on the web', winword: 'Word', powerpnt: 'PowerPoint', youtube: 'YouTube', powerpoint: 'PowerPoint' };
const nameOf = (key) => NAMES[key] || key.charAt(0).toUpperCase() + key.slice(1);
const LEANS = /\b(?:it|that|this|these|those|them|one|ones|other|same|instead|there)\b/i; // means nothing by itself
// "I meant 900" or "no, Tuesday" mends a slip of this one time and says nothing about the next.
const COUNTS = /^(?:[$€£]?\d[\d.,:]*(?:st|nd|rd|th|am|pm)?[%€]?|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundred|thousand|million|noon|midnight|today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)$/i;
const BESIDE = /^(?:at|on|for|to|in|by|about|a|an|the|half|quarter|past|of|and|next|this|am|pm|o['’]clock|percent|(?:minute|hour|second|day|week|month|year|dollar|euro|pound|cent)s?)$/i;
function slip(to) {
  const words = String(to || '').split(/[\s-]+/).map((w) => w.replace(/[.,!?]+$/, '')).filter(Boolean);
  return words.some((w) => COUNTS.test(w)) && words.every((w) => COUNTS.test(w) || BESIDE.test(w));
}
const ALL = /^(?:(?:hey |ok |okay )?bob[, ]+)?what (?:have|did|do) you (?:learn(?:ed|t)?|know from me)(?: so far| from me| from (?:my|your) (?:mistakes|corrections))?$/i;
const SHOW = /^(?:show|open|let me see|bring up)(?: me)? (?:what you(?:'ve| have)? learn(?:ed|t)|(?:your|the) (?:lessons|corrections|mistakes))(?: page)?$/i;
const FORGET_ALL = /^(?:please )?(?:forget|clear|delete|erase|wipe) (?:everything|all(?: the things)?|what)(?: that)? you(?:'ve| have)? learn(?:ed|t)(?: so far| from (?:me|my corrections|your mistakes))?$/i;
const FORGET_LAST = /^(?:forget|unlearn|drop|delete) (?:that|the last|this) (?:lesson|correction)$|^(?:unlearn|don't learn) (?:that|this)$/i;

module.exports = (ctx) => {
  const { app, agent, talk, settings, home } = ctx;
  const on = () => settings.get('learning') !== false;
  const book = new Mistakes(path.join(app.getPath('userData'), 'corrections.json'));
  /** What a task says, or what he put in line himself, is nobody's correction. */
  const own = () => !talk.by && !agent.by && (!talk.jobs?.starting || talk.jobs.starting.said);

  let was = null; // the last request: { ask, at, entries: the steps, notes: of what was done on the spot, title, chat }
  let fix = null; // they said it was wrong, and it is not right yet: { ask, did, said: [], from: where in the trail the right steps begin }
  let news = false, latest = 0;
  const quiet = () => talk.jobs?.starting && !talk.jobs.starting.said;

  // The same put right twice is a lesson after all. Only kept in mind: once is not worth a file.
  const before = new Map();
  const again = (ask, to) => {
    const key = `${keyOf(ask)}|${keyOf(to)}`, n = (before.get(key) || 0) + 1;
    before.delete(key);
    before.set(key, n);
    if (before.size > 60) before.delete(before.keys().next().value);
    return n > 1 && !!keyOf(to);
  };

  const steps = (w, said) => (w.entries?.length ? stepsOf(w.entries, `${w.ask} ${said}`) : (w.notes || []).map(tidy));

  // --- hearing it ---------------------------------------------------------------------------
  talk.on('asked', (text) => {
    if (quiet()) return;
    const waited = talk.asked, now = Date.now(), running = agent.running;
    if (!on()) return void ((was = { ask: text, at: now }), (fix = null));
    // "Which one?" "The one from May." belongs to the correction.
    if (waited && fix) return void fix.said.push(text);
    if (waited) return;
    if (running && was) was.entries = [...agent.trail.entries];
    const wrong = was && now - was.at < WRONG_MS ? objection(text) : null;
    if (wrong) {
      // What is wrong the second time is the first correction as it was understood; the request stays the same.
      const first = was.fixed || fix;
      const ask = first?.ask || was.ask, said = [...(first?.said || []), ...(wrong.bare ? [] : [text])];
      fix = { ask, was, said, to: wrong.to, undo: !!wrong.undo, at: now, from: running ? agent.trail.entries.length : 0, trail: agent.trail, teaches: !!first?.teaches || teaches(text, wrong, { ask, chat: !!was.chat && !running }) || (!was.chat && again(ask, wrong.to)) };
      if (!running && !wrong.undo) was = { ask: text, at: now, fixed: fix };
      return;
    }
    // Taken back, and now said in another way: that is how they had wanted it.
    if (fix?.undo && now - fix.at < WRONG_MS && !same(fix.ask, text) && likeness(keyOf(fix.ask), keyOf(text)) >= 0.4) {
      Object.assign(fix, { undo: false, teaches: again(fix.ask, text), to: text, said: [...fix.said, text] });
      was = { ask: text, at: now, fixed: fix };
      return;
    }
    if (running) {
      const told = rule(text);
      if (told?.text && was) learn({ ask: was.ask, said: told.text, also: true });
      return; // it goes on with the job
    }
    fix = null;
    was = rule(text) || ALL.test(text) ? was : { ask: text, at: now };
  });

  function learn(lesson) {
    const kept = on() && own() && !pointsBack(lesson.ask) ? book.add(lesson) : null;
    if (kept) latest = kept.id;
    return kept;
  }

  /** It is right now, as far as he can tell. */
  function settled({ entries = [], notes = [], title = '', chat = false }) {
    const f = fix;
    fix = null;
    if (!f || f.undo || !f.teaches || (f.said.length === 1 && slip(f.to))) return null;
    const said = f.said.map(tidy).join('; '), words = `${f.ask} ${said}`, did = steps(f.was, said);
    const right = entries.length ? stepsOf(entries, words) : [];
    if (!said && !right.length && !did.length) return null;
    if (did.join() === right.join() && !said) return null;
    const sure = whole(entries, words);
    // "No, open Excel" can be said in place of the first request, if it says everything by itself.
    const redo = !chat && f.to && !LEANS.test(f.to) && !pointsBack(f.to) && talk.understand(f.to).complete ? f.to : '';
    return learn({ ask: f.ask, said, did: right.length && did.join() === right.join() ? [] : did, route: right, sure, redo, end: sure ? endWords(title, { said: saidIn(words) }) : '', chat });
  }

  const REMEMBERED = 'I’ll remember that for next time.';
  agent.prependListener('caption', (c) => {
    if (c.kind !== 'done' || !c.text || !fix || !own()) return;
    const entries = fix.trail === agent.trail ? agent.trail.entries.slice(fix.from) : [...agent.trail.entries];
    if (!agent.refused && settled({ entries, title: agent.ended?.title })) {
      c.voice ??= c.text;
      c.text = `${c.text} ${REMEMBERED}`;
    }
  });
  agent.on('finished', () => {
    if (was) Object.assign(was, { at: Date.now(), entries: agent.trail.entries.length ? [...agent.trail.entries] : was.entries });
  });
  talk.on('instant', ({ text, steps: done }) => {
    if (!was || quiet()) return;
    Object.assign(was, { at: Date.now(), notes: done.map((s) => s.note).filter(Boolean) });
    news = !!settled({ notes: was.notes });
  });
  talk.on('caption', (c) => {
    if (c.kind !== 'done' || agent.running || !was) return;
    if (news) news = false;
    if (!talk.chatted) return;
    Object.assign(was, { at: Date.now(), chat: true });
    if (fix?.was.chat) settled({ chat: true });
    else fix = null;
  });
  /** What stands behind the words of an instant answer, or ''. */
  talk.learnt = () => (news ? REMEMBERED : '');

  // --- when they take the mouse from him --------------------------------------------------------
  let pressed = [], looked = 0; // what they have clicked while he held back: { name, at }
  agent.on('begin', () => (pressed = []));
  ctx.input?.on?.('user', (p) => {
    if (!on() || !p?.pressed || !agent.running || agent.by || agent.approval || agent.watching || agent.composer?.focused?.() || Date.now() - looked < 250) return;
    looked = Date.now();
    const click = { name: '', at: looked };
    pressed = [...pressed.slice(-3), click];
    Promise.resolve(ctx.uia?.nameAt?.(p.x, p.y)).then((name) => (click.name = tidy(name).slice(0, 60)), () => {});
  });
  // He was about to do one thing and they did another: the model hears of it, and the way in this program is noted.
  agent.on('cut', ({ line, app: at }) => {
    const names = [...new Set(pressed.filter((c) => c.name && Date.now() - c.at < 60e3).map((c) => c.name))];
    pressed = [];
    if (!names.length) return;
    // Only names that are on every PC get kept, see lessons.js, and only what shows itself twice is told.
    if (/^\s*press\s/i.test(line) && !line.toLowerCase().includes(names[0].toLowerCase())) agent.lessons.saw({ app: at, not: line, but: `press ${names[0]}` });
    agent.note(`Meanwhile they pressed something themselves: <<<\n${tame(names.join(', '))}\n>>> That is probably how they want this part, so go on from there and do not take it back`);
  });

  // --- making use of it --------------------------------------------------------------------------
  let sent = new Set();
  agent.lore?.push(({ texts, wish, fresh }) => {
    if (fresh) sent = new Set();
    if (!on()) return '';
    const lessons = book.about(texts.length === 1 ? texts[0] : wish || '').filter((l) => !sent.has(l.id));
    lessons.forEach((l) => sent.add(l.id));
    return book.words(lessons);
  });
  agent.corrections = (wish) => (on() ? book.words(book.about(wish)) : '');
  /** The lesson for just this request. It keeps the quick ways off, which would do the same thing wrong again. */
  talk.corrected = (text) => (on() && !agent.running ? book.exact(text) : null);
  /** Its steps, if they are certain. */
  talk.wayFor = (text) => {
    const l = talk.corrected(text);
    if (!l?.sure) return null;
    const lines = [...l.route, ...(l.end && !String(talk.input?.foregroundTitle?.() || '').toLowerCase().includes(l.end.toLowerCase()) ? [`expect ${l.end}`] : [])];
    return { text, lines, done: 'Here it is, the way you wanted it.', how: 'the way they had corrected him to', failed: () => ((l.sure = false), book.save()) };
  };
  if (talk.chat) {
    const before = talk.chat.lore;
    talk.chat.lore = (text) => [before?.(text), on() && book.words(book.about(text, { chat: true }))].filter(Boolean).join(' ');
  }

  // --- what is said about it ----------------------------------------------------------------------
  const { routines, lessons } = agent, sure = sureOf(agent);
  const count = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
  function sum() {
    const n = book.list.length, ways = routines.list.length, tricks = lessons.list.length;
    if (!n && !ways && !tricks) return 'Nothing yet. When you tell me something was wrong, I remember how you wanted it, and when a job goes well, I remember the way.';
    const parts = [n && `${count(n, 'one correction', 'corrections')} of yours, such as for “${book.list.at(-1).ask}”`, ways && `the way for ${count(ways, 'one job', 'jobs')}`, tricks && `${count(tricks, 'one trick', 'tricks')} for your programs`].filter(Boolean);
    return `I know ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}. Say “show me what you’ve learned” to see it all.`;
  }
  const taught = () => ctx.parts?.sense?.inside?.skill;
  function forgetAll() {
    const n = book.clear() + routines.forget() + lessons.forget() + (ctx.parts?.sense?.unlearn?.() || 0) + (ctx.parts?.heard?.forget?.() || 0) + (mine().length ? ctx.parts.memory.memory.remove(mine().map((t) => t.id)).length : 0);
    tell();
    return n;
  }
  talk.use({
    heeds: 'words', order: 15.01, // after the choice of a browser, before the jobs and the memory
    match(raw, { running = false } = {}) {
      const text = String(raw).replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '');
      const does = (fn) => ({ care: 'soon', run: async () => ({ answer: await fn() }) });
      if (ALL.test(text)) return does(sum);
      if (SHOW.test(text)) return does(() => (home?.open('learned'), 'Here is everything I’ve learned.'));
      if (FORGET_ALL.test(text)) return does(async () => ((book.list.length || routines.list.length || lessons.list.length) && (await sure('Forget everything I’ve learned from you, your corrections and the jobs I know the way for? That can’t be taken back.'))) || (forgetAll() ? 'Done, I’ve forgotten everything I had learned.' : 'I had not learned anything yet.'));
      if (FORGET_LAST.test(text) && book.list.some((l) => l.id === latest)) return does(() => (book.remove(latest), 'Okay, I won’t go by that.'));
      const told = !running && on() && was && Date.now() - was.at < RULE_MS && rule(text);
      if (!told) return null;
      // "From now on use metric units" is about everything, so it belongs to the memory. "Next time" is about this.
      if (/^(?:from now on|in (?:the )?future|for the future)\b|(?:from now on|in (?:the )?future)$/i.test(text) && !LEANS.test(told.text)) return null;
      const { ask } = was.fixed || was;
      if (pointsBack(ask) || (!told.text && !told.learn && !told.right)) return null;
      return does(() => {
        // "Do it like this every time": what he has just done is the way.
        if (told.right) {
          const entries = was.entries || [], right = steps(was, '');
          return learn({ ask, said: 'do it this way every time', did: [], route: right, sure: whole(entries, ask) }) ? 'Got it. I’ll do it the same way every time.' : 'That is something I don’t keep, but I’ll mind it for now.';
        }
        if (told.learn) {
          const known = book.list.find((l) => same(l.ask, ask));
          return known ? 'I have. Next time I’ll do it that way from the start.' : learn({ ask, said: '', did: steps(was, '') }) ? 'Okay, I’ll do that differently next time. Tell me how you want it, and I’ll remember that too.' : 'Tell me how you want it, and I’ll remember it.';
        }
        const kept = learn({ ask, said: told.text, did: told.that ? steps(was, told.text) : [], also: !told.that });
        return kept ? 'Got it. I’ll do it that way next time.' : 'That is something I don’t keep, but I’ll mind it for now.';
      });
    },
  });

  // --- the page --------------------------------------------------------------------------------------
  const things = { interval: 'an interval timer', stopwatch: 'a stopwatch', pomodoro: 'a pomodoro timer', pick: 'a random picker', score: 'a scoreboard', progress: 'a progress bar', cards: 'flashcards', month: 'a calendar' };
  const mine = () => ctx.parts?.terms?.all?.() || []; // words that they have explained to him: facts of his memory, see terms.js
  const view = () => ({
    on: on(),
    corrections: book.list.map(({ id, ask, said, did, sure, redo, by, at, n, chat }) => ({ id, ask, said, did, sure: sure || !!redo, by, at, n, chat: !!chat })).reverse(),
    tricks: lessons.list.map((l) => ({ app: nameOf(l.app), key: [l.app, l.not, l.but].join('\n'), not: l.not, but: l.but, at: l.at, sure: l.n > 1 })).reverse(),
    ways: routines.list.map((r) => ({ key: r.key, ask: r.ask, steps: r.lines.length, sure: !!r.sure, at: r.at })).reverse(),
    words: Object.entries(taught()?.learnt || {}).map(([words, thing]) => ({ words: words.replace(/#/g, '…'), key: words, thing: things[thing] || `a ${thing}` })).concat(mine().map((t) => ({ words: t.says, key: `term ${t.id}`, thing: t.means }))).reverse(),
  });
  const tell = () => home?.tell('learned', view());
  let learns = on();
  ctx.onSettings?.(() => learns !== (learns = on()) && tell()); // switched by a word: the page that is open says so as well
  book.changed = tell;
  for (const o of [routines, lessons]) {
    const { save } = o;
    o.save = function (...a) {
      const r = save.apply(this, a);
      tell();
      return r;
    };
  }
  /** What went last from the ways or the tricks, for as long as nothing else goes. What was learned meanwhile stays. */
  let lately = null;
  const keepBack = (o) => {
    const was = [...o.list];
    lately = () => {
      const gone = was.filter((x) => !o.list.includes(x)), at = was.indexOf(gone[0]);
      o.list = [...o.list.slice(0, at), ...gone.slice(0, 1), ...o.list.slice(at)];
      o.save();
    };
  };
  home?.page('learned', {
    list: view,
    add: ({ ask, said } = {}) => {
      if (!on()) throw new Error('Learning is switched off.');
      if (!tidy(ask) || !tidy(said)) throw new Error('Fill in both, and I’ll remember it.');
      if (!book.add({ ask, said, by: 'mine' })) throw new Error('I don’t keep passwords, numbers of accounts or private matters.');
    },
    edit: ({ id, ask, said } = {}) => void book.edit(Number(id), { ask, said }),
    remove: (id) => book.remove(Number(id)),
    undo: () => book.undo(),
    dropTrick: (key) => {
      keepBack(lessons);
      lessons.list = lessons.list.filter((l) => [l.app, l.not, l.but].join('\n') !== key);
      lessons.save();
    },
    dropWay: (key) => {
      keepBack(routines);
      routines.list = routines.list.filter((r) => r.key !== key);
      routines.save();
    },
    dropWord: (key) => {
      const term = /^term (\d+)$/.exec(key), { memory } = ctx.parts?.memory || {};
      if (term && memory) {
        if (memory.remove([Number(term[1])]).length) lately = () => (memory.undo(), tell());
        return void tell();
      }
      const thing = taught()?.learnt?.[key];
      ctx.parts?.sense?.unlearn?.(key);
      if (thing) lately = () => (ctx.parts?.sense?.relearn?.(key, thing), tell());
      tell();
    },
    /** Brings back the last of these three that went. */
    undrop: () => {
      const back = lately;
      lately = null;
      if (!back) throw new Error('That can’t be brought back any more.');
      back();
    },
    clear: () => forgetAll(),
    switch: (next) => {
      talk.emit('prefer', { learning: next === true });
      tell();
    },
  });
  return { book, sum, inside: { view, state: () => ({ was, fix }) } };
};
