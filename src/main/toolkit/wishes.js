'use strict';
// What people say when they want something done to files: "combine these PDFs", "make this photo smaller than 2 MB",
// "what is filling up my disk". Only whole sentences count; what goes on with something else is for the model.
const { Opened } = require('../opening');
const { meant } = require('./found');
const { KINDS, ANY, kindOf } = require('./kinds');
const { LETTER } = require('./letters');
const pages = require('./pages');
const { spokenName } = require('../library/spoken-name');

const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|so|um|and|now|please|bob|can you|could you|would you|will you|can we|i want you to|i need you to|i'd like you to|i want to|i need to|i'd like to|help me|let's|go ahead and|just|quickly)[ ,]+)+/i;
const AFTER = /(?:[ ,]+(?:for me|please|bob|thanks|thank you|quickly|right now|real quick))+$/i;
const tidy = (text) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(POLITE, '').replace(AFTER, '').trim();

const PDF = '(?:pdf|pdf file|pdf document)';
const ONE = `(?:(?:a|one|the|1) )?(?:(?:same|single|one|new|big) )*`;
const PAGES = '(?:the )?(?:(?:first|last|odd|even|cover)(?: (?:\\w+|and last))? pages?|(?:first|last|odd|even|cover)(?: numbered)? pages?|\\w+ page|every (?:other|second|odd|even) page|pages? (?:number )?[\\w ,&-]+?)';
const NAME = '(?:,? (?:and )?(?:call|name) it (.+)|,? (?:called|named|as) (?!(?:an? )?(?:pdf|one)\\b)(.+))?';
const re = (s) => new Opened(`^${s}$`, 'i');

const STAMP = [
  [re(`(?:add|put|insert|write|print|give me) (?:the )?page numbers (?:to|on|onto|in|into|at the bottom of|for) (.+)`), (m) => ({ what: m[1] })],
  [re(`number (?:all )?(?:the |all )*pages (?:of|in|on) (.+)`), (m) => ({ what: m[1] })],
  [re(`give (.+?) page numbers`), (m) => ({ what: m[1] })],
  [re(`(?:add|put|place|insert) (?:an? |the )?(?:big )?(?:watermark|stamp) (?:to|on|onto|in|over|across) (.+?) (?:that says|saying|that reads|reading|with(?: the words?)?) "?(.+?)"?`), (m) => ({ what: m[1], across: m[2] })],
  [re(`(?:add|put|place|insert) (?:an? |the )?(?:big )?(?:watermark|stamp) (?:that says|saying|that reads|reading|with(?: the words?)?) "?(.+?)"? (?:to|on|onto|in|over|across) (.+)`), (m) => ({ what: m[2], across: m[1] })],
  [re(`(?:add|put|place|stamp|write|print) (?:an? |the words? )?"?(.+?)"? (?:(?:as a )?(?:watermark|stamp) )?(?:to|on|onto|over|across) (?:(?:every|each|all|all the) pages? of )?(.+?)(?: as (?:an? )?(?:big )?(?:watermark|stamp))?`), (m) => ({ what: m[2], across: m[1].replace(/ (?:watermark|stamp)$/i, ''), bare: !/watermark|stamp|across/i.test(m[0]) })],
  [re(`(?:watermark|stamp) (.+?) (?:with|as)(?: the words?)? "?(.+?)"?`), (m) => ({ what: m[1], across: m[2] })],
];
const GATHER = [
  re(`(?:combine|merge|join|put|bring|gather|turn|make)(?: together)? (.+?)(?: together)? (?:in|into|to|as)(?: to)? ${ONE}(?:excel|xlsx|spread ?sheet|workbook|csv|sheet|table|file)(?: file| sheet| workbook)?${NAME}`),
  re(`(?:combine|merge|join)(?: together)? (.+?)(?: together)?(?: into one)?${NAME}`),
];
const MERGE = [
  re(`(?:put|bring|add|stick|glue|bind|join) (.+?) together(?: (?:in|into|as) ${ONE}(${PDF}|file|document))?${NAME}`),
  re(`(?:combine|merge|join|put|stitch|bind|glue|stick|add|bring|turn|make)(?: together)? (.+?)(?: together)?(?: (?:in|into|to|as)(?: to)? ${ONE}(${PDF}|file|document))(?: together)?${NAME}`),
  re(`(?:combine|merge|join|stitch|bind)(?: together)? (.+?)(?: together)?${NAME}`),
  re(`(?:make|create|build) ${ONE}${PDF} (?:out of|from|of|with) (.+?)${NAME}`),
];
const APART = '(?:into |in |to )?';
const SPLIT = re(`(?:split|break|cut|separate|divide)(?: up| apart)? (.+?)(?: (?:up|apart))?(?: (${APART}(?:(?:single|separate|individual|its|one|different) )+(?:pages?|files?|pdfs?|documents?)|(?:after |at )?every (?:(?:\\w+) )?pages?|into pages|${APART}(?:\\w+) (?:equal )?(?:parts|pieces|files|pdfs|halves)|in(?:to)? (?:half|halves|two|three|four|five|six|seven|eight|nine|ten|\\d{1,3})|(?:at|before|after|from) pages? [\\w ,&-]+|page by page))?`);
const SAVE_AS = `(?: (?:in|into|to|as)(?: to)? (?:an? |its |their )?(?:new |own |separate |single |one )*(?:pdf|file|document)(?: file| document)?)?`;
const KEEP = [
  re(`(?:extract|pull|get|grab|save|export|copy|take|give me|make a pdf (?:of|from|with))(?: out)? (?:just |only )?(${PAGES})(?: out)? (?:of|from|in) (.+?)${SAVE_AS}`),
  re(`(?:only )?keep (?:just |only )?(${PAGES}) (?:of|from|in) (.+)`),
  re(`pull (${PAGES}) out of (.+?)${SAVE_AS}`),
];
const DROP = [
  re(`(?:delete|remove|drop|cut|take out|cut out|get rid of|throw out|leave out)(?: out)? (${PAGES})(?: out)? (?:of|from|in|out of) (.+)`),
  re(`take (${PAGES}) (?:out of|off) (.+)`),
];
const WAY = '(left|right|clockwise|(?:counter|anti)[ -]?clockwise|upside down|around|to the left|to the right|(?:by )?(?:90|180|270)(?: degrees?)?(?: (?:to the )?(?:left|right|clockwise|(?:counter|anti)[ -]?clockwise))?|(?:the )?right way up|sideways)';
const TURN = [re(`(?:rotate|turn|flip|spin) (?:(${PAGES}) (?:of|in|from) )?(.+?)(?: ${WAY})?`)];
const ORDER = [
  [re(`(?:reverse|flip|invert|turn around) (?:the )?(?:order of )?(?:the |all )*pages (?:of|in) (.+)`), (m) => ({ what: m[1], spec: 'reverse' })],
  [re(`(?:reverse|flip) (.+?)(?:'s)? page order`), (m) => ({ what: m[1], spec: 'reverse' })],
  [re(`swap pages? (\\w+) (?:and|with) (?:page )?(\\w+) (?:of|in) (.+)`), (m) => ({ what: m[3], swap: [m[1], m[2]].map(pages.read) })],
  [re(`(?:move|put|bring|take) (${PAGES}) (?:of|in|from) (.+?) (to the (?:front|start|beginning|top|end|back|bottom)|first|last|(?:right )?(?:before|after|behind|in front of) page \\w+|to (?:position|place|page) \\w+)`), (m) => ({ what: m[2], move: [pages.read(m[1]), place(m[3])] })],
  [re(`(?:move|put|bring) (${PAGES}) (to the (?:front|start|beginning|top|end|back|bottom)|(?:right )?(?:before|after|behind|in front of) page \\w+) (?:of|in) (.+)`), (m) => ({ what: m[3], move: [pages.read(m[1]), place(m[2])] })],
  [re(`(?:put|sort|arrange|reorder|re-order|rearrange) (?:the )?pages (?:of|in) (.+?) (?:in(?:to)? (?:the )?order|to|as|like)(?: pages?)?:? ([\\w ,&-]+)`), (m) => ({ what: m[1], spec: pages.read(m[2]) })],
];
function place(s) {
  const t = s.toLowerCase(), n = pages.read(t.replace(/^.*?(?:page|position|place) /, ''));
  if (/front$|start|beginning|top|^first/.test(t) && !/front of/.test(t)) return 'start';
  if (/end|back|bottom|^last/.test(t)) return 'end';
  return n ? `${/before|front of/.test(t) ? 'before' : /after|behind/.test(t) ? 'after' : 'to'} ${n}`.replace(/^to /, 'at ') : null;
}

const SIZE = '(?:about |around )?(\\d+(?:[.,]\\d+)?) ?(kb|kilobytes?|k|mb|megabytes?|megs?|m)';
const UNDER = `(?:to |so (?:that )?it(?:'s| is) |until it(?:'s| is) )?(?:be )?(?:less than|smaller than|under|below|at most|no more than|max(?:imum)?(?: of)?|down to|to) ${SIZE}`;
const MAILED = '(?:so (?:that )?(?:(?:i|we) can (?:e?-?mail|send|upload|attach)(?: (?:it|them))?|(?:it|they) can be (?:e?-?mailed|sent|uploaded|attached)|(?:it|they) (?:will |can |would )?(?:fits?|goes?|go)(?: (?:in|into|through))?(?: an?)?(?: e-?mail)?)|for (?:an )?(?:e-?mail(?:ing)?|the web|sending|upload(?:ing)?))';
const SMALLER = [
  re(`(?:compress|shrink|reduce|squeeze|minify|optimi[sz]e)(?: down)? (?:(?:the )?(?:file )?size of )?(.+?)(?:'s (?:file )?size)?(?: (?:${UNDER}|a (?:bit|little|lot)|as (?:much|small) as (?:possible|you can)|${MAILED}))?`),
  re(`(?:make|get|bring) (.+?) (?:(?:a (?:bit|little|lot) |much )?(?:smaller|lighter)(?: in (?:file )?size)?(?: ${MAILED})?|${UNDER}|small enough (?:to|for) (?:e-?mail|send|upload)(?:ing)?)`),
];
const RESIZE = [
  re(`(?:resize|scale|shrink|make|set|reduce|enlarge|change)(?: down)? (?:the size of )?(.+?)(?: (?:down|up))? (?:to |be |at )?(?:(\\d{2,5}) ?(?:px|pixels?)?(?: (wide|tall|high|in width|in height))?|(\\d{2,5}) ?(?:x|by|×|\\*) ?(\\d{2,5})(?: ?(?:px|pixels?))?|(\\d{1,3}) ?(?:%|percent)(?: of (?:its|their|the) (?:original |current )?size)?|(half|a quarter|a third|twice|double)(?: (?:of )?(?:its|their|the) (?:original |current )?size| (?:the )?size| as (?:big|large|small))?)`),
];
const HALF = { half: 0.5, 'a quarter': 0.25, 'a third': 1 / 3, twice: 2, double: 2 };
const TARGET = '(?:(?:an? |individual |separate |single )*)(jpe?gs?|pngs?|webps?|pictures?|images?|photos?|pdfs?|excel|xlsx|spreadsheets?|csvs?|texts?|txt|text files?|plain text)(?: (?:files?|formats?|sheets?|spreadsheets?|pictures?|images?|documents?|tables?))?';
const CONVERT = [
  re(`(?:convert|turn|change|transform|export|save|make|re-?save) (.+?)(?: (?:from [\\w.]+))? (?:in ?to|to|as|into the format) ${TARGET}`),
  re(`(?:make|create) (?:an? )?(?:separate )?(pictures?|images?|pngs?|jpe?gs?)(?: files?)? (?:out of|from|of) (?:(?:each|every|all) (?:the )?pages? (?:of|in) )?(.+)`),
];
const DOCX = '(?:an? )?(?:new |editable |real )*(?:(?:microsoft )?word(?: (?:document|file|doc|format|version))?|docx(?: file)?)';
const TOWORD = [
  re(`(?:convert|turn|change|transform|export|save|make|re-?save) (.+?) (?:in ?to|to|as) ${DOCX}`),
  re(`(?:make|create|give me|get me)(?: me)? ${DOCX} (?:out of|from|of) (.+)`),
];
const STRAIGHT = [re('(?:straighten|deskew|de-skew)(?: out| up)? (.+)'), re('(?:turn|make|lay|put|get) (.+?) straight(?: again)?')];
const SEARCHABLE = [
  re('make (?:the )?(?:text|words|writing) (?:in|on|of) (.+?) (?:searchable|findable|selectable|copyable)'),
  re('make (.+?) (?:searchable|findable|selectable)'),
  re('(?:add|put) (?:a |the )?(?:text layer|searchable text|ocr text) (?:to|into|in|behind|on) (.+)'),
];
const GET = '(?:get|extract|pull|take|grab|save|export|copy|put|convert|read|rip|scrape)(?: out)?(?: me)?';
const TEXT = re(`${GET} (?:all (?:of )?)?(?:the |its )?(?:text|words|contents?)(?: out)? (?:of|from|in|out of) (.+?) (?:in ?to|to|as|in)(?: to)? (?:an? )?(?:new |plain |separate )*(?:text ?(?:file|document)?|txt(?: file)?|notepad(?: file)?|\\.txt(?: file)?)`);
const TABLE = re(`${GET} (?:all (?:of )?)?(?:the |its |any )*(?:tables?|table data|data|rows|numbers|figures|transactions)(?: out)? (?:of|from|in|out of) (.+?)(?: (?:in ?to|to|as|in)(?: to)? (?:an? |my )?(?:new )?(excel|xlsx|spreadsheet|csv|sheet|workbook)(?: (?:file|sheet|spreadsheet|document|workbook))?)?`);
const PAGE_PIC = re(`(?:convert|turn|change|save|export|extract|get|make|put)(?: out)? (${PAGES}) (?:of|from|in) (.+?) (?:in ?to|to|as)(?: to)? (?:an? |separate |individual |single )*(pngs?|jpe?gs?|webps?|pictures?|images?|photos?)(?: files?)?`);
const APPEND = [
  [re('(?:add|append|attach|insert|put|stick) (.+?) (?:to|at|onto|on)(?: the)? (?:very )?(end|back|bottom|start|front|beginning|top) of (.+)'), (m) => (/end|back|bottom/i.test(m[2]) ? [m[3], m[1]] : [m[1], m[3]])],
  [re('(?:append|attach|add) (.+?) (?:on)?to (.+)'), (m) => [m[2], m[1]]],
  [re('(?:insert|put|add) (.+?) (before|after|behind|in front of) (.+)'), (m) => (/before|front/i.test(m[2]) ? [m[1], m[3]] : [m[3], m[1]])],
];
const ABOUT = [
  re('how many pages (?:does|do|has|have|are in|are there in|is in) (.+?)(?: have| got)?'),
  re('how (?:big|large|heavy) (?:is|are) (.+)'),
  re('what(?:\'s| is) the (?:file )?size of (.+)'),
];
const ZIP = [
  re(`(?:zip|compress|pack|archive)(?: up| together)? (.+?)(?: (?:up|together))?(?: (?:in ?to|to|as|in)(?: to)? (?:an? |one |a single )?(?:zip|archive|zip ?file|zipped folder|zip folder|compressed folder))?${NAME}`),
  re(`(?:make|create) (?:an? )?(?:zip|zip ?file|archive|zipped folder) (?:out of|from|of|with) (.+?)${NAME}`),
  re(`put (.+?) (?:in ?to|in) (?:an? |one |a single )?(?:zip|zip ?file|zipped folder)${NAME}`),
];
const UNZIP = re('(?:unzip|unpack|decompress|un-zip|open up|extract)( everything (?:from|in)| all (?:of )?(?:the )?files (?:from|in))? (.+?)(?: here)?');

const HERE = '(?:(?:(?:in|on|from|across|inside|within) )?(?:(?:my |the |this )?(?<at>desktop|documents|downloads?|pictures|photos|music|videos|onedrive|(?:computer|pc|laptop|disk|drive|hard ?drive|folder)|here|[\\w &-]{2,40}? folder)(?: folder)?))';
const THINGS = '(?<thing>files?|photos?|pictures?|images?|documents?|pdfs?|songs?|music|videos?|downloads?)';
const TWINS = [
  re(`(?:find and |look for and )?(?:delete|remove|get rid of|clean up|clear out)(?: all| any| of| the| my)* (?:duplicate|double|identical|duplicated)s?(?: ${THINGS})?(?: ${HERE})?`),
  re(`(?:find|show(?: me)?|look for|search for|check for|list|are there|do i have|have i got|scan for)(?: me)? (?:all |any |the |my |of )*(?:duplicate|double|identical|duplicated)s?(?: ${THINGS})?(?: ${HERE})?`),
  re(`(?:which|what) ${THINGS} (?:do i have|are|have i got)(?: (?:in there|there))? (?:twice|double|duplicates?|more than once|several times)(?: ${HERE})?`),
  re(`(?:do i have|are there) ${THINGS} (?:twice|more than once)(?: ${HERE})?`),
];
const MESS = '(?<at>desktop|documents|downloads?|pictures|photos|music|videos|onedrive|[\\w &-]{2,40}? folder|folder)(?: folder| files)?', BY = '(?: (?:by|for each|according to) (?:their |the |file )*(?<by>kinds?|types?|extensions?|dates?|months?))';
const TIDY = [
  re(`(?:tidy(?: up)?|organi[sz]e|sort(?: out)?|clean up|declutter)(?: up)? (?:(?:all )?(?:of )?(?:the )?(?:files|things|stuff|everything|mess|clutter) (?:in|on|from) )?(?:my |the |this )?(?:messy )?${MESS}(?: (?<into>into|in)(?: different| separate)? (?:sub ?)?folders)?${BY}?`),
  re(`(?:put|move|sort) (?:all )?(?:the |my )?(?:files|things|stuff|everything) (?:in|on|from) (?:my |the |this )?${MESS} (?<into>into|in)(?: different| separate)? (?:sub ?)?folders${BY}?`),
];
const ROOM = [
  re('(?:free up|make|clear up)(?: some| more)* (?:disk |storage )?(?:space|room) on (?:my |the )?(?:c drive|disk|hard ?(?:drive|disk)|drive|pc|computer|laptop)|free up(?: some| more)* (?:disk |storage )space'),
  re('(?:which|what) (?:files|folders|files and folders) (?:are taking(?: up)?|take(?: up)?|use(?: up)?|are using(?: up)?) (?:the most|so much|all the|all my|most of my|most of the) (?:disk |storage )?(?:space|room)(?: on (?:my |the )?(?:disk|drive|pc|computer|c drive|laptop|hard drive))?'),
  re("(?:what(?:'s| is)|tell me what(?:'s| is)|show me what(?:'s| is)|find out what(?:'s| is)|find what(?:'s| is)) (?:filling(?: up)?|taking(?: up)?|using(?: up)?|eating(?: up)?|hogging|clogging(?: up)?|on|in|taking all the)(?: (?:all|most|so much)(?: of)?)? ?(?:the |my |of )*(?:space |room |storage )?(?:on |in |of )?(?:my |the )?(?:c drive|c:|hard ?(?:drive|disk)|disk|drive|storage|space|ssd|disk space|storage space|pc|computer|laptop)?(?: up| space)?(?: on (?:my |the )?(?:disk|drive|pc|computer|c drive|laptop|hard drive))?"),
  re("why is (?:my |the )?(?:c drive|disk|hard ?(?:drive|disk)|drive|storage|pc|computer|laptop) (?:so |almost |nearly )?full"),
  re("(?:where (?:did|has|does) (?:all )?my (?:disk |storage |free )?space (?:go|gone)|what can i (?:delete|remove|get rid of|clean up) to (?:free up|make|get|save) (?:some |more )?(?:disk |storage )?(?:space|room))"),
  re(`(?:find|show(?: me)?|list|what(?:'s| is| are)|which are|look for)(?: me)? (?:the |my |all |any )*(?:\\d+ )?(?:biggest|largest|big|large|huge|heaviest) (?:folders?|files and folders|things|${THINGS})(?: ${HERE})?(?: (?:and folders))?`),
  re(`(?:which|what) (?:are the |of my )?(?:folders?|files?) (?:are|is) (?:the )?(?:biggest|largest|heaviest)(?: ${HERE})?`),
  re(`(?:how (?:big|large) is|how much (?:space|room) (?:does|do|is)) (?:my |the |this |that )?(?<at>desktop|documents|downloads?|pictures|photos|music|videos|onedrive|[\\w &-]{2,40}? folder|folder)(?: folder)?(?: (?:take up|take|use|using|taking(?: up)?|need))?`),
];

const FILES = '(?:file ?names?|names? of(?: all)? (?:the |these |those |my )?(?:\\w+ )?files|names?)';
const RENAME = [
  [re('(?:rename|re-name) (.+?) (?:to|as|into) (.+)'), (m) => ({ what: m[1], to: pattern(m[2]) })],
  [re('(?:rename|re-name) (.+?) (?:by|with|after|using) (?:the |their )?(?:date|day|dates|date taken|day they were taken)(?: (?:they were )?taken)?'), (m) => ({ what: m[1], to: '{date} {nn}' })],
  [re('(?:number|enumerate) (these .+?|those .+?|the selected .+?|.+? in (?:my |the |this ).+?)'), (m) => ({ what: m[1], to: '{nn} {name}' })],
  [re('(?:add|put) (?:the )?(?:date|day)(?: (?:they were )?taken)? (?:to|in|into|in front of|before|at the (?:start|beginning|front) of) (?:the )?(?:names? of )?(.+?)(?:\'s? names?| (?:file ?)?names)?'), (m) => ({ what: m[1], to: '{date} {name}' })],
  [re('(?:add|put|insert) "?(.+?)"? (?:(?:to|at|in) (?:the )?(front|beginning|start|end|back) of|(in front of|before|after|behind)) (?:the )?(?:names? of )?(.+?)(?:\'s? names?| names)?'), (m) => ({ what: m[4].replace(/ ?file$/, (x) => (/^(?:these|those) file$/i.test(m[4]) ? ' files' : x)), to: /end|back|after|behind/i.test(m[2] || m[3]) ? `{name} ${m[1]}` : `${m[1]} {name}` })],
  [re('(?:replace|change|swap) "?(.+?)"? (?:with|to|for|by) "?(.+?)"? in (?:all )?(?:the )?(?:(?:file ?)?names? of )(.+)'), (m) => ({ what: m[3], to: `{name/${m[1]}/${m[2]}}` })],
  [re('(?:remove|delete|drop|take|strip) "?(.+?)"? (?:out of|from) (?:all )?(?:the )?(?:(?:file ?)?names? of )(.+)'), (m) => ({ what: m[2], to: `{name/${m[1]}/}` })],
];
/** "Holiday 1, 2, 3" to a pattern for many files. */
function pattern(said) {
  const s = said.replace(/^["']|["']$/g, '').trim();
  if (/^(?:(?:all|only) )?(?:(?:lower|upper|title|sentence|camel|snake)[ -]?case(?: letters)?|capitals|(?:capital|small|big) letters|something .+|what they (?:are|show)|their (?:date|content|title)s?)$/i.test(s)) return null; // no name, but how the names shall be
  if (/\{\w/.test(s)) return s;
  const counted = /^(.*?)[ _-]*(?:0*1(?:, ?| )0*2(?:(?:, ?| )0*3)?(?:,? (?:and so on|etc\.?|and so forth))?|(?:and|with) (?:a |the )?(?:number|numbers|counter)|\d*(?: ?(?:to|through|-) ?\d+))$/i.exec(s);
  const bare = (counted ? counted[1] : s).replace(/[,\s]+$/, '').trim();
  return bare ? `${bare} {n}` : '{n}';
}

const bytes = (n, unit) => Math.round(Number(n.replace(',', '.')) * (/^k/i.test(unit) ? 1024 : 1024 * 1024));
const isPdf = (w, s) => w?.kind === 'pdf' || (w?.names || []).some((n) => /\.pdf$|\bpdf\b/i.test(n)) || /\bpdfs?\b/i.test(s);
const files = (w) => w && (w.pointed ? !!w.kind : w.names ? w.named || w.sure : true);
/** Whether these words can only be about files. */
const sure = (w, kind) => (!w ? null : files(w) ? { ...w, ...(w.kind || !kind ? {} : { kind, ext: KINDS[kind].ext }) } : null);
const PAPER = /\.(?:pdf|png|jpe?g|jfif|webp|heic|heif|bmp|tiff?|avif|gif)$/i, PAGED = new RegExp(`${PAPER.source}|${LETTER.source}`, 'i'); // what can become pages, by itself and through Office
const EXT = (w) => (w?.names || []).map((n) => /\.(\w{2,5})$/.exec(n)?.[1]).find(Boolean)?.toLowerCase() || '';
/** Of which kind the files are, as far as the words tell. */
const kindIn = (w) => (w.kind && w.kind !== 'file' ? w.kind : EXT(w) ? kindOf(EXT(w))?.kind || '' : '');
const called = (...names) => names.find(Boolean)?.replace(/^["']|["']$/g, '').replace(/\.(?:pdf|zip)$/i, '').trim();

/**
 * @param made the kind of what was made just now, '' for nothing: "it" and "them" can be that
 * @param folder whether File Explorer is in front, so that "these" are files. `what.loose` says that this was only guessed
 * @returns { do, what, ... } or null
 */
function understand(text, { made = '', folder = false } = {}) {
  const s = tidy(text);
  if (s.length < 4 || s.length > 260 || /[;\n]|(?<!^(?:find|look for)) and (?:then |also )?(?:send|e-?mail|open|print|upload|move|copy|delete|rename|put|show|attach|share|save|tell)\b|, (?:then|and then)\b/i.test(s)) return null;
  const run = (list) => { for (const r of list) { const m = r.exec(s); if (m) return m; } return null; };
  /** "It" alone is only a file when there has just been one, or in a window of files. */
  const which = (said, kind = '') => {
    const x = meant(said, kind);
    if (!x?.pointed || /[a-z]{3,}/i.test(said.replace(/\b(?:it|this|that|them|these|those|both|all|of)\b/gi, ''))) return x;
    if (x.it && made) return { ...x, kind: made, ext: KINDS[made].ext };
    if (folder) return kind ? { ...x, loose: true } : { ...x, kind: 'file', ext: KINDS.file.ext, loose: true };
    return x.it || !kind || !/\bpdfs?\b/i.test(s) ? null : x;
  };
  let m, w;

  // --- the whole PC ---
  if ((m = run(TWINS)) && !/\b(?:rows?|lines?|words?|cells?|contacts?|emails?|entries|numbers|values)\b/i.test(s)) {
    const { thing = 'files', at = '' } = m.groups || {};
    if (/^(?:are there|do i have|find|show|check|look|list|search|which|what|have|scan|delete|remove|get rid|clean|clear)/i.test(s) && (/\bfiles?\b/i.test(s) || at || /photo|picture|image|document|pdf|song|music|video|download/i.test(s) || /^(?:find|look for|check for|search for|scan for|show)(?: me)?(?: all| any| the| my)* (?:duplicate|double)s?$/i.test(s))) return { do: 'twins', in: spot(at || (/^downloads?$/i.test(thing) ? 'downloads' : '')), only: /^(?:files?|downloads?)$/i.test(thing) ? '' : thing.toLowerCase().replace(/s$/, '') };
  }
  if ((m = run(TIDY))) {
    const { at, by = '', into } = m.groups, date = /date|month/i.test(by);
    if (!/mail|inbox|spam|bookmark|favou?rites/i.test(at) && !(date && !into && /^sort/i.test(s))) return { do: 'tidy', in: spot(at), by: date ? 'month' : by ? 'kind' : '' }; // "sort it by date" is said of the list in the window
  }
  if ((m = ROOM.at(-1).exec(s))) return { do: 'room', in: spot(m.groups.at) };
  if ((m = run(ROOM.slice(0, -1))) && /disk|drive|space|storage|room|full|ssd|biggest|largest|\bbig\b|large|huge|heaviest/i.test(s) && !/^what(?:'s| is) (?:on|in) /i.test(s)) return { do: 'room', in: spot(m.groups?.at) };

  // --- several tables to one ---
  if ((m = run(GATHER))) {
    w = which(m[1]);
    if (w && ['csv', 'sheet'].includes(kindIn(w)) && (w.many || w.all || (w.latest && w.n > 1)) && !/\bpdfs?\b/i.test(s) && (/^(?:combine|merge|join|gather)/i.test(s) || /\b(?:one|single|same)\b/i.test(s))) return { do: 'gather', what: { ...w, ext: KINDS.sheet.ext }, name: called(m[2], m[3]) };
  }

  // --- what there is to know, and one to another ---
  if ((m = run(ABOUT)) && !/\b(?:folder|desktop|downloads?|documents|disk|drive)$/i.test(m[1])) {
    const page = /^how many/i.test(s);
    w = sure(which(m[1], page ? 'pdf' : ''));
    if (w && (page ? isPdf(w, m[1]) && /pdf/i.test(m[1]) || (w.it && made === 'pdf') : w.kind || w.sure)) return { do: 'about', what: w };
  }
  for (const [r, get] of APPEND) {
    if (!(m = r.exec(s))) continue;
    const both = get(m).map((x) => sure(which(x, /\bpdf/i.test(x) ? 'pdf' : ''))), pdf = both.filter((x) => x && isPdf(x, '')).length;
    if (both.every((x) => x && ['pdf', 'picture', 'office'].includes(kindIn(x))) && pdf) return { do: 'merge', name: '', what: { both } };
  }
  if ((m = PAGE_PIC.exec(s))) {
    const spec = pages.read(m[1]), to = target(m[3]);
    w = sure(which(m[2], 'pdf'), 'pdf');
    if (spec && w && isPdf(w, s)) return { do: 'topics', to: to === 'picture' ? 'png' : to, spec, what: w };
  }

  // --- what goes on inside a PDF, see ../pdf ---
  if (/^work on this pdf$/i.test(s)) return { do: 'edit', what: meant('this pdf', 'pdf') }; // the button on a PDF that was dropped; other words for it go to ../pdf/voice.js
  for (const [act, list] of [['toword', TOWORD], ['straighten', STRAIGHT], ['searchable', SEARCHABLE]]) {
    if (!(m = run(list))) continue;
    const scan = act !== 'toword' && /\bscan(?:s|ned)?\b/i.test(m[1]); // a scan is a picture to most, and mostly it lies in a PDF
    w = sure(which(scan ? m[1].replace(/\bscans?\b(?! ?\w*\.)/i, (x) => (/s$/i.test(x) ? 'pdfs' : 'pdf')) : m[1], 'pdf'), 'pdf');
    if (w && (scan || isPdf(w, m[1]) || (w.it && made === 'pdf')) && !/\b(?:picture|photo|image)\b/i.test(m[1])) return { do: act, what: { ...w, kind: 'pdf', ext: KINDS.pdf.ext } };
  }

  // --- pages of a PDF ---
  for (const [r, get] of STAMP) {
    if (!(m = r.exec(s))) continue;
    const { what, across = '', bare } = get(m);
    w = sure(which(what, 'pdf'), 'pdf');
    if (!w || bare || across.length > 60 || /^(?:watermark|stamp|it|that|this)$/i.test(across) || !(/\bpdfs?\b/i.test(s) || (w.it && made === 'pdf'))) continue; // in Word it is for Word
    return { do: 'stamp', ...(across ? { across: /^[a-z ]{1,20}$/.test(across) || /^[A-Z][a-z]+$/.test(across) ? across.toUpperCase() : across } : {}), what: w };
  }
  for (const [r, get] of ORDER) {
    if (!(m = r.exec(s))) continue;
    const g = get(m);
    w = sure(which(g.what, 'pdf'), 'pdf');
    if (w && isPdf(w, s) && (g.spec || (g.swap || g.move)?.every(Boolean))) return { ...g, do: 'order', what: w };
  }
  if ((m = run(DROP))) {
    const spec = pages.read(m[1]);
    w = which(m[2], 'pdf');
    if (spec && w && isPdf(w, s) && (w.pointed || w.named || w.latest)) return { do: 'drop', spec, what: w };
  }
  if ((m = run(KEEP)) && !TEXT.test(s) && !TABLE.test(s)) {
    const spec = pages.read(m[1]);
    w = which(m[2], 'pdf');
    if (spec && spec !== 'all' && w && (/\bpdfs?\b/i.test(s) || w.it || w.loose) && (!w.names || w.named)) return { do: 'keep', spec, what: w };
  }
  if ((m = SPLIT.exec(s)) && (made === 'pdf' || folder || /\bpdfs?\b/i.test(s))) {
    w = which(m[1], 'pdf');
    const how = pages.figures(m[2] || ''), at = /^(at|before|after|from) pages? (.+)$/.exec(how), n = Number(/\b(\d+)\b/.exec(how)?.[1] || 0), spec = at && pages.read(at[2]);
    if (w && (w.kind === 'pdf') && (!w.names || w.named) && (!at || spec)) {
      if (at) return { do: 'split', at: at[1] === 'after' ? spec.split(',').map((x) => (/^\d+$/.test(x) ? String(Number(x) + 1) : x)).join(',') : spec, what: w };
      return { do: 'split', ...(/every/.test(how) ? { every: n || 1 } : /half|halves/.test(how) || (/part|piece|files|pdfs/.test(how) && n) ? { into: /half|halves/.test(how) ? 2 : n } : /^in(?:to)? \d+$/.test(how) && n > 1 ? { into: n } : { every: 1 }), what: w };
    }
  }

  // --- words and tables out of a PDF ---
  if ((m = TEXT.exec(s))) {
    w = sure(which(m[1], /\b(?:picture|photo|image|screenshot|scan)/i.test(m[1]) ? '' : 'pdf'), 'pdf');
    if (w) return { do: 'text', what: w };
  }
  if ((m = TABLE.exec(s)) && (m[2] || /\btables?\b/i.test(s)) && (/\bpdfs?\b/i.test(s) || made)) {
    w = sure(which(m[1], 'pdf'), 'pdf');
    if (w && ['pdf', ''].includes(kindIn(w))) return { do: 'tables', to: /csv/i.test(m[2] || '') ? 'csv' : 'xlsx', what: w };
  }

  // --- zips ---
  if ((m = UNZIP.exec(s))) {
    const spot = m[1] && /^(?:my |the )?(downloads?|desktop|documents)(?: folder)?$/i.exec(m[2]);
    w = spot ? { all: true, folder: spot[1].toLowerCase().replace(/^download$/, 'downloads'), kind: 'zip' } : which(m[2], 'zip');
    if (w && (/^(?:unzip|un-zip)/i.test(s) || kindIn(w) === 'zip' && /zip|rar|7z|archive|compressed/i.test(s)) && !(w.names && w.names.some((n) => /\s(?:to|into|on)\s/i.test(n)))) return { do: 'unzip', what: { ...w, kind: 'zip', ext: KINDS.zip.ext } };
  }
  if ((m = run(ZIP)) && /^(?:this|that|these|those|the|my|the selected)(?: .{2,60}?)? folders?$/i.test(m[1]) && /\bzip|archive|zipped|^compress/i.test(s)) {
    const [, name, more] = /^(?:this|that|these|those|the selected|the|my)(?: (.+?))? folder(s?)$/i.exec(m[1]);
    if (!name || !/^th(?:is|at|ese|ose) /i.test(m[1])) return { do: 'zip', what: { dir: true, many: !!more, name: name ? spot(name) : '' }, name: called(m[2], m[3]) };
  }
  // "My documents" is that folder, whatever is selected somewhere.
  if ((m = run(ZIP)) && /\bzip|archive|zipped/i.test(s)) {
    const own = /^(?:all (?:of )?)?my (documents|downloads|pictures|photos|videos|music)$/i.exec(m[1]);
    if (own) return { do: 'zip', what: { dir: true, many: false, name: spot(own[1]) }, name: called(m[2], m[3]) };
  }
  if ((m = run(ZIP)) && /\bzip|archive|zipped/i.test(s)) {
    w = sure(which(m[1]));
    if (w && kindIn(w) !== 'zip') return { do: 'zip', what: w, name: called(m[2], m[3]) };
  }

  // --- names ---
  for (const [r, get] of RENAME) {
    if (!(m = r.exec(s))) continue;
    const g = get(m);
    if (!g.to) return null;
    w = sure(which(g.what));
    if (w && w.pointed && !w.many && w.kind && /^rename (?:this|that)/i.test(s)) {
      const to = spokenName(m[2] || '');
      return to.name && to.name.length <= 80 ? { do: 'rename', to: to.name, ...(to.off.length && { off: to.off }), what: { ...w, loose: true } } : null;
    }
    if (w && (w.pointed ? w.many && (w.kind || made) : w.all || (w.latest && w.n > 1))) return { do: 'rename', to: g.to, what: w };
  }

  // --- other formats ---
  if ((m = CONVERT[0].exec(s)) || (m = CONVERT[1].exec(s))) {
    const flip = !CONVERT[0].test(s), to = target(flip ? m[1] : m[2]);
    w = which(flip ? m[2] : m[1]);
    const kind = w && kindIn(w), ok = w && files(w);
    if (ok && to) {
      const single = /\b(?:one|single|same) (?:pdf|file|document)\b/i.test(s);
      if (to === 'pdf' && kind === 'picture') return { do: single || w.many || w.all || w.latest ? 'merge' : 'topdf', what: w };
      if (to === 'pdf' && ['office', 'sheet'].includes(kind)) return { do: single && (w.many || w.all) ? 'merge' : 'topdf', what: kind === 'sheet' && !w.names ? { ...w, ext: /\.xls[xm]?$/i } : w };
      if (to === 'pdf' && w.latest && !kind) return { do: 'topdf', what: { ...w, ext: PAGED } };
      if (to === 'pdf' && w.pointed && w.kind === 'file') return { do: single && w.many ? 'merge' : 'topdf', together: w.many, what: { ...w, loose: true, ext: PAGED } };
      if (['jpg', 'png', 'webp', 'picture'].includes(to) && kind === 'pdf') return { do: 'topics', to: to === 'picture' ? 'png' : to, what: w };
      if (['jpg', 'png', 'webp'].includes(to) && (kind === 'picture' || (w.pointed && ['', 'file'].includes(kind)))) return { do: 'convert', to, what: w };
      if (to === 'xlsx' && kind === 'pdf') return { do: 'tables', to, what: w };
      if (to === 'csv' && kind === 'pdf') return { do: 'tables', to, what: w };
      if (to === 'txt' && ['pdf', 'picture'].includes(kind)) return { do: 'text', what: w };
      if (to === 'xlsx' && ['csv', 'sheet'].includes(kind)) return { do: 'sheet', to, what: { ...w, ext: /\.(?:csv|tsv)$/i, kind: 'csv' } };
      if (to === 'csv' && ['sheet', 'csv'].includes(kind)) return { do: 'sheet', to, what: { ...w, ext: /\.xls[xm]$/i } };
    }
  }

  // --- smaller ---
  if ((m = run(RESIZE))) {
    w = which(m[1], '');
    const [, , side, way, a, b, percent, part] = m, unit = /\b(?:px|pixels?|wide|tall|high|width|height|resize|scale|%|percent|half|quarter|third|twice|double)\b|\d{2} ?(?:x|×|by) ?\d{2}/i.test(s);
    if (w && unit && files(w) && ['picture', '', 'file'].includes(kindIn(w)) && (kindIn(w) === 'picture' || w.pointed) && !new RegExp(SIZE, 'i').test(s)) {
      const k = part ? HALF[part.toLowerCase()] : percent ? Number(percent) / 100 : 0;
      if (k > 0 || side || a) return { do: 'resize', ...(k ? { scale: k } : a ? { width: Number(a), height: Number(b) } : /tall|high|height/i.test(way || '') ? { height: Number(side) } : /wide|width/i.test(way || '') ? { width: Number(side) } : { most: Number(side) }), what: { ...w, kind: 'picture', ext: kindIn(w) === 'picture' ? w.ext : KINDS.picture.ext } };
    }
  }
  if ((m = run(SMALLER))) {
    w = which(m[1]);
    const size = new RegExp(SIZE, 'i').exec(s.slice(s.toLowerCase().indexOf(m[1].toLowerCase()) + m[1].length));
    if (w && files(w) && !(w.names && !w.named && !w.sure) && ['pdf', 'picture', '', 'file'].includes(kindIn(w)) && (kindIn(w) !== 'file' || /^(?:compress|shrink|reduce)/i.test(s) || size)) return { do: 'smaller', under: size ? bytes(size[1], size[2]) : /mail|send|attach/i.test(s) ? 20 << 20 : 0, what: w };
  }

  // --- turning, last, as "turn" begins many a wish ---
  if ((m = run(TURN)) && (m[3] || /^rotate/i.test(s))) {
    w = which(m[2]);
    const spec = m[1] ? pages.read(m[1]) : '', kind = w && kindIn(w);
    if (w && files(w) && (['pdf', 'picture'].includes(kind) || w.loose || (w.pointed && kind === '' && /^rotate/i.test(s))) && (!m[1] || spec)) return { do: 'turn', by: angle(m[3]), ...(spec ? { spec } : {}), what: w };
  }
  if ((m = run(MERGE))) {
    const [, said, ...more] = m;
    w = which(said);
    const about = /\bpdfs?\b/i.test(s), kind = w && kindIn(w);
    if (w && (w.many || w.all || w.plural || w.latest || (about && w.names)) && (about || (/^(?:merge|combine|join)/i.test(s) && w.pointed && w.kind === 'file')) && ['pdf', 'picture', '', ...(about ? ['office', 'sheet'] : [])].includes(kind)) {
      const both = !kind ? { ext: about ? PAGED : PAPER, kind: w.kind === 'file' ? 'file' : 'pdf', ...(about ? {} : { loose: true }) } : {}; // two letters may be meant to become one letter
      return { do: 'merge', what: { ...w, ...both }, name: called(...more.filter((x) => x && !re(`(?:${PDF}|file|document)`).test(x))) };
    }
  }
  return null;
}

function target(said) {
  const t = said.toLowerCase();
  return /^jpe?g/.test(t) ? 'jpg' : /^png/.test(t) ? 'png' : /^webp/.test(t) ? 'webp' : /^(?:pictures?|images?|photos?)/.test(t) ? 'picture' : /^pdf/.test(t) ? 'pdf' : /^(?:excel|xlsx|spread)/.test(t) ? 'xlsx' : /^csv/.test(t) ? 'csv' : /^(?:text|txt|plain)/.test(t) ? 'txt' : '';
}
function angle(said = '') {
  const t = said.toLowerCase(), n = Number(/\d+/.exec(t)?.[0] || 0), left = /left|counter|anti/.test(t);
  if (/upside|around|right way/.test(t)) return 180;
  return ((left ? -1 : 1) * (n || 90) + 360) % 360;
}
/** A folder, or '' for all of the user's own ones. */
function spot(said = '') {
  const t = (said || '').toLowerCase().trim();
  if (!t || /^(?:computer|pc|laptop|disk|drive|hard ?drive)$/.test(t)) return '';
  return t === 'here' || t === 'folder' ? 'here' : t.replace(/^download$/, 'downloads').replace(/^photos$/, 'pictures').replace(/ folder$/, '');
}

module.exports = { understand, pattern, tidy };
