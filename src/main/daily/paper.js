'use strict';
// Cluster on this PC and keep links out of the writing request. The writer
// can cite only the numbered groups that came from configured subscriptions.
const { address } = require('./feeds');
const words = (s) => [...new Set(String(s).toLowerCase().match(/[\p{L}\d]{3,}/gu) || [])].filter((w) => !/^(?:and|but|the|about|what|for|with|from|this|that|has|are|says|new|after|its|how|live|why|today|news)$/.test(w));
const localDay = (d) => [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
function prefs(v) {
  const feeds = [...new Set(String(v.feeds || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map((s) => address(s)))];
  if (!feeds.length || feeds.length > 8) throw Error('Enter 1 to 8 public RSS or Atom feed URLs.');
  const list = (name) => String(v[name] || '').slice(0,260).split(',').map((s) => s.trim()).filter(Boolean);
  return { feeds, topics:list('topics').slice(0,15), teams:list('teams').slice(0,3), minutes:[3,5,10].includes(+v.minutes) ? +v.minutes : 5,
    time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : '07:00', schedule:['start','time'].includes(v.schedule) ? v.schedule : 'manual',
    monochrome:!!v.monochrome, sunday:!!v.sunday };
}
function due(p,done,date) {
  if (!p || !p.schedule || done === localDay(date)) return false;
  return p.schedule === 'start' || (p.schedule === 'time' && date.getHours()*60 + date.getMinutes() >= +p.time.slice(0,2)*60 + +p.time.slice(3));
}
function groups(items, p, ratings = {}) {
  const topics = words([...p.topics,...p.teams].join(' ')), all = [];
  for (const item of items.slice().sort((a,b) => b.date-a.date)) {
    const keys = words(item.title);
    const old = all.find((g) => g.items.some((i) => i.link === item.link) || g.items[0].title === item.title ||
      keys.length >= 3 && g.keys.filter((k) => keys.includes(k)).length / Math.max(g.keys.length, keys.length) >= .65);
    if (old) {
      if (old.items.length < 3 && old.items.every((i) => i.source !== item.source)) old.items.push(item);
      continue;
    }
    const tokens = words(item.title + ' ' + item.summary);
    const match = topics.filter((t) => tokens.includes(t)).length;
    const score = match * 3 + keys.reduce((n,k) => n + (Number(ratings[k]) || 0),0);
    all.push({ keys, items:[item], match, score });
  }
  all.sort((a,b) => b.score-a.score);
  const pool = all.slice(0,22);
  for (const outside of all.filter((g) => !g.match).slice(0,4)) if (!pool.includes(outside)) pool.push(outside);
  return pool;
}
const BRIEF = 'Edit a morning paper. Choose one lead, the specified number of different briefs, then a surprise from outside the interests (outside=true). Prefer high scores. Use only evidence from the same numbered group. Use fresh wording, no quotes or links. Clearly explain material disagreements in the text and set disagreement true when accounts conflict. Never invent details. Stay under leadWords and otherWords including each headline. Return {"stories":[{"id":0,"title":"new headline","body":"new prose","disagreement":false}]} in reading order. Use each group at most once. Omit missing items.';
function packet(pool,p,date) {
  const sunday = p.sunday && date.getDay() === 0;
  const minutes = sunday ? p.minutes+3 : p.minutes;
  const length = minutes === 3 ? 40 : minutes < 10 ? 60 : 80;
  return { minutes, briefs:sunday ? 6 : 4, leadWords:Math.min(length+15,80), otherWords:length, stories:pool.map((g,id) => ({
    id, score:g.score, outside:!g.match, reports:g.items.map((x) => ({ title:x.title, summary:x.summary.replace(/https?:\/\/\S+/gi,'') })),
  })) };
}
function edition(pool,request,reply) {
  const chosen = [], used = new Set();
  const take = (id, s = {}) => {
    const g = pool[id];
    if (!g || used.has(id)) return;
    used.add(id);
    const max = chosen.length ? request.otherWords : request.leadWords;
    const source = g.items[0];
    const clean = (v) => typeof v === 'string' && !/https?:|<|>/.test(v) ? v.trim().replace(/\s+/g,' ') : '';
    const title = clean(s.title).slice(0,120) || source.title;
    const proposed = clean(s.body);
    const copy = proposed.toLowerCase().split(' ');
    const copied = g.items.some((x) => {
      const original = (x.title + ' ' + x.summary).toLowerCase();
      if (original.includes(proposed.toLowerCase())) return true;
      for (let i=0;i+9<=copy.length;i++) if (original.includes(copy.slice(i,i+9).join(' '))) return true;
      return false;
    });
    const room = Math.max(0,max - title.split(' ').length);
    const words = proposed.split(' ');
    const body = proposed && !copied ? words.slice(0,room).join(' ') + (words.length > room ? '…' : '') : '';
    const numbers = g.items.map((i) => i.title.match(/\d+(?:\.\d+)?%?/g)?.join(',')).filter(Boolean);
    chosen.push({ title, body, id, keys:g.keys.slice(0,6), outside:!g.match, links:g.items.map(({ link,source }) => ({link,source})),
      conflict: g.items.length > 1 && s.disagreement === true, compare:new Set(numbers).size > 1 });
  };
  const entries = Array.isArray(reply?.stories) ? reply.stories.filter((s) => Number.isInteger(s?.id) && pool[s.id]) : [];
  const outside = [...entries].reverse().find((s) => !pool[s.id].match) || { id:pool.findLastIndex((g) => !g.match) };
  const reserve = pool.length >= 6 ? outside.id : -1;
  const count = request.briefs === 6 ? 7 : 5;
  for (const s of [...entries, ...pool.map((_,id) => ({ id }))]) if (chosen.length < count && s.id !== reserve) take(s.id,s);
  if (reserve >= 0 && chosen.length >= 5) {
    take(reserve,outside);
    chosen.at(-1).surprise = true;
  }
  return chosen;
}
module.exports = { prefs, due, groups, packet, edition, localDay, BRIEF };
