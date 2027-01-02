'use strict';
// What people say about several things at once, as far as the words alone make it plain: that a wish is made of several,
// that something should go on behind their own work, and what should become of one of the jobs.
const { remembered, understood } = require('../later');
const { ORDER } = require('../jobs');
const { opening } = require('./opening');
const { starts } = require('./wishes');
const { unquoted } = require('./clauses');

const HEY = '(?:(?:ok(?:ay)?|hey|and|so|now|alright|bob|please|can you|could you|would you)[, ]+)*';
const DOING = "(?:work(?:ing)?|writ(?:e|ing)|typ(?:e|ing)|busy|gam(?:e|ing)|play(?:ing)?|stud(?:y|ying)|read(?:ing)?|watch(?:ing)?|cook(?:ing)?|eat(?:ing)?|do(?:ing)? (?:something else|other (?:things|stuff)|my own (?:thing|stuff)|my (?:homework|work|thing))|us(?:e|ing) (?:my|the) (?:computer|pc|mouse)|in (?:a|my|the) (?:meeting|call|class|lesson|shower|kitchen)|on (?:the phone|a call|a break|my break)|at lunch|away|out|gone|asleep|sleep(?:ing)?|having (?:lunch|dinner|breakfast|a coffee|a break)|driv(?:e|ing))";
const WHILE = `while i(?:'m| am| keep| carry on| go on)? ?${DOING}(?: [^,]{1,30}?)?`;
const TOGETHER = '(?:(?:all )?at the same time|(?:all )?at once|in parallel|side by side|simultaneously|together)';
const BEHIND = 'in the background|behind (?:my|the) (?:windows?|work)|without (?:taking|using|touching|moving) (?:the|my) (?:mouse|screen|keyboard)';

const FIRST = new RegExp(`^${HEY}(?:(${BEHIND})|(${WHILE}))[,:]? +${HEY}(.+)$`, 'i');
const LAST = new RegExp(`^${HEY}(.+?),? (?:(${BEHIND})|(${WHILE}))$`, 'i');
const ALL = new RegExp(`^${HEY}(?:do|start|work on|handle|take care of|get going on|run) (?:these|the following|all (?:of )?(?:these|this)|this|both(?: of these)?)(?: (?:things|jobs|tasks))?(?: for me)?(?:,? ${TOGETHER})?\\s*[:,]\\s*(.+)$`, 'i');
const ALL_FIRST = new RegExp(`^${HEY}${TOGETHER}\\s*[:,]\\s*(.+)$`, 'i');
const ALL_LAST = new RegExp(`^${HEY}(.+?),? ${TOGETHER}$`, 'i');

const IT = '(?:that|this|it|the (?:task|job|rest))';
const MOVE = new RegExp(`^${HEY}(?:(?:do|finish|continue|keep doing|carry on with|go on with|move|put|take|run) ${IT} (?:in|to|into) the background|(?:let me|i(?:'d| would) like to|i need to|i want to) (?:use|have) my (?:computer|pc|mouse|screen)(?: back)?(?: (?:while you (?:work|do that|do it|finish)|now|again|meanwhile))?|(?:give me|i need) my (?:mouse|computer|pc|screen) back|work in the background|go (?:to|into) the background|get out of my way)$`, 'i');
const TAKE = new RegExp(`^${HEY}(?:you can (?:have|use|take) (?:the|my) (?:mouse|computer|pc|screen)(?: now)?|(?:the|my) (?:mouse|computer|pc) is (?:yours|free)(?: now)?|your turn(?: now)?|i'm (?:taking a break|away|done here|stepping away)(?:,? (?:go ahead|your turn|carry on))?)$`, 'i');
const SHOW = new RegExp(`^${HEY}(?:(?:show|let) me (?:see )?(?:what you(?:'re| are) (?:doing|working on|up to)|(?:the|your) (?:workshop|jobs?|tasks? you(?:'re| are) (?:doing|on)|work|crew|progress)|everything you(?:'re| are) (?:doing|working on))|open (?:the|your) workshop|(?:show me )?the workshop)$`, 'i');

const NAMED = "(?:the |that |my |your )?(.+?)(?: (?:job|task|one|work|search|research|thing))?";
const HOLD = new RegExp(`^${HEY}(?:pause|hold|put on hold|suspend|freeze) ${NAMED}(?: on hold| for now| for a (?:moment|minute|while))?$`, 'i');
const GO_ON = new RegExp(`^${HEY}(?:resume|unpause|continue|carry on with|go on with|pick up) ${NAMED}(?: again| now)?$`, 'i');
const STOP = new RegExp(`^${HEY}(?:stop|cancel|drop|forget|abort|kill|scrap) ${NAMED}$`, 'i');
const SOONER = new RegExp(`^${HEY}(?:do |start |finish )?${NAMED} (?:first|before the (?:others?|rest)|is (?:more|most) (?:important|urgent))$`, 'i');
const RETRY = new RegExp(`^${HEY}(?:(?:re)?try|have another go at|give) (?:(?:it|that) (?:again|another (?:go|try))|${NAMED} (?:again|once more|another (?:go|try)))$`, 'i');
// "Have another go at the grades", "retry the grades", "try again".
const RETRY_TOO = new RegExp(`^${HEY}(?:(?:have|take) another (?:go|try|shot|stab) at|retry) ${NAMED}$|^${HEY}(?:try (?:again|once more)|have another (?:go|try)|give it another shot)$`, 'i');
const KEEP = new RegExp(`^${HEY}(?:save|open|put|turn|export|make|get|give me|show me|store|keep|download) (?:me )?(?:(that|it|this)(?: (?:report|one))?|(?:the|that|this|my|your) (.+?)) (?:as|in|into|to)(?: (?:a|an|my|the))? ?(?:(?:microsoft |ms )?(word|excel|powerpoint)(?: (?:document|doc|file|sheet|workbook|spreadsheet))?|(document|doc|spreadsheet|sheet|workbook|pdf|text file))(?: (?:file|document))?(?: for me)?$`, 'i');
const MAKE = new RegExp(`^${HEY}(?:make|create|give me|get me)(?: me)? (?:an? |my )?(?:(?:microsoft |ms )?(word|excel)(?: (?:document|doc|file|sheet|workbook|spreadsheet))|(document|doc|spreadsheet|workbook|pdf|text file)) (?:of|out of|from|with) (?:(that|it|this)|the (results?|report|research|comparison|findings))(?: for me)?$`, 'i');
const TELL = /^(?:(?:ok(?:ay)?|hey|and|so|now|bob|please|can you|could you)[, ]+)*(?:tell|ask) (?:the |that )?(.+?) (?:job|task|one|search|research)(?: to)?[, ]+(.+)$/i;
const FOR = /^(?:(?:ok(?:ay)?|hey|and|so|now|bob|please)[, ]+)*(?:for|about|on|with|in) (?:the |that )(.+?) (?:job|task|one|search|research)[, ]+(.+)$/i;
const EVERYTHING = /^(?:everything|all(?: of (?:it|them|that))?|(?:all )?(?:the |your )?(?:jobs|tasks|work|others?)|them(?: all)?)$/i;

// What he brought before is shown, told or copied again; it is not looked up a second time.
const BROUGHT = '(report|research|findings|results?|comparison)', ABOUT = '(?: (?:on|about|of|from|for|into) (.{2,60}))?';
const RECALL = [
  ['show', new RegExp(`^${HEY}(?:show|open|bring up|pull up|get)(?: me)?(?: back)? (?:the|that|my|your) ${BROUGHT}${ABOUT}(?: again)?$`, 'i')],
  ['show', new RegExp(`^${HEY}(?:show|open|bring up|pull up|get)(?: me)?(?: back)? (?:the|that|my|your) (.{2,50}?) ${BROUGHT}(?: again)?$`, 'i'), true],
  ['copy', new RegExp(`^${HEY}copy (?:the|that|my|your) ${BROUGHT}${ABOUT}$`, 'i')],
  ['copy', new RegExp(`^${HEY}copy (?:the|that|my|your) (.{2,50}?) ${BROUGHT}$`, 'i'), true],
  ['tell', new RegExp(`^${HEY}(?:read|tell)(?: me)? (?:the|that|your) ${BROUGHT}${ABOUT}(?: again)?$`, 'i')],
  ['tell', new RegExp(`^${HEY}(?:is|are) (?:the|that|your) ${BROUGHT}${ABOUT} (?:done|ready|finished|in)(?: yet)?$`, 'i')],
  ['tell', new RegExp(`^${HEY}(?:is|are) (?:the|that|your) (.{2,50}?) ${BROUGHT} (?:done|ready|finished|in)(?: yet)?$`, 'i'), true],
  ['tell', new RegExp(`^${HEY}what (?:did|have) you (?:find|found|learn|learned|learnt|got|get)()(?: out)?${ABOUT}(?: again)?$`, 'i')],
];
// Research that says all it needs: it goes on beside whatever they do, and ends in a report.
const STUDY = new RegExp(`^${HEY}(?:i(?:'d| would) like you to |i (?:want|need) you to |help me )?(?:(?:research|investigate|do (?:some |a bit of |a little )?(?:deep |thorough |proper )?research (?:on|about|into)|find out (?:everything|all(?: there is)?) about) (.{6,})|(?:write|make|prepare|put together|give me|do|get me)(?: me)? (?:an? )?(?:(?:short|brief|detailed|full|quick|thorough|proper|research) )*report (?:on|about|comparing) (.{6,}))$`, 'i');
// Something that is here, that was talked about, or that has to be done with it afterwards is not for the web alone.
const HERE = /\b(?:this|that|these|those|it|them|here|ours?|my|mine|your?|we|ones?|others?|last|latter|screen|page|tab|window|files?|folders?|documents?|docs?|(?:spread)?sheets?|slides?|inbox|calendar|clipboard|meeting|attached|selected|open|click|excel|word|powerpoint|outlook)\b|[,;]? (?:and|then|,) (?:then |also )?(?:e-?mail|send|put|save|book|buy|order|add|schedule|post|text|call|message|print|remind|upload|fill|set|play|type|paste|insert|draw|show|make|create|build)\b/i;

const plain = remembered((text) => text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/(?<!\b(?:say|says|saying|read|reads|write|with|a|an|big|add|the words?)),? (?:please|bob|thanks|thank you)$/i, '').trim());
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** How many things to do are in these words: "sort my downloads, find a hotel and write a letter" has three. */
function orders(text) {
  const parts = unquoted(text).split(/\s*[;\n]\s*|\s*,\s*(?:(?:and|then|also)\s+)*|\s+and (?:then |also )?|\s+then\s+/i).map((p) => p.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean);
  return parts.filter((p) => ORDER.test(p)).length;
}

/** "Find the photo with the cat in the background": there it is where something is, and no way of working. */
const PICTURED = /\b(?:photos?|pictures?|images?|pics?|videos?|films?|scenes?|drawings?|wallpapers?|colou?rs?)\b/i;
/** What needs the mouse, a moment on the screen, or is done at once anyway. */
const AT_ONCE = /^(?:play|pause|resume|mute|unmute|skip|open (?:youtube|netflix|spotify)|remind|set (?:a|an|the) (?:timer|alarm)|turn|show|tell|keep|leave|stay|stop|put on|draw|paint)\b/i;

/**
 * @returns { act: 'split', text } several things, or { act: 'behind', text } one that should not need their screen;
 *   { act: 'move' | 'take' | 'show' }; { act: 'recall', how: 'show' | 'tell' | 'copy', name, what } something he brought before; { act: 'save', name, this, told: the one just told, as } a result as a file; { act: 'study', text } research that needs nothing of theirs; { act: 'pause' | 'resume' | 'drop' | 'first' | 'tell', name, text }, where `name` may be '' for all; or null
 */
function read(text) {
  const said = reading(text);
  // "Pause the music, look up the flights and write a list" is no word about a job with that long a name.
  return said?.name && ['pause', 'resume', 'drop', 'first'].includes(said.act) && /[,;] (?:and |then )?\w+|\band (?:then )?(?:write|make|find|look|search|draft|check|create|tell|open)\b/i.test(said.name) ? null : said;
}
const reading = understood((text) => {
  // "I'm going to keep writing here, so don't get in my way. Compare the two contracts": nothing of it at their mouse.
  const open = opening(text, starts);
  if (open.behind && ORDER.test(open.text) && !AT_ONCE.test(open.text)) return orders(open.text) > 1 ? { act: 'split', text: capital(String(text).trim()), background: true } : { act: 'behind', text: capital(open.text.trim()) };
  const t = plain(text);
  for (const [act, re] of [['move', MOVE], ['take', TAKE], ['show', SHOW]]) if (re.test(t)) return { act };
  const all = ALL.exec(t) || ALL_FIRST.exec(t) || ALL_LAST.exec(t);
  if (all && orders(all[1]) > 1) return { act: 'split', text: capital(all[1]) };
  const first = FIRST.exec(t), last = !first && LAST.exec(t), job = first?.[3] || last?.[1];
  if (job && ORDER.test(job) && !AT_ONCE.test(job) && job.split(/\s+/).length > 2) {
    if (orders(job) > 1) return { act: 'split', text: capital(job), background: true };
    if (!(last?.[2] && PICTURED.test(job))) return { act: 'behind', text: capital(job) };
  }
  const about = (act, m, extra = {}) => ({ act, name: EVERYTHING.test(m[1]) ? '' : m[1], ...extra });
  const told = TELL.exec(t) || FOR.exec(t);
  if (told) return about('tell', told, { text: told[2] });
  const made = MAKE.exec(t), keep = made ? [made[0], made[3], made[4], made[1], made[2]] : KEEP.exec(t), as = keep && { word: 'docx', document: 'docx', doc: 'docx', excel: 'xlsx', spreadsheet: 'xlsx', sheet: 'xlsx', workbook: 'xlsx', pdf: 'pdf', 'text file': 'txt' }[(keep[3] || keep[4]).toLowerCase()];
  if (as) return { act: 'save', name: keep[2] || '', this: /^this$/i.test(keep[1] || ''), told: !!keep[1] || (!made && /\b(?:that|this) (?:table|list|summary|answer)\b/i.test(keep[0])), as };
  const retry = RETRY.exec(t) || RETRY_TOO.exec(t);
  if (retry) return { act: 'again', name: !retry[1] || /^(?:it|that)$/i.test(retry[1]) ? '' : retry[1] };
  for (const [act, re] of [['first', SOONER], ['pause', HOLD], ['resume', GO_ON], ['drop', STOP]]) {
    const m = re.exec(t);
    if (m) return about(act, m);
  }
  for (const [how, re, first] of RECALL) {
    const m = re.exec(t);
    if (m) return { act: 'recall', how, name: (first ? m[1] : m[2]) || '', what: ((first ? m[2] : m[1]) || '').toLowerCase() };
  }
  if (STUDY.test(t) && !HERE.test(t.replace(new RegExp(`^${HEY}(?:i(?:'d| would) like you to |i (?:want|need) you to |help me )?(?:make|write|give me|get me|put together)?(?: me)?`, 'i'), ''))) return { act: 'study', text: capital(t.replace(new RegExp(`^${HEY}`, 'i'), '')) };
  return null;
});

const SMALL = new Set(['the', 'a', 'an', 'my', 'of', 'for', 'to', 'in', 'on', 'and', 'with', 'one', 'job', 'task', 'that', 'this']);
const words = (s) => String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((w) => !SMALL.has(w)) || [];
const stem = (w) => w.replace(/(?:ies|es|s|ing|ed)$/, '');

/** The job that is meant by a few words, or null when none or more than one fits as well. */
function meant(name, jobs) {
  const want = words(name).map(stem);
  if (!want.length) return null;
  const score = (j) => {
    const title = words(j.title).map(stem), all = words(`${j.title} ${j.text}`).map(stem);
    if (!want.every((w) => all.includes(w))) return 0;
    const was = words(/^(.+?) into /i.exec(j.title)?.[1] || '').map(stem); // “essay into slides” is slides, and the essay itself comes before it
    return 1 + want.filter((w) => title.includes(w)).length - (want.every((w) => was.includes(w)) ? 0.5 : 0);
  };
  const rated = jobs.map((j) => ({ j, s: score(j) })).filter((r) => r.s).sort((a, b) => b.s - a.s);
  return rated.length && rated[0].s > (rated[1]?.s || 0) ? rated[0].j : null;
}

module.exports = { read, orders, meant };
