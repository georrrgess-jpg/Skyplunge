'use strict';
// What somebody says who wants an honest opinion, or who answers one: “be a strict critic of this essay”, “what would you
// improve about these slides”, “rate my beat”, “tear it apart, be honest”, “is this good enough for a client”, “fix the first
// two”, “why only a 5 for structure”. The order of the words is free; what decides is a word for judging and a thing that can
// be judged. “Rate this movie” and “what’s wrong with this printer” are for others.
const { understood } = require('../later');
const { Opened } = require('../opening');
const { SAME, KINDS, kindOf } = require('./rubrics');

const clean = (s) => String(s || '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|hi|ok(?:ay)?|so|now|well|please|bob|and|also|then|alright|honestly|seriously),? )+/i;
const ASKS = /^(?:(?:can|could|would|will) you (?:please |just |maybe |quickly )?|i(?:'d| would) (?:like|want|love)(?: for)? you to |i want you to |i need you to |please |let's |go ahead and |just )+/i;

/** What can be judged, by the words for it. The words that stand for much else as well need “my”, or a thing of Bob's. */
const NOUNS = {
  text: 'essays?|cover letters?|letters?|e-?mails?|mails?|reports?|papers?|articles?|speech(?:es)?|toasts?|personal statements?|statements?|stor(?:y|ies)|poems?|compositions?|proposals?|blog ?posts?|posts?|thes[ie]s|dissertations?|abstracts?|introductions?|intros?|arguments?|conclusions?|paragraphs?|drafts?|texts?|writing|scripts?|chapters?|resumes?|résumés?|cvs?|applications?|lyrics|answers?|documents?|captions?|bios?|summar(?:y|ies)',
  slides: 'slides?|slide ?decks?|decks?|presentations?|power ?points?|pitch(?: deck)?|keynotes?',
  sheet: 'spread ?sheets?|excel(?: sheets?| files?)?|workbooks?|sheets?|budgets?|tables?',
  model: '3-?d models?|models?|renders?|renderings?|sculpts?|sculptures?|meshe?s?|blender (?:scenes?|files?|models?)|scenes?|characters?',
  shape: 'stl(?: files?)?|3-?d prints?|printable(?: parts?)?|cad (?:models?|parts?)|parts?',
  music: 'beats?|songs?|tracks?|mix(?:es)?|melod(?:y|ies)|chord progressions?|loops?|instrumentals?|drops?|arrangements?|compositions?|music',
  film: 'videos?|films?|edits?|cuts?|reels?|trailers?|shorts?|tiktoks?|animations?|vlogs?|montages?',
  audio: 'podcasts?|recordings?|voice ?overs?|audios?|episodes?',
  photo: 'photos?|selfies?|portraits?|photographs?',
  picture: 'posters?|flyers?|logos?|pictures?|images?|paintings?|drawings?|sketch(?:es)?|artworks?|thumbnails?|banners?|illustrations?|album covers?|covers?|graphics?|screenshots?|business cards?|invitations?|memes?|edits?',
  design: 'designs?|web ?sites?|web ?pages?|landing pages?|home ?pages?|pages?|layouts?|user interfaces?|interfaces?|ui|apps?|mock-?ups?|wireframes?|dashboards?|portfolios?|figma(?: files?)?|canva designs?|outfits?',
  program: 'code|programs?|functions?|class(?:es)?|source code|python scripts?|algorithms?',
  circuit: 'circuits?|wirings?|schematics?|boards?', latex: 'latex(?: documents?)?', notebook: 'notebooks?|analys[ie]s|charts?|graphs?|plots?', cards: 'flash ?cards?|anki (?:decks?|cards?)',
  any: 'work|project|homework|assignment|creation|piece|thing|attempt|version|result|try|idea|plan',
};
const LOOSE = /^(?:songs?|tracks?|music|videos?|films?|shorts?|apps?|pages?|web ?sites?|web ?pages?|parts?|answers?|episodes?|podcasts?|posts?|articles?|stor(?:y|ies)|scenes?|characters?|images?|photos?|pictures?|cuts?|edits?|drops?|boards?|tables?|class(?:es)?|plan|idea|thing|version|result|piece|charts?|graphs?|plots?|memes?|outfits?|trailers?|covers?|papers?|e-?mails?|mails?|documents?|screenshots?|budgets?)$/i;
const NOUN = Object.entries(NOUNS).map(([kind, words]) => [kind, new RegExp(`(?:^|\\s)(${words})$`, 'i')]);
const DET = "(?:this|that|these|those|my|our|the|your|its?)";

/** "my history essay about Rome" @returns { kind, noun, mine, bare, name } or null when it is nothing that he can judge */
function thing(words) {
  let t = clean(words).replace(/[.?!,;:]+$/, '').trim();
  if (!t) return null;
  if (/^(?:it|here|this|that|these|those|them|this one|that one|this (?:thing|stuff))$/i.test(t)) return { kind: 'any', noun: '', mine: false, bare: true, name: '' };
  const file = /(?:^|\s)("([^"]{2,90}\.\w{2,5})"|[^\s"\\/]+\.(?:docx?|pdf|pptx?|xlsx?|xlsm|txt|md|rtf|csv|png|jpe?g|webp|gif|bmp|py|js|html?|css|java|cpp|cs|ino|tex|ipynb))(?=$|\s)/i.exec(t);
  if (file) return { kind: byFile(file[2] || file[1]), noun: '', mine: true, bare: false, name: file[2] || file[1] };
  const called = /^(.+?) (?:called|named|titled) "?([^"]{2,80})"?$/i.exec(t), name = called?.[2] || (/"([^"]{2,80})"/.exec(t)?.[1] ?? '');
  t = (called ? called[1] : t).replace(/"[^"]*"/g, '').trim();
  const m = new RegExp(`^(?:(?:all|both|each|every)(?: of)? )?(${DET}|an?)?\\s*(.+)$`, 'i').exec(t);
  if (!m || (!m[1] && !name)) return null;
  // “My essay about Rome for Mr. Miller”: what it is stands before the first small word.
  const head = m[2].split(/\s(?:about|on|of|for|to|in|from|with|that|which|i|we|you|so far|here|right now|now|before|by|as)\b/i)[0].trim(), words2 = head.split(/\s+/);
  if (words2.length > 5) return null;
  if (/\b(?:movie|restaurant|hotel|product|driver|wine|book|game|stock|weather|recipe|phone|laptop|team|teacher|school|doctor)\b/i.test(head)) return null;
  const hit = NOUN.map(([kind, re]) => [kind, re.exec(head)]).find(([, x]) => x);
  if (!hit) return null;
  const mine = /^(?:my|our|your)$/i.test(m[1] || '');
  return { kind: hit[0], noun: hit[1][1].toLowerCase(), mine, bare: false, loose: !mine && LOOSE.test(hit[1][1]), name };
}
const EXT = { text: /\.(?:docx?|pdf|txt|md|rtf)$/i, slides: /\.pptx?$/i, sheet: /\.(?:xls[xm]?|csv)$/i, picture: /\.(?:png|jpe?g|webp|gif|bmp)$/i, program: /\.(?:py|js|html?|css|java|cpp|cs|ino)$/i, latex: /\.tex$/i, notebook: /\.ipynb$/i };
const byFile = (name) => Object.entries(EXT).find(([, re]) => re.test(name))?.[0] || 'any';

const HOW = '(?:(?:very|really|super|brutally?|totally|extremely|as) )*(?:strict(?:ly)?|harsh(?:ly)?|tough|brutal(?:ly)?|honest(?:ly)?|critical(?:ly)?|merciless(?:ly)?|ruthless(?:ly)?|picky|fair(?:ly)?|serious(?:ly)?|blunt(?:ly)?|unforgiving|professional|constructive(?:ly)?|frank(?:ly)?)';
const HOWS = `(?:${HOW}(?:,? (?:and |but )?${HOW})*)`;
const X = '(.{2,120}?)';
// Every one with the thing in the first group. The strong ones may be about a bare “this”.
const WHO = '(?:client|customer|professional|pro|teacher|professor|examiner|boss|agency|label|publisher|editor|critic|judge|jury|expert|art director|designer|producer|director|investor|recruiter|engineer|reviewer|musician|photographer)';
const DOING = '(?:submit(?:ted)?|hand(?:ed)? in|turn(?:ed)? in|publish(?:ed)?|print(?:ed)?|present(?:ed)?|release(?:d)?|show(?:n)?|be (?:seen|sent|submitted|published|printed|handed in|turned in|shown|released))';
const THINK = `(?:do|would) you (?:${HOWS} |really )?(?:think|say)(?: that)?|tell me (?:${HOWS} )?(?:if|whether)`;
const STRONG = [
  `(?:${THINK}) ${X} (?:is|are) (?:really )?(?:good|strong|clean|professional|polished) enough(?: (?:for|to) .{2,60})?`,
  `(?:would|should|could|can) (?:you|i|we|anybody|anyone) (?:hand|turn) ${X} in`, `(?:would|should) (?:you|i|we) (?:submit|publish|release|present) ${X}(?: (?:like (?:this|that)|as it is|now|yet))?`, `(?:am i|are we) ready to (?:submit|hand in|turn in|publish|release|print|present) ${X}`,
  `(?:is|are) ${X} (?:really |already )?(?:ready|good|fit) (?:to ${DOING}|for (?:an? |the |my )?${WHO})(?: .{2,30})?`,
  `what (?:would|might|will) (?:an? |the |my )?(?:\\w+ )?${WHO} (?:say|think) (?:about|of|to) ${X}`, `give me (?:a |an |your )?(?:honest )?(?:score|grade|rating|mark|verdict) (?:for|on|of) ${X}`, `how many (?:points|stars) (?:would|does|do|should|will) (?:you give )?${X}(?: (?:get|deserve|be worth))?`,
  `(?:point out|list|show me|find|name|spot|tell me|look for) (?:(?:all|every|any|some) )?(?:of )?(?:the )?(?:weak (?:spots?|points?|parts?|sides?)|weaknesses|flaws|holes|everything (?:that(?:'s| is) )?(?:wrong|weak|bad)|all that(?:'s| is) (?:wrong|weak|bad)) (?:in|with|of|about) ${X}`, `(?:pick|poke) holes in ${X}`,
  `which (?:part|point|bit|side|half) of ${X} (?:is|are) (?:the )?(?:weakest|worst|least (?:good|convincing))`, `(?:look at|read|judge|review|check|see) ${X} as if (?:you|it|somebody|someone|i) (?:were|was|are|had) .{3,50}`,
  `(?:be|give me|act as|act like|play|pretend to be|imagine you(?:'re| are)) (?:an? |the |my )?(?:${HOWS} )?(?:art |film |music |food )?(?:critic|critique|judge|examiner|reviewer|editor)(?:'s (?:view|opinion|verdict))?(?:,? (?:of|on|for|about|with|and (?:judge|rate|review|look at|tell me about)))? ${X}`,
  `(?:${HOWS} )?(?:critique|criti[cz]i[sz]e|assess|evaluate|judge|grade|score|rate|appraise)(?: (?:me|for me))? ${X}`,
  `(?:tear|rip|pull) ${X} (?:apart|to (?:pieces|shreds))`, `roast ${X}`,
  `be ${HOWS}(?: with me)?[:, ]+(?:about |on |with )?(?:how (?:good |bad )?is |what do you think (?:of|about) )?${X}`,
  `(?:is|are|was) ${X} (?:really |actually )?(?:good|strong|clean|professional|polished|ready|finished) enough(?: yet)?(?: (?:for|to) .{2,60})?`,
  `(?:would|will) (?:a|an|the|any|my) (?:client|customer|professional|pro|teacher|professor|examiner|boss|agency|label|publisher) (?:pay for|accept|take|like|be happy with|sign off(?: on)?|buy) ${X}`,
  `what (?:grade|score|mark|marks|rating) (?:would|does|do|should|will) (?:you (?:give|say)(?: for)? )?${X}(?: (?:get|deserve|be worth|have))?`,
  `how would you (?:rate|grade|score|judge) ${X}`, `(?:give|gave) ${X} (?:an? |some )?(?:${HOWS} )?(?:review|critique|score|rating|grade|once-over)`,
  `what(?:'s| is) (?:the )?(?:weakest|worst) (?:part|thing|bit|point)(?: (?:of|about|in|on))? ${X}`,
  `what (?:would|should) (?:you|i) (?:still )?(?:improve|better|do better)(?: (?:about|in|on|with|at))? ${X}`,
  `(?:how many points|how much) (?:would you give|out of (?:10|ten)(?: would you give| for| is)?) ${X}`,
];
/** Small talk on its own, a wish for a verdict when they have asked for the truth: “don't sugarcoat it, how is my essay?” */
const PLAIN = [`(?:how|what) (?:is|are|about) ${X}`];
const WEAK = [
  `(?:${THINK}) ${X} (?:is|are) (?:any )?(?:good|strong|convincing|professional)(?: enough)?(?: or not)?`, `(?:does|do) ${X} (?:sound|look|read|feel) (?:good|right|professional|convincing|ok(?:ay)?|natural)(?: enough)?`, `how (?:does|do) ${X} (?:sound|look|read|come across)`,
  `what (?:could|should|can|would) (?:be|get) (?:better|improved|stronger|different|changed) (?:in|about|with|on) ${X}`, `(?:how|what) to (?:improve|better|change|fix)(?: (?:in|about|on))? ${X}`, `(?:do you have |have you |got |i(?:'d| would) like )?(?:any |some )?(?:suggestions|improvements|feedback|notes|thoughts|criticism) (?:for|on|about) ${X}`,
  `what (?:would|could|should|can|do) (?:you|i|we) (?:still )?(?:improve|change|better|fix|do (?:better|differently)|need to (?:improve|change|fix))(?: (?:about|in|on|with|to|for|at))? ${X}`,
  `how (?:would|could|can|should|do) (?:you|i|we) (?:improve|better) ${X}`, `how (?:would|could|can|should|do) (?:you|i|we) make ${X} (?:better|stronger|more (?:professional|convincing|interesting))`, `(?:pick|take) ${X} (?:apart|to (?:pieces|shreds))`,
  `what(?:'s| is| are)(?: the)? (?:wrong|weak(?:nesse?s?)?|missing|bad|the weaknesses|weakest|biggest (?:problem|weakness)|problem)(?: (?:about|in|on|with|of|from))? ${X}`,
  `how (?:good|bad|strong|professional) (?:(?:is|are|do you think|would you say)(?: (?:is|are))? )?${X}(?: (?:is|are))?`, `is ${X} (?:any )?good(?: or not)?`,
  `(?:give me |i (?:want|need) |may i have |can i (?:get|have) )?(?:your |some |an? )?(?:second |outside )?(?:${HOWS} )?(?:feedback|opinion|critique|verdict|thoughts|assessment|review|notes)(?: from you)? (?:on|about|of|for|to) ${X}`,
  `(?:${HOWS}(?: ))?(?:review|look at|go over|read|check|judge) ${X} (?:like|as) (?:an? |the |my )?(?:${HOWS} )?(?:critic|teacher|professor|examiner|editor|client|judge|expert|art director|professional|pro|jury|reviewer|producer|boss)`,
  `(?:${HOWS}) (?:review|look at|go over) ${X}`, `(?:review|look at|go over|check) ${X} ${HOWS}`, `what do you (?:honestly |really )?think (?:of|about) ${X}`, `do you like ${X}`,
];
const all = (list) => list.map((p) => new Opened(`^${p}$`, 'i'));
const S = all(STRONG), W = all(WEAK), P = all(PLAIN);
/** What stands before the wish and only says how it is meant. */
const BEFORE = new RegExp(`^(?:(?:please |just )?(?:be (?:${HOWS})(?: with me)?|honestly|don't (?:sugar ?-?coat (?:it|anything|this)|hold back|be (?:nice|polite|kind|gentle)))(?:,|:| and| -)? (?:and )?(?:tell me )?|(?:act|pretend|imagine|play)(?: (?:like|as|to be|(?:that )?you(?:'re| are)))? (?:an? |the |my )?(?:[\\w-]+ ){0,3}?${WHO}(?:,)? and |on a scale (?:of|from) \\w+ to \\w+,? |tell me (?:${HOWS} |straight )?(?:if |whether )?|(?:do|would) you (?:${HOWS} |really )?(?:think|say)(?: that)? )+`, 'i');
/** What stands behind it and does not name the thing: “…, be honest”, “out of ten”, “like a client would”. */
const TAIL = new RegExp(`(?:[,.;:!?]? (?:and |but |so )?(?:please|be ${HOWS}(?: (?:with me|about it))?|${HOWS}|don't (?:hold back|sugar ?-?coat (?:it|anything)|be (?:nice|polite|kind|gentle))|no sugar ?-?coating|tell me the truth|out of (?:10|ten|100|5|five)|(?:from |on a scale (?:of|from) )?(?:1|one|0|zero) to (?:10|ten)|with a score|(?:and )?(?:give|tell) me (?:a|the|your) (?:score|grade|points|rating)|like (?:a|an|my) [\\w ]{3,24}(?: would)?|as if (?:you were|i were|it were) .{3,40}|for me|bob|right now|in front of me|on (?:my|the) screen|i (?:just )?(?:made|wrote|did|drew|built|have|created)|so far|and (?:say|tell me) what (?:i (?:can|could|should|have to)|to|you'?d?(?: would)?) (?:improve|change|better|fix|do better)(?: first)?|and (?:be )?(?:really )?picky))[.!?]*$`, 'i');
const HONEST = new RegExp(`\\b(?:strict|harsh|brutal|honest|merciless|ruthless|tough|picky|tear|rip|roast|blunt|don't hold back|sugar)`, 'i');
const FOR = /\b(?:for|to) ((?:a |an |the |my )?(?:client|customer|teacher|professor|boss|agency|publisher|label|competition|contest|portfolio|class|university|college|job|interview|wedding|exam|(?:show|send|hand|give|sell|publish|print|submit|post|upload)\w*(?: (?:it|this))?(?: (?:to|in|on) .{2,30})?).{0,40})$/i;

/** @returns { do: 'judge', kind, noun, mine, bare, loose, name, strict, use, strong } or null */
const judging = understood((text) => {
  const whole = clean(text).replace(LEAD, '').replace(/[.!?]+$/, '').trim(), t = clean(text).replace(LEAD, '').replace(ASKS, '').replace(LEAD, '').trim();
  const strict = HONEST.test(t), use = FOR.exec(t.replace(/[.!?]+$/, ''))?.[1] || '';
  let rest = t.replace(/[.!?]+$/, '');
  if (/^(?:be|play|act like|act as) (?:an? |the |my )?(?:\w+ ){0,2}(?:critic|examiner)$/i.test(rest)) return { do: 'judge', ...thing('this'), strict: true, use: '', strong: true };
  for (let i = 0; i < 6; i++) {
    for (const [list, strong, said] of [...(i ? [] : [[S, true, whole]]), [S, true, rest], [W, false, rest], [strict ? P : [], false, rest]]) {
      for (const re of list) {
        const m = re.exec(said), x = m && thing(m[1]);
        // “What’s wrong with this?” may be about anything; “tear this apart” is about a piece of work.
        if (x && (strong || !x.bare) && !(x.kind === 'any' && !strong && !x.mine) && !(x.kind === 'any' && x.noun && !x.mine && !/^(?:work|homework|assignment|creation|attempt|project)$/i.test(x.noun))) return { do: 'judge', ...x, strict, use, strong };
      }
    }
    // First what stands behind it goes, then what stands before it.
    const cut = rest.replace(TAIL, '').trim(), less = cut !== rest && cut ? cut : rest.replace(BEFORE, '').trim();
    if (less === rest || !less) break;
    rest = less;
  }
  return null;
});

const NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, one: 1, two: 2, three: 3, four: 4, five: 5, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 };
const N = '(?:first|second|third|fourth|fifth|one|two|three|four|five|[1-5])';
const DOES = "(?:(?:yes|ok(?:ay)?|sure|good|great)[,.]? )?(?:please )?(?:go (?:ahead|on) and |then |now |just )?(?:fix|do|mend|apply|make|change|improve|correct|better|implement|take care of|work on|solve|start with)";
const FIXES = [
  [new RegExp(`^${DOES} (?:the |your )?(?:first|top) (two|three|four|2|3|4)(?: (?:things|points|ones|findings|changes|suggestions|of (?:them|those)))?$`, 'i'), (m) => Array.from({ length: NTH[m[1].toLowerCase()] }, (_, i) => i + 1)],
  [new RegExp(`^${DOES} (?:the |your |only the |just the )?(?:number |no\\. ?|point )?(${N})(?: (?:thing|one|point|finding|change|suggestion))?(?:(?:,? and|,)(?: the)?(?: number| point)? (${N}))?(?:,? and (?:the )?(${N}))?(?: (?:thing|one|point|finding|change|suggestion)s?)?$`, 'i'), (m) => [...new Set([m[1], m[2], m[3]].filter(Boolean).map((x) => NTH[x.toLowerCase()]))]],
  [new RegExp(`^${DOES} (?:them all|all(?: of (?:them|it|that|those|these))?|all (?:the )?(?:two|three|four|five|points|things|findings|changes)|both(?: of them)?|everything|those|these|them|that|what you (?:said|found|suggested|proposed|listed)|your (?:suggestions|changes|proposals|points|findings))(?: (?:for me|please|now))*$`, 'i'), () => 'all'],
  [new RegExp(`^${DOES} (?:the )?(?:worst|most important|biggest)(?: (?:one|thing|point|problem))?(?: first)?$`, 'i'), () => [1]],
];
const WHY = /^(?:(?:and|but|so|ok(?:ay)?),? )*why (?:(?:only |just |did (?:you|it) (?:only )?(?:give|get)(?: it| me)? |such |so )*(?:an? )?(\d+(?:\.\d+)?|low|bad|few|little|one|two|three|four|five|six|seven|eight|nine)(?: (?:points?|score|out of (?:10|ten)))*(?: (?:for|in|on|at) (?:the |my )?([\w ]{3,24}))?|(?:is|was) (?:the |my )?([\w ]{3,24}?) (?:only |just |so )?(?:an? )?(?:low|bad|\d+(?:\.\d+)?|one|two|three|four|five|six|seven))\??$/i;
const AGAIN = /^(?:(?:please|ok(?:ay)?|yes|now),? )*(?:(?:better|improve|polish|refine) (?:it|this|that) (?:once more|again|one more time|further|(?:a (?:bit|little) )?more|some more)|(?:do |give it |go )?(?:one more|another) (?:round|pass|polish|try at it)(?: (?:of polish(?:ing)?|on it|please))*|make (?:it|this) (?:even )?better(?: (?:once more|again|still))?|you can do better(?: than that)?|(?:that's|it's) not good enough(?: yet)?)$/i;
const GOOD = /^(?:(?:no|ok(?:ay)?|yes|fine|thanks),? )*(?:(?:it's|that's|this is|it is) (?:good|fine|ok(?:ay)?|perfect|great) (?:as (?:it )?is|like (?:this|that)|the way it is)|(?:good|fine) as it is|leave it (?:as it is|like (?:this|that)|the way it is|be)|keep it (?:as it is|like (?:this|that)|the way it is)|no more (?:changes|polishing)|stop (?:polishing|improving)(?: it)?)$/i;
const HURRY = /^(?:(?:please|ok(?:ay)?|bob|and),? )*(?:(?:just |make it |do it |only )*(?:quick(?:ly)?|fast|rough(?:ly)?)(?: (?:one|version|draft|please|this time|is (?:fine|enough|ok(?:ay)?)))*,? (?:no|without(?: any| the)?|don't|skip(?: the)?) (?:polish(?:ing)?|critic|fine-?tuning|extras?|second look)|no polishing(?: (?:please|this time|needed|on this one))*|(?:don't|do not|no need to|you don't (?:have|need) to) (?:polish|perfect|fine-?tune) (?:it|this|that)(?: (?:this time|please))?|skip the (?:critic|polish(?:ing)?|fine-?tuning)(?: (?:this time|please))?|(?:it )?(?:doesn't|does not) (?:have|need) to be perfect|(?:a |the )?(?:rough|quick|first) (?:draft|version|sketch) (?:is (?:fine|enough|ok(?:ay)?)|will do))$/i;
/** The same, inside the wish itself: “a quick poster, no polishing”. */
const FAST = /\b(?:no (?:polish(?:ing)?|fine-?tuning)|without (?:any )?polishing|(?:don't|do not|no need to) (?:polish|perfect)|skip the (?:critic|polish(?:ing)?)|quick (?:and|&|'?n'?) dirty|(?:just|only) an? (?:very )?(?:quick|rough) (?:\w+ )?(?:draft|sketch|version|try|one|mock-?up)|rough (?:draft|sketch|version) (?:is (?:fine|enough)|will do)|doesn't (?:have|need) to be perfect|nothing fancy)\b/i;
const CARE = /\b(?:make it perfect|(?:has|needs|have) to be perfect|take (?:all )?(?:your|the) time|as good as (?:you (?:can|possibly can)|possible|it (?:can )?gets?)|your (?:very )?best work|(?:be|with) (?:very |really |extra )?(?:strict|picky|critical) (?:with|about|on) (?:this|it|yourself)|(?:in|of) (?:the )?(?:highest|top|best(?: possible)?) quality|professional quality|no compromises?|polish it (?:well|a lot|until .{3,30}))\b/i;
const LIKES = /^(?:what (?:do|have) you (?:know|learned|noted|remember(?:ed)?)(?: about)? (?:of |about )?(?:my taste|what i like)(?: in (.{2,30}))?|(?:show|list|tell) me (?:my taste|what you know (?:about|of) my taste|what you think i like)|what(?:'s| is) my taste(?: in (.{2,30}))?)\??$/i;

const RID = '(?:delete|forget|erase|clear|remove|wipe|throw away|get rid of|drop)', IN = "(?: (?:in|about|for|of|when it comes to) (?:my |the )?([\\w -]{3,30}))?";
const FORGET = [
  [new RegExp(`^(?:please )?${RID} (?:all )?(?:(?:of )?(?:my|the) tastes?|(?:everything |all |what )?(?:that )?(?:you (?:know|learned|noted|remember(?:ed)?|have|think)(?: (?:about|of))? (?:my taste|i like)|i like)|(?:your |the |all (?:your |the )?)notes (?:about|on|of) my taste)${IN}$`, 'i'), (m) => ({ do: 'forget', what: 'taste', kind: m[1] ? kindOf(m[1].replace(/s$/, '').toLowerCase()) : '' })],
  [new RegExp(`^(?:please )?${RID} (?:(?:all|both)(?: of)? (?:your |the |my |those )?(?:verdicts|critiques|scores)|(?:your |the |my |those )(?:verdicts|critiques|scores))$`, 'i'), () => ({ do: 'forget', what: 'verdicts' })],
  [new RegExp(`^(?:please )?${RID} (?:the|your|that|this|my) (?:last )?(?:verdict|critique|score)(?: (?:on|of|about|for) .{2,60})?$`, 'i'), () => ({ do: 'forget', what: 'verdict' })],
];
/** Right after his notes about their taste were told: “forget the second one”. */
const ONE = new RegExp(`^(?:please )?${RID} (?:(?:the |number )?(${N})(?: (?:one|note))?|(?:the (?:one|note) (?:about|with|that says) )?"([^"]{3,60})"|the (?:one|note) (?:about|with|that says) (.{3,60}))$`, 'i');

/** @param at { verdict: one is on the table, working: something is being made, notes: his notes about their taste were just told } @returns { do, … } or null */
function understand(text, at = {}) {
  const t = clean(text).replace(/[.!?]+$/, '').replace(/^bob,? /i, '').replace(/,? bob$/i, '');
  if (!t || t.length > 260) return null;
  if (HURRY.test(t) && (at.working || at.verdict)) return { do: 'hurry' };
  if (at.verdict) {
    for (const [re, which] of FIXES) { const m = re.exec(t); if (m) return { do: 'fix', which: which(m) }; }
    const why = WHY.exec(t);
    if (why) return { do: 'why', point: (why[2] || why[3] || '').trim().toLowerCase() };
    if (AGAIN.test(t)) return { do: 'again' };
    if (GOOD.test(t)) return { do: 'good' };
  }
  const one = at.notes && ONE.exec(t);
  if (one) return { do: 'forget', what: 'note', n: one[1] ? NTH[one[1].toLowerCase()] : 0, say: (one[2] || one[3] || '').toLowerCase() };
  for (const [re, what] of FORGET) { const m = re.exec(t); if (m) return what(m); }
  const likes = LIKES.exec(t);
  if (likes) return { do: 'taste', kind: likes[1] || likes[2] ? kindOf((likes[1] || likes[2]).replace(/s$/, '').toLowerCase()) : '' };
  return judging(text);
}

module.exports = { understand, judging, thing, byFile, FAST, CARE, NOUNS, kinds: Object.keys(KINDS), SAME };
