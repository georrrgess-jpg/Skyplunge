'use strict';
// Words that sound alike and are both spelled right: "their" and "there", and the other pairs in facts.js. A word is
// only called wrong where the words beside it leave no doubt; where both could stand, nothing is said.
// Each line: the word that stands there, the one that is meant, what stands before it, what stands after it.
// A "~" means the word may stand anywhere on that side.

const DET = '(?:the|a|an|my|your|his|her|its|our|their|this|that|these|those|some|any|it|him|them|me|us|you)';
const END = '(?=\\s*(?:[.,;:!?)]|$))';
const BE = "(?:is|are|was|were|be|been|being|am|i'm|you're|we're|they're|he's|she's|it's|that's|there's|isn't|aren't|wasn't|weren't)";
const SO = `(?:${BE}|way|far|just|not|bit|little|lot|seems?|seemed|got|getting|gets|get|feels?|felt|looks?|looked|have|has|had|took|takes|costs?|spent|spend|bought|ate|drank|think|thinking)`;
const START = '(?:^|[.,;:!?(“"]\\s*|\\b(?:and|but|because|that|if|when|think|thinks|know|say|says|said|so|while|since|as|or|hope|guess|believe|sure|until|where|what|how|why)\\s+)';
const THINGS = 'name|names|house|car|cars|phone|number|address|website|web ?site|staff|prices?|customers|clients?|employees|members|parents|mother|father|kids|children|dog|cat|boss|company|business|team|money|opinions?|products?|services?|office|offices|offers?|minds?|jobs?|feelings|policy|policies|ideas?|plans?|problems?|families|friends|teachers?|students|users|support|reputation|budget|bikes?|clothes|shoes|hair|hands?|heads?|faces?|eyes|feet|lives|homes|food|store|stores|apartment|attention|experience|response|reply|replies|website|rooms?|property|advice|act|fish|friend';
const YOURS = 'name|address|e-?mail|mail|help|car|phone|number|account|order|team|company|boss|message|reply|feedback|support|business|website|report|request|questions?|application|invoice|payment|password|mother|father|mom|mum|dad|wife|husband|children|kids|dog|cat|life|hands?|head|office|staff|store|service|computer|laptop|budget|project|letter|letters|comments?|patience|interest|attention|convenience|understanding|assistance|cooperation|passport|ticket|tickets|visa|room|bag|bags|luggage|card|contract|flight|booking|reservation|appointment|own';
const THEN_LESS = 'more|less|better|worse|rather|larger|smaller|bigger|higher|lower|greater|fewer|faster|slower|older|younger|earlier|easier|harder|cheaper|longer|shorter|stronger|weaker|sooner|further|farther|closer|nicer|richer|taller|wider|deeper|warmer|colder|hotter|quicker|smarter|safer|cleaner|newer|heavier|lighter|darker|louder|quieter|busier|happier|bolder|simpler';
const NOW = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
const DOING = 'going|coming|doing|trying|looking|getting|making|working|waiting|planning|asking|using|taking|leaving|moving|talking|thinking|having|sending|running|hoping|expecting|offering|telling|selling|buying';
const PERSON = 'wife|husband|partner|brother|sister|mother|father|mom|mum|dad|parent|son|daughter|child|kid|friend|cousin|neighbou?r|roommate|colleague|coworker|teacher|student|manager|employee|client|customer|owner|doctor|dentist|nurse|patient|driver|reader|writer|user|server|dog|cat|baby|boy|girl|man|woman|person';

const RULES = [
  // Look beyond the next word when a complete verb phrase or noun phrase settles it.
  ['their', 'there', '~', "(?:may|might|should|could|will|would|must|can) (?:(?:or (?:may|might|can|could) )?not |still |also |soon |even )?(?:be|have been|seem|remain|exist)\\b"],
  ['their', 'there', "\\b(?:is|are|was|were|isn't|aren't|wasn't|weren't)\\s+", '(?:an?|any|anything|anyone|anybody|some|something|someone|enough|no|nothing|another|(?:still|really|even|also) (?:an?|any|some|no))\\b'],
  ['their', 'there', '\\bhow (?:many|much) [^.!?,;\\n]{1,60}\\b(?:is|are|was|were)\\s+', '(?:and|or|in|on|at|for|to|with)\\b'],
  ['their', "there's", '(?<!\\b(?:is|was|are|were|be|been|has|have|had) )', '(?:nothing|something) (?:i|we|you|he|she|they) (?:can|could|will|would|should|must|need|want|know)\\b'],
  ['there', 'their', START, '(?:' + THINGS + ') (?:is|are|was|were|has|have|will|would|can|could|should|might)\\b'],
  ['there', "they're", '\\b(?:know|think|believe|guess|said|say|hope|sure) (?:that )?', 'from [a-z]{4,}\\b(?! (?:is|are|was|were)\\b)'],
  ["you're", 'your', '\\b(?:to|on|for|with|in|by|from|about|of|at|over|under|into|through|using|use|bring|check|show|send|share|need|want|love|like)\\s+', '(?:' + THINGS + '|' + YOURS + '|files?|data|documents?|details?|books?|answers?|work)\\b'],
  ["you're", 'your', '~', '(?:' + THINGS + '|files?|documents?|books?) (?:usually |always |often |never |sometimes )?(?:are|were|have|will|would|should|could|can|must|need|want|use|do|feel|think|expect|pay|say|see|evaluate|decide|choose|find|get|make|like|work|come|go|help)\\b'],
  ['you', 'your', '\\b(?:about|from|on|in|with|at|of|to|know|confirm|check|enter|change|update|verify|include|attach)\\s+', '(?:preferences?|e-?mail address|phone number|account|user ?name|password|payment|billing|contact details|full name|order number|database|company|family|parents|friends|colleagues|manager|team|customers|clients|computer|device|car|website|address|invoice|signature)\\b'],
  ['its', "it's", START, '(?:(?:kind|sort) of (?:an?|the)|(?:all|pr[ei]t{2,3}y|quite|rather|fairly|extremely|incredibly|surprisingly|absolutely|completely|totally) (?:too|very|much|really))\\b'],
  ['its', "it's", '~', '(?:illegal|legal|essential|necessary|unlikely|likely|dangerous|safe|unfair|normal|unusual|wise|better|important|wrong|okay|ok) (?:to|that|if|when|for)\\b'],
  ['its', "it's", '\\b(?:know|think|said|say|sure|guess|because|if|so|but|when)\\s+', '(?:lost|stolen|gone|missing|damaged|finished|done|broken|ready|closed|open|locked|late|over|available|true|false|real|safe|possible|illegal)' + END],
  ["it's", 'its', '~', "(?:['\"]\\w+['\"]|[a-z]+(?:tion|ment|ity|ness|ance|ence|ship|er|or)|name|price|value|purpose|job|role|goal|size|owner|cost|color|colour|title) (?:is|was|has been|will be|would be)\\b"],
  ["it's", 'its', '\\b(?:to|from|of|on|by|with|for|in|about|despite|under|over|among|between)\\s+', '(?:[a-z]{3,}(?:ers|ors|ments|tions|ties|ies)|(?:online|internal|external|public|private|official|annual|local|main|entire|original) [a-z]{3,})\\b'],
  ['to', 'too', '\\b(?:' + SO + ')\\s+', '(?:large|wide|deep|thick|thin|strong|weak|nice|young|tall|bright|hard|soft|strict|simple|difficult|dangerous|costly|risky|complex|scary|strange|easy|poor|rich|tight|loose|noisy|busy|tired|boring|painful|stressful|confusing|important|powerful|sensitive|uncomfortable)\\b(?!-)(?=\\s*(?:[.!?,;:]|$)|\\s+(?:to|for|that|and|but|though|as|even|now|here|there|today|sometimes)\\b)'],
  ['to', 'too', '\\b(?:is|was|were|are|looks?|seems?|sounds?|feels?) (?:really |pretty |very |quite )?(?:good|great|nice|fine|bad|amazing|fun|helpful|friendly|cheap|expensive|fast|slow|happy|easy|hard|delicious|beautiful|useful|interesting|tired|late|busy|ready)\\s+', '(?=\\s*[.!?])'],
  ['quiet', 'quite', '~', '(?:so|as) (?:[a-z]{3,}(?:ed|ing|ful|ous|ive|able|ent|ant|ly)|good|bad|nice|well|much|many|far|often|long|hard|fast|slow|big|small|high|low|easy|difficult|happy|sad|sure)\\b'],
  ['to', 'too', '\\b(?:is|was|are|were|seems?|looks?|feels?)\\s+', '(?:narrow|warm|cool|dry|wet|quiet|clean|light|thin) (?:for|to)\\b'],
  ['no', 'know', '\\b(?:let|lets|letting) (?:me|us|him|her|them)\\s+', '(?:an?|some|more|anything|everything|something|soon|now|later|today|tomorrow|when|which|once|as soon|asap|by|before|after)\\b'],
  ['no', 'know', "\\b(?:i|we|they|you|don't|doesn't|didn't|did|do|does) (?:already |really |even |still |just )?", "(?:i|we|she|he|they|you) (?:have|had|can|could|should|will|would|are|were|was|is|need|want|do|did|don't|didn't|must)\\b"],
  ['no', 'know', '\\bi\\s+', '(?=\\s*[.!?])'],
  ['sea', 'see', '\\b(?:places?|things?|people|something|nothing|sights?|want|wanted|like|love|need|hope|wish|able|trying|try|expect|hard|easy|wait) to\\s+', '(?=\\s*(?:[.!?,;:]|$)|\\s+(?:in|at|on|during|from|near|today|next|when|while|for)\\b)'],
  ['won', 'one', '\\b(?:the|this|that|only|every|each|another|any|no|for|with|about|in|at|from|on|to)\\s+', '(?:free |more |extra |last |single |other )?(?:time|place|person|thing|way|day|week|month|year|hour|minute|night|ticket|offer|item|copy|room|reason|question|example|problem|chance|point|job|child|car|book|option|case)\\b'],
  ['where', 'were', '\\b(?:both|all|most|many|some|several|few|two|three|four|five|six|seven|eight|nine|ten|\\d+) of (?:them|these|those|us|you)\\s+', '(?:under|in|on|at|with|from|against|for|over|near|by|not|very|also|already|still)\\b'],
  ['write', 'right', '\\b(?:went|came|walked|ran|drove|looked|lied|stood|sitting|standing|put|left|turned|turn|straight)\\s+', '(?:to|in|into|at|by|on|through|next to|beside|behind|past|under|over|across) (?:my|the|his|her|your|our|their|me|us|him|them|you|it)\\b'],
  ['sight', 'site', '~', '(?=\\s*:?\\s*(?:https?://|www\\.))'],
  ['hear', 'here', START, '(?:we|you|they) (?:are|go|come)\\b'],
  ['advice', 'advise', '\\b(?:can|could|would|will|should|may|please|kindly|must)\\s+', '(?:me|us|them|you|him|her|whether|if|how|when|what|that)\\b'],
  // The following finite verb needs a subject. "Who's offered help" could stand on
  // its own, but "who's latest offer was accepted" needs a possessive.
  ["who's", 'whose', '~', '(?!(?:at|on|in|doing|reading|writing|working|going|been|going to|the|an?) )(?:[a-z]+ ){1,2}(?:books?|goals?|plans?|projects?|proposals?|work|offers?|ideas?|orders?|reports?|history|accounts?|applications?|names?|property|terms|decisions?|interests?|responsibilities|requests?|parents?|products?) (?:is|are|was|were|has|have|will|would|should|include|includes|remain|remains)\\b'],
  ['bachelors', "bachelor's", '~', 'degrees?\\b'],
  ['masters', "master's", '~', 'degrees?\\b'],
  ...['cat', 'dog', 'pet', 'friend', 'brother', 'sister', 'mother', 'father', 'son', 'daughter', 'husband', 'partner', 'teacher', 'doctor', 'manager'].map((noun) =>
    [noun + 's', noun + "'s", '\\b(?:the|my|your|our|his|her|their)\\s+', '(?:full |first |last |middle )?(?:name|birthday|address|phone number|email|job|age) (?:is|was|has|will|would)\\b']),
  // An auxiliary or a second subject makes a bare verb legitimate. Keep the noun
  // version at the start of a clause, with a clear infinitive after it.
  ...['want', 'need', 'like', 'plan', 'hope', 'seem', 'pretend', 'intend', 'expect', 'refuse', 'decide', 'agree'].map((verb) =>
    [verb, verb + 's', '(?:^|[.!?,;:]\\s*|\\b(?:because|if|when|while|since|unless|but) )(?:(?:my|your|his|her|our|their|the|this|that) (?:' + PERSON + ')|he|she|it) (?:really |also |still )?', 'to [a-z]+\\b']),
  ...['take', 'make', 'work', 'know', 'live', 'look', 'think', 'feel', 'need', 'like', 'want', 'mean', 'use', 'love', 'come', 'give', 'say'].map((verb) =>
    [verb, verb + 's', '(?:^|[.!?,;:]\\s*|\\b(?:because|if|when|while|since|unless|but|what|how|where|why|time|step|decision) )(?:he|she|it) (?:really |also |still )?', '(?:[a-z]+\\b|(?=\\s*[.!?,;:]))']),
  // their, there, they're
  ['their', 'there', '~', `(?:is|are|was|were|isn't|aren't|wasn't|weren't|will be|has been|have been|had been|might be|may be|must be|should be|could be|would be|seems? to|appears? to|exists?)\\b`],
  ['their', 'there', '\\b(?:over|out|up|down|right|from|go|went|been|get|got|going|stay|stayed|live|lived|sit|hi|hello|hey)\\s+', END],
  ['their', 'there', '~', '(?=\\s*[.;:!?)])'], // no sentence ends with "their"
  ['their', 'they\'re', START, `(?:${DOING}|not|gonna|very(?! own)|really|always|never|also|now|just|a|an|the|too|so|here|all (?:going|so|very|the)|supposed|sorry|wrong)\\b`],
  ['there', 'their', '~', 'own\\b'],
  ['there', 'their', '\\b(?:of|for|with|from|by|about|to|on|at|like|loved?|lost|changed?|know|improve|use|using|used|have|has|do|did|meet|see|take|took|give|gave|gives|all|visit|check|called|call|make|making|made|pay|share|show|told|raise|raised|under|into|respect|enjoy|eat|eating|taking|signing|changing|leaving|losing|spending|putting|open|opened|get|leave|lose|losing|keep|sell|run|buy|find|found|and|in)\\s+', `(?:${THINGS})\\b(?!\\s+(?:is|are|was|were)\\b)`],
  ['there', 'they\'re', START, `(?:going to|gonna|trying to|looking (?:for|to|at)|coming (?:to|over|back|home)|getting|doing|working on|waiting for|planning|supposed|not (?:going|sure|coming|the)|all (?:going|very|so)|really (?!is|are|was|were|isn|aren|has|have)|sorry|happy|ready|busy|late)\\b`],
  ["they're", 'their', '~', "(?!(?:friends?|members|teachers?|students|employees|customers|users|parents|children|clients?)(?=\\s*(?:[.,;!?)]|$)| (?:now|again|of|at|in|from|with|too|and|who|here|there|for)\\b))(?:own|" + THINGS + ")\\b(?!-)"],
  ['they\'re', 'there', '~', '(?:is|are|was|were|will be|has been|have been)\\b'],
  ['they\'re', 'there', '\\b(?:over|out|up|down|from|go|went|been|get|got)\\s+', END],
  // your, you're
  ['your', 'you\'re', '~', `(?:welcome${END}|welcome to|going to|gonna|trying to|looking (?:for|at|to|forward)|coming (?:to|over|back|home|with|in)|getting (?:a|an|the|it|into|to|better|married)|doing (?:it|this|that|well|great|fine|the|a|something)|not|the|a|an|so|too|always|never|really|also|supposed|able to|kidding|probably|already|absolutely|gonna|telling|asking|saying|sure (?:you|that|it)|right (?:about|that|to)|wrong (?:about|that|to)|(?:happy|ready|busy|late|interested|sick|tired|lucky|correct|happier|alone|awesome|amazing|great|crazy|good to go|welcome|sure|sorry|there|here|free|out|done|fine|okay|ok|scared|stuck)(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to|that|if|when|with|and|because|now|at|in|of|about)\\b)|still (?:not|in|at|going|waiting|looking|there|here|a|the)|very (?!own|first|last|best)\\w+${END}|just (?:a|the|going|trying|not)|only (?:a|the|as|going)|all set|in (?:the|a|my|need|charge|luck|trouble)|on (?:the|a|my|your)|at (?:the|a|home|work))\\b`],
  ['your', 'you\'re', `(?:${START})(?:probably |absolutely |totally )?`, `(?:right|wrong)${END}`],
  ['you\'re', 'your', '~', `(?:${YOURS})\\b(?!\\s+(?:free|in on|on)\\b)`],
  // its, it's
  ['its', 'it\'s', '~', `(?:a|an|the|not|been|going|really|also|just|too|gonna|because|okay|ok|never|always|still|getting|so(?!-)|super|about (?:time|to|the|a|how|what)|like (?:a|the|it|you|they|he|she|i)|only (?:a|the|been|for|because|\\d)|time (?:to|for|that|we|you)|all (?:about|the|good|right|over|in|a)|very (?!own|existence|nature|best|first|last|core|purpose|name)\\w+|(?:great|good|nice|bad|hard|easy|important|possible|impossible|difficult|clear|true|fine|fun|cool|sad|worth|sure|funny|strange|amazing|awesome|horrible|terrible|better|best|expensive|cheap|cold|hot|here|there|now|over|ready|free|wrong|right|new|old|open|closed|broken|perfect|beautiful|lovely|up)(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to|that|if|when|for|but|and|because|it|as|than|you|how|what)\\b)|my|your|his|our|their|in (?:the|a|my|your)|on (?:the|a|my|your)|been|called|hard to|what|how|where|why|no|nothing|something|like|that|this|raining|snowing|easier|cheaper|harder|working|coming|happening|safe to|up to)\\b`],
  ['its\'', 'its', '~', '~'],
  ['it\'s', 'its', '~', 'own\\b'],
  ['it\'s', 'its', '\\b(?:of|in|for|with|from|by|on|to|at|has|have|had|lost|about|under|over|into|and|all|changed?|due to|despite|because of)\\s+', '(?:name|size|colou?r|price|prices|value|owner|owners|customers|members|employees|users|shareholders|products?|effects?|impact|purpose|contents?|surface|headquarters|place|head|legs|tail|history|website|parent|staff|people|citizens|borders|population|economy|assets|business|operations|services|quality|location|original|current|new|first|final|entire|full|best|kind|class|field|heart|core|roots|origins?|design|performance|features|members|board)\\b(?!\\s+(?:that|who|which|is|are|of)\\b)'],
  // then, than
  ['then', 'than', `(?<!\\bif\\b[^.!?]*)\\b(?:${THEN_LESS})(?:\\s+\\w+)?\\s+`, `(?:${DET}|i|he|she|we|they|ever|what|when|any(?:one|thing|body)?|\\d+|one|two|three|expected|usual|before|necessary|most|other|others|never|ours|yours|mine|here|there|normal)\\b`],
  ['then', 'than', '\\brather\\s+', '(?:~|\\S)'],
  ['then', 'than', `(?<!\\bif\\b[^.!?]*)\\b(?:${THEN_LESS})(?:\\s+\\w+)?\\s+`, '(?:\\w+ing|not|just|half|all|even|every|some|many|most|if)\\b'],
  ['then', 'than', '\\b(?:other|no later|no more|less|more)\\s+', '(?:that|the|this|your|my|a|\\d+|one|two)\\b'],
  ['than', 'then', '(?:^|[.;!?]\\s*|\\b(?:and|since|until|by|back|now and|only|even|just)\\s+)', '(?:~|\\S)'],
  ['than', 'then', '\\bif\\b[^.!?]*,\\s*', '(?:i|we|you|he|she|it|they|the|please|let)\\b'],
  // to, too, two
  ['to', 'too', `\\b${SO}\\s+`, `(?:much|many|late|early|expensive|long|big|small|high|low|fast|slow|hot|cold|often|busy|far|soon|bad|loud|tired|old|young|short|close|little|few|difficult|complicated|heavy|dark|sweet|salty|spicy|crowded|noisy|risky|good)\\b(?!-)`],
  ['to', 'too', '(?:^|[.!?]\\s*)(?:me|you|us|same here)\\s+', '(?=\\s*(?:[.!?]|$))'],
  ['to', 'too', '\\b(?:love|miss) you\\s+', END],
  ['to', 'too', '~', '(?:far (?:into|from|behind|gone|along|off))\\b(?<!\\b(?:come|came|go|went|from) to far (?:into|from|off))'],
  ['to', 'too', '\\b(?:them|it|this|that|him|her|me)\\s+', '(?:tight|tightly|loosely|seriously|literally|slowly|quickly)\\b'],
  ['too', 'to', '\\bto\\s+', '(?:~|\\S)'],
  ['too', 'to', '~', 'die for\\b'],
  ['too', 'to', '\\bever been\\s+', END],
  ['too', 'to', `(?<!\\b(?:you|i|we|they|he|she|me|it|him|her|us|them|this|that|and|one)\\s+)(?<![,.]\\s*)`, '(?:be|the|my|your|his|her|their|our|get|make|see|take|go|find|have|keep|give|help|say|tell|buy|pay|come|do|send|work|you|me|him|them|us)\\b(?!\\s*[.,!?])'],
  ['to', 'two', '\\b(?:in|for|after|the|last|next|these|those|about|only|of|or|every|past|first|within|another|than|least)\\s+', '(?:weeks|days|hours|years|months|minutes|people|times|things|kids|children|persons|nights|rooms)\\b'],
  ['too', 'two', '~', '(?:weeks|days|hours|years|months|minutes|people|kids|children|nights|rooms)\\b'],
  ['two', 'too', '\\b(?:me|you|way|far|is|was|it\'s|much)\\s+', '(?:much|many|late|early|expensive|long|big|small|high|far|soon)\\b'],
  // here, hear
  ['here', 'hear', '~', '(?:from (?:you|him|her|them|us|me|anyone|someone)|back from|about (?:it|this|that|your|the|you|my|his|her)|that (?:you|he|she|we|they|it|your)|your (?:voice|thoughts|opinion)|anything|it from)\\b(?<!\\bhere (?:that it))'],
  ['here', 'hear', '\\b(?:can|can\'t|cannot|could|couldn\'t|did you|didn\'t|don\'t|not|never|sorry|glad|happy|good|nice|like|love|want|wanted) (?:to )?', `(?:${DET}|from|about|back|anything|what|how|of)\\b`],
  ['hear', 'here', '(?:^|[.!?]\\s*)', '(?:is|are|was|were|we go|you go|you are|it is|comes?|goes)\\b'],
  ['hear', 'here', '\\b(?:over|right|from|come|came|down|up|around|live|lives|be|been|stay|am|i\'m|we\'re|is|are|get|got|out)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|at|in|on|to|today|tomorrow|now|for|with|by|since|until|if|when|because)\\b)'],
  // where, were, we're, wear, ware
  ['where', 'were', '\\b(?:they|we|(?:my|your|our|their|the|his|her) \\w+[^s\\W]s)\\s+', '(?!(?:they|we|you|i|he|she|it|to|did|do|does|the|is|are|a|my|there)\\b)\\w+'],
  ['where', 'were', '\\b(?:we|they|you|people|things|prices|those|these|which|who|kids|staff)\\s+', `(?:not|able|all|very|so|told|supposed|given|also|both|really|the only|the best|there|late|there|\\w{2,}ing|\\w{3,}ed)\\b`],
  ['were', 'where', '\\b(?:site|place|page|room|spot|area|point|town|city|country|website|forum|store|shop|restaurant|street|house|school|situation|case|hotel|list|board)\\s+', '(?:you|we|i|they|he|she|people|it)\\b'],
  ['were', 'where', '(?:^|[.!?]\\s*|\\b(?:know|knew|see|find|out|that\'s|is|ask|place|places|explain|remember|sure|idea|wonder|wondering|matter|everywhere)\\s+)', '(?:are (?:you|we|they|my|the|your)|is (?:my|the|your|it|he|she|this|that|everyone|everybody)|can (?:i|you|we|they)|do (?:i|you|we|they)|did (?:i|you|we|they|he|she|it)|does|should (?:i|we)|to (?:go|find|put|buy|start|get|send|look|park|stay|eat))\\b'],
  ['were', 'we\'re', '(?:^|[.!?]\\s*)', '(?:going to|looking forward|looking for|trying to|happy to|sorry|glad|working on|planning|excited|pleased to|not (?:going|sure|able|open|happy))\\b(?=[^?]*(?:[.!]|$))'],
  ['where', 'wear', '\\b(?:to|will|should|i\'ll|must|always|never|can|don\'t|not)\\s+', '(?:a|an|my|your|his|her|their|our) (?:\\w+ )?(?:suit|dress|jacket|coat|shirt|tie|helmet|mask|hat|uniform|shoes|glasses|jeans|badge|seat ?belt)\\b'],
  ['ware', 'wear', '\\b(?:to|will|should|i\'ll|must|always|never|can|don\'t|i|you|we|they)\\s+', '\\w+'],
  ['wear', 'where', '(?:^|[.!?]\\s*|\\b(?:know|that\'s|place)\\s+)', '(?:are|is|do|did|can|to (?:go|find|put|buy|park|meet))\\b'],
  // whether, weather
  ['weather', 'whether', '\\b(?:no matter|matter|see|know|knows|decide|decides|decided|ask|asked|wonder|wondering|sure|question|about|on|depends|depending on|clear|check|tell me|of|idea|determine|or|discuss|discussed|unsure)\\s+(?<!\\b(?:the|this|that|bad|good|cold|hot|warm|nice|what|such|our|your|of|severe|winter|summer|wet|dry|and|current|local|great|lovely|terrible|beautiful|stormy|rainy|sunny)\\s+)', `(?:or not|to (?!be|come|improve|change)\\w+|you|we|i|he|she|they|it is|it's|it was|it will|it would|this is|there (?:is|are|was|will)|the (?!past|last|storm)|a|any|your|my|his|her|our|their|that)\\b`],
  ['whether', 'weather', '\\b(?:the|bad|good|cold|hot|warm|nice|terrible|lovely|severe|great|winter|summer|wet|current|rainy|stormy)\\s+', '(?:~|\\S)'],
  ['whether', 'weather', '~', '(?:forecast|report|conditions|station|app|warning)\\b'],
  // which, witch
  ['witch', 'which', '(?<!\\b(?:a|the|old|wicked|good|bad|evil|this|that|white|little)\\s+)', '(?:is|are|was|were|one|ones|means|will|we|i|you|he|she|they|it|has|have|had|can|would|could|of|way|makes?|the|a|in|also)\\b'],
  ['which', 'witch', '\\b(?:a|wicked|evil)\\s+', '(?:hunt|craft|doctor|who|flew|costume)\\b'],
  // write, right, rite
  ['right', 'write', '\\b(?:to|please|will|i\'ll|can you|could you|can|could|should|must|let me|you|me|i|we)\\s+', '(?:a|an|the|you|him|her|them|me|us|up) ?(?:(?:short|quick|long|new|nice|brief|formal|good) )?(?:letter|e-?mail|mail|report|book|message|note|reply|essay|review|story|article|summary|poem|song|back|about it|a (?:letter|note|report|mail|review|book|reply|message))\\b'],
  ['right', 'write', '\\b(?:to|please|will|i\'ll|can|could)\\s+', '(?:back to|to (?:you|him|her|them|me|us|the|my|your)|it down|this down|that down|down (?:the|what|your|my))\\b'],
  ['write', 'right', '~', '(?:now|away|here|there|after|before|hand|side|next to|on time|click)\\b(?<!\\bwrite (?:here|there|after|before))'],
  ['write', 'right', `\\b(?:all|that's|you're|you are|is|was|not|are|were|absolutely|quite)\\s+`, END],
  ['write', 'right', '\\b(?:the|on the|to the|on your)\\s+', '(?:side|thing|way|one|person|place|time|answer|size|choice|decision|direction|hand|people|word|words|track|number)\\b'],
  ['rite', 'right', '~', '(?:now|away|here|there)\\b'],
  // know, no, now, knew, new
  ['no', 'know', '\\b(?:i|you|we|they|don\'t|didn\'t|do you|doesn\'t|let (?:me|us|him|her|them)|to|not|should|would|won\'t|must|might)\\s+', '(?:that|how|what|when|where|why|who|if|whether|you|it|him|her|them|about|the|this|your|my|which|because)\\b(?!-)'],
  ['no', 'know', '\\blet (?:you|ya|u|everyone|everybody)\\s+', '(?:~|\\S)'],
  ['no', 'know', "(?<!\\b(?:tell|told|telling|tells|giving|gave|give|gives|said|say) )\\b(?:let (?:me|us|him|her|them)|don't|didn't|doesn't|(?:do|did) you|should|wouldn't|as you|you)\\s+", END],
  ['know', 'no', '~', '(?:longer|matter (?:what|how|who|where|when)|problems?|worries|doubt|need|reason|charge|response|issues?)\\b'],
  ['know', 'no', `\\b(?:there (?:is|are|was|were)|there's|is|has|have|with|it's|that's|in|make|makes|see)\\s+`, '(?:one|way|idea|time|problem|need|reason|chance|point|room|money|sense|other|more|cost|use|rush|hurry|answer)\\b'],
  ['know', 'now', '\\b(?:right|until|till|by|from|up to|just|for|as of|even|and|only)\\s+', '(?=\\s*(?:[.,;!?]|$)|\\s+(?:on|and|the|that|it|we|i)\\b)(?<!\\bfrom know that|and know (?:that|the|it|we|i|and|on)|just know (?:that|the|it|we|i)|even know (?:that|the|it|we|i)|for know (?:the|it))'],
  ['now', 'know', '\\b(?:let (?:me|us|him|her|them)|don\'t|didn\'t|doesn\'t|do you|did you|i want you to|you should|as you|to)\\s+', '(?:if|how|what|when|where|why|who|whether|about|that|which)\\b'],
  ['now', 'know', '\\b(?:let (?:me|us|him|her|them)|i don\'t|you don\'t|we don\'t|didn\'t)\\s+', END],
  ['knew', 'new', '\\b(?:a|the|brand|my|our|your|their|some|any|is|are|happy|nothing|this|what\'s|his|her)\\s+', '(?:~|\\S)'],
  ['new', 'knew', '\\b(?:i|he|she|we|they|but|and)\\s+', 'nothing about\\b'],
  ['new', 'knew', '\\b(?:i|we|he|she|they|you|never|who|nobody|everyone|always|if (?:only )?i|already)\\s+', '(?:that|it|he|she|they|we|you|about|how|what|where|when|why|who|him|her|them|the|this|nothing|exactly|his|my|i)\\b'],
  // sea, see
  ['sea', 'see', '\\b(?:to|can|will|i|you|we|they|please|could|let\'s|let me|can\'t|did|didn\'t|don\'t|and|i\'ll|as you)\\s+', `(?:you|if|the|what|how|that|it|him|her|them|me|us|why|when|where|a|my|your|any|this|below|attached)\\b(?!\\s+(?:level|side|shore))`],
  ['sea', 'see', '\\b(?:to|can|will)\\s+', '(?:people|someone|everyone|everything|something|all|many|more|so|some)\\b'],
  ['sea', 'see', '(?:^|[.!?]\\s*)', '(?:you|if|below|attached|the attached|what)\\b'],
  ['see', 'sea', '\\b(?:by the|the (?:north|baltic|red|dead|black|mediterranean|caspian|irish)|deep|at|open|in the|the)\\s+', '(?:level|side|shore|water|food|view|breeze|air)\\b'],
  // buy, by, bye
  ['by', 'buy', '\\b(?:want|wants|wanted|need|needs|needed|like|love|going|had|have|has|able|plan|planning|decided|willing|best|time|trying|try|how|where|what|when)\\s+to\\s+', '\\S'],
  ['by', 'buy', '\\b(?:can|will|i\'ll|could|should|we\'ll|please|did you|let\'s|must)\\s+', '(?:a|an|some|the|it|one|them|me|new|more|two|this|tickets|milk|bread|food|another)\\b'],
  ['buy', 'by', '~', `(?:the way|mistake|accident|then|tomorrow|tonight|${NOW}|(?:the|this) (?:end of|time)|end of|noon|midnight|myself|himself|herself|themselves|far|chance|january|february|march|april|june|july|august|september|october|november|december|next (?:week|month|year|monday|friday)|email|e-mail|phone|train|hand|the time)\\b(?!\\s+(?:cards?|tickets?|sets?))`],
  ['buy', 'by', '\\b(?:\\w{3,}ed|done|made|written|sent|run|drop|dropped|stop|stopped|come|came|led|built|taken|given|held|sold|hit|side|went|go|passing|required|driven|chosen|seen|shown)\\s+(?<!\\b(?:need|needed|wanted|agreed|decided|tried|managed|used)\\s+)', '(?:a|an|the|my|your|his|her|our|their|its|me|you|him|us|them|\\w+ing|\\d|[a-z]+)\\b'],
  ['by', 'bye', '(?:^|[.!?]\\s*)', '(?:for now|bye)\\b'],
  ['buy', 'bye', '\\b(?:good|say|said|bye)\\s+', END],
  ['by', 'bye', '\\b(?:bye|good|say|said|wave)\\s+', END],
  // principal, principle
  ['principal', 'principle', '\\b(?:in|matter of|on|of|a basic|basic|same|guiding|general|first|moral|the basic|as a matter of)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:i|we|it|yes|that|of|is|this|you|they|agree|to)\\b)'],
  ['principals', 'principles', '\\b(?:basic|same|first|guiding|moral|general|the|our|my|of|these|design)\\s+', '(?:of|that|and|behind|for)\\b'],
  ['principle', 'principal', '~', '(?:reason|reasons|purpose|aim|investigator|engineer|consultant|dancer|amount|source|cause|architect|residence|investment|author|balance|payment)\\b'],
  ['principle', 'principal', "\\b(?:school|school's|high school|vice|assistant|the new|deputy)\\s+", '(?:~|\\S)'],
  // affect, effect
  ['affect', 'effect', '\\b(?:an?|no|any|the|this|that|side|little|great|big|same|immediate|positive|negative|in|into|full|its|bad|good|some|much|what|put into|take|takes|took|adverse|special|greenhouse|desired|opposite|direct|strong|real)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:on|of|from|is|was|that|in|for|immediately|until|and|to|as|at|by)\\b)'],
  ['affects', 'effects', '\\b(?:side|the|no|any|its|long-term|special|bad|ill|after|harmful|adverse|negative|positive|sound|visual|these|those)\\s+', '(?:~|\\S)'],
  ['effect', 'affect', '\\b(?:will|would|could|may|might|can|not|doesn\'t|didn\'t|don\'t|won\'t|to|does|did|should|shouldn\'t|really|greatly|directly|also|adversely|negatively|that|which)\\s+', `(?:the (?!changes?|transfer|repairs?|sale|merger|necessary)|my|your|his|her|our|their|its|you|us|me|him|them|it|how|anyone|everyone|people|all|what|many|both|other|others|this|that|these|those)\\b|${''}(?:will|would|could|may|might|won't) effect the\\b`],
  ['effects', 'affects', '\\b(?:this|it|that|which|what|really|also|weather|stress|smoking|he|she)\\s+', `(?:the|my|your|his|her|our|their|you|us|me|him|them|how|everyone|people|all|every|many)\\b`],
  ['effected', 'affected', `\\b(?:${BE}|not|have|has|had|really|badly|those|most|all|people|everyone|negatively|adversely|get|got)\\s+`, '(?:by|the|my|your|our|their|me|us|you|him|her|them|in|with)\\b'],
  // stationery, stationary
  ['stationary', 'stationery', '~', '(?:shop|store|order|supplies|cupboard|supplier|items|set|sets|cabinet)\\b'],
  ['stationary', 'stationery', '\\b(?:office|company|school|wedding|personal|business|your|our|my|new|printed|some)\\s+', END],
  ['stationery', 'stationary', '\\b(?:remained|remain|remains|stay|stayed|is|was|were|are|keep|kept|completely|a)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:for|while|until|bike|bicycle|car|vehicle|traffic|object|position|and|at|in)\\b)'],
  // compliment, complement
  ['complement', 'compliment', '\\b(?:a|the|nice|big|huge|great|to|paid (?:me|him|her|you|us) a|as a)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:you|him|her|them|to (?:you|me|us|him|her)|from|on)\\b)'],
  ['complements', 'compliments', '\\b(?:my|our|many|your|with|get|got|received|the|nice)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to|on|from|of the)\\b)'],
  ['compliment', 'complement', '\\b(?:full|perfect|ideal)\\s+', '(?:of|to|for)\\b'],
  ['compliments', 'complements', '\\b(?:this|it|that|which|wine|sauce|colou?r|perfectly|nicely|really)\\s+', '(?:the|your|our|its|each|any|every)\\b'],
  ['complementary', 'complimentary', '~', '(?:drinks?|breakfast|copy|copies|wi-?fi|tickets?|upgrade|parking|shuttle|coffee|water|wine|shampoo|dessert|appetizers?|meal|gift)\\b'],
  // piece, peace
  ['peace', 'piece', '\\b(?:a|the|this|that|another|one|every|each|last|big|small|nice|little|great|any)\\s+', 'of (?!mind)\\w+'],
  ['peaces', 'pieces', '~', '(?:~|\\S)'],
  ['piece', 'peace', '~', 'of mind\\b|(?:and quiet|treaty|talks|agreement|process|offering|corps)\\b'],
  ['piece', 'peace', '\\b(?:world|in|rest in|make|made|inner|at)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:with|and|at|on)\\b)'],
  // break, brake
  ['brake', 'break', '\\b(?:take|took|taking|have|had|having|need|needed|lunch|coffee|tea|quick|short|long|spring|summer|winter|christmas|easter|a|big|lucky|well-earned|well-deserved|give (?:me|us|him|her) a|without a)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:from|at|in|for|and|before|after|between|now|then|until|so|because|today|tomorrow|this|during|from)\\b)'],
  ['brake', 'break', '\\b(?:to|will|don\'t|not|can|could|might|may|would|didn\'t|i|you|we|they)\\s+', '(?:the (?:news|law|rules?|ice|habit|record|bank|contract|deal|tie|silence)|down|up|even|it|my|your|his|her|their|out|into|apart|away|off)\\b'],
  ['break', 'brake', '~', '(?:pads?|pedal|fluid|discs?|lights?|lever|cable|shoes|lines?)\\b'],
  ['breaks', 'brakes', '\\b(?:the|my|your|his|her|new|hit the|slammed (?:on )?the|car|bike|front|rear|on the)\\s+', "(?:on (?:the|my|your|his|her) (?:car|bike|bicycle|truck|van)|squeak|squeaked|failed|need replacing|were replaced|don't work|didn't work|aren't working|are worn)\\b"],
  // weak, week
  ['weak', 'week', '\\b(?:next|last|this|every|each|per|one|the following|once a|twice a|times a|days a|hours a|same|following|the whole|whole|all|holiday|previous|coming)\\s+', '(?:~|\\S)'],
  ['weak', 'week', '\\ba\\s+', '(?:ago|later|before|from (?:now|today|monday|tomorrow)|or (?:two|so)|off|in advance|after)\\b'],
  ['weaks', 'weeks', '~', '(?:~|\\S)'],
  ['week', 'weak', '\\b(?:very|too|so|really|feel|feels|feeling|felt|pretty|rather|extremely|feeling very)\\s+', '(?:~|\\S)'],
  ['week', 'weak', '\\b(?:a|the|my|his|her|its|our)\\s+', '(?:points?|spots?|link|argument|signal|coffee|heart|excuse|connection|password|dollar|knees?)\\b'],
  // meet, meat
  ['meat', 'meet', '\\b(?:to|can|will|shall|we|let\'s|could|should|please|i\'ll|we\'ll|would|i|you|they|when|never|and|may|did)\\s+', `(?:${DET}|up|with|at|in|on|again|tomorrow|today|next|for|before|after|there|here|soon|our|for)\\b`],
  ['meat', 'meet', '\\b(?:nice|great|good|pleased|happy|like|love|want|time|able|forward|place) to\\s+', '(?:~|\\S)'],
  ['meet', 'meat', '\\b(?:eat|eats|ate|eating|red|white|raw|fresh|minced|ground|grilled|no|the|some|cold|cooked|frozen)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|or|eater|eaters|balls?|dish|dishes|is|was|counter|section|sauce|from|in)\\b)'],
  // mail, male
  ['male', 'mail', '\\b(?:e-?|by|via|in the|your|my|the|a|sent|junk|voice|direct|to|please|will|can you|could you|i\'ll|an e-?|this)\\s*', `(?:${DET}|to|from|address|with|about|yesterday|today|box|again)\\b(?<!\\bthe male (?:to|from|with))(?<!\\ba male (?:to|from|with))`],
  ['mail', 'male', '\\b(?:a|the|white|young|alpha|every|any|single|adult|older)\\s+', '(?:and female|or female|friend|friends|colleague|colleagues|nurse|model|dog|cat|patients?|voice)\\b'],
  // pair, pear, pare
  ['pear', 'pair', '\\b(?:a|the|one|new|another|this|that|every|two|nice|spare|extra)\\s+', 'of\\b'],
  ['pare', 'pair', '\\b(?:a|the|one|new|another|this|two)\\s+', '(?:of|to)\\b'],
  ['pears', 'pairs', '\\b(?:two|three|four|five|several|in|many|new|spare)\\s+', '(?:of)\\b'],
  ['pair', 'pear', '\\b(?:an? apple and a|ripe|an? apple or a|juicy)\\s+', '(?:~|\\S)'],
  ['pairs', 'pears', '\\b(?:apples and|apples or|apples,|ripe|peaches and)\\s+', '(?:~|\\S)'],
  // bear, bare
  ['bare', 'bear', '~', '(?:with (?:me|us|him|her|them|it)|in mind|witness|fruit|the (?:cost|costs|risk|burden|brunt|weight|thought|name))\\b'],
  ['bare', 'bear', "\\b(?:can't|cannot|can not|couldn't|could not|hardly|to)\\s+", `(?:${DET}|to)\\b`],
  ['bear', 'bare', '~', '(?:minimum|feet|foot|hands?|skin|bones|essentials|necessities|walls|metal|legs|arms)\\b'],
  // stair, stare
  ['stair', 'stare', '\\b(?:to|don\'t|not|just|would|they|i|you|we|blank|people|and)\\s+', '(?:at|into|out|back)\\b'],
  ['stares', 'stairs', '\\b(?:the|up the|down the|climb the|take the|of the|on the|steep|flight of|wooden|spiral|narrow|up|down)\\s+', '(?:~|\\S)(?<!stares (?:at|of|from|on|back|he|she|i|we|they|you))'],
  // flour, flower
  ['flour', 'flower', '\\b(?:a|beautiful|bunch of|pretty|fresh|red|yellow|the|spring|wild)\\s+', '(?:shop|bed|beds|pots?|garden|arrangement|girl|power|petals|bouquet)\\b'],
  ['flours', 'flowers', '\\b(?:the|beautiful|bunch of|some|fresh|pretty|her|your|lovely|wild|spring|bouquet of|of|with|buy|bring|send|sent)\\s+', '(?:~|\\S)'],
  ['flower', 'flour', '\\b(?:cups?|grams?|g|kg|tablespoons?|tbsp|teaspoons?|pounds?|bag|kilo|ounces?|oz) (?:of (?:the |plain |white )?)?', '(?:~|\\S)'],
  ['flower', 'flour', '\\b(?:wheat|plain|self-raising|all-purpose|almond|bread|corn|rice|sift the|add the)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|with|into|to|in|or|until)\\b)'],
  // hole, whole
  ['hole', 'whole', '\\b(?:the|a|this|my|our|your|that|his|her|their)\\s+', '(?:time|day|week|thing|world|team|family|point|story|year|night|way|project|month|lot|house|place|process|life|evening|morning|afternoon|group|company|bunch|experience|hour|text|document|weekend|new|different|other|point|reason)\\b'],
  ['hole', 'whole', '\\b(?:as a|on the)\\s+', END],
  ['whole', 'hole', '\\b(?:a|the|big|small|huge|deep|black|bullet|this|key|man|pot|dig a|drill a)\\s+', '(?:in (?:the|my|your|his|her|our|a|it)|through the|punch)\\b'],
  // through, threw
  ['threw', 'through', '\\b(?:go|goes|going|gone|went|get|gets|getting|got|look|looking|looked|run|running|ran|came|come|coming|walk|walked|walking|put|cut|been|all|half ?way|break|broke|way|pass|passed|passing|see|follow|driving|drove|live|lived|right|fall|fell|flew|read|reading|working|worked|think|sort)\\s+', '(?:~|\\S)(?<!threw (?:up|away|it|a party))'],
  ['threw', 'through', '~', '(?:the (?:door|window|day|week|year|night|process|summer|winter|park|website|town|whole|entire|first|forest|streets?|end|list|documents?|center|centre|company)|december|friday)\\b(?<!threw (?:the window|the documents?|the list))'],
  ['through', 'threw', '\\b(?:i|he|she|they|we|who|you|just|nearly|almost)\\s+', '(?:up|away|a (?:party|ball|fit|stone|punch|tantrum)|it (?:away|out|at|in)|them (?:away|out)|the (?:ball|towel)|me (?:off|out|a))\\b'],
  // allowed, aloud
  ['aloud', 'allowed', `\\b(?:${BE}|not|only|never|aren't|isn't|no longer|be|get|have|has|was|the)\\s+`, '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to|in|on|at|for|by|inside|here|there|into|if|when|unless|without|more)\\b)'],
  ['allowed', 'aloud', '\\b(?:read|reads|reading|think|thinking|thought|laugh|laughed|laughing|said|say|speak|wondered|cried|read (?:it|them|this|that|the \\w+))\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to (?:the|her|his|my|them|us|me)|and|in|at|when)\\b)'],
  // capital, capitol
  ['capitol', 'capital', '~', '(?:letters?|city|gains?|investments?|investment|expenditures?|costs?|market|markets|punishment|of (?:france|germany|spain|italy|england|the country|the state|the world)|expenses?|requirements?|growth|funds?)\\b'],
  ['capital', 'capitol', '\\b(?:on)\\s+', 'hill\\b'],
  // council, counsel
  ['counsel', 'council', '\\b(?:city|town|parish|county|local|borough|security|student|works|european|district|advisory|executive)\\s+', '(?:~|\\S)'],
  ['counsel', 'council', '~', '(?:tax|meetings?|house|houses|members?|estate|elections?)\\b'],
  ['council', 'counsel', '\\b(?:legal|general|outside|defen[cs]e|independent|lead|in-house|retain|wise|seek)\\s+', '(?:~|\\S)'],
  // desert, dessert
  ['desert', 'dessert', '\\b(?:for|and|have|had|order|ordered|delicious|the best|favou?rite|a|chocolate|any|share a|free|great|yummy|no|with|of)\\s+', '(?:menu|wine|fork|spoon|table|options?|plates?|bar|trolley|recipes?|was delicious|with)\\b'],
  ['desert', 'dessert', '\\bfor\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:we|i|they|you|and|after|tonight|there|she|he|or|is|was)\\b)'],
  ['deserts', 'desserts', '\\b(?:delicious|tasty|great|amazing|the best|chocolate|wonderful|and|sweet|fresh|homemade|their|of|love the|cakes and)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:are|were|and|is|menu|too|here|there)\\b)'],
  ['dessert', 'desert', '\\b(?:sahara|gobi|mojave|sonoran|arabian|across the|negev|atacama|kalahari|dry|hot|barren|through the)\\s+', '(?:~|\\S)'],
  ['dessert', 'desert', '~', '(?:island|sand|storm|heat|sun|climate|fox|road)\\b'],
  // sight, site, cite
  ['sight', 'site', '\\b(?:web|building|construction|job|camping|camp|work|historic|internet|on|off|official|company|heritage|burial|landing|test)\\s+', '(?:~|\\S)(?<!\\bon sight)'],
  ['sight', 'site', '\\bon[ -]', '(?:parking|support|visits?|training|manager|interview|staff|restaurant|gym|meeting|at)\\b'],
  ['site', 'sight', '\\b(?:at first|out of|in plain|lose|lost|losing|catch|caught|a beautiful|an? amazing|beautiful|a sorry|a|the end in|end in|love at first|in)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:of|for sore|to (?:see|behold))\\b)(?<!\\ba site(?=\\s*(?:[.,;:!?)]|$)|\\s+of\\b))'],
  ['site', 'sight', '~', '(?:seeing|seer|seers)\\b'],
  ['site', 'cite', '\\b(?:to|please|must|should|always|not|you|we|can|i)\\s+', '(?:your sources|sources|the source|references|an example|examples|the (?:case|article|paper|study|author)|him|her|them)\\b'],
  ['cite', 'site', '\\b(?:web|building|construction|the|this|your|our|on|job)\\s+', '(?:is|was|visit|manager|map|has|will|at|and|for|to)\\b'],
  // waist, waste
  ['waist', 'waste', '~', "(?:of (?:time|money|space|energy|paper|effort|food|resources|my|your|water)|(?:my|your|our|any|more|their|his|her) (?:time|money|energy|breath)|time|money|energy|bin|basket|disposal|management|paper|water)\\b"],
  ['waste', 'waist', '\\b(?:around (?:my|your|his|her|the)|slim|slender|high|low|from the|her|his|size)\\s+', '(?:down|up|high|deep|size|band|line|measurement|coat)\\b'],
  ['waste', 'waist', '\\baround (?:my|your|his|her|the)\\s+', END],
  // steel, steal
  ['steal', 'steel', '\\b(?:stainless|carbon|galvani[sz]ed|sheet|structural|solid|reinforced|made of|of)\\s+', '(?:~|\\S)'],
  ['steal', 'steel', '~', '(?:pipes?|beams?|door|doors|frames?|industry|works|plant|mill|plates?|bars?|wire|structure|cable|cables|toe)\\b'],
  ['steel', 'steal', '\\b(?:to|will|don\'t|not|would|could|can|tried to|might|i|they|you|he|people)\\s+', `(?:${DET}|from|money|cars|food|data|our|someone's|passwords?)\\b(?!\\s*(?:self|selves))`],
  // sell, cell
  ['sell', 'cell', '~', '(?:phones?|number|membrane|tower|division|culture|walls?|block)\\b(?<!sell (?:phones|number|walls?))'],
  ['cell', 'sell', '\\b(?:to|will|don\'t|not|would|could|can|we|they|you|i|must|should|also|only)\\s+', `(?:${DET}|our|tickets|used|new|more|at|for|online|on|out|products?)\\b`],
  // sent, scent, cent
  ['scent', 'sent', '\\b(?:i|have|has|had|was|were|been|be|he|she|they|we|you|i\'ve|is|are|just|already|being)\\s+', `(?:${DET}|by|from|to|out|in|on|over|an|yesterday|today|back|two|last|via|with|as|off|for|at)\\b`],
  ['cent', 'sent', '\\b(?:i|have|has|had|was|were|been|he|she|they|we|you|i\'ve|just|already)\\s+', `(?:${DET}|by|from|to|out|over|an|yesterday|back)\\b`],
  ['sent', 'cent', '\\b(?:per|every|each|one|a single|last|red|50|worth every|not a)\\s+', END],
  ['sent', 'scent', '\\b(?:the|a|sweet|strong|lovely|nice|subtle|this|faint|pleasant)\\s+', '(?:of|is|was|smells|lasts|that)\\b'],
  // son, sun
  ['sun', 'son', '\\b(?:my|your|his|her|their|our|youngest|oldest|eldest|only|baby|little)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:is|was|and|has|will|had|can|who|loves?|likes?|wants?|plays|goes|got|to|in|at|with|just)\\b)'],
  ['son', 'sun', '\\b(?:the|in the|of the|morning|afternoon|hot|bright|midday|summer|under the|warm|setting|rising)\\s+', '(?:is (?:shining|out|setting|rising|up|hot|bright|too|down|so)|was (?:shining|out|setting|rising|hot|bright|up|so)|shines?|shone|sets|rises|rose|came out|comes out|goes down|went down|light|screen|cream|glasses|burn|shine|set|rise|flower|tan)\\b'],
  // tail, tale
  ['tail', 'tale', '\\b(?:fairy|tall|cautionary|sad|a long|wives|wives\'|folk|old|strange|great|wonderful|the)\\s+', '(?:of (?:two|a|an|the|how|love|woe|three|king)|about|telling)\\b'],
  ['tail', 'tale', '\\b(?:fairy|cautionary|folk|wives|wives\')\\s+', '(?:~|\\S)'],
  ['tails', 'tales', '\\b(?:fairy|tall|folk|cautionary|telling|tell|wives|wives\')\\s+', '(?:~|\\S)'],
  ['tale', 'tail', '\\b(?:its|the|his|her|dog\'s|cat\'s|long|wagging (?:its|his|her)|wagged (?:its|his|her)|bushy|horse\'s|on the)\\s+', "(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:lights?|end|wagging|wags|feathers|between|wind|is wagging|gate|of the (?:dog|cat|queue|plane|kite|line))\\b)(?<!\\b(?:the|long|his|her) tale(?=\\s*(?:[.,;:!?)]|$)))"],
  // plain, plane
  ['plain', 'plane', '\\b(?:by|on (?:the|a|my|your|our)|catch (?:the|a|my|your|our)|miss(?:ed)? (?:the|a|my|your|our)|boarded? (?:the|a)|board (?:the|a)|the|my|our|your|a|private|same)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:leaves|lands|landed|tickets?|to|crash|crashed|took off|takes off|arrives|arrived|was delayed|is delayed|from|at|and|ride|trip)\\b)(?<!\\b(?:the|a) plain(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|to|from|at)\\b))'],
  ['plane', 'plain', '~', '(?:english|text|paper|wrong|simple|old|and simple|clothes|stupid|yogh?urt|language|white|black|water|rice|silly|rude|awful|t-shirt)\\b'],
  // rain, reign, rein
  ['reign', 'rain', '\\b(?:heavy|will|the|light|might|going to|pouring|acid|in the|could|not|more|no|some|it)\\s+', '(?=\\s*(?:[.,;!?)]|$)|\\s+(?:tomorrow|today|all day|tonight|on|again|later|is|was|has|coat|boots|forecast|stopped|started|drops?|water|this|falls?)\\b)'],
  ['rein', 'rain', '\\b(?:heavy|the|in the|going to|pouring|will|some|more|no)\\s+', '(?=\\s*(?:[.,;!?)]|$)|\\s+(?:tomorrow|today|all day|tonight|again|later|stopped|started)\\b)'],
  ['reign', 'rein', '\\bfree\\s+', '(?:~|\\S)'],
  ['reign', 'rein', '\\b(?:to|must|should|need to|will)\\s+', 'in (?:the|our|your|his|her|on|costs|spending|their)\\b'],
  ['reigns', 'reins', '\\b(?:the|take the|took the|hand over the|over the|hold the)\\s+', '(?=\\s*(?:[.,;!?)]|$)|\\s+(?:of (?:the|a) (?:company|business|horse|team|department|project)|from|to|over)\\b)'],
  ['rain', 'reign', '\\b(?:the|during (?:the|his|her)|his|her|long)\\s+', 'of (?:king|queen|emperor|terror|elizabeth|henry|the king|the queen)\\b'],
  // role, roll
  ['roll', 'role', '\\b(?:key|major|important|big|leading|crucial|vital|central|active|play(?:s|ed|ing)? (?:a|an|the|his|her|my|your)|lead|new|current|supporting|huge|significant|minor|in (?:his|her|my|your|this|the)|whose|for this|for the|small|different)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:in|as|at|of (?:the|a|an)|for|is|was|will|and|that|with|on)\\b)'],
  ['roll', 'role', '~', '(?:models?|play|plays|playing|description|reversal)\\b'],
  ['role', 'roll', '\\b(?:toilet|bread|sausage|spring|kitchen|egg|sushi|drum|honor|honour|on a|a|to|will|let\'s|cinnamon|rock and|rock \'n\')\\s+', '(?:over|up|back|out|of (?:tape|paper|film|toilet|fabric|wallpaper|duct)|the dice|call|down|along)\\b'],
  // heal, heel
  ['heal', 'heel', '\\b(?:my|left|right|high|the|his|her|one|broken|kitten|achilles\'?|your)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:hurts|of (?:my|his|her|the|your)|is|broke|was|pain|and|spur|bone)\\b)'],
  ['heals', 'heels', '\\b(?:high|my|her|your|the|in|kitten|head over|on the|six-inch|these|black|red|cool (?:my|your|his|her)|dig (?:my|your|his|her)|new)\\s+', '(?:~|\\S)'],
  ['heel', 'heal', '\\b(?:will|help|not|won\'t|time to|should|can|cuts?|wounds?|slow to|didn\'t|it)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:quickly|soon|in|with|over|properly|faster|slowly|the|well|by|up|my|your|and|before|after)\\b)'],
  // mourning, morning
  ['mourning', 'morning', `\\b(?:good|this|tomorrow|every|yesterday|${NOW}|in the|early|the next|next|one|all|each|the other|until|late|same|since this|sunday)\\s+`, '(?:~|\\S)(?<!mourning (?:family|widow|period))'],
  ['mourning', 'morning', '\\b(?:\\d+|the)\\s+(?:in the\\s+)?', '(?:meeting|coffee|paper|news|train|after|call|briefing|shift|session)\\b'],
  ['morning', 'mourning', '\\b(?:in|still|is|are|was|were|been|of|day of|national)\\s+', '(?:the (?:loss|death|passing)|her|his|for|their)\\b'],
  // idol, idle
  ['idle', 'idol', '\\b(?:american|pop|teen|matinee|childhood|my|k-pop|your|his|her)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:is|was|and|of|who|since|when)\\b)'],
  ['idol', 'idle', '\\b(?:sit|sits|sat|sitting|stand|stands|stood|standing|is|are|was|were|left|remain|remained|been|lying|lay|running|lie|machines?|an)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:for|while|in|by|and|at|threat|threats|chatter|since|until|on|most)\\b)'],
  // lesson, lessen
  ['lessen', 'lesson', '\\b(?:a|the|my|your|first|last|this|next|his|her|our|valuable|important|piano|english|hard|guitar|history|math|learn(?:ed)? (?:a|my|your|his|her|the)|tennis|driving|each|every|one)\\s+', '(?:~|\\S)'],
  ['lessens', 'lessons', '\\b(?:piano|english|the|learn(?:ed)?|driving|take|taking|private|my|our|guitar|swimming|many|history|valuable|life|two|three|tennis|few|some)\\s+', '(?:~|\\S)(?<!the lessens the)'],
  ['lesson', 'lessen', '\\b(?:to|will|would|can|could|might|may|help|helps|should)\\s+', '(?:the|your|our|my|any|their|his|her|its)\\b'],
  // course, coarse
  ['coarse', 'course', '\\b(?:of|golf|training|in due|main|online|crash|this|race|obstacle|language|first|second|the|english|yoga|my|your|safety|change|evening|over the|during the|as a matter of|free|university|college|cooking)\\s+', '(?:~|\\S)(?<!\\b(?:the|this|my|your|first|of|main) coarse (?:sand|salt|hair|grain|fabric|material|texture|sea|cloth|surface|paper|ground|grounds))'],
  ['course', 'coarse', '~', '(?:sand|salt|hair|fabric|cloth|gravel|texture|sandpaper|grain|grained|sea salt)\\b'],
  // board, bored
  ['board', 'bored', '\\b(?:i\'m|i am|i was|was|so|get|gets|got|getting|very|really|you\'re|they\'re|he\'s|she\'s|we\'re|were|be|are you|easily|bit|extremely|just|feel|feeling)\\s+', '(?=\\s*(?:[!?.,;)]|$)|\\s+(?:with|at|of (?:it|this|the|my|waiting|sitting|being|all)|and|to|out|in|by|already|easily|so|because|stiff|when|today|now)\\b)(?<!\\b(?:be|was|were|just) board (?:to|and|in|with|at|by))'],
  ['bored', 'board', '~', '(?:of (?:directors|governors|trustees|education|supervisors)|meetings?|members?|rooms?|games?|decision|approval|chair|seat|certified)\\b'],
  ['bored', 'board', '\\b(?:on|the|across the|chess|advisory|notice|bulletin|white|black|score|surf|skate|key|cutting|chopping|message|ironing|circuit|discussion|school|snow|diving)\\s+', '(?:~|\\S)(?<!the bored (?:kids|teenager|teenagers|children|students|expression|look))'],
  // cereal, serial
  ['cereal', 'serial', '~', '(?:numbers?|killers?|port|ports|cable|entrepreneur|interface|connection|novel)\\b'],
  ['serial', 'cereal', '\\b(?:breakfast|bowl of|box of|eat|ate|my|of|whole-grain|eating|favou?rite|sugary)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|with|for|bars?|bowl|box|every|in|is|or|this)\\b)(?<!\\b(?:my|of) serial (?:is|in|and|for|with))'],
  // patience, patients
  ['patients', 'patience', '\\b(?:for your|appreciate your|your|lose|lost|losing|have|has|out of|run out of|running out of|with|little|great|need|needs|requires?|takes|enough|no|virtue of|my|some|and)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:with|and understanding|while|as|during|when|in this|on|to wait|is a virtue|for|regarding|until)\\b)(?<!\\b(?:have|has|my|your|with|no|and|some|need|needs) patients(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:with|while|as|during|when|on|for|until)\\b))'],
  ['patients', 'patience', '\\b(?:for|appreciate|thank you for|thanks for|lost my|lose my|losing my) (?:your |my |all your )?', '(?:~|\\S)(?<!\\bfor patients.*)'],
  ['patience', 'patients', '\\b(?:the|new|sick|cancer|hospital|elderly|treat|treating|treats|see|seeing|two|three|ten|hundreds of|our|many|most|more|all|these|other|few|young|treated|coma|covid)\\s+', '(?:~|\\S)(?<!\\b(?:the|all|more|many|our) patience (?:to|of|and|for|that|you))'],
  // presence, presents
  ['presence', 'presents', '\\b(?:christmas|birthday|wedding|xmas|the kids\'|wrap(?:ped|ping)?(?: the| my| your| our)?|open(?:ed|ing)? (?:the|her|his|their|our|my)|buy(?:ing)?|bought|gave|exchange|exchanged|give|unwrap(?:ped)?|under the tree)\\s+', '(?:~|\\S)'],
  ['presents', 'presence', '\\b(?:in the|in your|in his|in her|your|online|military|strong|physical|web|social media|stage|police|mere|global|market|whose)\\s+', '(?:of|is (?:requested|required|needed|important|appreciated)|would|at|on|in|has been)\\b(?<!\\byour presents (?:in|on|at|would))'],
  // accept, except
  ['accept', 'except', '\\b(?:everyone|everybody|everything|all|nothing|nobody|no one|anyone|anything|anywhere|always|every \\w+|any \\w+|daily|open|closed|great|good|fine|perfect|days?|[a-z]+s)\\s*,?\\s+', '(?:for|that|the|when|on|in|if|me|you|him|her|us|them|one|sundays?|mondays?|fridays?|saturdays?|weekends)\\b(?<!s accept (?:the|that|when|if|me|you|him|her|us|them|one|in|on))'],
  ['accept', 'except', '~', `for (?:the|one|me|a|that|my|this|some|when|his|her|${NOW}|sundays?|mondays?)\\b`],
  ['except', 'accept', "\\b(?:to|can't|cannot|don't|will|please|i|we|you|they|not|won't|would|didn't|do you|must|gladly|happily|do|does|doesn't|could|should|happy to|also)\\s+", `(?:the|your|this|it|my|our|an|a|that|his|her|their|all|any|credit|cash|cards?|payments?|visa|mastercard|checks?|cheques?|responsibility|insurance|returns)\\b(?<!\\b(?:i|you|we|they|do|does) except (?:that|the|for))`],
  ['excepted', 'accepted', '\\b(?:was|were|been|is|are|have|has|be|not|get|got|i|widely|we|they|he|she|cards?|be)\\s+', '(?:the|by|into|to|at|as|in|your|my|for|an|and|here)\\b'],
  // berry, bury
  ['berry', 'bury', '\\b(?:to|will|they|we|had to|don\'t|and|must)\\s+', '(?:the|it|him|her|them|his|my|your|their|our)\\b'],
  ['bury', 'berry', '~', '(?:juice|pie|jam|smoothie|flavou?r|bush|bushes)\\b'],
  // bold, bowled
  ['bowled', 'bold', '\\b(?:a|the|in|very|make it|more|so)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:text|type|letters|font|move|claim|colou?rs?|print|statement|decision|step|and)\\b)'],
  ['bold', 'bowled', '~', '(?:over by|me over|us over|him over|her over)\\b'],
  // fair, fare
  ['fair', 'fare', '\\b(?:bus|train|taxi|air|cab|plane|full|flight|return|one-way|subway|metro|ferry|cheapest|the bus)\\s+', '(?:~|\\S)'],
  ['fare', 'fair', "\\b(?:not|only|isn't|wasn't|that's not|it's only|to be|be|seems|more|very|just|perfectly|quite|so|un)\\s+", '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to|on|that|for|and|enough|but)\\b)'],
  ['fare', 'fair', '~', '(?:enough|play|trade|trial|share|market value|deal|chance|and square|treatment|game|wage|wages)\\b'],
  // great, grate
  ['grate', 'great', '\\b(?:a|the|is|was|are|were|looks?|looked|sounds?|it\'s|that\'s|so|be|really|what a|this|such a|some|with|in|have a|had a|feels?|works|did a|been|my|your|not|pretty)\\s+', '(?!the\\b)\\S|(?=[.,!?])|$'],
  ['grate', 'great', '(?:^|[.!?,]\\s*)', '(?!(?:the|some|your|a|it|in|over)\\b)[a-z]+|(?=[,.!])'],
  ['grate', 'great', '(?:^|[.!?]\\s*)', '(?:job|work|idea|news|to|service|place|food|stuff|thanks|price|prices|people|day|experience|customer)\\b'],
  ['great', 'grate', '\\b(?:finely|coarsely|then|peel and|and|to)\\s+', 'the (?:cheese|carrots?|lemon|ginger|zest|parmesan|potatoes|nutmeg)\\b'],
  // night, knight
  ['knight', 'night', `\\b(?:last|good|to|every|${NOW}|late|all|the other|at|in the|one|per|tomorrow|this|a|each|first|date|over|friday|of the|the|new year's)\\s+`, "(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:before|out|shift|club|time|stand|we|i|and|at|with|in|sleep|was|because|stay|train|bus|after|off|sky)\\b)(?<!\\b(?:the|a|this|one|first) knight(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|in|with|was|we|i|at)\\b))"],
  ['knights', 'nights', '\\b(?:two|three|four|five|six|seven|\\d+|sleepless|late|most|few|cold|summer|friday|saturday|weekend|the last)\\s+', '(?:~|\\S)'],
  ['night', 'knight', '\\b(?:a|the|my|his)\\s+', '(?:in shining|of the round table|errant|who|rode)\\b'],
  // not, knot
  ['knot', 'not', "\\b(?:do|is|are|was|were|will|would|could|should|can|did|does|have|has|had|may|might|must|i'm|it's|that's|if|or|why|am|you're|we're|they're|but|and|he's|she's)\\s+", '(?:~|\\S)(?<!\\band knot (?:the|it|them|to))'],
  ['not', 'knot', '\\b(?:tie (?:the|a)|tied (?:the|a)|tying the|untie the|in my stomach a|a tight)\\s+', '(?:~|\\S)'],
  // made, maid
  ['maid', 'made', '\\b(?:i|we|he|she|they|you|was|were|is|are|been|have|has|had|it|who|be|that|just|already|hand|home|well|custom|ready|being|being|also|not|which)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:a|an|the|in|by|of|it|me|us|him|her|them|sure|up|my|your|his|our|their|from|with|for|to|some|out|at|on|this|that|this|two|very|especially)\\b)'],
  ['made', 'maid', '\\b(?:the|a|our|hotel|cleaning|my|chamber|old|house|bar|brides|milk)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:of hono(?:u)?r|service|cleaned|came|did|was|comes|knocked|cleans)\\b)(?<!\\b(?:my|the|a|our) made(?=\\s*(?:[.,;:!?)]|$)))'],
  // one, won
  ['won', 'one', '\\b(?:the|this|that|no|any|every|each|which|which|a new|another|only|the last|last|first|the first|next|a|good|best|some|big|small|new|little|just|is|has|with|for|from|in|of|by|on|the right|old|at)\\s+', "(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:of|day|that|who|more|thing|is|was|time|i|we|you|in|with|person|on|week|hour|year|month|for|minute|or|at|to|has|will|can|and|knows|has|side|can|another)\\b)(?<!\\b(?:has|just|the|last|only) won(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:in|on|at|for|and|or|that|with|to|i|we|more|another|time|of|by)\\b)(?!\\s+of the))"],
  ['won', 'one', '\\b(?:no|any|every)\\s+', '[a-z]'],
  ['won', 'one', '~', 'of (?:the|my|our|your|his|her|their|those|these|them|us|you|many|a kind)\\b'],
  ['one', 'won', '\\b(?:we|they|he|she|i|who|has|have|had|team|finally|you|just|nearly)\\s+', '(?:the (?:game|match|award|prize|lottery|contract|election|championship|race|cup|title|bid|final|case|competition|tender|first prize|war|battle|series|tournament|deal|gold)|(?:a|an|two|three|the \\w+) (?:awards?|prizes?|medals?)|\\$|£|€|first prize|gold)'],
  // pole, poll
  ['poll', 'pole', '\\b(?:north|south|flag|telephone|totem|tent|fishing|light|ski|bean|curtain)\\s+', '(?:~|\\S)'],
  ['poll', 'pole', '~', '(?:vaulting|vault|position|dancing|dancer|dance)\\b'],
  ['pole', 'poll', '\\b(?:opinion|exit|online|latest|gallup|straw|recent|quick|a|this|the)\\s+', '(?:shows?|showed|of (?:voters|readers|users|customers|1|2|\\d)|on (?:whether|which|the)|results?|numbers|to (?:find|see|decide)|found|says|suggests)\\b'],
  ['poles', 'polls', '\\b(?:opinion|exit|online|the latest|latest|recent|in the|to the|at the|the)\\s+', "(?:close|open|show|showed|suggest|said|say|indicate|have|on|today|tomorrow|in november|are open|closed)\\b"],
  // road, rode, rowed
  ['rode', 'road', '\\b(?:river|mountain|country|ring|side|access|toll|high|coast|main|dirt|gravel)\\s+', END],
  ['rode', 'road', '\\b(?:the|on the|this|that|a|main|dirt|our|busy|long|down the|across the|side|side of the|rail|cross|narrow|winding|open)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:is|was|to|and|in|at|trip|signs?|works?|between|from|with|into|closed|map|conditions|that|leads?|ahead|near|safety|accident)\\b)'],
  ['road', 'rode', '\\b(?:i|he|she|we|they|you|who|and)\\s+', '(?:the|my|a|his|her|our|their|to|on|in|with|down|home|around|together|through|back|away|horses|bikes|along)\\b(?<!\\band road (?:the|to|in|on|with))'],
  ['rowed', 'road', '\\b(?:the|on the|this|main|down the)\\s+', '(?:~|\\S)'],
  ['rowed', 'rode', '\\b(?:i|he|she|we|they)\\s+', '(?:the|my|his|her|our|a) (?:bike|bikes|bicycle|horse|horses|bus|train|subway|motorcycle|wave|waves)\\b'],
  // source, sauce
  ['source', 'sauce', '\\b(?:soy|tomato|pasta|hot|bbq|barbecue|chili|chilli|worcestershire|cranberry|tartar|apple|fish|garlic|marinara|cheese|spicy|teriyaki|oyster|dipping|caramel|chocolate|curry|cream|white|alfredo|pizza|steak)\\s+', '(?:~|\\S)'],
  ['sauce', 'source', '\\b(?:open|the|reliable|a|main|data|good|great|primary|trusted|energy|power|of|income|news|only|external|food|light|water|single|trustworthy|cite (?:the|your))\\s+', '(?:code|files?|of (?:the (?:problem|issue|leak|noise|funding|information|error|data|trouble)|income|information|energy|protein|inspiration|power|funding|revenue|this|data|all|truth|light|heat|water|pride)|material|document|documents)\\b'],
  // sore, soar
  ['soar', 'sore', '~', '(?:throat|throats|muscles?|back|feet|losers?|spots?|legs?|arms?|knees?|point|eyes|thumb|shoulders?)\\b'],
  ['soar', 'sore', '\\b(?:is|are|was|feels?|feeling|still|so|very|really|bit|little|felt|throat is|get|got|a|too)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:from|after|and|today|for|all|now|but|this|because)\\b)'],
  ['sore', 'soar', '\\b(?:prices|to|will|costs|sales|profits|temperatures|eagles?|let|birds|stocks|shares|rates|continue to|could)\\s+', '(?:~|\\S)(?<!\\bto sore (?:muscles|throats?|feet|spots?|eyes|losers?))'],
  // steak, stake
  ['steak', 'stake', '~', '(?:holders?|out|in the (?:company|business|project|firm|outcome))\\b'],
  ['steak', 'stake', '\\b(?:at|have a|has a|own a|percent|%|controlling|minority|majority|equity|personal)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:here|in|is|for|as|and|when)\\b)(?<!\\b(?:have|has|own) a steak(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:and|for|here|is|as|when)\\b))'],
  ['steaks', 'stakes', '\\b(?:high|the|raise(?:d)? the|higher|low|such high)\\s+', '(?:are (?:high|higher|too high|low)|were high|in|for|at|couldn)\\b(?<!\\bthe steaks (?:at|in|for))'],
  ['stake', 'steak', '\\b(?:grilled|rare|medium[- ]rare|juicy|sirloin|t-bone|ribeye|rump|flank|a nice|fillet|tuna|cooked|eat|ate|the|philly cheese|cube)\\s+', '(?:dinner|house|sandwich|knife|knives|and (?:chips|fries|potatoes|salad|eggs)|with (?:fries|potatoes|salad|pepper)|tartare|was (?:delicious|overcooked|cooked|tough|great|cold))\\b'],
  // tied, tide
  ['tide', 'tied', '\\b(?:is|are|was|were|be|been|hands are|i\'m|he|she|we|they|i|have|has|had|not|closely|get|got|are|it|and)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:up|to (?:the|a|my|your|our|his|her|this)|the (?:knot|rope|game|dog|score)|down|together|with|in|for|into|between|around)\\b)(?<!\\b(?:is|was|the) tide (?:in|to the|for|with))'],
  ['tied', 'tide', '\\b(?:high|low|the rising|rising|red|the|against the|turn the|stem the|turned the|spring|neap|incoming|until the)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:is (?:in|out|coming|turning|high|low|rising)|was (?:in|out|high|low|coming)|comes|goes|went|came|times?|has turned|of|turns|turned|pools?|tables?|at)\\b)'],
  // vain, vein, vane
  ['vein', 'vain', '\\bin\\s+', '(?=\\s*(?:[.,;!?)]|$)|\\s+(?:to|for|and|but|because|as|we|i)\\b)'],
  ['vane', 'vain', '\\b(?:in|so|very|too|a|is|are|was)\\s+', '(?=\\s*(?:[.,;!?)]|$)|\\s+(?:to|for|attempt|effort|hope|and|person|man|woman|about)\\b)'],
  ['vain', 'vein', '\\b(?:a|the|blood|this|varicose|jugular|same|similar|deep|popped a|in the same|in a similar|find a|spider|gold)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:in|of|thrombosis|as|and|is|was|on)\\b)'],
  ['vains', 'veins', '~', '(?:~|\\S)'],
  ['vain', 'vane', '\\b(?:weather|wind|rotary)\\s+', '(?:~|\\S)'],
  // wave, waive
  ['wave', 'waive', '\\b(?:to|will|can|could|please|not|would|we|they|i|you|bank|must|cannot|may|and|agree to|happy to|should)\\s+', '(?:(?:the|my|your|our|their|his|her|all|any|this|that|these|those) (?:\\w+ )?(?:fees?|rights?|charges?|requirements?|penalty|costs?|deposit|premium|deductible|confidentiality|condition|objection|privilege|fine))\\b'],
  ['waived', 'waved', '~', '(?:at|goodbye|hello|to (?:me|us|him|her|you|them|the crowd)|his (?:hand|arms?)|her (?:hand|arms?))\\b'],
  ['waive', 'wave', '\\b(?:to|a|heat|micro|sound|shock|next|tidal|new|big|first|second|crime|and|just|permanent|the)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:at|goodbye|hello|to (?:me|us|him|her|you|them)|of|back|length|and|hit|is|was)\\b)'],
  // who's, whose
  ['who\'s', 'whose', '~', "(?:name|names|car|house|idea|fault|turn|phone|job|number|responsibility|company|father|mother|wife|husband|son|daughter|parents|children|work|book|books|office|side|voice|eyes|birthday|life|family|desk|opinion|account|address|signature|purpose|members|products|owner|brother|sister|friends|dog|bag|coat|glasses|keys|money|team|child|only|own|primary|main|job|first name|last name)\\b(?!\\s+(?:is on|left)\\b)(?<!who's (?:only|main|first name))"],
  ['whose', 'who\'s', '~', "(?:going|been|coming|not|the|a|an|there|there\\?|here|in|at|on|responsible|that|this|to|calling|in charge|also|still|working|ready|interested|with|really|always|just|never|your|my|his|her|next|been|bringing|doing|looking|paying|running|talking|available)\\b(?<!whose (?:to|with|her|his|on|in|at|the|still|working))"],
  ['whose', 'who\'s', '(?:^|[.!?]\\s*)', '(?:with|the|in|on|at|to)\\b'],
  // lead, led
  ['lead', 'led', "\\b(?:was|were|has|have|had|been|is|are|being|he|she|which has|that had|i|once|later|eventually|finally)\\s+", '(?:by|to (?:the|a|an|believe|some|many|this|my|our|his|her|more|think|him|her|us|me)|us to|me to|him to|them to|her to|a team)\\b(?<!\\b(?:i|is|are) lead (?:to|a|us|him|her|them|me).*)(?<!\\b(?:has|have|had) lead to\\s)'],
  ['led', 'lead', '~', '(?:pipes?|paint|poisoning|times?|pencil|guitar|singer|role|the way(?= to| and| on)|generation|developer|engineer|designer)\\b(?<!led (?:the way|the)|the led|led times?)'],
  // past, passed
  ['passed', 'past', '\\b(?:the|in the|over the|for the|during the|these|this|of the|my|your|his|her|our)\\s+', '(?:few|couple|two|three|four|five|six|ten|\\d+|several|week|weeks|year|years|month|months|decade|decades|days?|experience|experiences|century|summer|winter|weekend|performance|season|tense|present)\\b'],
  ['passed', 'past', '\\b(?:half|quarter|ten|five|twenty|twenty-five|minutes|well|far|way|long|walk|walked|walking|drive|drove|driving|go|goes|going|went|run|ran|running|get|getting|look|looked|move|moved|right|flew|just|it\'s)\\s+', "(?:the|my|your|me|it|a|him|us|her|them|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d+|midnight|noon|his|our|their|bedtime|that)\\b(?<!\\b(?:just|well|right|minutes) passed (?:the|my|your|me|it|a|him|us|her|them|his|our|their|that))"],
  ['passed', 'past', '\\b(?:in the|the)\\s+', END],
  ['past', 'passed', '\\b(?:he|she|has|have|had|time|i|we|they|just|you|who|recently|already|it|was|bill|law|be|been|were|father|mother|grandfather|grandmother|dad|mom|husband|wife|years|months|weeks)\\s+', '(?:away|the (?:exam|test|course|class|ball|salt|time|inspection|law|bill|baton|interview|deadline)|my (?:exam|test|driving)|by (?:so|quickly|the|very|without|since)|on (?:to|the|my|your)|out|it (?:to|on|along|around)|since|over|along|with flying|down|through|quickly|this|me|him|her|them|unanimously|your)\\b'],
  // cue, queue
  ['cue', 'queue', '\\b(?:in the|in a|join the|long|the|jump the|stand in|front of the|back of the|end of the|wait in|waiting in|a long|print|printing|no|phone|support)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:for|at|outside|to (?:get|the|pay|enter|buy)|was|is|and|of|in|behind)\\b)(?<!\\bthe cue (?:for|to|is|was|and|in|of))'],
  ['queue', 'cue', '\\b(?:on|right on|take (?:my|your|his|her|a|our|their)|took (?:my|his|her|a|their)|that\'s my|taking (?:my|a|their)|visual|social|verbal)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:from|to)\\b)'],
  // current, currant
  ['currant', 'current', '~', '(?:situation|account|status|address|version|price|prices|job|events|state|one|issue|year|month|month\'s|affairs|system|plan|date|project|week|position|employer|location|rate|model|customers?|list|policy|budget|contract|market|market|theme|staff|team|process|owner)\\b'],
  ['current', 'currant', '\\b(?:black|red|white)\\s*', '(?:jam|jelly|bush|bushes|juice|cake|buns?)\\b'],
  // discreet, discrete
  ['discrete', 'discreet', '\\b(?:be|very|more|please be|stay|being|extremely|remain|was|were|are|is|so|as)\\s+', '(?=\\s*(?:[.,;!?)]|$)|\\s+(?:about|with|and|when|in|as|if|enough|service|packaging)\\b)'],
  ['discreet', 'discrete', '~', '(?:math|mathematics|values?|steps|units|variables?|components?|elements|signals?|time|sets?|data|numbers?|events|probability|random)\\b'],
  // draft, draught
  ['draught', 'draft', '\\b(?:the|a|first|final|rough|this|second|latest|my|your|initial)\\s+', '(?:version|proposal|e-?mail|contract|agreement|report|letter|document|text|agenda|plan|budget|copy|of (?:the|my|your|our|a))\\b'],
  // ensure, insure
  ['insure', 'ensure', '~', '(?:that|you (?:are|have|get|receive|can|do)|we (?:are|have|get|can)|all|proper|success|compliance|accuracy|quality|a (?:smooth|safe|timely|successful|good|fair)|the (?:quality|safety|success|accuracy|proper|best)|everyone|everything|no one|timely|safe|they|it is|it will)\\b'],
  ['ensured', 'insured', '\\b(?:is|are|was|be|not|fully|get|got|car is|house is|you|i\'m)\\s+', '(?:against|for (?:up|\\$|£|€|the full|\\d)|with (?:a|the|my|your)|by (?:a|an|the|my))\\b'],
  // forward, foreword
  ['foreword', 'forward', '\\b(?:look|looking|looks|looked|go|going|move|moving|moved|step|bring|brought|put|please|to|way|straight|back and|will|can you|could you|fast|leap|push|carried|i\'ll|best foot)\\s+', '(?:~|\\S)(?<!to foreword (?:by|of))'],
  ['forward', 'foreword', '\\b(?:the|a|written the|wrote the|wrote a|his|her|short)\\s+', '(?:to (?:the|his|her|my|this|a) (?:book|novel|second edition|first edition|new edition|report)|by (?:the author|professor|dr))\\b'],
  // hoard, horde
  ['hoards', 'hordes', '~', 'of (?:people|tourists|fans|shoppers|kids|children|students|visitors|men|zombies|customers|journalists|reporters|protesters|ants|mosquitoes)\\b'],
  ['hoard', 'horde', '\\b(?:a|the|this|whole|huge)\\s+', 'of (?:people|tourists|fans|shoppers|kids|children|students|visitors|zombies|customers|journalists|reporters|ants)\\b'],
  ['horde', 'hoard', '\\b(?:to|don\'t|people|they|not|will|would|and)\\s+', '(?:food|cash|toilet paper|gold|money|things|stuff|it|supplies|them|masks|water)\\b'],
  // pedal, peddle
  ['peddle', 'pedal', '\\b(?:gas|brake|bike|clutch|the|foot|accelerator|left|right|a|soft|sustain|piano|damper)\\s+', '(?:~|\\S)'],
  ['pedal', 'peddle', '\\b(?:to|they|people who|trying to|who|will)\\s+', '(?:drugs|their (?:wares|goods|products|lies)|his (?:wares|goods|lies)|her wares|goods|lies|influence|conspiracy|fake|myths)\\b'],
  // profit, prophet
  ['prophet', 'profit', '\\b(?:non-?|a|net|gross|make a|made a|big|small|the company\'s|quarterly|annual|our|total|for|not-for-|huge|operating)\\s*', '(?:margins?|from|of (?:\\$|£|€|\\d|the company)|on|this (?:year|quarter)|sharing|and loss|organi[sz]ation|last (?:year|quarter)|before tax|after tax|warning|growth)\\b'],
  ['profit', 'prophet', '\\b(?:the|a false|false|old testament)\\s+', '(?:muhammad|mohammed|isaiah|elijah|jeremiah|ezekiel|daniel|moses|samuel)\\b'],
  // story, storey
  ['storey', 'story', '\\b(?:the|a|short|long|true|love|this|my|your|his|her|whole|full|same|bedtime|funny|sad|good|great|news|success|cover|ghost|another|tell (?:me|us|you) a|side of the)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:about|of (?:my|how|a|the|his|her|our)|is|was|short|that|goes|behind|begins|i|he|she|they|we|in|and|line|telling|from|with)\\b)(?<!\\b(?:the|this|another) storey (?:is|was|of (?:the|a)|in|and|with))'],
  ['story', 'storey', '\\b(?:multi-|multi )', '(?:car ?park|building|parking|house)\\b'],

  // --- beside the list in facts.js: others that are mixed up all the time ---
  ['loose', 'lose', "\\b(?:to|will|would|could|can|can't|cannot|might|may|don't|not|never|you|we|i|they|gonna|didn't|won't|you'll|i'll|we'll|they'll|if you|did)\\s+", `(?:${DET}|our|all|money|weight|time|track|customers|sight|hope|control|everything|out|against|more|and (?:then )?be|\\d+|sleep|interest|faith|touch|access|data|patience)\\b`],
  ['loosing', 'losing', '~', `(?:${DET}|our|all|money|weight|time|track|customers|sight|hope|control|everything|out|against|more|sleep|interest|faith|touch|access|data|patience|battle|streak|side|team|blood|hair)\\b`],
  ['lose', 'loose', '\\b(?:the|a|too|very|came|come|comes|is|are|was|cut|break|broke|on the|let|hang|some|got|get|so)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:ends?|change|screws?|cable|tooth|teeth|fit|fitting|wires?|leaf|and|on|from|in|around|clothing|clothes|connection|skin|cannon)\\b)(?<!\\b(?:let|get|so|is|was|are) lose (?:on|and|from|in))'],
  ['of', 'have', "\\b(?:could|should|would|must|might|couldn't|shouldn't|wouldn't)\\s+", '(?!course\\b)\\w+'],
  ['advise', 'advice', '\\b(?:some|any|your|good|the|of|for|legal|a piece of|my|his|her|this|that|great|bad|expert|helpful|their|medical|financial|professional|much|for the|no|bit of|word of)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:on|and|about|from|is|was|to (?:you|the|me|us|anyone)|for|would|that|you|i|as|or|regarding|in|please|given|to (?:all|everyone|anybody))\\b)'],
  ['advice', 'advise', '\\b(?:please|to|would|can you|could you|will|strongly|i|we|kindly|must|not|cannot|they|doctors)\\s+', '(?=\\s*(?:[.;:!?)]|$)|\\s+(?:you|me|us|him|her|them|if|on|when|that|against|how|whether|as|asap|what|the|your|everyone|anyone|people|of|to|by|clients?)\\b)(?<!\\b(?:to|and|i|we|they) advice (?:on|of|that|to|as|if|when|by))'],
  ['breath', 'breathe', "\\b(?:to|can't|couldn't|can|just|could|cannot|i|you|hardly|barely|don't|room to|not|let it|let me|help you)\\s+", '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:in|out|again|properly|through|deeply|normally|and|easily|easier|fresh|air|because|the air|under|when|at)\\b)'],
  ['breathe', 'breath', '\\b(?:a|deep|deep|take a|out of|my|your|hold your|short of|of|his|her|bad|catch (?:my|your|his|her)|last|fresh)\\s+', '(?:~|\\S)(?<!(?:my|your|his|her|of) breathe (?!in|again|and)\\w+)'],
  ['quite', 'quiet', '\\b(?:be|keep|stay|nice and|please be|very|so|too|peace and|kept|was very|really|stayed|a|keep it|remain)\\s+', '(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:place|room|neighbou?rhood|street|evening|night|corner|spot|area|and|during|while|when|about|voice|person|hotel|in|until|location|moment|day|weekend)\\b)(?<!\\b(?:a) quite (?:and|in|during|while|when|about|until))'],
  ['quiet', 'quite', '~', '(?:a (?:bit|few|lot|while|long|big|good|number|nice|challenge|different|large|small|surprise|the)|good|well|sure|often|some time|right|nice|easy|different|similar|important|interesting|possible|possibly|happy|frankly|honestly|simply|expensive|difficult|hard|likely|clear|clearly|useful|understand|the opposite|pleased|big|small|busy|high|low|new|cheap|literally|satisfied|helpful|rude|impressed)\\b(?<!\\b(?:a|the|very|so|nice|this|that|my|our|is a) quiet (?:good|right|nice|busy|small|new|happy|big))'],
  ['suppose', 'supposed', `\\b(?:${BE}|not|what am i|what are you|how am i|how are we)\\s+`, 'to\\b'],
  ['use', 'used', "\\b(?:i|we|he|she|they|it|there|you|that|who)\\s+", 'to (?:be|have|live|work|go|love|think|like|know|play|take|get|do|eat|come|say|hate|drive|smoke|sell)\\b(?<!\\b(?:did|didn\'t|to|can|could|will|would|should|not) (?:i|we|he|she|they|it|there|you|that|who) use.*)'],
  ['it\'s', 'its', '\\b(?:killed|dragged|takes|took|change|changes|changed|lost|keeps?|kept|opens|opened|raises?|raised|uses?|used|reached|launched|announced|celebrates?|improves?|improved|moved|expands?|expanded|due to|lose|closed|sold|shut)\\s+', "(?!(?:a|an|the|not|been|going|too|so|very|all|just|really|also|still|now|more|about|only|like|that|what|how|when|time|my|your|his|her|our|their|in|on|at|for|because|easy|hard|easier|harder|better|worse|i|we|you|he|she|it)\\b)[a-z]+"],
  ['lets', 'let\'s', '(?:^|[.,;:!?]\\s*|\\b(?:but|and|so|then|ok|okay|please|well|now)\\s+)', '(?:not|go|get|see|do|make|take|have|talk|try|meet|say|keep|start|just|hope|face|be|call|discuss|move|look|find|plan|schedule|set|wait|put|give|use|work|think|check|stay|leave|stop|continue|focus|eat|play|assume|catch|finish|pretend|celebrate|agree)\\b'],
  ['you', 'your', '\\b(?:for|got|of|on|about|hope|in|received|from|thanks for|read|appreciate|by|at)\\s+', '(?:message|e-?mail|reply|cooperation|feedback|day|request|attention|website|response|support|address|comments|patience|understanding|interest|phone number|kind (?:words|help|reply|offer|attention)|assistance|earliest convenience|house|office|behalf|desk|car)\\b'],
  ['form', 'from', '\\b(?:letters?|e?-?mails?|messages?|calls?|came|comes|coming|come|back|away|received|different|far|apart|got|get|heard|hear|hearing|home|starting|ranging|copy|aside|results|taken|separate|directly|range|you|one|some|many|all|most) ?\\s+', '(?:the|my|me|him|her|them|us|your|our|their|his|here|there|now on|scratch|home|work|what|where|you)\\b(?<!\\b(?:you|one|some|many|all|most|get|got|back) form (?!me\\b|him\\b|here\\b|you\\b|home\\b).*)'],
  ['fro', 'from', '(?<!\\b(?:and|an)\\s+)', '(?:the|my|me|him|her|them|us|your|our|their|his|here|there|a|this|that|now|what|\\d)'],
  ['do', 'due', '(?:\\b(?:unfortunately|delayed|late|cancel+ed|closed|mostly|partly|mainly|probably|largely|was|is|are|were)\\s*,?\\s+)', 'to (?:the|a|an|my|his|her|our|their|bad|weather|illness|high|low|lack|heavy)\\b'],
  ['due', 'do', "\\b(?:can you|could you|please|to|will|don't|i'll|we'll|did you|what can i)\\s+", '(?:it|this|that|the|some|something|for you)\\b'],
  ['planing', 'planning', '~', '(?:to|on|for|a|the|our|meeting|stage)\\b'],
  ['sale', 'sell', "\\b(?:to|will|can|cannot|can't|don't|i|we|they|you|not|could|should|would)\\s+", '(?:my|the|your|our|it|his|her|their|them|this|these|a|an|out|off)\\b(?<!\\bto sale (?:the|a|an))'],
  ['alot', 'a lot', '~', '(?:~|\\S)'],
  ['cant', "can't", "\\b(?:i|you|we|he|she|it|they|just|really|still|and|but|that|who|why|people|if|one)\\s+", '(?:~|\\S)'],
  ['wont', "won't", "\\b(?:i|you|we|he|she|it|they|just|really|still|and|but|that|who|why|probably|this|there|which|people|one|car|if)\\s+", '(?:~|\\S)(?<!\\b(?:as|is|was|were) .{1,12} wont to)'],
];

const flat = (s) => s.replace(/[‘’`´]/g, "'").toLowerCase();
const table = new Map();
for (const [wrong, right, before, after] of RULES) {
  const list = table.get(wrong) || [];
  // "(?<!...)" at the very end names whole phrases that are right as they stand. They are looked for around the word.
  const cut = after.search(/\(\?<!(?!.*\(\?<!)/), body = cut > 0 ? after.slice(0, cut) : after, not = cut > 0 ? after.slice(cut + 4, -1) : '';
  list.push({ right, before: before === '~' ? null : new RegExp(`(?:${before})$`), after: /^(?:~|\(\?:~\|\\S\))$/.test(body) ? null : new RegExp(body, 'y'), not: not ? new RegExp(not) : null });
  table.set(wrong, list);
}

/**
 * @param low the text as flat() gives it  @param from, to where the word stands
 * @returns the word that is meant, or ''
 */
function meant(low, from, to) {
  const list = table.get(low.slice(from, to));
  if (!list) return '';
  const start = Math.max(0, low.lastIndexOf('\n', from - 1) + 1, from - 160), before = low.slice(start, from);
  // These can be verbs after a modal ("we have to slow down", "it has to close").
  if (low.slice(from, to) === 'to' && /\b(?:have|has|had|got|get|getting) $/.test(before) && /^ (?:slow|close|fast|lower|heat|double|clean|dry)\b/.test(low.slice(to))) return '';
  let next = to;
  while (next < low.length && /[^\S\n]/.test(low[next])) next++;
  for (const { right, before: b, after: a, not } of list) {
    if (b && !b.test(before)) continue;
    if (a) {
      // A rule that ends the thought ("over there.") begins right after the word; one with a next word after the space.
      const fits = [to, next].some((at) => ((a.lastIndex = at), a.test(low)));
      if (!fits) continue;
    }
    if (not?.test(low.slice(Math.max(start, from - 60), to + 60))) continue;
    return right;
  }
  return '';
}

module.exports = { meant, flat, words: () => new Set(table.keys()), RULES };
