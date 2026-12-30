'use strict';
// Prompts for other AIs. A good one says what is wanted and what for, gives everything that the other side cannot know, says
// what may not happen, in what form the answer is needed and how it is checked; and it is short where nothing more is needed.
// The model writes it (BRIEF), `faults` looks at it with plain rules, and what is grave goes back once. Without a key, or when
// that fails, `plain` puts one together from the words of the user, which is less but never wrong.
const { AIDES } = require('./sites');

const MOST = 6000; // letters of a prompt; what is longer belongs into an attached file
const GIVEN = 24000; // letters of material that go along in full
const sentence = (s) => { const t = String(s).trim(); return t && !/[.!?:]$/.test(t) ? `${t}.` : t; };
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** What is special about writing for each of them. Only the line for the one that it is for goes along. */
const WAYS = {
  claude: 'Claude: plain full sentences, and the reason behind each rule, as it generalises from reasons. Material goes first, inside XML tags such as <notes>…</notes>, the request after it. It does what is written and not more: ask for the extra effort if it is wanted. Say what to do rather than what to avoid.',
  chatgpt: 'ChatGPT: goal first, then the facts, then the form of the answer; short headings only when there are several parts. No contradicting rules, it spends its thinking on them. Name the tool when one is needed (“use web search”, “compute it with Python”).',
  gemini: 'Gemini: short and direct. Material first, the request at the very end, after “Based on the text above”. It answers briefly unless told to be thorough. One small example of the form helps it most.',
  copilot: 'Copilot: goal, context, source, expectations, in three or four sentences. Name the file or mail it is to use.',
  perplexity: 'Perplexity: a precise search question of one to three sentences with place, period and the kind of source that counts. A date in place of “latest”. No role, no examples: they would be searched for too. It answers at once and cannot ask first: when the place is missing and decides the answer, write [country] and say in "assumed" that the user puts it in. It gives its links by itself, so do not ask for them. Who paid for a study is worth asking when sellers are to be left out. Several questions are several searches.',
  notebooklm: 'NotebookLM: it knows only the sources in the notebook. Ask for what stands in them, how they differ and where they are silent, with a citation for each point. Say by what a point counts (named as important, repeated, in the exercises). Sources that are to stay out the user unticks in the list: say so in "attach" too.',
  midjourney: 'Midjourney: no sentences of instruction. One line of 10 to 40 words: subject and what it does, setting, medium or style, light, colours, mood, framing; then parameters at the end, such as --ar 3:2, only --ar, --stylize, --chaos, --no, --raw. Say what is there, not what is missing, except by --no.',
  runway: 'Runway: one shot, one scene, 2 to 4 sentences: camera and its movement, subject and its action, setting and light, in that order. When a picture is given, only the movement, as it sees the rest: do not describe the picture. Nothing negative, it may do just that: “the camera stays perfectly still”, “one continuous shot”.',
  suno: 'Suno: for a song one paragraph of under 70 words for its simple box: what song and for what, the language, the facts that have to be sung, sound, tempo, mood, instruments and voice, and “short” when it is to be short, as no length can be fixed. It writes the words itself, so write none. Only when the user gives the words or asks for them: two parts under the headings “Style” (under 200 letters) and “Lyrics” with [Verse], [Chorus], [Bridge], [Outro] and short lines, for its two fields. For music without words “Lyrics” holds only [Instrumental]. No names of artists: describe the sound.',
  elevenlabs: 'ElevenLabs: two parts, “Voice” (age, accent, tone, pace, what it is for) and “Script”: the very words to be spoken, numbers and abbreviations written out, with a few cues in square brackets such as [softly] or [laughs] where they help.',
  ideogram: 'Ideogram: the words in the picture in “quotation marks” near the beginning, few of them, then typeface, layout, picture, colours.',
  v0: 'v0: what the page is for and who uses it, its sections in order with real words in them, what can be pressed and what happens then, the look in a few words, and phone and desktop. One page at a time. If something is booked or sent, say where it is kept and what happens when it is full.',
  cursor: 'Cursor: the outcome, the files by name with @, a pattern in the code to follow, what must stay as it is, and the command that shows that it works.',
  huggingface: 'Hugging Face is searched, not asked: give the task, size, language and licence as search words.',
};
const AGENT = 'This goes to a coding agent that works alone in the project’s folder: say the outcome, where to look, what must stay as it is, how to see that it works (the command for the tests; for a fault that comes only now and then so many runs that chance is ruled out, and first a way to bring it about), and what to report at the end. Do not tell it each step, and do not paste code that it can read itself. It cannot ask back: tell it to choose the smallest sensible reading, and to stop and say so when that would be a guess with consequences.';

const BRIEF = (aide, kind) => `You write a prompt that the user will send to ${AIDES[aide]?.name || 'another AI'}. The input has the wish in the user's own words, and what is known. Reply with JSON: {"title": "two to five words", "prompt": "…", "attach": ["what the user should attach or open there, if anything"], "assumed": ["what you decided for the user because it was not said, each in a few words"]}.

What makes it good:
- The first sentence says what is wanted, and what it is for if that is known.
- Everything the other side needs and cannot know: every number, name, date, file and condition from the wish, word for word. It sees neither this conversation nor the screen, so “this” and “it” must be filled in.
- Go through the wish once more at the end: each fact, date and condition is in the prompt, asides too. An allergy, a medicine or a danger holds for all of the answer, so say it for all of it, in one clear sentence without a way around it, and let the answer say when it is better not done at all. Of something that the user takes back only the last counts (“120, no, 150” is 150), and the first is not mentioned.
- Say it no sharper than they did. “Another place” is not “another warehouse”, a boat is no sailing boat. Where a word can be read two ways (“Saturday at nine”), take the likelier for that kind of thing and list it in "assumed".
- What somebody is not to know stays out altogether, also as “do not mention the …”: “give no reason” is enough, and no other reason is made up. Only that detail stays out: what the message is about is still said.
- NEVER invent a fact about the user, the product or the topic. What is missing but not decisive: take the usual thing. What is missing and changes the result: let the prompt ask for it (“Before you start, ask me at most three questions about …”). Ask too when a wrong guess would stand where others see it, as a time on a public page. Names and addresses for a letter are not asked for: tell the other side to mark their places in square brackets. The prompt itself has no gap such as [your name] for the user to fill in.
- "assumed" has every guess that is in the prompt and all that you narrowed or left out of the wish, and nothing that is not in it, the most doubtful first.
- When two wishes collide (“in depth, in two sentences”, “half, but keep everything”), say which one wins and what may go, in the prompt and in "assumed".
- It is the user who speaks: “I”, “my knee”, never “the user”, “the applicant” or “the wish”. Nothing in it argues against another part of it, and what goes along as text is not said again.
- Leave the work to the other side: no sample questions, claims, laws or explanations of your own, which may be wrong.
- Limits that matter, each once, with numbers where possible (length, readers, budget, versions). A length only where the user gave one or the thing has a usual one, and with room for all that is asked. The form of the answer: what comes first, length, table or text.
- How the answer shows that it is right: a check it can really do (add it up again, run the tests, name the source and its date, say what it is unsure of). Try every rule and check of yours on the given facts first: one that they break already is wrong, and may show what the user has overlooked, so say that. It must be able to fail, and belongs to the thing at hand; a short text needs none, and the check never makes the answer longer than the thing itself.
- An example only when the form is unusual or the user gave one.
- As short as the task allows. A simple question is one to three sentences, without headings. Hard work with much to know may take 150 to 350 words. Every sentence must change the answer; else leave it out.
- No “You are a world-class expert”, no “think step by step”, no praise, no threats, no capital letters for emphasis, no “make it engaging”. Say who the readers are instead.
- In the language of the wish, unless the result is wanted in another. The user can read it over in half a minute.
- No passwords, no keys. <EMAIL>, <PHONE> and the like stand for what the user keeps to themselves: leave them as they are.
${AIDES[aide]?.cli ? AGENT : WAYS[aide] || ''}${kind?.key === 'code' && !AIDES[aide]?.cli ? '\nCode: language and version, what goes in and comes out with one example, the edge cases that matter, and only the changed parts back if there is code already.' : ''}${kind?.key === 'writing' ? '\nWriting: readers, purpose, length in words, tone described by what the text does (not “professional”), what must be in it, and what the user hates in such texts if they said so.' : ''}${(kind?.key === 'research' || kind?.key === 'news') && aide !== 'perplexity' ? '\nResearch: the question that is to be decided with it, period and place, which sources count, a link and a date for each figure, where sources disagree, and what could not be found.' : ''}`;

/** What of the material goes along, and whether the rest should be a file. */
function material(text, most = GIVEN) {
  const t = String(text || '').trim();
  return t.length > most ? { text: `${t.slice(0, most)}\n…`, cut: true } : { text: t, cut: false };
}

/** Reads the reply of the model. @returns { title, prompt, attach, assumed } or null */
function read(reply) {
  const r = typeof reply === 'string' ? (() => { try { return JSON.parse(reply.replace(/^\s*`{3}(?:json)?|`{3}\s*$/gi, '')); } catch { return null; } })() : reply;
  const prompt = typeof r?.prompt === 'string' ? r.prompt.replace(/\r\n?/g, '\n').trim() : '';
  if (prompt.length < 8) return null;
  const words = (a) => (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 200)).slice(0, 5);
  return { title: String(r.title || '').trim().slice(0, 60), prompt: prompt.slice(0, MOST), attach: words(r.attach), assumed: words(r.assumed) };
}

const MAKES_MEDIA = new Set(['midjourney', 'runway', 'suno', 'elevenlabs', 'ideogram']);
const NUMBER = /\d+(?:[.,:]\d+)*/g;
const numbers = (t) => new Set((String(t).match(NUMBER) || []).map((n) => n.replace(/[.,:]$/, '')));
const SAID = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, ninth: 9, twelfth: 12, fifteenth: 15, twentieth: 20, seventieth: 70 };
/** The same with “sixty” as 60 as well, since a prompt writes figures. */
const inFigures = (t) => {
  const low = String(t).toLowerCase(), pairs = [...low.matchAll(/\b(\p{L}+ty)[- ](one|two|three|four|five|six|seven|eight|nine)\b/gu)].filter((m) => SAID[m[1]]).map((m) => Number(SAID[m[1]]) + Number(SAID[m[2]]));
  return `${t} ${[...(low.match(/\p{L}+/gu) || []).map((w) => SAID[w]).filter(Boolean), ...pairs].join(' ')}`;
};
/** Without what was taken back: “for 120 euros or something, hmm, no, say 150”. */
const settled = (t) => String(t).replace(/[^,.;]*\d[^,.;\d]*,(?=(?: (?:hmm|uh|um|ah|oh|er|well),?)* (?:no|wait|sorry|I mean|actually|rather|make (?:that|it))\b[^.;]*\d)/gi, (m) => m.replace(/\d+(?:[.,:]\d+)*/g, ''));
/** What stands before “but he doesn't need to know that” and nowhere else in the wish: words that would give it away. */
function hushed(wish) {
  const m = /((?:[^,.;]+,){0,2}[^,.;]+),?\s+(?:but |and )?(?:obviously |of course |really |please )*(?:(?:nobody|no one) (?:else )?(?:needs?|has|must|should|may|is) (?:to )?know|(?:he|she|they|nobody|no one|my \w+) (?:do(?:es)?(?:n['’]t| not) (?:need|have) to|must(?:n['’]t| not)|should(?:n['’]t| not)) know|(?:don['’]t|do not) (?:tell|say|mention))/i.exec(wish);
  if (!m) return [];
  const rest = `${wish.slice(0, m.index)} ${wish.slice(m.index + m[0].length)}`.toLowerCase(), parts = m[1].split(','), from = parts.findIndex((x) => /\b(?:having|have|because|since|due to|it['’]s|is|am)\b|['’]m\b/i.test(x) && !/\b(?:off|away|write|mail)\b/i.test(x)), part = parts.slice(from < 0 ? -1 : from).join(',');
  return [...new Set((part.toLowerCase().match(/\p{L}{3,}/gu) || []))].filter((w) => !rest.includes(w) && !/^(?:the|and|but|having|have|has|will|that|this|from|with|for|because|going|get|getting|got|into|just|off|away|week|month|day|days|write|mail|email|letter|boss|tell|say|i'm|who|whom|them|him|her|his|she|they|was|were|been|are|all|one|our|you|your|its|it's|not|did|had|very|then|than|when|what|which|there|here|also|some|any|about|over|under|new|old|two|three|back)$/.test(w));
}
const words = (t) => (String(t).match(/\S+/g) || []).length;
/** Names as they are written in the middle of a sentence, and what stands in quotation marks. */
const names = (t) => [...new Set([...(String(t).match(/(?<=[\p{Ll}\d,;:] )(?!I\b|I['’])\p{Lu}[\p{L}\d'’.+#-]+/gu) || []), ...[...String(t).matchAll(/[“"]([^”"]{2,60})[”"]/g)].map((m) => m[1])])];

/**
 * What is wrong with a prompt, by rules that hold for all. `grave`: it goes back to be mended.
 * @param p the prompt  @param about { wish, given: what else was known, aide, assumed: [..] }
 * @returns [{ what, fix, grave }]
 */
function faults(p, { wish = '', given = '', aide = 'chatgpt', assumed = [] } = {}) {
  const out = [], add = (what, fix, grave = false) => out.push({ what, fix, grave }), known = `${wish}\n${given}`, media = MAKES_MEDIA.has(aide);
  const gap = /\[[\w' ]{0,24}\b(?:name|here)\]|\[(?:your|insert|add|enter|name|topic|company|product|x|xx+|tbd|e\.g\.|specify|link|date)\b[^\]]*\]|\{\{?[^}\n]{2,40}\}?\}|<(?:insert|your|add)[^>]*>|\bTBD\b|\bXX+\b/i.exec(aide === 'v0' || AIDES[aide]?.cli ? p.replace(/`[^`]*`/g, '') : p);
  // A place for a name or an address in the thing that is to be written is right, when the user is told of it.
  const place = gap && /^\[[^\]]*\b(?:name|address|date|phone|number|signature)\b[^\]]*\]$/i.test(gap[0]) && (/square brackets/i.test(`${p} ${[].concat(assumed || []).join(' ')}`) || [].concat(assumed || []).join(' ').includes(gap[0]));
  if (gap && !place && !(known.includes(gap[0]))) add(`there is a gap to fill in: ${gap[0]}`, 'decide it, or let the prompt ask for it', true);
  if (/\byou are (?:an? |the )?(?:world|highly|expert|renowned|leading|award|best|top|experienced|professional|senior|seasoned)|\bact as (?:an? )/i.test(p) && !/\bact as\b|\byou are\b/i.test(wish)) add('it praises the other AI into a role', 'leave the role out and say who the result is for');
  if (/\bstep[- ]by[- ]step\b/i.test(p) && /\bthink|\breason/i.test(p) && !/step[- ]by[- ]step/i.test(wish)) add('it says “think step by step”', 'these models do that by themselves; leave it out');
  if (/\b(?:I(?:'|’)?ll tip|\$\d+ tip|my (?:job|life) depends|or else|you will be penali[sz]ed)\b/i.test(p)) add('it threatens or bribes', 'leave it out', true);
  if ((p.match(/\b[A-Z]{4,}\b/g) || []).filter((w) => !known.includes(w) && /^(?:MUST|NEVER|ALWAYS|IMPORTANT|CRITICAL|ONLY|VERY|DON'?T)$/.test(w)).length > 1) add('it shouts', 'write it in normal letters, with the reason');
  const has = numbers(inFigures(known)), secret = hushed(wish).filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(p));
  if (secret.length) add(`it tells what somebody is not to know: ${secret.slice(0, 3).join(', ')}`, 'leave it out altogether, also in “do not mention”: “give no reason” is enough', true);
  // “Seven in the evening” is 19:00; “nine” alone is not 21:00 unless the user is told of it.
  const late = [...p.matchAll(/\b(1[3-9]|2[0-3]):[0-5]\d\b/g)].map((m) => [m[0], Number(m[1]) - 12]).filter(([t, h]) => !known.includes(t) && !assumed.some((a) => a.includes(t)) && !new RegExp(`\\b(?:${h}|${Object.keys(SAID).find((w) => SAID[w] === h)})\\b[^.;,]{0,12}(?:evening|afternoon|night|p\\.?m)`, 'i').test(known));
  if (late.length) add(`it has times that nobody said like that: ${late.map(([t]) => t).join(', ')}`, 'take the hour as it was said, or put your reading of it under "assumed"', true);
  const year = new Date().getFullYear(), ago = /\b(?:years?|recent|new(?:est)?|latest|since)\b/i.test(wish);
  const laws = new Set([...p.matchAll(/\b(?:Act|Law|Code|Regulations?),? \(?((?:19|20)\d\d)\b/g)].map((m) => m[1])); // the name of a law has its year in it
  const said = [...numbers(p)].filter((n) => !has.has(n) && !laws.has(n) && !(ago && Math.abs(Number(n) - year) <= 10) && !(aide === 'suno' && /^19\d0$/.test(n)) && Number(n.replace(/,/g, '')) > 12);
  // A length in words or a shape of a picture is a decision and no invented fact.
  const made = said.filter((n) => !new RegExp(`(?:--\\w+ |\\d:)?${n.replace(/[.]/g, '\\.')}(?:\\s*(?:-|–|to)\\s*\\d+)?\\s*(?::\\d|words?|letters|characters|sentences|lines|minutes?|seconds?|pages?|bpm|px|pixels|mm|fps|points|times|runs|euros? for|%? of the (?:text|answer))|--\\w+ \\d*:?${n}\\b|(?:words?|letters|bpm).{0,12}${n}`, 'i').test(p) && !assumed.some((a) => a.includes(n)));
  if (made.length) add(`it has numbers that nobody gave: ${made.slice(0, 4).join(', ')}`, 'take them out, or put them under "assumed" if they are your decision', true);
  const lost = [...numbers(settled(wish))].filter((n) => !numbers(p).has(n));
  if (lost.length) add(`it leaves out ${lost.slice(0, 4).join(', ')} from the wish`, 'put in every number of the wish', true);
  const quiet = hushed(wish), gone = names(wish).filter((n) => !quiet.includes(n.toLowerCase()) && !p.toLowerCase().includes(n.toLowerCase().replace(/['’]s$|[.]$|(?<=[^s]{3})s$/g, '')) && !Object.values(AIDES).some((a) => a.said.test(n)));
  if (gone.length) add(`it leaves out ${gone.slice(0, 4).join(', ')} from the wish`, 'say it by name', !media);
  if (!media && !AIDES[aide]?.cli && /^(?:\W*\b(?:please|can you|could you)\b\W*)?(?:fix|improve|change|check|summari[sz]e|translate|shorten|rewrite) (?:this|it|that|them)\b(?! (?:text|email|e-mail|code|letter|essay|function|paragraph)\b)[^\n]{0,60}$/i.test(p.trim())) add('it speaks of “this”, which the other side does not see', 'put the text in, or say which file is attached', true);
  const n = words(p) - words(given), small = words(wish) < 14 && !given && !AIDES[aide]?.cli;
  if (small && n > 220 && !media) add(`${n} words for a small wish`, 'cut it to what changes the answer');
  if (n > 480 && !given) add(`${n} words are too long to read over`, 'cut it by half', true);
  if (aide === 'midjourney') {
    if (/\b(?:please|create|generate|make|draw) (?:me )?(?:an?|the) (?:image|picture|photo)|\bI (?:want|need|would)\b/i.test(p)) add('Midjourney gets an instruction', 'only describe the picture');
    if (words(p.replace(/--\w+(?: [\w:.]+)?/g, '')) > 70) add('too many words for Midjourney', 'keep the 10 to 40 that can be seen');
    if (/--(?!ar|stylize|s\b|chaos|c\b|no\b|raw|style|seed|tile|weird|w\b|sref|oref|ow|sw|iw|v\b|niji|quality|q\b|video|motion|loop|end|profile|p\b|exp|hd|draft|fast|relax|turbo|stealth|public|repeat|r\b)\w+/.test(p)) add('it has a parameter that Midjourney does not know', 'only --ar, --stylize, --chaos, --no and --raw', true);
    if (/--\w+[^-]*[a-z]{4,}[^-]*$/i.test(p.replace(/--no [^-]*/g, '').replace(/--(?:style )?raw/g, ''))) add('words come after the parameters', 'put the parameters at the end');
  }
  if (aide === 'suno') {
    const style = /style\W*\n?([^]*?)(?:\n\s*\W*lyrics\b|$)/i.exec(p)?.[1].trim() || '';
    if ((!/\blyrics\b/i.test(p) || !style) && (/\n/.test(p.trim()) || words(p) > 70)) add('Suno needs “Style” and “Lyrics” apart', 'write the two parts', true);
    if (style.length > 1000) add('the style is too long', 'under 200 letters');
    if (/\b(?:in the style of|sounds? like|à la) [A-Z]/.test(p)) add('it names an artist', 'describe the sound; names of artists are refused', true);
  }
  if (aide === 'runway' && /\b(?:no|not|don['’]t|without|never)\b/i.test(p)) add('it says what should not be seen', 'say what is seen instead');
  if (aide === 'runway' && /\b(?:then cut|cut to|next scene|scene 2)\b/i.test(p)) add('more than one scene', 'one shot for each prompt', true);
  if (aide === 'perplexity' && words(p) > 130) add('too long for a search', 'one to three sentences', true);
  if (AIDES[aide]?.cli && !/\b(?:tests?|check|verify|run|build|passes|shows? that|report|confirm)\b/i.test(p)) add('it does not say how to see that it works', 'name the command or what to look at', true);
  if (!media && !small && !AIDES[aide]?.cli && aide !== 'huggingface' && !/\b(?:words?|sentences?|table|list|bullet|paragraphs?|format|json|csv|short|brief|length|lines?|pages?|headings?|code|only|answer|reply|give me|return|start with|structure|slides?|first)\b/i.test(p)) add('it does not say in what form the answer is wanted', 'say what comes first, and how long');
  return out;
}
const grave = (list) => list.filter((f) => f.grave);

const VERB = /^(?:please\s+)?(?:to\s+)?/i;
/** A prompt from the words of the user alone. */
function plain({ wish, aide = 'chatgpt', given = '', known = '' }) {
  const t = sentence(capital(String(wish).trim().replace(VERB, ''))), media = MAKES_MEDIA.has(aide), long = material(given);
  // For a song with words Suno's simple box takes the wish as it is and writes them.
  if (aide === 'suno' && !long.text && /\b(?:song|lyrics|sing|sung|vocals?)\b/i.test(t) && !/\b(?:instrumental|without (?:words|lyrics|singing|vocals))\b/i.test(t)) return t;
  if (aide === 'suno') return `Style\n${t.replace(/\.$/, '')}\n\nLyrics\n${long.text || '[Instrumental]'}`;
  if (media) return [(aide === 'runway' ? t.replace(/^take this (?:photo|picture|image) and make it move, ?/i, '') : t).replace(/^(?:make|create|draw|generate|design)(?: me)? (?:(?:an?|the) )?(?:(?:picture|image|photo|video|clip) (?:of |with )?)?/i, '').replace(/^\w/, (c) => c.toUpperCase()), long.text].filter(Boolean).join('\n');
  const facts = known ? `What you need to know:\n${known}` : '';
  if (aide === 'perplexity') return [t, 'Name the source and its date for each figure.'].join(' ');
  if (AIDES[aide]?.cli) return [t, facts, long.text && `Details:\n${long.text}`, 'Read the notes in this folder first. Make the smallest change that does it, and leave everything else as it is. Run the project’s own tests if there are any. If something is unclear and a wrong guess would do harm, stop and say so. At the end, say in a few sentences what you changed, how you checked it, and what is still open.'].filter(Boolean).join('\n\n');
  const body = long.text ? (aide === 'claude' ? `<text>\n${long.text}\n</text>` : `"""\n${long.text}\n"""`) : '';
  const end = /\?\.?$/.test(t) || /^(?:what|who|when|where|why|how|which|is|are|can|does|do)\b/i.test(t) ? 'Answer first, then the reasons, in short. Say what you are not sure of.' : 'If something decisive is missing, ask me first, at most three questions. Say at the end what you were not sure of.';
  return ['claude', 'gemini'].includes(aide) ? [body, facts, t, end].filter(Boolean).join('\n\n') : [t, facts, body, end].filter(Boolean).join('\n\n');
}

/**
 * Writes one.
 * @param o { wish, aide, kind, given: a text that goes along, known: facts in lines, ask: async (instructions, payload) => JSON or null, was: a prompt to better }
 * @returns { title, prompt, attach, assumed, faults, by: 'model' | 'plain' }
 */
async function write({ wish, aide, kind, given = '', known = '', was = '', ask = null }) {
  const g = MAKES_MEDIA.has(aide) ? { text: '', cut: false } : material(given), about = { wish: `${wish}`, given: `${given}\n${known}\n${was}`, aide };
  const fallback = () => { const prompt = was || plain({ wish, aide, given: g.text, known }); return { title: '', prompt, attach: [], assumed: [], faults: faults(prompt, about), by: 'plain' }; };
  if (!ask) return fallback();
  const instructions = `${BRIEF(aide, kind)}${g.text ? '\nThe material under "text" is put in by a program afterwards: write the mark {TEXT} on a line of its own where it belongs, exactly once, and do not copy it, neither as a whole nor its facts one by one.' : ''}${was ? '\nUnder "before" is a prompt of the user. Better it: keep all that it says and means, and list in "assumed" what you changed, each in a few words.' : ''}`;
  const seen = MAKES_MEDIA.has(aide) && String(given).trim().slice(0, 2000);
  const payload = { wish, ...(seen ? { 'what the user has marked': seen } : {}), ...(known ? { known } : {}), ...(g.text ? { text: g.text.slice(0, 6000) } : {}), ...(was ? { before: was } : {}) };
  let best = null;
  for (let round = 0, wrong = null; round < 2; round++) {
    const r = read(await ask(instructions, wrong ? { ...payload, yours: best.prompt, wrong: wrong.map((f) => `${f.what}: ${f.fix}`) } : payload));
    if (!r) break;
    // Marked off from the request, so that nobody takes the one for the other.
    const framed = aide === 'claude' || aide === 'gemini' ? `<text>\n${g.text}\n</text>` : `"""\n${g.text}\n"""`;
    if (g.text) r.prompt = r.prompt.includes('{TEXT}') ? r.prompt.replace(/(<\w+>|"""|```)?(\s*)\{TEXT\}/, (all, frame, gap) => (frame ? `${frame}${gap}${g.text}` : `${gap}${framed}`)).replace(/\{TEXT\}/g, 'the text above') : aide === 'claude' || aide === 'gemini' ? `<text>\n${g.text}\n</text>\n\n${r.prompt}` : `${r.prompt}\n\n"""\n${g.text}\n"""`;
    r.faults = faults(r.prompt, { ...about, assumed: r.assumed });
    if (!best || grave(r.faults).length < grave(best.faults).length) best = { ...r, by: 'model' };
    wrong = grave(r.faults);
    if (!wrong.length) break;
  }
  // Twice asked and still there: a sentence that only says what is not to be mentioned can go without a loss.
  if (best) for (const w of hushed(wish)) best.prompt = best.prompt.replace(new RegExp(`(?:^|(?<=[.!?\\n])) ?(?=[^.!?\\n]*\\b(?:not|n['’]t|never|without|avoid)\\b)[^.!?\\n]*\\b${w}\\b[^.!?\\n]*[.!?]?`, 'gi'), '').trim();
  if (best) best.faults = faults(best.prompt, { ...about, assumed: best.assumed });
  if (best && g.cut) best.attach = [...best.attach, 'the whole text as a file, as it is too long for the box'];
  return best || fallback();
}

module.exports = { BRIEF, WAYS, AGENT, write, read, plain, faults, grave, material, MOST, GIVEN };
