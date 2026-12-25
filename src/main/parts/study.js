'use strict';
// The study coach: notes become cards, he asks them aloud, and each comes back on its day. The cards and
// their days are in ../study; here they get their documents, their voice, the reminder and the page.
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { Decks } = require('../study/store');
const { Quiz, many, near } = require('../study/quiz');
const { make } = require('../study/maker');
const { understand, during, topicIn } = require('../study/phrases');
const { startOf } = require('../study/schedule');
const { Once } = require('../text/once');
const { extract, canRead, PICTURE } = require('../library/extract');
const { layout } = require('../ocr/layout');
const { CLOCK24, MONTH_FIRST } = require('../tasks/skill');
const { plan } = require('../local');

const IDLE_MS = 10 * 60e3; // without an answer for so long, what is said is for others again
const LOOK_MS = 5 * 60e3; // how often he looks whether a reminder is due
const SCANS = 12; // pages of pictures that are read for one deck
const LONGEST = 400000; // letters that are taken from a page or the clipboard
const PAGE_FIRST = 'Open “Study coach” in my window to add notes, or copy a text and say “quiz me on what I copied”.';
// How an order or a question begins. An answer that is right comes first, so "open circuit" is still one.
const POLITE = `(?:(?:hey|ok|okay|so|now|please|and|also|quickly|can you|could you|would you|will you|let[’']?s|how about you|i (?:want|need) you to|i(?:[’']d| would) like (?:you )?to|help me(?: to)?) )*`;
const ORDER = new RegExp(`^${POLITE}(?:bob\\b|(?:open|close|play|pause|turn|set|write|send|type|click|press|search|google|find|show|tell|give|explain|translate|summari[sz]e|remind|call|text|email|message|start|launch|switch|mute|delete|move|rename|draw|paint|graph|make|create|code|build|put|read|scroll|save|copy|paste|add|cancel|go to|order|buy|book|schedule|clean|organi[sz]e|sort|fix|check|do my|let me know|watch|look (?:up|at))\\b(?= .))`, 'i');
const THANKS = /^(?:(?:ok(?:ay)?|great|cool|nice)[ ,]+)*(?:thanks|thank you|cheers)(?: (?:a lot|so much|very much|bob))*[.!\s]*$/i; // one that is right has been taken as the answer before
const MAYBE = /^(?:um+[ ,]+|uh+[ ,]+|hmm+[ ,]+)*(?:is|was) (?:it|that)(?: maybe| perhaps)? (?:the|an?) [\p{L}\d' -]{2,40}[?\s]*$/iu; // "is it the nucleus?", with some doubt
const ASKS = /\?\s*$|^(?:and |but |so )?(?:what|who|whose|when|where|how|which|why|is|are|do|does|did|can|could|will|would|should|any idea|i wonder)(?:[’']s|[’']re)?\b|^(?:good ?night|goodbye|bye|time for bed)\b/i;
const HELD = /^(?:(?:my |study |class |all )*(?:notes?|cards?|flash ?cards?|decks?|documents?|files?|summary))$/i; // a name that names nothing

const dayText = (day, today) => {
  const n = day - today;
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${new Date(startOf(day)).toLocaleDateString('en-US', n < 7 ? { weekday: 'long' } : { weekday: 'long', month: 'long', day: 'numeric' })}`;
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

module.exports = (ctx) => {
  const local = { h24: CLOCK24(), monthFirst: MONTH_FIRST() }; // asking Windows for it takes longer than all the rest
  const { app, agent, talk, settings, home, files, clipboard, parts = {}, onQuit } = ctx;
  const decks = new Decks(path.join(app.getPath('userData'), 'study.json'), ctx.study);
  const once = new Once({ socket: agent.socket, settings, spend: (usd, kind) => talk.addCost(usd, true, null, kind) });
  const quiz = new Quiz({ decks, once, may: () => !!settings.key() });
  let making = null; // { name, done, all, stop }

  // --- being heard ------------------------------------------------------------------------------
  /** For what comes by itself or from the page: in the bar and aloud if he is up, else only on the page. */
  const tell = (text) => void (talk.active && text && talk.emit('caption', { kind: 'done', text, by: null }));
  const told = (text) => ({ answer: text });

  // --- notes ------------------------------------------------------------------------------------
  const nameOf = (file) => path.basename(file).replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim();

  async function readFile(file, signal) {
    const reader = parts.ocr?.reader, picture = PICTURE.test(file);
    if (!picture && !canRead(file)) throw new Error(`I can’t read ${path.basename(file)}. Word, PDF, PowerPoint and text files work.`);
    const seen = new Map();
    const got = await extract(file).catch((e) => { throw new Error(e.code === 'ENOENT' ? 'That file is not there any more.' : `I couldn’t read ${path.basename(file)}. It may be damaged or need a password.`); });
    if (got.large) throw new Error(`${path.basename(file)} is too large for me.`);
    const scans = got.scans || [];
    if (scans.length && reader?.able) {
      for (const page of scans.slice(0, SCANS)) {
        if (signal?.aborted) return { text: '', left: '' };
        const read = await reader.read({ file, page, full: true, signal }).catch(() => null);
        if (read) seen.set(page, layout(read).blocks);
      }
    }
    const { passages } = seen.size ? await extract(file, { seen }) : got;
    let head = '';
    const text = passages.map((p) => (p.head && p.head !== head && !p.text.startsWith(p.head) ? `${(head = p.head)}\n${p.text}` : p.text)).join('\n\n');
    const missed = scans.length - seen.size;
    if (!text.trim()) throw new Error(`There is no text in ${path.basename(file)} that I can read.`);
    return { text, left: missed > 0 ? `${many(missed, 'page is a scan', 'pages are scans')} that I did not read` : '' };
  }

  /** What is selected in front, else what they have copied. */
  async function copied({ copied: only = false } = {}) {
    const s = only ? null : await parts.text?.inside?.selected.take().catch(() => null);
    if (s?.text?.trim().length > 40) return { text: s.text.slice(0, LONGEST), name: 'Selected notes', from: 'what you selected' };
    if (await ctx.clip.isSecret()) throw new Error('What you copied is marked as private, so I leave it alone.');
    const text = await clipboard.readText();
    if (!text?.trim()) throw new Error('I see no text that is selected or copied. Select your notes and ask me again.');
    return { text: text.slice(0, LONGEST), name: 'Copied notes', from: 'what you copied' };
  }
  const begun = ({ text, ...from }, more) => begin(fromText(text, 'My notes'), { ...from, ...more });

  /** The document that "my biology notes" is, or null. */
  async function noteFile(about) {
    const usable = (list) => list.filter((h) => canRead(h.file) || (PICTURE.test(h.file) && parts.ocr?.reader?.able));
    for (const name of [...new Set([about.file, about.name].filter(Boolean))]) {
      const [hit] = usable((await files.find(name).catch(() => [])) || []);
      if (hit) return hit.file;
    }
    return null;
  }

  /** Makes a deck, or adds to one. One at a time. @param source gives { text, name, left, source } @returns the deck */
  async function build(source, { name = '', into = null, exam = null } = {}) {
    if (making) throw new Error('I’m still making the cards before these.');
    const stop = new AbortController(), mine = (making = { name: into?.name || name || 'your notes', done: 0, all: 0, stop });
    changed();
    try {
      const got = await source(stop.signal);
      mine.name = into?.name || name || got.name || 'My notes';
      const { cards, left } = await make(once, got.text, { signal: stop.signal, had: into?.cards, onPiece: (done, all) => (Object.assign(mine, { done, all }), changed()) });
      if (stop.signal.aborted) return null;
      if (!cards.length) throw new Error('I found nothing in it to ask about. Notes with facts, terms or dates work best.');
      const out = [got.left, left].filter(Boolean).join('. ');
      if (!into) return decks.add({ name: cap(mine.name), source: got.source || '', left: out, exam, cards });
      if (!decks.extend(into, cards)) throw new Error('There was nothing new in it for this deck.');
      if (out) into.left = out;
      return into;
    } catch (e) {
      if (stop.signal.aborted) return null;
      throw e;
    } finally {
      if (making === mine) making = null;
      changed();
    }
  }
  const fromFile = (file) => async (signal) => ({ ...(await readFile(file, signal)), name: nameOf(file), source: path.basename(file) });
  const fromText = (text, name) => async () => ({ text: String(text).slice(0, LONGEST), name, source: 'A text you gave me' });

  /** Tells at once that it is being done, and what came of it when it is there. */
  function begin(source, { name, from, ask }) {
    const { epoch } = talk;
    build(source, { name }).then((deck) => {
      if (!deck) return;
      const made = `${many(deck.cards.length, 'card')} from ${deck.name}.${deck.left ? ` ${deck.left}.` : ''}`;
      const first = ask && !quiz.going && !agent.running && epoch === talk.epoch ? quiz.start([deck]) : '';
      tell(first ? `${made} Here’s the first.\n${first}` : `I made ${made} Say “quiz me” whenever you like.`);
    }, (e) => tell(e.message));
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
    return list.length ? `You could use some practice in ${list.map((t) => (t.topic === 'General' ? t.deck : t.topic)).join(', ')}. They come up more often until they sit.` : decks.decks.length ? 'No weak spots that I can see so far.' : `You have no study cards yet. ${PAGE_FIRST}`;
  };

  async function startQuiz(about) {
    if (about.here) return begun(await copied(about), { ask: true });
    const { pick = '', most = 0 } = about;
    if (pick) {
      const deck = about.name && decks.named(about.name), q = decks.decks.length ? quiz.start(deck ? [deck] : decks.decks, { pick, most }) : '';
      if (!decks.decks.length) return told(`I have nothing to ask you yet. ${PAGE_FIRST}`);
      if (q) return told(`${pick === 'hard' ? 'The hard ones' : 'The easier ones'}${deck ? ` in ${deck.name}` : ''}, ${many(quiz.left, 'card')}.\n${q}`);
      return told(pick === 'hard' ? `You haven’t had trouble with any${deck ? ` in ${deck.name}` : ''} so far. Say “quiz me” for the usual round.` : 'There are none yet that you know for sure. Say “quiz me” to begin.');
    }
    if (!about.name || HELD.test(about.name)) {
      if (!decks.decks.length) return told(`I have nothing to ask you yet. ${PAGE_FIRST}`);
      const due = decks.allDue().map((d) => d.deck);
      const q = quiz.start(due.length ? due : decks.decks, { all: !due.length, most });
      return told(due.length ? `${opening()}\n${q}` : `Nothing is due today, so this is extra practice.\n${q}`);
    }
    const deck = decks.named(about.name);
    if (deck) {
      const q = quiz.start([deck], { most });
      return told(q ? `${opening()}\n${q}` : `Nothing in ${deck.name} is due today, so this is extra practice.\n${quiz.start([deck], { all: true, most })}`);
    }
    if (!about.notes) return null; // a subject in general is for the model
    const file = await noteFile(about);
    if (file) return begin(fromFile(file), { name: nameOf(file), from: path.basename(file), ask: true });
    return told(`I found no notes called “${about.name}”. ${PAGE_FIRST}`);
  }
  const opening = () => `${quiz.now.name}, ${many(quiz.left, 'card')}.`;

  async function makeCards(about) {
    if (about.here) return begun(await copied(about));
    if (HELD.test(about.name)) return told(`Which notes? Tell me the name of the document. Or: ${PAGE_FIRST.charAt(0).toLowerCase()}${PAGE_FIRST.slice(1)}`);
    const file = await noteFile(about);
    return file ? begin(fromFile(file), { name: nameOf(file), from: path.basename(file) }) : told(`I found no notes called “${about.name}”. ${PAGE_FIRST}`);
  }

  function setExam({ name, day }) {
    const deck = decks.named(name);
    if (!deck) return null; // it may be for their calendar
    if (day < decks.today) return told('That day is over already.');
    decks.edit(deck, { exam: day });
    const { all } = decks.due(deck), unseen = deck.cards.filter((c) => c.due === null).length;
    return told(`Got it, ${deck.name} is ${dayText(day, decks.today)}. ${unseen ? `I’ll spread the ${unseen} new cards so you’ve seen them all before. ` : ''}${all ? `${cap(many(all, 'card'))} for today.` : 'Nothing for today.'}`);
  }

  /** Whether it is plainly for somebody else: an order, a question to Bob, or what another part of him understands. */
  function forOthers(text) {
    if (ORDER.test(text.trim()) || plan(text, talk.env).steps.length) return true;
    if (THANKS.test(text.trim())) return true;
    if (ASKS.test(text.trim()) && !MAYBE.test(text.trim())) return true;
    if (text.trim().split(/\s+/).length < 3) return false;
    return talk.skills.some((s) => {
      try {
        return s !== skill && !!s.match(text, { running: false, wasAsked: false, practice: true });
      } catch {
        return false;
      }
    });
  }

  const follow = (act) => (act === 'hard' || act === 'easy' ? quiz.only(act) : quiz[act]());
  const does = (run, care = 'soon') => ({ care, run: () => run().catch((e) => told(e.message)) });
  const skill = {
    order: 9, // while he asks, "next", "again" and "explain it" are about the card; what is for others is passed on
    match(text, { wasAsked = false, spoken = false } = {}) {
      if (wasAsked) return null;
      const said = understand(text, local);
      const another = said && (said.act !== 'quiz' || said.sure) && !during(text); // "quiz me on history", in the middle of biology
      if (quiz.going && !another && Date.now() - quiz.now.at < IDLE_MS) {
        const act = during(text), topic = !act && !quiz.now.asking && !quiz.now.unsure && quiz.reads(text, spoken) !== 'right' && topicIn(text);
        if (topic && quiz.now.list.some((d) => d.cards.some((c) => near(c.topic, topic)))) return does(async () => told(quiz.only(topic)));
        if (act === 'stop') return does(async () => told(quiz.finish()), 'now');
        // "I don't know" while the first answer is still being looked at would count twice.
        if (quiz.now.asking) return act ? does(async () => told('One moment.')) : null;
        if (act && !(quiz.now.unsure && act === 'mine')) return does(async () => told(follow(act)));
        if (quiz.now.unsure && /^(?:yes|yeah|yep|yup|no|nope|almost|nearly|i did|i didn['’]?t|right|wrong|not really|kind of|half)\b/i.test(text.trim())) return does(async () => told(quiz.settle(text.replace(/’/g, "'"))));
        if (!text.trim() || (/^(?:unsure|wrong)$/.test(quiz.reads(text, spoken)) && forOthers(text))) return null;
        return does(async () => {
          const told = await quiz.answer(text, { spoken });
          return told === null ? null : told ? { answer: told } : true; // null: it was no answer at all, so somebody else has it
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
        case 'exam': return decks.named(said.name) ? does(async () => setExam(said)) : null;
        case 'make': return does(async () => makeCards(said));
        default: return !said.sure && !(said.name && decks.named(said.name)) ? null : said.name && !said.notes && !decks.named(said.name) ? null : does(async () => startQuiz(said));
      }
    },
  };
  talk.use(skill);
  talk.on('stopped', () => {
    making?.stop.abort();
    if (quiz.going && talk.active) talk.emit('caption', { kind: 'done', text: quiz.finish(), voice: '', by: null }); // read, not heard: they want quiet
    else quiz.stop();
  });

  // --- the reminder ------------------------------------------------------------------------------
  /** Once a day, when they are at the PC and he is not in the middle of something. */
  function remind() {
    const { presence, tell: say } = parts.tasks?.inside || {}, hour = new Date(decks.now()).getHours();
    if (!settings.get('studyRemind') || decks.reminded === decks.today || quiz.going || making || agent.running || talk.busy > 0 || hour < 8 || hour >= 22) return false;
    if (!presence || presence() !== 'here' || decks.days[decks.today]) return false;
    // New cards alone are no reason to speak up, unless an exam is near.
    const due = decks.allDue().filter((d) => d.back || decks.examOf(d.deck) !== null), n = due.reduce((a, d) => a + d.all, 0);
    if (!n) return false;
    decks.reminded = decks.today;
    decks.changed();
    const exam = due.map((d) => d.deck).filter((d) => decks.examOf(d) !== null).sort((a, b) => a.exam - b.exam)[0];
    say(`${cap(many(n, 'study card'))} for today${due.length === 1 ? ` in ${due[0].deck.name}` : ''}.${exam ? ` The ${exam.name} exam is ${dayText(exam.exam, decks.today)}.` : ''} Say “quiz me” when it suits you.`);
    return true;
  }
  const clock = setInterval(remind, LOOK_MS);
  clock.unref?.();

  // --- the page ----------------------------------------------------------------------------------
  const shown = (d) => ({
    id: d.id, name: d.name, source: d.source, left: d.left, exam: decks.examOf(d) === null ? null : { day: new Date(d.exam * 86400e3).toISOString().slice(0, 10), text: dayText(d.exam, decks.today), days: d.exam - decks.today },
    ...decks.due(d), count: d.cards.length, seen: d.cards.filter((c) => c.due !== null).length, topics: decks.topics(d),
  });
  const view = () => ({
    decks: decks.decks.map(shown), quiz: quiz.view(), result: quiz.going ? null : quiz.result || null, streak: decks.streak(), next: nextDue(), remind: settings.get('studyRemind') !== false, hasKey: !!settings.key(), trouble: decks.trouble,
    today: decks.today, days: Array.from({ length: 14 }, (_, i) => decks.days[decks.today - 13 + i] || 0),
    making: making && { name: making.name, done: making.done, all: making.all }, undo: decks.bin.length > 0,
  });
  let telling = null;
  function changed() {
    telling ||= setTimeout(() => ((telling = null), home.tell('study', view())), 30);
  }
  decks.on('change', changed);
  quiz.on('change', changed);

  const one = (id) => decks.get(String(id)) || (() => { throw new Error('That deck is no longer there.'); })();
  /** From the page: he says it as well when he is up. */
  const speaks = (text) => (tell(text), view());
  const running = () => {
    if (!quiz.going) throw new Error('This quiz is over.');
  };
  home.page('study', {
    view,
    save: () => decks.save(),
    room: () => void ctx.shell.openExternal('ms-settings:storagesense'),
    cards: (id) => one(id).cards.map(({ id: c, q, a, also, hint, topic, from, due }) => ({ id: c, q, a, also, hint, topic, from, due: due === null ? 'New' : due <= decks.today ? 'Today' : cap(dayText(due, decks.today).replace(/^on /, '')) })),
    async text({ text, name, into } = {}) {
      if (typeof text !== 'string' || !text.trim()) throw new Error('Paste some notes first.');
      return (await build(fromText(text, name || 'My notes'), { name: String(name || '').slice(0, 80), into: into ? one(into) : null }))?.id || null;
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
    start({ id, all, pick } = {}) {
      if (agent.running) throw new Error('I’m busy just now. Try again when I’m done.');
      const list = id ? [one(id)] : all ? decks.decks : decks.allDue().map((d) => d.deck), q = pick === 'hard' ? quiz.start(id ? list : decks.decks, { pick }) : quiz.start(list, { all: !!all });
      if (!q) throw new Error('Nothing is due. You can still practise.');
      return speaks(q);
    },
    async answer(text) {
      running();
      const said = String(text || '').trim().slice(0, 1000), act = during(said);
      if (!said) return view();
      const told = act === 'stop' ? quiz.finish() : act ? follow(act) : await quiz.answer(said);
      if (told === null) throw new Error('That doesn’t look like an answer. Try again, or skip it.');
      return speaks(told);
    },
    act(name) {
      running();
      if (!['hint', 'skip', 'blank', 'mine', 'repeat'].includes(name) || quiz.now.asking) return view();
      return speaks(quiz[name]());
    },
    mark(yes) {
      running();
      return speaks(quiz.now.unsure ? quiz.settle(yes === true ? 'yes' : yes === 'almost' ? 'almost' : 'no') : '');
    },
    stop: () => (quiz.going ? speaks(quiz.finish()) : view()),
    dismiss: () => ((quiz.result = null), view()),
    put({ deck, id, ...words } = {}) {
      const patch = Object.fromEntries(Object.entries(words).filter(([k]) => ['q', 'a', 'also', 'hint', 'topic'].includes(k)));
      if (id) decks.put(String(id), patch);
      else if (!decks.extend(one(deck), [patch])) throw new Error('A card needs a question that is not there yet, and an answer.');
    },
    edit({ id, name, exam } = {}) {
      const deck = one(id), patch = {};
      if (typeof name === 'string') patch.name = name;
      if (exam === null || exam === '') patch.exam = null;
      else if (typeof exam === 'string') {
        const day = Math.round(Date.parse(`${exam}T00:00:00Z`) / 86400e3);
        if (!Number.isInteger(day) || day < decks.today) throw new Error('Choose a day that is still to come.');
        patch.exam = day;
      }
      decks.edit(deck, patch);
    },
    remove: (id) => void decks.remove(String(id)),
    undo: () => void decks.undo(),
    remind: (on) => void talk.emit('prefer', { studyRemind: on === true }),
  });

  onQuit?.(() => {
    clearInterval(clock);
    clearTimeout(telling);
    making?.stop.abort();
    decks.close();
  });
  return { decks, quiz, skill, view, remind, readFile };
};
