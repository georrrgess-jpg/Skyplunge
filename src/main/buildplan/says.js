'use strict';
// What people say about building something of wood: what it is, how large, of what, and what they want next while a plan is up.
// "Build me a website" and "how do I make a table in Word" have nothing to do with it.
const { KNOWN } = require('./pieces');
const { lengths, digits } = require('./units');
const { woodIn } = require('./stock');
const { linear } = require('../linear');

const POLITE = "(?:(?:hey |ok |okay |so |well |hi )*(?:bob,? )?(?:please |now |then )*)", ASK = "(?:(?:can|could|would|will) you (?:please )?|i(?:'d| would) like you to |i (?:want|need) you to )?";
const DO = 'build|construct|make|put together|assemble|build me|make me|build us';
const START = new RegExp(`^${POLITE}(?:${ASK}(?:help me|help us|show me how|teach me|tell me how|walk me through|guide me through|explain (?:to me )?how)(?: to| with| in)? (?<a>${DO}|building|making|constructing|planning|plan|design|designing)|(?:i|we)(?:'d| would|'m| am|'re| are)? ?(?:really |just )?(?:want|like|need|love|have|going|plan|planning|thinking)(?: to| of| about)? (?<b>${DO}|building|making|constructing)|(?:let's|lets|let us) (?<c>${DO})|how (?:do|can|could|would|should|might) (?:i|we|you|one) (?<d>${DO})|(?:how to|instructions (?:to|for)|steps to) (?<e>${DO}|building|making)|${ASK}(?:(?:i|we) (?:need|want|would like|'d like) |make |draw |give |show |write |create |do |get )?(?:me |us )?(?:up )?(?:an? |the |some |my )?(?:diy |step by step |detailed |3d |woodworking |construction |building )*(?<f>plans?|build plans?|building plans?|blueprints?|instructions|cut list)(?: for| to build| to make| of| on how to build)(?: building| making)?) `, 'i');
const STRONG = /build|construct|assemble|put together|blueprint|cut list/i;
/** Things of a computer, of a kitchen, of words: not this */
const ELSEWHERE = /\b(?:words?|excel|power ?point|google|docs?|sheets?|slides?|html|css|sql|database|web ?sites?|web ?pages?|apps?|applications?|code|coding|python|java ?script|react|minecraft|roblox|sims|terraria|fortnite|valheim|lego|paper|origami|cardboard|photoshop|canva|figma|notion|spreadsheets?|documents?|charts?|graphs?|data|rows?|columns?|prices?|pricing|budget|timetable|leaderboard|text ?box|check ?box|drop ?down|inbox|mail ?box app|dish|recipe|cake|soup|marketing|business|career|habits?|muscles?|snow|reservation|restaurant|book a|times table|multiplication|periodic|pivot|bench ?press|benchmark|standing order|bed time|playlist|video|film|movie|presentation|essay|homework|picture of|photo of|drawing of|hologram|3d model|image of|friendship|team|trust|pc|computer(?! (?:desk|table))|robot|engine|circuit|bomb|gun|weapon)\b/i;
/** What else is made of boards. With these the model plans it, and the PC checks it. */
const WOODEN = 'dog ?house|dog kennel|kennel|chicken coop|hen ?house|rabbit hutch|hutch|cat (?:tree|house)|bat (?:house|box)|bee (?:hotel|house|box)|(?:insect|bug) hotel|squirrel (?:house|feeder)|bird ?feeder|feeding table for birds|(?:garden |tool |wood ?|bike |small )?shed|wood ?store|log store|firewood rack|play ?house|doll ?house|tree ?house|sand ?box|sand ?pit|picnic table|pergola|trellis|arbou?r|gazebo|green ?house|cold frame|compost(?:er| bin| box)|potting (?:bench|table)|work ?bench|saw ?horses?|tool (?:rack|cabinet|chest|caddy|trolley)|pegboard|(?:bunk |loft |platform |single |double |queen |king |day ?|toddler |murphy |murphy ?)?bed(?: ?frame)?|head ?board|night ?stand|bedside (?:cabinet|cupboard)|dresser|chest of drawers|drawers?|drawer unit|wardrobe|closet organi[sz]er|cabinet|cupboard|side ?board|tv (?:stand|unit|bench|cabinet|console)|media (?:unit|console)|record (?:cabinet|shelf|crate)|console table|entry ?way (?:bench|table)|hall tree|coat ?(?:rack|stand|hanger)|shoe ?(?:rack|cabinet|shelf|bench)|wine ?rack|spice ?rack|plate rack|key ?(?:rack|holder)|towel (?:rack|rail)|magazine rack|ladder shelf|corner shelf|cube shelf|room divider|kitchen (?:island|cart|trolley)|bar ?(?:cart|counter|stool|table)?|(?:arm|adirondack|garden|rocking|high|kids|deck|dining|kitchen)? ?chairs?|(?:garden |outdoor |patio )?sofa|couch|lounger|sun ?lounger|swing(?: seat)?|porch swing|see ?saw|hammock stand|ladder|ramp|steps|stairs|gate|fence|deck(?:ing)?|railing|car ?port|garage|book ?ends?|book ?nook|desk organi[sz]er|pen holder|monitor (?:stand|riser)|laptop (?:stand|table)|phone (?:stand|holder)|easel|lap ?desk|cutting board|chopping board|serving tray|tray|knife (?:block|holder)|bread ?box|jewel(?:le)?ry box|music box|tissue box|letter ?box|mail ?box|clock case|lamp ?stand|plant (?:stand|shelf)|flower stand|step ?ladder|cradle|crib|cot|changing table|toy (?:kitchen|car|garage|train)|rocking horse|sled(?:ge)?|sleigh|stilts|chess ?board|chess table|cornhole boards?|puppet theat(?:er|re)|stage|podium|lectern|speaker (?:box|stand)|guitar (?:stand|rack)|surf ?board rack|bike (?:rack|stand)|kayak rack|aquarium stand|terrarium|litter box (?:cover|cabinet)|pet (?:bed|gate|ramp)|cat shelf';
const WOODEN_RE = new RegExp(`^(${WOODEN})(?:s|es)?\\b`, 'i');
/** After "make" these could be something else altogether, so wood has to be spoken of. */
const VAGUE = /^(?:tables?|box(?:es)?|chests?|frames?|bar|ramps?|stage|steps|stairs|deck|decking|bed|ladder|gate|fence|tray|swing|drawers?|couch|cabinet|clock case|crates?|cot|stools?|bench(?:es)?|shel(?:f|ves)|terrarium|planters?|flower ?beds?)$/i;
const HEAVY = /\b(?:bed|bunk|loft|tree ?house|deck|carport|garage|stairs|steps|ladder|ramp|railing|swing|hammock|crib|cot|cradle|high chair|pergola|gazebo|shed|play ?house|chair|sofa|stage|step ?ladder|changing|aquarium)\b/i;
const ADJ = /^(?:(?:very |really |nice |simple |basic |easy |small|little|tiny|mini|big|large|huge|tall|high|low|long|short|wide|narrow|deep|sturdy|solid|strong|cheap|modern|rustic|classic|cool|beautiful|pretty|good|proper|diy|wooden|wood|new|own|custom|single|matching|plain|freestanding|free-standing|outdoor|indoor|kids?|children's|child's)(?:,? |$)|(?:made )?(?:out )?of wood |oak |pine |larch |cedar |plywood |mdf |birch )+/i;
/** What may still be said after the thing */
const TAIL = linear(/^(?:[ ,.!?]|and|with|that(?: is|'s)|which is|it should be|about|around|roughly|approximately|only|by|x|times|wide|width|high|height|tall|deep|depth|long|length|in|out|from|of|made|wood(?:en)?|solid|pine|oak|larch|cedar|plywood|birch|mdf|spruce|fir|walnut|beech|maple|redwood|douglas|centimet(?:er|re)s?|cms?|millimet(?:er|re)s?|mm|met(?:er|re)s?|m|inch(?:es)?|feet|foot|ft|shel(?:f|ves)|scratch|boards?|pallets?|a|an|the|my|our|his|her|to|on|me|please|myself|ourselves|by step|step|at home|for (?:(?:my|our|the|a|an|his|her|some|all|two|three|four|six) )?(?:(?:living|dining|bed|bath|guest|kids|small|big|old|new|two|three|little|garden|front|back|blue|great|coal|marsh|house|tree) )?[a-z'-]+|size[ds]?|\d+(?:[.,/]\d+)*|["']|instead|one|two|three|four|five|six|seven|eight|nine|ten)+$/i);

const clean = (text) => String(text || '').trim().replace(/[’`]/g, "'").replace(/[.!?]+$/, '').replace(/\s+/g, ' ');

/** Which thing it is. @param t "a tall bookshelf for my room, 80 by 200"  @returns { id, known, what, said, rest } or null */
function thing(t) {
  t = clean(t).replace(/^(?:an?|the|some|my|our|one|another|this|that) /i, '');
  const adj = ADJ.exec(t)?.[0] || '', s = t.slice(adj.length).replace(/^of /, '');
  // The longer name first: a picnic table is no table, and a shoe rack is no rack.
  const other = WOODEN_RE.exec(s) || WOODEN_RE.exec(t), found = Object.entries(KNOWN).map(([id, k]) => [id, new RegExp(`^(?:${k.say})\\b`, 'i').exec(s) || new RegExp(`^(?:${k.say})\\b`, 'i').exec(t)]).filter(([, m]) => m).sort((a, b) => b[1][0].length - a[1][0].length)[0];
  if (found && (!other || found[1][0].length >= other[0].length)) {
    const all = found[1].input === t ? t : s;
    return { id: found[0], known: true, what: found[1][0], said: `${adj}${found[1][0]}`.trim(), rest: all.slice(found[1][0].length), adj };
  }
  if (other) return { id: 'own', known: false, what: other[0], said: `${adj}${other[0]}`.trim(), rest: other.input.slice(other[0].length), adj };
  return null;
}

/** The wish for a plan. @returns { id, what, text } or null */
function wish(text) {
  const t = clean(text), m = START.exec(`${t} `);
  if (!m || ELSEWHERE.test(t)) return null;
  const verb = Object.values(m.groups).find(Boolean) || '', it = thing(t.slice(m[0].length));
  if (!it || !TAIL.test(it.rest || ' ')) return null;
  // "Make the bed", "I want to make a table of my expenses"
  if (/^(?:the|my|this|that|your)\b/i.test(t.slice(m[0].length)) && !STRONG.test(verb) && !/plan|instruction/.test(verb)) return null;
  const wooden = woodIn(t) || /\bwood(?:en)?\b/i.test(t) || lengths(it.rest).list.some((l) => l.unit) || (it.what.includes(' ') && it.known);
  if (/^(?:make|making|plans?|planning|design|designing|instructions)/i.test(verb) && VAGUE.test(it.what) && !wooden) return null;
  return { ...it, text: t };
}

/** Sizes in words to millimetres for one of them. @returns { w, h, d, kind } with only what was said */
function sizesIn(text, id, { kind = 'cm', order = KNOWN[id]?.order || 'wdh', base = null } = {}) {
  const { list, loose } = lengths(text), got = {}, use = list.slice(0, 3);
  if (!use.length) return got;
  if (loose) {
    // Without a unit: the one with which it comes out the way such things are
    const say = base?.[order[0]] || 800, unit = [['cm', 10], ['in', 25.4], ['mm', 1], ['ft', 304.8]].map(([u, k]) => [u, k, use.reduce((s, l, i) => { const to = base?.[l.axis && l.axis !== 'l' ? l.axis : order[i]] || say; return s + Math.abs(Math.log((l.n * k) / to)); }, 0) + (u === kind ? 0 : 0.35)]).sort((a, b) => a[2] - b[2])[0];
    for (const l of use) (l.unit = unit[0]), (l.mm = l.n * unit[1]);
  }
  got.kind = /in|ft/.test(use.at(-1).unit) ? 'in' : 'cm';
  const free = [...order];
  for (const l of use) if (l.axis) { const a = l.axis === 'l' ? order[0] : l.axis; got[a] = l.mm; free.splice(free.indexOf(a), free.includes(a) ? 1 : 0); }
  for (const l of use) if (!l.axis) { const a = free.shift(); if (a) got[a] = l.mm; }
  return got;
}

/** How many shelves. */
const shelvesIn = (text) => { const m = /\b(\d+) shel(?:f|ves)\b/.exec(digits(text).replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)(?= shel)/g, (w) => ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(w) + 1)); return m ? Math.max(1, Math.min(12, Number(m[1]))) : undefined; };
/** The way in for a bird, in mm */
const BIRDS = [[/\bstarlings?\b/, 45], [/\bsparrows?\b|\bnuthatch(?:es)?\b/, 34], [/\bblue ?birds?\b/, 38], [/\b(?:blue|coal|marsh) ?tits?\b|\bwrens?\b/, 28], [/\bgreat tits?\b|\bchickadees?\b|\btits?\b/, 32]];
const holeIn = (text) => BIRDS.find(([re]) => re.test(String(text).toLowerCase()))?.[1];

const NUM = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const IT = '(?:it|this|that|them|(?:the|my) (?:(?:whole|entire) )?(?:book ?shel(?:f|ves)|book ?case|shel(?:f|ves)|wall shelf|desk|table|bench|bird ?house|planter(?: box)?|(?:picture )?frame|box|chest|stool|plan|legs?|top|seat|sides?|whole thing|thing|size|width|height|depth|length))', MORE = { wider: ['w', 1], broader: ['w', 1], longer: ['l', 1], taller: ['h', 1], higher: ['h', 1], deeper: ['d', 1], narrower: ['w', -1], slimmer: ['w', -1], shorter: ['s', -1], lower: ['h', -1], shallower: ['d', -1], bigger: ['all', 1], larger: ['all', 1], smaller: ['all', -1] };

/**
 * What they say while a plan is up.
 * @param on { i, steps: how many, joint, near: whether they are at it, id, kind, base: sizes now, order, past: whether something can be undone }
 * @returns { act, … } or null
 */
function during(text, on) {
  const t = clean(text).toLowerCase().replace(/^(?:(?:hey |ok(?:ay)? |so |now |and |then |yes,? |great,? |alright,? |all right,? |perfect,? |good,? |cool,? |thanks,? )*(?:bob,? )?(?:please |can you |could you |would you )*(?:just |please )?)(?=.)/, '').replace(/,? (?:please|now|bob|for me|thanks|thank you)$/, ''), all = clean(text).toLowerCase().replace(/[,.]| please| bob/g, '');
  if (/^(?:ok |so |and )?(?:what now|now what)$/.test(all)) return on.near ? { act: 'next' } : null;
  const about = /\b(?:plan|step|joint|cut(?:ting)? list|parts list|shopping list|materials?|boards?|screws?|pieces?|shel(?:f|ves)|wood|saw(?:ing)?|bookshelf|desk|bench|birdhouse|planter|frame|table|box|stool)\b/.test(t);
  if (!on.near && !about) return null;
  if (/\b(?:email|mail|message|music|song|slide|page|tab|window|video|volume|browser|website|track|appointment|meeting)\b/.test(t)) return null;
  let m;
  if (/^(?:next|next step|the next step|next one|go on|carry on|continue|go ahead|keep going|(?:i'm |i am |that's |that is |all )?(?:done|finished|ready)(?: with (?:that|this|it|this step|that step))?|done that|got it|what(?:'s| is|s) next|what now|and then what|forward|move on|on to the next(?: one| step)?|what comes next|then what|what do i do next|show me the next step)$/.test(t)) return { act: 'next' };
  if (on.i < 0 && /^(?:yes|yeah|yep|yup|sure|ok|okay|fine|perfect|great|good|looks good|sounds good|that's (?:fine|good|right|perfect)|that is (?:fine|good|right|perfect)|right|correct|exactly|start|begin|(?:let's|lets) (?:start|go|begin|do it|build(?: it)?)|start building|go|build it|that works|as it is|first step|yes please|yes start|i'm ready)$/.test(all)) return { act: 'next' };
  if (/^(?:back|go back|step back|one (?:step )?back|previous|(?:the )?previous step|(?:go )?back (?:one|a) step|the (?:step|one) before|the last one again|before that)$/.test(t)) return { act: 'back' };
  if (/^(?:(?:say|read|tell me|explain|repeat) (?:that|this|it|the step|this step|that step)(?: again| once more| to me)?|repeat|again|once more|what (?:was|is) (?:this|that|the) step(?: again)?|what do i (?:have to )?do(?: here| now| in this step)?|which step (?:am i|are we) (?:at|on|in)|where (?:am i|are we)|read (?:it|the step) (?:out|aloud)(?: loud)?)$/.test(t)) return { act: 'again' };
  if ((m = /^(?:go (?:back )?to |show me |jump to |back to |what(?:'s| is) |start (?:at|with) )?(?:the )?(?:step (?:number )?(\w+)|(\w+) step)$/.exec(t))) {
    const w = m[1] || m[2], n = /^\d+$/.test(w) ? Number(w) : /^(?:last|final)$/.test(w) ? on.steps : NUM[w];
    if (n) return { act: 'step', i: Math.max(1, Math.min(on.steps, n)) - 1, most: n > on.steps };
  }
  if (/^(?:start (?:over|again|from the (?:beginning|start|top))|from the (?:beginning|start|top)|begin again)$/.test(t)) return { act: 'step', i: 0 };
  if (/^(?:show (?:me )?)?(?:the )?(?:whole (?:thing|plan|step)|finished (?:thing|piece|one)|overview|end result|full (?:plan|thing))(?: again)?$|^(?:show me )?(?:what|how) (?:it|the finished .+|the end result) (?:will )?looks?(?: like)?(?: (?:finished|in the end|when it's done))?$|^zoom (?:back )?out$/.test(t)) return { act: /step|zoom/.test(t) ? 'whole' : 'overview' };
  if (/^(?:show (?:me )?|let me see |zoom in on |look at |explain |and )?(?:(?:the|that|this|a|each|another|the other) )?(?:next |other )?(?:joints?|screws?|corner|connection|nails?|pocket holes?)(?: (?:from )?(?:close(?:r| up)?(?: by)?|again|there|here))?$|^(?:show (?:me )?)?how (?:do|does|are|is|will|should) (?:the |these |those |they |that |it |this |i )?(?:pieces |parts |boards |two |legs |sides |corners? )*(?:go together|fit together|come together|joined?(?: together)?|connect(?:ed)?|attach(?:ed)?|fixed|hold(?: together)?|screwed(?: together)?|put together)(?: here| there)?$|^(?:closer|zoom in|come closer|from close by)$/.test(t)) return { act: 'joint', other: /next|another|other/.test(t) };
  if (/\b(?:what (?:do|will|would) (?:i|we) (?:need|have) to (?:buy|get)|what (?:should|must) i buy|shopping list|materials? list|list of materials|what materials?|(?:which|what|how many) (?:screws|boards)|what do i need(?: for (?:it|this|that))?$|bill of materials|to buy)\b/.test(t)) return { act: 'tab', tab: 'buy', about: /screw/.test(t) ? 'screws' : 'buy' };
  if (/\b(?:what|which) tools?\b|^tools$|\btool list\b/.test(t)) return { act: 'tab', tab: 'buy', about: 'tools' };
  if (/\b(?:cut(?:ting)? (?:list|plan|diagram)|sawing plan|how (?:do|should|must) i (?:saw|cut) (?:it|them|the (?:boards?|wood|pieces|plywood))|show me the boards?|how (?:do i|to) get the pieces out|how much waste)\b/.test(t)) return { act: 'tab', tab: 'sawing', about: 'waste' };
  if (/^(?:show (?:me )?)?(?:the |a )?(?:parts?|pieces?)(?: list)?$|\b(?:parts list|list of (?:parts|pieces)|how many (?:pieces|parts)|what (?:pieces|parts) (?:are there|do i need))\b/.test(t)) return { act: 'tab', tab: 'pieces', about: 'pieces' };
  if ((m = /\bhow (?:long|big|large|wide|thick) (?:is|are|does|do|must|should) (?:the |piece |part |each )?([a-z ]+?)(?: (?:be|have to be|need to be))?$/.exec(t))) return { act: 'measure', of: m[1] };
  if (/\bhow much (?:weight|can it|does it|will it|load)\b|\b(?:will|can|does|is) (?:it|this|that) (?:be )?(?:hold|carry|support|bear|strong|safe|sturdy|stable)\b|\bhow (?:strong|sturdy|safe|stable)\b|\bwill (?:it|my wall|the wall) (?:hold|break|sag|collapse)\b/.test(t)) return { act: 'load' };
  if (/\bhow much (?:will|does|do|would|is) (?:it|that|this|the wood|the boards|all (?:of )?(?:this|that)|everything) (?:cost|be)\b|\bwhat (?:will|does|would) (?:it|that|this|the wood|everything) cost\b/.test(t)) return { act: 'price' };
  if (/^(?:print|print (?:it|this|that|out|the plan|the build plan|this plan|it out|them))(?: out)?$/.test(t)) return { act: 'print' };
  if (/^(?:save|export|download|make|turn|give me)\b.*\bpdf\b|^(?:save|keep) (?:the |this |that |my )?(?:build(?:ing)? )?plan$|^as a pdf$/.test(t)) return { act: 'pdf' };
  if (on.past && /^(?:undo(?: (?:that|it|this))?|change (?:it|that) back|put (?:it|that) back|the way it was|as it was(?: before)?|take that back)$/.test(t)) return { act: 'undo' };
  if (/^(?:close|hide|put away|get rid of|remove) (?:the |this |that |my )?(?:build(?:ing)? )?plan$|^(?:i'm |i am )?(?:done|finished) with the plan$/.test(t)) return { act: 'close' };
  if (/^(?:(?:switch|change|convert|show|give|put|do)(?: it| that| this| me| them| everything| the plan)* (?:to|in|into) |in |use |i(?:'d| would)? (?:want|need|prefer|like) (?:it |them )?(?:in )?)(inches|imperial|feet|centimet(?:er|re)s?|cms?|metric)(?: instead)?$/.test(t)) return { act: 'unit', value: /in|imp|fe/.test(/(inches|imperial|feet|centimet(?:er|re)s?|cms?|metric)/.exec(t)[1].slice(0, 3)) ? 'in' : 'cm' };
  if (on.id === 'bookshelf' && (m = /^(?:add|give (?:it|me)|put in|with|make it) (?:an(?:other)? |one |a )?(?:more |extra |another )?shelf(?: more)?$|^one more shelf$/.exec(t))) return { act: 'shelves', by: 1 };
  if (on.id === 'bookshelf' && /^(?:(?:take out|remove|with|make it) )?(?:one|a) shel(?:f)(?: less| fewer)?$|^one (?:less|fewer) shelf$/.test(t)) return { act: 'shelves', by: -1 };
  const n = on.id === 'bookshelf' && /^(?:make it|give it|with|i want|use|it should have|have) /.test(t) && shelvesIn(t);
  if (n) return { act: 'shelves', n };
  const hole = on.id === 'birdhouse' && /\bfor\b/.test(t) && holeIn(t);
  if (hole) return { act: 'hole', value: hole };
  // Another size: "make it 20 cm wider", "wider", "120 by 60", "make it 2 metres high"
  const lead = new RegExp(`^(?:(?:make|build|do|turn|change|have|get|cut) ${IT} (?:to (?:be )?)?|(?:it|this|that) (?:should|must|has to|needs to|can) be |i (?:want|need|'d like|would like) (?:it|this) (?:to be )?|(?:can|could) it be |let's make it |rather |better |no,? |change ${IT} to |what about |how about )`), s = t.replace(lead, ''), led = s !== t, { list } = lengths(s);
  if ((m = new RegExp(`^(?:(?:just )?(?:a (?:little |tiny )?(?:bit|little|touch)|slightly|much|a lot|even|quite) )?(?:(?:about |by )?(.{1,28}?) )?(${Object.keys(MORE).join('|')})(?: by (.{1,28}))?$`).exec(s))) {
    const [axis, way] = MORE[m[2]], much = (m[1] || m[3]) && lengths(m[1] || m[3]).list[0], half = /half/.test(m[1] || m[3] || ''), twice = /twice/.test(m[1] || '');
    if ((m[1] || m[3]) && !much && !half && !twice) return null;
    return { act: 'grow', axis: /\blegs?\b/.test(t) && axis !== 'd' ? 'h' : axis, way, ...(much && { n: much.n, unit: much.unit, mm: much.mm }), ...(half && { times: way > 0 ? 1.5 : 0.5 }), ...(twice && { times: 2 }), k: /much|a lot/.test(s) ? 3 : 1 };
  }
  if ((m = /^(?:be )?(twice|double|half)(?: as| the)? (wide|width|high|height|tall|deep|depth|long|length|large|big|size)(?: as (?:it is|that|now))?$/.exec(s))) return { act: 'grow', axis: /wid/.test(m[2]) ? 'w' : /hei|hig|tall/.test(m[2]) ? 'h' : /dee|dep/.test(m[2]) ? 'd' : /lon|len/.test(m[2]) ? 'l' : 'all', way: m[1] === 'half' ? -1 : 1, times: m[1] === 'half' ? 0.5 : 2, k: 1 };
  const plain = s.replace(/\d+(?:[.,/]\d+)?|["']/g, '').replace(/\b(?:by|x|times|and|wide|high|tall|deep|long|width|height|depth|length|the|size|is|to|in|about|around|exactly|only|cms?|mm|m|centimet(?:er|re)s?|millimet(?:er|re)s?|met(?:er|re)s?|inch(?:es)?|feet|foot|ft|a|half|quarter|hundred|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|-)\b/g, '').replace(/[\s,-]+/g, '');
  if (list.length && !plain && (led || list.length > 1 || list[0].axis || on.i < 0)) return { act: 'size', text: s };
  const wood = woodIn(s);
  if (wood && /^(?:(?:out )?(?:of|in|from|with|use|using|made (?:out )?of|take|i(?:'d)? (?:want|like|prefer|have)|rather) )*(?:solid |birch |some )?(?:oak|pine|larch|cedar|plywood|mdf|spruce|fir|redwood|douglas fir)(?: wood| boards?| instead| plywood)*$/.test(s)) return { act: 'wood', value: wood };
  return null;
}

module.exports = { wish, during, thing, sizesIn, shelvesIn, holeIn, clean, HEAVY };
