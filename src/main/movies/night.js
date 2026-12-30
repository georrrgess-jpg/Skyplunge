'use strict';
// A small local questionnaire and a finite deck. Changing a card can never
// trigger another model request, reveal the reserve, or relax an age limit.
const { key, distinct } = require('../memory/movie-night');

const QUESTIONS = [
  { field:'mood', ask:'What are you in the mood for?', choices:[
    ['funny','Funny','fun|comedy|a comedy|a laugh'], ['exciting','Exciting','action|adventure|thrilling'],
    ['warm','Warm','cozy|cosy|feel good|heartwarming'], ['mysterious','Mysterious','a mystery|mystery|suspense'],
    ['thoughtful','Thoughtful','drama|a drama|serious'], ['any','Surprise me','any|anything'],
  ] },
  { field:'kind', ask:'A movie or a series?', choices:[
    ['movie','Movie','a movie|a film|film'], ['series','Series','a series|a show|show|tv'],
    ['any','Either','any|anything|both|no preference'],
  ] },
  { field:'minutes', ask:'How much time do you have?', choices:[
    [45,'45 minutes','forty five|forty five minutes|short'], [90,'90 minutes','ninety|ninety minutes|an hour and a half'],
    [120,'2 hours','two hours|120 minutes|120'], [0,'Any length','any|anything|no limit|as long as it takes'],
  ] },
];
const number = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'];
const agePattern = new RegExp('^(.+?) (?:is |aged? |age limit )?(' + number.join('|') + '|\\d{1,2})(?: years? old)?$','i');
const indexOf = (s) => [['first','one','1'],['second','two','2'],['third','three','3']].findIndex((words) => words.includes(s));

function audience(data, saved = []) {
  if (!Array.isArray(data) || !data.length || data.length > 8) throw Error('Who is watching? One to eight people fit in.');
  const names = new Set();
  return data.map((person) => {
    const name = typeof person?.name === 'string' && person.name.trim().replace(/\s+/g,' ');
    if (!name || !/^[\p{L}\p{M}\d .’'-]{1,32}$/u.test(name) || !/\p{L}/u.test(name)) throw Error('Use a short name for each person.');
    if (names.has(key(name))) throw Error('Give each viewer a different name.');
    names.add(key(name));
    const old = saved.find((p) => key(p.name) === key(name));
    const age = person.age ?? old?.age;
    if (!Number.isInteger(age) || age < 0 || age > 18) throw Error('Set an age limit for every child, or choose “Adult”.');
    if (old?.age < age) throw Error('The saved age limit for '+name+' is lower. Keep that one, or have me forget it first.');
    return {name,age};
  });
}

function profile(data, saved, services) {
  const people = audience(data?.people,saved.people);
  const country = typeof data.country === 'string' && data.country.trim().toUpperCase();
  if (!country || !/^[A-Z]{2}$/.test(country)) throw Error('Choose your country, so that I look at what is showing there.');
  if (!Array.isArray(data.services) || !data.services.length || data.services.some((s) => !services.includes(s)))
    throw Error('Choose at least one of the streaming services.');
  const titles = data.seen || [];
  if (!Array.isArray(titles) || titles.length > 1000 || titles.some((t) => typeof t !== 'string' || t.length > 150 || /[\x00-\x1f]/.test(t)))
    throw Error('Use one short title per line, up to 1,000 titles.');
  return { people, country, services:[...new Set(data.services)], seen:distinct(titles.map((s) => s.trim()).filter(Boolean)) };
}

/** @param unsaid the age of somebody new of whom no age is said; -1 is asked for */
function names(text, saved = [], unsaid = 18) {
  if (/^(?:everyone|everybody|same group|the usual)$/i.test(text)) return saved;
  const group = text.replace(/^(?:it['’]?s |just |we are |tonight it['’]?s )/i,'').replace(/, (?:age|aged) /ig,' age ')
    .split(/\s*(?:,|\band\b|&)\s*/i).filter(Boolean);
  // Only short answers to the open question qualify. In particular, a
  // regular command addressed to Bob should never create a guest.
  if (/^(?:stop|cancel|open|show|turn|send|play|start|please|no|yes|never mind|what|why|how|when|where|can|do|make|find|close|delete|forget|set|tell|remind|read|go|save|switch|write|search|call)\b/i.test(text)) return;
  const people = [];
  for (const part of group) {
    const match = agePattern.exec(part);
    const full = match?.[1] || part;
    const child = /^(?:(?:our|my|the) )?(?:son|daughter|child|kid)(?: |$)/i.test(full);
    const name = child ? full.replace(/^(?:(?:our|my|the) )?(?:son|daughter|child|kid) /i,'') : full;
    if (!/^[\p{L}\p{M}’'-]+(?: [\p{L}\p{M}’'-]+)?$/u.test(name)) return;
    const old = saved.find((p) => key(p.name) === key(name));
    const age = match ? (/^\d/.test(match[2]) ? Number(match[2]) : number.indexOf(key(match[2]))) : old?.age ?? (child ? -1 : key(name) === 'me' ? 18 : unsaid);
    people.push({ name:old?.name || (key(name) === 'me' ? 'Me' : name), age:Math.min(age,18) });
  }
  if (people.length) return people;
}

function serviceNames(text, services) {
  const flat = (s) => key(s).replace(/\+/g,'plus').replace(/[\s.]/g,'');
  const chunks = text.replace(/^(?:(?:we|i) (?:have|use|have got)|on) /i,'').split(/\s*(?:,|\band\b)\s*/i).filter(Boolean);
  const result = chunks.map((part) => services.find((s) => flat(part) === flat(s) || flat(part) === flat(s).replace(/plus$/,'')));
  return result.length && result.every(Boolean) ? result : null;
}
function heard(question, text) {
  const reply = key(text).replace(/^(?:i(?:'d|’d) like |i want |something |about |up to )/,'').replace(/-/g,' ');
  return question.choices.find(([id,label,aliases]) => [String(id),key(label),...aliases.split('|')].includes(reply))?.[0];
}
/** The first question that nobody has answered yet: this is what an answer without a name belongs to. */
function question(people) {
  for (const [i,person] of people.entries()) {
    const ask = QUESTIONS.find(({field}) => person[field] === undefined);
    if (ask) return { ...ask, name:person.name, i };
  }
}
/** What was left open means that anything will do. */
const settled = (people) => people.map(({name,age,mood = 'any',kind = 'any',minutes = 0}) => ({name,age,mood,kind,minutes}));

/** Cards of what was looked up. With `loose` the time and the kind of film may differ, the age never.
 *  What nobody could look up says so, and carries nothing that could be opened. With a child there it is left out:
 *  nobody knows from what age it is. */
function cards(results, data, trusted, loose = false) {
  const taken = new Set(data.seen.map(key));
  const ceiling = Math.min(...data.people.map((p) => p.age));
  const longest = loose ? Infinity : Math.min(...data.people.map((p) => p.minutes || Infinity));
  const out = [];
  for (const item of results.slice(0,8)) {
    if (!item || !Number.isInteger(item.year) || !['movie','series'].includes(item.kind) ||
        typeof item.title !== 'string' || !key(item.title) || taken.has(key(item.title)) ||
        !Array.isArray(item.reasons) || item.reasons.length !== data.people.length ||
        item.reasons.some((r) => typeof r !== 'string' || !r.trim())) continue;
    const { title,year,kind,genre = '',reasons } = item;
    if (['unchecked','unknown'].includes(item.why)) {
      if (ceiling < 18) continue;
      taken.add(key(title));
      out.push({ title,year,kind,genre,reasons,checked:false,hosts:[],verified:false,service:'',url:'',page:'' });
      continue;
    }
    if (!Number.isInteger(item.minAge) || item.minAge < 0 || item.minAge > ceiling || (!item.rating && ceiling < 18) ||
        !Number.isInteger(item.minutes) || item.minutes <= 0 || item.minutes > longest) continue;
    taken.add(key(title));
    const verified = item.verified === true && data.services.includes(item.service) && !!trusted(item.service,item.url,data.country,item.kind);
    const { minutes,rating,minAge,sources,poster = '',why = '' } = item;
    // Model text, source URLs and renderer data can never supply an action.
    const hosts = (sources || []).flatMap((s) => {
      try { const url = new URL(s); return url.protocol === 'https:' ? [url.hostname.replace(/^www\./,'')] : []; }
      catch { return []; }
    });
    out.push({ title,year,kind,genre,minutes,rating,minAge,reasons,checked:true,poster,...(why && {why}),hosts:[...new Set(hosts)],verified,
      service:verified ? item.service : '', url:verified ? item.url : '', page:(sources || [])[0] || '' });
  }
  const rank = (c) => (c.verified ? 0 : c.checked ? 1 : 2);
  return out.sort((a,b) => rank(a)-rank(b));
}

/** Another one in the place of card i, out of the same answer. What was only put aside comes round again; what they have seen does not. */
function swap(deck, i, why) {
  const item = deck.shown[i];
  const at = deck.reserve.findIndex((x) => why === 'older' ? x.year < item.year : why === 'shorter' ? x.minutes < item.minutes : true);
  if (at < 0) {
    if (why === 'seen') deck.shown.splice(i,1);
    return why === 'seen' ? (deck.shown.length ? 'Noted. That was the last one I had in reserve.' : '') :
      why === 'another' ? 'These are all I have for tonight.' : 'I have no ' + why + ' one that fits everyone.';
  }
  deck.shown[i] = deck.reserve.splice(at,1)[0];
  if (why !== 'seen') deck.reserve.push(item);
  return '';
}

function reaction(text) {
  const word = key(text).replace(/^(?:it was |i |we )/,'').replace(/ it$/,'');
  if (/^(?:skip|pass|didn['’]?t watch|unwatched)$/.test(word)) return {skip:true};
  if (/^(?:loved|great|good|fantastic|wonderful|fun|amazing|excellent|brilliant|perfect|liked|funny|beautiful|awesome|delightful)$/.test(word)) return {word,score:1};
  if (/^(?:bad|boring|dull|scary|hated|awful|terrible|disappointing|long|slow|poor|disliked|confusing)$/.test(word)) return {word,score:-1};
  if (/^(?:ok|okay|fine|average|meh|mixed|alright)$/.test(word)) return {word,score:0};
}
module.exports = { QUESTIONS, audience, profile, question, settled, names, serviceNames, heard, cards, swap, indexOf, reaction };
