'use strict';
// Splits a wish with several things in it into jobs that can go on side by side, and says which has to wait for which.
// One short request to the model; when it fails or makes no sense, the wish stays one job.
const KINDS = new Set(['web', 'pc', 'think', 'hands']);
const MOST = 8;

const BRIEF = `You split a request to Bob, an assistant on the user's PC, into jobs that run side by side while the user keeps working. One line for each job, nothing else:
NUMBER KIND [after NUMBERS] | TITLE | REQUEST

KIND is one of
web    on websites: search, compare, collect, look at pages, fill in forms
think  written or known without looking at the PC or at certain sites: letters, texts, summaries of what other jobs bring, translations, general research
pc     on this PC: files and folders, documents, Word, Excel, PowerPoint, Outlook, windows and programs
hands  only with the real mouse: drawing, games, dragging, a program that must be in front

- after 1,2: only when it needs what those bring; its request then says what to do with it. Otherwise jobs do not wait.
- Keep together what one can do in one go. Do not add anything that was not asked for. ${MOST} jobs at most.
- TITLE: two to five words. REQUEST: complete by itself, with every detail that belongs to it, as the others do not see it.
- When a job writes a file or document, say so in its request, with its name where one was given.

Example: find three hotels in Rome under 150, put them in an excel sheet, and tidy my downloads
1 web | Hotels in Rome | Find three hotels in Rome under 150 a night, with price, rating and link
2 pc after 1 | Hotel sheet | Make a new Excel sheet of the three hotels that were found, with name, price, rating and link
3 pc | Tidy downloads | Tidy the Downloads folder: sort the files into folders by kind`;

/** @returns [{ n, kind, title, text, after: [numbers] }], in an order in which every job comes after those that it waits for; [] when the reply makes no sense */
function parse(reply) {
  const out = [];
  for (const line of String(reply).split('\n')) {
    const m = /^\s*(\d{1,2})[.):]?\s+(\w+)(?:\s+after\s+([\d,\s&and]+?))?\s*\|\s*([^|]{2,80}?)\s*\|\s*(.{3,})$/i.exec(line);
    if (!m || !KINDS.has(m[2].toLowerCase()) || out.some((j) => j.n === Number(m[1]))) continue;
    out.push({ n: Number(m[1]), kind: m[2].toLowerCase(), title: m[4], text: m[5].trim().slice(0, 2000), after: [...new Set((m[3]?.match(/\d+/g) || []).map(Number))] });
  }
  const known = new Set(), sorted = [];
  let left = out.slice(0, MOST);
  const all = new Set(left.map((j) => j.n));
  for (const j of left) j.after = j.after.filter((n) => all.has(n) && n !== j.n);
  while (left.length) {
    const next = left.filter((j) => j.after.every((n) => known.has(n)));
    if (!next.length) return []; // they wait for each other
    for (const j of next) known.add(j.n), sorted.push(j);
    left = left.filter((j) => !known.has(j.n));
  }
  return sorted;
}

/** What one single wish takes, by its words alone. */
function kindOf(text) {
  if (/\b(?:draw|paint|sketch|play (?:a |the )?(?:game|level)|drag)\b/i.test(text)) return 'hands';
  const here = /\b(?:files?|folders?|downloads|desktop|documents?|pictures folder|word|excel|power ?point|outlook|spreadsheet|sheet|workbook|slides?|notepad|window|program|app|pdfs?|rename|zip|unzip|inbox|(?:my|the|these|those) (?:photos|screenshots|invoices|receipts))\b/i.test(text);
  if (here) return 'pc';
  if (/\b(?:website|online|price|cheapest|in stock|flights?|hotels?|trains?|restaurants?|shop|buy|book|reviews?|[\w-]+\.(?:com|org|net|io|co|ca|uk|de|fr))\b/i.test(text)) return 'web';
  if (/^(?:write|draft|translate|summari[sz]e|explain|research|come up with|think of|brainstorm|compose|find out|look (?:up|into)|what|who|when|why|how)\b/i.test(text)) return 'think';
  return 'pc';
}

module.exports = { BRIEF, parse, kindOf, MOST };
