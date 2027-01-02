'use strict';
// "Take dictation": from then on every word is written where the cursor is, until "stop dictation". "Type hello
// comma world" writes just that. No model is asked for either. The writing is in ../dictation.
const { Scribe } = require('../dictation/scribe');
const { heard } = require('../dictation/words');
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const { appOf } = require('../guides');

const WHAT = '(?:what i(?:\'?m| am)? (?:say|saying|tell you|telling you|dictate|dictating)|everything i say|my words|as i (?:talk|speak)|while i (?:talk|speak))';
const START = new RegExp(`^(?:(?:start|begin|take|turn on|switch on|open|do|use|enable|go (?:in)?to|switch to|i (?:want|need) (?:some )?)(?: the| a| some)? ?dictation(?: mode)?|(?:start|begin) dictating|dictat(?:e|ion)(?: mode)?(?: on)?|(?:let me|i(?:'d like| want| would like) to|can i) dictate(?: (?:something|this|to you|an? (?:e-?mail|letter|text|note|message|paragraph)))?|(?:start )?(?:write|writing|type|typing|take|taking|note|noting)(?: down)? ${WHAT}(?: down)?|write this down for me)(?: (?:now|here|please|word for word))*$`, 'i');
// "Take a letter", "take this down. Dear neighbours, …": what comes after it is the first of it. "Write that down" is about what was said before.
const LETTER = /^(?:(?:take|write) (?:this|the following) down|write down the following|take (?:down )?an? (?:letter|memo)|(?:start|take|begin) dictation)(?: (?:for me|please|now))*(?:\s*[.,:;!–—-]+\s*(.+)|\s*[.!?]*)$/is;
const PAGES = new Set(['word', 'gdocs', 'notepad', 'notepadpp', 'onenote', 'notion', 'lowriter', 'outlook']);
const NAMED = /^(?:(?:hey |ok |okay )?bob[\s,.!]+|please[\s,]+)+/i;
const SALUTES = /^(?:dear|hello|hi|good (?:morning|evening|afternoon|day)|to whom|ladies and gentlemen)\b/i;
const TYPE = /^(?:type|write|enter|put)(?: down| in)?(?: (?:the words|this|the following|exactly))?[\s:,]+(.+)$/is;
// What is to be made up, looked up or put somewhere else is no text to be written down as it is.
const WISH = /^(?:an?|some|the|my|our|your|his|her|their|this|that|it|me|him|them|something|everything|anything|out|up|about|down|in|into|to|on|back|for|what|whatever|how|why|who|where|live|like|slowly|faster|slower|quicker|again|please|with|(?:password|username|e-?mail|address|name|date|today's date|number|text|random)$|(?:one|two|three|four|five|\d+) (?:more |short |long )?(?:lines?|sentences?|paragraphs?|words|pages?|ideas|poems|stories)|(?:python|javascript|java|sql|html|css|code))\b/i;
const ELSEWHERE = /\b(?:in|into|to|on|at|under|below|above|next to|inside|after|before) (?:the|my|that|this|a|an|google|word|excel|notepad|chrome|gmail|slack|cell|column|row)\b|\band (?:then |press|hit|send|save|click|search|submit|open)|\bthen (?:press|hit|send|save|click|open|go)|\b(?:for|to) me$|\bon (?:the |my )?screen\b|\bin (?:all )?(?:caps|capitals|upper ?case|lower ?case|bold|italics|english|french|spanish|german|italian|portuguese|dutch|chinese|japanese|python|javascript)\b/i;
const SIGNS = /\b(?:comma|period|full stop|question mark|exclamation (?:mark|point)|colon|new line|new paragraph|open quotes?|close quotes?|hyphen|all caps|at sign|hashtag)\b/i;

module.exports = (ctx) => {
  const { talk, agent, input, uia, settings, listen, windows } = ctx;
  const onBob = (p) => {
    const id = input.windowAt?.(p.x, p.y);
    return !!id && !!input.raw?.buttonDown?.() && input.programOf?.(id)?.pid === process.pid;
  };
  const deps = { input, uia, agent, onBob, own: () => !!agent.composer?.focused?.(), ...ctx.dictationTimes };
  const scribe = new Scribe(deps);
  const tell = (text, more = {}) => talk.emit('caption', { kind: 'say', text, ...more });
  scribe.on('note', (text) => tell(text));
  scribe.on('read', (text) => tell(text || 'Nothing yet.', { kind: 'done' }));

  /** The bar says all the while that whatever is said gets written. */
  const sign = () => scribe.active && talk.active && talk.state === 'ready' && talk.emit('state', { state: 'ready', detail: 'Writing down what you say' });

  async function finish({ quiet = false } = {}) {
    const { words, left } = await scribe.end();
    if (talk.active && talk.state === 'ready') talk.emit('state', { state: 'ready', detail: '' });
    if (words) ctx.parts?.last?.typed();
    if (words) agent.note?.(`The user has just dictated ${words} words into ${agent.front()?.title ? `“${agent.front().title.slice(0, 80)}”` : 'a text box'}; Bob wrote them down`);
    if (quiet) return null;
    if (left) return { answer: `Dictation is off. This had no place to go: “${left}”`, voice: 'I had no place to write the last of it.' };
    return { answer: words ? `Dictation is off. ${words === 1 ? 'One word' : `${words} words`} written.` : 'Dictation is off.', voice: 'Okay.' };
  }

  /** "Take this down. Dear neighbours, …" @returns its first words, '' without any, or null when no letter begins here */
  function letterOf(text) {
    const m = LETTER.exec(straight(text).trim().replace(NAMED, '')), first = m?.[1]?.trim() || '';
    // Of "take this down: buy milk" nobody knows whether it is for the page, unless one is open or it begins as a letter does.
    return m && (!first || SALUTES.test(first) || (!/^write/i.test(m[0]) && PAGES.has(appOf(agent.front())))) ? first : null;
  }

  async function start(first = '') {
    scribe.begin();
    const why = await scribe.place();
    const text = why ? 'Click where I should write, then just talk. Say “stop dictation” when you are done.' : 'I’m writing down what you say. “New line”, “comma” and “scratch that” work too. Say “stop dictation” when you are done.';
    tell(text, { voice: why ? 'Click where I should write, then just talk.' : 'Go ahead.', stock: true, acts: [{ label: 'Stop dictation', send: 'island:dictation' }] });
    if (!agent.running) talk.setState('ready');
    sign();
    if (first) scribe.take(first).done?.catch((e) => tell(`I couldn’t write that: ${e.message}`));
    return true;
  }

  /** What the session asks before anybody else gets a sentence. */
  talk.scribe = {
    get on() {
      return scribe.active && !agent.running && !agent.approval;
    },
    begins: (text) => !agent.running && !!letterOf(text),
    takes(text, breath) {
      if (!this.on) return false;
      talk.lastTalk = Date.now();
      const { aside, stop, done, then } = scribe.take(text, breath);
      if (aside) {
        talk.submit(aside, { spoken: true, heard: true }); // said to him, between the words that he writes down
        return true;
      }
      talk.emit('transcript', { text, final: true });
      if (then) {
        // "Okay, save it as neighbours": the letter is done, and that is for him.
        done.catch((e) => tell(`I couldn’t write that: ${e.message}`)).then(() => finish({ quiet: true })).then(() => talk.submit(then, { spoken: true, heard: true }));
      } else if (stop) finish().then((told) => talk.emit('caption', { kind: 'done', text: told.answer, voice: told.voice, stock: true }));
      else done.catch((e) => tell(`I couldn’t write that: ${e.message}`));
      return true;
    },
  };
  talk.on('stopped', () => scribe.active && finish({ quiet: true }));
  talk.on('state', ({ state, detail }) => {
    if (!scribe.active) return;
    if (state === 'off') finish({ quiet: true });
    else if (state === 'ready' && !detail) setImmediate(sign);
  });
  listen?.(() => windows().island, 'island:dictation', () => scribe.active && finish().then((told) => talk.emit('caption', { kind: 'done', text: told.answer, voice: '' })));

  // --- just this -------------------------------------------------------------------
  /** "Type hello comma world": the words, when they can only be meant as they are. */
  function literal(text) {
    const m = TYPE.exec(text.trim().replace(/^(?:(?:hey |ok |okay )?bob[\s,]+|please[\s,]+|(?:can|could) you (?:please )?)+/i, ''));
    if (!m) return '';
    const rest = m[1].trim(), verb = /^\w+/.exec(m[0])[0].toLowerCase();
    if (/^(?:over|anew|again)\b(?!\s*[,.]).*\b(?:live|while i watch)\b/i.test(rest)) return ''; // "type this over live" is about what they have selected
    if (WISH.test(rest) || ELSEWHERE.test(rest) || rest.length > 400 || (verb !== 'type' && !SIGNS.test(rest))) return '';
    return rest;
  }
  async function once(words) {
    const one = new Scribe({ ...deps, stopMs: 1e9 });
    one.begin();
    try {
      if (await one.where()) return null; // the model finds the right box
      const { text, ends } = heard(words, { whole: true });
      await one.turn(() => one.write({ text, ends }));
      await one.stop();
      const { total } = one;
      talk.emit('wrote', one.all);
      return { answer: 'Typed it.', voice: '', known: `Typed “${one.all.slice(0, 200)}” (${total} words)` };
    } finally {
      await one.end();
    }
  }
  talk.use?.({
    heeds: 'words', order: 4, briefly: true, // a few words typed are done at once, so "and press Enter" may follow; writing along may not
    match(text, { running, wasAsked } = {}) {
      if (running || wasAsked || agent.approval) return null;
      const t = unwrapped(straight(text)) || '';
      if (START.test(t.replace(/[.!?\s]+$/, ''))) return { care: 'soon', run: () => start() };
      const first = letterOf(text);
      if (first !== null) return { care: 'soon', whole: true, run: () => start(first) };
      const words = literal(text);
      return words ? { care: 'certain', brief: true, run: () => once(words) } : null;
    },
  });
  return { scribe, finish };
};
