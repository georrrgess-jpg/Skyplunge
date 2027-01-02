'use strict';
// Wishes in which something is made inside a program, taken apart by their words: "write an essay on foxes, build a model of one
// in Blender and put a render of it into the essay" is an essay, a model beside it, and a document that waits for both. Which
// tool a thing is for is known to the tools themselves (`wants`, see ../craft). Everything else is placed as ./wishes.js does it.
//
// What only goes with another thing does not wait for it: a beat for the video can be made while the video is. What is made of
// it, or lies in it, does. Where the words leave a doubt, `sure` is false, and one small question to the model settles it.
const { remembered } = require('../later');
const { clauses, unquoted } = require('./clauses');
const planner = require('./plan');
const { SCENES } = require('../craft/parts');
const { unfold } = require('./unfold');
const { asOrder, last } = require('./last');
const { opening } = require('./opening');
const { checked } = require('./at-hand');
const { deed, meant } = require('./on-paper');
const { starts, usedFor, goesOn, onRow, MEANS, PROVIDED, OWN_IT, REWORKED, PAPER: FILES, begins, ASKED, JOINT, POLITE, LEAD, COUNTED, place, theirs, LEANS, FRONT, NAMED_FILE, PLAIN_TIME } = require('./wishes');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[ \t]+/g, ' ').replace(/[.!?\s]+$/, '').replace(/(?<!\b(?:say|says|saying|read|reads|write|with|a|an|big|add|the words?)),? (?:please|thanks|thank you)$/i, '');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const singular = (w) => w.toLowerCase().replace(/(?:ies)$/, 'y').replace(/(?<=s|x|sh|ch)es$|(?<!s|u|i)s$/, '');
/** What is for the program in front of them is for none of his tools, see ./at-hand.js. */
const atHand = (p) => !!planner.maker?.atHand?.(p);
const tool = (p) => { const key = planner.maker?.wanted(p); return key && !atHand(p) ? `craft:${key}` : ''; };
/** The same for one part among several, or one that goes on from something that was made: there the name of the thing is enough. */
const part = (p) => { const it = IT_IN.exec(p), named = it ? `${it[1]} a ${/fl studio|compose/i.test(p) ? 'song' : 'house'} ${it[2]}` : p, key = planner.maker?.part?.(named) || planner.maker?.wanted(named); return key && !atHand(p) ? `craft:${key}` : ''; };
/** "Look up how tall it is and model it in Blender": the program says which tool is meant. */
const IT_IN = /^((?:please )?(?:model|render|build|make|recreate|draw|design|sculpt|compose|produce)) (?:it|them|that) ((?:in|with|using) (?:blender|openscad|3-?d|fl studio|python))$/i;
/** Names that are plain only among other things to make: "a card for Leo" alone may be a letter, "flashcards" alone are for the study page. */
const AMONG = [
  ['cards', /\b(?:flash ?cards|cloze cards|study cards)$/], ['music', /\b(?:sounds?|sound effects?|ring ?tones?|theme tunes?|music|melod(?:y|ies)|(?:piano|guitar|violin|orchestral|jazz|rock|techno|lo-?fi|acoustic|8-?bit|metal|reggae|christmas) (?:versions?|covers?|remix(?:es)?|pieces?|arrangements?)|intro music|audio logos?|waltz(?:es)?|march(?:es)?|lullab(?:y|ies)|ballads?|polkas?|tangos?|sonatas?|preludes?|nocturnes?|fanfares?|anthems?|minuets?|serenades?|etudes?|ragtimes?|requiems?|jigs?|blues|bossa nova)$/],
  ['picture', /\b(?:(?:birthday|greeting|christmas|valentine'?s?|thank[- ]you|anniversary|wedding|get[- ]well|place|name|gift|holiday|easter|mother'?s day|father'?s day) cards?|cards?|(?:timeline|title|cover|header|hero|front|background|promo) (?:pictures?|images?|graphics?)|timelines?|brochures?|leaflets?|handouts?|diplomas?|certificates?|stickers?|menus?|tickets?|bookmarks?|badges?|coupons?|gift tags?|signs?|diagrams?|infographics?|illustrations?|(?:poster|flyer|tag|card|label|sticker|logo|banner|invitation|ticket|certificate) templates?|(?!(?:web|website|interior|garden|room|kitchen|house|game|level|sound|app|ui|course|lesson|database|system|experiment|research|study|disk|backup|docker|mirror)\b)(?:[\w-]+ )+(?:pictures?|images?|graphics?|illustrations?|designs?|labels?|tags?)|t-?shirts?|letterheads?|wallpapers?|(?:album |cover |concept )art|artworks?)$/],
  ['picture', /^(?:pictures?|images?)$/],
];
const MAKING = /^(?:please )?(?:make|compose|create|build|design|draw|produce|generate|prepare|come up with|put together|do)(?: me| us)? (?:(?:an?|the|some|one|two|three|four|five|ten|twenty|\d+|my|our|another) )?/i;
const among = (p) => {
  const own = part(p);
  if (own || !MAKING.test(p)) return own;
  const head = p.toLowerCase().replace(MAKING, '').split(/ (?:about|on|of|for|with|in|from|that|which|to|at|under|as|using|based|like|where|showing|called|named|out)\b|[,:(]/)[0].trim(), key = AMONG.find(([, re]) => re.test(head))?.[0];
  return key && !atHand(p) && planner.maker?.tools?.().some((t) => t.key === key) ? `craft:${key}` : '';
};
/** A chart of what was looked up in the same wish has its rows; alone it would have to make them up. */
const CHART = /^(?:please )?(?:make|create|draw|plot)(?: me| us)? (?:an? |the )?(?:[\w-]+ )?(?:charts?|graphs?|plots?)\b/i;
const charts = (p) => CHART.test(p) && !!planner.maker?.tools?.().some((t) => t.key === 'notebook');
/** "Write me a slow waltz" is music, while a song that is to be written may be the words alone. */
const TUNE = /^write(?: me| us)? (?:an?|the|some) (?:(?!(?:of|for|about|on|with|in|from)\b)[\w-]+ ){0,4}?(?:waltz|march|lullaby|polka|tango|sonata|prelude|nocturne|fanfare|minuet|serenade|etude|ragtime|requiem|jig|bossa nova|melody|tune|beat|jingle|instrumental|soundtrack)(?= |$)(?! (?:into|in) )/i;
const isCraft = (kind) => /^craft(?::|$)/.test(kind || '');

const ING = { make: 'mak', build: 'build', create: 'creat', design: 'design', model: 'model', render: 'render', compose: 'compos', produce: 'produc', develop: 'develop', write: 'writ', draw: 'draw', edit: 'edit', cut: 'cutt', record: 'record', draft: 'draft', prepare: 'prepar', code: 'cod', animate: 'animat' };
/** "While you build a model", "while building a model": a thing of its own, and at the same time. */
const WHILE = new RegExp(`,? (?:while|as) (?:you(?:'re| are)? |also |at the same time )*(?:also )?(${Object.entries(ING).flatMap(([v, ing]) => [v, `${ing}ing`]).join('|')})(?= )`, 'gi');
const AT_IT = /,?(?: and| but| then)? (?:while|when) you(?:'re| are) at it,?(?: (?:please|also|can you|could you))* (?=\S)/gi, UM = /(^|[\s,])(?:u+m+|u+h+m*|e+r+m*|h+m+)\b[,.]?\s*/gi; // as it is spoken
/** "And while that's running", "and meanwhile": another thing, and no word about how the first one is to be. */
const MEANWHILE = /,?(?: and| but)? (?:(?<=but )first|(?<=but )before that|meanwhile|in the meantime|at the same time|simultaneously|in parallel|on the side|while (?:that|it|this|that one)(?:'s| is)? (?:run(?:s|ning)|render(?:s|ing)|work(?:s|ing)|go(?:es|ing)(?: on)?|cook(?:s|ing)|play(?:s|ing)|print(?:s|ing)|download(?:s|ing)|being (?:made|done)|loading|happening|busy|on)|while you(?:'re| are) (?:doing|working on|busy with) (?:that|it|this)),? (?=(?:please |also |you (?:can |could )?|can you |could you )*(?:(?:i|we)(?:'d| would)? (?:want|need|like)\b|(?:write|draft|make|build|create|design|model|render|compose|produce|do|start|work|draw|edit|cut|find|look|research|record|animate|code|an?)\b))/gi;
/** "Start on my essay", "do my lab report": what it is that gets written or made. */
const BEGIN = /^(?:(?:start|begin|get started|get going|work)(?:ing)? (?:working )?(?:on|with) (?=(?:an?|my|our|the|some) )|do (?=(?:an?|my|our|some|two|three|both) ))(?:both )?/i, OWN = /^(?:an?|my|our|the|some) (?:(?!(?:of|for|about|on|with|in)\b)[\w-]+ ){0,4}?(?:essay|article|report|story|poem|letter|e-?mail|summary|review|paragraph|speech|blog post|script|paper|introduction|homework essay)s?\b/i;
/** "Do my weekly invoice" comes round again and again: that is a task they have shown him, and no new document. */
const SHOWN_HIM = /^do (?:my|our|the) (?:[\w-]+ ){0,2}?(?:weekly|monthly|daily|usual|invoices?|bills?|taxes|time ?sheets?|expenses)\b/i;
const begun = (said) => { if (SHOWN_HIM.test(said)) return said; const p = said.replace(/^(?:write|do|make)(?: me| us)? (?:the |some )?code (?:for|of) (?=an? )/i, 'code '), rest = p.replace(BEGIN, ''); return rest === p ? p : OWN.test(rest) ? `write ${rest}` : part(`make ${rest}`) ? `make ${rest}` : p; };
/** "And colour it orange", "and export it as an FBX", "and write the texts for it": more about the thing itself, for the same tool. */
/** "Name's Rae Okafor, joiner, phone is 555 0142": what is to stand on it, said as a sentence of its own. */
const STANDS_ON = /^(?:(?:the|my|our|his|her|their|its) )?(?:(?:full|first|last|company|business|shop|phone|mobile|e-?mail|web|street) )?(?:names?|phone(?: number)?|mobile|numbers?|e-?mail|address|website|url|title|subtitle|headline|slogan|tagline|motto|date|time|place|venue|price|entry|colou?rs?|fonts?|jobs?|trade|opening hours)(?:'s| is| are| should be| reads) \S/i;
const MORE_OF_IT = /^(?:(?:animate|rig|texture|colou?r|paint|smooth|shade|light|master|mix|loop|crop|resize|round|name|call|title|label|sign|frame|rotate|scale|speed|slow|fade|tune|transpose|decorate) (?:it|them)\b|(?:export|save|render|give|convert) (?:it|them|that)(?: to me)? (?:as|to|into) (?:an? )?\.?(?:pdf|png|jpe?g|svg|psd|mp3|wav|flac|midi?|stl|obj|fbx|glb|gltf|step|usdz?|dae|ply|gif|mp4|mov|pptx?|html|transparent)\b|(?:export|save|prepare|get) (?:it|them|that)(?: ready)? for (?:3-?d[- ]?)?print(?:ing)?$|(?:write|add|fill in|come up with) (?:the|its|all the|some) (?:texts?|copy|content|words|wording|labels)(?: (?:for|on|in|to) (?:it|that|them|the [\w-]+))?$)/i;
/** "Put a crown on it", "make it blue": the same, unless it is another thing from the wish that goes on it, or something else that it becomes. */
const MORE_ON_IT = /^(?:(?:put|add|write|print|include|draw|place|use) (.+?) (?:on|in|to|into|under|over|around|above|below|behind|at the (?:top|bottom|end|start|beginning) of) (it|them)|(?:make|give|keep|let) (it|them) (?!(?:in)?to |from |out of ).+)$/i;
const SOUND = /^craft:(?:music|audio)$/;
/** What something goes on, and what is hardly ever put on something else. */
const GOODS = /\b(?:cards?|flyers?|posters?|banners?|letterheads?|menus?|invitations?|covers?|thumbnails?|websites?|slides|presentation|brochures?|stickers?|labels?|t-?shirts?|posts?|tickets?|signs?|bookmarks?|calendars?)\b/i;
const MORE_OF_FILM = /^(?:(?:give me|make|export|save|create)(?: me)? )?(?:an? |the )?(?:[\w-]+ )?timeline (?:for|in|to) (?:davinci|resolve|premiere|final cut|cap ?cut|avid|(?:my |the )?(?:edit\w*|video))\b|^(?:add|put|give|burn) (?:it )?(?:some |the |an? )?(?:[\w-]+ ){0,2}?(?:subtitles|captions|titles?|title card|intro|outro|transitions?|voice-?over|text)(?: (?:to|on|under|over|in|into) (?:it|that))?$/i;
/** "Slides on black holes with a 3D render of one in it": two tools, and the second waits for the first. */
const INSIDE = /^((?:please )?(?:make|create|build|design|write|prepare)(?: me| us)? .+?) with (an? [^,]*?) (?:in|on|inside) (?:it|them)$/i, CARRIED = /^craft:(?:blender|shape|music|film)$/;
/** "I like it but make it red", "great, now make a poster with it": what he is to do stands after the praise. */
const PRAISE = /^(?:(?:oh|ok(?:ay)?|hey|bob|well|yeah|yes|wow|and|so|hmm+)[, ]+)*(?:i (?:really |do )?(?:like|love) (?:it|that|this|them|the [\w-]+|how it (?:looks|sounds))(?: (?:a lot|so much|already))?|(?:(?:that|it|this|they)(?:'s| is|'re| are| looks?| sounds?)|looks|sounds) (?:(?:really|very|pretty|so|quite|already|almost) )*(?:good|great|nice|cool|perfect|fine|ok(?:ay)?|awesome|amazing|beautiful|lovely|not bad)|(?:very |really |pretty )?(?:good|great|nice|cool|perfect|awesome|amazing|beautiful|lovely|not bad|thanks|thank you|well done)(?: (?:job|work|one|start))?)(?: so far| already)?(?:[,.!;]+ *(?:(?:but|and|now|just|only|though)[, ]+)*|,? (?:(?:but|and|now|just|only)[, ]+)+|[, ]+(?=(?:make|add|give it|change|remove|can you|could you)\b))(?=\S+ \S)/i;
const unpraised = remembered((t) => String(t).replace(/[‘’]/g, "'").replace(PRAISE, ''));
const GOOD = '(?:good|great|nice|cool|perfect|fine|awesome|amazing|beautiful|lovely|wonderful|brilliant|fantastic|excellent|gorgeous|cute|funny|super|impressive)';
const ONLY_PRAISE = new RegExp(`^(?!.*\\b(?:but|and|if|with|without|when|make|more|less|to|should|could|would)\\b)(?:(?:oh|ok(?:ay)?|hey|bob|well|yeah|yes|wow|and|so|hmm+|thanks|thank you)[,! ]+)*(?:(?:i|we) (?:really |do |just |absolutely )?(?:like|love|adore) (?:it|that|this|them|(?:the|your|this|that|how the|how your) [\\w' -]{2,40}?)(?: (?:a lot|so much|very much|already|looks|sounds|turned out))?|(?:the|this|that|your) [\\w' -]{2,40}? (?:is|are|looks?|sounds?|turned out|came out) (?:(?:really|very|pretty|so|quite|absolutely|just) )*${GOOD}|(?:what an? |such an? )?${GOOD} [\\w-]+(?: [\\w-]+)?)(?:[, ]+(?:bob|thanks|thank you|well done))*[.! ]*$`, 'i');
/** "I like the jingle", "great poster": nothing is to be made or changed. It named a thing that he can make, and he made another one, for money. */
const praises = (t) => ONLY_PRAISE.test(String(t).replace(/[‘’]/g, "'").trim());
const plainly = (v) => Object.keys(ING).find((k) => k === v.toLowerCase() || `${ING[k]}ing` === v.toLowerCase());
const WISHED = /^(?:(?:i|we)(?:'d| would)?(?: also| really)? (?:need|want|like)|give me|get me|let's have|there should be) (?=(?:an?|some|two|three|\d) )/i;
const A = '(?:an?|another|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|some|\\d{1,2}|a (?:few|couple of|set of|dozen))';
const THING = new RegExp(`^(?:${A} \\S|(?:slides|lyrics|flash ?cards|subtitles|captions) (?:about|on|from|for|of|with)\\b)`, 'i');
const WRITING = new RegExp(`^${A} (?:(?!(?:of|for|about|on|with|in)\\b)[\\w-]+ ){0,4}?(?:essay|article|report|story|short story|poem|letter|e-?mail|summary|review|paragraph|text|speech|blog post|caption|description|script|paper|abstract|introduction|titles?|headlines?|slogan|rhyme|quiz|message|tagline|press release|show notes|list|check-?list|(?<!floor |site |ground )plan|agenda|schedule|itinerary|recipe|guide|idea)s?\\b`, 'i');
const WRITE = /^(?:write|draft|compose)(?: me| us)? /i;
const HOLDS = /\b(?:with|without|showing|including|includes|featuring|containing|that has|which has|who has|wearing|holding|between|both)\b/i;
/** "With ten slides" says how long it is, and not what is on it. */
const holds = (t) => HOLDS.test(t.replace(/\bwith (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty) (?:[\w-]+ )?(?:slides?|pages?|cards?|questions?|minutes?|verses?|bars?|scenes?)\b/gi, ' '));
/** "A seating plan picture" is a picture. */
const DRAWN = /\b(?:pictures?|images?|graphics?|posters?|cards?|covers?|diagrams?|banners?|logos?)$/i, wrote = (p) => WRITING.test(p) && !DRAWN.test(p.split(/ (?:about|on|of|for|with|in|from|that|which|to)\b/i)[0]);
const NEW = /^(?:make|create|build|design|model|render|compose|produce|develop|write|draft|draw|animate|generate|prepare|record|code|program|put together|come up with)\b/i;

// What is said in other words: of the things in one row "the render" can be the one that was called a model.
const ROWS = [['model', 'render', 'sculpture', 'scene', 'figure', '3d', 'sculpt'], ['beat', 'song', 'track', 'melody', 'music', 'loop', 'tune', 'soundtrack', 'jingle', 'bassline', 'drum'], ['slide', 'deck', 'presentation', 'powerpoint'],
  ['video', 'film', 'clip', 'movie', 'trailer', 'reel', 'short'], ['picture', 'image', 'photo', 'poster', 'logo', 'flyer', 'banner', 'graphic', 'cover', 'thumbnail', 'illustration', 'collage'], ['essay', 'article', 'text', 'paper', 'story', 'report', 'letter', 'write-up', 'document', 'poem', 'speech', 'script'],
  ['chart', 'plot', 'graph', 'diagram', 'figure'], ['notebook', 'analysis'], ['website', 'site', 'page', 'webpage'], ['app', 'game', 'program', 'tool'], ['flashcard', 'card', 'deck'], ['table', 'list', 'comparison', 'sheet', 'spreadsheet', 'result', 'research', 'finding', 'compare', 'find', 'finding']];
const PICTURED = /\b(?:render|picture|image|photo|screenshot|snapshot|shot|figure)s?\b/i;
/** Before "about foxes" stands what it is, after it what it is about. "The essay into slides" is slides. */
const headOf = (p) => p.replace(/^[^,.]{2,60}? into (?=\S)/i, '').split(/\b(?:about|on|of|for|with|in|from|that|which|to)\b/i)[0];
const words = (s) => (s.toLowerCase().match(/[\p{L}\d][\p{L}\d-]*/gu) || []).map(singular);
const EMPTY = new Set(['make', 'write', 'create', 'build', 'the', 'and', 'for', 'about', 'with', 'from', 'into', 'some', 'that', 'this', 'short', 'long', 'good', 'nice', 'small', 'little', 'new', 'high', 'quality', 'low', 'poly', 'blender', 'word', 'minute', 'second']);
const KEEPS = /^(?:make|create|build|design|model|sculpt|code|program|write|draft|compose|produce|develop|generate|prepare|come up with|put together|render|animate|draw|record)(?: me| us)? (?=(?:an?|the|some|my|our) )/i;
/** "Low-poly fox" for "Build a low-poly fox in Blender": what he calls it in the list and when he speaks of it. */
function called(text) {
  const t = text.split('\n')[0].replace(/^(?:turn|make|convert|change) (?:the |my |this |that )?([^,.]{2,30}?) into (?:an? |some )?([^,.]{3,30})$/i, (_, a, b) => (/^(?:it|them|both|everything|that|this|those|these)$/i.test(a) ? b : `${b} from the ${a}`)).replace(KEEPS, '').replace(/^(?:make|create|build|write|draft|compose) /i, '').replace(/^(?:an?|the|some|my|our) /i, '').replace(/ (?:in|with|using) (?:blender|word|excel|powerpoint|photoshop|jupyter|fl studio|ableton(?: live)?|bandlab|canva|tinkercad)\b/i, '').replace(/ (?:from|of|about|for|with|out of|based on) (?:it|that|this|them|both|those|these)$/i, '').trim();
  return t.length > 3 && t.length < 60 ? capital(t) : '';
}
/** By which words a part can be meant: { is: what it is, about: what it is of } */
function namesOf({ text, title = '' }) {
  const all = `${text.split('\n')[0]} ${title}`, head = words(headOf(text)), is = new Set(head.filter((w) => !EMPTY.has(w)));
  for (const row of ROWS) if (row.some((w) => is.has(w))) row.forEach((w) => is.add(w));
  return { is, about: new Set(words(all).filter((w) => w.length > 2 && !EMPTY.has(w))) };
}

const IT_MS = 30 * 60e3, lately = (p) => !p.job?.endedAt || Date.now() - p.job.endedAt < IT_MS;
const looksUp = (x) => x.kind === 'web' || (x.kind === 'think' && !WRITE.test(x.text));
/** All parts that "the essay", "the fox" or "it" may mean. More than one: the words do not tell which. */
function fitting(phrase, all) {
  const parts = all.filter((p) => !p[PUT]);
  // "A poster and a presentation about them": of several things those are meant that were looked up.
  const found = /^(?:them|those|these)$/i.test(phrase.trim()) ? parts.findLast(looksUp) : null;
  if (found) return [found];
  // What was over a while ago is not "it" any more; by its name it still is meant.
  if (/^(?:it|that|this|them|those|these|the (?:thing|result|file|whole thing))$/i.test(phrase.trim())) return parts.filter(lately).slice(-1);
  const said = words(phrase.replace(/^(?:the|my|our|that|this|its|their|a|an) /i, '')).filter((w) => !EMPTY.has(w));
  if (!said.length) return [];
  // “The music”, “the slides”: every piece of that sort, whatever it is called.
  const sort = said.length === 1 && { music: 'craft:music', slide: 'craft:slides', presentation: 'craft:slides' }[said[0]], pieces = sort ? parts.filter((p) => p.kind === sort && (p.job || lately(p))) : [];
  if (pieces.length > 1 && pieces.every((p) => p.job && !p.job.ended)) return pieces;
  const known = parts.map((p) => ({ p, ...namesOf(p) })), named = (is) => known.filter((n) => said.some((w) => is(n).has(w)) && said.every((w) => is(n).has(w) || n.about.has(w))).map((n) => n.p);
  // First by its own name, then by what its program is for: "the model" is the fox in Blender, too.
  // And "the poster" is the poster, even though the logo is a picture as well, and not the job that has put it into a letter.
  // Of two of the same sort it only settles which when the word stands nowhere in the other: “the climate slides” may be both, when both are about the climate, and “the music” is every piece of it.
  const kin = named((n) => n.is), twins = kin.length > 1 && kin.every((p) => p.kind === kin[0].kind) && kin.every((p) => said.every((w) => words(`${p.text.split('\n')[0]} ${p.title || ''}`).includes(w) || ROWS.some((row) => row.includes(w) && row.some((x) => words(headOf(p.text.split('\n')[0])).includes(x))))) && said.some((w) => !ROWS.some((row) => row.includes(w)));
  const literal = kin.length > 1 && !twins ? kin.filter((p) => said.some((w) => words(`${headOf(p.text.split('\n')[0])} ${headOf(p.title || '')}`).includes(w))) : [], nearer = literal.length ? literal : kin, selves = nearer.filter((p) => !['pc', 'hands'].includes(p.kind)), own = selves.length ? selves : nearer, fit = own.length ? own : named((n) => new Set(isCraft(n.p.kind) ? words(n.p.makes || planner.maker?.makes?.(n.p.kind.slice(6)) || '').filter((w) => !EMPTY.has(w)) : []));
  // "The bike" is the used bike and not the bike helmet: what a thing is comes before what it is for.
  const noun = (p) => words(headOf(p.text.split('\n')[0]).split(/ (?:under|below|over|near|by|at|between|like|who|where|as) /i)[0]).at(-1), itself = fit.length > 1 && !(twins && isCraft(kin[0].kind)) ? fit.filter((p) => noun(p) === said.at(-1)) : [];
  if (itself.length) return itself;
  if (fit.length) return fit;
  const about = known.filter((n) => said.every((w) => n.about.has(w))).map((n) => n.p), made = about.filter((p) => isCraft(p.kind));
  return made.length === 1 ? made : about; // "the fox" is the model of one, rather than the essay about them
}
const ALL = /^(?:(?:them|these|those)(?: both| all)?|both(?: of (?:them|these|those))?|the two(?: of them)?|all (?:of (?:them|it|these|those)|two|three|four)|everything)$/i;
/** "A logo, a jingle and a video with both": all that are meant when it is more than one thing that was made, or null. */
function fewOf(phrase, parts) {
  if (!ALL.test(phrase.trim()) || (/^(?:them|these|those)$/i.test(phrase.trim()) && parts.some(looksUp))) return null;
  const last = parts.at(-1), row = parts.filter((p) => (isCraft(p.kind) || (p.kind === 'think' && WRITE.test(p.text))) && lately(p) && (!p.job || (p.job.group && p.job.group === last.job?.group)));
  const few = /^(?:both|the two|all two|.* both$)/i.test(phrase.trim()) ? row.slice(-2) : row;
  return few.length > 1 ? few : null;
}
/** The one that is meant; null for none, false when several would do. */
function meantBy(phrase, parts) {
  const all = fitting(phrase, parts);
  return all.length > 1 ? false : all[0] || null;
}

const REF = "(?:it|(?:them|these|those)(?: both| all)?|both(?: of (?:them|these|those))?|all (?:of (?:them|it)|three|four)|everything|that|this|those|these|(?:the|my|our|that|this|its) [\\w'-]+(?: (?!(?:in|into|to|on|onto|under|for|as|when|once|and|at|of|with)\\b)[\\w'-]+){0,3})";
const WHEN = /,? (?:when|once|as soon as|after) (?:it|that|they|both|this|everything|the [\w-]+)(?:'s| is|'re| are| has| have) (?:all )?(?:ready|done|finished|there|made|written|been written)$/i;
/** What these make consists of words and numbers: a paper about the analysis is nothing without what came of it. */
const TELLS = /^craft:(?:latex|slides|cards|notebook)$/;
/** "Put a render of it into the essay". */
const JOIN = new RegExp(`^(?:then )?(?:put|insert|include|embed|place|paste|drop|lay|add|use|set|attach|stick|work) (.{2,80}?) (?:in|into|to|onto|on|on top of|under|underneath|beneath|behind|inside|at the (?:end|top|start|beginning) of|as (?:the |a |an )?[\\w -]{3,24}? (?:of|for|in|on)) (${REF})(?: as (?:a |an )?(?:pictures?|figures?|illustrations?|soundtrack|background))?$`, 'i');
const OF = new RegExp(`\\b(?:of|from) (${REF})$`, 'i');
/** What is made of another thing, and not only to go with it. */
const MADE_OF = new RegExp(`\\b(?:from|out of|based on|of|using|(?<!\\bgoes |\\bgo )with|after|according to|to match|matching|fitting|that (?:fits|matches|goes with)|summari[sz]ing|under|over|behind|to the length of|(?:that |which )?(?:has|have|holds?|uses?|using|shows?|contains?|includes?|including|containing|combines?|compares?|explains?|goes? through)) (${REF})\\b`, 'gi');
/** "With the jingle and the logo": what goes on behind the first. */
const ALSO = new RegExp(`^(?:,| and|, and) (${REF})\\b`, 'i');
/** "Turn that into five slides", "make a poster out of it": made of the thing itself. */
const TURNED = new RegExp(`^(?:then )?(?:turn|make|convert|change|transform|translate|put|summari[sz]e|shorten|proofread|record|read) (${REF}) (?:in)?to\\b`, 'i');
const GOES_WITH = new RegExp(`\\b(?:for|about|on|to go with) (${REF})\\b`, 'gi');
/** These are nothing without the thing itself, even when they are only said to be "for" it. */
const NEEDS = /\b(?:subtitles?|captions?|thumbnail|voice-?over|transcript|summary|chart|plot|flash ?cards|quiz|slides|trailer|cover picture|case|enclosure|housing|holder|mount)\b/i;
const MADE_FROM = new RegExp(`\\b(?:from|of|with|using|about|out of|has|uses) (?:${REF})\\b`, 'i');
const OUTCOME = /\bcomparison\b|\b(?:the|your) (?:winner|winning \w+|best(?: one| of them)?|cheapest(?: one)?|top (?:one|two|three|pick|\w+)|results?|findings|data|numbers|figures|prices|facts|answer)\b/i, THEIRS = /\b(?:of|about|for|from|with|on|under) (?:their|its) /i;
const VERSION = /\b(?:the|your) (?:[\w-]+ )?(?:version|translation)\b/i, REWORKS = /^(?:translate|rewrite|shorten|simplify|turn|summari[sz]e)\b/i;
/** Writing that is about something else in the same wish, which it does not name. */
const SUMS = /^(?:write|draft)(?: me| us)? (?:(?:the|its|their) (?!essay|article|story|letter|poem|speech)|an? (?:[\w-]+ )?(?:summary|conclusion|overview|caption|description)\b(?! (?:of|on|about|for) ))/i;
/** "Make the render my wallpaper": nothing new is made, what is there gets a place. */
const PLACES = new RegExp(`^(?:then )?(?:make|set|use|put|turn|have) (${REF}) (?:(?:as|to be|into|up as|on) )?(?:my|the|our|your) (?:new )?(?:wallpaper|(?:desktop|windows|teams|zoom) (?:wallpaper|background|picture)|lock ?screen(?: (?:picture|image))?|screen ?saver|(?:profile|account) picture)$`, 'i');
const OPEN = /\b(?:fl studio|ableton(?: live)?|bandlab|tinkercad|canva|photoshop|premiere|davinci|capcut|blender)\b/i;

/** "Import it into FL Studio": that is done in the user's own window, so it is a job of its own once the thing is there. */
const FINDS = /^(?:find(?: out)?|look (?:up|for|into)|research|compare|search(?: for)?|check|get)\b/i, SEEK = /^(?:find|look for|search for|get)(?: me| us)? (?=(?:an?|some|two|three) )/i;
const INTO = new RegExp(`^(?:then )?(?:import|open|load|bring|drag|get|send|upload|put|drop) (${REF}) (?:in|into|to|up in|with) (?:my |the |a new project in )?(${OPEN.source.replace(/\\b/g, '')})(?: project| for me)?$`, 'i');

/** "Put them together into a video": the thing that is to be made, with what goes into it. */
const TOGETHER = new RegExp(`^(?:then )?(?:put|combine|merge|join|mix|edit|cut|turn|make|bring) (it|(?:them|these|those)(?: both| all)?|both(?: of (?:them|these|those))?|all (?:of (?:them|it)|three|four)|everything)(?: together)? (?:in|into|on|onto|as|to) ((?:(?:an?|one) (?:[\\w-]+ ){0,4}?|)[\\w-]+(?: (?:about|for|of|that|with|on) .+)?)$`, 'i');
/** "Put the picture and the waltz together as a short film". */
const THESE = new RegExp(`(^|[,.;:] |\\b(?:and|then) )(?:put|combine|merge|join|mix|edit|cut) (${REF}(?:, ${REF})*,? (?:and|with) ${REF})(?: together)? (?:in|into|as|to) ((?:an?|one) (?:[\\w-]+ ){0,4}?(?:films?|movies?|videos?|clips?|trailers?|slide ?shows?|presentations?|posters?|collages?|documents?|pdfs?|reels?))(?=$|[,.;])`, 'i');
const joined = (p) => { const m = TOGETHER.exec(p); return m ? `make ${m[2]} ${/ with /i.test(m[2]) ? 'and use' : 'with'} ${m[1]}` : ''; };
/** A film needs something to show: with a picture or a model from the same wish the film tool can make one. */
const FILMED = /^(?:make|create|edit|cut|produce)(?: me| us)? (?:an? |the )?(?:[\w-]+ ){0,4}?(?:videos?|clips?|films?|movies?|trailers?|teasers?|reels?|slide ?shows?|montages?)\b/i, SHOWN = /^craft:(?:blender|picture|photo|photoshop|film|notebook|shape|slides)$/;
/** What is made of things that are there by then is cut together from them. “motion” makes its pictures out of nothing. */
const OF_THEM = /\b(?:with|from|of|using|out of) (?:it|them|both|these|those|everything|all of (?:it|them)|the [\w-]+(?:,| and) the [\w-]+)\b/i;
const films = () => !!planner.maker?.tools?.().some((t) => t.key === 'film');
const WITH = new RegExp(`\\b(?:with|from|of|using|out of|has|have|holds|shows|uses|contains) (?:it|them|both|these|those|everything|all|(?:the|my) [\\w-]+)\\b`, 'i');

/** "Put the logo on a business card", "put the poster into a Word document": something new, with that in it. */
const ON_NEW = new RegExp(`^(?:then )?(?:put|insert|include|place|paste|embed|use|add|lay) (${REF}) (?:in|into|on|onto|under|behind) (an? (?:new |blank |fresh )?(.+))$`, 'i'), PAPER = /^(?:word (?:doc(?:ument)?|file|page)|word|pdf(?: (?:document|file))?|doc(?:ument)?|page)\b/i, PAPER_TEXT = /^with ((?:an? |some )?(?:[\w-]+ ){0,3}?(?:text|description|paragraph|introduction|story|poem|words)\b(?: (?:about|on|for|that|which|describing) .+)?)$/i;

const more = (p, out) => {
  const m = MORE_ON_IT.exec(p), what = m?.[1];
  // "Write a story that is set in it" is a story; "write our address on it" stands on the thing itself.
  if (m && /^(?:write|draw)\b/i.test(p) && WRITING.test(what || '')) return false;
  return !!m && (out.length === 1 || !/them/i.test(m[2] || m[3])) && !(what && (/^(?:it|them|both|everything|those|these)$/i.test(what) || tool(`make ${what}`) || words(headOf(what)).some((w) => w.length > 2 && !EMPTY.has(w) && out.some((o) => namesOf(o).is.has(w)))));
};

/** "…, 8 slides, with notes" and "… and make it an MP3" say how the thing before it is to be, and wish for no second one. */
const SIZE = /^(?:(?:about|around|maybe|only|just|at most|up to|max(?:imum)?) )?(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|\d{1,3})(?: or \w+| to \w+|-\d{1,3})? (?:slides?|pages?|cards?|minutes?|seconds?|bars?|scenes?|questions?|frames?)\b(?! (?:about|on|of|decks?|shows?|games?|designs?|layouts?)\b)/i;
const FORM = /^(?:make|save|export|store|turn|convert|give me|render|output)(?: (?:it|them|that|this|the \w+))?(?: (?:as|to|into|in))?(?: (?:an?|the))? (?:pdf|png|jpe?g|svg|webp|gif|mp3|mp4|mov|wav|flac|ogg|m4a|midi|stl|pptx|power ?point)s?(?: (?:file|version|format))?(?: (?:of|from) (?:it|them|that|this))?$/i;
/** "A business card for me, name on the front": that is no name to be given. */
const THERE = /^(?:name|address|title|date|logo|photo|text) (?:on|in|at) (?!the (?:web|internet)\b)/i;
const HOW = /^(?:make|keep) (?:it|them|that|this) (?!into\b|for\b|with\b)/i;
/** "Analyze sales.xlsx and tell me what stands out": the answer stands in the notebook. */
const FINDINGS = /^(?:tell|show|explain to) me (?:what|which|how|where|when|why|whether|if)\b/i;
/** "Read chapter 3 of bio.pdf and make cards": that is what the cards are made of. "Make 15 basic and 10 cloze cards" is one pile. */
const FROM_IT = /^(?:read|look (?:at|through|over)|go through|open|take|use) .*(?:\.[a-z]{2,5}\b|\b(?:chapters?|pages?|notes|script|slides)\b)/i, HALF = /^(?:make|create|write|generate|prepare)(?: me| us)? \d{1,3} [\w-]+$/i;
/** @returns whether it only says more about the thing before it, which a tool makes */
function detail(p, before) {
  const was = before && part(before.bare || before.text);
  if (!was) return false;
  if (SIZE.test(p) || THERE.test(p) || (was === 'craft:notebook' && FINDINGS.test(p))) return true;
  const mine = FORM.test(p) || HOW.test(p) ? part(p) : null;
  return FORM.test(p) || (mine !== null && (!mine || mine === was));
}

const ON_PAPER = /\b(?:drawings?|sketch(?:es)?|diagrams?|pictures?|photos?|instructions?|manuals?|guides?|tutorials?|parts lists?|lists?|budgets?|quotes?|price lists?|names?|videos?|animations?)$/i;

/** "Take the survey from my notes", "use that table": what the next one is made of. Nothing is wished for with it alone. */
const KEPT_IN = '(?:notes?|e?-?mails?|messages?|tables?|lists?|spread ?sheets?|sheets?|pages?|documents?|files?|pdfs?|articles?|essays?|texts?|website|calendar|screen|chapters?|reports?|data|numbers|figures|results|survey|folder)';
const SOURCE = new RegExp(`^(?:take|use|get|grab|pull|read|fetch|copy|collect|go through|look (?:at|through|over)|open)(?: me| out)? (?:.+? (?:from|out of|in|off|on) )?(?:my|our|the|that|this|these|those|his|her|their)\\b.*\\b${KEPT_IN}\\b`, 'i');
/** "Use my logo and make a business card": the tool lays it in itself. */
const LAID_IN = /^(?:take|use|get|grab) (?:my|our|the|this|that) (?:[\w-]+ ){0,2}(?:logos?|photos?|pictures?|drawings?|selfies?|portrait)$/i;
const isSource = (p) => SOURCE.test(p) && !tool(p), SUBJECT = / (?:about|on|of|for) \S/i;
/** "From my notes on volcanoes, make slides and a quiz". */
const OUT_OF = new RegExp(`^(?:from|using|with|based on|out of|going by) ((?:my|our|the|that|this|these|those) [^,]{0,60}?\\b${KEPT_IN}\\b[^,]{0,40}), (?=(?:please )?(?:make|create|design|draw|build|write|compose|prepare|produce)\\b)`, 'i');

/** @returns [{ text, next, bare: the same without what is only more about the thing itself }] in the order they were said */
const orders = (p) => starts(p) || !!part(p);
function pieces(text) {
  const open = opening(text, orders);
  if (open.said) { const rest = piecesOf(open.text); return rest.length > 1 ? rest : []; }
  return piecesOf(text);
}
function piecesOf(text) {
  const t = unpraised(straight(unfold(straight(text).replace(UM, '$1')))).replace(/^(?:(?:ok(?:ay)?|hey|hi|so|and|now)[, ]+)*(?:bob[, ]+)?(?=\S)/i, '').replace(AT_IT, ' and also ').replace(MEANWHILE, ' and also ').replace(/^((?:make|create|design|draw|do)(?: me| us)?) both (?=an? )/i, '$1 ').replace(WHILE, (_, v) => ` and also ${plainly(v)}`).replace(LEAD, '').replace(WISHED, '').replace(THESE, (_, lead, both, what) => `${lead}make ${what} with ${both.replace(/ together$/i, '')}`).replace(OUT_OF, 'use $1, '), list = clauses(t, JOINT), out = [];
  if (MEANS.test(t) || PROVIDED.test(t)) return [];
  const called = list.length > 1 ? among : part;
  for (let i = 0; i < list.length; i += 2) {
    const joint = list[i - 1] || '', raw = (list[i] || '').trim();
    let p = raw.replace(POLITE, '').replace(WISHED, '');
    const next = /\bthen\b/i.test(joint) || /^(?:after that|next|then|finally)\b/i.test(p), before = out.at(-1);
    p = asOrder(begun(p.replace(COUNTED, '').replace(POLITE, '').replace(WISHED, '').trim()));
    if (!p) continue;
    if (TUNE.test(p)) p = p.replace(/^write/i, 'compose');
    if (before && onRow(p, before.text, next)) { before.bare ||= before.text; before.text += joint + raw; continue; }
    if (before && !next && usedFor(p, before.text, list[i + 2])) { before.bare ||= before.text; before.text += joint + raw; before.uses = true; continue; }
    if (before && checked(p)) { before.bare ||= before.text; before.text += joint + raw; continue; }
    const both = joined(p), was = before ? part(before.bare || before.text) : '';
    if (both && (part(both) || (FILMED.test(both) && films()))) p = both;
    if (isCraft(was) && (MORE_OF_IT.test(p) || STANDS_ON.test(p) || more(p, out) || (was === 'craft:film' && MORE_OF_FILM.test(p)))) { before.bare ||= before.text; before.text += joint + raw; continue; } // "it" is the thing itself
    // "A logo and a poster, and make them blue": each of them hears it.
    if (out.length > 1 && isCraft(was) && more(p.replace(/\bthem\b/i, 'it'), out) && /\bthem\b/i.test(p) && out.every((o) => isCraft(part(o.bare || o.text)))) { for (const o of out) { o.bare ||= o.text; o.text += `, and ${p.replace(/\bthem\b/i, 'it')}`; } continue; }
    const [, whole, inside] = INSIDE.exec(p) || [], laid = inside && part(`make ${inside}`), into = laid && part(whole);
    if (into && laid !== into && CARRIED.test(laid)) { out.push({ text: `make ${inside}`, next }, { text: `${whole} with ${inside.replace(/^an? /i, 'the ')} in it`, next: true }); continue; }
    if (!next && detail(p, before)) { before.bare ||= before.text; before.text += joint + raw; continue; }
    if (!next && before && !tool(before.text) && ((FROM_IT.test(before.text) && NEW.test(p) && tool(p)) || (HALF.test(before.text) && /^\d/.test(p) && tool(`make ${p}`)))) { before.text += joint + raw; continue; }
    // "Take the numbers from that table and make a chart": the chart is made of them, and not beside that.
    if (before && !before.source && NEW.test(p) && among(p) && LAID_IN.test(before.text)) { before.bare = p; before.text += joint + raw; continue; }
    if (before && NEW.test(p) && (among(p) || charts(p)) && !MADE_FROM.test(p)) {
      const source = before.source ? before : isSource(before.text) ? before : before.from;
      if (source && !(SUBJECT.test(p) && source !== before)) {
        if (source === before && !before.source && planner.notes?.(before.text)) { before.bare = p; before.text += joint + raw; continue; } // his own notes are handed to it, see ./own-notes.js
        source.source = true;
        out.push({ text: p, next, from: source });
        continue;
      }
    }
    if (begins(p) || (ASKED.test(p) && (!out.length ? list.length > 2 : /[;.\n]|\balso\b/i.test(joint))) || INTO.test(p) || (!THING.test(p) && !!tool(p)) || ((NEW.test(p) || /^(?:3-?d[- ]?print|set|cut|clean up|edit|master|trim|plot|wire) /i.test(p)) && !!called(p))) { out.push({ text: p, next }); continue; }
    // "Find a gift for my dad, a card for him and a restaurant for Saturday": all of it is looked for.
    const sought = before && !next && THING.test(p) && !MADE_FROM.test(p) && SEEK.exec(before.text)?.[0];
    if (sought && !holds(before.text)) { out.push({ text: `${sought}${p}`, next }); continue; }
    const named = THING.test(p) && (wrote(p) ? `write ${p}` : called(`make ${p}`) || (films() && WITH.test(p) && FILMED.test(`make ${p}`)) ? `make ${p}` : '');
    if (named) {
      const from = !SUBJECT.test(p) && (before?.from || (before?.source && before)) || undefined; // "slides and a quiz" from the same notes
      const mine = called(named), same = mine && mine === was && SCENES.has(mine.slice(6)) && !words(headOf(p)).some((w) => words(headOf(before.text)).includes(w) && w.length > 2 && !EMPTY.has(w));
      // "A poster with a fox and a song on it": what stands in a list of what is on it is a part of it.
      if (before && !same && !(holds(before.text) && !/\bfor\b|\b(?:uses?|from|with|about|of|under) (?:it|them)\b/i.test(p) && !out.some((o) => namesOf(o).is.has(singular(/\b(?:from|with|of|under|using) (?:the|my|our) ([\w-]+)/i.exec(p)?.[1] || '-'))))) { out.push({ text: named, next, ...(from && { from }) }); continue; }
      if (!before) { out.push({ text: named, next }); continue; }
      if (!same) before.doubt = true;
    // Beside a model a drawing or a parts list of it is another thing, and no object in the scene.
    } else if (before && THING.test(p) && !holds(before.text) && SCENES.has(was.slice(6)) && ON_PAPER.test(headOf(p).trim())) { out.push({ text: `make ${p}`, next }); continue;
    } else if (before && THING.test(p) && !holds(before.text) && !SCENES.has(was.slice(6))) before.doubt = true; // "a poster and a short trailer": who makes that is not known
    if (!before) return [];
    before.text += joint + raw;
  }
  return out;
}

/** What is written about a thing from the wish needs to know what it is, and not that it is there: a story about the fox is begun beside the model of it. */
const ONLY_NAMED = /\b(?:story|stories|poems?|slogans?|taglines?|rhymes?|announcements?|titles?|names?|headlines?|lyrics|posts?|toasts?|messages?|letters?|invitation texts?|press texts?|hashtags?|(?:menu|flyer|website|ad|promo|press|welcome|marketing|product) (?:text|copy|descriptions?)|bio)\b/i, NEEDS_IT = /\b(?:(?<!product )descriptions?|notes|summar(?:y|ies)|reviews?|manuals?|instructions|documentation|reports?|captions?|subtitles|transcripts?)\b/i;
const DOUBT = Symbol('doubt'), PUT = Symbol('put'); // PUT: nothing new came of it, so it is never "it"
/** Every part after those that it waits for, numbered anew. null when they wait for each other. */
function sorted(parts) {
  const out = [], left = [...parts];
  while (left.length) {
    const i = left.findIndex((p) => p.after.every((n) => typeof n !== 'number' || out.some((x) => x.n === n)));
    if (i < 0) return null;
    out.push(...left.splice(i, 1));
  }
  const now = new Map(out.map((p, i) => [p.n, i + 1]));
  return out.map((p, i) => ({ ...p, n: i + 1, after: [...new Set(p.after.map((n) => now.get(n) ?? n))] }));
}

// What the tool does by itself on the way: it reads what it was given, counts, and says what came out.
const BESIDE = /^(?:(?:read|look at|take|use|go through|open|check) .*(?:\.\w{2,5}\b|\b(?:my|our|the|these|this) (?:[\w-]+ )?(?:notes?|slides|files?|table|chapters?|text|data|pdf)\b)|(?:tell|show|give) (?:me|us)\b|(?:make|create|build|write) (?:\d+|one|two|three|four|five|six|ten|twenty|a few|some)(?: [\w-]+){1,2}$)/i;
/** "Make 15 basic and 10 cloze cards", "plot sales.csv and tell me what stands out": one thing in one tool, however often there is an "and". Two jobs would cost twice and tear it apart. */
function single(text, parts) {
  const made = parts.filter((p) => isCraft(p.kind)), rest = parts.filter((p) => !isCraft(p.kind));
  return made.length === 1 && rest.length > 0 && !made[0].project && made[0].kind === tool(text) && rest.every((p) => BESIDE.test(p.text) && (!p.kind || p.kind === 'pc'));
}

/**
 * @param known as for wishes()  @param others jobs that are under way or just done, for "put it into the essay": [{ id, title, text, kind }]
 * @param changes (text) => { job } or { entry }: what of theirs a sentence like "make the fox bigger" changes, see ./aware.js
 * @returns { parts: as wishes() gives, sure, whole: the wish, for those who make a part of it, jobs: Map of 'job:ID' -> job, for `after`,
 *   said: [{ job, text }] what a job under way has to hear }, or null when nothing in it is made by a tool
 */
function made(text, { known = () => false, others = [], changes = null } = {}) {
  if (!planner.maker) return null;
  const list = pieces(text), jobs = new Map(), before = others.map((j) => ({ n: `job:${j.id}`, kind: j.kind === 'craft' ? `craft:${j.tool || ''}` : j.kind, text: j.text || j.title, title: j.title, job: j }));
  // Nothing of it is for a tool, as in nearly all that is said in a day. It is not looked at any closer.
  if (!before.some((b) => isCraft(b.kind)) && !list.some(({ text, bare: p = text }) => tool(p) || (list.length > 1 ? among(p) || (charts(p) && list.some((x) => FINDS.test(x.text))) : part(p)) || changes?.(p))) return null;
  let sure = !list.some((x) => x.doubt);
  // Most of what is said has nothing to do with tools, and that is seen before anybody else is asked what he knows.
  const near = (p) => before.length > 0 && (INTO.test(p) || JOIN.test(p) || ON_NEW.test(p) || LEANS.test(p) || MADE_OF.test(p) || GOES_WITH.test(p));
  if (!list.some(({ text, bare: p = text }) => { MADE_OF.lastIndex = GOES_WITH.lastIndex = 0; return tool(p) || (list.length > 1 ? among(p) || charts(p) : part(p)) || near(p) || changes?.(p); })) return null;
  MADE_OF.lastIndex = GOES_WITH.lastIndex = 0;
  /** "Make a poster with it", when that was made a moment ago. */
  const refers = (p) => before.length > 0 && [...p.matchAll(MADE_OF), ...p.matchAll(GOES_WITH)].some(([, ref]) => !!meantBy(ref, before));
  // "Now make a business card and a flyer with it": both with the logo that was made before, and not a flyer with a card on it.
  const goods = list.length > 1 && before.some((b) => isCraft(b.kind) && lately(b)) && /\b(?:with|from|using) (?:it|that|this)$/i.test(list.at(-1).text) && list.every(({ text: p }) => GOODS.test(headOf(p)));
  if (goods) for (const x of list.slice(0, -1)) if (!/\b(?:with|from|using) /i.test(x.text)) x.text += ' with it';
  const parts = [], said = [], end = (sure) => ({ parts, sure, doubts: parts.filter((p) => p[DOUBT]).map((p) => p.n), whole: text, jobs, said }), use = (p) => { if (p?.job) jobs.set(p.n, p.job); return p?.n; };
  /** "A flyer with it", after a logo and a jingle: what can be seen on one. */
  const seen = (kind) => (/^craft:(?:picture|photo|photoshop|slides|shape)$/.test(kind) ? before.findLast((b) => lately(b) && isCraft(b.kind) && !SOUND.test(b.kind)) : null);
  let changed = null, about = null; // what "about it" was the last time: "a banner about it and a post about it"
  const numberOf = new Map();
  for (const one of list) {
    const { text: raw, next, bare = raw, doubt = false, source = false, from = null } = one;
    numberOf.set(one, parts.length + 1);
    // "Make a t-shirt design and put a dragon on it": "it" is what stands before in the same wish, and nothing that was made earlier.
    const leans = /\b(?:it|them)\b/i.test(raw) && (parts.length || changed), c = leans ? changed : changes?.(raw);
    changed = c;
    if (c?.job) { // it hears that at its next turn, and "it" is that one from here on
      const b = before.findIndex((x) => x.job === c.job);
      said.push({ job: c.job, text: capital(raw) });
      if (b >= 0) before.push(...before.splice(b, 1));
      continue;
    }
    if (c?.entry && leans && parts.at(-1)?.project === c.entry.id) { parts.at(-1).text += `. ${capital(raw)}`; continue; }
    if (c?.entry) { parts.push({ n: parts.length + 1, kind: `craft:${c.entry.tool}`, title: c.entry.title, text: capital(raw), project: c.entry.id, after: [] }); continue; }
    // Which one is meant is not certain: the part is kept in their words, and asked about.
    const unclear = () => { sure = false; parts.push({ n: parts.length + 1, kind: '', text: capital(raw), after: [], [DOUBT]: true }); };
    let dim = doubt;
    const here = () => [...before, ...parts], fresh = ON_NEW.exec(raw.replace(WHEN, '')), goes = fresh && (meantBy(fresh[1], parts) ?? meantBy(fresh[1], before));
    if (goes && PAPER.test(fresh[3])) {
      // The words that go with it are written beside it; laying both into a file then takes nobody's thoughts.
      const rest = fresh[3].replace(PAPER, '').trim(), wrote = PAPER_TEXT.exec(rest), as = /\bpdf\b/i.test(fresh[2]) ? 'PDF' : 'Word document';
      if (wrote) parts.push({ n: parts.length + 1, kind: 'think', title: '', text: `Write ${wrote[1]}`, after: [] });
      const simple = wrote || !rest || /^(?:document|file)$/i.test(rest);
      parts.push({ n: parts.length + 1, kind: 'pc', title: capital(`Document with ${fresh[1]}`).slice(0, 60), text: simple ? `Put ${fresh[1]} into ${wrote ? 'the text' : 'a new document'}, and save it as a ${as}` : `${capital(raw.replace(WHEN, ''))}, and save it`, after: [...(wrote ? [parts.length] : []), use(goes)] });
      continue;
    }
    const on = goes ? `make ${fresh[2]} with ${fresh[1]}` : '', p = on && (part(on) || (FILMED.test(on) && films())) ? on : raw.replace(WHEN, ''), itself = bare === raw ? p : bare, plain = unquoted(itself), makes = tool(itself) || (list.length > 1 || refers(plain) ? among(itself) : bare !== raw ? part(itself) : ''), own = makes === 'craft:motion' && FILMED.test(p) && OF_THEM.test(p) && films() ? '' : makes, film = !own && FILMED.test(p) && films();
    const open = INTO.exec(plain), it = open && (meantBy(open[1], parts) ?? meantBy(open[1], before));
    if (it === false) { unclear(); continue; }
    if (it && isCraft(it.kind)) {
      parts.push({ n: parts.length + 1, kind: 'hands', title: `“${it.title || headOf(it.text)}” in ${open[2]}`, text: capital(p), after: [use(it)] });
      continue;
    }
    const spot = PLACES.exec(plain), set = spot && (meantBy(spot[1], parts) ?? meantBy(spot[1], before));
    if (set === false) { unclear(); continue; }
    if (set && isCraft(set.kind) && !SOUND.test(set.kind)) {
      if (!set.job && !/^craft:(?:picture|photo|photoshop)$/.test(set.kind) && !/PNG/.test(set.text)) set.text += '. Also save a rendered picture of it as a PNG';
      parts.push({ n: parts.length + 1, kind: 'pc', text: capital(p), after: [use(set)], [PUT]: true });
      continue;
    }
    const join = JOIN.exec(plain);
    if (join && !(own && NEW.test(p))) {
      const [, what, where] = join, into = meantBy(where, parts) ?? meantBy(where, before), rest = here().filter((x) => x !== into), of = OF.exec(what)?.[1] || what, thing = meantBy(of, rest.filter((x) => parts.includes(x))) ?? meantBy(of, rest) ?? (PICTURED.test(what) && !OF.test(what) ? rest.filter((x) => isCraft(x.kind)).at(-1) : null);
      if (into === false || thing === false) { unclear(); continue; }
      if (thing && !thing.job && isCraft(thing.kind) && PICTURED.test(what) && !/PNG/.test(thing.text)) thing.text += '. Also save a rendered picture of it as a PNG';
      if (thing && into?.job && isCraft(into.kind)) { // the poster that is there, or is being made, goes on as it is, with the logo in it
        parts.push({ n: parts.length + 1, kind: into.kind, title: into.title || '', text: capital(p), project: into.job.made || into.job, after: [...new Set([...(into.job.ended ? [] : [use(into)]), use(thing)])] });
        continue;
      }
      if (thing && into && isCraft(into.kind) && !into.job) { // the tool lays it in itself, once it is there
        into.after.push(use(thing));
        into.text += `. ${capital(p)}`;
        continue;
      }
      if (thing) {
        const user = !into && OPEN.test(where);
        parts.push({ n: parts.length + 1, kind: user ? 'hands' : 'pc', title: into ? capital(`${headOf(into.title || into.text).replace(WRITE, '').replace(/^(?:an?|the) /i, '').trim() || 'document'} with ${PICTURED.exec(what)?.[0] || 'picture'}`).slice(0, 60) : '',
          text: into ? `${capital(p)}, and save it as a ${/\bpdf\b/i.test(p) ? 'PDF' : 'Word document'}` : capital(p), after: [...new Set([into && use(into), use(thing)].filter(Boolean))] });
        continue;
      }
      if (!into) { sure = false; dim = true; }
    }
    // "… and remind me to hang it up when it's done": that waits for it, and the poster does not wait for the reminder.
    if (!own && parts.length && /^remind me\b/i.test(plain) && WHEN.test(raw) && parts.at(-1).kind !== 'now') { parts.push({ n: parts.length + 1, kind: 'hands', text: capital(raw), after: [use(parts.at(-1))], put: { act: 'remind' } }); continue; }
    // A reminder is told as it stands, so it has to say what "it" is.
    const of = /^remind me\b/i.test(p) && parts.length && /\b(it|them|that|those|these)\b(?=(?: (?:up|out|in|off|down|away|over|back|round|around|along))?(?: (?:at|on|by|tomorrow|today|tonight|before|in)\b.*)?$)/i.exec(plain), thing = of && (parts.at(-1).title || '').replace(/^\S+/, (w) => (/^\p{Lu}+$|\p{Lu}.*\p{Lu}/u.test(w) ? w : w.toLowerCase()));
    if (thing && known(`${p.slice(0, of.index)}the ${thing}${p.slice(of.index + of[0].length)}`)) { parts.push({ n: parts.length + 1, kind: 'now', text: capital(`${p.slice(0, of.index)}the ${thing}${p.slice(of.index + of[0].length)}`), after: [] }); continue; }
    const put = !own && parts.length ? deed(plain) : null, goal = put ? meant(put, parts) : [];
    if (goal.some((x) => x.kind !== 'now')) { parts.push({ n: parts.length + 1, kind: put.act === 'print' ? 'pc' : 'hands', text: capital(p), after: goal.map(use), put }); continue; }
    if (!own && known(p)) { parts.push({ n: parts.length + 1, kind: 'now', text: capital(p), after: next && parts.length ? [parts.at(-1).n] : [] }); continue; }
    const drawn = !own && charts(plain) && (!!from || parts.some(looksUp));
    let kind = own || (drawn ? 'craft:notebook' : '') || (film ? '' : place(unquoted(p))) || (WRITING.test(p.replace(WRITE, '')) || WRITE.test(p) ? 'think' : ''), after = [];
    if (!kind && REWORKED.test(plain) && !FILES.test(plain) && ['web', 'think'].includes(parts.at(-1)?.kind)) kind = 'think'; // "write a eulogy, shorten it"
    if (one.uses && kind === 'think') kind = 'pc'; // whoever only thinks cannot open it
    if (source && !own) { kind = place(unquoted(p)) || (/\b(?:notes?|files?|documents?|folder|pdfs?|spread ?sheets?|essays?|reports?)\b/i.test(p) ? 'pc' : 'front'); if (kind === 'front') kind = 'hands'; }
    if (from) after.push(numberOf.get(from));
    let named = false; // it is about something that is being made meanwhile, and need not wait for that: whoever does it hears the whole wish
    const refer = (phrase, needed, how = '') => {
      if (goods && /^(?:it|that|this)$/i.test(phrase)) return after.push(use(seen(kind) || before.filter(lately).at(-1))), true;
      const few = fewOf(phrase, parts) || (parts.length ? (parts.length === 1 && /^(?:both|the two)\b/i.test(phrase) && before.some(lately) ? [before.filter(lately).at(-1), parts[0]] : null) : fewOf(phrase, before));
      if (few) return after.push(...few.map(use).filter((n) => !after.includes(n))), true;
      const last = parts.at(-1), it = /^(?:it|that|this|them|these|those)$/i.test(phrase);
      // "Slides from it and speaker notes for them": the slides. "A poster about them" is about what was looked up.
      let found = /^about$/i.test(how) && it && about && about.n === last?.n ? about.found
        : /^(?:them|these|those)$/i.test(phrase) && last && !/^(?:about|on)$/i.test(how) && !looksUp(last) && /s$/.test(headOf(last.text).trim()) ? last
          : ALL.test(phrase) && last && !it ? last : meantBy(phrase, parts) ?? meantBy(phrase, before);
      if (found && it && /^about$/i.test(how)) about = { n: parts.length + 1, found };
      if (found?.job && SOUND.test(found.kind) && /^(?:it|that|this)$/i.test(phrase)) found = seen(kind) || found;
      if (found === false) (sure = false), (dim = true);
      else if (found && !found.job && kind === 'think' && isCraft(found.kind) && how && ONLY_NAMED.test(headOf(p)) && !NEEDS_IT.test(headOf(p))) named = true;
      else if (found && (needed || looksUp(found)) && !after.includes(use(found))) after.push(found.n);
      return found !== null;
    };
    let told = false;
    const turned = TURNED.exec(plain);
    if (turned) told = refer(turned[1], true);
    for (const m of plain.matchAll(MADE_OF)) {
      told = refer(m[1], true) || told;
      for (let rest = plain.slice(m.index + m[0].length), also; (also = ALSO.exec(rest)); rest = rest.slice(also[0].length)) told = refer(also[1], true) || told;
    }
    for (const [whole, ref] of plain.matchAll(GOES_WITH)) told = refer(ref, NEEDS.test(headOf(p)) || (SOUND.test(kind) && /\b(?:lyrics|poem|words|script|text)\b/i.test(parts.at(-1)?.text || '')) || !isCraft(kind) || TELLS.test(kind), whole.split(' ')[0]) || told;
    const setIn = !told && /\b(?:set|playing|happens|takes place) (?:in|on|around) (it|there|the [\w-]+)$/i.exec(plain);
    if (setIn) told = refer(setIn[1].replace(/^there$/i, 'it'), true, 'in');
    if (drawn && !after.length) { after.push(...parts.filter(looksUp).map((x) => x.n)); told = true; }
    // "Come up with ten names, check which domains are free": of what came before.
    if (!after.length && !told && parts.length && /^check which\b/i.test(plain)) { after.push(parts.at(-1).n); told = true; }
    // "Compare three phones, make a chart of their prices and a poster about the winner": that is only known once they are compared.
    if (!after.length && parts.length) {
      const found = OUTCOME.test(plain) ? parts.findLast(looksUp) : null, theirs = THEIRS.test(plain) ? parts.at(-1) : null;
      // "A poster with the French version": of what was translated.
      const version = !found && !theirs && VERSION.test(plain) ? parts.findLast((x) => x.kind === 'think' && REWORKS.test(x.text)) : null;
      if (found || theirs || version) { after.push((found || theirs || version).n); told = true; }
    }
    if (!after.length && !told && parts.length && kind && !isCraft(kind) && /\blike (?:it|that|this|them|these|those)\b/i.test(plain)) named = told = true; // "what mugs like that sell for"
    // "A complaint to my phone company, and look up their number": whose, the whole wish says, and nothing has to be there first.
    if (!after.length && !told && parts.length && ['web', 'think'].includes(kind) && FINDS.test(plain) && /\b(?:their|its|his|her|they|he|she)\b/i.test(plain) && !/\b(?:it|them|that|those|these|both)\b/i.test(plain) && !parts.some(looksUp)) named = told = true;
    // "Subtitle it", "print it": what is done to a thing goes on from it.
    if (!source && !after.length && !told && !(!parts.length && OWN_IT.test(plain)) && LEANS.test(plain.replace(PLAIN_TIME, 'a').replace(/\bthe (?:best|cheapest|nearest|latest|[\w-]+est)(?= (?!ones?\b)[\w-]+ [\w-])/gi, 'a').replace(/(?<=\S )\p{Lu}[\p{L}\d-]+/gu, '_').replace(/\bthat (?=\w+s\b|is\b|are\b|can\b)/gi, '')) && !(own && !/\b(?:it|them|these|those)\b/i.test(plain))) {
      const found = here().filter(lately).at(-1);
      if (found && /\b(?:it|them|that|those|these|both)\b/i.test(plain)) after.push(use(found));
      else if (found || !/\bthe (?:best|cheapest|first|last|other) \S/i.test(plain)) (sure = false), (dim = true); // with nothing before it "the best e-bikes" speak for themselves
    }
    if (!after.length && !told && parts.length === 1 && SUMS.test(plain) && isCraft(parts[0].kind)) { after.push(1); told = true; }
    // "The show notes", "a summary": of what came before, or of all of it? Whoever has all of it before him is right either way.
    if (!after.length && !told && parts.length && kind === 'think' && SUMS.test(plain)) { after.push(...parts.filter((x) => ['think', 'web'].includes(x.kind) || isCraft(x.kind)).map((x) => x.n)); told = after.length > 0; }
    if (!after.length && !told && parts.length && SUMS.test(plain)) (sure = false), (dim = true);
    const file = NAMED_FILE.exec(plain)?.[0].toLowerCase(), hold = file && parts.findLast((x) => (x.kind === 'pc' || x.project) && x.text.toLowerCase().includes(file));
    if (hold && !after.includes(hold.n)) after.push(hold.n);
    if (next && parts.length && !after.includes(parts.at(-1).n)) after.push(parts.at(-1).n);
    if (film && here().some((x) => after.includes(x.n) && SHOWN.test(x.kind))) kind = 'craft:film';
    if (!parts.length && goesOn(plain)) kind = ''; // "send it to Dana" alone: what they look at may be meant
    if (kind === 'hands' && !after.length && parts.some((x) => isCraft(x.kind)) && /\b(?:the|its|their) /i.test(plain)) (sure = false), (dim = true); // "make a chess game and draw the pieces"
    if (!kind || (kind === 'front' || (!own && FRONT.test(plain) && !after.length))) (sure = false), (dim = true);
    parts.push({ n: parts.length + 1, kind: kind === 'front' && after.length ? 'pc' : kind, text: capital(p), ...(named && { leans: true }), ...(isCraft(kind) || (kind === 'think' && WRITE.test(p)) ? { title: called(itself) } : {}), ...(bare !== raw && { more: true }), ...(!kind && theirs(p) && { theirs: true }), ...(dim && { [DOUBT]: true }), after });
  }
  if (!said.length && !parts.some((p) => isCraft(p.kind)) && ![...jobs.values()].some((j) => j.kind === 'craft')) return null;
  if (!said.length && !jobs.size && single(text, parts)) return { ...end(true), parts: [{ n: 1, kind: tool(text), text: capital(straight(text)), title: called(straight(text)), after: [] }] };
  const settled = last(parts);
  for (const p of parts) if (settled.includes(p.n)) delete p[DOUBT];
  sure ||= settled.length > 0 && !parts.some((p) => p[DOUBT]);
  // What is not certain may lean on what was said in front of the wishes, see ./wishes.js.
  if (opening(text, orders).tells && parts.some((p) => p[DOUBT]) && !said.length && !jobs.size) return null;
  const all = sorted(parts), doubts = all?.filter((p) => p[DOUBT]).map((p) => p.n);
  for (const p of all || parts) delete p[DOUBT];
  return all ? { ...end(false), parts: all, doubts, sure: sure && all.length + said.length > 0 && all.length <= planner.MOST && all.every((p) => p.kind) } : end(false);
}

module.exports = { JOIN, made, called, unpraised, praises, fitting, meantBy, namesOf, isCraft, headOf, PICTURED, WHEN };
