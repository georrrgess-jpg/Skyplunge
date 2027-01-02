'use strict';
// What somebody wants done with their code, understood without a model. Only sentences that can hardly mean anything else are
// taken: "which branch am I on" is, "which branch of the bank is open" is not. The ones marked `near` could be about other
// things too, such as "commit this" or "run the tests", and count only while they are at their code.
const { remembered } = require('../later');

const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|so|and|now|please|bob|well|can you|could you|would you|will you|i want you to|i'd like you to|i need you to|let's|just|go ahead and|quickly|then)[,.! ]+)+/i;
const AFTER = /(?:[, ]+(?:please|bob|for me|thanks|thank you|now|right now|quickly|real quick))+$/i;
// The project itself is found by ./which.js, so here it only gets in the way.
const PLACE = /,? (?:in|for|of|from|on) (?:(?:my|the|this|our) )?(?:["“]?[\w.@-]+["”]? )?(?:project|repo(?:sitory)?|code(?: ?base)?|git repo(?:sitory)?)(?: here)?$/i;
const FILE = '["“`]?([\\w@./\\\\-]*[\\w-]+\\.\\w{1,8}|\\.[\\w.-]+)["”`]?', NAME = '["“`]?([\\w][\\w./#-]*)["”`]?', CHANGES = '(?:(?:open|local|uncommitted|current|latest|own) )?(?:changes?|edits?|work|modifications?)';
const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, n = (s) => (s ? COUNT[s.toLowerCase()] || Number(s) || 1 : 1);
const nums = 'one|two|three|four|five|six|seven|eight|nine|ten|\\d{1,2}';
const x = (s, flags = 'i') => new RegExp(`^(?:${s})$`, flags);

/** [pattern, what it means, near]. The first that fits counts. */
const RULES = [
  [x('(?:what(?:\'s| is) the |show (?:me )?the |check the )?git status'), () => ({ do: 'status' })],
  [x('(?:what|which) (?:git )?branch (?:am i|are we)(?: currently)?(?: working)?(?: on| in)?(?: right)?|what(?:\'s| is) (?:my|the) current (?:git )?branch|on (?:what|which) branch am i'), () => ({ do: 'branch' })],
  [x('(?:is|did i|have i) (?:everything|all|it all|all of it)?(?: is)? ?(?:been )?(?:committed|commit(?: everything)?|pushed|push(?: everything)?)(?: everything| yet| already)*|(?:do i have|are there|is there)(?: any(?:thing)?| still)* (?:uncommitted|unpushed|not committed) ?(?:changes|commits|files|work)?|(?:is there )?anything (?:left |still )?to (?:commit|push)|what(?:\'s| is) (?:not committed|uncommitted)(?: yet)?'), () => ({ do: 'status' })],
  [x('(?:(?:show|list|tell)(?: me)? )?(?:all )?(?:my|the) git branches|(?:what|which) (?:git )?branches (?:do i have|are there|exist)|(?:show|list)(?: me)? (?:all )?(?:my|the) branches'), () => ({ do: 'branches' }), (t) => !/git/i.test(t)],
  [x('what (?:did|have) i (?:just )?(?:commit(?:ted)?|push(?:ed)?)(?: (today|yesterday|this week|so far))?'), (m) => ({ do: 'today', days: /yesterday/i.test(m[1]) ? 1 : /week/i.test(m[1]) ? 6 : 0 })],
  [x(`what (?:did|have) i (?:change[d]?|work(?:ed)? on|do|done)(?: (today|yesterday|this week|so far|since (?:the|my) last commit))?`), (m, t, told) => (/^what (?:did|have) i (?:do|done|work)/i.test(t) && !told ? null : { do: 'today', days: /yesterday/i.test(m[1]) ? 1 : /week/i.test(m[1]) ? 6 : 0 }), (t) => !/last commit/i.test(t)],
  [x(`(?:show|read|tell|give)?(?: me)? ?(?:what (?:are|were) )?(?:the |my )?(?:last|latest|recent|newest) ?(${nums})? ?commits?|git log|what(?:\'s| was| is) the (?:last|latest) commit`), (m) => ({ do: 'log', n: m[1] ? n(m[1]) : /commits|log/i.test(m[0]) ? 8 : 1 })],
  [x(`(?:show(?: me)? |what(?:'s| is) )?(?:the )?(?:git )?history of (?:the file )?${FILE}|who (?:last )?changed ${FILE}(?: last)?`), (m) => ({ do: 'log', file: m[1] || m[2], n: 8 })],

  [x(`(?:undo|take back|revert|uncommit) (?:my |the |that )?(?:last |latest |previous )?(${nums})? ?commits?|uncommit(?: (?:that|this|it))?`), (m) => ({ do: 'undoCommit', n: n(m[1]) })],
  [x(`(?:rename|reword|change) (?:the |my )?last commit(?: message| (?:message|text))? to ["“]?(.{3,200}?)["”]?|(?:change|fix) the (?:message|words) of (?:the |my )?last commit to ["“]?(.{3,200}?)["”]?`), (m) => ({ do: 'reword', message: m[1] || m[2] })],
  [x(`(?:oh no,? |oops,? |sorry,? )?i(?: have|'ve)?(?: just)?(?: accidentally)? committed (?:this |that |it )?(?:to|on|in) the wrong branch(?:[,.;]? (?:and )?(?:it |that |this )?(?:should (?:be|go|have (?:been|gone))|belongs|move it|was meant|was supposed to (?:be|go))? ?(?:on|to|onto|in|for)? ?(?:the )?(?:branch )?${NAME}(?: branch)?)?`), (m) => ({ do: 'moveCommit', to: m[1] || '' })],
  [x(`(?:move|put) (?:my |the |that )?last commit (?:to|on|onto) (?:the |a )?(?:new )?(?:branch )?(?:called )?${NAME}(?: branch)?`), (m) => ({ do: 'moveCommit', to: m[1] })],
  [x(`(?:git )?commit(?: (?:this|that|it|these|all|everything|all of (?:it|this)|(?:all )?(?:my|the|these|those) (?:changes|work|files|edits)))?(?: (?:as|with(?: the)? message|saying|called|and call it))[: ]+["“]?(.{3,300}?)["”]?`), (m) => ({ do: 'commit', message: m[1] }), (t) => !/^git/i.test(t)],
  [x('git commit|commit (?:this|that|it|these|all|everything|all of (?:it|this)|(?:all )?(?:my|the|these|those) (?:changes|work|files|edits))(?: to git)?'), () => ({ do: 'commit' }), (t) => !/git/i.test(t)],
  [x(`(?:un-?stage|(?:take|get|leave) ${FILE} out of (?:the|this|my) (?:next )?commit)(?: (?:all|everything|it all|them|that|this|${FILE}))?`), (m) => ({ do: 'unstage', file: m[1] || m[2] || '' })],

  [x('(?:git )?stash(?: (?:this|that|it|everything|(?:all )?my (?:changes|work)))?'), () => ({ do: 'stash' })],
  [x(`(?:put|set|lay) (?:this|everything|(?:all )?my ${CHANGES})(?: in (?:my|the) code)? aside(?: for (?:now|later))?`), () => ({ do: 'stash' }), () => true],
  [x(`(?:un-?stash|pop (?:the |my )?stash|(?:git )?stash pop|bring (?:back )?(?:my|the) stash(?:ed ${CHANGES})?(?: back)?)`), () => ({ do: 'unstash' })],
  [x(`(?:bring|get|give me) (?:my ${CHANGES} back|back my ${CHANGES})`), () => ({ do: 'unstash' }), () => true],

  [x('(?:create|make|start|open|begin|git) (?:me )?(?:a |another )?(?:new )?(?:git )?branch (?:called|named|for) ["“]?(.{2,60}?)["”]?'), (m) => ({ do: 'create', name: m[1].replace(/^(?:the|a|an) /i, '') })],
  [x(`(?:switch|go|change|move|check ?out|get)(?: me)?(?: back)?(?: over)?(?: to)? (?:the )?(?:git )?(?:branch (?:called )?${NAME}|${NAME} branch)`), (m) => ({ do: 'switch', name: m[1] || m[2] })],
  [x('(?:git )?(?:switch|checkout|check out)(?: back)?(?: to)? (main|master|develop|dev)|go back to (main|master|develop)'), (m) => ({ do: 'switch', name: m[1] || m[2] }), (t) => !/^git/i.test(t)],
  [x(`(?:delete|remove|get rid of) (?:the |my )?(?:git )?(?:branch (?:called )?${NAME}|${NAME} branch)`), (m) => ({ do: 'deleteBranch', name: m[1] || m[2] })],
  [x(`(?:bring|get) back (?:the |my )?(?:deleted )?(?:branch (?:called )?${NAME}|${NAME} branch)`), (m) => ({ do: 'lost', branch: m[1] || m[2] })],
  [x(`(?:git )?merge (?:the )?(?:branch )?${NAME}(?: branch)? (?:in|into) (?:the )?(main|master|develop|my branch|this branch|this|here|mine)(?: branch)?|git merge ${NAME}|merge (?:the )?(?:branch ${NAME}|${NAME} branch)`), (m) => ({ do: 'merge', name: m[1] || m[3] || m[4] || m[5], into: /^(?:main|master|develop)$/i.test(m[2]) ? m[2] : '' }), (t) => !/git|branch|main|master/i.test(t)],
  [x(`(?:git )?rebase (?:(?:this|it|my branch|this branch) )?(?:on|onto|on top of) (?:the )?${NAME}(?: branch)?`), (m) => ({ do: 'rebase', name: m[1] })],

  [x('(?:git )?(?:push(?: it)? (?:with )?force|force[- ]push)(?: (?:it|this|my (?:changes|branch|commits)|the branch))?(?: to (?:git ?hub|git ?lab|origin|the server))?'), () => ({ do: 'push', force: true })],
  [x('git push|push(?: (?:this|it|that|everything|(?:my|the|these|this) (?:changes|commits?|branch|code|work)))? to (?:git ?hub|git ?lab|bitbucket|origin|the (?:server|remote|repo))|push (?:my|the|these|this|that) (?:last )?(?:commits?|branch)'), () => ({ do: 'push' })],
  [x('push(?: (?:this|it|that|everything|my (?:changes|code|work)))?'), () => ({ do: 'push' }), () => true],
  [x('git pull|(?:pull|get|fetch) (?:the )?(?:latest|newest|new) (?:commits|code|changes|version) from (?:git ?hub|git ?lab|origin|the (?:server|remote|repo))|pull from (?:git ?hub|git ?lab|origin|the (?:server|remote))'), () => ({ do: 'pull' })],
  [x('pull(?: (?:it|(?:the )?(?:latest|newest|new)(?: (?:changes|commits|code|version))?))?'), () => ({ do: 'pull' }), () => true],

  [x('(?:explain|show(?: me)?|tell me about|what(?:\'s| is| are)|describe) (?:the |this |these |my )?(?:(?:git|merge) )?conflicts?(?: about)?|why (?:is there|are there|do i have|did i get) (?:a |any )?(?:(?:git|merge) )conflicts?'), () => ({ do: 'conflicts' }), (t) => !/git|merge/i.test(t)],
  [x('(?:re)?(?:solve|settle|fix|sort out|deal with) (?:the |this |these |my |all (?:the )?)?(?:(?:git|merge) )?conflicts?'), () => ({ do: 'settle' }), (t) => !/git|merge/i.test(t)],
  [x(`(?:take|keep|use) (?:(my|mine|our|ours)|their|theirs)(?: version| side)? (?:in|for|of) (?:the )?(?:file )?${FILE}`), (m) => ({ do: 'take', side: m[1] ? 'ours' : 'theirs', file: m[2] }), () => true],
  [x('(?:stop|abort|cancel|quit) (?:the |this )?(?:git )?(merge|rebase|cherry-?pick)(?:ing)?'), () => ({ do: 'stop' }), (t) => !/git|rebase|cherry|abort/i.test(t)],
  [x('(?:finish|complete|continue|conclude) (?:the |this )?(?:git )?(merge|rebase|cherry-?pick)'), () => ({ do: 'finish' }), (t) => !/git|rebase|cherry/i.test(t)],

  [x(`(?:git )?tag (?:this as(?= )|it as(?= )|this(?= v?\\d)|it(?= v?\\d)|the last|this (?:commit|version|state|release)|the last commit|the current commit)(?: as| with)? ${NAME}`), (m) => ({ do: 'tag', name: m[1] }), (t) => !/git|commit|version|release|\bv?\d+\.\d/i.test(t)],
  [x(`(?:delete|remove) the (?:git )?tag ${NAME}`), (m) => ({ do: 'tag', name: m[1], drop: true }), (t) => !/git/i.test(t)],
  [x(`(?:throw away|discard|drop|revert|undo|get rid of) (?:all )?(?:of )?my (?:uncommitted|local) (?:changes|edits|work)(?: (?:in|to) (?:the file )?${FILE})?`), (m) => ({ do: 'discard', file: m[1] || '' })],
  [x(`(?:throw away|discard|drop|revert) (?:all )?(?:of )?(?:my|the|these) ${CHANGES}(?: (?:in|to) (?:the file )?${FILE})?|git reset --hard|go back to (?:the |my )?last commit`), (m) => ({ do: 'discard', file: m[1] || '' }), (t) => !/git|commit/i.test(t)],
  [x(`(?:git )?reset(?: --hard| hard)? to (?:commit )?(HEAD[~^]\\d*|[\\da-f]{7,40}|v\\d[\\w.-]*)`), (m) => ({ do: 'goBack', to: m[1] })],
  [x(`(?:oh no,? |oops,? )?(?:i(?: have|'ve)?(?: just)?(?: accidentally)? (?:lost|reset away|deleted) (?:my|a|some|all my|the last) commits?|(?:find|rescue|recover|restore|get back|bring back) (?:my|the) (?:lost|missing|deleted) commits?)(?: (?:by (?:accident|mistake)|with a (?:hard )?reset))?`), () => ({ do: 'lost' })],
  [x(`(?:oh no,? |oops,? )?i(?: have|'ve)?(?: just)?(?: accidentally)? deleted (?:the |a )?(?:file )?(?:called )?(?:${FILE}|(file))(?: (?:by (?:accident|mistake)|accidentally))?(?:[,.;]? (?:can you )?(?:get|bring) it back)?`), (m) => ({ do: 'restore', file: m[1] || '' }), () => true],
  [x(`(?:restore|recover|bring back|get back) (?:the )?(?:deleted )?(?:file )?${FILE} from git|(?:restore|recover|bring back) the file ${FILE} (?:that )?i deleted`), (m) => ({ do: 'restore', file: m[1] || m[2] }), (t) => !/git/i.test(t)],
  [x('(?:start using git|start keeping this with git|git init|make this a git repo(?:sitory)?)(?: here| for this| in this folder)?'), () => ({ do: 'begin' })],

  [x('(?:find (?:out )?)?(?:the |which |what )commit (?:that )?(?:broke|made) (?:it|this|that|the (?:tests?|build)|my (?:tests?|code))(?: fail)?(?:[,;.]? (?:it|they) (?:still )?worked (?:in|at|with) ([\\w./-]+))?|(?:when|since when) (?:did|do|does|is|are) (?:the |this |my )?(?:tests?|build) (?:start |begin )?(?:to )?(?:fail(?:ing)?|break(?:ing)?)|which commit (?:is to blame|did (?:this|that))|git bisect'), (m) => ({ do: 'hunt', good: m[1] || '' })],
  [x('(?:re-?)?run (?:the|my|all|all the|all my|its|those|these)(?: (?:unit|whole))? ?tests?(?: suite| again| once more)*|do (?:the|my|all|all the) tests (?:still )?(?:pass|work|run)|(?:are|is) (?:the|my) tests? (?:green|passing|still passing)|test (?:my|the|this) (?:code|project|repo)|(?:unit|npm) ?tests?(?: again)?'), () => ({ do: 'run', name: 'test' }), () => true],
  [x('(?:build|compile) (?:my|the|this) (?:project|code|repo|app)|run (?:the|a|my) build(?: again)?|does (?:it|this|my (?:project|code)) (?:still )?(?:build|compile)'), () => ({ do: 'run', name: 'build' }), () => true],
  [x('run (?:the |a |my )?(?:linter|lint|eslint)(?: again)?|lint (?:my|the|this) (?:code|project)'), () => ({ do: 'run', name: 'lint' }), () => true],
  [x('(?:run )?npm run ([\\w:.-]{2,40})'), (m) => ({ do: 'run', name: m[1] })],
  [x('(?:why|how come) (?:does|do|did|is|are) (?:this|the|my|that|these|those)(?: unit| last| [\\w-]+)? (?:tests?|build|test run) (?:fail(?:ing|ed)?|break(?:ing)?|not (?:pass(?:ing)?|work(?:ing)?)|red)|what(?:\'s| is) wrong with (?:this|the|my|these|those) (?:tests?|build)|why (?:doesn\'t|does not|don\'t|won\'t) (?:this|the|my|these) (?:tests?|build) (?:pass|work)'), () => ({ do: 'why' }), () => true],
  [x('(?:fix|repair) (?:the|this|my|these|those|all)(?: the)? ?(?:(?:failing|broken|red) )?(?:unit )?(?:tests?|build)|make (?:the|my) tests? (?:pass|green)(?: again)?'), () => ({ do: 'why', fix: true }), () => true],
  [x('(?:explain|what(?:\'s| is| does)|why do i get|fix|what about) (?:this|that|the) (?:error|exception|stack ?trace|traceback|crash)(?: message)?(?: mean| here| about)*|what went wrong(?: here| there)?|why (?:did|does) (?:this|that|it) (?:fail|crash|break)'), (m, t) => ({ do: 'error', fix: /^fix/i.test(t) }), () => true],

  [x('(?:where|in (?:which|what) file) (?:is|are|do(?:es)?|did) (?:we |i |it |you )?(?:the |my |our |a )?(.{2,80}?) (handled|defined|implemented|used|called|done|checked|validated|computed|calculated|created|loaded|saved|stored|sent|parsed|rendered|configured|set up|declared|written|fetched|set|read|made|happen(?:ing)?|live|come from|get called)'), (m) => ({ do: 'where', what: /^(?:used|called|get called)$/i.test(m[2]) ? m[1] : `${m[1]} ${/^(?:validated|created|loaded|saved|stored|sent|parsed|rendered|fetched|checked|calculated|computed)$/i.test(m[2]) ? m[2] : ''}`.trim(), used: /^(?:used|called|get called)$/i.test(m[2]) }), () => true],
  [x('(?:find|search(?: for)?|look for|locate) (?:where )?(?:the )?(.{2,80}?) in (?:my|the|this|our) (?:source )?(?:code|code ?base|source)|search (?:my|the|this) (?:code|code ?base|repo(?:sitory)?) for (.{2,80})'), (m) => ({ do: 'where', what: m[1] || m[2] })],
  [x(`(?:check|validate|look over|is there anything wrong (?:with|in)|what(?:'s| is) wrong (?:with|in)|is) (?:my|the|this|our|all my) ((?:docker[- ]?)?compose file|docker[- ]compose(?:\\.ya?ml)?|docker ?file|(?:github |gitlab )?(?:ci )?(?:workflow|actions|ci|pipeline) (?:files?|config)|(?:github|gitlab) (?:workflows?|actions|pipeline)|(?:launch|tasks|package)[. ]json|crontab|requirements(?:\\.txt| file)|\\.?git ?ignore)(?: (?:file|config))?(?: (?:okay|ok|right|correct|valid|for (?:mistakes|errors|problems)))?`), (m, t) => (/^is (?!there)/i.test(t) && !/(?:okay|ok|right|correct|valid)$/i.test(t) ? null : { do: 'check', kind: m[1] })],
  [x(`(?:(?:what does|explain|when does|check|what(?:'s| is)) (?:this |the )?cron(?:tab)? ?(?:job|line|expression|schedule)?:? )?["“\`]?((?:[\\d*][\\d*/,-]* ){4}(?:[\\d*][\\d*/,-]*|[a-z]{3}(?:[-,][a-z]{3})*))["”\`]?(?: (?:mean|run|do|stand for|in cron))*`), (m, t) => (/cron/i.test(t) ? { do: 'check', cron: m[1], free: true } : null)],
  [x(`(?:what does|explain|check) (?:this |the )?(?:regex|regexp|regular expression|pattern):? ["“\`]?(\\S.{1,300}?)["”\`]?(?: (?:mean|match|do|find))?`), (m) => (/[\\\\\[\](){}^$*+|]/.test(m[1]) ? { do: 'check', regex: m[1], free: true } : null)],
  [x('(?:explain|describe|give me an overview of|summari[sz]e|tell me about|what does|what(?:\'s| is)|how is) (?:this|my|the) (?:repo(?:sitory)?|code ?base)(?: do| about| for| built| organi[sz]ed)*'), () => ({ do: 'look' })],
  [x('(?:explain|describe|give me an overview of) (?:this|my|the) (?:code )?project|how (?:do|can) i (?:run|build|start|test) (?:this|my|the) (?:code|project|app)|what does (?:this|my) (?:code|project) do'), () => ({ do: 'look' }), () => true],
];

// Something is to be changed in their code, in so many words.
const CHANGE = /^(?:fix|change|add|make|rename|remove|delete|replace|refactor|implement|write|update|extract|move|clean up|simplify|speed up|convert|handle|validate|log|cache|sort|translate|support)\b.{6,}/i;
const IN_CODE = /\b(?:in|to|from|of) (?:my|the|this|our) (?:code|code ?base|repo(?:sitory)?|source(?: code)?)\b/i;

const plain = remembered((text) => String(text).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(POLITE, '').replace(AFTER, '').trim());

/**
 * @param o { names: how the project that they named is called, so that "in shop" is not taken for a part of the wish }
 * @returns { do, …, near: true when it may be about something else } or null
 */
function understand(text, { names = [] } = {}) {
  let t = plain(text);
  if (!t || t.length > 400) return null;
  const whole = t, told = PLACE.test(t); // then it is about their code, whatever is in front
  t = t.replace(PLACE, '');
  for (const name of names) t = t.replace(new RegExp(`,? (?:in|for|of|on|from|to) (?:my |the |our )?["“]?${name.replace(/[^\p{L}\p{N}]+/gu, '[-_. ]?')}["”]?$`, 'iu'), '');
  if (names.length && /^(?:my |the )?$/.test(t)) return null;
  for (const [re, make, near] of RULES) {
    const m = re.exec(t), wish = m && make(m, t, told || names.length > 0);
    if (wish) return { ...wish, ...(near?.(t) && !told && !names.length ? { near: true } : {}) };
  }
  if (CHANGE.test(whole) && !/\b(?:commit|branch|e-?mail|document|slides?|spreadsheet|picture|photo)\b/i.test(whole) && (IN_CODE.test(whole) || (names.length && whole.length > 14))) return { do: 'fix', wish: whole };
  return null;
}

module.exports = { understand, plain };
