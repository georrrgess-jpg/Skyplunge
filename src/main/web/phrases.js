'use strict';
// What people say about the background browser, as far as the words alone make it plain.

const HEY = '(?:(?:ok(?:ay)?|hey|and|so|now|alright|bob|please|can you|could you|would you)[, ]+)*';
const QUIETLY = "in (?:the background|(?:your|a) (?:own|background) browser|the background browser)|without (?:taking|using|touching|moving) (?:the|my) (?:mouse|screen)";
const WORKING = "while i(?: keep| carry on| go on|'m| am)? ?(?:work(?:ing)?|writ(?:e|ing)|typ(?:e|ing)|busy)(?: on (?:this|that|it|something else))?";
const FIRST = new RegExp(`^${HEY}(?:(${QUIETLY})[, ]+|(${WORKING})[, ]+|while i(?:'m| am| have)? [^,]{2,40},\\s*)${HEY}(.+)$`, 'i');
const LAST = new RegExp(`^${HEY}(.+?),? (?:(${QUIETLY})|(${WORKING}))(?: please)?$`, 'i');
const WEB = /^(?:find(?! out)|search|look (?:up|for|on|at|through)|compare|check|get me|see (?:if|whether|what|how)|track|shop for|price|browse|go (?:to|through|on)|fill (?:in|out)|collect|gather|list|make (?:me )?a (?:list|table|comparison)|book|reserve|order|buy)\b/i;
// Knowledge rather than looking around on sites: one question to the model with its web search is quicker.
const KNOWING = /^(?:research|find out|look into|what|who|when|where|which|how|is there|are there)\b/i;
// Their own things, or something that was said or shown before. The model can tell what is meant.
const THEIRS = /\b(?:this|that|these|those|it|them|here|there|screen|tabs?|windows?|files?|folders?|documents?|docs?|spreadsheet|inbox|clipboard|my|our|downloads?|desktop|(?:e-?)?mails?|messages?|calendar|him|her|his|same|again)\b/i;
const FOR_SOMEONE = /\bfor (?:my|our) (?:dad|mom|mum|father|mother|parents|wife|husband|partner|girlfriend|boyfriend|son|daughter|kids?|sister|brother|friend|grandma|grandpa|boss|team|dog|cat)\b/gi;
const RELATIVE = /\bthat (?=(?:is|are|has|have|costs?|can|fits?|works?|does|do|opens?|comes?|ships?|delivers?|serves?|allows?|takes?)\b)/gi;

// "Find the photo with the red car in the background", "check if anything is downloading in the background": there it is no way of working.
const PICTURED = /\b(?:photos?|pictures?|images?|pics?|videos?|films?|scenes?|man|woman|person|people|guys?|girl|boy|someone|somebody|actors?|music|songs?|sounds?|noise)\b/i;
const ON_THIS_PC = /^(?:check|see|look)\b.*\b(?:downloading|running|installed|installing|syncing|battery|cpu|ram|process(?:es)?|disk|storage|updates?|virus|wi-?fi|printer|computer|pc|laptop)\b/i;

const SHOW_BROWSER = new RegExp(`^${HEY}(?:(?:show|let) me (?:see )?|open |bring up )(?:the|your)(?: background)? browser(?: window)?$`, 'i');
const SHOW_PAGE = new RegExp(`^${HEY}(?:show(?: me)?|open|let me see) (?:the|your) (?:(?:web |background |browser )?(?:results?|findings)|table|list)(?: from the (?:web|background))?$|^${HEY}(?:show me|let me see) what you(?:'ve| have)? found$`, 'i');
const SHOW_IT = new RegExp(`^${HEY}(?:show me|show it(?: to me)?|show them(?: to me)?|let me see(?: it| them)?|let's see(?: it| them)?|yes,? show me)$`, 'i');
const HIDE = new RegExp(`^${HEY}(?:(?:hide|put away) (?:the|your)(?: background)? browser|close (?:your|the background|your background) browser)(?: window)?$`, 'i');
const GO_ON = new RegExp(`^${HEY}(?:(?:i(?:'m| am| have|'ve) )?(?:all )?(?:done|finished|ready|signed in|logged in|in)|carry on|go on|continue|go ahead|all set|that's (?:it|done)|i did it)(?: now| with (?:it|that))?$`, 'i');

const plain = (text) => text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob)$/i, '').trim();
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** "While I work, find me a used road bike under 600" to the job in it, or null. */
function jobIn(text) {
  const t = plain(text), first = FIRST.exec(t), last = !first && LAST.exec(t);
  const job = first?.[3] || last?.[1];
  if (!job || THEIRS.test(job.replace(RELATIVE, '').replace(FOR_SOMEONE, '')) || job.split(/\s+/).length < 3) return null;
  if (last && (PICTURED.test(job) || / to \w+(?: to)?$/i.test(job))) return null; // "find some music to play while I work"
  if (ON_THIS_PC.test(job)) return null;
  const quietly = first?.[1] || last?.[2];
  return WEB.test(job) || (!quietly && KNOWING.test(job)) ? capital(job) : null;
}

/** @returns { act: 'start', text } or { act: 'browser' | 'page' | 'it' | 'hide' | 'on' }, or null */
function read(text) {
  const t = plain(text);
  const act = SHOW_BROWSER.test(t) ? 'browser' : SHOW_PAGE.test(t) ? 'page' : SHOW_IT.test(t) ? 'it' : HIDE.test(t) ? 'hide' : GO_ON.test(t) ? 'on' : '';
  if (act) return { act, said: t };
  const job = jobIn(text);
  return job && { act: 'start', text: job };
}

module.exports = { read, jobIn };
