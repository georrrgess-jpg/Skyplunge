'use strict';
// Ctrl K over everything that is theirs: tasks, what he did, what he knows, skills, setups, cards, rules, files and
// what they had open. Asks the pages that are there and sorts; the word itself stays on this PC. What takes long or
// has something wrong with it is left out, so that the rest is there at once.
const SLOW_MS = 900, TOOL_MS = 140; // Home waits 90 ms to ask and settles on its first result after 260 ms.
const EACH = 4;
const SCOPE = new Set(['all', 'files', 'tasks', 'history', 'rewind', 'memory', 'tools', 'settings', 'math']);
const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase();
const short = (s, n) => ((s = String(s || '').replace(/\s+/g, ' ').trim()), s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

// Home already searches page titles and keywords. Fill the gaps with whole phrases only.
// The label is fixed so Ctrl K can rank it alongside a page name. Picking it only navigates.
const phrases = new Map();
function page(go, icon, note, labels) {
  for (const text of labels) phrases.set(plain(text).replace(/\?$/, ''), { go, icon, note, text });
}
page('coach', 'money', 'Cost', [
  'Open Cost coach', 'API usage', 'API bill', 'API costs', 'Spending breakdown', 'API spending breakdown', 'Spending history',
  'How much have I spent?', 'How much did I spend?', 'How much did I spend today?', 'How much does Bob cost?', 'Where did my money go?',
  'Lower my API bill', 'Reduce API costs', 'Lower costs', 'Cut costs', 'Spend less', 'Daily saver', 'How can I save money?',
]);
page('dinner', 'dinner', 'Dinner planner · Choose “What can I cook?”', [
  'Pantry match', 'Open Pantry match', 'What can I cook?', 'What can I cook tonight?', 'What can I make tonight?', 'What can we cook?',
  'What can I cook with what I have?', 'What can I make with what I have?', 'What can we cook with what we have?',
  'What can I cook with my ingredients?', 'Meals from my fridge', 'Use up ingredients', 'Ingredients on hand',
]);
page('dinner', 'dinner', 'Dinner planner', [
  'Meal prep', 'Plan dinners', 'Open my dinner plan', 'What’s for dinner?', 'What’s for dinner tonight?',
  'What do I need to buy?', 'Show my grocery list', 'List of groceries', 'Home card',
]);
page('quick', 'panelRight', 'Side panel', [
  'Open Desktop tools', 'Desktop launcher', 'Everyday tools', 'Add desktop widget', 'Manage shortcuts',
  'Customize shortcuts', 'Sidebar', 'Compact view', 'Panel width', 'Always on top', 'Keep panel on top',
  'Voice tips', 'Speak guide steps', 'Voice guides', 'Step by step',
]);
page('paper', 'paper', 'Morning paper', ['Headlines', 'News digest', 'Today’s headlines', 'News reader']);
page('finish', 'finish', 'Fill in the rest', ['Finish it', 'Fill down', 'Fill in a column', 'Continue the pattern', 'Finish by example', 'Pattern helper']);
page('paperwork', 'paperwork', 'Fill in a form', ['Paperwork', 'Form filler', 'Fill out a form', 'Fill in a PDF', 'Saved details']);
page('marks', 'marks', 'Mark what matters', ['Highlight important sentences', 'Marked sentences', 'Key points of a text']);
page('map', 'map', 'Maps', ['Map a folder', 'Find related documents', 'Map my notes']);
page('drive', 'drive', 'Google Drive', ['Drive files', 'Google Docs and Sheets']);
page('pc-doctor', 'pc-doctor', 'PC Doctor', ['Why did it crash?']);
page('trips', 'trips', 'Trip Keeper', ['Show my trip']);
page('detective', 'detective', 'Number Detective', ['Open Number Detective']);
page('compare-tabs', 'compare-tabs', 'Compare tabs', ['Compare my open tabs', 'Compare prices']);
page('webtable', 'webtable', 'Table from a website', ['Website to table', 'Scrape a list', 'Web page to Excel', 'Saved website lists']);
page('carry-over', 'carry', 'Carry over', ['Invoice into a sheet', 'Receipts into Excel', 'Fill in a form from a document', 'Dates into my calendar', 'Remembered ways']);
page('evidence', 'evidence', 'Table from files', ['Compare PDFs', 'Compare two PDFs', 'Document comparison', 'Compare two documents']);
page('guard', 'guard', 'Check a link', ['Is this message a scam?', 'Is this link safe?', 'Scam checker', 'Fake email']);
page('translation', 'translation', 'Translate a window', ['Translate window', 'Screen translator', 'Translate my screen', 'Translate this app']);
page('review', 'review', 'Show me first', ['Review before running', 'Ask before making changes', 'Preview my changes']);

function shortcut(words, pages) {
  const key = plain(words).replace(/\s+/g, ' ').replace(/[?!.]+$/, '');
  const name = key.replace(/^(?:open|show(?: me)?|find|where is|go to) (?:my |the )?/, '');
  const hit = phrases.get(key) || phrases.get(name === 'pantry' ? 'pantry match' : name) || (name !== key && phrases.get('open ' + name));
  return hit && pages.includes(hit.go) ? { ...hit } : null;
}

// Several passages can point to the same document. Keep the best one before counting the limit.
function distinct(rows) {
  const ids = new Set(), kept = [];
  if (!Array.isArray(rows)) return kept;
  for (const row of rows) {
    if (!row?.id || ids.has(row.id)) continue;
    ids.add(row.id);
    kept.push(row);
    if (kept.length === EACH) break;
  }
  return kept;
}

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

// '=' is an explicit, local-only request. Use the same arithmetic grammar as
// speech. A broken expression, an unsafe integer or an unsupported conversion
// never becomes a personal search, a model question or a desktop command.
function instant(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 100) return null;
  const words = input.trim().replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  if (/\d{16}/.test(words)) return null;
  const expression = words.replace(/(\d+(?:\.\d+)?)\s*%\s+(of|off)\s+(?=[\d.(])/i,
    (_, fraction, op) => (op.toLowerCase() === 'off' ? '(1-' : '(') + fraction + '/100)*');
  const n = require('./quick').calculate(expression, { safe: true });
  if (n !== null && Math.abs(n) <= Number.MAX_SAFE_INTEGER) {
    const value = Number.isInteger(n) ? n : Number(n.toPrecision(14));
    return { text: String(value), note: n === value ? 'Copy result' : 'Copy rounded result' };
  }
  const converted = require('./facts').units(words);
  if (!converted || /\b(?:Infinity|NaN)\b/.test(converted.answer)) return null;
  return { text: converted.answer, note: 'Copy conversion' };
}

/**
 * @param o { ask(page, name, data), pages: names of those that are there, tasks: his list as views, templates: () => theirs }
 * @returns [{ name, items: [{ icon, text, note, go?: page, find?: words, call?: [page, handler, data] }] }], only groups with something in them
 */
async function seek(input, { ask, pages, tasks = [], templates = null, slow = SLOW_MS }) {
  const { words: raw, scope } = typeof input === 'string' ? { words: input, scope: 'all' } : input || {};
  if (!SCOPE.has(scope) || typeof raw !== 'string' || raw.length > 100) return [];
  const words = raw.trim();
  if (scope === 'math') {
    const answer = instant(words);
    return answer ? [{ name: 'Quick answer', items: [{ ...answer, icon: 'copy', copy: answer.text }] }] : [];
  }
  if (words.length < 2 || scope === 'settings') return [];
  const tool = (scope === 'tools' || scope === 'all') && shortcut(words, pages);
  const wanted = (name) => scope === 'all' || scope === name;
  if (wanted('tasks') && typeof tasks === 'function') {
    try { tasks = tasks(); } catch { tasks = []; }
  }
  if (!wanted('tasks') || !Array.isArray(tasks)) tasks = [];
  try { templates = scope === 'all' && templates?.(); } catch { templates = null; }
  // Share one deadline and release it when the last source answers. For a known phrase,
  // leave time for the finder to settle on the page even when a local index is busy.
  let timer;
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => scope === 'all' ? resolve(null) : reject(Error('Search took too long.')), tool ? Math.min(slow, TOOL_MS) : slow);
  });
  const get = (page, name, data) => {
    if (!wanted(page) || !pages.includes(page)) return null;
    const source = Promise.resolve().then(() => ask(page, name, data));
    // A broad search is useful when one source is slow. For an explicit
    // filter we must distinguish a failed lookup from zero matches.
    return Promise.race([scope === 'all' ? source.catch(() => null) : source, deadline]);
  };
  const long = words.length > 2;
  const [history, memory, learned, skills, spaces, study, sheets, rules, files, seen] = await Promise.all([
    get('history', 'list'), get('memory', 'list'), get('learned', 'list'), get('skills', 'list'), get('spaces', 'list'), get('study', 'view'), get('sheets', 'view'), get('rules', 'view'), long && get('files', 'search', words), long && get('rewind', 'search', words),
  ]).finally(() => clearTimeout(timer));
  const jobs = [...new Map((history?.jobs || []).filter((j) => !j.running).map((j) => [plain(j.text), j]).reverse()).values()].reverse(); // each only once, the last time
  return [
    ['My tools', tool ? [tool] : []],
    ['Tasks', fitting(tasks.filter((t) => !t.done), words, (t) => [t.title, t.prompt]).map((t) => ({ icon: 'tasks', text: t.title, note: t.when, call: ['start', 'tasks'] }))],
    ['Templates', fitting(templates || [], words, (t) => [t.name, t.mark || '', 'template']).map((t) => ({ icon: 'templates', text: t.name, note: t.mark || 'Template', does: 'Put it in', call: ['start', 'template', t.id] }))],
    ['Skills, setups and rules', [
      ...fitting(skills?.skills, words, (x) => [x.name, x.about]).map((x) => ({ icon: 'skill', text: x.name, note: 'Skill', go: 'skills' })),
      ...fitting(spaces?.setups, words, (x) => [x.name]).map((x) => ({ icon: 'layout', text: x.name, note: 'Open this setup', call: ['spaces', 'open', x.id] })),
      ...fitting(rules?.rules, words, (x) => [x.name, x.said]).map((x) => ({ icon: 'bolt', text: x.name, note: x.on === false ? 'Rule, off' : 'Rule', go: 'rules' })),
      ...fitting(study?.decks, words, (x) => [x.name]).map((x) => ({ icon: 'quiz', text: x.name, note: x.all ? `${x.all} due` : 'Cards', go: 'study', open: x.id })),
      ...fitting(sheets?.sheets, words, (x) => [x.title, x.subject]).map((x) => ({ icon: 'text', text: x.title, note: 'Worksheet', go: 'sheets', open: x.id })),
    ].slice(0, EACH + 1)],
    ['Your files', distinct(files).map((f) => ({ icon: 'page', text: f.name, note: [f.folder, f.place].filter(Boolean).join(' · '), call: ['files', 'open', f.id] }))],
    ['What I did', fitting(jobs, words, (j) => [j.text, j.said, ...(j.did || [])]).map((j) => ({ icon: 'history', text: short(j.text, 90), note: day(j.at), go: 'history', find: short(j.text, 60).replace(/…$/, '') }))],
    ['What I know', [
      ...fitting(memory?.items, words, (x) => [x.text]).map((x) => ({ icon: 'memory', text: short(x.text, 90), go: 'memory', find: words })),
      ...fitting(learned?.corrections, words, (x) => [x.said, x.ask]).map((x) => ({ icon: 'bulb', text: short(x.said || x.ask, 90), note: 'Learned', go: 'learned' })),
    ].slice(0, EACH)],
    ['What you had open', distinct(seen).map((e) => ({ icon: 'rewind', text: short(e.title || e.file || e.name || e.app, 90), note: e.host || e.app || '', call: ['rewind', 'open', e.id] }))],
  ].filter(([, items]) => items.length).map(([name, items]) => ({ name, items }));
}
module.exports = { seek, fitting, instant };
