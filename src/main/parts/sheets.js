'use strict';
// Worksheets: made from a topic, from notes, from study cards or from the sheet they have in front of them, worked on with Bob
// beside, by hand or by voice, marked, and printed. How they are made, checked, marked and kept is in ../sheets; here they get
// their voice, their page and their paper.
const fs = require('fs/promises');
const { saveNew, shareExports } = require('../save-once');
const os = require('os');
const path = require('path');
const { Sheets, MOST_QUESTIONS } = require('../sheets/store');
const { Coach, cardsOf, many } = require('../sheets/coach');
const { make, adopt, KINDS, LEVELS, USUAL, MOST } = require('../sheets/make');
const { here, blank, said: wordsOf } = require('../sheets/marks');
const { understand, during } = require('../sheets/phrases');
const { keyOf, TYPES } = require('../sheets/check');
const { example } = require('../sheets/example');
const paper = require('../sheets/paper');
const turnOf = require('../learn/turn');
const onBoard = require('../learn/board');
const { missed } = require('../study/phrases');
const { docx } = require('../sheets/word');

const LONG = 20 * 60e3, SHORT = 4 * 60e3; // so long after the last work on a sheet "next question" and a mere "why?" are still about it
const READ_MS = 90e3; // so long a bare answer is one to the question that was read out
const FRESH_MS = 10 * 60e3; // so long "print it" is about the sheet that was just made
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fileName = (t) => String(t).replace(/[<>:"/\\|?*$\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)(?= *(?:\.|$))/i, '$& sheet') || 'Worksheet';
const LOOSE = new Set(['why', 'read', 'board', 'check', 'step', 'back', 'how', 'stuck', 'paper', 'answer', 'mine', 'helpon', 'try', 'harder', 'finish']);

module.exports = (ctx) => {
  const { app, agent, talk, settings, home, clipboard, parts = {}, shell, onQuit } = ctx;
  const { once, source, subject, figure, plain, spoken } = parts.learn;
  const sheets = new Sheets(path.join(app.getPath('userData'), 'sheets'), ctx.sheets), hasKey = () => !!settings.key();
  const coach = new Coach({ sheets, once, may: hasKey, now: sheets.now });
  const press = { ...paper, ...ctx.paper }; // a test gives its own, there is no printer there
  const rendering = shareExports();
  const HALF = 'Something came in between, so it is shorter than you wanted';
  let leaving = false;
  let making = null; // { name, kind, done, all, sheet, stop }
  let made = null; // { sheet, at }: the last one that was made
  let sight = false, asked = 0, sure = 0; // the page is open; when a question was read out; when they were told what is still empty
  const seen = () => sight && !!home.window()?.isVisible?.() && !home.window()?.isMinimized?.();

  // --- being heard ------------------------------------------------------------------------------
  const told = (text) => ({ answer: plain(text).replace(/\n{2,}/g, '\n'), voice: spoken(text) });
  /** For what comes by itself or from the page: in the bar and aloud if he is up, else only on the page. */
  const tell = (text) => void (talk.active && text && talk.emit('caption', { kind: 'done', text: told(text).answer, voice: spoken(text), by: null }));

  const NO_KEY = 'For that I need your OpenAI key. Add it in the settings.', STILL = 'I’m still making the worksheet before this one.';

  // --- making one -------------------------------------------------------------------------------
  /**
   * Makes a sheet. It is there with its first question, so that they can begin while the rest is written.
   * @param work ({ signal, onHead, onQuestion }) => what make() gives  @returns the sheet, or null when it was stopped
   */
  async function build(work, { name, kind = 'practice', all = 0, open = true, ...about }) {
    if (making) throw new Error(STILL);
    if (!hasKey()) throw new Error(NO_KEY);
    sheets.spare();
    const stop = new AbortController(), mine = (making = { name, kind, done: 0, all, sheet: null, stop });
    changed(true);
    let head = {};
    try {
      const got = await work({
        signal: stop.signal,
        onHead: (h) => ((head = h), (mine.name = h.title || name), changed()),
        onQuestion: (q) => {
          if (stop.signal.aborted) return;
          if (!mine.sheet) {
            mine.sheet = sheets.add({ ...head, kind, ...about, questions: [], left: HALF }); // so it says what it is if it never gets any further
            if (open) coach.open(mine.sheet);
          }
          sheets.put(mine.sheet, q);
          mine.done++;
        },
      });
      if (stop.signal.aborted) return leftOver(mine);
      if (!mine.sheet) throw new Error(got.why.some((w) => /notes/.test(w)) ? 'I found nothing in it that I could ask about for sure. Notes with facts, terms or examples work best.' : kind === 'theirs' ? 'I found no questions there that I could read. Open the worksheet in front, or select its questions, and ask me again.' : 'None of the questions was good enough, so I left them out. Try once more, or say it in other words.');
      const s = mine.sheet;
      s.left = [got.part && 'Your notes are too long for one worksheet, so it asks about parts from all over them', got.unread && `In the file ${got.unread}`, got.cut && 'The answer broke off, so it is shorter than you wanted', got.left && kind !== 'theirs' && `I left out ${many(got.left, 'question')} whose answer I could not stand behind`, got.left && kind === 'theirs' && `${many(got.left, 'question')} I could not turn into something to work on`].filter(Boolean).join('. ');
      made = { sheet: s, at: sheets.now() };
      sheets.changed(s);
      return s;
    } catch (e) {
      if (stop.signal.aborted) return leftOver(mine);
      throw e;
    } finally {
      if (making === mine) making = null;
      changed(true);
    }
  }
  /** Stopped in the middle: what they have begun with stays, a mere start goes. */
  function leftOver({ sheet }) {
    if (leaving) return sheet; // Bob is being closed: it is there again after the start
    if (!sheet || Object.values(sheet.work).some((w) => w.tries || w.hints || w.mark) || sheet.questions.some((q) => sheet.work[q.id] && !blank(q, sheet.work[q.id].a))) return sheet && ((sheet.left = 'You stopped me here'), sheets.changed(sheet), sheet);
    if (coach.sheet === sheet) coach.leave();
    sheets.scrap(sheet);
    return null;
  }
  const bounded = (v) => ({ kind: Object.hasOwn(USUAL, v.kind) ? v.kind : 'practice', level: Object.hasOwn(LEVELS, v.level) ? v.level : 'mixed', count: Math.min(MOST, Math.max(0, Math.round(Number(v.count) || 0))), minutes: Math.min(180, Math.max(0, Math.round(Number(v.minutes) || 0))) });
  /** @param v { topic, notes, name, source, kind, level, count, minutes, weak, like, avoid, age, only } */
  function create(v, from = v.notes ? 'notes' : 'topic') {
    const how = bounded(v), topic = String(v.topic || '').trim().slice(0, 400);
    if (!topic && !v.notes && !v.file) throw new Error('What should it be about?');
    const all = how.count || USUAL[how.kind];
    const write = (o, notes) => make(once, { ...v, ...how, notes, topic, count: all, title: v.name || topic }, o);
    // Reading a long file takes its time as well, and can be stopped like the rest.
    const read = async (o) => {
      const got = await source.readFile(v.file, o.signal);
      return o.signal.aborted ? null : { ...(await write(o, got.text)), unread: got.left };
    };
    return build(v.file ? read : (o) => write(o, v.notes), { name: v.name || topic, kind: how.kind, all, level: how.level, minutes: how.minutes || Math.max(5, Math.round(all * { essay: 20, problems: 5, quiz: 2.5 }[how.kind] || all * 2)), from, topic, source: v.source || '', help: how.kind !== 'quiz', timed: how.kind === 'quiz' && (v.timed === true || how.minutes > 0), deck: v.deck || '' });
  }
  const fromFile = (file, v) => create({ ...v, file, name: source.nameOf(file), source: path.basename(file) }, 'notes');
  /** From study cards, or their weak topics, or first of all some of the cards, those that were missed. @param v { deck, topics, cards, count, kind, level } */
  function from({ deck, topics = [], cards: some = [], ...v }) {
    const list = deck ? [deck].flat() : parts.study?.decks.decks || [], weak = topics.length ? topics : [...new Set(some.map((c) => c.topic))];
    const cards = [...new Set([...some, ...list.flatMap((d) => d.cards.filter((c) => !weak.length || weak.includes(c.topic)))])].slice(0, 120);
    if (!cards.length) throw new Error('There are no cards to make a worksheet from.');
    const name = weak.length ? weak.slice(0, 3).join(', ') : list[0].name;
    return create({ ...v, notes: cards.map((c) => [`${c.topic}. ${c.q} ${c.a}.`, c.from].filter(Boolean).join(' ')).join('\n'), weak, name, source: list.length === 1 ? `Your cards: ${list[0].name}` : 'Your cards', deck: list.length === 1 ? list[0].id : '' }, 'deck');
  }
  /** What the other parts of learning ask for: practice on their text ({ topic, text }), or on cards as above. The page shows it being made. */
  function practise({ topic = '', text = '', ...v }) {
    const work = text || topic ? create({ ...v, topic: text ? '' : topic, notes: text, name: topic, source: topic }) : from(v);
    if (hasKey()) home.open('sheets');
    return work;
  }
  /** The same said at once, for one of the others that was asked for it. @returns what he says, also when it can't be made just now */
  const askFor = (v, saying) => begin(() => practise(v), `${saying}${v.text || v.deck ? ` ${ONCE}` : ''}`);
  /** Another one after this. @param how 'like' | 'harder' | 'easier' | 'missed' */
  function more(sheet, how = 'like') {
    const missed = sheet.questions.filter((q) => sheet.work[q.id]?.mark && sheet.work[q.id].mark.state !== 'right');
    if (how === 'missed' && !missed.length) throw new Error('You missed nothing on it. Ask me for a harder one.');
    const list = how === 'missed' ? missed : sheet.questions, level = how === 'harder' ? 'hard' : how === 'easier' ? 'easy' : sheet.level;
    return create({
      kind: sheet.kind === 'theirs' ? 'practice' : sheet.kind, level, count: how === 'missed' ? Math.min(12, Math.max(4, missed.length * 2)) : Math.min(MOST, sheet.questions.length), topic: sheet.topic || sheet.title, notes: sheet.notes, name: sheet.title, source: sheet.source, avoid: sheet.questions, deck: sheet.deck,
      like: list.slice(0, 20).map((q) => `- ${q.type}, ${q.topic}: ${plain(q.q).slice(0, 300)}`).join('\n'), weak: how === 'missed' ? [...new Set(missed.map((q) => q.topic))] : [],
    }, sheet.from === 'notes' || sheet.from === 'deck' ? sheet.from : 'topic');
  }

  /** Tells at once that it is being done, and what came of it when it is there. */
  function begin(work, saying, { key = false, theirs = false } = {}) {
    const { epoch } = talk;
    if (!theirs && !hasKey()) return told(NO_KEY);
    if (!theirs && making) return told(STILL);
    let doing = null;
    try {
      doing = Promise.resolve(work());
    } catch (e) {
      return told(e.message);
    }
    if (hasKey()) home.open('sheets');
    doing.then((s) => {
      if (!s) return;
      const n = many(s.questions.length, 'question');
      tell([theirs ? `I have the ${n} of your worksheet. I worked out the answers myself, so check them.` : `Your worksheet is ready: ${s.title}, ${n}.`, s.left && `${s.left}.`, key && 'The answer key has a page of its own when you print it.', epoch === talk.epoch ? 'Say “read it to me” to begin.' : 'Say “let’s do my worksheet” whenever you like.'].filter(Boolean).join(' '));
    }, (e) => tell(e.message));
    return told(saying);
  }
  const wanted = (v) => `${v.count > MOST ? `${MOST} questions, the most I put on one sheet,` : v.count ? many(v.count, v.kind === 'problems' ? 'problem' : 'question') : { quiz: 'a test', problems: 'a problem set', essay: 'essay questions', worksheet: 'a worksheet' }[v.kind] || 'practice'}`;
  const ONCE = 'For that the text goes to OpenAI once.';

  async function makeOne(v) {
    if (!hasKey()) return home.open('sheets'), told('For new worksheets I need your OpenAI key. Until then there is one to try on the page.');
    if (making) return told('I’m still making the worksheet before this one.');
    const { act, key, here: near, that, copied, notes, name, sure: named, weak, ...how } = v;
    if (weak) {
      const { decks } = parts.study || {}, deck = name && decks?.named(name), list = deck ? [deck] : decks?.decks || [];
      const topics = list.flatMap((d) => decks.topics(d).filter((t) => t.weak).map((t) => t.topic));
      if (!list.length) return told('You have no study cards yet, so I can’t tell what you find hard. Name me the topic instead.');
      if (!topics.length) return told('I see no weak spots in your cards so far. Name me a topic, and I make a worksheet on it.');
      return begin(() => from({ deck: list, topics: [...new Set(topics)], ...how }), `I’m making ${wanted(how)} on ${[...new Set(topics)].slice(0, 3).join(', ')}. ${ONCE}`, { key });
    }
    if (near) {
      const got = await source.copied({ copied, that });
      return begin(() => create({ ...how, notes: got.text, name: got.name, source: cap(got.from) }), `I’m making ${wanted(how)} from ${got.from}. ${ONCE}`, { key });
    }
    if (notes) {
      const file = await source.noteFile({ name }), deck = !file && parts.study?.decks.named(name);
      if (file) return begin(() => fromFile(file, how), `I’m making ${wanted(how)} from ${path.basename(file)}. ${ONCE}`, { key });
      if (deck) return begin(() => from({ deck, ...how }), `I’m making ${wanted(how)} from your cards in ${deck.name}. ${ONCE}`, { key });
      return told(`I found no “${name}” among your documents. Open the text and say “make a worksheet from what I selected”, or tell me its topic.`);
    }
    if (!how.topic) return home.open('sheets'), told('What should it be about? Say for example “a worksheet on fractions, easy”, or choose it on the page.');
    return begin(() => create(how), `I’m making ${wanted(how)} on ${how.topic.replace(/^\w+: /, '')}. The first questions are there in a moment.${how.word ? ' When it is ready, say “save it as Word”.' : ''}`, { key });
  }

  /** The worksheet they have in front of them: selected, in a document, or on the screen. */
  async function takeIn({ text = '', name = '' } = {}) {
    let got = text ? { text, name } : null;
    if (!got) {
      const s = await parts.text?.inside?.selected.take().catch(() => null);
      if (s?.text?.trim().length > 40) got = { text: s.text, name: '' };
    }
    if (!got) got = await parts.ocr?.skill.near({ what: '' });
    if (!got?.text?.trim()) throw new Error('I see no worksheet. Open it in front, or select its questions, and ask me again.');
    const title = String(got.name || '').replace(/\.\w{2,5}$/, '').slice(0, 80);
    return build((o) => adopt(once, got.text, { ...o, name: title }), { name: title || 'your worksheet', kind: 'theirs', from: 'screen', source: got.name || (text ? 'A text you gave me' : 'From your screen'), help: true });
  }
  async function walk() {
    if (!hasKey()) return told('To read your worksheet I need your OpenAI key. Add it in the settings.');
    if (making) return told('I’m still making the worksheet before this one.');
    // It is looked at before Bob's own window comes to the front.
    const doing = takeIn();
    doing.catch(() => {});
    const early = await Promise.race([doing.then(() => null, (e) => e), new Promise((r) => { const at = Date.now(), t = setInterval(() => (making || Date.now() - at > 20e3) && (clearInterval(t), r(null)), 50); })]);
    if (early) return told(early.message);
    return begin(() => doing, 'I’m taking its questions in, so that we can go through them one by one. For that the text goes to OpenAI once.', { theirs: true });
  }

  // --- what is said while one is open ----------------------------------------------------------------
  const LETTER = 'ABCDEFGH';
  /** A question for the ear. */
  function aloud(q = coach.q, { number = true } = {}) {
    asked = sheets.now();
    const i = coach.sheet.questions.indexOf(q) + 1, no = q.number ? `Question ${q.number}` : `Question ${i}`;
    const more = q.type === 'choice' || q.type === 'many' ? q.choices.map((c, n) => `${LETTER[n]}: ${c}`).join('\n') : q.type === 'true' ? 'True or false?' : q.type === 'match' ? 'Match them on the page.' : q.type === 'order' ? 'Put them in order on the page.' : q.type === 'table' ? 'The table is on the page.' : q.type === 'label' ? 'The drawing is on the page.' : q.type === 'gaps' && q.bank?.length ? `Choose from: ${q.bank.join(', ')}.` : '';
    return [`${number ? `${no}. ` : ''}${q.q.replace(/_{3,}/g, '…')}`, more].filter(Boolean).join('\n');
  }
  const empties = (s = coach.sheet) => s.questions.flatMap((q, i) => (blank(q, s.work[q.id]?.a ?? null) ? [q.number || i + 1] : []));
  async function handIn() {
    const none = empties();
    if (none.length && sheets.now() - sure > 60e3) {
      sure = sheets.now();
      return { text: `${none.length === 1 ? `Question ${none[0]} is` : `${many(none.length, 'question')} are`} still empty${none.length > 1 && none.length < 5 ? `: ${none.join(', ')}` : ''}. Say “hand it in” once more, and I mark it as it is.` };
    }
    return coach.finish();
  }
  function board(q = coach.q) {
    const w = coach.work(q);
    if (coach.quiet()) return coach.hush(q);
    w.seen = true;
    onBoard(ctx, 'Explain on the board, step by step, how to solve this question from my worksheet, so that I understand it', 'question', `${plain(q.q).replace(/_{3,}/g, '…').slice(0, 700)}${q.choices ? ` (${q.choices.map(plain).join('; ')})` : ''}`);
    return null;
  }
  /** @returns { text } or null */
  async function does(act, { n = 0, words = '' } = {}) {
    const s = coach.sheet, last = s.questions.length - 1;
    const go = (i) => (i < 0 ? { text: 'This is the first question.' } : i > last ? { text: making?.sheet === s ? 'I’m still writing the next one.' : s.done ? 'That was the last one.' : 'That was the last one. Say “hand it in”, and I mark it.' } : { text: aloud(coach.go(i)) });
    switch (act) {
      case 'next': return go(s.at + 1);
      case 'back': return go(s.at - 1);
      case 'go': case 'helpat': {
        const byName = s.questions.findIndex((q) => q.number && q.number === String(n)), i = byName >= 0 ? byName : n < 0 ? last : n - 1;
        if (!s.questions[i]) return { text: `This worksheet has ${many(last + 1, 'question')}.` };
        coach.go(i);
        if (act === 'go') return { text: aloud() };
        const help = await coach.stuck();
        return help && { text: `${aloud()}\n${help.text}` };
      }
      case 'read': return { text: aloud() };
      case 'again': return { text: coach.work().said.at(-1)?.text || aloud() };
      case 'finish': return handIn();
      case 'how': {
        const none = empties().length, sum = sheets.sum(s);
        return { text: s.done ? `You have ${sum.got} of ${many(sum.of, 'point')}.` : `You are at question ${s.at + 1} of ${last + 1}, and ${none ? `${none} ${none === 1 ? 'is' : 'are'} still empty` : 'all are answered'}.` };
      }
      case 'paper': return home.open('sheets'), home.tell('sheets', { show: 'paper' }), { text: 'Here is the whole sheet.' };
      case 'stop': return coach.leave(), { text: 'Okay. Your answers are saved, and we can go on whenever you like.' };
      case 'mine': return blank(coach.q, coach.work().a) ? { text: 'There is no answer yet that could count. Say it or write it first.' } : coach.claim('', 'yes');
      case 'asks': return coach.ask(cap(words));
      case 'helpon': return coach.help(true), { text: 'Okay, I help from now on.' };
      case 'harder': return coach.similar('', { harder: true });
      case 'similar': return coach.similar();
      case 'why': {
        const w = coach.work(), of = w.steps && coach.q.steps[w.steps - 1];
        // He has just shown a step without its reason, or they want to know more of what he said.
        return hasKey() ? coach.ask(w.said.length ? `Why is that? I mean what you said last: “${w.said.at(-1).text.slice(0, 400)}”` : 'Can you explain this question to me, without telling me the answer?') : of?.why ? { text: of.why } : coach.hint();
      }
      case 'board': return board();
      case 'try': return coach.tried(words);
      case 'answer': return coach.reveal();
      default: return coach[act]?.() ?? null; // hint, step, check, stuck
    }
  }
  /** Whether what they said can be an answer to the question that is open: only then it is taken from others. */
  function answers(words, { bare = false } = {}) {
    const q = coach.q, a = q && !coach.sheet.done ? coach.spoken(q, words) : null;
    if (a === null) return false;
    const { tidy } = require('../sheets/marks'), { state } = here(q, tidy(q, a));
    if (state === 'right' || (q.type === 'solve' && here(q, { work: '', final: a.final }).state === 'right')) return true;
    if (bare) return false;
    return ['number', 'solve'].includes(q.type) ? /\d|\b[a-z]\s*=/i.test(words) : ['choice', 'many', 'true'].includes(q.type) || state !== 'open' || words.split(/\s+/).length < 6;
  }
  const run = (fn, care = 'soon') => ({ care, run: () => Promise.resolve().then(fn).then((r) => (r?.answer !== undefined ? r : r?.text ? told(r.text) : true), (e) => told(e.message)) });
  function follow(text) {
    const s = coach.sheet, idle = s ? sheets.now() - coach.now.at : Infinity, near = seen() || idle < SHORT;
    if (!s || !s.questions.length || (!near && idle > LONG)) return null;
    const d = during(text, { sight: seen() });
    if (d && (near || !LOOSE.has(d.act))) {
      if (d.act === 'try' && !answers(d.words)) return null;
      if (d.act === 'hint' && coach.now.asking) return run(() => ({ text: 'One moment.' }));
      return run(() => does(d.act, { words: text, ...d }), d.act === 'stop' ? 'now' : 'soon');
    }
    // A bare answer, right after the question was read or while they look at it: only one that is right, or a letter.
    if (!d && (sheets.now() - asked < READ_MS || seen()) && text.trim().split(/\s+/).length < 8 && answers(text.trim().replace(/[.!?]+$/, ''), { bare: true })) return run(() => coach.tried(text), 'certain');
    return null;
  }
  /** What is wrong on the sheet so far. An empty question is not wrong. */
  function wrongOnes() {
    const s = coach.sheet, list = s.questions.flatMap((q, i) => (['wrong', 'almost'].includes(s.work[q.id]?.mark?.state) ? [{ q, no: q.number || i + 1 }] : [])), looked = s.questions.some((q) => s.work[q.id]?.mark);
    if (!looked) return 'I haven’t looked at your answers yet. Say “hand it in”, and I mark all of it.';
    if (!list.length) return 'Nothing so far. Everything I have looked at is right.';
    return `${list.length === 1 ? `Question ${list[0].no}` : `${many(list.length, 'question')}: ${list.map((x) => x.no).join(', ')}`}. ${s.done ? 'What is right stands beside each of them.' : `Say “go to question ${list[0].no}” to try again.`}`;
  }
  const nearest = () => (coach.sheet && (seen() || sheets.now() - coach.now.at < LONG) ? coach.sheet : made && sheets.now() - made.at < FRESH_MS && sheets.get(made.sheet.id) ? made.sheet : null);

  // --- paper -----------------------------------------------------------------------------------------
  const what = (key) => (key === 'only' ? 'key' : key ? 'both' : 'sheet');
  async function printed(sheet, key) {
    return press.print(await paper.page(sheet, { what: what(key) }), { title: sheet.title });
  }
  /** @returns the path in Documents\Bob, including an unchanged earlier export */
  async function saved(sheet, as, key) {
    const { title } = sheet;
    const html = as !== 'docx' && await paper.page(sheet, { what: what(key) });
    const data = as === 'docx' ? await docx(sheet, { what: what(key), pictures: press.pictures, a4: press.size() === 'A4', at: sheet.made }) : await rendering(html, () => press.pdf(html, { title }));
    const dir = path.join(app.getPath('documents'), 'Bob'), name = `${fileName(plain(title))}${key === 'only' ? ' (answers)' : ''}`;
    try {
      return (await saveNew(path.join(dir, `${name}.${as === 'docx' ? 'docx' : 'pdf'}`), data)).file;
    } catch (e) {
      throw new Error(e.code === 'EPERM' || e.code === 'EACCES' ? 'Windows did not let me write into your Documents folder.' : 'That could not be saved.');
    }
  }

  // --- what is said at any other time ------------------------------------------------------------------
  function resume(said) {
    const sheet = said.name ? sheets.named(said.name) : said.last ? sheets.all[0] : sheets.all.find((s) => !s.done) || sheets.all[0];
    if (!sheet) return null;
    coach.open(sheet);
    home.open('sheets');
    const begun = Object.keys(sheet.work).length > 0;
    return told(`${sheet.title}, ${many(sheet.questions.length, 'question')}.${sheet.done ? ' You have done it once. Say “try it again” on the page to begin anew.' : begun ? ' We go on where you were.' : ''}\n${aloud()}`);
  }
  const skill = {
    order: 8.9, // before the study coach, to whom "practice …" is a verb; but while he asks his cards, "next" and "hint" are his
    match(text, about = {}) {
      if (about.wasAsked) return null;
      const said = understand(text);
      if ((!said || said.bare) && turn.later('sheet', text, about)) return null;
      if (coach.sheet && missed(text) && (seen() || sheets.now() - coach.now.at < LONG)) return run(() => ({ text: wrongOnes() }));
      if (!said || (said.bare && !nearest())) return follow(text);
      if (said.bare && said.act === 'more') { // "a similar one" is a question while one works on a sheet
        const one = follow(text);
        if (one) return one;
      }
      switch (said.act) {
        case 'page': return run(() => (coach.leave(), home.open('sheets'), told('Here are your worksheets.')));
        case 'make': return run(() => makeOne(said));
        case 'theirs': return run(() => (seen() && coach.sheet ? does('stuck') : walk()));
        case 'do': {
          if (said.name ? sheets.named(said.name) : said.sure && sheets.all.length) return run(() => resume(said));
          return said.sure ? run(() => (home.open('sheets'), told(said.name ? `I find no worksheet on ${said.name}. Shall I make one? Say “make a worksheet on ${said.name}”.` : 'You have no worksheets yet. Say “make a worksheet on fractions”, or whatever you want to practise.'))) : null;
        }
        case 'print': return nearest() || !said.bare ? run(async () => {
          const sheet = nearest() || sheets.all[0];
          if (!sheet) return told('There is no worksheet yet to print.');
          await printed(sheet, said.key);
          return told(`Here is the print window for ${sheet.title}${said.key ? ', with the answers on a page of their own' : ''}.`);
        }) : null;
        case 'save': return run(async () => {
          const sheet = nearest() || sheets.all[0];
          if (!sheet) return told('There is no worksheet yet to save.');
          await saved(sheet, said.as, said.key);
          return told(`Saved ${said.as === 'pdf' ? 'as a PDF' : 'as a Word document'} in Documents, in the folder Bob.`);
        });
        default: { // more
          const sheet = nearest() || (!said.bare && sheets.all[0]);
          if (!sheet) return null;
          return run(() => {
            if (!hasKey()) return told('For a new worksheet I need your OpenAI key. Add it in the settings.');
            return begin(() => more(sheet, said.how), { missed: 'I’m making a new one of what you missed.', harder: 'I’m making a harder one.', easier: 'I’m making an easier one.' }[said.how] || 'I’m making another one like it.');
          });
        }
      }
    },
  };
  talk.use(skill);
  const turn = turnOf(agent);
  turn.add('sheet', { at: () => (coach.sheet ? coach.now.at : 0), takes: (text) => missed(text) || !!follow(text) || (understand(text)?.bare && !!nearest()) });
  talk.on('stopped', () => {
    making?.stop.abort();
    coach.stop();
  });

  // --- the page ----------------------------------------------------------------------------------------
  const looks = (s) => subject(s.subject || s.title, s.title);
  const short = (s) => {
    const answered = s.questions.filter((q) => s.work[q.id] && !blank(q, s.work[q.id].a)).length, sum = s.done ? sheets.sum(s) : null;
    return { id: s.id, title: s.title, subject: s.subject, kind: KINDS[s.kind], count: s.questions.length, answered, minutes: s.minutes, used: s.used, done: !!s.done, part: sum ? sum.part : null, got: sum?.got, of: sum?.of, best: s.scores.length > 1 ? Math.max(...s.scores.map((x) => x.part)) : null, from: s.from, hue: looks(s).hue };
  };
  /** A question as the page needs it. What the answer is stands in it only once it may be seen. */
  function forPage(q, s) {
    const w = s.work[q.id], marked = w?.mark && (s.done || w.mark.state === 'right' || w.seen), open = marked || w?.seen;
    return {
      id: q.id, type: q.type, kind: TYPES[q.type], q: q.q, number: q.number || '', topic: q.topic, points: q.points, level: q.level, note: q.note || '', text: q.text || 0, unit: q.unit || '', hints: q.hints.length, steps: q.steps.length, figure: !!q.figure, extra: !!q.extra, beyond: !!q.beyond, unsure: !!q.unsure, unseen: !!q.unseen, checked: !!q.checked,
      ...(q.choices && { choices: q.choices }), ...(q.pairs && { left: q.left, pairs: q.pairs, mix: q.mix }), ...(q.items && { items: q.items, mix: q.mix }), ...(q.rows && { head: q.head, rows: q.rows }), ...(q.gaps && { sizes: q.gaps.map((g) => g.a.length), bank: q.bank || [] }), ...(q.rubric && { rubric: q.rubric }),
      work: w ? { a: w.a, hints: w.hints, steps: w.steps, said: w.said, mark: w.mark, seen: w.seen } : { a: null, hints: 0, steps: 0, said: [], mark: null, seen: false },
      ...(open && { key: keyOf(q), ...(q.right && { right: q.right }), ...(q.because && { because: q.because }), ...(q.gaps && { fill: q.gaps.map((g) => g.a) }), ...(s.done && { mistake: q.mistake }) }),
    };
  }
  function opened() {
    const s = coach.sheet;
    if (!s) return null;
    return { id: s.id, title: s.title, subject: s.subject, kind: s.kind, kindName: KINDS[s.kind], intro: s.intro, minutes: s.minutes, spent: s.spent, until: coach.until, at: s.at, help: s.help, done: !!s.done, left: making?.sheet === s ? '' : s.left, source: s.source, texts: s.texts, hue: looks(s).hue, scores: s.scores, sum: s.done ? sheets.sum(s) : null, open: s.done ? coach.left() : 0, more: s.questions.length < MOST_QUESTIONS, cards: s.done ? cardsOf(s).length : 0, asking: coach.now.asking && { what: coach.now.asking.what, id: coach.now.asking.id }, questions: s.questions.map((q) => forPage(q, s)) };
  }
  const view = () => ({
    sheets: sheets.all.map(short), open: opened(), hasKey: hasKey(), trouble: sheets.trouble, undo: sheets.bin.length > 0, making: making && { name: making.name, kind: making.kind, done: making.done, all: making.all, id: making.sheet?.id || '' },
    decks: (parts.study?.decks.decks || []).slice(0, 12).map((d) => ({ id: d.id, name: d.name, weak: parts.study.decks.topics(d).filter((t) => t.weak).map((t) => t.topic) })), most: MOST, usual: USUAL,
  });
  let telling = null, wide = false;
  function changed(all = false) {
    wide ||= all === true;
    telling ||= setTimeout(() => {
      const full = wide || !coach.sheet;
      telling = null;
      wide = false;
      home.tell('sheets', full ? view() : { open: opened(), trouble: sheets.trouble, making: view().making });
    }, 40);
  }
  sheets.on('change', () => changed(!coach.sheet));
  coach.on('change', () => changed());

  const one = (id) => sheets.get(String(id)) || (() => { throw new Error('That worksheet is no longer there.'); })();
  const working = () => coach.sheet || (() => { throw new Error('This worksheet is closed.'); })();
  const free = () => {
    if (!hasKey()) throw new Error('For that I need your OpenAI key. Add it in the settings.');
  };
  /** From the page: he says it as well when he is up. */
  const speaks = (r) => (r?.text && tell(r.text), view());
  const text = (v, most) => String(v ?? '').trim().slice(0, most);
  const wish = ({ topic, kind, level, count, minutes, timed } = {}) => ({ topic: text(topic, 400), timed: timed === true, ...bounded({ kind, level, count, minutes }) });
  const answer = (id, a) => coach.answer(String(id), a);
  home.page('sheets', {
    view,
    here: (on) => ((sight = on === true), sight && coach.touch(), null),
    look: (id) => looks(one(id)),
    figure: (id) => { const q = working().questions.find((x) => x.id === id); return q?.figure ? figure({ ...q.figure, hue: looks(working()).hue }) : null; },
    save: () => sheets.save(),
    room: () => void shell.openExternal('ms-settings:storagesense'),

    async make({ notes, ...v } = {}) {
      const how = wish(v), words = text(notes, source.LONGEST);
      // One line is enough, and it may say more than the topic: "10 hard problems on fractions".
      const said = !words && understand(/^(?:make|give|create|write)\b/i.test(how.topic) ? how.topic : `make a worksheet on ${how.topic}`), line = said?.act === 'make' && said.topic && !said.notes ? said : null;
      if (line) Object.assign(how, { topic: line.topic, level: line.level || how.level, count: line.count || how.count, age: line.age, only: line.only, minutes: line.minutes || how.minutes });
      return (await create({ ...how, notes: words, name: how.topic || (words ? 'My notes' : ''), source: words ? 'A text you gave me' : '' }))?.id || null;
    },
    async copied(v) {
      const got = await source.copied({ copied: true });
      return (await create({ ...wish(v), notes: got.text, name: got.name, source: 'What you copied' }))?.id || null;
    },
    async file(v) {
      const { dialog } = require('electron');
      const { filePaths } = await dialog.showOpenDialog(home.window(), { title: 'Choose your notes', properties: ['openFile'], filters: [{ name: 'Notes', extensions: ['docx', 'pdf', 'pptx', 'txt', 'md', 'rtf', 'html', 'xlsx', 'csv', ...(parts.ocr?.reader?.able ? ['png', 'jpg', 'jpeg'] : [])] }] });
      if (!filePaths?.[0]) return null;
      return (v?.theirs ? await takeIn(await readTheirs(filePaths[0])) : await fromFile(filePaths[0], wish(v)))?.id || null;
    },
    /** One that was dropped on the page: only its content comes along, so it is laid down for the moment it is read. */
    async drop({ name, bytes, theirs, ...v } = {}) {
      const file = path.basename(String(name || ''));
      if (!(bytes instanceof Uint8Array) || !file || bytes.length > 40e6) throw new Error('I can’t read that.');
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bob-sheet-')), at = path.join(dir, file);
      try {
        await fs.writeFile(at, bytes);
        return (theirs ? await takeIn(await readTheirs(at)) : await fromFile(at, wish(v)))?.id || null;
      } finally {
        await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
      }
    },
    async deck({ id, weak, ...v } = {}) {
      const deck = parts.study?.decks.get(String(id));
      if (!deck) throw new Error('That deck is no longer there.');
      return (await from({ ...wish(v), deck, topics: weak ? parts.study.decks.topics(deck).filter((t) => t.weak).map((t) => t.topic) : [] }))?.id || null;
    },
    theirs: async ({ text: words } = {}) => (await takeIn({ text: text(words, 60000) }))?.id || null,
    cancel: () => void making?.stop.abort(),
    example: () => (coach.open(sheets.all.find((s) => s.from === 'example' && !s.done) || sheets.add(example())), view()),
    more: async ({ id, how } = {}) => (free(), (await more(one(id), ['harder', 'easier', 'missed'].includes(how) ? how : 'like'))?.id || null),

    open: (id) => (coach.open(one(id)), view()),
    close: () => (coach.leave(), view()),
    go: (i) => (working(), coach.go(Number(i) || 0), view()),
    answer: ({ id, a } = {}) => (working(), answer(id, a), null),
    async act({ name, id, a } = {}) {
      working();
      if (id && a !== undefined && !coach.sheet.done) answer(id, a); // what they have just typed, before it is looked at
      if (!['hint', 'step', 'check', 'stuck', 'similar', 'harder', 'board', 'read', 'reveal'].includes(name)) return view();
      if (['similar', 'harder'].includes(name)) free();
      if (id) coach.now.sheet.at = Math.max(0, coach.sheet.questions.findIndex((q) => q.id === id));
      return speaks(await (name === 'harder' ? coach.similar(id, { harder: true }) : name === 'board' ? board() : name === 'read' ? { text: aloud() } : coach[name](id)));
    },
    async ask({ id, text: words } = {}) {
      working();
      const t = text(words, 600), d = during(t, { sight: true });
      if (!t) return view();
      if (id) coach.now.sheet.at = Math.max(0, coach.sheet.questions.findIndex((q) => q.id === id));
      // "Hint", "next" and "is it 42?" are understood here as well as by voice.
      const got = d && !['stop', 'why'].includes(d.act) && (d.act !== 'try' || answers(d.words)) ? await does(d.act, d) : await coach.ask(t, id);
      return speaks(got);
    },
    claim: ({ id, how } = {}) => (working(), coach.claim(String(id), ['yes', 'half', 'no'].includes(how) ? how : 'yes'), view()),
    help: (on) => (working(), coach.help(on === true), view()),
    longer: () => (working(), coach.longer(), view()),
    empty: () => empties(working()),
    finish: async () => (working(), speaks(await coach.finish())),
    halt: () => (coach.stop(), view()),
    again: (id) => { const s = one(id); sheets.again(s); coach.open(s); return view(); },
    /** What they missed goes to the study coach, into one deck for each sheet. */
    cards() {
      const s = working(), cards = cardsOf(s), { decks } = parts.study || {}, name = `${plain(s.title)}: missed`;
      if (!cards.length || !decks) throw new Error('There is nothing in it that would make a good card.');
      const there = decks.decks.find((d) => d.name === name);
      const n = there ? decks.extend(there, cards) : decks.add({ name, source: 'From your worksheet', cards }).cards.length;
      return { n, name, id: (there || decks.decks.find((d) => d.name === name)).id };
    },

    rename: ({ id, title } = {}) => void sheets.rename(one(id), text(title, 80)),
    copy: (id) => sheets.copy(one(id)).id,
    remove(id) {
      const s = one(id);
      if (making?.sheet === s) making.stop.abort();
      if (coach.sheet === s) coach.leave();
      if (sheets.get(s.id)) sheets.remove(s);
    },
    undo: () => void sheets.undo(),

    /** The whole of it as it is on paper; with what they have written, or with the answers. */
    paper({ id, key } = {}) {
      const s = one(id || working().id), may = key && (s.done || !['quiz'].includes(s.kind) || s.help);
      return { sheet: paper.forPaper(s, { key: !!may }), work: key ? null : Object.fromEntries(s.questions.flatMap((q) => (s.work[q.id] && !blank(q, s.work[q.id].a) ? [[q.id, { a: s.work[q.id].a, said: wordsOf(q, s.work[q.id].a) }]] : []))), key: !!may };
    },
    print: ({ id, key } = {}) => printed(one(id), key),
    async saveAs({ id, key, as } = {}) {
      return saved(one(id), as === 'docx' ? 'docx' : 'pdf', key);
    },
    show: (file) => void (typeof file === 'string' && path.dirname(file) === path.join(app.getPath('documents'), 'Bob') && shell.showItemInFolder(file)),
  });
  const readTheirs = async (file) => ({ ...(await source.readFile(file)), name: path.basename(file) });

  onQuit?.(() => {
    clearTimeout(telling);
    leaving = true;
    making?.stop.abort();
    if (coach.sheet) coach.touch(), sheets.dirty.add(coach.sheet);
    sheets.close();
  });
  return { sheets, coach, skill, view, from: practise, ask: askFor, more, clipboard, get making() { return making; } };
};
