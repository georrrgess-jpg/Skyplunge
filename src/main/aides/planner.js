'use strict';
// Splits a wish into a project: who does which step. The model writes the plan; without it, or when its plan is no use, one of
// a few plans from here is taken, which are plain but have been thought through. The rules for both are the same: what Bob can
// do himself costs nobody a copy and paste, each step brings one thing that can be looked at, and the user decides what only
// they can decide.
const { AIDES } = require('./sites');
const { kindOf } = require('./choose');

const BRIEF = 'You plan a small project for one person at a Windows PC, who works with Bob (a voice assistant on that PC) and with AI programs. The input has the wish, what is on the PC, and who may be used. Reply with JSON: {"title": "two to four words", "goal": "what will be there at the end, in one or two sentences with the facts of the wish", "kind": "code | text | media | mixed", "steps": [{"title": "two to six words, a verb first", "who": "…", "what": "the job in two to four sentences, so that somebody who knows only the goal can do it", "needs": [numbers of earlier steps], "brings": "the one thing that is there afterwards", "check": "how the user or Bob sees that it is right"}], "decisions": ["what the wish has settled already"], "questions": ["what only the user can answer and what changes the plan, at most three"]}.\n\n"who" is one of these:\n- "you": the user. Only what a person has to do: decide, taste, record their own voice, try it with real people, sign in, pay, publish.\n- "bob": looks things up, writes documents, tables and letters, sorts files, works in the open programs.\n- a "craft:…" from the list under "tools": Bob makes it inside that program.\n- an AI from the list under "aides". A program for the command line (under "alone") does its step by itself in the project folder; for all others the user sends the prompt and brings back the answer, which costs them two minutes, so use a chat only where it is clearly better than Bob, and put what belongs together into one step.\n\nA good plan:\n- Three to eight steps, or up to twelve when the wish names several things to make, and the first has a result today. The riskiest or most uncertain thing comes early and small: a playable level before ten levels, one page before the whole book.\n- Never “research the topic” or “refine it” without saying what comes out. Each step brings one thing that can be opened, read or run.\n- Uses two different AIs only where that helps, as with one that checks what the other has written, and then says what it looks for.\n- The one who made a thing does not check it alone. For code the check is a command or something to try. For facts it is the source.\n- Is as large as the wish. A birthday invitation is two steps.\n- “needs” hands the files and results of those steps on, so name every step whose outcome is used, and say in “what” what is done with it: the slides show the render, the game plays the song. What does not build on one another has no needs between it, and is then made at the same time.\n- One step for each thing that a “craft:…” makes, in its own trade: the figure in 3D, the song, the game and the slides are four steps with four tools. What a tool makes goes to no chat, unless the user named that AI for it.\n- Invents no facts about the user, and no deadlines, budgets or tools that nobody named.\n- In the language of the wish.';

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
/**
 * Things that Bob has a tool for, in the order in which they are made. `re` finds them in a wish, `uses` are those whose files
 * they take. Who makes something else of the wish finds it there, instead of making it once more.
 */
const PARTS = [
  { key: 'notebook', re: /\b(?:data analysis|analy[sz]\w+ (?:of )?(?:(?:the|my|our) )?(?:\w+ )?(?:data|measurements?|surveys?|results|numbers|answers)|statistics|jupyter|notebook)\b/i, title: 'Work out the numbers', what: 'Work out the numbers for {X}: read the data, clean it openly, choose the test that fits, and make two or three charts that show what came out. Say in words what the numbers do not prove.', brings: 'charts and figures', check: 'It runs from top to bottom, and each figure can be traced back to the data.', data: true },
  { key: 'circuit', re: /\b(?:arduino|esp ?32|raspberry pi pico|pico|circuits?|breadboard|soil sensor|sensors?)\b/i, title: 'Build the circuit', what: 'Make the circuit for {X}: the parts, the wiring with a picture of the breadboard, and the sketch. The smallest one that does the main thing.', brings: 'wiring and sketch', check: 'The sketch compiles, and every pin in it is in the picture.' },
  { key: 'shape', re: /\b(?:3d[- ]print(?:ed|able|ing)?|laser[- ]cut\w*|enclosure|housing|bracket|(?:case|stand|holder|box|mount) for)\b/i, uses: ['circuit'], title: 'Make the part', what: 'Make {P} for {X} as an exact part that can be printed. Take the sizes from what is known, and name each size that was assumed.', brings: 'a file to print', check: 'It is closed, stands by itself, and the sizes are right.' },
  { key: 'blender', re: /\b(?:3d (?:characters?|models?|scenes?|animations?|figures?|renders?|worlds?)|blender|low[- ]poly \w+)\b/i, title: 'Model it in 3D', what: 'Make {P} for {X} in 3D: a clear silhouette, few parts, one common style. Bring it as a file that the other steps can load, and as a picture from the front without a background.', brings: 'a 3D model and a picture of it', check: 'It can be recognised when it is as small as a thumb.' },
  { key: 'picture', re: /\b(?:posters?|flyers?|logos?|covers?|thumbnails?|banners?|labels?|menu cards?|invitations?)\b/i, uses: ['blender', 'write'], title: 'Design the {W}', what: 'Design {P} for {X}. Use the pictures that are there already, few words, and one thing that is seen first.', brings: 'the {W} as PNG and PDF', check: 'From three metres away it is clear what it is about.' },
  { key: 'music', re: /\b(?:music|songs?|beats?|soundtracks?|jingles?|melod(?:y|ies)|theme tunes?)\b/i, uses: ['write'], title: 'Make the music', what: 'Make {P} for {X}: one short theme that can be recognised, in a mood that fits, and so that it can run in a loop.', brings: 'a sound file', check: 'It does not get on your nerves after the third time.' },
  { key: 'audio', re: /\b(?:podcasts?|voice[- ]?overs?|audio ?books?|(?:my|our|the) (?:recordings?|interviews?|voice memos?))\b/i, uses: ['music'], title: 'Clean and cut the sound', what: 'Make {P} for {X} from the recordings: no noise, no long pauses, the same loudness all through, and the music under the beginning and the end if there is any.', brings: 'the finished sound', check: 'You understand every word on the loudspeaker of a phone.', record: true },
  { key: 'program', re: /\b(?:games?|web ?sites?|web ?pages?|landing pages?|apps?|simulations?|simulators?|programs?|quiz(?:zes)?|calculators?)\b/i, uses: ['blender', 'picture', 'music', 'circuit', 'shape', 'notebook', 'write'], title: 'Build the {W}', what: 'Build {P} for {X}. Use the files that the other steps have made, and make nothing of that anew. It has to run by opening one file.', brings: 'a {W} that runs', check: 'You use it from start to end without a mistake.' },
  { key: 'film', re: /\b(?:videos?|films?|trailers?|documentar(?:y|ies)|reels?)\b/i, uses: ['write', 'blender', 'picture', 'music', 'audio', 'program', 'shape', 'circuit'], title: 'Cut the {W}', what: 'Cut {P} for {X} from the clips and pictures that are there: a reason to stay in the first five seconds, the music under it, and subtitles.', brings: 'the finished {W}', check: 'It also works without sound.', clips: true },
  { key: 'latex', re: /\b(?:lab reports?|reports?|papers?|thesis|cv|exam papers?)\b(?! (?:clips?|planes?|cups?|cranes?|plates?|bags?)\b)/i, uses: ['notebook', 'circuit', 'shape', 'write', 'program'], facts: true, title: 'Set the {W}', what: 'Write and set {P} for {X} from the facts and figures of the steps before, with the charts that are there. Every number comes from there, with its source.', brings: 'a PDF', check: 'Each number stands in the step that it came from.' },
  { key: 'slides', re: /\b(?:slides?|slide ?shows?|presentations?|pitch(?: deck)?|decks?|(?<!to )talk)\b(?! (?:of|cards)\b)/i, uses: ['notebook', 'circuit', 'shape', 'blender', 'picture', 'music', 'program', 'film', 'latex', 'write'], facts: true, title: 'Make the slides', what: 'Make the slides about {X} from what the steps before have brought: one statement for each slide as its title, few words, the pictures that are there, and what is said as notes.', brings: 'a presentation', check: 'The titles alone tell the story.' },
  { key: 'cards', re: /\b(?:flash ?cards?|study cards?|anki|quizlet)\b/i, uses: ['latex', 'write', 'slides'], facts: true, title: 'Make the study cards', what: 'Make the study cards for {X} from what the steps before have brought: one question for each card, short, and none that can be answered by guessing.', brings: 'a deck to import', check: 'You could not answer the first five without having learned them.' },
];
/** What a language model writes better than any tool, and the others then use. */
const WRITTEN = /\b(?:essays?|(?:short )?stor(?:y|ies)|lyrics|scripts?(?! for (?:excel|windows))|articles?|blog posts?|speech|poems?|recipes|rules|chapters?|newsletter|brochure text|lesson plan)\b/i;
/** How many different things a wish names that are made one by one. */
const things = (wish) => PARTS.filter((d) => d.re.test(wish)).length + (WRITTEN.test(wish) ? 1 : 0);
/** The piece of the wish that names a thing, "a 3D character", without what else stands in the wish. */
function piece(wish, re) {
  const part = wish.split(/\s*(?:[,;]|\band\b|\bplus\b|\bwith\b(?! (?:an? )?(?:esp|arduino))|\babout (?:it|that|them)\b|\bfrom (?:my|our|the)\b)\s*/i).find((x) => re.test(x)) || re.exec(wish)[0];
  const t = part.replace(/^(?:(?:please|help me|to|then|also|i want|we want|i need|we need|plan|build|make|create|write|design|record|cut|print|develop|do|produce|prepare) )+/i, '').replace(/^(?:an?|some|my|our) /i, 'the ').trim(), bare = re.exec(wish)[0];
  return t.split(/\s+/).length > 9 ? `the ${bare}` : /^(?:the|two|three|\d+)\b/i.test(t) ? t : `the ${t}`;
}
/** A plan for a wish that names several things: each made by whom it suits, side by side where they do not need one another. */
function together(wish, x, { craft, named, code, write, other, media }) {
  const have = new Set(craft.map((c) => c.key)), written = WRITTEN.exec(wish), parts = PARTS.map((d) => ({ ...d, hit: d.re.exec(wish) })).filter((d) => d.hit && (have.has(d.key) || ['program', 'picture', 'music'].includes(d.key)));
  const all = [...parts, ...(written ? ['write'] : [])];
  if (all.length < 2) return null;
  const game = parts.find((d) => d.key === 'program' && /game|sim/i.test(d.hit[0])), own = /\babout (?:it|that|them)\b/i.test(wish);
  // A website shows the video; of a game it is the other way round.
  if (!game) { const site = parts.findIndex((d) => d.key === 'program'), film = parts.findIndex((d) => d.key === 'film'); if (site >= 0 && film > site) { parts[film].uses = parts[film].uses.filter((k) => k !== 'program'); parts[site].uses = [...parts[site].uses, 'film']; parts.splice(film, 0, ...parts.splice(site, 1)); } }
  const steps = [], at = {}, fill = (t, d) => t.replace(/\{X\}/g, `“${x}”`).replace(/\{P\}/g, piece(wish, d.re)).replace(/\{W\}/g, d.hit[0].toLowerCase()).replace(/[.] {2,}/g, '. ');
  const add = (key, step, needs) => { steps.push({ ...step, needs: [...new Set(needs)].filter(Boolean).sort((a, b) => a - b) }); at[key] = steps.length; return steps.length; };
  const one = add('settle', T('Settle what it is to be', 'you', `Settle for “${x}”: who it is for, what they should do or feel, and how it should look. One sentence each is enough.`, 'three sentences', 'Somebody else would picture the same.'), []);
  if (parts.some((d) => d.data)) add('data', T('Get the data together', 'you', 'Put the data into one table: one row for each measurement or answer, a heading for each column, and the unit in the heading.', 'a table', 'No cell has two things in it.'), []);
  if (!own && parts.some((d) => d.facts)) add('facts', T('Gather the facts', 'bob', `Find the facts that “${x}” needs, each with its source and date, and note what the sources disagree on.`, 'a page of facts with sources', 'Each figure has a link.'), [one]);
  if (written) add('write', T(`Write the ${written[0].toLowerCase()}`, write, `Write ${piece(wish, WRITTEN)} for “${x}”, by what was settled${at.facts ? ' and by the facts' : ''}. Invent no facts; mark what is missing.`, `the ${written[0].toLowerCase()}`, 'Read aloud, you never stumble.'), [one, at.facts]);
  const makes = { program: code, picture: named.find((k) => ['midjourney', 'ideogram'].includes(k)) || (have.has('picture') ? '' : media(['chatgpt', 'midjourney', 'ideogram'])), music: named.includes('suno') || !have.has('music') ? 'suno' : '' };
  // The most uncertain thing comes early and small, with boxes in place of all that the others are still making.
  if (game) add('first', T('Build one playable level', code, `Build the smallest version of ${piece(wish, game.re)} for “${x}” that can be played: one level, simple shapes in place of pictures, start, win, lose and start again. It has to run by opening one file.`, 'a version that can be played', 'It starts, and can be won and lost.'), [one]);
  for (const d of parts) {
    const uses = (d.uses || []).flatMap((k) => [at[k], at[`${k}-tried`]]), alone = [one, d.data && at.data, d.facts && at.facts, d === game && at.first];
    if (d.record) uses.push(add('record', T('Record it', 'you', `Record what “${x}” needs, in a quiet room, with the phone a hand away from you.`, 'a recording', 'No echo, and nothing cut off.'), [one, at.write]));
    if (d.clips && !game && !at.blender && !(at.picture && at.music)) uses.push(add('clips', T('Film the clips', 'you', `Film what “${x}” needs: each thing once from afar and once close, ten seconds each, with a steady hand.`, 'clips', 'There is one for each part of the story.'), [one, at.write]));
    add(d.key, { ...T(d === game ? 'Put it all together' : fill(d.title, d), makes[d.key] || `craft:${d.key}`, d === game ? `Put the ${parts.filter((y) => game.uses.includes(y.key)).map((y) => y.brings.replace(/^an? |\{W\}/g, (m) => (m === '{W}' ? y.hit[0].toLowerCase() : ''))).join(', the ') || 'start screen'} into the playable level, which is there already. Add a start screen, and look for mistakes at the edges, in a pause and after losing twice.` : fill(d.what, d), fill(d.brings, d), fill(d.check, d)) }, [...alone, ...uses]);
    if (d === game || d.key === 'circuit') add(`${d.key}-tried`, T(d === game ? 'Play it and take notes' : 'Try it on the table', 'you', d === game ? 'Play it for five minutes, and let somebody else play it without explaining anything. Note what was unclear, what was boring and what was fun.' : 'Build it as the picture shows, with the power off, and check each wire once more before you plug it in. Note what it shows.', 'a short list', 'There are at least three points on it.'), [at[d.key]]);
  }
  const read = ['slides', 'latex', 'write'].map((k) => at[k]).filter(Boolean);
  if (read.length) add('review', T('Let another AI look for the weak place', steps[read[0] - 1]?.who === other ? write : other, `Be the most critical one of those that “${x}” is made for. Name the three weakest places, quote each, and say why. Do not rewrite anything.`, 'three points of criticism', 'You agree with at least one.'), read);
  const used = new Set(steps.flatMap((s) => s.needs)), last = steps.map((s, i) => i + 1).filter((n) => !used.has(n));
  add('end', T(at.slides ? 'Rehearse it' : 'Finish it', 'you', at.slides ? 'Take what is right of the criticism, and give the talk aloud once with a clock.' : 'Look at all of it as somebody who sees it for the first time, take what is right of the criticism, and put in what only you know.', at.slides ? 'a talk that fits the time' : 'the finished thing', at.slides ? 'You are done a minute early.' : 'It is what you settled in the first step.'), last);
  return steps;
}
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
  const CLI = ['claude-code', 'codex', 'gemini-cli'], chats = named.filter((k) => !AIDES[k].cli && !AIDES[k].media), maker = craft.some((c) => c.key === 'program') && 'craft:program';
  // Whom they name, then what is on their PC, then Bob's own tool, which costs them no copying to and fro.
  const code = CLI.find((k) => here.has(k) && (named.includes(k) || named.includes(AIDES[k].family))) || CLI.find((k) => here.has(k)) || prefer.code || (chats[0] && !maker ? chats[0] : '') || maker || 'claude';
  const write = chats[0] || prefer.writing || 'claude', other = chats.find((k) => k !== write && k !== (AIDES[code]?.family || code)) || (/claude/.test(type === 'code' || type === 'game' ? code : write) ? 'chatgpt' : 'claude');
  const media = (want) => named.find((k) => AIDES[k].media) && want.includes(named.find((k) => AIDES[k].media)) ? named.find((k) => AIDES[k].media) : want[0], slides = craft.find((c) => /slides?|presentation|powerpoint/i.test(`${c.key} ${c.makes}`));
  const who = { '@code': code, '@write': write, '@review': other, '@picture': media(['chatgpt', 'midjourney', 'ideogram']), '@video': media(['runway']), '@voice': 'elevenlabs', '@slides': slides ? `craft:${slides.key}` : 'bob' };
  const several = together(String(wish), x, { craft, named, code, write, other, media });
  const bare = x.replace(/^(?:an?|the|my|our|some) /i, ''), title = (several && bare.split(/,| (?:with|about|and|from) /)[0].split(/\s+/).length > 1 ? bare.split(/,| (?:with|about|and|from) /)[0] : bare).split(/\s+/).slice(0, 5).join(' ').replace(/(?:\s+(?:about|for|with|that|which|where|on|in|to|and|of|the|an?|my|our|is|who))+$/i, '');
  return { title: title.charAt(0).toUpperCase() + title.slice(1), goal: `${x.charAt(0).toUpperCase()}${x.slice(1)}.`, kind: several ? 'mixed' : kind, steps: several || steps.map((s) => ({ ...s, who: who[s.who] || s.who, what: s.what.replace(/\{X\}/g, `the ${bare}`) })), decisions: [], questions: [] };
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

module.exports = { PARTS, things, plan, template, read, topic, typeOf, BRIEF, TEMPLATES, kindOf };
