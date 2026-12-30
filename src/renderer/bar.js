// What the bar decides without touching the page: how wide it is, which words
// and suggestions it shows. Kept apart so that it can be tested.

// Check the original separators before folding a draft to words. A key can
// arrive on its own, inside JSON, in an auth header or in a connection string.
// Keep ordinary questions about API costs, tokens and keyboard keys usable.
const KEY = /(?:^|[^a-zA-Z0-9])(?:(?:sk-|(?:sk|pk|rk)_(?:live|test)_|gh[pousr]_|github_pat_|glpat-|xox[abprs]-)[\w-]{12,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{24,}|eyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,})/;
const CREDENTIAL = /(?:^|[^a-z0-9])(?:api[ _-]?(?:key|token|secret)|(?:access|refresh|o?auth|session|id)[ _-]?token|(?:shared[ _-]?access|private|account|secret|access)[ _-]?key|client[ _-]?secret|connection[ _-]?string)\b["']?(?:\s*(?:[:=]|\bis\b|\bwas\b)\s*["']?[^\s"';,&]|\s+[\w.~+/-]{20,})/i;
const HEADER = /\bauthorization\s*:\s*(?:basic|bearer)\s+\S|\bbearer\s+[\w.~+/-]{10,}|---+BEGIN (?:[A-Z0-9]+ ){0,3}PRIVATE KEY\b|[?&](?:sig|signature|token|x-amz-signature)=[^\s&#]{8,}/i;
function containsCredential(raw) {
  if (KEY.test(raw) || CREDENTIAL.test(raw) || HEADER.test(raw)) return true;
  return /\b(?:pwd|pass)\s*=\s*[^\s;]/i.test(raw) && /\b(?:server|host|database|data source|uid|user ?id|driver|dsn)\s*=/i.test(raw);
}

// Both composers keep a short Up-arrow history. Be broader than the form
// router here because a draft can be replaced before it reaches main.
export function canRecall(text) {
  const raw = String(text).normalize('NFKC').replace(/\p{Cf}/gu, '');
  if (containsCredential(raw)) return false;
  const words = raw.replace(/[^a-zA-Z0-9@]+/g, ' ');
  return !/\b(?:details|paper ?work|(?:web)?forms?|application|autofill|auto fill|pass(?:word|code)s?|(?:id|card|account|routing) numbers?|social security)\b|@|\d(?: *\d){7}/i.test(words) &&
    !(/\b(?:pdfs?|scans?)\b/i.test(words) && /\b(?:fill|filling|populate|populating|complete|completing|pre ?fill(?:ing)?)\b/i.test(words));
}

/**
 * The nearest width whose two edges both land on whole pixels at 100, 125, 150 and 175 percent,
 * as a bar with half a pixel at each end looks soft.
 */
export function snapWidth(want, room) {
  const max = Math.max(76, room - 16);
  return room - 8 * Math.ceil((room - Math.min(want, max)) / 8 - 0.999);
}

/**
 * The part of the window that takes the mouse. Once the pointer is on it, it reaches up to the edge of the screen,
 * and it never gets smaller for coming near: a bar that lets go of the pointer it opened for would flicker for ever.
 */
export function barRect({ state, hovering, w, h, room, bar = 48 }) {
  const top = state === 'off' || hovering ? 0 : 6;
  return { x: (room - w) / 2 - 6, y: top, width: w + 12, height: (state === 'off' && !hovering ? 22 : 18 + bar + h) - top };
}

const OPEN = [480, 560], STEP = 40;
/**
 * How wide the bar is. Closed, it goes in steps, so that it does not twitch with every word; open, it has one of two widths.
 * @param want the room its words need  @param open 'near' for little to show, 'wide' for work, a question or a long answer, '' when closed
 * @param text how large words are, 1 to 2
 */
export const barWidth = (want, open, text = 1) => (open ? OPEN[open === 'wide' ? 1 : 0] * text : Math.min(OPEN[1] * text, Math.ceil(want / STEP) * STEP));
/** How high the bar itself is: a small line and a large one have to fit. */
export const barHeight = (text = 1) => Math.max(48, 2 * Math.ceil((12 * 1.25 + 15 * 1.33) * text * 0.5 + 5));

/** What a click on his face does */
export const faceLabel = (state) => (state === 'off' ? 'Wake Bob' : 'Bob');

/** Is there any use in telling somebody to say something? */
export const canHear = ({ voice, muted }) => voice && !muted;

/** What was typed is an answer only if it is nothing but a yes or a no. "Yes send it" might be the start of anything. */
export const typedAnswer = (words) => /^(yes|no)[.!]*$/i.exec(words.trim())?.[1].toLowerCase() || '';

/** "3¢ this session": quiet, and never more precise than anyone needs. */
export function money(usd) {
  if (!(usd > 0)) return '';
  if (usd < 0.01) return 'under 1¢';
  return usd < 1 ? `${Math.round(usd * 100)}¢` : `$${usd.toFixed(2)}`;
}

/** Session totals shown in Bob’s own window. */
export function costLine(usd, sum) {
  const cost = money(usd), { pictures = 0, parts = 0 } = sum || {};
  const shots = (n) => `${n} screenshot${n === 1 ? '' : 's'}`;
  const saved = pictures ? `${shots(pictures)} skipped${parts ? `, ${parts} trimmed` : ''}` : parts ? `${shots(parts)} trimmed` : '';
  return { cost: cost ? `${cost[0].toUpperCase()}${cost.slice(1)} this session` : '', saved };
}

const FEW = 5; // minutes
/** Show the remaining minutes during a live call. Spending stays in Home. */
export function callText({ left } = {}) {
  const few = Number.isFinite(left) && left <= FEW;
  const time = Number.isFinite(left) ? ` About ${left === 1 ? 'a minute' : `${left} minutes`} left.` : '';
  return { text: few ? `${left} min left` : 'Live', few, title: `We’re talking live.${time}` };
}

/** "0:42", "1:02:03" */
export function clockText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600);
  return `${h ? `${h}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** What this job has cost, in the few letters there is room for. */
export const priceText = (usd) => (usd > 0 ? (usd < 0.01 ? '< 1¢' : money(usd)) : '');

const LOST = /\b(?:delete|remove|erase|discard|empty|overwrite|uninstall|reset|wipe|clear|format|cancel your)\b/i;
const MONEY = /\b(?:buy|purchase|pay|order|check ?out|book|reserve|subscribe|donate|transfer|withdraw|deposit)\b|[$€£¥]\s?\d/i;
const OUT = /\b(?:send|post|publish|tweet|reply|forward|share|submit|invite|accept|decline)\b/i;
const VERB = /^(?:permanently |now )?(send|post|publish|reply|forward|share|submit|invite|delete|remove|erase|empty|buy|order|pay|book|run|uninstall|save|move|rename|replace)\b/i;

const MANY = /\b(\d[\d.,]*) ((?:files?|folders?|e-?mails?|messages?|items?|photos?|pictures?|rows?|tasks?|events?|programs?|apps?|tabs?|notes?))\b/i;

/**
 * What a question is about, so that nobody says yes to it by habit.
 * @param given 'lost', 'money', 'out' or 'plain', when whoever asks knows better
 * @returns { kind, text, yes } the kind of risk, the words above the question, and what the button says
 */
export function riskOf(question, given = '') {
  // What is written in quotes is somebody's text and says nothing, unless it is the name of a button.
  const bare = question.replace(/“[^”]*”|"[^"]*"/g, ' '), about = /^(?:click|press)\b/i.test(question) ? question : bare;
  const kind = ['lost', 'money', 'out', 'plain'].includes(given) ? given : LOST.test(about) ? 'lost' : MONEY.test(about) ? 'money' : OUT.test(about) ? 'out' : 'plain';
  const text = {
    lost: /\bpermanent|\bfor good\b|recycle bin/i.test(bare) ? 'This can’t be undone' : 'This removes something',
    money: 'This costs money',
    out: 'Other people will see this',
    plain: /^run\b/i.test(question) ? 'This runs a command on your PC' : 'I need your okay',
  }[kind];
  if (/keep going\?$/i.test(question)) return { kind: 'money', text: 'You’ve reached your limit', yes: 'Keep going' };
  const verb = VERB.exec(question)?.[1].toLowerCase(), what = kind === 'lost' && MANY.exec(bare); // what is lost for good is counted on the button
  return { kind, text, yes: verb ? `${verb[0].toUpperCase()}${verb.slice(1)}${verb === 'run' ? ' it' : what ? ` ${what[1]} ${what[2]}` : ''}` : 'Yes, do it' };
}

const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();

/**
 * What to offer under the text box: what was typed before, then what suits the program in front, then general ideas.
 * @returns at most `max` of them, only those with every word begun so far
 */
export function suggest(typed, { recent = [], fitting = [], ideas = [], max = 4 } = {}) {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  const seen = new Set([plain(typed)]);
  const out = [];
  for (const s of [...(words.length ? recent : []), ...fitting, ...ideas]) {
    const p = plain(s), have = p.split(' ');
    if (seen.has(p) || !words.every((w) => have.some((h) => h.startsWith(w)))) continue;
    seen.add(p);
    out.push(s);
    if (out.length === max) break;
  }
  return out;
}

/** Only the scheduler can request a decision. A job's progress text may
 * contain arbitrary labels from the document or window being read. */
export function jobStatus({ state, phase }) {
  if (state !== 'background' && state !== 'waiting') return state;
  return phase || state;
}

/** Jobs that wait behind the one he is doing. */
export const behind = (jobs) => jobs.filter((j) => j.state === 'waiting' || j.state === 'background').length;

/** "Drawing a cat" is drawing, whatever the state is called. */
export const isDrawing = (state, detail) => state === 'drawing' || (state === 'acting' && /^(?:drawing|sketching|painting)\b/i.test(detail || ''));

const SHORT = /^(?:yes|yeah|yep|no|nope|ok|okay|sure|stop|cancel|never ?mind|go on|go ahead|continue|do it|please|thanks?(?: you)?|that one|the (?:first|second|third|last) one)\b/i;
/**
 * What somebody asked, as the title over what comes of it: "Fill in my worksheet".
 * @returns '' for what is only an answer or an order to go on, as that says nothing about the matter
 */
export function titleOf(asked = '') {
  const said = String(asked).replace(/\s+/g, ' ').trim().replace(/^(?:hey |ok |okay )?bob\b[,.!]?\s*/i, ''), polite = /^(?:please )?(?:can|could|would|will) you (?:please |just )?(?=\w)/i;
  const words = said.replace(polite, '').replace(/^please (?=\w)/i, '').replace(polite.test(said) ? /[.?\s]+$/ : /[.\s]+$/, '');
  if (words.length < 3 || (SHORT.test(words) && words.split(' ').length < 5)) return '';
  return words[0].toUpperCase() + words.slice(1);
}

/** Over the title of an answer: "Done in 0:42 · 5 steps" for work, nothing for what took no time, and no "done" for what was not. */
export function endText({ ms = 0, steps = 0, words = '' } = {}) {
  if (ms < 5000) return '';
  const how = /^(?:Stopped|Okay, (?:stopping|I won’t))/.test(words) ? 'Stopped after' : /^(?:Sorry|I (?:couldn’t|can’t|could not|cannot|didn’t))\b/.test(words) ? 'After' : 'Done in';
  return [`${how} ${clockText(ms)}`, steps > 2 && `${steps} steps`].filter(Boolean).join(' · ');
}

const LONG_QUOTE = 56;
/**
 * A question with a long path or text in it: the question stays short, and what it is about stands below in full.
 * @returns { ask, about } `about` is '' when the question is short enough as it is. Nothing is ever left out of the two.
 */
export function splitQuestion(question) {
  const about = [];
  const ask = question.replace(/“([^”]+)”/g, (all, inside) => {
    const parts = inside.split(/[\\/]/).filter(Boolean), isPath = parts.length > 2 && /^(?:[a-z]:|\\\\|~|\/|https?:)/i.test(inside);
    if (isPath ? inside.length <= 28 : inside.length <= LONG_QUOTE) return all;
    about.push(inside);
    return isPath ? `“${/^https?:/i.test(inside) ? parts[1] : parts.at(-1)}”` : `“${inside.slice(0, 38).replace(/\s+\S*$/, '')}…”`;
  });
  return { ask, about: about.join('\n') };
}

/** What stands under the question, each with a word for what it is: [{ name, text }] @param about from splitQuestion */
export const factsOf = (about) => about.split('\n').filter(Boolean).reduce((all, text) => {
  const name = /^https?:/i.test(text) ? 'Address' : /^(?:[a-z]:|\\\\|~|\/)/i.test(text) ? (/\.\w{1,5}$/.test(text) ? 'File' : 'Folder') : 'Text', last = all.at(-1);
  if (name === 'Text' && last?.name === 'Text') last.text += `\n${text}`; // one text of several lines
  else all.push({ name, text });
  return all;
}, []);

/** The line over his list of jobs: "4 under way, 1 done" */
export function jobsText(jobs) {
  const count = Object.create(null);
  for (const j of jobs) {
    const status = jobStatus(j);
    count[status] = (count[status] || 0) + 1;
  }
  const { running = 0, background = 0, attention, resume, paused, done = 0, failed = 0 } = count;
  const on = running + background, next = jobs.length - on - done - failed - (attention || 0) - (resume || 0) - (paused || 0);
  return [attention && `${attention} ${attention === 1 ? 'needs' : 'need'} you`, resume && `${resume} ready to resume`,
    on && `${on} under way`, paused && `${paused} paused`, next && `${next} waiting`, done && `${done} done`, failed && `${failed} didn’t work`].filter(Boolean).join(', ');
}

/** An answer as plain words with what its card says, for a copy or a card of its own. */
export function wordsOf(text, card) {
  if (card?.type === 'jobs') return [text, ...card.items.map((i) => [`### ${i.title}`, ...i.lines.map((l) => `- ${l.text}${l.more ? `: ${l.more}` : ''}${l.best ? ` (${l.best})` : ''}`)].join('\n'))].filter(Boolean).join('\n\n');
  if (card?.type === 'changed' && card.rows.length > 1) return [text, card.rows.map((r) => `${r.name}: ${r.now}${r.was === undefined ? '' : `, before ${r.was}`}`).join('\n'), card.more ? `And ${card.more} more` : ''].filter(Boolean).join('\n');
  if (card?.type === 'critic') return [text, [card.score && `${card.score} out of 10, an opinion`, ...card.points.map((p) => `${p.name}: ${p.words}${p.why ? `, ${p.why}` : ''}`)].filter(Boolean).join('\n'), card.findings.map((f, i) => `${i + 1}. ${f.place ? `${f.place}: ` : ''}${f.what}.${f.fix ? ` ${f.fix}.` : ''}`).join('\n')].filter(Boolean).join('\n\n');
  if (card?.type === 'news') return [text, card.items.map((t, i) => `${i + 1}. ${t}`).join('\n'), card.source].filter(Boolean).join('\n\n');
  return text;
}

/** How long an answer stays when nobody is reading it: as long as it takes to read, whatever its length. */
export const lingerFor = (words, { more = false, bad = false } = {}) => Math.max(more ? 9000 : 4200, words.length * 95) + (bad ? 6000 : 0);
