'use strict';
// People tell first how things are, and ask afterwards: "My flat is damp and the window lets the cold in. What do I do?"
// Judged sentence by sentence: what is asked decides, and the rest is how things are. Whatever needs the PC stays with those
// who can see it. In doubt it is a question for somebody who knows: he can still say that it takes the screen.
const { remembered } = require('../later');
const { LIST } = require('./verbs');
const { confides } = require('./talk');
const { serious } = require('./care');

// "3.5", "Dr. Who" and "a.m." are no ends.
const END = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|[ap]\.m|No))(?<=[.!?…;])["”’)]*\s+(?=\S)/;
/** "She has taken both, is that dangerous?": told and asked in one breath. */
const BREATH = /,\s+(?=(?:(?:and|so|but|bob),? )?(?:is (?:that|this|it)|what (?:do|can|should|must|would|could|now|else)|how (?:do|can|should|could) (?:i|we)|should (?:i|we)|do (?:i|we)|can (?:i|we)|any (?:ideas?|tips?|tricks?|advice|suggestions?)|why)\b)/i;
const LEADS = /^(?:if|when|whenever|while|as|since|before|after|until|unless|once|in case|who|what|which|where|how|is|are|do|does|should|can|could)\b/i;
const FILLER = /^(?:(?:hey|hi|hello|morning|good (?:morning|evening|afternoon)|ok|okay|so|um|uh|oh(?: dear)?|ah|and|but|well|right|now|quick|quickly|honestly|be honest|tell me honestly|seriously|please|bob|look(?! at\b)|listen)\b[\s,.!:]*)+/i;
const ASKED_OF_HIM = /^(?:(?:can|could|would|will) you (?:please |maybe |just )?(?=tell|explain|remind|help|give|name|recommend|suggest|advise|say|look at|describe|compare|define|translate|decide)|(?:do you (?:know|think)|any idea|i(?:'d like| want| need) to know|i(?:'m| am) (?:just )?(?:wondering|curious)|i wonder(?:ed)?|(?:my|our) \w+ (?:wants to know|asks|is asking|keeps asking)) (?=(?:what|how|why|which|whether|if|where|when|who)\b))/i;
/** "While that's cooking, how long …": a side remark before the question. */
const ASIDE = /^(?:while|as|since|now that|until) [^,?]{3,60}, (?=(?:who|what|when|where|why|how|which|is|are|do|does|can|should|would|will)\b)/i;
const bare = (s) => s.trim().replace(FILLER, '').replace(ASKED_OF_HIM, '').replace(ASIDE, '').trim();

const WH = /^(?:who|what|when|where|why|how|which|whose)(?:'s|'re)?\b/i;
const YESNO = /^(?:is|are|was|were|do|does|did|can|could|should|shall|must|would|will|has|have|am|isn't|aren't|doesn't|don't (?:i|we|you|they)|won't|wouldn't|shouldn't)\b/i;
const ASKS = /^(?:help\b(?! me (?:with|write|find|finish|fill|open|set|move|clean|sort|make)\b)|what now|any (?:\w+ )?(?:tips?|tricks?|ideas?|advice|thoughts?|suggestions?|recommendations?)|(?:good|bad|stupid|crazy|dumb) idea|ideas|thoughts|explain|(?:just )?(?:decide|pick (?:one|for me)|choose(?: one| for me)?)|convince me|advise me|(?:go on, |come on, )?tell (?:me|us|her|him|them)\b|i (?:still )?(?:don't|do not|can't|cannot) (?:get|understand|follow|decide|know (?:what|how|whether|if|which|where))|i(?:'m| am) (?:torn|stuck|not sure|unsure)\b|i(?:'d| would)? (?:need|want|like|could use|am looking for) (?:something|anything|an idea|ideas|some (?:advice|ideas|help)|a (?:\w+ )?(?:present|gift|idea|tip|name|excuse))|remind me(?: again)? (?:how|why|what|when|who|where)\b)/i;
/** "Just decide" and "don't give me pros and cons" are about the answer. */
const ABOUT_ANSWER = /^(?:just |please |but |and |so |now |go on,? |come on,? )*(?:decide|pick|choose|be (?:honest|quick|brief|kind|nice)|don't (?:give|tell|say|be|lecture|sugar)|no (?:lists?|lectures?|jokes?|pros|flowers|meat|nuts)|keep it|make it (?:short|quick|simple)|in (?:one|two|a) |say it|tell|explain|admit it|convince|advise)\b/i;
/** "Blue tie or green tie", said like that. */
const CHOICE = /^(?:an? |the |my |new )?(?:[\p{L}\d'-]+ ){0,4}?[\p{L}\d'-]+,? or (?:an? |the |my |rather )?(?:[\p{L}\d'-]+ ?){1,8}\??$/iu;
/** "It is smaller than one, right?" */
const TAGGED = /,? (?:right|correct|isn't it|aren't they|doesn't it|don't they|no|true|yes)\?$/i;
/** They hold something to be so and want to hear it. */
const CLAIMS = /^(?:obviously|surely|definitely|everybody knows(?: that)?|that's (?:a fact|obvious)|no doubt|trust me|change my mind|prove me wrong)[.!]*$/i;
const BROKEN = /^(?:how|what) (?:i|we) \w+/i; // "how I say polite to my boss": not their first language

/** Words of the PC that nothing else is called. */
const PC = new RegExp(`\\b(?:${[
  'screens?|displays?|desktop|taskbar|wallpapers?|clipboard|cursor|laptops?|computers?|pcs?|chromebook|macbook|printers?|scanner|webcam|usb|router|modem|wi-?fi|bluetooth|vpn|hard drive',
  'files?|folders?|spreadsheets?|worksheets?|macros?|slideshows?|powerpoints?|pdfs?|web ?pages?|web ?sites?|urls?|attachments?|screenshots?|downloads?|uploads?|downloaded|uploaded|page numbers?',
  'e-?mails?|e-?mailed|mails?|inbox|reminders?|playlists?|notifications?|passwords?|passcodes?|browsers?|plug-?ins?|software|widgets?|apps?|repo|malware|dark mode|pivot tables?',
  'excel|powerpoint|outlook|gmail|onedrive|dropbox|notepad|photoshop|illustrator|after effects|blender|figma|canva|discord|spotify|youtube|netflix|vs ?code|whatsapp|slack|chrome|firefox|onenote|fl studio|audacity|capcut|microsoft|google|windows 1[01]|tiktok|instagram|facebook|linkedin|roblox|minecraft|obs',
  'tabs|pop-?ups?|internet|(?<!social )network|(?<!car |van |bike |remote |watch )battery|(?:un)?muted?|hard disk|(?:my|the) disk','(?:in|ms) word|word (?:doc\\w*|file)|(?:user|admin|google|microsoft) account|double-?click|click(?:ed|ing)?|scroll(?:ing)?|(?:un)?install(?:ed|ing)?|log(?:ged|ging)? (?:in|out|on)|sign(?:ed|ing)? (?:in|out)|restart|reboot|error(?: message| code)?|on (?:the |my )?(?:screen|pc)',
].join('|')})\\b`, 'i');
/** What they may be writing or looking at just now, when the question itself is about it. */
const THEIR_WORK = /\b(?:my|the|our|this) (?:\w+ )?(?:documents?|letter|essay|report|paper|presentation|table|chart|notes?|draft|cv|resume|cover letter|homework|assignment|list|schedule|agenda|appointments?|meetings?|calendar|timers?|alarms?|tasks?|heading|paragraph|sentence|formula|slides?|sheets?|cells?|rows?|columns?|tabs?|messages?|chats?)\b/i;
/** Words with a life outside the PC as well: a window, a song, a mouse. They count when something of a program is said with them. */
const TWOFOLD = /\b(?:windows?|tabs?|mouse|mice|keyboard|microphone|mic|headset|speakers?|songs?|tracks?|photos?|pictures?|images?|videos?|films?|games?|notes?|texts?|slides?|pages?|links?|networks?|internet|batter(?:y|ies)|drivers?|storage|disk|virus(?:es)?|volume|settings?|programs?|tables?|documents?|steam|edge|teams|zoom|order|menus?|buttons?|icons?|account)\b/i;
const IN_A_PROGRAM = /\b(?:load(?:s|ing|ed)?|updat\w+|froze(?:n)?|freez\w+|lag\w*|flicker\w*|press\w*|highlight\w*|insert\w*|export\w*|import\w*|minimi[sz]\w*|maximi[sz]\w*|resiz\w*|drag\w*|typing|type|unmute\w*|mute\w*|not working|(?:isn't|doesn't|don't|won't|aren't) (?:work|open|respond|load|connect|show|close|move|start)\w*|connect\w*|pair(?:ed|ing)?|crash\w*|respond\w*|stuck|blank|blurry|detect\w*|recogni[sz]\w*|sync\w*|delet\w+|disappear\w*|gone|transfer\w*|format\w*|plug(?:ged)? in|disconnect\w*|keeps? (?:stopping|skipping|jumping|pausing)|backup|back up|unsaved|dropping|cuts out)\b/i;

/** It stands for something in front of them. */
const SHOWN = /\b(?:this|these|those)\b(?! (?:weekend|week|month|year|summer|winter|spring|autumn|fall|morning|afternoon|evening|time|season|christmas|term|age|city|town|kind|sort|late|days|guy|girl|woman|man|person|people|boy|kid|feeling|problem|job|house|flat)\b)|(?<!\b(?:live|living|stay|staying|move|moving|around|near|from|over|work|working|out|get|been|born) )\bhere\b(?! (?:with|for) )/i;
const LEANS = /\b(?:it|its|them|they|that|this|she|he|her|him)\b/i;
/** Read, not known: "does it sound too harsh", "it says I've got viruses". */
const READS = /\b(?:mistakes?|typos?|errors?|misspel\w+|missing|wrong)\b[^.?!]{0,20}\bin (?:there|it|this|that)\b(?! (?:for|when|if)\b)|\b(?:does|do|did|is) (?:it|this|that) (?:sound|look|read|say|mean)\b|^(?:(?:oh|hm+|what|dear)[ ,]+)*(?:it|this|there|here) (?:says|said|stands|asks|wants me|shows|popped|just)\b|\bwhat (?:does|do) (?:it|this|that|these|they) (?:say|mean)\b|\bi'm (?:looking at|writing|reading|typing)\b|\bin front of me\b/i;
const EMPTY = /^(?:it|that|this|they|them|he|she|there|here|what|who|i|you|we|am|is|are|was|be|the|a|an|and|or|so|to|of|in|on|for|no|yes|not|ok|okay|hm+|just|really|very|too|all|please|thanks?|now|again|still|don't|can't|i'm|it's|that's|one|do|does|did|can|get|got)$/i;
const wordsOf = (s) => (s.toLowerCase().match(/[\p{L}\d][\p{L}\d'-]*/gu) || []).filter((w) => w.length > 2 && !EMPTY.test(w));
/** Whether there is something in it that "it" and "she" can stand for. */
const names = (s) => wordsOf(s).length >= 2;

/** Their own things, which nobody knows who cannot look: their mail, their day, what they did. */
const THEIRS = /^(?:when|what|where|who|which)(?:'s| is| are| was|'re) (?:my|our)\b(?! (?:best|chances?|options?|rights?|problem|mistake)\b)|\b(?:do|did) (?:i|we) have\b(?! to\b)|\bhave (?:i|we) got\b|\b(?:did|has|have) (?:\S+ ){1,3}(?:repl(?:y|ied)|answer(?:ed)?|writ(?:e|ten)|respond(?:ed)?|sen[dt]|call(?:ed)?|text(?:ed)?)\b|\bwhat's on\b|\banything (?:on|planned)\b|\bam i (?:free|busy|online|connected)\b|\b(?:did|have) i (?:just|already|ever)\b|\bwhere (?:was i|i (?:was|left off|put|saved))\b|\bremind me (?:what|when|who|where)\b.*\b(?:i|my|we|our|you|it|that)\b|\b(?:what|how) (?:did|have|were|are) (?:you|i|we) (?:say|said|do|done|find|found|doing(?! wrong\b)|call)\b|\bshow me\b|\bread (?:it|that|this|them|to me|aloud|out)\b|\bdo you (?:see|have|remember)\b/i;
/** Where and when and who it was: nobody can say that about their own things who cannot look. */
const FINDS = /^(?:when|where|who)(?:'s| is| was| are| were|'re) (?:it|they|that|this|he|she)\b(?! (?:best|better|good|ok|okay|safe|allowed|too|right)\b)|^(?:did|have|has) i (?:save|send|sent|close|delete|reply|lock|turn|attach|submit|pay|copy)\w*\b/i;
/** They want it judged, and it is a piece of work that they have here. */
const JUDGED = /\b(?:think of (?:it|them|that|this)|(?:is|are|does) (?:it|they|that) (?:any )?(?:good|okay|ok|fine|finished|ready|look|sound|read)|mistakes|typos)\b/i;
/** With nobody named before, these are somebody in a mail or on the screen. */
const WHO = /^(?:\w+ (?:does|did|is|was|has|will|would|should)|\w+'s|is|does|did|has|was|will) (?:he|she|they)\b/i;

// --- orders ------------------------------------------------------------------------------------
const TALK = 'tell|explain|say|decide|pick|choose|suggest|recommend|help|advise|compare|describe|define|translate|give|keep|let|leave|name|admit|convince|look at (?:it|this|that) (?:from|through)|think|imagine|work out|figure out|be|stop';
const DEED = new RegExp(`^(?:(?:please|just|also|then|and|go|quickly|maybe)[ ,]+)*(?!(?:${TALK}|do (?:i|we|you|they|people|my|the))\\b)(?:${LIST.join('|')}|remind|put|write|type|google|dictate|bookmark)\\b(?= )(?! (?:is|are|was|were|has|have|had|one|two|three|says?|said|keeps?|makes?|gets?|comes?|goes|went|will|would|won't|can|can't|could|should|does|doesn't|and|or|needs?|wants?|costs?|from my|at my)\\b)`, 'i');
const ASKS_DEED = new RegExp(`(?<!\\b(?:what|which|who|how|where)\\b.{0,40})\\b(?:can|could|would|will) you (?:please |maybe |just |quickly )*(?!(?:${TALK})\\b)(?:${LIST.join('|')}|remind|put|write)\\b`, 'i');
const AND_DEED = /(?:,|\b(?:and|then))\s+(?:also |then |please )?(?:open|close|send|print|e-?mail|text|play|remind|set|save|book|order|put|write|draft|add|delete|move|copy|search for|look up|start|stop|turn|call|show|make|create|download|share|post|reply) (?:me|it|them|him|her|us|the|an?|my|our|this|that|all|up|[A-Z]\w+)\b/;
/** "Put yourself in her shoes", "make a guess". */
const IN_WORDS = /^(?:put yourself|make (?:a guess|sense|it (?:short|quick|simple))|take (?:a guess|her side|his side|your time)|give me\b(?! (?:the|my) )|call it|check (?:my|the) (?:maths?|reasoning|logic))\b/i;
const TO_REMIND = /^(?:(?:and|then) )*(?:tell me|let me know|give me a (?:shout|call|sign)|shout|ping me) when(?: (?:it|they)(?:'s| is|'re| are) (?:done|ready|over|up|time))?\W*$|\bremind (?:me|us) (?:to|that|about|of|at|in|on|tomorrow|tonight|every|when)\b/i;
// "What we just did with the orders, do that every morning"
const BACK_DEED = /,\s*(?:(?:and|then|please|just|can you|could you) )*(?:do|make|repeat|run|keep|use|try|fix|change|undo) (?:that|it|this|them|those|the same)\b(?![^?]*\?)/i;
const orders = remembered((s) => BACK_DEED.test(s) || TO_REMIND.test(s) || (DEED.test(s) && !IN_WORDS.test(s)) || ASKS_DEED.test(s) || AND_DEED.test(s));

const ends = (s) => /\?["”’)]*$/.test(s);
const WHEN = /^when(?:ever)? (?:i|we|you|he|she|it|they|the|my|our|this|that)\b/i; // "when I get home, …" is no question
const asked = (s) => ends(s) || (WH.test(s) && !WHEN.test(s)) || YESNO.test(s) || ASKS.test(s);

/** @returns { asks: what is asked, tells: how things are }, each sentence bare and without the word that led to it, or null */
function sentences(text) {
  const t = String(text || '').trim().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
  if (t.length < 8 || t.length > 900) return null;
  const all = t.split(END).flatMap((s) => (LEADS.test(s.trim().replace(FILLER, '')) ? [s] : s.split(BREATH))).map(bare).filter(Boolean);
  const out = { asks: [], tells: [], all: [] };
  for (const s of all) {
    // "Quick, blue tie or green tie, suit's grey": the choice is a piece of it.
    const piece = !asked(s) && !orders(s) ? !LEADS.test(s) && s.split(/,\s*/).find((p) => CHOICE.test(p) && !LEANS.test(p) && !orders(p)) : '';
    const is = asked(s) || !!piece;
    out.all.push({ s, asks: is });
    (is ? out.asks : out.tells).push(s);
  }
  return out;
}

/** Whether something in it is for the PC: this one sentence that asks, after what was said before it. */
function needsPc(s, before) {
  const known = names(before) && !READS.test(before);
  if (PC.test(s) || THEIRS.test(s) || READS.test(s) || THEIR_WORK.test(s)) return true;
  if (FINDS.test(s) || (TWOFOLD.test(s) && IN_A_PROGRAM.test(s))) return true;
  if (JUDGED.test(s) && (THEIR_WORK.test(before) || TWOFOLD.test(before))) return true;
  if (WHO.test(s) && !known) return true;
  if (SHOWN.test(s) && !(known && /\b(?:this|here)\b(?! [a-z]+(?:ed|one)?\b(?<!this (?:normal|bad|stupid|okay|ok|safe|right|wrong|serious|dangerous|legal|possible|about|too|so|even|any|a|going|really|worth|from|with)))/i.test(s) && !/\b(?:these|those)\b/i.test(s))) return true;
  // "It" needs something to stand for, before it or in the same sentence.
  const lead = s.replace(/\b(?:is|was|would|will|does|did|be|makes?|if|when|worth) it\b|\b(?:about|deal with|get over|make) it\b/gi, ' ');
  if (!known && /\b(?:it|them|that)\b/i.test(lead) && !names(lead.split(/\b(?:it|them|that)\b/i)[0]) && !/\bthat (?:i|he|she|it|they|we|you|the|my|our|his|her|their)\b/i.test(s)) return true;
  return false;
}

/** Things that are told and can only be seen: "I've got a red page here", "this one says 8 GB". */
const SEEN = (s) => PC.test(s) || READS.test(s) || /^(?:this|these|here)\b(?! (?:morning|week|weekend|year|month|afternoon|evening|guy|girl|woman|man|is (?:killing|driving|so|too|all|getting)))/i.test(s) || /\bthis (?:one|thing)\b|\bon the (?:left|right|top|bottom)\b[.!]?$|^look at\b|\b(?:sent|wrote|written|texted|messaged|forwarded|e-?mailed)(?: to)? (?:me|us)(?: (?:something|back|again|a \w+|an \w+|today|just now|yesterday))*[.!]*$/i.test(s) || (TWOFOLD.test(s) && IN_A_PROGRAM.test(s));

/**
 * Whether a sentence or several ask for what somebody knows, with nothing in them that takes the PC.
 * With one sentence alone only what is plainly of this kind: the rest is told by quick.js, which has looked at it longer.
 */
function told(text) {
  return judged(text) === 'known';
}
/** @returns 'known' when somebody who knows things can answer it, 'pc' when several sentences together are for the PC, or '' for one that is not plain by itself */
function judged(text) {
  const x = sentences(text);
  if (!x) return '';
  // Nothing is asked. What has just happened to them still wants a word, and no screen.
  if (!x.asks.length) return x.tells.some((s) => serious(s) || (x.tells.length > 1 && confides(s))) && !x.tells.some((s) => orders(s) || SEEN(s)) ? 'known' : x.tells.length > 1 && CLAIMS.test(x.tells.at(-1)) && !x.tells.some((s) => orders(s) || SEEN(s)) ? 'known' : '';
  const several = x.all.length > 1, pc = several ? 'pc' : '';
  if (x.all.some(({ s }) => orders(s) && !ABOUT_ANSWER.test(s) && !/^remind me(?: again)? (?:how|why|what|when|who|where)\b/i.test(s))) return pc;
  let before = '';
  for (const { s, asks } of x.all) {
    if (asks ? needsPc(s, before) : SEEN(s)) return pc;
    before += ` ${s}`;
  }
  const [only] = x.asks;
  return several || single(only, text) ? 'known' : '';
}
/** One sentence that asks, in a form that quick.js does not know. */
function single(only, text) {
  const said = String(text).trim().replace(/[‘’]/g, "'").replace(FILLER, '');
  return /^i(?:'d| would)? (?:need|want|like|could use|am looking for) (?:something|an idea|ideas|a (?:\w+ )?(?:present|gift|idea|tip|name|excuse))\b.*\b(?:for|to|that)\b/i.test(only) || (ASIDE.test(said) && names(only)) || (ends(only) || CHOICE.test(only) || /^quick\b/i.test(text)) && (CHOICE.test(only) || TAGGED.test(only)) || /^remind me(?: again)? (?:how|why|what)\b/i.test(only) || BROKEN.test(only)
    || only.split(/,\s*/).some((p) => CHOICE.test(p) && !LEANS.test(p) && !WH.test(p) && !YESNO.test(p) && names(p));
}

/** What people say to an answer they doubt, have not understood, or that forgot something. */
const REPLY = /^(?:(?:hm+|oh|well|ok|okay|sorry|yeah|yes)[\s,.!]+)*(?:no+|nah|nope|but|still|really|wait|nonsense|rubbish|wrong|that's (?:not|wrong|rubbish|nonsense|silly|stupid|impossible|too|what|because|no)|that (?:can't|makes no|doesn't)|i (?:don't|do not|still|thought|can't|cannot|disagree|doubt)|not (?:really|sure|for|with)|it (?:can't|doesn't|does|is)|(?:she|he|they|we)(?:'s|'ve|'re| has| have| is| are| already| can't| don't| doesn't| hates?)?|and (?:if|what|no)|without|only|something|nothing|anything|maybe|what if|then|you (?:just )?(?:said|told))\b/i;
/** Whether it is said to the answer that was given just now, and needs nothing but another word. */
function replies(text) {
  const x = sentences(text);
  return !!x && !!x.all.length && REPLY.test(String(text).trim().replace(/[‘’]/g, "'")) && !x.all.some(({ s }) => (orders(s) && !ABOUT_ANSWER.test(s)) || PC.test(s) || READS.test(s) || THEIRS.test(s) || (TWOFOLD.test(s) && IN_A_PROGRAM.test(s)));
}

/** The sentences that ask, for whoever wants to know which shape the answer should have. */
const asksOf = (text) => sentences(text)?.asks || [];

module.exports = { told, orders, judged, replies, asksOf, sentences };
