'use strict';
// What Bob can do with a thing, and what he cannot: for "what can you do with these?", which is answered here without a model,
// and for whoever answers, so that nobody promises a recording or gives up on something he has a way for. Only what is true.

const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a.at(-1)}`);

// `said` names the kind, `ext` its files. `can` has what he does with them, `offer` what he would begin with: a question and the wish behind it.
const KINDS = [
  { key: 'pdf', said: /^pdfs?(?: (?:files?|documents?))?$/, ext: /\.pdf$/i, one: 'a PDF', many: 'PDFs', can: ['sum them up', 'join or split them', 'take out or turn pages', 'turn them into Word or plain text', 'make them smaller'], offer: (n) => (n > 1 ? ['Shall I join them into one?', 'merge these pdfs'] : ['Shall I sum it up?', 'summarise this pdf']) },
  { key: 'raw', said: /^(?:heics?|iphone (?:photos?|pictures?)|webps?)(?: (?:files?|photos?|pictures?|images?))?$/, ext: /\.(?:heic|heif|webp|avif|tiff?|bmp)$/i, one: 'a photo that not every program opens', many: 'photos that not every program opens', can: ['turn them into JPG', 'make them smaller', 'put them into one PDF or into slides', 'name them by date'], offer: () => ['Shall I make JPG copies? The originals stay.', 'convert these pictures to jpg'] },
  { key: 'picture', said: /^(?:photos?|pictures?|images?|pics?|screen ?shots?|jpe?gs?|pngs?)(?: files?)?$/, ext: /\.(?:jpe?g|jfif|png|gif|svg)$/i, one: 'a picture', many: 'pictures', can: ['make them smaller', 'turn them into another format or one PDF', 'put them into slides', 'name them by date'], offer: (n) => (n > 1 ? ['Shall I put them into one PDF?', 'turn these pictures into one pdf'] : ['Shall I make it smaller?', 'make this picture smaller']) },
  { key: 'sheet', said: /^(?:spread ?sheets?|excels?(?: files?| sheets?)?|csvs?(?: files?)?|workbooks?)$/, ext: /\.(?:xlsx|xlsm|xls|csv|tsv)$/i, one: 'a spreadsheet', many: 'spreadsheets', can: ['tell you what is in them', 'join them into one', 'add totals and charts', 'turn them into CSV or PDF'], offer: (n) => (n > 1 ? ['Shall I join them into one?', 'merge these spreadsheets'] : ['Shall I tell you what is in it?', 'summarise this spreadsheet']) },
  { key: 'document', said: /^(?:(?:word )?(?:documents?|docs?)|word files?|letters?|texts?|text files?)$/, ext: /\.(?:docx?|docm|rtf|odt|txt|md)$/i, one: 'a document', many: 'documents', can: ['sum them up', 'correct or shorten them', 'translate them', 'turn them into PDF'], offer: (n) => (n > 1 ? ['Shall I turn them into PDFs?', 'turn these documents into pdfs'] : ['Shall I sum it up?', 'summarise this document']) },
  { key: 'slides', said: /^(?:power ?points?(?: files?)?|presentations?|slides|decks?)$/, ext: /\.(?:pptx?|ppsx?|odp)$/i, one: 'a presentation', many: 'presentations', can: ['sum them up', 'add, change or tidy slides', 'write speaker notes', 'turn them into PDF'], offer: (n) => (n > 1 ? ['Shall I turn them into PDFs?', 'turn these presentations into pdfs'] : ['Shall I sum it up?', 'summarise this presentation']) },
  { key: 'zip', said: /^(?:zips?|zip files?|archives?|rars?)$/, ext: /\.(?:zip|rar|7z|tar|t?gz)$/i, one: 'a zip file', many: 'zip files', can: ['unpack them beside where they are'], offer: () => ['Shall I?', 'unzip this'] },
  { key: 'video', said: /^(?:videos?|clips?|movies?|films?)(?: files?)?$/, ext: /\.(?:mp4|mov|mkv|avi|webm|m4v|wmv)$/i, one: 'a video', many: 'videos', can: ['put subtitles on them', 'cut them together into a film'], offer: (n) => (n > 1 ? ['Shall I make a film out of them?', 'make a film out of these videos'] : ['Shall I add subtitles?', 'add subtitles to this video']) },
];
const FILES = { key: 'file', one: 'a file', many: 'files', can: ['move, copy or rename them', 'zip them', 'sort them into folders', 'put them in the Recycle Bin'], offer: (n) => (n > 1 ? ['Shall I zip them?', 'zip these files'] : null) };

const ASKS = /^(?:(?:hey|ok(?:ay)?|so|and|now|hm+|well|bob|tell me|please)[, ]+)*(?:what (?:can|could|would|do) you (?:do|make|offer|suggest)|what(?:'s| is| are)? (?:there |all )?(?:possible|your options|the options)|what (?:else )?can (?:i|we|one) (?:do|have you do|get you to do)|what are (?:my|our|the) options)(?: for me)? (?:with|about|for) (.{2,50}?)(?: (?:here|for me|then|please|in (?:this|the) folder|(?:that )?i(?:'ve| have) (?:selected|marked|picked)))*[?.! ]*$/i;
const POINTS = /^(?:(?:all (?:of )?|both (?:of )?)?(?:this|that|it|them|these|those))(?: (?:\w+ )?(.{2,30}))?$|^(?:the |my )?(?:selected|marked) (.{2,30})$/i;
const kindNamed = (s) => KINDS.find((k) => k.said.test(s)) || (/^(?:files?|ones?|things?|items?)$/.test(s) ? FILES : null);

/** @returns { points: whether what is selected is meant, kind: the one that was named, or null } | null */
function asksAbout(text) {
  const m = ASKS.exec(String(text).trim().replace(/[‘’]/g, "'"));
  if (!m) return null;
  const said = m[1].toLowerCase().trim(), p = POINTS.exec(said), name = p ? p[1] || p[2] || '' : said.replace(/^(?:my|the|a|an|some) /, '').trim(), kind = name ? kindNamed(name.replace(/^(?:selected|marked|\d+|two|three|four|five) /, '')) : null;
  if (name && !kind) return null; // "with this essay idea" wants a thought, not a list of what the PC can do
  return { points: !!p, kind };
}

/** The kinds among some files, the one with the most of them first. */
function kindsOf(files) {
  const n = new Map();
  for (const f of files) { const k = KINDS.find((x) => x.ext.test(f)) || FILES; n.set(k, (n.get(k) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).map(([kind, count]) => ({ kind, count }));
}
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const single = (s) => s.replace(/\bthem into one\b/, 'it into another').replace(/\bthey are\b/, 'it is').replace(/\bthem\b/g, 'it');

/** @returns { answer, question, request } about these files, or about the kind when there are none */
function whatWith(kind, files = []) {
  if (!files.length) return { answer: `With ${kind.many} I can ${list(kind.can)}. Select some in File Explorer or tell me their name.`, question: '', request: '' };
  const kinds = kindsOf(files), many = files.length > 1, k = kinds.length === 1 ? kinds[0].kind : FILES, word = (n) => WORDS[n] || n;
  const are = kinds.length === 1 ? (many ? `${word(files.length)} ${k.many}` : k.one) : `${word(files.length)} files of different kinds`;
  const can = many ? k.can : k.can.map((c) => single(c.replace(/^join or split/, 'split'))).filter((c) => !/^join /.test(c)), [question, request] = k.offer(files.length) || ['', ''];
  return { answer: `${many ? 'Those are' : 'That is'} ${are}. I can ${list(can)}.`, question, request };
}

// What he has no way for. Told with a wish for it, to whoever answers: he says so in one sentence and names the way there is.
const LIMITS = [
  { key: 'no-recorder', on: /\brecord (?:me|myself|us|my(?!\s+(?:screen|steps|clicks|hours?|time))|this (?:riff|song|sound|idea|talk|call|meeting|conversation|lecture)|(?:a |the |some )?(?:sound|audio|voice|riff|song|demo|memo|podcast|lecture|meeting|call|conversation))\b|\bvoice (?:memo|note|recording)\b/i, text: 'You cannot record sound yourself. Windows can, with its Sound Recorder (`open Sound Recorder`): what plays is stopped first, you say nothing meanwhile, and you save it under the name they gave. If it is not there, say in one sentence that you cannot record' },
  { key: 'no-tone', on: /\b\d{2,5}(?:[.,]\d+)? ?(?:hz|hertz)\b|\b[Gg]ive me an? [A-G](?:[- ]?(?:flat|sharp))?(?=[\s,.!?]|$)|\b(?:tuning|reference|steady) (?:tone|note|pitch)\b/, text: 'You cannot sound a steady tone yourself. Say so in one sentence, with the figure they need (a fifth above is 1.5 times the hertz), and offer to open a tone generator in the browser' },
];
const limitsFor = (text) => LIMITS.filter((l) => l.on.test(String(text)));

module.exports = { asksAbout, kindsOf, whatWith, limitsFor, LIMITS, KINDS, FILES };
