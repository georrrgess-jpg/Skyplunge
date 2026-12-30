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
  chatgpt: 'ChatGPT: goal first, then the facts, then the form of the answer; short headings only when there are several parts. No contradicting rules, it spends its thinking on them. Name the tool when one is needed (“use web search”, “compute it with Python”, “open it in canvas”).',
  gemini: 'Gemini: short and direct. Material first, the request at the very end, after “Based on the text above”. It answers briefly unless told to be thorough. One small example of the form helps it most.',
  copilot: 'Copilot: goal, context, source, expectations, in three or four sentences. Name the file or mail it is to use.',
  perplexity: 'Perplexity: a precise search question of one to three sentences with place, period and the kind of source that counts. No role, no examples: they would be searched for too. Several questions are several searches.',
  notebooklm: 'NotebookLM: it knows only the sources in the notebook. Ask for what stands in them, how they differ and where they are silent, with a citation for each point.',
  midjourney: 'Midjourney: no sentences of instruction. One line of 10 to 40 words: subject and what it does, setting, medium or style, light, colours, mood, framing; then parameters at the end, such as --ar 3:2, only --ar, --stylize, --chaos, --no, --raw. Say what is there, not what is missing, except by --no.',
  runway: 'Runway: one shot, one scene, 2 to 4 sentences: camera and its movement, subject and its action, setting and light, in that order. Movement above all when a picture is given. Nothing negative: it may do just that.',
  suno: 'Suno: two parts under the headings “Style” (genre, tempo, mood, main instruments, kind of voice; under 200 letters; no names of artists) and “Lyrics” with [Verse], [Chorus], [Bridge], [Outro] in brackets and short lines of like length. For music without words: “Lyrics” holds only [Instrumental].',
  elevenlabs: 'ElevenLabs: two parts, “Voice” (age, accent, tone, pace, what it is for) and “Script”: the very words to be spoken, numbers and abbreviations written out, with a few cues in square brackets such as [softly] or [laughs] where they help.',
  ideogram: 'Ideogram: the words in the picture in “quotation marks” near the beginning, few of them, then typeface, layout, picture, colours.',
  v0: 'v0: what the page is for and who uses it, its sections in order with real words in them, what can be pressed and what happens then, the look in a few words, and phone and desktop. One page at a time.',
  cursor: 'Cursor: the outcome, the files by name with @, a pattern in the code to follow, what must stay as it is, and the command that shows that it works.',
  huggingface: 'Hugging Face is searched, not asked: give the task, size, language and licence as search words.',
};
const AGENT = 'This goes to a coding agent that works alone in the project’s folder: say the outcome, where to look, what must stay as it is, how to see that it works (the command for the tests), and what to report at the end. Do not tell it each step, and do not paste code that it can read itself. It cannot ask back: tell it to choose the smallest sensible reading, and to stop and say so when that would be a guess with consequences.';

const BRIEF = (aide, kind) => `You write a prompt that the user will send to ${AIDES[aide]?.name || 'another AI'}. The input has the wish in the user's own words, and what is known. Reply with JSON: {"title": "two to five words", "prompt": "…", "attach": ["what the user should attach or open there, if anything"], "assumed": ["what you decided for the user because it was not said, each in a few words"]}.

What makes it good:
- The first sentence says what is wanted, and what it is for if that is known.
- Everything the other side needs and cannot know: every number, name, date, file and condition from the wish, word for word. It sees neither this conversation nor the screen, so “this” and “it” must be filled in.
- NEVER invent a fact about the user, the product or the topic. What is missing but not decisive: take the usual thing and list it in "assumed". What is missing and decisive: let the prompt ask for it (“Before you start, ask me at most three questions about …”), never a gap such as [your name] for the user to fill in.
- Limits that matter, each once, with numbers where possible (length, readers, budget, versions). The form of the answer: what comes first, length, table or text.
- How the answer shows that it is right: a check it can really do (add it up again, run the tests, name the source and its date, say what it is unsure of). Something different for each task, not a stock phrase.
- An example only when the form is unusual or the user gave one.
- As short as the task allows. A simple question is one to three sentences, without headings. Hard work with much to know may take 150 to 350 words. Every sentence must change the answer; else leave it out.
- No “You are a world-class expert”, no “think step by step”, no praise, no threats, no capital letters for emphasis, no “make it engaging”. Say who the readers are instead.
- In the language of the wish, unless the result is wanted in another. The user can read it over in half a minute.
- No passwords, no keys. <EMAIL>, <PHONE> and the like stand for what the user keeps to themselves: leave them as they are.
${AIDES[aide]?.cli ? AGENT : WAYS[aide] || ''}${kind?.key === 'code' && !AIDES[aide]?.cli ? '\nCode: language and version, what goes in and comes out with one example, the edge cases that matter, and only the changed parts back if there is code already.' : ''}${kind?.key === 'writing' ? '\nWriting: readers, purpose, length in words, tone described by what the text does (not “professional”), what must be in it, and what the user hates in such texts if they said so.' : ''}${kind?.key === 'research' || kind?.key === 'news' ? '\nResearch: the question that is to be decided with it, period and place, which sources count, a link and a date for each figure, where sources disagree, and what could not be found.' : ''}`;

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
  if (gap && !(known.includes(gap[0]))) add(`there is a gap to fill in: ${gap[0]}`, 'decide it, or let the prompt ask for it', true);
  if (/\byou are (?:an? |the )?(?:world|highly|expert|renowned|leading|award|best|top|experienced|professional|senior|seasoned)|\bact as (?:an? )/i.test(p) && !/\bact as\b|\byou are\b/i.test(wish)) add('it praises the other AI into a role', 'leave the role out and say who the result is for');
  if (/\bstep[- ]by[- ]step\b/i.test(p) && /\bthink|\breason/i.test(p) && !/step[- ]by[- ]step/i.test(wish)) add('it says “think step by step”', 'these models do that by themselves; leave it out');
  if (/\b(?:I(?:'|’)?ll tip|\$\d+ tip|my (?:job|life) depends|or else|you will be penali[sz]ed)\b/i.test(p)) add('it threatens or bribes', 'leave it out', true);
  if ((p.match(/\b[A-Z]{4,}\b/g) || []).filter((w) => !known.includes(w) && /^(?:MUST|NEVER|ALWAYS|IMPORTANT|CRITICAL|ONLY|VERY|DON'?T)$/.test(w)).length > 1) add('it shouts', 'write it in normal letters, with the reason');
  const said = [...numbers(p)].filter((n) => !numbers(known).has(n) && Number(n.replace(/,/g, '')) > 12);
  // A length in words or a shape of a picture is a decision and no invented fact.
  const made = said.filter((n) => !new RegExp(`(?:--\\w+ |\\d:)?${n.replace(/[.]/g, '\\.')}(?:\\s*(?:-|–|to)\\s*\\d+)?\\s*(?::\\d|words?|letters|characters|sentences|lines|minutes?|seconds?|pages?|bpm|px|pixels|mm|fps|points|%? of the (?:text|answer))|--\\w+ \\d*:?${n}\\b|(?:words?|letters|bpm).{0,12}${n}`, 'i').test(p) && !assumed.some((a) => a.includes(n)));
  if (made.length) add(`it has numbers that nobody gave: ${made.slice(0, 4).join(', ')}`, 'take them out, or put them under "assumed" if they are your decision', true);
  const lost = [...numbers(wish)].filter((n) => !numbers(p).has(n));
  if (lost.length) add(`it leaves out ${lost.slice(0, 4).join(', ')} from the wish`, 'put in every number of the wish', true);
  const gone = names(wish).filter((n) => !p.toLowerCase().includes(n.toLowerCase().replace(/['’]s$|[.]$/g, '')) && !Object.values(AIDES).some((a) => a.said.test(n)));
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
    if (!/\blyrics\b/i.test(p) || !style) add('Suno needs “Style” and “Lyrics” apart', 'write the two parts', true);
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
  if (aide === 'suno') return `Style\n${t.replace(/\.$/, '')}\n\nLyrics\n${long.text || '[Instrumental]'}`;
  if (media) return [t.replace(/^(?:make|create|draw|generate|design)(?: me)? (?:(?:an?|the) )?(?:(?:picture|image|photo|video|clip) (?:of |with )?)?/i, '').replace(/^\w/, (c) => c.toUpperCase()), long.text].filter(Boolean).join('\n');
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
  const g = material(given), about = { wish: `${wish}`, given: `${given}\n${known}\n${was}`, aide };
  const fallback = () => { const prompt = was || plain({ wish, aide, given: g.text, known }); return { title: '', prompt, attach: [], assumed: [], faults: faults(prompt, about), by: 'plain' }; };
  if (!ask) return fallback();
  const instructions = `${BRIEF(aide, kind)}${g.text ? '\nThe material under "text" is put in by a program afterwards: write the mark {TEXT} on a line of its own where it belongs, exactly once, and do not copy it.' : ''}${was ? '\nUnder "before" is a prompt of the user. Better it: keep all that it says and means, and list in "assumed" what you changed, each in a few words.' : ''}`;
  const payload = { wish, ...(known ? { known } : {}), ...(g.text ? { text: g.text.slice(0, 6000) } : {}), ...(was ? { before: was } : {}) };
  let best = null;
  for (let round = 0, wrong = null; round < 2; round++) {
    const r = read(await ask(instructions, wrong ? { ...payload, yours: best.prompt, wrong: wrong.map((f) => `${f.what}: ${f.fix}`) } : payload));
    if (!r) break;
    if (g.text) r.prompt = r.prompt.includes('{TEXT}') ? r.prompt.replace('{TEXT}', () => g.text).replace(/\{TEXT\}/g, 'the text above') : aide === 'claude' || aide === 'gemini' ? `<text>\n${g.text}\n</text>\n\n${r.prompt}` : `${r.prompt}\n\n"""\n${g.text}\n"""`;
    r.faults = faults(r.prompt, { ...about, assumed: r.assumed });
    if (!best || grave(r.faults).length < grave(best.faults).length) best = { ...r, by: 'model' };
    wrong = grave(r.faults);
    if (!wrong.length) break;
  }
  if (best && g.cut) best.attach = [...best.attach, 'the whole text as a file, as it is too long for the box'];
  return best || fallback();
}

module.exports = { BRIEF, WAYS, AGENT, write, read, plain, faults, grave, material, MOST, GIVEN };
