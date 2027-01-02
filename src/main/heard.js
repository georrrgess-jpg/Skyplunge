'use strict';
// What the transcriber wrote, and what was said. Words that sound alike are put right ("open crumb" is Chrome,
// "set a dinner for 15 minutes" a timer), but only in a sentence that makes no sense here as it stands and does with
// the other word: there has to be both, the sound and the sense. What was understood already is never touched, and
// what nobody understands goes on as it came. And lines that transcribers make up when nobody speaks are caught.
const { norm, sound } = require('./names');
const { syllables } = require('./ear');
const { tidy } = require('./language');

// --- how alike two words sound ---------------------------------------------------------------
// What one sound is taken for another costs. Everything else costs 1 between consonants, and nothing goes from a vowel to a consonant.
const NEAR = [['pb', 0.3], ['td', 0.3], ['kg', 0.3], ['fv', 0.3], ['sS', 0.35], ['SC', 0.35], ['Cj', 0.3], ['sC', 0.5], ['jS', 0.5], ['Tt', 0.35], ['Td', 0.35], ['Tf', 0.3], ['Tv', 0.4], ['Ts', 0.45], ['mn', 0.35], ['lr', 0.5], ['wr', 0.5], ['lw', 0.5], ['sf', 0.5], ['hf', 0.5], ['kt', 0.6], ['kp', 0.55], ['tp', 0.55], ['bd', 0.55], ['gd', 0.55], ['nl', 0.6], ['jt', 0.55], ['jg', 0.6], ['hp', 0.6], ['hs', 0.7], ['bg', 0.6], ['bv', 0.5], ['wv', 0.5], ['EY', 0.35], ['EA', 0.35], ['AO', 0.35], ['AU', 0.3], ['OU', 0.3], ['EU', 0.45], ['OY', 0.45], ['AY', 0.4], ['EO', 0.45], ['UY', 0.45], ['JE', 0.3]];
const COST = new Map(NEAR.flatMap(([p, c]) => [[p, c], [p[1] + p[0], c]]));
const VOWEL = /[AEIOUY]/;
const swap = (a, b) => (a === b ? 0 : COST.get(a + b) ?? (VOWEL.test(a) !== VOWEL.test(b) ? 1.4 : VOWEL.test(a) ? 0.5 : 1));
// An h, a vowel, or a t or s at the end of a word is easily missed or made up.
const lone = (c, end) => (c === 'h' ? 0.3 : VOWEL.test(c) ? 0.5 : end && /[tskm]/.test(c) ? 0.45 : /[lrwT]/.test(c) ? 0.6 : 0.8);

// Hundreds of names are compared for every sentence, so all of that is worked out once.
const ALL = 'AEIOUYbCdfghjJklmnprSstTvw0123456789+#', N = ALL.length + 1, MOST_LONG = 40;
const SWAP = Float32Array.from({ length: N * N }, (_, i) => swap(ALL[(i / N) | 0] || '?', ALL[i % N] || '!'));
const LONE = [false, true].map((end) => Float32Array.from({ length: N }, (_, i) => lone(ALL[i] || '?', end)));
const codes = new Map();
const code = (s) => {
  let c = codes.get(s);
  if (!c) {
    if (codes.size > 6000) codes.clear();
    codes.set(s, (c = Uint8Array.from([...s].slice(0, MOST_LONG), (x) => (ALL.indexOf(x) + N) % N)));
  }
  return c;
};
let [last, now] = [new Float32Array(MOST_LONG + 1), new Float32Array(MOST_LONG + 1)];

/** 0 to 1, for two sounds as sound() writes them; 0 when it is less than `least` */
function near(x, y, least = 0) {
  const a = code(x), b = code(y), n = a.length, m = b.length, longest = Math.max(n, m), most = longest * (1 - least) + 1e-6;
  if (!longest) return 0;
  last[0] = 0;
  for (let j = 1; j <= m; j++) last[j] = last[j - 1] + LONE[j === m ? 1 : 0][b[j - 1]];
  for (let i = 1; i <= n; i++) {
    const row = a[i - 1] * N, gone = LONE[i === n ? 1 : 0][a[i - 1]];
    let min = (now[0] = last[0] + gone);
    for (let j = 1; j <= m; j++) {
      const c = b[j - 1], v = Math.min(last[j - 1] + SWAP[row + c], last[j] + gone, now[j - 1] + LONE[j === m ? 1 : 0][c]);
      now[j] = v;
      if (v < min) min = v;
    }
    if (min > most) return 0;
    [last, now] = [now, last];
  }
  const score = Math.max(0, 1 - last[m] / longest);
  return score < least ? 0 : score;
}

const LETTER = { a: 'ay', b: 'bee', c: 'see', d: 'dee', e: 'ee', f: 'ef', g: 'jee', h: 'aych', i: 'eye', j: 'jay', k: 'kay', l: 'el', m: 'em', n: 'en', o: 'oh', p: 'pee', q: 'kew', r: 'ar', s: 'ess', t: 'tee', u: 'yew', v: 'vee', w: 'double yew', x: 'eks', y: 'why', z: 'zee' };
// How it is said, where that is not how it is written.
const SAID = { gmail: 'jeemail', ebay: 'eebay', onedrive: 'wundrive', onenote: 'wunnote', one: 'wun', won: 'wun', wifi: 'wyefye', pc: 'peesee', 'vs code': 'veeesscode', xbox: 'eksbox', chatgpt: 'chatjeepeetee', youtube: 'yewtube', you: 'yew', yew: 'yew', two: 'too', excel: 'eksel', to: 'too', eye: 'eye', why: 'wye', wife: 'wyfe', fight: 'fyte', thyme: 'time', chrome: 'krome', edge: 'ej', mould: 'mold', doubt: 'dowt', word: 'werd', work: 'werk', world: 'werld', ward: 'ward', debt: 'det', tab: 'tab', watt: 'wat', what: 'wat', whats: 'wats', "what's": 'wats', watts: 'wats', id: 'id', crumb: 'crum', comb: 'come', move: 'moov', ios: 'eyeohess' };
const sounds = new Map();
/** The sound of one word or several, kept for next time. */
function heard(text) {
  let s = sounds.get(text);
  if (s === undefined) {
    if (sounds.size > 6000) sounds.clear();
    const t = norm(text.replace(/['’]/g, ''));
    const words = t.split(' ').map((w) => (Object.hasOwn(SAID, w) ? SAID[w] : /^[a-z]$/.test(w) ? LETTER[w] : w.length < 5 && !/[aeiouy0-9]/.test(w) ? [...w].map((c) => LETTER[c] || c).join('') : w));
    sounds.set(text, (s = sound(Object.hasOwn(SAID, t) ? SAID[t] : words.join('').replace(/mb$/, 'm'))));
  }
  return s;
}
/** How alike these sound, 0 to 1. */
const alike = (a, b, least = 0) => near(heard(a), heard(b), least);

// --- the words that orders are made of -----------------------------------------------------------
const WORDS = ('open close launch start stop switch go show hide minimize maximize snap scroll zoom print save copy paste select undo redo refresh reload play pause skip mute unmute lock set turn take read add remind cancel search next previous ' +
  'tab window page file document text screen screenshot desktop computer pc bluetooth wifi settings display brightness volume sound music song dark light mode incognito ' +
  'left right top bottom up down back forward in out on off all here for to me my it time timer stopwatch minutes seconds hours alarm list shopping calendar weather today tomorrow mail mails email checklist note notes manager code when night times percent three five six seven eight nine ten').split(' ');
// What an order or a question for him begins with. Talk that begins in another way is left alone, whatever it sounds like.
const BEGINS = new Set(('open close launch start stop switch go show hide minimize minimise maximize maximise snap scroll zoom print save copy paste select undo redo refresh reload play pause skip mute unmute lock set turn take read add remind cancel search next previous put move quit shut exit ' +
  'reopen google find remember make create delete raise lower increase decrease new full what what\'s who who\'s when where how do is which tell bring get give jump my run boot fire pull last press tick mark check wake dim use look let volume brightness bookmark resume restore convert translate').split(' '));
// Small words are taken for one another, and say nothing by themselves.
const SMALL = { four: 'for', fore: 'for', two: 'to', too: 'to', '2': 'to', '4': 'for', of: 'off', app: 'up', op: 'up', inn: 'in', id: 'it' };
// Real words that are written for the ones he waits for, as they sound alike or nearly: tried first, and only where the sentence makes no sense.
const TAKEN = {
  tab: 'cab tub tap top tad tabs tabby stab dab tablet', word: 'world ward work were words weird', excel: 'axle excels accel exile axel', chrome: 'crumb crow comb crumbs crown chrom krone', edge: 'age hedge adage', teams: 'teens themes team deems teems', zoom: 'zoo soon doom boom room zooms',
  slack: 'slag slacks slap flack black', paint: 'pain pant pants faint point', outlook: 'outlooks outlet', notion: 'motion lotion nation ocean', figma: 'sigma stigma enigma', telegram: 'telegraph', canva: 'canvas canvass', calendar: 'colander calendars calender', settings: 'sittings sitting setting sending seating',
  window: 'widow windy winter windows windowed wind', page: 'paid pace pitch paged pays', left: 'lift laugh lifted', right: 'write rite wright rights', bottom: 'button bottoms', down: 'town done clown dawn', up: 'app op', off: 'of', scroll: 'school stroll scrawl scold', close: 'clothes cloths closed chose', volume: 'volumes', brightness: 'brightens', screenshot: 'screenshots',
  mute: 'moot newt new note', pause: 'paws pose pores pours', music: 'museum musics', song: 'son sung thong songs zone', next: 'necks nest', previous: 'previews', skip: 'skipped ship', timer: 'dinner timed tamer timber', set: 'said sat sit sad', minutes: 'minuets minuet minute\'s', alarm: 'along alone', remind: 'rewind remained reminding remind\'s reminder mind', add: 'at ad had', list: 'lift least lest', weather: 'whether wetter feather', time: 'dime thyme tim climb', "what's": 'watts whats was', what: 'watt watts',
  copy: 'coffee copied copies', paste: 'paced taste haste past pasted based', text: 'decks tex texts', all: 'hall awl oil ball', select: 'elect selected', undo: 'undue undid', save: 'safe shave saved wave', file: 'vile while fire five', document: 'dock documents', refresh: 'refreshed', back: 'bag pack bad', lock: 'look luck locked', computer: 'commuter computers', out: 'doubt oat', in: 'inn', print: 'prince sprint', light: 'like lite', mode: 'mood mold moat road mould', mail: 'male may meal', mails: 'males meals', manager: 'manger', stopwatch: 'stopwatches', checklist: 'checklists', shopping: 'chopping', wifi: 'wife', display: 'displays',
};
const PROGRAMS = new Set('word excel chrome edge teams zoom slack paint outlook notion figma telegram canva'.split(' ')); // only as what is to be opened
const FIRSTS = new Set('add set close remind copy paste select undo save refresh lock print scroll mute pause skip next previous what what\'s'.split(' ')); // only at the beginning
const NEEDS = { timer: /^(?!.*\b(?:after|before|until|till|during|by|at|for|since) (?:the |our |my )?dinner\b).*\b(?:minutes?|seconds?|hours?|minuets?|cancel|stop|pause|how|start|show)\b/i, // "set a dinner for 15 people" is none, and "pause it until after dinner" is the meal
  weather: /^(?!.*\bwhether (?!(?:in|at|for|on|like|is|will|going|today|tomorrow|tonight|this|next|now|right|outside|there|here|forecast|report|app|please|bob)\b)\w)/i }; // "look up whether campfires are allowed" says something about campfires
const FOR = new Map();
for (const [to, list] of Object.entries(TAKEN)) for (const w of list.split(' ')) if (w) FOR.set(w, [...(FOR.get(w) || []), to]);
// Several words for one thing, wherever they come. `slot`: only as the whole of what is to be opened.
const TOGETHER = [
  [/\bscre(?:en|am|ech|w)s? ?(?:chart|charts|shocks?|shark|chat|shorts|jot|shots?|shut|shop|shout)\b/i, 'screenshot'], [/\b(?:the )screenshots?$/i, 'a screenshot', /^take\b/i], [/\bdes(?:k|t|ks) ?(?:stop|tops?|dub)\b/i, 'desktop'],
  [/\b(?:to|too|two|2)[ -](?:do|due|dew|duo) (?:lift|least|lest|lists|lisp)\b/i, 'to do list'], [/\b(?:to|too|two|2)[ -](?:due|dew|duo) list\b/i, 'to do list'], [/\b(?:why|wye|wi|y|wife) ?-?(?:fight|fie|fire|fy|phi|five|i|eye|high)\b/i, 'wifi'],
  [/\bin ?-?cog ?-?(?:neat|need|knee|nito|neato|meet) ?(?:oh|toe|o|to)?\b/i, 'incognito'], [/\b(?:vole|vol|fall|full|valley|bowl) ?(?:you|yum|you me|um|yume|human)\b/i, 'volume'], [/\b(?:time|tie|dime|tiny) ?(?:her|er|mer|more|ma)\b/i, 'timer'],
  [/\b(?:bright|brite) ?(?:nest|ness|mess|nice)\b/i, 'brightness'], [/\b(?:stop|stock|top|start) ?(?:wash|watch|which|botch)\b/i, 'stopwatch'], [/\bzoom in (?:on|in|an)$/i, 'zoom in'], [/\bzoom (?:doubt|oat|out of|ow|ought)$/i, 'zoom out'], [/\b(?:blew|blue|blow) ?(?:tooth|two|too|to|truth|to the)\b/i, 'Bluetooth'],
  [/\b(?:for|four) ?(?:tea|tee|t)\b/i, 'forty', /\b(?:volume|brightness|zoom|to)\b/i], [/\b(?:a|eight|8) ?(?:tea|tee|t|tee s)\b/i, 'eighty', /\b(?:volume|brightness|zoom)\b/i], [/\b(?:six|sick) ?(?:tea|tee|tease)\b/i, 'sixty', /\b(?:volume|brightness|zoom)\b/i], [/\b(?:fifth|if|fifty) ?(?:tea|tee)\b/i, 'fifty', /\b(?:volume|brightness|zoom)\b/i],
  [/\b(?:you|u|yew|new|your) ?-?(?:too|tube|two|2|tooth|tubes|tub)$/i, 'YouTube', /^(?:open|go to|launch|switch to|start) \S+ ?-?\S+$/i], [/\b(?:how it|how to|out|about|al) look$/i, 'Outlook', /^(?:open|launch|switch to|start|close) /i], [/\b(?:cal|car|call|cow) (?:q ?)?(?:later|collate her|lator)\b/i, 'Calculator', /^(?:open|launch|start|close|show) /i],
  [/\b(?:dog|dock|duck|doc) ?-?(?:you|u|humans?|yu|a) ?(?:mints?|ments?|men(?:ts)?)?$/i, 'Documents', /^(?:open|show|go to) /i],
];
// Words that people use every day. One of them is hardly ever a name that was misheard.
const EVERYDAY = new Set(('a about above across after again against ago all almost alone along already also always am an and animal another answer any anyone anything are area arm around art as ask asked at aunt away baby back bad bag ball band bank bar base bath bathroom be beach bean bear beat beautiful became because become bed bedroom been beer before began begin beginning behind being believe bell below best better between big bike bill bird birthday bit black blood blue board boat body bone book border bored boss both bottle bought bowl box boy brain branch bread break breakfast bridge bring broke brother brought brown budget build building bus business busy but butter button buy by cake call called came can car card care carry case cat catch cause cell chair chance change chapter chart cheap check cheese chest chicken child children choice church circle city class clean clear client climb clock close clothes cloud club coach coat code coffee cold college colour color column come comes comment common company concert contact contacts contract cook cookie cool corner cost could count country couple course cousin cover cow cream crop cross cry cup customer cut dad daily dance dark data date daughter day days dead deal dear death decide deep delete desk detail did die difference different dinner dirty do doctor does dog doing dollar done door double doubt down dozen draft draw drawer dream dress drink drive driver drop dry due during each ear early earth east easy eat edge effect egg eggs eight either elbow else email empty end engine enough error errors essay even evening event ever every everyone everything exam example excuse exercise expensive explain eye eyes face fact fall family far farm fast fat father fault favourite favorite fear feel feeling feet fell felt few field fight figure fill final find fine finger finish fire first fish five fix flat flight floor flower flowers fly follow font food foot for form forest forget fork forward found four free fresh friday friend friends from front fruit full fun funny future game garage garden gas gate gave get gift girl give glad glass go god going gold gone good got great green grey ground group grow guess guest guy had hair half hall hand happen happy hard has hat hate have he head hear heard heart heat heavy hello help her here high hill him his history hold holiday home homework honest hope horse hospital hot hotel hour hours house how hundred hungry husband i ice idea if ill image important in inside interview into invoice is island it item its jacket job join joke july june just keep kept key keys kid kids kill kind king kiss kitchen knee knew knife know lady lake land language large last late later laugh law lay lead learn least leave left leg lesson let letter library lid lie life lift light like line link lion lip little live living logo long look lose lost lot loud love low luck lunch machine made magic main make man many map march mark market married matter may maybe me meal mean meat medicine meet meeting member men menu mess message met middle might mile milk million mind mine minute minutes mirror miss mistake mix mom moment monday money month moon moons more morning most mother mouth move movie much mum music must my name near neck need never new news next nice night nine no nobody noise none north nose not note notes nothing now number numbers nurse of off offer office often oh oil ok okay old on once one only open or orange order original other ought our out outside oven over own pack page pages paid pain paint pair paper parent parents park part party pass past path pay payday peace pen pencil people pepper perfect perhaps person phone photo piano pick picture pictures piece pin pink pizza place plan planet plane plant plate play please pocket point police pool poor possible post pot pound power present press pretty price print prize problem program project promise proud pull purple push put question queen quick quiet quite rain raining ran rather read ready real really reason red release remember rent report rest result rice rich ride right ring river road rock roll roof room round row rule run sad safe said salad sale salt same sand sat saturday saw say school science sea search season seat second seconds secret see seem seen sell send sent serious set seven several shake shall shape share she sheet ship shirt shoe shoes shop short should shoulder shout show shower shut sick side sign silver simple since sing sister sit six size skin sky sleep slide slow small smart smell smile snow so soap sock soft some somebody someone something son song soon sorry sort sound soup south space speak special spell spend spoon sport spring square stairs stand star stars start state station stay step still stock stone stood stop store storm story street strong student stuff study such sugar suit sum summer sun sunday support sure sweet swim table take talk tall taste tax taxi tea teach teacher team tell ten test text than thank thanks that the their them then there these they thing things think third this those thought three through throw thursday ticket tie till time tired title to today together told tomorrow tonight too took tooth top total touch toward town toy train travel tree trip trouble true trust try tuesday turn twelve twenty twice two type under understand until up upstairs us use used usual vegetable version very video view village visit voice wait wake walk wall want war warm was wash watch water way we wear weather wedding wednesday week weekend weight well went were west wet what when where which while white who whole whose why wide wife wild will win wind window wine winter wish with without woman wood word words work world worried worry worse would write wrong year yellow yes yesterday yet you young your zero').split(' '));
for (const w of WORDS) EVERYDAY.add(w);
// Small words that hold a sentence together. "Look up whether campfires are allowed" was searched for as "weather campfires".
for (const w of 'whether although though unless despite except beyond among within towards however therefore neither whom whichever whatever whenever wherever somewhere anywhere nowhere everywhere everybody themselves himself herself yourself ourselves cannot instead otherwise allowed seldom usually probably actually certain'.split(' ')) EVERYDAY.add(w);
// What people did, where it does not end in -ed. "The last sentence I wrote" was changed into the one I read, as "read" is an order.
for (const w of 'arose ate eaten awoke bent bet bound bitten blew blown bred brought built burnt burst bought caught chose chosen clung came crept dealt dug drew drawn dreamt drank drunk drove driven fed felt fought fled flew flown forbade forgot forgotten forgave froze frozen gave given ground grew grown hung heard hid hidden held hurt kept knelt knew known laid led leant learnt left lent lost made meant met mowed paid proved rode ridden rang rung rose risen ran said saw seen sought sold sent sewn shook shaken shone shot showed shown shrank sang sung sank sunk sat slept slid spoke spoken sped spelt spent spilt spun spat split spoilt spread sprang stood stole stolen stuck stung struck swore sworn swept swam swum swung took taken taught tore torn told thought threw thrown understood undid woke woken wore worn wove won wound wrote written withdrew upset overheard overdid mistook misread rewrote rewritten redrew rebuilt resold resent repaid'.split(' ')) EVERYDAY.add(w);
/** Also "cheapest", "waited" and "parties". */
const isDaily = (w) => {
  if (EVERYDAY.has(w)) return true;
  const m = /^(.{2,}?)(?:['’]s|s|es|ed|ing|er|ers|est|ly|y|ness|ies|ied)$/.exec(w);
  return !!m && [m[1], `${m[1]}e`, `${m[1]}y`, m[1].replace(/(.)\1$/, '$1')].some((x) => x.length > 2 && EVERYDAY.has(x));
};
// What can be opened, closed or started that is no program.
const THINGS = new Set('door doors eyes eye mouth mind book books box bottle menu link links file files folder folders image images picture pictures photo photos video videos document documents page pages site website tab tabs window windows letter letters mail mails email emails message messages note notes list lists game games meeting call chat car engine project projects shop store bar gate map maps report reports invoice invoices budget sheet table chart form card cards first last next previous second third one ones it this that them these those here there up down work school music song songs recording session account order orders attachment attachments work movie show line case discussion debate fire business company conversation bank wine beer present presents letter curtains blinds drawer drawers fridge oven tap water computer laptop phone screen something anything nothing everything'.split(' '));
const SLOT = /^(?:open(?: up)?|launch|start(?: up)?|run|load|close|quit|exit|minimi[sz]e|maximi[sz]e|switch to|go to|show me|fire up|bring up|pull up)(?: the| my| up)*$/i;
const LEAST = 0.76; // sounds less alike than this: something else
const SURE = 0.9; // for what can't be taken back
const TIES = 0.045; // two that are as likely as that are asked about
const TRIED = 8; // sentences that are looked at at most, as each of them takes a moment
const SPAN = 3; // words that may have been one

/** The words of a sentence with where they stand. */
const cut = (text) => [...text.matchAll(/[\p{L}\p{N}'’+#&]+/gu)].map((m) => ({ w: m[0], at: m.index, end: m.index + m[0].length }));
const like = (was, to) => (/^\p{Lu}/u.test(was) && /^\p{Ll}/u.test(to) ? to[0].toUpperCase() + to.slice(1) : to);

/** Where it begins after "um, could you please". */
const startOf = (text) => Math.max(0, text.toLowerCase().indexOf((tidy(text) || text).toLowerCase()));
const ready = (list) => list.map(({ name, proper = false }) => ({ name, proper, id: norm(name), s: heard(name) })).filter((x) => x.s.length > 1);
let own = null, firsts = null, theirs = { of: null, list: [], ids: new Set() };
/** @returns readings of a sentence with one thing in it heard differently, best first: { text, score, from, to } */
function guesses(text, names, pairs = {}) {
  const words = cut(text), out = [];
  for (const [re, to, only] of TOGETHER) {
    const m = (!only || only.test(tidy(text).trim())) && re.exec(text.replace(/[\s.!?]+$/, ''));
    if (m && norm(m[0]) !== norm(to)) out.push({ from: m[0], to: like(m[0], to), at: m.index, end: m.index + m[0].length, score: 0.92 });
  }
  // "The window's": an s that is none, or no apostrophe.
  const s1 = /['’]s(?=[\s.!?]*$)/.exec(text);
  if (s1) for (const to of ['', 's']) out.push({ from: s1[0], to, at: s1.index, end: s1.index + 2, score: to ? 0.9 : 0.91 });
  own ||= ready(WORDS.map((name) => ({ name })));
  firsts ||= ready([...BEGINS].map((name) => ({ name })));
  const first = startOf(text);
  if (theirs.of !== names) theirs = { of: names, list: ready(names), ids: new Set(names.map((x) => norm(x.name))) };
  const lists = [own, theirs.list];
  for (let i = 0; i < words.length; i++) {
    for (let n = 1; n <= SPAN && i + n <= words.length; n++) {
      const from = text.slice(words[i].at, words[i + n - 1].end), bare = norm(from), s = heard(from), place = { from, at: words[i].at, end: words[i + n - 1].end };
      if (n > 1 && /[.!?]/.test(from)) break;
      if (Object.hasOwn(pairs, bare)) out.push({ ...place, to: pairs[bare], score: 1.1, proper: true }); // they have said so themselves
      if (n === 1 && Object.hasOwn(SMALL, bare)) out.push({ ...place, to: SMALL[bare], score: 0.93 });
      if (s.length < 2) continue;
      if (theirs.ids.has(bare)) continue; // that is somebody's name already
      const parts = words.slice(i, i + n).map((x) => x.w.toLowerCase()), daily = parts.every(isDaily), some = parts.some((w) => EVERYDAY.has(w));
      // The whole of what is to be opened, and nothing that one opens: then even an everyday word may have been a program.
      const slot = i > 0 && SLOT.test(tidy(text.slice(0, words[i].at)).trim()) && (i + n === words.length || /^\s*(?:and|app|browser|windows?|program|on|for|please)\b/i.test(text.slice(words[i + n - 1].end))) && !parts.some((w) => THINGS.has(w)) && !/^go to/i.test(tidy(text));
      if (n === 1) for (const to of FOR.get(from.toLowerCase().replace(/’/g, "'")) || []) if (PROGRAMS.has(to) ? slot : NEEDS[to] ? NEEDS[to].test(text) : !FIRSTS.has(to) || !tidy(text.slice(0, words[i].at))) out.push({ ...place, to: like(from, to), score: 0.91 });
      // Nothing begins like that: "Opener Edge", "Tern the sound off". But "we're five people, not four" does, and is no "lower five people".
      if (n === 1 && !/^(?:i|we|you|they|he|she|it|that|there)['’](?:m|re|ve|ll|d)$/i.test(from) && words[i].at === first && !BEGINS.has(bare)) for (const { name, s: t } of firsts) {
        const score = Math.abs(t.length - s.length) < 4 && near(s, t, EVERYDAY.has(bare) ? 0.9 : t.length < 4 ? 0.84 : LEAST);
        if (score) out.push({ ...place, to: like(from, name), score });
      }
      if (/\p{Ll}\p{Lu}/u.test(from) && !parts.some((w) => /'/.test(w))) continue; // "TeamViewer": whoever writes that knows the name
      for (const list of lists) for (const { name, proper, id, s: t } of list) {
        if (Math.abs(t.length - s.length) > 3 || (t.length < 4 && !proper && n > 2) || id === bare || (n > 1 && parts.includes(id)) || (!slot && norm(from.replace(/['’]s$/, '')) === id)) continue;
        // "Google says" is not Google News: what they have in common already does not count.
        if (n > 1 && id.startsWith(`${parts[0].replace(/['’]s$/, '')} `) && (parts.slice(1).every((w) => EVERYDAY.has(w)) || near(heard(parts.slice(1).join(' ')), heard(id.slice(parts[0].length + 1)), 0.7) === 0)) continue;
        if (n === 1 && /['’]s$/.test(from) && id.startsWith(`${norm(from.replace(/['’]s$/, ''))} `)) continue; // "Google's price"
        const least = slot && proper ? (n > 2 && some ? 0.93 : daily ? 0.8 : LEAST) : daily ? (n > 1 && t.length > 3 ? 0.93 : 2) : some && n > 1 ? 0.88 : t.length < 4 ? 0.84 : proper ? LEAST : 0.8;
        if (least > 1) continue;
        const score = near(s, t, least);
        if (score) out.push({ ...place, to: proper ? name : like(from, name), score: Math.min(score, 1) - (n - 1) * 0.005, proper });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
const put = (text, g) => text.slice(0, g.at) + g.to + text.slice(g.end);

// The local plan can already have found an app by sound, while the Windows
// navigator still sees the transcription. Pass on that same name only for a
// single open command, without displacing an existing skill or an exact name.
function heardDestination(text, plan, skill) {
  const match = /^((?:open(?: up)?|go to|bring up|show(?: me)?) (?:(?:the|my) )?)([\p{L} -]{3,48})([.!?]*)$/iu.exec(text);
  if (!match) return null;
  const { complete, steps } = plan(text);
  if (!complete || steps.length !== 1 || steps[0].kind !== 'open') return null;
  const [, start, from, end] = match, to = steps[0].app?.name;
  if (!to || !from.includes(' ') || !to.includes(' ') || !/^[\p{L} -]{3,48}$/u.test(to) || norm(from) === norm(to)) return null;
  const score = alike(from, to, 0.92);
  if (!score || skill(text)) return null;
  const fixed = start + to + end;
  return skill(fixed)?.by === 'pc' ? { text: fixed, from, to, score } : null;
}

/**
 * @param names what exists here: [{ name, proper: true }]  @param knows (text) => whether it makes sense here, 'partly' when only some of it does
 * @param pairs { heard: meant } what they have put right themselves, see parts/heard.js
 * @param risky (text) => whether that would close, delete or lock something  @param same (a, b) => whether both come to the same
 * @returns { text, score, from, to }, or with `ask: [{ text, to }]` what it might be when that is not certain, or null when it is better left alone
 */
function mend(text, { names = [], pairs, knows, risky = () => false, same = () => false }) {
  const count = cut(text).length;
  if (count < 2 || count > 12 || text.length > 110) return null;
  const lead = tidy(text), at = startOf(text), starts = BEGINS.has(norm(cut(lead)[0]?.w.replace(/’/g, "'") || '').replace(/ (?=s$)/, "'"));
  // Either it begins like something for him, or it does once its beginning is heard differently.
  // Behind "I" or "we" somebody tells what they did, and gives no order.
  // "Sorry, it's Harper Grey" tells him something, and is never the question "what's Harper Grey".
  const tells = /^(?:(?:oh|no|well|um+|uh+)[\s,]+)*(?:sorry|no|actually|wait|i mean(?:t)?|not that)\b/i.test(text) && !/\?\s*$/.test(text), asksNow = (g) => tells && /^(?:what|who|where|when|how|which|why)(?:['’]s)?$/i.test(g.to.trim());
  const told = (g) => asksNow(g) || !g.proper && g.at > at && /(?:^|[^\p{L}'’])(?:i|we|he|she|they|who)\s+$/iu.test(text.slice(0, g.at));
  const all = guesses(text, names, pairs).filter((g) => !told(g)).filter((g) => (starts && g.at > at) || (g.at <= at && BEGINS.has(norm(g.to).split(' ')[0])) || (g.at > at && g.at < at + 12 && !starts)), seen = new Set(), good = [], doubt = [];
  if (!starts && !all.some((g) => g.at <= at)) return null;
  let tried = 0;
  const look = (t, score, g) => {
    if (seen.has(t) || tried >= TRIED) return;
    seen.add(t);
    tried++;
    const does = knows(t);
    if (!does || (does === 'partly' && (score < 0.86 || (!g.proper && g.at > at)))) return; // the rest goes to the model, and that had better read what was written down
    (score >= SURE || !risky(t) ? good : doubt).push({ text: t, score, from: g.from, to: g.to, at: g.at, proper: g.proper });
  };
  for (const g of all) {
    if (good.length && g.score < good[0].score - TIES) break;
    look(put(text, g), g.score, g);
  }
  // Two things misheard in one sentence: the likeliest of them together.
  if (!good.length && !doubt.length) for (const [i, a] of all.slice(0, 6).entries()) for (const b of all.slice(i + 1, 8)) {
    if (good.length || a.end > b.at === b.end > a.at) continue;
    const [first, second] = a.at < b.at ? [a, b] : [b, a];
    look(put(put(text, second), first), Math.min(a.score, b.score) - 0.03, a);
  }
  const [best, other] = good.sort((a, b) => b.score - a.score);
  if (!best) return doubt.length ? { text, ask: doubt.slice(0, 1) } : null;
  // Two names for the same place in the sentence, and one sounds as much like it as the other.
  if (other && best.score < 1 && best.proper && other.proper && best.at === other.at && best.score - other.score < TIES / 2 && !same(best.text, other.text)) return { text, ask: [best, other] };
  return best;
}

/**
 * "No, I said Chrome": where that belongs in what was heard before.
 * @returns { text, from } the sentence as it was meant and the words that stood there, or null
 */
function putRight(before, meant, least = 0.5) {
  const words = cut(before), s = heard(meant), longest = Math.min(4, cut(meant).length + 2);
  let best = null;
  for (let i = 0; i < words.length; i++) for (let n = 1; n <= longest && i + n <= words.length; n++) {
    const from = before.slice(words[i].at, words[i + n - 1].end);
    if (norm(from) === norm(meant)) return null; // that is what was heard
    const score = near(heard(from), s, least) - Math.abs(n - cut(meant).length) * 0.02;
    if (score > (best?.score || 0)) best = { from, score, text: before.slice(0, words[i].at) + meant + before.slice(words[i + n - 1].end) };
  }
  return best;
}

// --- lines that nobody said ------------------------------------------------------------------------
const CREDITS = /^(?:(?:and )?(?:thanks|thank you)(?: (?:so|very) much)? for (?:watching|listening|viewing|joining us|tuning in)|(?:please |don'?t forget to |remember to )*(?:like(?: (?:and|&|,) )?|share(?: (?:and|&|,) )?|comment(?: (?:and|&|,) )?)*subscribe(?: (?:to (?:my|our|the|this) channel|for more|now|if you|and (?:hit|ring|click|like|share|see)|below|button)\b.{0,60})?|(?:please )?like and subscribe\b.*|i'?ll see you (?:all )?in the next (?:video|one|episode)|see you (?:all )?(?:in the )?next (?:video|time|episode)|(?:the )?(?:sub)?(?:titles?|captions?) (?:by|from|provided by|created by|made by)\b.*|(?:transcribed|translated|transcription|translation|captioned|subtitled) by\b.*|.{0,40}\bamara\.org.*|.{0,30}\bopensubtitles\b.*|(?:c|©) ?\d{4}\b.*|copyright \d{4}.*|to be continued|silence|blank audio|music(?: playing)?|applause|laughter|inaudible|no speech|foreign|you)$/i;
const FAREWELL = /^(?:(?:thanks|thank you)(?: (?:so|very) much)? for (?:watching|listening|viewing)|(?:please )?(?:like and )?subscribe\b|see you (?:in the )?next (?:video|episode|time)|bye|bye bye|goodbye)/i;
const NOTES = /\[[^\]]{0,40}\]|\((?:music|applause|laughter|silence|inaudible|sighs?|coughs?|clears throat|upbeat music|soft music|background noise|speaking [a-z ]+)\)|[♪♫🎵🎶]+|\*[a-z ]{2,30}\*/giu;
const SCRIPTS = { han: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, hangul: /\p{Script=Hangul}/gu, cyrillic: /\p{Script=Cyrillic}/gu, arabic: /\p{Script=Arabic}/gu, hebrew: /\p{Script=Hebrew}/gu, thai: /\p{Script=Thai}/gu, devanagari: /\p{Script=Devanagari}/gu, greek: /\p{Script=Greek}/gu, bengali: /\p{Script=Bengali}/gu, tamil: /\p{Script=Tamil}/gu, georgian: /\p{Script=Georgian}/gu, armenian: /\p{Script=Armenian}/gu };
const TONGUES = { han: /^(?:zh|ja|yue)/, hangul: /^ko/, cyrillic: /^(?:ru|uk|bg|sr|mk|be|kk|ky|mn|tg)/, arabic: /^(?:ar|fa|ur|ps|ckb)/, hebrew: /^(?:he|iw|yi)/, thai: /^th/, devanagari: /^(?:hi|mr|ne|sa)/, greek: /^el/, bengali: /^(?:bn|as)/, tamil: /^ta/, georgian: /^ka/, armenian: /^hy/ };
const FASTEST = 62; // ms a syllable: nobody speaks faster than that for a whole sentence

/** The script that most of it is written in, when that is not the Latin one. */
function script(text) {
  const all = (text.match(/\p{L}/gu) || []).length;
  return all ? Object.keys(SCRIPTS).find((k) => (text.match(SCRIPTS[k]) || []).length > all / 2) || '' : '';
}

const COUNTED = /(?<=\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|few|more|couple of|\w+teen|\w+ty[ -]\w+) )(?:(minuet|minute['’])(s?)|(second)['’](s)|(hour)['’](s))(?![\p{L}'’])/giu;
/** What can only be one thing, whether the rest makes sense or not: "ten minuets". */
const plainly = (text) => text.replace(COUNTED, (all, m, s, sec, s2, h, s3, at) => (m ? `minute${s || (/\b(?:one|1) $/i.test(text.slice(0, at)) ? '' : 's')}` : sec ? 'seconds' : 'hours'));

const BETWEEN = /[\s.,!?…-]/u;
/** "ha ha ha…", twelve times or more and nothing else. As one pattern this took seconds for some long texts. */
function overAndOver(text) {
  const all = [...text.toLowerCase()], first = all.findIndex((c) => !BETWEEN.test(c)), letters = all.slice(Math.max(0, first));
  for (let size = 1; size <= 12 && size * 12 <= letters.length; size++) {
    let at = 0, times = 0;
    while (at < letters.length) {
      let n = 0;
      while (n < size && letters[at + n] === letters[n]) n++;
      if (n < size) break;
      at += size;
      times++;
      while (at < letters.length && BETWEEN.test(letters[at])) at++;
    }
    if (at >= letters.length && times >= 12) return true;
  }
  return false;
}

/** @returns what is left without the signs for music and noise */
const bare = (text) => text.replace(NOTES, ' ').replace(/\s+/g, ' ').trim();

/**
 * Why nobody can have said this, or ''.
 * @param voiced ms in which a voice was heard, if that is known  @param languages the ones they use: ['en-US']
 * @param hint what the transcriber was told: { context, keywords }  @param known (text) => whether it means something here
 */
function madeUp(text, { voiced = 0, languages = [], hint = {}, known = () => false } = {}) {
  const t = bare(text);
  if (!/[\p{L}\p{N}]/u.test(t)) return text.trim() ? 'noise' : '';
  const flat = norm(t.replace(/['’]/g, "")), short = t.replace(/^[\s\W]+|[\s.!?,…]+$/gu, '').replace(/[’]/g, "'");
  const sentences = t.split(/(?<=[.!?…])\s+/).map((s) => s.replace(/[\s.!?,…]+$/, '').replace(/’/g, "'")).filter(Boolean);
  if (CREDITS.test(short) || (sentences.length > 1 && sentences.every((s) => CREDITS.test(s) || FAREWELL.test(s)) && sentences.some((s) => CREDITS.test(s)))) return 'credits';
  // The hint itself, or a row of its names, which nobody reads out.
  const asked = norm(hint.asked || ''), context = norm((hint.context || '').split(' Bob has just asked')[0]); // an answer may well be part of the question
  if (flat.length > 14 && (context.includes(flat) || flat === asked)) return 'hint';
  const names = (hint.keywords || []).map(norm);
  if (names.length > 2) {
    const said = t.split(/\s*[,;\n]\s*|\.\s+/).map(norm).filter(Boolean);
    if (said.length > 3) for (let i = 0; i + said.length <= names.length; i++) if (said.every((n, k) => names[i + k] === n)) return 'hint';
  }
  const other = script(t);
  if (other && !languages.some((l) => TONGUES[other].test(l))) return 'script';
  // "I'm going to go. I'm going to go. I'm going to go. I'm going to go."
  const again = /^(.{6,80}?)(?:[\s.,!?…-]+\1){3,}[\s.,!?…-]*$/iu.exec(t);
  if (again && again[1].trim().split(/\s+/).length > 1 && !known(again[1])) return 'loop';
  if (overAndOver(t)) return 'loop';
  if (voiced > 0 && !other && syllables(t) >= 6 && voiced < syllables(t) * FASTEST - 120) return 'fast';
  return '';
}

module.exports = { mend, heardDestination, plainly, putRight, madeUp, alike, heard, near, guesses, bare, script, EVERYDAY, BEGINS };
