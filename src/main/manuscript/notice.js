'use strict';
// "What I noticed" in a long text, found on this PC and for free: likely typing mistakes, words written twice, passages
// that stand there twice, two spellings of one word, numbers that disagree, and very long sentences.
// It would rather miss one than cry wolf, so what only might be wrong is left to the person: nothing here changes a text.
const { count, cut } = require('./map');

const WRONG = Object.fromEntries(('teh:the adn:and hte:the taht:that thier:their recieve:receive recieved:received reciept:receipt seperate:separate seperately:separately ' +
  'seperated:separated definately:definitely definitly:definitely occured:occurred occuring:occurring occurence:occurrence occurrance:occurrence untill:until wich:which ' +
  'wierd:weird beleive:believe acheive:achieve acheived:achieved accomodate:accommodate accomodation:accommodation adress:address adresses:addresses agressive:aggressive ' +
  'apparantly:apparently arguement:argument basicly:basically begining:beginning buisness:business calender:calendar catagory:category cemetary:cemetery collegue:colleague ' +
  'commitee:committee comittee:committee committment:commitment completly:completely concious:conscious consistant:consistent dependant:dependent developement:development ' +
  'diffrent:different dissapear:disappear dissapoint:disappoint embarass:embarrass enviroment:environment enviromental:environmental existance:existence experiance:experience ' +
  'familar:familiar finaly:finally foriegn:foreign fourty:forty foward:forward freind:friend futher:further garantee:guarantee goverment:government gaurd:guard grammer:grammar ' +
  'happend:happened heigth:height immediatly:immediately independant:independent intresting:interesting knowlege:knowledge lenght:length liason:liaison libary:library ' +
  'maintainance:maintenance maintenence:maintenance managment:management millenium:millennium neccessary:necessary necesary:necessary neccesary:necessary noticable:noticeable ' +
  'ocasion:occasion occassion:occasion offical:official oppurtunity:opportunity orginal:original paralel:parallel paticular:particular peice:piece percieve:perceive ' +
  'performence:performance persistant:persistent politican:politician posession:possession possable:possible potatos:potatoes practicaly:practically prefered:preferred ' +
  'presense:presence priviledge:privilege probaly:probably proffesional:professional professionaly:professionally promiss:promise publically:publicly realy:really ' +
  'reccomend:recommend recomend:recommend recomended:recommended refered:referred refering:referring relevent:relevant religous:religious remeber:remember repitition:repetition ' +
  'responsability:responsibility responsable:responsible resturant:restaurant shcedule:schedule sucess:success sucessful:successful succesful:successful successfull:successful ' +
  'suprise:surprise suprised:surprised temperture:temperature tommorow:tomorrow tommorrow:tomorrow tounge:tongue truely:truly unforseen:unforeseen unfortunatly:unfortunately ' +
  'usualy:usually vaccum:vacuum vegtable:vegetable visable:visible wether:whether whith:with writting:writing yeild:yield').split(' ').map((s) => s.split(':')));
const TWICE = new Set('had that very really so no yes ha bye blah hush knock tut many much again ever is do can on in'.split(' '));
// The two ways to write one word. Which of them is right depends on the text, so only using both is worth a word.
const PAIRS = [['color', 'colour'], ['favorite', 'favourite'], ['center', 'centre'], ['organize', 'organise'], ['organization', 'organisation'], ['recognize', 'recognise'], ['analyze', 'analyse'],
  ['behavior', 'behaviour'], ['labor', 'labour'], ['neighbor', 'neighbour'], ['traveling', 'travelling'], ['canceled', 'cancelled'], ['modeling', 'modelling'], ['defense', 'defence'],
  ['gray', 'grey'], ['email', 'e-mail'], ['website', 'web site'], ['online', 'on-line'], ['percent', 'per cent'], ['adviser', 'advisor'], ['judgment', 'judgement'], ['toward', 'towards'], ['cooperate', 'co-operate'], ['coordinate', 'co-ordinate']];
const LONG = 45;
const KINDS = { typo: 'Typing mistakes', twice: 'Words written twice', differ: 'Numbers and facts that disagree', copy: 'The same passage twice', both: 'Two spellings of one word', long: 'Very long sentences' };
const MOST = 400;
const as = (word, like) => (like === like.toUpperCase() && like.length > 1 ? word.toUpperCase() : /^\p{Lu}/u.test(like) ? word[0].toUpperCase() + word.slice(1) : word);

/** Whether one slip of the finger leads from one word to the other: a letter too much, too few, wrong, or two swapped. */
function slip(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}
const gaps = (w) => [w, ...[...w].map((_, i) => w.slice(0, i) + w.slice(i + 1))];

/** @returns [{ kind, i, from, to, word, fix, say, j }] by kind, in the order of the text; `fix` only where there is one plain answer */
function notice(map) {
  const found = [], tally = new Map(), names = new Set(), open = (p) => p.text.trim() && p.lock !== 'Private value';
  const put = (kind, p, from, to, rest) => found.push({ kind, i: p.i, from, to, ...rest });
  for (const p of map.ps) if (open(p)) for (const m of p.text.matchAll(/[\p{L}][\p{L}’']*/gu)) {
    const w = m[0].toLowerCase();
    tally.set(w, (tally.get(w) || 0) + 1);
    if (/^\p{Lu}/u.test(m[0]) && !/(?:^|[.!?:]\s+|["“(])$/u.test(p.text.slice(Math.max(0, m.index - 3), m.index))) names.add(w);
  }
  // A long word that stands there once, one slip away from a word that is used all the time.
  const usual = new Map();
  for (const [w, n] of tally) if (n >= 6 && w.length >= 7) for (const g of gaps(w)) usual.has(g) ? usual.get(g).push(w) : usual.set(g, [w]);
  const near = (w) => {
    if (w.length < 7 || tally.get(w) > 1 || names.has(w)) return '';
    const hits = [...new Set(gaps(w).flatMap((g) => usual.get(g) || []))].filter((u) => slip(w, u) && w[0] === u[0]);
    // "report" and "reports", "manage" and "managed", "affect" and "effect" are two words and not one mistake.
    return hits.length === 1 && !/^(?:s|d|r|n|y|ed|es|ly|er)?$/.test(rest(w, hits[0])) && !/^(?:un|in|im|re|non|dis)/.test(w) ? hits[0] : '';
  };
  const rest = (a, b) => {
    const [x, y] = a.length > b.length ? [a, b] : [b, a];
    return x.startsWith(y) ? x.slice(y.length) : x.length === y.length && x.slice(0, -1) === y.slice(0, -1) ? x.at(-1) : '-';
  };
  const seen = new Map();
  for (const p of map.ps) {
    if (!open(p)) continue;
    const s = p.text;
    if (!/^(?:quotation|formula)$/i.test(p.lock)) {
      for (const m of s.matchAll(/(?<![\p{L}\p{N}@./-])[\p{L}][\p{L}’']{1,}(?![\p{L}\p{N}@]|[./-][\p{L}\p{N}])/gu)) {
        const w = m[0].toLowerCase(), right = Object.hasOwn(WRONG, w) ? WRONG[w] : near(w);
        if (right) put('typo', p, m.index, m.index + m[0].length, { word: m[0], fix: as(right, m[0]), say: '“' + m[0] + '” is most likely “' + as(right, m[0]) + '”.' });
      }
      for (const m of s.matchAll(/(?<![\p{L}\p{N}’'-])(\p{L}+)(\s+)\1(?![\p{L}\p{N}’'-])/giu)) {
        if (TWICE.has(m[1].toLowerCase()) || (/^\p{Lu}/u.test(m[1]) && /^\p{Lu}/u.test(m[0].slice(-m[1].length)))) continue; // "Walla Walla"
        put('twice', p, m.index, m.index + m[0].length, { word: m[0], fix: m[1], say: '“' + m[1] + '” stands there twice.' });
      }
    }
    if (p.level || p.lock) continue;
    let at = 0;
    for (const line of s.split(/(?<=[.!?])(?=\s+[\p{Lu}"“(])/u)) {
      const from = at + line.length - line.trimStart().length, n = count(line);
      at += line.length;
      if (n > LONG && !/[;•|\t]/.test(line)) put('long', p, from, at, { word: cut(line.trim(), 90), say: n + ' words in one sentence. Two shorter ones are easier to read.' });
    }
    const key = p.n >= 14 && s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (key && seen.has(key)) put('copy', p, 0, s.length, { word: cut(s.trim(), 90), j: seen.get(key), say: 'This passage stands in the text twice.' });
    else if (key) seen.set(key, p.i);
  }
  for (const c of map.conflicts) {
    const a = map.ps[c.i], b = map.ps[c.j], place = (p, line) => { const at = p.text.indexOf(line.replace(/…$/, '')); return at < 0 ? [0, p.text.length] : [at, at + line.replace(/…$/, '').length]; };
    if (a && b) put('differ', a, ...place(a, c.left), { j: c.j, word: cut(c.left, 120), other: cut(c.right, 120), say: { Number: 'Two places give a different number.', Polarity: 'One place says so, another says the opposite.', Meaning: 'Two places explain it differently.' }[c.label] || 'Two places disagree.' });
  }
  for (const [x, y] of PAIRS) {
    const find = (w) => new RegExp('(?<![\\p{L}\\p{N}-])' + w.replace(' ', '\\s') + '(?:s|d|ed|ing)?(?![\\p{L}\\p{N}-])', 'giu');
    const [here, there] = [x, y].map((w) => map.ps.filter(open).flatMap((p) => [...p.text.matchAll(find(w))].map((m) => ({ p, m }))));
    if (!here.length || !there.length) continue;
    const [few, many, better] = here.length <= there.length ? [here, there, y] : [there, here, x];
    const { p, m } = few[0];
    put('both', p, m.index, m.index + m[0].length, { word: m[0], j: many[0].p.i, say: '“' + m[0] + '” here, but “' + better + '” ' + (many.length === 1 ? 'in another place.' : 'in ' + many.length + ' other places.') });
  }
  const order = Object.keys(KINDS);
  return found.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.i - b.i || a.from - b.from).slice(0, MOST);
}

/** The plain mistakes put right, one new text for each paragraph, as the edits of a pass that costs nothing. */
function mend(map, noticed) {
  const by = Map.groupBy(noticed.filter((x) => x.fix && ['typo', 'twice'].includes(x.kind) && !map.ps[x.i].hard && !map.ps[x.i].lock), (x) => x.i);
  return [...by].map(([i, list]) => {
    const p = map.ps[i];
    let text = p.text, last = Infinity;
    for (const x of list.toSorted((a, b) => b.from - a.from)) {
      if (x.to > last) continue;
      text = text.slice(0, x.from) + x.fix + text.slice(x.to);
      last = x.from;
    }
    return { id: p.id, i, kind: 'spelling', text, reason: cut([...new Set(list.map((x) => x.say))].join(' '), 480), offsets: [] };
  });
}
const tally = (list) => Object.entries(KINDS).map(([kind, title]) => ({ kind, title, n: list.filter((x) => x.kind === kind).length })).filter((k) => k.n);
module.exports = { notice, mend, tally, KINDS };
