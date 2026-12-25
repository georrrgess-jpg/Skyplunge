'use strict';
// Ctrl K over everything that is theirs: tasks, what he did, what he knows, skills, setups, cards, rules, files and
// what they had open. Asks the pages that are there and sorts; the word itself stays on this PC. What takes long or
// has something wrong with it is left out, so that the rest is there at once.
const SLOW_MS = 900; // files and Rewind look in thousands of things; everything else is a list in memory
const EACH = 4;
const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();
const short = (s, n) => ((s = String(s || '').replace(/\s+/g, ' ').trim()), s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** The rows that have every word in them, those that begin with it first. @param of row => what is searched, the name first */
function fitting(rows, words, of, most = EACH) {
  const want = plain(words).split(/\s+/).filter(Boolean);
  if (!want.length) return [];
  return (rows || []).map((row) => {
    const [name, ...rest] = of(row).map(plain), all = ` ${name} ${rest.join(' ')}`.replace(/[^\p{L}\p{N}']+/gu, ' ');
    if (!want.every((w) => all.includes(w.length > 2 ? w : ` ${w}`))) return [0, row];
    return [name.startsWith(want.join(' ')) ? 3 : want.every((w) => ` ${name}`.includes(` ${w}`)) ? 2 : 1, row];
  }).filter(([n]) => n).sort((a, b) => b[0] - a[0]).slice(0, most).map(([, row]) => row);
}
const day = (at) => new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' });

/**
 * @param o { ask(page, name, data), pages: names of those that are there, tasks: his list as views }
 * @returns [{ name, items: [{ icon, text, note, go?: page, find?: words, call?: [page, handler, data] }] }], only groups with something in them
 */
async function seek(words, { ask, pages, tasks = [], slow = SLOW_MS }) {
  words = String(words || '').trim().slice(0, 100);
  if (words.length < 2) return [];
  const get = (page, name, data) => (!pages.includes(page) ? null : Promise.race([Promise.resolve().then(() => ask(page, name, data)).catch(() => null), new Promise((r) => setTimeout(r, slow, null))]));
  const long = words.length > 2;
  const [history, memory, learned, skills, spaces, study, sheets, rules, files, seen] = await Promise.all([
    get('history', 'list'), get('memory', 'list'), get('learned', 'list'), get('skills', 'list'), get('spaces', 'list'), get('study', 'view'), get('sheets', 'view'), get('rules', 'view'), long && get('files', 'search', words), long && get('rewind', 'search', words),
  ]);
  const jobs = [...new Map((history?.jobs || []).filter((j) => !j.running).map((j) => [plain(j.text), j]).reverse()).values()].reverse(); // each only once, the last time
  return [
    ['Tasks', fitting(tasks.filter((t) => !t.done), words, (t) => [t.title, t.prompt]).map((t) => ({ icon: 'tasks', text: t.title, note: t.when, call: ['start', 'tasks'] }))],
    ['Skills, setups and rules', [
      ...fitting(skills?.skills, words, (x) => [x.name, x.about]).map((x) => ({ icon: 'skill', text: x.name, note: 'Skill', go: 'skills' })),
      ...fitting(spaces?.setups, words, (x) => [x.name]).map((x) => ({ icon: 'layout', text: x.name, note: 'Open this setup', call: ['spaces', 'open', x.id] })),
      ...fitting(rules?.rules, words, (x) => [x.name, x.said]).map((x) => ({ icon: 'bolt', text: x.name, note: x.on === false ? 'Rule, off' : 'Rule', go: 'rules' })),
      ...fitting(study?.decks, words, (x) => [x.name]).map((x) => ({ icon: 'quiz', text: x.name, note: x.all ? `${x.all} due` : 'Cards', go: 'study' })),
      ...fitting(sheets?.sheets, words, (x) => [x.title, x.subject]).map((x) => ({ icon: 'text', text: x.title, note: 'Worksheet', go: 'sheets', open: x.id })),
    ].slice(0, EACH + 1)],
    ['Your files', (files || []).slice(0, EACH).map((f) => ({ icon: 'page', text: f.name, note: [f.place, f.folder].find(Boolean), call: ['files', 'open', f.id] }))],
    ['What I did', fitting(jobs, words, (j) => [j.text, j.said, ...(j.did || [])]).map((j) => ({ icon: 'history', text: short(j.text, 90), note: day(j.at), go: 'history', find: short(j.text, 60).replace(/…$/, '') }))],
    ['What I know', [
      ...fitting(memory?.items, words, (x) => [x.text]).map((x) => ({ icon: 'memory', text: short(x.text, 90), go: 'memory', find: words })),
      ...fitting(learned?.corrections, words, (x) => [x.said, x.ask]).map((x) => ({ icon: 'bulb', text: short(x.said || x.ask, 90), note: 'Learned', go: 'learned' })),
    ].slice(0, EACH)],
    ['What you had open', (seen || []).slice(0, EACH).map((e) => ({ icon: 'rewind', text: short(e.title || e.name, 90), note: e.host || e.app || '', call: ['rewind', 'open', e.id] }))],
  ].filter(([, items]) => items.length).map(([name, items]) => ({ name, items }));
}
module.exports = { seek, fitting };
