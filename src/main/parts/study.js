'use strict';
// The study coach: notes, a topic or a list become cards, he asks them in many ways, and each comes back on its day. The cards
// and their days are in ../study; here they get their documents, their voice, the reminder and the page.
const fs = require('fs/promises');
const { saveNew } = require('../save-once');
const os = require('os');
const path = require('path');
const { Decks } = require('../study/store');
const { Quiz, many, near } = require('../study/quiz');
const { make, fromTopic } = require('../study/maker');
const { understand, during, examining, wayIn, topicIn, aside, missed } = require('../study/phrases');
const { startOf, mastery, stages, strength } = require('../study/schedule');
const { Exam, score, told: toldExam } = require('../study/exam');
const { Pairs, pairIn } = require('../study/pairs');
const { WAYS, gapOf, forPairs, kindOf } = require('../study/ways');
const { forOthers: elsewhere } = require('../study/aside');
const { planOf, seenBy, minutesFor } = require('../study/plan');
const { parse, csv } = require('../study/exchange');
const { explain, told: toldWhy, forBoard } = require('../study/explain');
const { CLOCK24, MONTH_FIRST } = require('../tasks/skill');
const { plan } = require('../local');
const turnOf = require('../learn/turn');
const onBoard = require('../learn/board');

const IDLE_MS = 10 * 60e3; // without an answer for so long, what is said is for others again
const FRESH_MS = 60e3; // and so soon when they are not on its page: they have gone on to something else
const LATELY_MS = 30 * 60e3; // so long "what did I get wrong?" is about the last round
const LOOK_MS = 5 * 60e3; // how often he looks whether a reminder is due
const HEAT = 84; // days of the calendar on the page
const PAGE_FIRST = 'Open “Study” in my window to add notes, copy a text and say “quiz me on what I copied”, or name a topic: “make cards about the French Revolution”.';
const LISTS = /\.(?:csv|tsv|txt)$/i; // it may hold cards that are ready made
const HELD = /^(?:(?:my |study |class |all )*(?:notes?|cards?|flash ?cards?|decks?|documents?|files?|summary))$/i; // a name that names nothing

const dayText = (day, today) => {
  const n = day - today;
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${new Date(startOf(day)).toLocaleDateString('en-US', n < 7 ? { weekday: 'long' } : { weekday: 'long', month: 'long', day: 'numeric' })}`;
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const end = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
/** Two to a few words on one line are a topic; a text is their notes. */
const isTopic = (t) => !/\n/.test(t.trim()) && t.trim().length <= 140 && t.trim().split(/\s+/).length <= 16 && !/[.!]\s+\S/.test(t.trim());

module.exports = (ctx) => {
  const local = { h24: CLOCK24(), monthFirst: MONTH_FIRST() }; // asking Windows for it takes longer than all the rest
  const { app, agent, talk, settings, home, files, clipboard, parts = {}, onQuit } = ctx;
  const decks = new Decks(path.join(app.getPath('userData'), 'study.json'), ctx.study);
  const { once, plain, spoken: aloud, figure } = parts.learn;
  const deps = { decks, once, may: () => !!settings.key(), random: ctx.study?.random };
  const quiz = new Quiz(deps), exam = new Exam(deps), pairs = new Pairs(deps);
  let making = null; // { name, done, all, stop }
  let seen = false, left = 0; // whether they have the page in front of them, and since when no more

  // --- being heard ------------------------------------------------------------------------------
  /** For what comes by itself or from the page: in the bar and aloud if he is up, else only on the page. */
  const tell = (text) => void (talk.active && text && talk.emit('caption', { kind: 'done', text: plain(text), ...voiced(text), by: null }));
  const told = (text) => ({ answer: plain(text), ...voiced(text) });
  /** Formulas and gaps are read as words. What has none is read as it stands. */
  const voiced = (text) => (/[$_]|\*\*/.test(text) ? { voice: text.split('\n').map(aloud).join('\n') } : {});

  // --- notes ------------------------------------------------------------------------------------
  const { readFile, copied, noteFile, nameOf, LONGEST } = parts.learn.source;
  const begun = ({ text, ...from }, more) => begin(fromText(text, 'My notes'), { ...from, ready: parse(text).length, ...more });

  const STILL = 'I’m still making the cards before these.', NO_KEY = 'For that I need your OpenAI key. A list of “term - answer” works without it.';
  const HALF = 'So far the cards are from a part of your notes only. The rest is kept, press “Go on” to make them';
  /** Makes a deck, or adds to one. One at a time. @param source gives { text | topic | cards, name, left, source } @returns the deck */
  async function build(source, { name = '', into = null, exam = null, goesOn = false } = {}) {
    if (making) throw new Error(STILL);
    if (!into) decks.spare();
    const stop = new AbortController(), mine = (making = { name: into?.name || name || 'your notes', done: 0, all: 0, stop, deck: into });
    const before = (into && !goesOn && into.rest) || '', still = (rest) => [before, rest].filter(Boolean).join('\n\n');
    let n = 0;
    changed();
    try {
      const got = await source(stop.signal);
      mine.name = into?.name || name || got.name || 'My notes';
      changed();
      const ready = got.cards || (got.topic ? [] : parse(got.text)); // what is a list of cards already needs nobody to make them
      if (!ready.length && !settings.key()) throw new Error(NO_KEY);
      const { cards, left, rest = '', name: called } = ready.length ? { cards: ready, left: '' } : got.topic ? await fromTopic(once, got.topic, { signal: stop.signal, had: into?.cards, most: got.most || 14 }) : await make(once, got.text, { signal: stop.signal, had: into?.cards, onPiece: (done, all) => (Object.assign(mine, { done, all }), changed()), onCards: (some, rest) => {
        // They are there piece by piece: whatever comes in between, what is made and paid for stays, and the rest of the notes with it.
        if (!mine.deck && some.length) mine.deck = decks.add({ name: cap(mine.name), source: got.source || '', exam, cards: some });
        else if (mine.deck) n += decks.extend(mine.deck, some);
        if (mine.deck) decks.edit(mine.deck, { rest: still(rest), left: still(rest) ? HALF : mine.deck.left });
      } });
      if (stop.signal.aborted) return mine.deck;
      if (!cards.length) throw new Error(got.topic ? `I couldn’t write good cards on “${got.topic}”. Try it in other words, or give me notes.` : 'I found nothing in it to ask about. Notes with facts, terms or dates work best.');
      if (got.topic && called && !name) mine.name = called;
      const out = [got.left, left].filter(Boolean).join('. ');
      if (!mine.deck) return (mine.deck = decks.add({ name: cap(mine.name), source: got.source || '', left: out, exam, cards }));
      if (into && !(decks.extend(into, cards) + n)) throw new Error('There was nothing new in it for this deck.');
      decks.edit(mine.deck, { rest: still(rest), left: out || (still(rest) ? HALF : goesOn || !into ? '' : into.left) });
      return mine.deck;
    } catch (e) {
      if (stop.signal.aborted) return mine.deck;
      throw e;
    } finally {
      if (making === mine) making = null;
      changed();
    }
  }
  const fromFile = (file) => async (signal) => {
    const raw = LISTS.test(file) ? await fs.readFile(file, 'utf8').catch(() => '') : '', cards = raw.length < LONGEST ? parse(raw) : [];
    return { ...(cards.length ? { cards } : await readFile(file, signal)), name: nameOf(file), source: path.basename(file) };
  };
  /** The notes of a deck that no cards have been made from yet, because something came in between. */
  const restOf = (deck) => {
    if (!deck.rest) throw new Error('There is nothing left to do for it.');
    return async () => ({ text: deck.rest, name: deck.name });
  };
  const ofFile = (file) => ({ name: nameOf(file), from: path.basename(file), needs: !LISTS.test(file) });
  const fromText = (text, name) => async () => ({ text: String(text).slice(0, LONGEST), name, source: 'A text you gave me' });
  const onTopic = (topic, most = 0) => async () => ({ topic, most: most && Math.min(30, Math.max(5, most)), name: cap(topic).slice(0, 80), source: 'General knowledge' });

  /** Tells at once that it is being done, and what came of it when it is there. */
  function begin(source, { name, from, ask, way, topic, most = 0, ready = 0, needs = true, into = null }) {
    const { epoch } = talk;
    if (making) return told(STILL);
    if (needs && !ready && !settings.key()) return told(NO_KEY);
    const had = into?.cards.length || 0;
    let halted = false; // they want quiet
    build(source, { name, into, goesOn: !!into }).then((deck) => {
      if (!deck || halted) return;
      const made = `${many(deck.cards.length - had, had ? 'more card' : 'card')} ${topic ? 'on' : had ? 'for' : 'from'} ${deck.name}.${deck.left ? ` ${deck.left}.` : ''}`;
      const first = ask && !quiz.going && !exam.going && !agent.running && epoch === talk.epoch ? quiz.start([deck], { way }) : '';
      tell(first ? `${made} Here’s the first.\n${first}` : `I made ${made} Say “quiz me” whenever you like.`);
    }, (e) => tell(e.message));
    making?.stop.signal.addEventListener('abort', () => (halted = true));
    if (ready) return told(`${cap(many(ready, 'card'))} stand there ready made. I take them as they are.`);
    if (topic) return told(`I’m writing ${most > 30 ? '30 cards, the most at once,' : 'cards'} about ${topic}, from general knowledge and not from your notes. Check what has to be exact.`);
    return told(`I’m making cards from ${from}. For that its text goes to OpenAI once; the cards stay on this PC.`);
  }

  // --- what is said ------------------------------------------------------------------------------
  const facts = () => {
    const due = decks.allDue(), n = due.reduce((a, d) => a + d.all, 0);
    if (!decks.decks.length) return `You have no study cards yet. ${PAGE_FIRST}`;
    if (!n) return `Nothing is due today. ${nextDue()}`.trim();
    return `${cap(many(n, 'card'))} today: ${due.slice(0, 3).map((d) => `${d.all} in ${d.deck.name}`).join(', ')}. Say “quiz me” to begin.`;
  };
  const nextDue = () => {
    const days = decks.decks.flatMap((d) => d.cards.map((c) => c.due)).filter((d) => d !== null && d > decks.today);
    return days.length ? `The next ones come back ${dayText(Math.min(...days), decks.today)}.` : '';
  };
  const weak = () => {
    const list = decks.decks.flatMap((d) => decks.topics(d).filter((t) => t.weak).map((t) => ({ ...t, deck: d.name }))).sort((a, b) => a.strength - b.strength).slice(0, 3);
    return list.length ? `You could use some practice in ${list.map((t) => (t.topic === 'General' ? t.deck : t.topic)).join(', ')}. They come up more often until you know them.` : decks.decks.length ? 'No weak spots that I can see so far.' : `You have no study cards yet. ${PAGE_FIRST}`;
  };

  /** What is to be seen as well is shown in his window. */
  const SHOWN = new Set(['flip', 'pairs']);
  async function startQuiz(about) {
    if (exam.going) return told('An exam is going on. Hand it in first, or say “cancel the exam”.');
    if (about.here) return begun(await copied(about), { ask: true, way: about.way });
    const { pick = '', most = 0, way = 'type' } = about;
    if (SHOWN.has(way) && (!about.name || decks.named(about.name)) && decks.decks.length) home.open('study');
    if (way === 'pairs') {
      const deck = about.name && decks.named(about.name);
      if (about.name && !deck) return null;
      const n = pairs.start(deck ? [deck] : playable());
      return told(n ? `${n} pairs. Press a question and then its answer, or say “two and C”.` : 'For pairs I need three cards or more with short answers.');
    }
    if (pick) {
      const deck = about.name && decks.named(about.name), q = decks.decks.length ? quiz.start(deck ? [deck] : decks.decks, { pick, most, way }) : '';
      if (!decks.decks.length) return told(`I have nothing to ask you yet. ${PAGE_FIRST}`);
      if (q) return told(`${pick === 'hard' ? 'The hard ones' : 'The easier ones'}${deck ? ` in ${deck.name}` : ''}, ${many(quiz.left, 'card')}.\n${q}`);
      return told(pick === 'hard' ? `You haven’t had trouble with any${deck ? ` in ${deck.name}` : ''} so far. Say “quiz me” for the usual round.` : 'There are none yet that you know for sure. Say “quiz me” to begin.');
    }
    if (!about.name || HELD.test(about.name)) {
      if (!decks.decks.length) return told(`I have nothing to ask you yet. ${PAGE_FIRST}`);
      const due = decks.allDue().map((d) => d.deck);
      const q = quiz.start(due.length ? due : decks.decks, { all: !due.length, most, way });
      return told(due.length ? `${opening()}\n${q}` : `Nothing is due today, so this is extra practice.\n${q}`);
    }
    const deck = decks.named(about.name);
    if (deck) {
      const q = quiz.start([deck], { most, way });
      return told(q ? `${opening()}\n${q}` : `Nothing in ${deck.name} is due today, so this is extra practice.\n${quiz.start([deck], { all: true, most, way })}`);
    }
    // “Quiz me on the French Revolution”: cards are written first, and he says that they are general knowledge.
    if (!about.notes && (way === 'flip' || (about.asks && settings.key()))) return begin(onTopic(about.asked || about.name, most), { topic: about.asked || about.name, ask: true, way });
    if (!about.notes) return null; // a subject in general is for the model
    const file = await noteFile(about);
    if (file) return begin(fromFile(file), { ...ofFile(file), ask: true, way: about.way });
    return told(`I found no notes called “${about.name}”. ${PAGE_FIRST}`);
  }
  const opening = () => `${quiz.now.name}, ${many(quiz.left, 'card')}.`;

  /** Pairs want a deck, not all of them: the one with the most for today that has enough short answers. */
  const playable = () => [...decks.decks].sort((a, b) => decks.due(b).all - decks.due(a).all).filter((d) => forPairs(d.cards).length >= 3).slice(0, 1);

  // --- an exam ---------------------------------------------------------------------------------------
  const clockWords = (ms) => (ms < 90e3 ? `${Math.max(1, Math.round(ms / 1000))} seconds` : many(Math.round(ms / 60e3), 'minute'));
  const asksNow = () => `Question ${exam.now.i + 1} of ${exam.now.items.length}. ${exam.line}`;
  function examine({ name, n, minutes }) {
    if (exam.going) return told(`One is going on already.\n${asksNow()}`);
    const deck = name ? decks.named(name) : null;
    if (name && !deck) return null;
    const list = deck ? [deck] : nextExam() ? [nextExam()] : decks.decks;
    quiz.stop(), pairs.stop();
    const got = exam.start(list, { n: n || undefined, minutes });
    home.open('study');
    return told(`${exam.now.name}, ${many(got, 'question')}${n > got ? ', as many as there are cards' : ''}, ${exam.now.minutes ? many(exam.now.minutes, 'minute') : 'no time limit'}. No help until the end. Say “next”, “back” or “hand it in”.\n${asksNow()}`);
  }
  const nextExam = () => decks.decks.filter((d) => decks.examOf(d) !== null).sort((a, b) => a.exam - b.exam)[0] || null;
  async function handIn(more) {
    const { now } = exam, result = await exam.hand(more);
    return result ? `${now.name}. ${toldExam(result)} Every question is on the page to go through.` : 'One moment.';
  }
  /** What is said while an exam is on. null: it is for somebody else */
  function inExam(text, spoken) {
    const act = examining(text), step = (i) => (exam.go(i), told(asksNow()));
    if (exam.marking) return act ? async () => told('One moment, I’m marking it.') : null;
    const { i, items } = exam.now;
    switch (exam.chooses(text, spoken) ? '' : act) {
      case 'next': case 'blank': return async () => (i + 1 < items.length ? step(i + 1) : told(lastOne()));
      case 'back': return async () => step(i - 1);
      case 'repeat': return async () => told(asksNow());
      case 'hand': return async () => told(await handIn());
      case 'time': return async () => told(`${exam.now.ends ? `${cap(clockWords(exam.now.ends - Date.now()))} left` : 'There is no time limit'}, and ${items.length - exam.answered} of ${items.length} still open.`);
      case 'drop': return async () => (exam.drop(), told('Okay, the exam is off. Nothing of it counts.'));
      case 'help': return async () => told('No help in an exam. We go through all of it at the end.');
    }
    if (!exam.chooses(text, spoken) && (/choice|truefalse/.test(exam.item.way) || aside(text) || forOthers(text))) return null;
    return async () => {
      exam.reply(text, { spoken });
      return i + 1 < items.length ? step(i + 1) : told(lastOne());
    };
  }
  const lastOne = () => { const open = exam.now.items.length - exam.answered; return `That was the last one. ${open ? `${cap(many(open, 'question is', 'questions are'))} still open. ` : ''}Say “hand it in” when you’re done.`; };
  exam.on('over', (result) => result.late && tell(`${result.name}. ${toldExam(result)}`));

  // --- how it stands, and the way to the exam ---------------------------------------------------------
  function howIn(deck) {
    const { today } = decks, n = stages(deck.cards), pct = Math.round(mastery(deck.cards, today) * 100), weakest = decks.topics(deck).filter((t) => t.weak).slice(0, 2).map((t) => t.topic), due = decks.due(deck).all, last = decks.tests.find((t) => t.decks?.includes(deck.id)), at = decks.examOf(deck);
    if (n[0] === deck.cards.length) return `You haven’t begun with ${deck.name} yet. ${cap(many(deck.cards.length, 'card'))} wait for you.`;
    return [`You know ${deck.name} at ${pct} percent: ${n[3]} of ${many(deck.cards.length, 'card')} ${n[3] === 1 ? 'is' : 'are'} known, ${n[2]} nearly, ${n[1]} you’re still learning${n[0] ? `, and ${n[0]} are new` : ''}.`, weakest.length && `The weakest ${weakest.length > 1 ? 'topics are' : 'topic is'} ${weakest.join(' and ')}.`, last && `In your last exam you had ${Math.round(score(last.items).part * 100)} percent.`, at !== null && `The exam is ${dayText(at, today)}.`, due ? `${cap(many(due, 'card'))} for today.` : 'Nothing more today.'].filter(Boolean).join(' ');
  }
  const planFor = (deck) => planOf(deck.cards, decks.today, { exam: decks.examOf(deck), pace: deck.pace });
  function planWords(deck) {
    const at = decks.examOf(deck), { today } = decks;
    if (at === null) return `Tell me the day of the ${deck.name} exam, such as “my ${deck.name} exam is on Friday”, and I plan the way there.`;
    const plan = planFor(deck), first = plan[0], tests = plan.filter((d) => d.kind === 'test').map((d) => dayText(d.day, today)), all = seenBy(plan);
    if (at === today) return `The ${deck.name} exam is today. Go over your weak spots once, and then leave it. Good luck.`;
    return [`The ${deck.name} exam is ${dayText(at, today)}, in ${many(at - today, 'day')}.`, first.all ? `Today ${many(first.all, 'card')}, about ${many(first.minutes, 'minute')}.` : first.done ? 'Today is done.' : 'Nothing for today.', all !== null && all > today && `You’ll have seen every card by ${dayText(all, today).replace(/^on /, '')}.`, tests.length && `I’d try an exam ${tests.join(' and again ')}.`, 'If you miss a day, I spread the rest anew.'].filter(Boolean).join(' ');
  }
  function plans({ name }) {
    const deck = name ? decks.named(name) : nextExam() || decks.decks[0];
    if (!deck) return null;
    home.open('study');
    return told(planWords(deck));
  }

  // --- "why?" ------------------------------------------------------------------------------------------
  const asked = new Map();
  /** The explanation of a card: the one that is kept with it, or a new one. @param again another one, as this did not help */
  async function whyOf(id, { again = false } = {}) {
    const at = decks.card(id);
    if (!at) throw new Error('That card is no longer there.');
    if (at.card.why && !again) return at.card.why;
    if (!settings.key()) throw new Error('To explain it I need your OpenAI key.');
    if (!asked.has(id)) {
      asked.set(id, explain(once, at.card, { draws: (f) => !!figure(f) }).finally(() => asked.delete(id)));
    }
    const why = await asked.get(id);
    if (!why) throw new Error('I couldn’t explain that one just now. Try again.');
    if (decks.card(id)) decks.put(id, { why });
    return why;
  }
  /** The card they speak of: the one before, or the one whose back they see. */
  const spokenOf = () => (quiz.now?.flipped || !quiz.now?.last ? (quiz.now?.flipped ? quiz.card : null) : decks.card(quiz.now.last.id)?.card);
  const AGAIN = /\b(?:again|simpler|simply|differently|better|another|other|once more)\b/i;
  async function explained(text) {
    const card = spokenOf();
    if (!card || /\bnotes?\b|\bfrom\b|\bsay\b/i.test(text) || (!card.why && !settings.key())) return quiz.explain();
    const { now } = quiz;
    now.at = Date.now();
    const why = await whyOf(card.id, { again: !!card.why && AGAIN.test(text) }).then(toldWhy, () => '');
    if (quiz.now !== now) return why;
    now.at = Date.now();
    return why ? `${why}\n${now.flipped ? 'Did you know it?' : quiz.line}` : quiz.explain();
  }
  /** All of it with drawings, on the board. */
  const toBoard = (card) => void setTimeout(() => onBoard(ctx, 'Explain this study card on the board, with drawings', 'card', forBoard(card)));

  /** On with the cards of a deck that something came in between of. */
  function theRest(name) {
    const deck = name ? decks.named(name) : decks.decks.find((d) => d.rest);
    return deck?.rest && making?.deck !== deck ? begin(restOf(deck), { name: deck.name, from: `the rest of your notes for ${deck.name}`, into: deck }) : null;
  }
  async function makeCards(about) {
    if (about.topic) return begin(onTopic(about.topic, about.most), { topic: about.topic, most: about.most });
    if (about.here) return begun(await copied(about));
    if (HELD.test(about.name)) return told(`Which notes? Tell me the name of the document. Or: ${PAGE_FIRST.charAt(0).toLowerCase()}${PAGE_FIRST.slice(1)}`);
    const file = await noteFile(about);
    return file ? begin(fromFile(file), ofFile(file)) : told(`I found no notes called “${about.name}”. ${PAGE_FIRST}`);
  }

  function setExam({ name, day }) {
    const deck = decks.named(name);
    if (!deck) return null; // it may be for their calendar
    if (day < decks.today) return told('That day is over already.');
    decks.edit(deck, { exam: day });
    const { all } = decks.due(deck), unseen = deck.cards.filter((c) => c.due === null).length;
    return told(`Got it, ${deck.name} is ${dayText(day, decks.today)}. ${unseen ? `I’ll spread the ${unseen} new cards so you’ve seen them all before. ` : ''}${all ? `${cap(many(all, 'card'))} for today.` : 'Nothing for today.'}`);
  }

  /** Whether what is said now is likely meant for it: its page is in front, or it has asked just now. A quiz that lies open
   *  behind other work hears only its own name and an answer that is right. @param at when they last had to do with it */
  const listens = (at) => { const now = Date.now(); return now - at < IDLE_MS && (seen || now - Math.max(at, left) < FRESH_MS + quiz.line.length * 60); };
  const NAMED = /\b(?:quiz|questions?|cards?|test|exam|round|session|studying|hint|clue)\b/i;
  /** Whether it is plainly for somebody else: an order, a question to Bob, or what another part of him understands. */
  function forOthers(text) {
    if (elsewhere(text, (exam.going ? exam.item?.a : quiz.card?.a) || '') || plan(text, talk.env).steps.length) return true;
    if (text.trim().split(/\s+/).length < 3) return false;
    return talk.skills.some((s) => {
      try {
        return s !== skill && !!s.match(text, { running: false, wasAsked: false, practice: true });
      } catch {
        return false;
      }
    });
  }

  async function follow(act, text = '') {
    // On a card they have not answered yet, not understanding it calls for a nudge.
    if (act === 'lost') return spokenOf() && quiz.now.last?.mark !== 'right' ? explained('again') : quiz.hint();
    if (act === 'explain') return explained(text);
    if (act === 'board') {
      const card = spokenOf();
      if (!card) return `Answer first, then I’ll draw it. ${quiz.line}`;
      toBoard(card);
      return '';
    }
    if (act === 'blank' && !quiz.now.flipped && quiz.posed?.way === 'flip' && !/know|idea|clue|remember|forg/i.test(text)) return quiz.flip(); // "show me the answer"
    return act === 'hard' || act === 'easy' ? quiz.only(act) : quiz[act]();
  }
  /** What it means for the quiz. A few of these words may be the very answer: "deeper", "slower", "go on". */
  function steers(text, spoken) {
    const act = during(text) || (/^\W*slower\W*$/i.test(text) ? 'repeat' : '');
    return ['repeat', 'explain', 'skip'].includes(act) && !quiz.now.unsure && !quiz.now.flipped && quiz.reads(text, spoken) === 'right' ? '' : act;
  }
  const SETTLES = /^(?:yes|yeah|yep|yup|no|nope|not yet|almost|nearly|i did|i didn['’]?t|right|wrong|not really|kind of|half|(?:i )?(?:knew|know|had|got) (?:it|that|this)|(?:i )?(?:forgot|missed))\b/i;
  const does = (run, care = 'soon') => ({ care, run: () => run().catch((e) => told(e.message)) });
  /** What they did not know in the round or the exam that is just over. */
  function missedLately(now = Date.now()) {
    const last = Math.max(quiz.going ? 0 : quiz.result?.at || 0, exam.going ? 0 : exam.result()?.at || 0);
    if (!last || now - last > LATELY_MS) return null;
    const r = exam.result(), ours = r?.at !== last, of = ours ? quiz.result.missed : r.missed, list = of.map((id) => decks.card(id)?.card).filter(Boolean);
    if (ours && !quiz.result.done) return null; // nothing was answered in it
    if (of.length && !list.length) return { at: last, text: `You missed ${of.length}, but ${of.length === 1 ? 'that card is' : 'those cards are'} no longer there.` };
    return { at: last, text: list.length ? `You missed ${list.length}. ${list.slice(0, 3).map((c) => `${end(c.q)} ${end(cap(c.a))}`).join('\n')}${list.length > 3 ? '\nThe others are on the page.' : ''}` : 'Nothing. You had all of them.' };
  }
  const skill = {
    order: 9.02, // while he asks, "next", "again" and "explain it" are about the card; what is for others is passed on
    match(text, about = {}) {
      const { wasAsked = false, spoken = false } = about;
      if (wasAsked) return null;
      const said = understand(text, local), others = (exam.going || quiz.going || pairs.going) && turn.later('study', text, about);
      if (missed(text) && !quiz.going && !exam.going) {
        const over = missedLately();
        return over && !turn.later('studied', text, about) ? does(async () => told(over.text)) : null;
      }
      if (exam.going && !quiz.going && !others && Date.now() - exam.now.at < IDLE_MS && (listens(exam.now.at) || (NAMED.test(text) && examining(text)))) {
        const run = inExam(text, spoken);
        if (run) return does(run, 'certain');
      }
      const pair = pairs.going && !others && pairIn(text);
      if (pair) return does(async () => {
        const { ok, over } = pairs.match(pair.q, pair.a);
        return told(over ? pairsOver() : ok ? 'Right.' : 'Not those two.');
      });
      const another = said && (said.act !== 'quiz' || said.sure) && !during(text) && !(said.way && (!said.name || quiz.now?.list.some((d) => d === decks.named(said.name)))); // "quiz me on history", in the middle of biology
      if (quiz.going && !another && !others && Date.now() - quiz.now.at < IDLE_MS && (listens(quiz.now.at) || (NAMED.test(text) && during(text)) || (quiz.chooses(text, spoken) ? /^\W*[a-h]\W*$/i.test(text) : quiz.reads(text, spoken) === 'right'))) {
        if (quiz.now.held) return forOthers(text) && !during(text) ? null : does(async () => { // the page still shows the one before
          quiz.now.held = false;
          const act = during(text);
          return told(act && act !== 'skip' ? act === 'stop' ? quiz.finish() : await follow(act, text) : quiz.line);
        });
        if (quiz.chooses(text, spoken) && !quiz.now.asking) return does(async () => told(await quiz.answer(text, { spoken })), 'certain'); // "the last one" is one of the answers here
        const act = steers(text, spoken), way = !act && wayIn(text);
        if (way) return does(async () => way.way === 'pairs' ? startQuiz({ way: 'pairs' }) : told(quiz.switch(way.way)));
        const topic = !act && !quiz.now.asking && !quiz.now.unsure && quiz.reads(text, spoken) !== 'right' && topicIn(text);
        if (topic && quiz.now.list.some((d) => d.cards.some((c) => near(c.topic, topic)))) return does(async () => told(quiz.only(topic)));
        if (act === 'stop') return does(async () => told(quiz.finish()), 'now');
        // "I don't know" while the first answer is still being looked at would count twice.
        if (quiz.now.asking) return act ? does(async () => told('One moment.')) : null;
        const open = quiz.now.unsure || quiz.now.flipped;
        if (act && !(open && act === 'mine')) return does(async () => told(await follow(act, text)));
        if (open && SETTLES.test(text.trim())) return does(async () => told(quiz.settle(text.replace(/’/g, "'"))));
        if (!text.trim() || aside(text) || (/^(?:unsure|wrong)$/.test(quiz.reads(text, spoken)) && forOthers(text))) return null;
        // With answers to choose from, or the back in sight, only a few words can be a try that went wrong.
        if ((open || /choice|truefalse/.test(quiz.posed?.way)) && quiz.reads(text, spoken) !== 'right' && text.trim().split(/\s+/).length > (open ? 3 : 5)) return null;
        return does(async () => {
          const reply = await quiz.answer(text, { spoken });
          return reply === null ? null : reply ? told(reply) : true; // null: it was no answer at all, so somebody else has it
        }, 'certain');
      }
      if (!said || (said.held && !decks.decks.length)) return null;
      switch (said.act) {
        case 'page': return does(async () => (home.open('study'), told('Here are your cards.')));
        case 'due': return decks.decks.length || /stud|card/i.test(text) ? does(async () => told(facts())) : null;
        case 'weak': return decks.decks.length ? does(async () => told(weak())) : null;
        case 'when': {
          const deck = decks.named(said.name);
          return deck && decks.examOf(deck) !== null ? does(async () => told(`${deck.name} is ${dayText(deck.exam, decks.today)}, ${deck.exam === decks.today ? 'good luck' : `in ${many(deck.exam - decks.today, 'day')}`}.`)) : null;
        }
        case 'examine': return decks.decks.length && (!said.name || decks.named(said.name)) ? does(async () => examine(said)) : null;
        case 'how': return decks.named(said.name) ? does(async () => told(howIn(decks.named(said.name)))) : null;
        case 'plan': return decks.decks.length && (said.name ? decks.named(said.name) : said.sure) ? does(async () => plans(said)) : null;
        case 'exam': return decks.named(said.name) ? does(async () => setExam(said)) : null;
        case 'make': return does(async () => makeCards(said));
        case 'rest': return decks.decks.some((d) => d.rest) ? does(async () => theRest(said.name)) : null;
        default: if (said.way === 'type' && !said.name && /^typ/i.test(text.trim())) return null; // "type it" is for the program in front
          return said.way && !said.held ? does(async () => startQuiz(said)) : !said.sure && !(said.name && decks.named(said.name)) ? null : said.name && !said.notes && !said.asks && !decks.named(said.name) ? null : does(async () => startQuiz(said));
      }
    },
  };
  talk.use(skill);
  const turn = turnOf(agent), touched = () => (quiz.going ? quiz.now.at : exam.going ? exam.now.at : 0);
  turn.add('study', { at: () => (Date.now() - touched() < IDLE_MS ? touched() : 0), takes: (text, about) => !(understand(text, local)?.act === 'make') && !!skill.match(text, about) });
  turn.add('studied', { at: () => missedLately()?.at || 0, takes: missed });
  talk.on('stopped', () => {
    making?.stop.abort();
    if (quiz.going && talk.active) talk.emit('caption', { kind: 'done', text: quiz.finish(), voice: '', by: null }); // read, not heard: they want quiet
    else quiz.stop();
    pairs.stop();
  });
  const pairsOver = () => { const r = pairs.result; return `All ${r.n} pairs in ${clockWords(r.ms)}, ${r.first} at the first go.${r.record ? ' That is your best so far.' : ''}`; };

  // --- the reminder ------------------------------------------------------------------------------
  /** Once a day, when they are at the PC and he is not in the middle of something. */
  function remind() {
    const { presence, tell: say } = parts.tasks?.inside || {}, hour = new Date(decks.now()).getHours();
    if (!settings.get('studyRemind') || decks.reminded === decks.today || quiz.going || exam.going || pairs.going || making || agent.running || talk.busy > 0 || hour < 8 || hour >= 22) return false;
    if (!presence || presence() !== 'here' || decks.days[decks.today]) return false;
    // New cards alone are no reason to speak up, unless an exam is near.
    const due = decks.allDue().filter((d) => d.back || decks.examOf(d.deck) !== null), n = due.reduce((a, d) => a + d.all, 0);
    if (!n) return false;
    decks.reminded = decks.today;
    decks.changed();
    const near = due.map((d) => d.deck).filter((d) => decks.examOf(d) !== null).sort((a, b) => a.exam - b.exam)[0];
    say(`${cap(many(n, 'study card'))} for today${due.length === 1 ? ` in ${due[0].deck.name}` : ''}.${near ? ` The ${near.name} exam is ${dayText(near.exam, decks.today)}.` : ''} Say “quiz me” when it suits you.`);
    return true;
  }
  const clock = setInterval(remind, LOOK_MS);
  clock.unref?.();

  // --- the page ----------------------------------------------------------------------------------
  const shown = (d) => ({
    id: d.id, name: d.name, source: d.source, left: making?.deck === d ? '' : d.left, rest: !!d.rest && making?.deck !== d, exam: decks.examOf(d) === null ? null : { day: new Date(d.exam * 86400e3).toISOString().slice(0, 10), text: dayText(d.exam, decks.today), days: d.exam - decks.today },
    ...decks.due(d), count: d.cards.length, seen: d.cards.filter((c) => c.due !== null).length, topics: decks.topics(d), stages: stages(d.cards), sits: mastery(d.cards, decks.today), pace: d.pace, example: d.example, general: d.cards.length > 0 && d.cards.every((c) => c.general),
  });
  /** The topics that sit worst, of all the decks, those of an exam that is near first. */
  const weakest = () => decks.decks.flatMap((d) => decks.topics(d).filter((t) => t.weak && t.seen > 0).map((t) => ({ deck: d.id, name: d.name, topic: t.topic, strength: t.strength, cards: t.cards, near: decks.examOf(d) === null ? 1 : 0 }))).sort((a, b) => a.near - b.near || a.strength - b.strength).slice(0, 6);
  const shownPlan = (d, days = Infinity) => planFor(d).slice(0, days).map((x) => ({ ...x, date: new Date(x.day * 86400e3).toISOString().slice(0, 10) }));
  const shownTest = (t) => { const { part, all } = score(t.items); return { id: t.id, name: t.name, at: t.at, part, all, decks: t.decks || [] }; };
  const view = () => ({
    decks: decks.decks.map(shown), quiz: quiz.view(), result: quiz.going ? null : quiz.result || null, exam: exam.view(), examined: exam.going ? null : exam.shown, pairs: pairs.view(), paired: pairs.going ? null : pairs.result || null,
    streak: decks.streak(), next: nextDue(), remind: settings.get('studyRemind') !== false, hasKey: !!settings.key(), trouble: decks.trouble, up: !!talk.active, minutes: minutesFor(decks.allDue().reduce((n, d) => n + d.all, 0)),
    today: decks.today, days: Array.from({ length: HEAT }, (_, i) => decks.days[decks.today - HEAT + 1 + i] || 0), history: decks.history(), weak: weakest(), tests: decks.tests.slice(0, 4).map(shownTest),
    exams: decks.decks.filter((d) => decks.examOf(d) !== null).sort((x, y) => x.exam - y.exam).slice(0, 2).map((d) => ({ deck: d.id, name: d.name, days: d.exam - decks.today, text: dayText(d.exam, decks.today), plan: shownPlan(d, 7) })),
    making: making && { name: making.name, done: making.done, all: making.all }, undo: decks.bin.length > 0, can: { sheets: (home.pages?.() || []).includes('sheets'), guides: (home.pages?.() || []).includes('guides'), sheet: typeof parts.sheets?.ask === 'function' },
  });
  let telling = null;
  function changed() {
    telling ||= setTimeout(() => ((telling = null), home.tell('study', view())), 30);
  }
  decks.on('change', changed);
  quiz.on('change', changed);
  exam.on('change', changed);
  pairs.on('change', changed);
  let reminds = settings.get('studyRemind');
  ctx.onSettings?.(() => reminds !== (reminds = settings.get('studyRemind')) && changed()); // switched by a word: the page that is open says so as well

  const one = (id) => decks.get(String(id)) || (() => { throw new Error('That deck is no longer there.'); })();
  /** From the page: he says it as well when he is up. */
  const speaks = (text) => (tell(text), view());
  const running = () => {
    if (!quiz.going) throw new Error('This quiz is over.');
    quiz.now.held = false;
  };
  const free = () => {
    if (agent.running) throw new Error('I’m busy just now. Try again when I’m done.');
    if (exam.going) throw new Error('An exam is going on. Hand it in first, or leave it.');
  };
  /** What came of an answer on the page stays there until they go on, so the next question is not read out yet. */
  function onPage(told) {
    if (!quiz.going || !quiz.now.last) return speaks(told);
    quiz.now.held = true;
    return speaks(quiz.now.last.say);
  }
  /** One text for whatever they put in: a list of cards, a topic or notes. */
  const kindOfText = (text) => { const n = parse(text).length; return n ? { kind: 'cards', n, sample: parse(text).slice(0, 3).map(({ q, a }) => ({ q, a })) } : isTopic(text) ? { kind: 'topic' } : { kind: 'notes' }; };
  home.page('study', {
    view,
    /** The page is in front of them, or no longer. */
    seen: (on) => void ((seen = on === true) || (left = Date.now())),
    save: () => decks.save(),
    room: () => void ctx.shell.openExternal('ms-settings:storagesense'),
    cards: (id) => one(id).cards.map(({ id: c, q, a, also, hint, topic, from, due, general, why, ...card }) => ({ id: c, q, a, also, hint, topic, from, general, why: !!why, sits: strength(card, decks.today), stage: stages([card]).indexOf(1), due: due === null ? 'New' : due <= decks.today ? 'Today' : cap(dayText(due, decks.today).replace(/^on /, '')) })),
    /** What the box on the page holds just now, so that it can say beforehand what will be made of it. */
    peek: (text) => (typeof text === 'string' && text.trim() ? kindOfText(text.slice(0, LONGEST)) : { kind: '' }),
    /** Covers are pictures and do not change, so they are asked for once and not sent with every change. */
    covers: () => ({ example: parts.learn.subject('The solar system'), ...Object.fromEntries(decks.decks.map((d) => [d.id, parts.learn.subject(d.name, d.cards.slice(0, 6).map((c) => c.q).join(' '))])) }),
    /** What the page of one deck needs besides its cards. */
    more: (id) => {
      const deck = one(id), kinds = {};
      for (const c of deck.cards) kinds[kindOf(c)] = (kinds[kindOf(c)] || 0) + 1;
      const pick = deck.cards.filter((c) => c.wrong.length > 1 || kinds[kindOf(c)] > 2 || /^(?:year|number|yes)/.test(kindOf(c))).length;
      return { plan: shownPlan(deck), tests: decks.tests.filter((t) => t.decks?.includes(deck.id)).map(shownTest), ways: { learn: deck.cards.length, flip: deck.cards.length, type: deck.cards.length, choice: pick, truefalse: pick, gap: deck.cards.filter(gapOf).length, pairs: forPairs(deck.cards).length >= 3 ? forPairs(deck.cards).length : 0 }, best: deck.best };
    },
    /** A deck to try, which needs no key. */
    example: () => (decks.decks.find((d) => d.example) || decks.add(require('../study/example'))).id,
    async text({ text, name, into, topic } = {}) {
      if (typeof text !== 'string' || !text.trim()) throw new Error('Paste some notes first.');
      const { kind } = kindOfText(text);
      return (await build(topic === true || (topic !== false && kind === 'topic') ? onTopic(text.trim().replace(/[.?!]+$/, '')) : fromText(text, name || 'My notes'), { name: String(name || '').slice(0, 80), into: into ? one(into) : null }))?.id || null;
    },
    async file({ into } = {}) {
      const { dialog } = require('electron');
      const { filePaths } = await dialog.showOpenDialog(home.window(), { title: 'Choose your notes', properties: ['openFile'], filters: [{ name: 'Notes', extensions: ['docx', 'pdf', 'pptx', 'txt', 'md', 'rtf', 'html', 'xlsx', 'csv', ...(parts.ocr?.reader?.able ? ['png', 'jpg', 'jpeg'] : [])] }] });
      return filePaths?.[0] ? (await build(fromFile(filePaths[0]), { into: into ? one(into) : null }))?.id || null : null;
    },
    /** One that was dropped on the page: only its content comes along, so it is laid down for the moment it is read. */
    async drop({ name, bytes, into } = {}) {
      const file = path.basename(String(name || ''));
      if (!(bytes instanceof Uint8Array) || !file || bytes.length > 40e6) throw new Error('I can’t read that.');
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bob-study-')), at = path.join(dir, file);
      try {
        await fs.writeFile(at, bytes);
        return (await build(fromFile(at), { into: into ? one(into) : null }))?.id || null;
      } finally {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    },
    cancel: () => void making?.stop.abort(),
    /** On with one that was interrupted. */
    goOn: async (id) => { const deck = one(id); return (await build(restOf(deck), { into: deck, goesOn: true }))?.id || null; },
    copied: () => copied({ copied: true }).then((c) => c.text),
    start({ id, all, pick, way, topic, ids, most } = {}) {
      free();
      const some = Array.isArray(ids) ? ids.map(String) : null, list = id ? [one(id)] : all || some ? decks.decks : decks.allDue().map((d) => d.deck);
      if (way === 'pairs') {
        quiz.stop();
        if (!pairs.start(id ? list : playable(), { topic: topic && String(topic), ids: some })) throw new Error('For pairs I need three cards or more with short answers.');
        return view();
      }
      pairs.stop();
      const how = { way: Object.hasOwn(WAYS, way) ? way : 'type', most: Number(most) || 0 };
      const q = some ? quiz.start(list, { ...how, ids: some }) : pick === 'hard' ? quiz.start(id ? list : decks.decks, { ...how, pick }) : quiz.start(list, { ...how, all: !!all, topic: topic ? String(topic) : '' });
      if (!q) throw new Error('Nothing is due. You can still practice.');
      return speaks(q);
    },
    async answer(text) {
      running();
      const said = String(text ?? '').trim().slice(0, 1000), act = quiz.chooses(said) ? '' : during(said), was = quiz.now.last;
      if (!said) return view();
      if (act === 'board') return toBoard(spokenOf() || quiz.card), view();
      const told = act === 'stop' ? quiz.finish() : act ? await follow(act, said) : await quiz.answer(said);
      if (told === null) throw new Error('That doesn’t look like an answer. Try again, or skip it.');
      return quiz.now?.last !== was ? onPage(told) : speaks(told);
    },
    /** They have seen how the last one was. */
    onward() {
      if (!quiz.going) return view();
      quiz.now.held = false;
      return speaks(quiz.line);
    },
    act(name) {
      running();
      if (!['hint', 'skip', 'blank', 'mine', 'repeat', 'flip'].includes(name) || quiz.now.asking) return view();
      if (name === 'flip') return quiz.flip(), view(); // they read it
      const was = quiz.now.last, told = quiz[name]();
      return name === 'mine' && quiz.going ? ((quiz.now.held = true), view()) : quiz.now?.last !== was ? onPage(told) : speaks(told);
    },
    mark(yes) {
      running();
      if (!quiz.now.unsure && !quiz.now.flipped) return view();
      const turned = quiz.now.flipped, told = quiz.settle(yes === true ? 'yes' : yes === 'almost' ? 'almost' : 'no');
      return turned && quiz.going ? speaks(quiz.line) : onPage(told); // they have seen the back, so there is nothing to show
    },
    mine: () => (quiz.amend(), view()),
    pair: ({ q, a } = {}) => {
      const got = pairs.match(Number(q), Number(a));
      if (got.over) tell(pairsOver());
      return { ...got, view: view() };
    },
    unpair: () => (pairs.stop(), (pairs.result = null), view()),

    // An exam: nothing is said about an answer before all of it is handed in.
    examine({ id, n, minutes, topics } = {}) {
      free();
      quiz.stop(), pairs.stop();
      const list = id ? [one(id)] : decks.decks;
      if (!exam.start(list, { n: Number(n) || undefined, minutes: Number.isFinite(minutes) ? minutes : null, topics: Array.isArray(topics) ? topics.map(String) : null })) throw new Error('There are no cards to ask about.');
      return view();
    },
    reply: ({ i, text } = {}) => (exam.reply(String(text ?? ''), { i: Number.isInteger(i) ? i : undefined }), view()),
    turn: (i) => (exam.go(Number(i)), view()),
    hand: async () => (tell(await handIn()), view()),
    quit: () => (exam.drop(), view()),
    result: (id) => { const r = exam.result(id); return r && { ...r, items: r.items.map((x) => ({ ...x, why: !!decks.card(x.id)?.card.why, there: !!decks.card(x.id) })) }; },
    settle: ({ id, i, mark } = {}) => (exam.settle(String(id), Number(i), mark), exam.result(String(id))),
    shut: () => ((exam.shown = null), view()),
    /** What was missed as a worksheet, where there is somebody who makes them. */
    async sheet({ id, topics, ids } = {}) {
      if (typeof parts.sheets?.ask !== 'function') throw new Error('Worksheets are not there yet.');
      const list = id ? [one(id)] : decks.decks;
      return parts.sheets.ask({ deck: list, topics: Array.isArray(topics) ? topics.map(String) : [], cards: list.flatMap((d) => d.cards.filter((c) => ids?.includes(c.id))) }, 'I’m making a worksheet of what you missed.').answer;
    },

    async why({ id, again } = {}) {
      const why = await whyOf(String(id), { again: again === true }), card = decks.card(String(id))?.card;
      return { ...why, figure: why.figure ? figure(why.figure) : null, general: !card?.from || card.general };
    },
    board: (id) => { const at = decks.card(String(id)); if (at) toBoard(at.card); },
    hear: (id) => { const at = decks.card(String(id)); if (at) tell(at.card.why ? toldWhy(at.card.why) : at.card.a); },
    async out(id) {
      const { dialog } = require('electron'), deck = one(id);
      const { filePath } = await dialog.showSaveDialog(home.window(), { title: 'Save the cards as a table', defaultPath: `${deck.name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.csv`, filters: [{ name: 'Table', extensions: ['csv'] }] });
      if (!filePath) return null;
      return path.basename((await saveNew(filePath, csv(deck))).file);
    },
    stop: () => (quiz.going ? speaks(quiz.finish()) : view()),
    dismiss: () => ((quiz.result = pairs.result = null), view()),
    put({ deck, id, ...words } = {}) {
      const patch = Object.fromEntries(Object.entries(words).filter(([k]) => ['q', 'a', 'also', 'hint', 'topic'].includes(k)));
      // Another answer makes what was written about the old one wrong.
      const was = id && decks.card(String(id))?.card;
      if (was && typeof patch.a === 'string' && patch.a.trim() !== was.a) Object.assign(patch, { why: null, wrong: [], ...(patch.a.length > 0 && !was.from.toLowerCase().includes(patch.a.trim().toLowerCase()) && was.general && { from: '' }) });
      if (id) decks.put(String(id), patch);
      else if (!decks.extend(one(deck), [patch])) throw new Error('A card needs a question that is not there yet, and an answer.');
    },
    edit({ id, name, exam, pace } = {}) {
      const deck = one(id), patch = {};
      if (typeof name === 'string') patch.name = name;
      if (Number.isInteger(pace)) patch.pace = pace;
      if (exam === null || exam === '') patch.exam = null;
      else if (typeof exam === 'string') {
        const day = Math.round(Date.parse(`${exam}T00:00:00Z`) / 86400e3);
        if (!Number.isInteger(day) || day < decks.today) throw new Error('Choose a day that is still to come.');
        patch.exam = day;
      }
      decks.edit(deck, patch);
    },
    remove: (id) => (making?.deck?.id === String(id) && making.stop.abort(), void decks.remove(String(id))),
    undo: () => void decks.undo(),
    remind: (on) => void talk.emit('prefer', { studyRemind: on === true }),
  });

  onQuit?.(() => {
    clearInterval(clock);
    clearTimeout(telling);
    making?.stop.abort();
    exam.close();
    decks.close();
  });
  return { decks, quiz, exam, pairs, skill, view, remind, readFile };
};
