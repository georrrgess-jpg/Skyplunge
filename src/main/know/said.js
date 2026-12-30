'use strict';
// The many ways of asking for one thing. Each line has what people say and the word that the guides
// know it by, so that "the ones that are in there twice" finds the line about duplicates in every program.
const TIME = '(?:tomorrow|tonight|later|(?:next |on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|at (?:\\d|one|two|three|four|five|six|seven|eight|nine|ten|noon))';
const SAME = [
  // tables
  [/\b(?:in there |listed |are there )?twice\b|\bmore than once\b|\bdouble (?:entries|rows|ones)\b|\brepeated (?:rows|entries|names)\b/i, 'duplicates'],
  [/\bmark (?:the|those|them|all|every|which)\b|\b(?:which|what) .*\bare (?:over|under|above|below|late|overdue)\b|\b(?:colou?r|paint|turn|make) (?:the |all |every )?.*\b(?:red|green|yellow|orange)\b/i, 'highlight'],
  [/\b(?:develop(?:ed|ment)|went up|went down|changed|trend)\b.*\b(?:over|year|months?|weeks?|time)\b|\bcurve\b|\bshow .* as (?:bars|a pie|lines)\b/i, 'chart'],
  [/#{3,}|\bhash(?:es| signs| marks)\b/i, '#value'],
  [/\b(?:join|combine|put) .*\bcells\b|\binto one cell\b/i, 'merge'],
  [/\bnobody (?:but|except|other than) me\b|\bonly (?:i|we) (?:can|may|should)\b/i, 'protect permission'],
  [/\bwho (?:has )?(?:changed|edited|wrote|touched)\b/i, 'version history track changes'],
  [/\bonly (?:let|allow)\b|\b(?:pick|choose|select) (?:yes or|from (?:a )?list|between)\b|\blist to (?:pick|choose) from\b/i, 'drop-down validation'],
  [/\b(?:keep|see) (?:the )?(?:top row|first row|headers?|headings?)\b|\bwhen i scroll\b/i, 'freeze'],
  [/\b(?:in|by) order\b|\border (?:them|it|these|the .*) by\b|\brank\b|\b(?:cheapest|most expensive|newest|oldest) (?:first|on top)\b/i, 'sort'],
  [/\bcount (?:the|all|how)\b|\bhow many times\b|\bfor each (?:month|person|category|customer|product|week)\b/i, 'per category'],
  [/\badd (?:it |them |these |this )?(?:all )?(?:up|together)\b|\bwhat does (?:it|that|this) (?:all )?(?:come|add up) to\b/i, 'total'],
  // texts
  [/\bnumber(?:s on)? (?:the |every |each )?pages?\b/i, 'page numbers'],
  [/\blines? (?:further|closer|farther|nearer|more)\b|\b(?:space|room|gap) between (?:the )?lines\b/i, 'line spacing'],
  [/\bwhat (?:\w+ )?(?:has |have )?(?:changed|edited|altered)\b|\bshow (?:me )?(?:the )?(?:edits|corrections)\b/i, 'track changes'],
  [/\bsideways\b|\blying (?:down|flat)\b|\bon its side\b|\b(?:wide|broad) (?:page|format)\b|\bturn the pages?\b/i, 'landscape'],
  [/\blook(?:ed|s)? like (?:yesterday|last|before|on|earlier)|\bhow it was\b|\b(?:old|previous|yesterday[’']s) (?:version|text|one)\b|\bbefore (?:i|he|she|they|we) (?:changed|edited|deleted)/i, 'earlier version history'],
  [/\bhow long (?:it|this|that) is\b|\bhow long is (?:it|this|that|my)\b|\bword limit\b|\btoo long\b/i, 'word count'],
  [/\b(?:the )?(?:letters|text|writing|words|font|print) (?:is|are|looks?) too (?:small|big|tiny)\b/i, 'text size bigger'],
  [/\blet (?!me\b|us\b|it\b|the team know|them know)\w+ (?:also |only )?(?:edit|comment|see|view|read|change|work|look)\b|\bgive \w+ access\b|\badd \w+ so (?:that )?(?:he|she|they)\b|\bwork on (?:it|this) together\b/i, 'share access'],
  [/\bas an? (?:picture|image|pdf|jpe?g|png|video|file)\b|\b(?:save|put|get|want) (?:it|this|that|them) .*\b(?:on|to) my (?:computer|pc|laptop|desktop)\b/i, 'download export'],
  [/\bwherever\b|\bevery time (?:it|the word)\b|\ball over the (?:text|document|page)\b/i, 'everywhere'],
  [/\bnotes? at the (?:bottom|end|foot)\b/i, 'footnote'],
  [/\blike a (?:news)?paper\b|\bmagazine\b/i, 'columns newsletter'],
  [/\b(?:any|find|my|the) mistakes?\b|\bspelled\b|\bspelling\b/i, 'proofread typo edit'],
  [/\bpage without (?:a |the )?number\b/i, 'page numbers header'],
  [/\b(?:less boring|nicer|prettier|fancier|more (?:modern|exciting|professional|colou?rful))\b/i, 'look better design'],
  [/\b(?:list|page) of (?:\w+ ){0,2}sources\b|\b(?:everything|all) i (?:quoted|cited)\b|\bsources? (?:at the (?:end|bottom)|for (?:this|that|the) (?:sentence|quote|claim|paragraph))\b|\bquote (?:the|my|its) sources?\b/i, 'citations bibliography'],
  [/\b(?:across|behind) (?:the |each |every |all )?pages?\b/i, 'watermark'],
  [/\btick (?:them |it |things )?off\b/i, 'checklist checkbox'],
  [/\b(?:in|on|at) the (?:margin|side)\b.*\b(?:ask|say|note|write|whether|that)\b|\b(?:ask|note|write) .*\bin the margin\b/i, 'comment'],
  [/\b(?:swap|exchange) (?:every|each|all) .*\b(?:with|for)\b/i, 'replace'],
  [/\b(?:over|under|reach|more than|less than|fewer than) \d+ (?:words|characters)\b/i, 'word count'],
  [/\b(?:type|write)(?: down)? (?:what|while|as) i (?:say|speak|talk)\b|\bwhat i say and (?:type|write)\b/i, 'dictate'],
  // slides
  [/\bwhat (?:i|we|he|she) (?:should |can |could |will |have to |need to )?(?:say|tell)\b|\btalking points\b|\bwhat to say\b/i, 'speaker notes'],
  [/\bstart presenting|\bon the big screen\b|\bshow it to (?:them|everyone|the class)\b/i, 'presentation present slide show'],
  [/\b(?:slide|it|this|one) .*\b(?:come|go|be) (?:first|last|before|after)\b/i, 'move slides'],
  // mail and chats
  [/\btake (?:that|this|the|my) (?:e?-?mail|message) back\b|\btake (?:it |that |this )?back (?:the |that |my )?(?:e?-?mail|message)?|\b(?:sent|send) (?:it|that|this) (?:too early|to the wrong)|\bdidn[’']?t mean to send\b/i, 'recall unsend undo'],
  [/\b(?:stop|end|no more) .*\b(?:ads|adverts|offers|promotions|mails|emails|newsletters)\b|\bmailing lists?\b|\bget me off\b|\bnever read\b|\bsign(?:ed)? (?:me )?off\b/i, 'unsubscribe newsletters'],
  [new RegExp(`^(?!.*\\b(?:is|are|will|we|i[’']?m|i am|he[’']s|she[’']s|it[’']s|that (?:i|you|he|she|it|they|the|my|our|this))\\b).*\\b(?:send|tell|let|write|message|mail|post)\\b.*\\b${TIME}`, 'i'), 'later'], // not "tell Anna that it is at five"
  [/\btoo (?:much|many) (?:advertising|adverts?|ads|offers|newsletters|promotions)\b/i, 'unsubscribe newsletters'],
  [/\b(?:hide|park|put aside|put away) .*\b(?:until|till|for later)\b/i, 'snooze'],
  [/\b(?:standard|usual|same) (?:answer|reply)\b/i, 'template'],
  [/\bautomatic(?:ally)? (?:answer|response|message)s?\b|\bi[’']?m out (?:until|till|from|on|next)\b|\bi am out (?:until|till|from|on|next)\b/i, 'out of office'],
  [/\bback (?:in|to) my inbox\b/i, 'snooze'],
  [/\bgist\b|\bin a nutshell\b|\bshort version\b/i, 'summarize'],
  [/\bcame in\b.*\b(?:overnight|today|matters?|while)\b|\bwhat needs (?:me|an answer)\b/i, 'triage'],
  [/\bout of my inbox\b/i, 'move folder'],
  [/\bset up a (?:call|video call)|\barrange (?:a|to)|\bget together\b|\bi need a (?:call|meeting)\b|\bput .* in (?:my|the) (?:diary|calendar)\b/i, 'meeting'],
  [/\bthrow (?:away|out)\b|\bget rid of (?:all|every|the old)|\btrash\b|\bempty (?:my|the)\b/i, 'delete all emails'],
  [/\bi[’'](?:m| am) (?:off|on leave|travelling|traveling|not there|not in)\b|\bi am (?:off|on leave|travelling|traveling|not there|not in)\b/i, 'out of office'],
  [/\b(?:do not|don[’']?t|never) let .*\b(?:write|mail|email|contact)\b|\bnever (?:want to )?(?:hear|see|get) .*\bfrom\b/i, 'block spam'],
  [/\beverything (?:from|about)\b.*\b(?:one|same|its own)\b/i, 'label folder'],
  [/\b(?:hours?|minutes|days?|week) (?:later|earlier)\b/i, 'move change the time'],
  // code, videos
  [/\bwhere (?:do|does|is|are) .*\b(?:use|used|called)\b|\bwho (?:uses|calls)\b/i, 'definition used'],
  [/\bchange the name\b|\bcall (?:it|this|them|these)\b (?!off|back|again|now)|\bgive .* (?:a )?(?:new |better |other )names?\b/i, 'rename'],
  [/\b(?:the )?(?:part|bit|moment|place) (?:where|when|about)\b|\bskip to\b|\bjump to (?:the|where)\b/i, 'transcript'],
  // files
  [/\bmake (?:them|it|these|this|the files?|the folder) (?:all )?smaller\b|\bin(?:to)? one file\b|\btoo big to (?:send|mail|email)\b/i, 'zip compress'],
  [/\bi (?:have |just |accidentally |[’']ve )*(?:deleted|removed|lost)\b/i, 'deleted file restore'],
  [/\b(?:endings?|file types?) (?:of|for)\b/i, 'file endings'],
];
// Said of the computer itself, when no program that it might be about is open.
const OWN = [
  [/\b(?:hurts?|hard on|strains?|tires?) (?:my |the )?eyes\b|\btoo bright\b|\bless blue\b/i, 'night light screen brightness'],
  [/\bheadphones|\bearphones|\bearbuds|\bairpods|\b(?:connect|pair) (?:my|the|a)\b/i, 'bluetooth'],
  [/\bhear (?:nothing|anything|no)\b|\bcan[’']?t hear\b|\bno (?:sound|audio)\b|\bthere is no sound\b/i, 'sound output'],
  [/\b(?:letters|text|everything|writing|icons|words) (?:is|are|looks?) too (?:small|big|tiny|large)\b|\bmake (?:the )?(?:text|letters|everything|icons) (?:on (?:my |the )?screen )?(?:bigger|larger|smaller)\b/i, 'screen resolution text bigger'],
  [/\b(?:get rid of|remove|delete|throw (?:out|away)) .*\b(?:program|app|software|game)\b|\b(?:program|app|software) i (?:do not|don[’']t) (?:need|use|want)\b/i, 'uninstall'],
  [/\bopen .* (?:in|with) \w+ (?:from now on|always|by default|every time|instead)\b|\balways open\b/i, 'default app'],
  [/\b(?:keep|stay|stays) .*\bawake\b|\b(?:not|never|don[’']?t|stop|stops|from) (?:it |the \w+ )?(?:fall(?:ing)? asleep|sleep(?:ing)?|(?:go|going) to sleep|turn(?:ing)? off|(?:go|going) dark)\b/i, 'going to sleep'],
  [/\bpop(?:s|ping)? up\b|\binterrupt|\bleave me alone\b|\bdisturb/i, 'notifications'],
  [/\b(?:stop|prevent|keep) .* (?:from )?(?:opening|starting|launching) (?:when|every time|by itself|automatically|with)\b|\bopens? (?:by itself|on its own|when (?:i|the|my))\b/i, 'start-up apps'],
];
const add = (table, text) => table.filter(([re]) => re.test(text)).map(([, words]) => words).join(' ');

/** Whether it is about the computer itself. */
const ofPC = (text) => OWN.some(([re]) => re.test(text));
/** The request with the words of the guides added to it. @param own whether it may be about the computer itself */
const known = (text, own = false) => (text ? `${text} ${add(SAME, text)}${own ? ` ${add(OWN, text)}` : ''}`.trim() : text);

module.exports = { known, ofPC, SAME, OWN };
