'use strict';
// Which stories come into the paper is decided on this PC, so that the writing request holds only those, with what the sites
// let one read of them. The writer cites numbered stories and never sees an address. How long the paper takes to read is
// counted from the words that are really in it.
const { address } = require('./feeds');
const { INTERESTS } = require('./sources');
const words = (s) => [...new Set(String(s).toLowerCase().match(/[\p{L}\d]{3,}/gu) || [])].filter((w) => !/^(?:and|but|the|about|what|for|with|from|this|that|has|are|says|new|after|its|how|live|why|today|news)$/.test(w));
const length = (s) => (String(s || '').match(/[\p{L}\d][\p{L}\d’'.,-]*/gu) || []).length;
const localDay = (d) => [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
const SPEED = 200; // words a minute, as most people read the news
const MOST_FEEDS = 12;
// What each length is made of: how many stories, and how many words the first and the others may have.
const PLANS = { 3:{ stories:5, lead:190, other:95 }, 5:{ stories:6, lead:270, other:140 }, 10:{ stories:8, lead:440, other:215 } };

function prefs(v) {
  const typed = Array.isArray(v.feeds) ? v.feeds.map((x) => (typeof x === 'string' ? x : x?.url)) : String(v.feeds || '').split(/\r?\n/);
  const feeds = [...new Set(typed.map((s) => String(s || '').trim()).filter(Boolean).map((s) => address(s)))];
  const interests = INTERESTS.filter((i) => v.interests?.includes?.(i));
  if (!feeds.length && !interests.length) throw Error('Choose at least one thing you like to read about.');
  if (feeds.length > MOST_FEEDS) throw Error(`I can read ${MOST_FEEDS} sites of your own at most.`);
  const list = (name) => String(v[name] || '').slice(0,260).split(',').map((s) => s.trim()).filter(Boolean);
  const names = {};
  for (const url of feeds) if (typeof v.names?.[url] === 'string') names[url] = v.names[url].replace(/\s+/g,' ').trim().slice(0,60);
  const town = typeof v.town === 'string' && v.town ? address(v.town) : '';
  return { feeds, names, interests, town, off:(Array.isArray(v.off) ? v.off : []).filter((x) => typeof x === 'string').slice(0,60),
    topics:list('topics').slice(0,15), teams:list('teams').slice(0,3), minutes:[3,5,10].includes(+v.minutes) ? +v.minutes : 5,
    time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : '07:00', schedule:['start','time'].includes(v.schedule) ? v.schedule : 'manual',
    monochrome:!!v.monochrome, sunday:!!v.sunday, picture:v.picture !== false };
}
function due(p,done,date) {
  if (!p || !p.schedule || done === localDay(date)) return false;
  return p.schedule === 'start' || (p.schedule === 'time' && date.getHours()*60 + date.getMinutes() >= +p.time.slice(0,2)*60 + +p.time.slice(3));
}
/** Reports of the same event become one story. The best come first. */
function groups(items, p, ratings = {}, now = Date.now()) {
  const topics = words([...p.topics,...p.teams].join(' ')), all = [];
  for (const item of items.slice().sort((a,b) => b.date-a.date)) {
    if (/^(?:watch|video|listen|podcast|quiz|crossword|live updates?|in pictures|photos?)\b\s*[:|–—-]/i.test(item.title)) continue;
    const keys = words(item.title);
    const old = all.find((g) => g.items.some((i) => i.link === item.link) || g.items[0].title === item.title ||
      keys.length >= 3 && g.keys.filter((k) => keys.includes(k)).length / Math.max(g.keys.length, keys.length) >= .65);
    if (old) {
      if (old.items.length < 3 && old.items.every((i) => i.source !== item.source)) old.items.push(item);
      old.first = Math.min(old.first,item.place ?? 9);
      continue;
    }
    all.push({ keys, items:[item], first:item.place ?? 9 });
  }
  for (const g of all) {
    const tokens = words(g.items.map((x) => x.title + ' ' + x.summary).join(' ')), hours = (now-Math.max(...g.items.map((x) => x.date || 0))) / 3600e3;
    g.match = topics.filter((t) => tokens.includes(t)).length;
    // Editors put first what matters; several papers with the same story say so too.
    g.score = Math.min(g.match,3) * 4.5 + g.keys.reduce((n,k) => n + (Number(ratings[k]) || 0),0) + (g.items.length-1) * 2.5 + Math.max(0,3 - g.first * .4) + (hours < 8 ? 2 : hours < 30 ? 1 : 0);
    g.interest = g.items.find((x) => x.interest)?.interest || '';
    g.outside = g.items.every((x) => x.outside) || (topics.length > 0 && !g.match);
  }
  return all.sort((a,b) => b.score-a.score);
}
/** The stories of this edition, in order, and a few more for when one cannot be read. The last is from beyond their interests. */
function choose(pool, p, date = new Date()) {
  const long = p.sunday && date.getDay() === 0, plan = PLANS[p.minutes] || PLANS[5], count = plan.stories + (long ? 2 : 0);
  const surprise = pool.find((g) => g.items.every((x) => x.outside)) || (pool.length > 3 ? pool.slice(Math.min(count,pool.length)-1).find((g) => g.outside) : null) || null;
  const rest = pool.filter((g) => g !== surprise && !g.items.every((x) => x.outside)), out = [];
  while (rest.length && out.length < count + 2) {
    // A page about one thing only is dull: what is there already counts against more of the same.
    const worth = (g) => g.score - out.filter((x) => x.interest && x.interest === g.interest).length * 1.6 - out.filter((x) => x.items[0].source === g.items[0].source).length * 1.2;
    const best = rest.reduce((a,b) => (worth(b) > worth(a) ? b : a));
    out.push(...rest.splice(rest.indexOf(best),1));
  }
  const main = out.slice(0,surprise ? count-1 : count);
  return { minutes:p.minutes + (long ? 3 : 0), stories:[...main,...(surprise ? [surprise] : [])], spare:out.slice(main.length), surprise:surprise || null };
}
const evidence = (g) => g.items.map((x) => x.text || x.summary).join(' ');
/** The writing request. Each story gets as many words as there is something to say, and what one cannot use goes to the others. */
function packet({ stories, minutes, surprise }) {
  const plan = PLANS[minutes] || PLANS[minutes > 8 ? 10 : 5], target = minutes * SPEED - stories.length * 9;
  const shares = stories.map((g,i) => (i ? plan.other : plan.lead)), rooms = stories.map((g) => Math.max(25,Math.round(length(evidence(g)) * .62)));
  let limits = shares.map((n,i) => Math.min(n,rooms[i]));
  for (let i=0;i<4;i++) {
    const left = target - limits.reduce((a,b) => a+b,0), open = limits.map((n,k) => rooms[k]-n), all = open.reduce((a,b) => a+b,0);
    if (left < 20 || !all) break;
    limits = limits.map((n,k) => Math.min(rooms[k],Math.round(n + left * open[k] / all)));
  }
  return { minutes, stories:stories.map((g,id) => ({ id, words:Math.min(limits[id],600), ...(g === surprise && { surprise:true }),
    reports:g.items.map((x) => ({ from:x.source, title:x.title, text:short(clear(x.text || x.summary),g.items.length > 1 ? 3200 : 4800) })) })) };
}
const clear = (s) => s.replace(/https?:\/\/\S+/gi,'').replace(/\s+/g,' ').trim();
/** Cut at the end of a sentence, so that no half fact goes out. */
function short(text, most) {
  if (text.length <= most) return text;
  const cut = text.slice(0,most), end = Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('! '),cut.lastIndexOf('? '));
  return end > most * .5 ? cut.slice(0,end+1) : cut.replace(/\s+\S*$/,'') + '…';
}
const BRIEF = 'Write a morning paper from the numbered stories, each on its own. For every id return a new headline of at most 12 words and a body with about as many words as "words" says; use fewer only when the reports say too little. Say first what happened, then why it matters and what comes next. Plain, lively, neutral English in short sentences; separate paragraphs with a newline when a body has more than 90 words. Use only facts from the reports of the same id, never add any. Write it all in your own words: never take over nine or more words in a row, no quotes, no links, no "according to the article". When the reports of one id contradict each other, say so plainly and set disagreement to true. Return {"stories":[{"id":0,"title":"","body":"","disagreement":false}]}.';
const sentences = (s) => s.match(/[^.!?]+(?:[.!?]+["”’)]*\s*|$)/g) || [];
/** Takes the answer apart again. What was copied, or is not there, is shown in the words of the source and named as that. */
function edition({ stories, surprise }, request, reply) {
  const by = new Map((Array.isArray(reply?.stories) ? reply.stories : []).filter((s) => Number.isInteger(s?.id)).map((s) => [s.id,s]));
  return stories.map((g,id) => {
    const s = by.get(id) || {}, source = g.items[0], limit = request.stories[id].words;
    const clean = (v) => (typeof v === 'string' && !/https?:|<|>/.test(v) ? v.trim().replace(/[^\S\n]+/g,' ').replace(/\s*\n\s*/g,'\n') : '');
    const originals = g.items.map((x) => words9(x.title + ' ' + x.summary + ' ' + (x.text || '')));
    let kept = '', copied = 0;
    const all = sentences(clean(s.body));
    for (const one of all) {
      const run = tokens(one);
      if (run.length >= 9 && run.some((_,i) => i+9 <= run.length && originals.some((o) => o.has(run.slice(i,i+9).join(' '))))) copied++;
      else if (!kept || length(kept) + run.length <= limit * 1.3) kept += one;
    }
    if (length(kept) > limit * 1.4) kept = kept.split(/ +/).slice(0,limit).join(' ') + '…';
    const body = all.length && copied <= all.length / 3 ? kept.trim() : '';
    const numbers = g.items.map((i) => i.title.match(/\d+(?:\.\d+)?%?/g)?.join(',')).filter(Boolean);
    return { title:clean(s.title).replace(/\n/g,' ').slice(0,120) || source.title, body, quote:body ? '' : short(clear(source.summary),420), id, interest:g.interest, keys:g.keys.slice(0,6), outside:g.outside, surprise:g === surprise,
      links:g.items.map(({ link,source:from }) => ({ link,source:from })), conflict:g.items.length > 1 && s.disagreement === true, compare:new Set(numbers).size > 1 };
  });
}
const tokens = (s) => String(s).toLowerCase().match(/[\p{L}\d]+/gu) || [];
function words9(text) {
  const all = tokens(text), out = new Set();
  for (let i=0;i+9<=all.length;i++) out.add(all.slice(i,i+9).join(' '));
  return out;
}
/** What is really on the page. @returns { words, minutes } in half minutes, at least one */
function reading(issue) {
  const f = issue.facts || {}, n = issue.stories.reduce((sum,s) => sum + length(s.title) + length(s.body || s.quote),0) + length([...(f.agenda || []),f.weather,...(f.scores || [])].join(' '));
  return { words:n, minutes:Math.max(1,Math.round(n / SPEED * 2) / 2) };
}
/** About what a paper costs before one has been made: three characters and a half are a token, and the thinking is on top. */
const usage = (minutes) => ({ usage:{ input_tokens:900 + minutes * 900, output_tokens:500 + Math.round(minutes * SPEED * 1.6) } });
module.exports = { prefs, due, groups, choose, packet, edition, reading, usage, length, localDay, BRIEF, SPEED, PLANS };
