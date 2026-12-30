'use strict';
// Splits a wish into a project: who does which step. The model writes the plan; without it, or when its plan is no use, one of
// a few plans from here is taken, which are plain but have been thought through. The rules for both are the same: what Bob can
// do himself costs nobody a copy and paste, each step brings one thing that can be looked at, and the user decides what only
// they can decide.
const { AIDES } = require('./sites');
const { kindOf } = require('./choose');

const BRIEF = 'You plan a small project for one person at a Windows PC, who works with Bob (a voice assistant on that PC) and with AI programs. The input has the wish, what is on the PC, and who may be used. Reply with JSON: {"title": "two to four words", "goal": "what will be there at the end, in one or two sentences with the facts of the wish", "kind": "code | text | media | mixed", "steps": [{"title": "two to six words, a verb first", "who": "…", "what": "the job in two to four sentences, so that somebody who knows only the goal can do it", "needs": [numbers of earlier steps], "brings": "the one thing that is there afterwards", "check": "how the user or Bob sees that it is right"}], "decisions": ["what the wish has settled already"], "questions": ["what only the user can answer and what changes the plan, at most three"]}.\n\n"who" is one of these:\n- "you": the user. Only what a person has to do: decide, taste, record their own voice, try it with real people, sign in, pay, publish.\n- "bob": looks things up, writes documents, tables and letters, sorts files, works in the open programs.\n- a "craft:…" from the list under "tools": Bob makes it inside that program.\n- an AI from the list under "aides". A program for the command line (under "alone") does its step by itself in the project folder; for all others the user sends the prompt and brings back the answer, which costs them two minutes, so use a chat only where it is clearly better than Bob, and put what belongs together into one step.\n\nA good plan:\n- Three to eight steps, and the first has a result today. The riskiest or most uncertain thing comes early and small: a playable level before ten levels, one page before the whole book.\n- Never “research the topic” or “refine it” without saying what comes out. Each step brings one thing that can be opened, read or run.\n- Uses two different AIs only where that helps, as with one that checks what the other has written, and then says what it looks for.\n- The one who made a thing does not check it alone. For code the check is a command or something to try. For facts it is the source.\n- Is as large as the wish. A birthday invitation is two steps.\n- Invents no facts about the user, and no deadlines, budgets or tools that nobody named.\n- In the language of the wish.';

const T = (title, who, what, brings, check, needs) => ({ title, who, what, brings, check, ...(needs ? { needs } : {}) });
/** Plans that need no model. {X} is what it is about. */
const TEMPLATES = {
  game: ['code', [
    T('Decide the core', 'you', 'Settle three things about {X}: what the player does again and again, how one wins or loses, and how it should look. One sentence each is enough.', 'three sentences', 'You could explain the game to a friend in half a minute.'),
    T('Build one playable level', '@code', 'Build the smallest version of {X} that can be played: one level, simple shapes instead of pictures, start, win, lose and start again. It has to run by opening one file. Write how to start it into README.md, and tests for the rules of the game.', 'a version that can be played', 'It starts, can be won and lost, and the tests pass.'),
    T('Play it and take notes', 'you', 'Play it for five minutes, and let somebody else play it without explaining anything. Note what was unclear, what was boring and what was fun.', 'a short list', 'There are at least three points on it.'),
    T('Better what the notes say', '@code', 'Work through the notes from playing, the most annoying first. Change nothing that was fun.', 'the second version', 'Each point is done, or there is a reason why not, and the tests still pass.'),
    T('Make the pictures', '@picture', 'Make the pictures for {X} in one common style: the player, the opponents or obstacles, and the background.', 'pictures in one style', 'Side by side they look like one game.', [1]),
    T('Put it all together', '@code', 'Put the pictures into the game, add sounds and a start screen, and look for mistakes at the edges of the screen, when it is paused and after losing twice.', 'the finished game', 'You play it from start to end without a mistake.', [4, 5]),
  ]],
  code: ['code', [
    T('Say what it must do', 'you', 'Settle for {X}: who uses it, the one thing it must do on the first day, and what it does not need.', 'three sentences', 'Someone else would build the same from them.'),
    T('Build the smallest version', '@code', 'Build the smallest version of {X} that does the one main thing from start to end. Write how to start it into README.md, and tests for the main thing.', 'a version that runs', 'It starts as the README says, and the tests pass.'),
    T('Try it with real use', 'you', 'Use it for something real, also with wrong input. Note what fails and what is missing.', 'a short list', 'You did something with it that you needed anyway.'),
    T('Mend and finish', '@code', 'Work through the notes, the worst first. For every mistake first a test that shows it, then the correction.', 'the finished version', 'All points are done, and the tests pass.'),
    T('Let another AI review it', '@review', 'Review the code of {X} for mistakes, for what goes wrong with unusual input, and for anything unsafe. Name the place and how to see the mistake. No matters of taste.', 'a list of real mistakes', 'Each point can be shown.'),
  ]],
  text: ['text', [
    T('Settle readers and message', 'you', 'Settle for {X}: who reads it, what they should think or do afterwards, and how long it may be.', 'three sentences', 'They fit on a card.'),
    T('Gather the facts', 'bob', 'Find the facts that {X} needs, each with its source and date, and note what the sources disagree on.', 'a page of facts with sources', 'Each figure has a link.'),
    T('Write the outline', '@write', 'Write an outline for {X} from the facts: the parts in order, and for each the one point that it makes.', 'an outline', 'Read alone, the points already tell the story.'),
    T('Write the first version', '@write', 'Write {X} by the outline and the facts. Use only facts from there.', 'a first version', 'It has the length you wanted, and nothing in it is invented.'),
    T('Let another AI criticise it', '@review', 'Read {X} as one of its readers. Name the three weakest places, quote each, and say why. Do not rewrite it.', 'three points of criticism', 'You agree with at least one.'),
    T('Finish it', 'you', 'Take what is right of the criticism, read it aloud once, and put in what only you know.', 'the final text', 'Reading it aloud you never stumble.'),
  ]],
  video: ['media', [
    T('Settle the one idea', 'you', 'Settle for {X}: who watches, the one thing they should remember, and the length.', 'three sentences', 'The one thing fits in one sentence.'),
    T('Write the script', '@write', 'Write the script for {X}: what is said and, beside it, what is seen, with a time for each line. The first five seconds must give a reason to stay.', 'a script with times', 'Read aloud it takes as long as the video may be.'),
    T('Make the pictures and clips', '@video', 'Make one clip for each scene of the script, all with the same light and style.', 'a clip for each scene', 'Side by side they look like one film.'),
    T('Record the voice', '@voice', 'Turn the spoken lines of the script into a voice, calm and clear, with a short pause after each scene.', 'a sound file', 'Every name and number is spoken right.', [2]),
    T('Cut it together', 'you', 'Lay the voice down first, then the clips to it, then quiet music, and subtitles.', 'the finished video', 'It also works without sound.', [3, 4]),
  ]],
  slides: ['text', [
    T('Settle the message', 'you', 'Settle for {X}: who listens, what they should do afterwards, and how many minutes there are.', 'three sentences', 'The second one starts with a verb.'),
    T('Gather the facts', 'bob', 'Find the facts for {X}, each with its source and date.', 'a page of facts with sources', 'Each figure has a link.'),
    T('Make the slides', '@slides', 'Make the slides for {X} from the facts: one statement for each slide as its title, few words, and what is said as notes.', 'a presentation', 'The titles alone tell the story.'),
    T('Look for the weak place', '@review', 'Be the most critical listener of {X}. Ask the five questions that hurt most, and say which slide causes each.', 'five hard questions', 'You have an answer to each.'),
    T('Rehearse', 'you', 'Give the talk aloud once with a clock.', 'a talk that fits the time', 'You are done a minute early.'),
  ]],
  any: ['mixed', [
    T('Settle what done means', 'you', 'Settle for {X}: what will be there at the end, for whom, and until when.', 'three sentences', 'Someone else could tell whether it is done.'),
    T('Find out what is needed', 'bob', 'Look up what {X} needs and what others found difficult about it, with sources.', 'one page', 'It has the three greatest difficulties on it.'),
    T('Make a first version', '@write', 'Make a first, small but whole version of {X} from what is known.', 'a first version', 'It can be shown to somebody.'),
    T('Let somebody criticise it', '@review', 'Look at the first version of {X} as the one it is made for. Name the three weakest places, with reasons.', 'three points', 'You agree with at least one.'),
    T('Finish it', 'you', 'Take what is right of the criticism and bring it to an end.', 'the finished thing', 'It is what you settled in the first step.'),
  ]],
};
const typeOf = (wish) => (/\bgames?\b/i.test(wish) ? 'game' : /\b(?:slides?|presentation|pitch|deck|talk)\b/i.test(wish) ? 'slides' : /\b(?:videos?|film|trailer|reel|short|documentary|animation)\b/i.test(wish) ? 'video'
  : /\b(?:apps?|programs?|web ?sites?|tool|extension|bot|script|plugin|software|web ?shop|landing page|api)\b/i.test(wish) && !/\b(?:video|film) script\b/i.test(wish) ? 'code' : /\b(?:essay|book|novel|story|article|blog|thesis|paper|report|newsletter|speech|guide|proposal|business plan|cookbook|letter)\b/i.test(wish) ? 'text' : 'any');
/** "a snake game with Claude and ChatGPT" -> "a snake game" */
const topic = (wish) => String(wish).replace(/[.!?\s]+$/, '').replace(/,? (?:together )?(?:with|using|and use) (?:(?:the )?(?:help of )?(?:claude(?: code)?|chat ?gpt|gemini(?: cli)?|codex|copilot|cursor|midjourney|suno|runway|eleven ?labs|perplexity|notebook ?lm|v0|ai|an ai|other ais|blender)(?:,? and |, )?)+$/i, '').trim();

/**
 * @param about { named: keys that the user named, here: Set of command-line tools that are ready, craft: [{ key, name, makes }], prefer }
 * @returns a raw project for shape()
 */
function template(wish, { named = [], here = new Set(), craft = [], prefer = {} } = {}) {
  const x = topic(wish).replace(/^(?:please )?(?:to )?(?:plan|build|make|create|write|develop|design|do|start|produce)(?: and (?:build|make|create|write|develop|produce))? /i, ''), type = typeOf(wish), [kind, steps] = TEMPLATES[type];
  const chats = named.filter((k) => !AIDES[k].cli && !AIDES[k].media), code = ['claude-code', 'codex', 'gemini-cli'].find((k) => here.has(k) && (named.includes(k) || named.includes(AIDES[k].family))) || ['claude-code', 'codex', 'gemini-cli'].find((k) => here.has(k)) || prefer.code || chats[0] || 'claude';
  const write = chats[0] || prefer.writing || 'claude', other = chats.find((k) => k !== write && k !== (AIDES[code]?.family || code)) || (/claude/.test(type === 'code' || type === 'game' ? code : write) ? 'chatgpt' : 'claude');
  const media = (want) => named.find((k) => AIDES[k].media) && want.includes(named.find((k) => AIDES[k].media)) ? named.find((k) => AIDES[k].media) : want[0], slides = craft.find((c) => /slides?|presentation|powerpoint/i.test(`${c.key} ${c.makes}`));
  const who = { '@code': code, '@write': write, '@review': other, '@picture': media(['chatgpt', 'midjourney', 'ideogram']), '@video': media(['runway']), '@voice': 'elevenlabs', '@slides': slides ? `craft:${slides.key}` : 'bob' };
  const bare = x.replace(/^(?:an?|the|my|our|some) /i, ''), title = bare.split(/\s+/).slice(0, 5).join(' ').replace(/(?:\s+(?:about|for|with|that|which|where|on|in|to|and|of|the|an?|my|our|is|who))+$/i, '');
  return { title: title.charAt(0).toUpperCase() + title.slice(1), goal: `${x.charAt(0).toUpperCase()}${x.slice(1)}.`, kind, steps: steps.map((s) => ({ ...s, who: who[s.who] || s.who, what: s.what.replace(/\{X\}/g, `the ${bare}`) })), decisions: [], questions: [] };
}

/** Whether a plan of the model can be used, and only with those that are there. */
function read(reply, { here = new Set(), craft = [] } = {}) {
  const r = typeof reply === 'string' ? (() => { try { return JSON.parse(reply.replace(/^\s*`{3}(?:json)?|`{3}\s*$/gi, '')); } catch { return null; } })() : reply;
  if (!r || !Array.isArray(r.steps)) return null;
  const steps = r.steps.filter((s) => s && typeof s.what === 'string' && s.what.length > 8 && s.title);
  if (steps.length < 1 || steps.length < r.steps.length / 2) return null;
  for (const s of steps) {
    const w = String(s.who || '').toLowerCase().trim();
    if (AIDES[w]?.cli && !here.has(w)) s.who = AIDES[w].family;
    else if (w.startsWith('craft:') && !craft.some((c) => `craft:${c.key}` === w)) s.who = 'bob';
  }
  return { ...r, steps };
}

/** @param o { wish, named, here, craft, prefer, ask: async (instructions, payload) => JSON or null } @returns { plan, by } */
async function plan({ wish, named = [], here = new Set(), craft = [], prefer = {}, folder = '', ask = null }) {
  const about = { named, here, craft, prefer };
  if (ask) {
    const aides = Object.entries(AIDES).filter(([k, a]) => !a.cli || here.has(k)).map(([k, a]) => `${k}: ${a.good}`);
    const got = read(await ask(BRIEF, { wish, ...(folder ? { folder: folder.split(/[\\/]/).pop() } : {}), aides, alone: [...here], tools: craft.map((c) => `craft:${c.key}: ${c.makes || c.name}`), ...(named.length ? { 'the user named': named } : {}), ...(Object.keys(prefer).length ? { 'the user prefers': prefer } : {}) }).catch((e) => { if (/abort|stopped/i.test(`${e.name} ${e.message}`)) throw e; return null; }), about);
    if (got) return { plan: got, by: 'model' };
  }
  return { plan: template(wish, about), by: 'template' };
}

module.exports = { plan, template, read, topic, typeOf, BRIEF, TEMPLATES, kindOf };
