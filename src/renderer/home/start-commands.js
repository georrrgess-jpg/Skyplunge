// Index the tools Bob actually has once per visit. Typing here never searches
// someone's files or history. Every result is a destination or an editable draft.
import { palette } from '../palette.js';
import { TOOLS } from '../appearance.js';

const DESTINATIONS = { 'island:settings': 'settings', 'island:tasks': 'tasks' };
const ALSO = {
  coach: 'costs price bill cheaper save money usage budget reduce api spending credits session saver daily saver spending breakdown spending history',
  dinner: 'dinner plan meals meal prep cook recipes what whats can i make tonight shopping groceries leftovers ingredients fridge pantry food supper software app what can i cook with what i have',
  paper: 'daily morning news briefing newspaper headlines',
  quick: 'quick access floating dock toolbar desktop tools shortcuts widget',
  translation: 'translator translated translate window subtitles captions',
  crew: 'see active work progress jobs running paused queue resume',
  history: 'undo previous recent activity completed jobs restore',
  paperwork: 'paper work forms autofill document signature help with',
  camera: 'take photos pictures photograph image camera webcam scan',
  guard: 'scam suspicious message email phishing link',
  finish: 'batch apply pattern finish column rows examples',
  settings: 'personalize appearance change preferences microphone colour color voices',
  tasks: 'my reminders today schedule to do list',
  'carry-over': 'carry over copy enter transfer type in invoice receipt bill into sheet spreadsheet excel form calendar list bookkeeping expenses data entry',
  evidence: 'compare pdf files spreadsheets tables documents research',
  spaces: 'my saved windows layouts workspace',
  study: 'flash cards flashcards practice learn study',
};
const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}|[’']/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const terms = (s) => plain(s).split(' ').filter(Boolean);
const FILLER = /^(?:a|an|the|my|your|of|for|to|this|on|in|me|bob|can|could|would|you|please)$/;
// One missed, repeated or transposed letter is common on longer names.
// Keep exact and prefix matches ahead, and never auto-run the result.
function near(a, b) {
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && b[i] === a[i + 1] && a.slice(i + 2) === b.slice(i + 2));
}

export function commandIndex(pages) {
  const all = palette('/', { pages }).flatMap((c) => {
    const target = c.send === 'island:home' ? c.data : DESTINATIONS[c.send];
    if (target) {
      const [page, part] = target.split('#'); // 'settings#s-ring': that part of the page
      return [{ ...c, target: page, ...(part && { part }) }];
    }
    const draft = c.fill || c.say;
    return draft ? [{ ...c, draft }] : [];
  });
  const entries = all.map((c) => {
    const names = [c.text, !c.part && TOOLS[c.target]?.[0]].filter(Boolean).map(plain);
    const titles = terms(names.join(' '));
    const keys = terms([c.words, c.group, ...(c.part ? [] : [ALSO[c.target], TOOLS[c.target]?.[1]])].join(' '));
    return { c, names, titles, keys, fill: c.fill && plain(c.fill) };
  });
  function find(query) {
    if (query.length > 160) return [];
    const q = plain(query).replace(/^(?:how do i |i (?:want|need) to )/, '')
      .replace(/\bpull up (?:that )?/, 'open ').replace(/ thing(?: you have)?$/, '')
      .replace(/^what is /, 'whats ').replace(/\bscreen shots?\b/, 'screenshot');
    if (!q) return query.trim().replace(/^\/$/, '') ? [] : all;
    const words = q.split(' ').filter((s) => !FILLER.test(s));
    if (words.length > 12) return [];
    const hits = [];
    for (const { c, names, titles, keys, fill } of entries) {
      let score = names.includes(q) ? 1000 : names.some((name) => name.startsWith(q)) ? 100 : 0;
      if (fill === q) score += 200;
      if (!words.length && !score) continue;
      let mistakes = 0, found = true;
      for (const word of words) {
        if (titles.includes(word)) score += 8;
        else if (titles.some((w) => w.startsWith(word))) score += 6;
        else if (/^(?:open|show|launch|bring|up)$/.test(word) && c.target) continue;
        else if (keys.includes(word)) score += 3;
        else if (keys.some((w) => w.startsWith(word))) score++;
        else if (!mistakes && titles.some((w) => near(word, w))) mistakes++;
        else { found = false; break; }
      }
      if (found && (score || mistakes)) hits.push({ c, score: score - 200 * mistakes });
    }
    return hits.sort((a, b) => b.score - a.score).map(({ c }) => c);
  }
  return { all, find };
}
