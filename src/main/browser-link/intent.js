'use strict';
// What a sentence about the browser link asks for. All of it is worked out here on the PC.
const choices = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' };
const which = (exe) => ({ chrome: 'chrome', msedge: 'edge', firefox: 'firefox' })[String(exe || '').toLowerCase().replace(/\.exe$/, '')];
// A pause before "all twelve pages" often comes back from speech as
// a sentence break. Only accept a complete count clause, never another job.
// Keep the same ceiling as jobs-tables.collect, including spoken numbers.
const counts = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
function pageCount(words) {
  if (!words) return 12;
  const name = words.toLowerCase().replace(/-/g, ' ');
  if (/^\d{1,2}$/.test(name)) return Number(name);
  if (name === 'thirty') return 30;
  if (name.startsWith('twenty ')) {
    const ones = counts.indexOf(name.slice(7));
    return ones > 0 && ones < 10 ? 20 + ones : 0;
  }
  return counts.indexOf(name);
}
// Connecting: "install your browser extension", "add yourself to Edge", "hook up my browser", "why isn't the link
// working?". Many ways to say few things, so the sentence is put together from its parts.
const others = { brave: 'Brave', vivaldi: 'Vivaldi', opera: 'Opera', arc: 'Arc', safari: 'Safari', chromium: 'Chromium' };
const NAMED = `(?:google |microsoft |ms |mozilla )?(${[...Object.keys(choices), ...Object.keys(others)].join('|')})(?: browser)?`;
const SOME = `(?:(?:my |the |this |your )?(?:${NAMED}|(?:web |internet )?browser))`;
const KIND = '(?:extension|add-?on|plug-?in)';
const PIECE = `(?:(?:(?:your|the|my|bob['’]?s) )?(?:${NAMED} )?(?:web )?browser (?:link|connection|companion|integration|${KIND})|` + // "this extension" is one that they are looking at
  `(?:your|bob['’]?s|the bob|bob)(?: (?:own|little|new))? (?:${NAMED} )?${KIND}(?: link)?|(?:the |my )?${NAMED} ${KIND}|(?:the )?bob for browser)`;
const PLACE = `(?: (?:for|in|on|to|into|inside|with|from|of) ${SOME})?`;
const one = (text) => new RegExp(`^${text}$`, 'i');
const SETUP = [
  `(?:re-?)?(?:install|set ?up|add|get|load|connect|link|pair|activate|enable|turn on|hook up|put|start|finish(?: setting up| installing| connecting)?|go on with|reload) (?:me )?${PIECE}(?: (?:up|in|on|again|back|working|going|running|connected|installed|set up|to (?:you|bob|yourself)))?${PLACE}`,
  `(?:get|make) ${PIECE} (?:to )?(?:work|working|going|running|connected|installed|set up|ready)(?: again)?${PLACE}`,
  `(?:re-?)?(?:connect|link|hook|pair|attach|plug)(?: up)?(?: (?:yourself|you|bob))?(?: up)?(?: (?:to|with|into|in))? ${SOME}(?: up)?(?: (?:again|to (?:you|bob|yourself)|with (?:you|bob|yourself)|to each other))?`,
  `(?:add|install|put|set|get|load|build|plug|hook|connect)(?: up)? (?:yourself|bob)(?: up)? (?:to|in|into|on|onto|for|inside|with) ${SOME}`,
  `(?:set|hook) up (?:my |the )?(?:web )?browser(?: (?:for|with|to) (?:you|bob|yourself))?`,
  `set up ${SOME} (?:for|with|to work with) (?:you|bob|yourself)`,
  `(?:connect|link|set up|install) (?:the )?${KIND}${PLACE}`,
  `(?:i )?(?:want|need|would like|['’]?d like) (?:to (?:have|get|use) )?${PIECE}${PLACE}`,
  `(?:i )?(?:want|would like|['’]?d like) (?:to (?:have|get) )?you (?:to be )?(?:in|inside|connected to|linked to|linked with) ${SOME}`,
  `(?:have|get|use) ${PIECE}${PLACE}`,
].map(one);
const LINKED = `(?:${PIECE}|(?:the )?link (?:to|with) ${SOME}|(?:the )?connection (?:to|with) ${SOME})`;
const CHECK = [
  `(?:why|how come) (?:isn['’]?t|is|doesn['’]?t|does|won['’]?t|will|can['’]?t|did|has|hasn['’]?t) ${LINKED}${PLACE}(?: not)? (?:work|working|connect|connecting|connected|linked|linking|offline|down|broken|stop(?:ped)? working|loading|loaded|disconnect(?:ed|ing)?|running)(?: (?:to|with|in|on) ${SOME})?(?: (?:any ?more|now|again|right now))?`,
  `(?:why|how come) (?:aren['’]?t|are|can['’]?t|won['’]?t) you (?:not )?(?:connected|linked|connect|link|get into|see into)(?: (?:to|with|in))? ${SOME}(?: (?:any ?more|now))?`,
  `(?:why|how come) can['’]?t you see (?:my|the) (?:browser )?tabs`,
  `(?:is|are) ${LINKED}${PLACE} (?:working|connected|linked|ok|okay|on|running|up|installed|there|ready)(?: (?:in|to|with) ${SOME})?`,
  `are you (?:connected|linked|hooked up)(?: (?:to|with|into|in))? ${SOME}`,
  `is ${SOME} (?:connected|linked)(?: (?:to|with) (?:you|bob))?`,
  `(?:check|test|fix|repair|mend|diagnose|troubleshoot|look at|sort out)(?: on)? ${LINKED}${PLACE}`,
  `(?:something is|something['’]s|what['’]?s|what is) wrong with ${LINKED}${PLACE}`,
  `${LINKED}${PLACE} (?:isn['’]?t|is not|doesn['’]?t|does not|has|won['’]?t|will not|is|keeps|stopped)(?: (?:not|always|just))? (?:work|working|connect|connecting|connected|stop(?:ped)? working|offline|down|broken|disconnect(?:ed|ing))(?: (?:any ?more|again|right now))?`,
].map(one);
const OWN = `(?:(?:your|bob['’]?s|the bob) (?:${NAMED} )?(?:(?:web )?browser )?(?:extension|add-?on|plug-?in|link|connection)|(?:the |my )?(?:${NAMED} )?browser (?:link|connection)|bob for browser)`;
const REMOVE = [ // "the Chrome extension" alone may be somebody else's
  `(?:remove|uninstall|delete|disconnect|unlink|take (?:out|away)|get rid of|undo|switch off|turn off) ${OWN}${PLACE}`,
  `(?:disconnect|unlink|unhook)(?: (?:yourself|bob))?(?: from)? ${SOME}`,
  `(?:remove|uninstall|take|get)(?: rid of)? (?:yourself|bob)(?: out)? (?:from|of|out of) ${SOME}`,
].map(one);
const LEAD = /^(?:(?:ok(?:ay)?|so|now|well|um|uh|and|then|right|alright)[, ]+)*(?:(?:can|could|would|will) (?:you|i|we) |how (?:do|can|would|should) (?:i|you|we) |how to |i (?:want|would like|['’]?d like) (?:you )?to |i['’]d like (?:you )?to |let['’]?s |help me (?:to )?|show me how to |please |just |try to |go and |go ahead and )*/i;
const TAIL = /(?:,? (?:please|now|for me|on this (?:pc|computer)|right now|again please|then))+$/i;

function connecting(s) {
  const text = s.replace(LEAD, '').replace(TAIL, '');
  const find = (list) => {
    for (const re of list) {
      const m = re.exec(text);
      if (m) return { name: m.slice(1).find((v) => v)?.toLowerCase() };
    }
  };
  for (const [op, list] of [['remove', REMOVE], ['check', CHECK], ['setup', SETUP]]) {
    const hit = find(list);
    // "Install Chrome" and "get the Firefox browser" are about the program itself.
    if (hit) return { op, ...(others[hit.name] ? { other: others[hit.name] } : { browser: hit.name }) };
  }
}

/** What answers the one question before setting up, or changes hands in the middle of it. */
function choice(words) {
  if (/^(?:(?:hey )?bob[,! ]+)?(?:not (?:right )?now|no(?:,? thanks|,? thank you)?|nope)(?:[, ]+(?:please|bob))?[.!]*$/i.test(words.trim())) return 'later';
  const s = words.trim().replace(/^(?:hey )?bob[,! ]+/i, '').replace(/^(?:(?:ok(?:ay)?|yes|yeah|yep|sure|no|um|uh|please|actually|you|just)[,! ]+)+(?=\w)/i, '').replace(/(?:,? (?:please|then|now|bob))*[.?!]*$/i, '');
  if (/^(?:(?:you )?do (?:it|that|this|everything|all of it|the rest)(?: all)?(?: for me| yourself)?|for me|go ahead|go for it|do it|yes|yeah|yep|sure|ok(?:ay)?|set it up(?: for me)?|take care of it|handle it)$/i.test(s)) return 'do';
  if (/^(?:guide me(?: through(?: it| this)?)?|(?:just )?show me(?: how)?|walk me through(?: it| this)?|i['’]?ll do it(?: myself)?|let me do it(?: myself)?|step by step|help me do it(?: myself)?|teach me)$/i.test(s) || /^(?:no,? )?i['’]?ll do it(?: myself)?$/i.test(words.trim())) return 'guide';
  if (/^(?:later|maybe later|never ?mind|cancel|forget it|don['’]?t|leave it|another time)$/i.test(s)) return 'later';
}

function intent(words) {
  const s = words.trim().replace(/^(?:(?:hey )?bob[,! ]+)?(?:(?:can|could|would) you )?(?:please )?/i, '').replace(/(?:,? please)?[.?!]*$/i, '');
  let m;
  if (/^(?:stop|cancel|end) (?:the )?(?:browser link|tab (?:work|job)|working (?:in|on) (?:these |my |this |the )?(?:browser )?tabs?)$/i.test(s)) return { op: 'stop' };
  if ((m = /^(?:open|show(?: me)?|bring up|go to) (?:(?:the|my|bob['’]s?|your) )?(?:(chrome|edge|firefox) )?(?:browser(?: link)?|(?:browser )?(?:extension|add-on))(?: (?:page|settings))?(?: (?:for|in|on|to) (chrome|edge|firefox))?$/i.exec(s)) &&
      !/^(?:open|show(?: me)?|bring up|go to) (?:my |the |your )?(?:(?:chrome|edge|firefox) )?browser$/i.test(s)) {
    return { op: 'open', browser: (m[1] || m[2])?.toLowerCase() };
  }
  const link = connecting(s);
  if (link) return link;
  if (/^(?:sum up|summari[sz]e|give me a summary of) (?:(?:all|of|my|the|these|open|browser) )*tabs(?: i have open)?$/i.test(s)) return { op: 'summary' };
  if ((m = /^(?:find|locate|show me) (?:the |my |an? )?(?:open )?tab (?:with|containing|about|that has) (?:the |my |an? )?(.{1,120})$/i.exec(s))) return { op: 'find', query: m[1] };
  if ((m = /^(?:copy|export|put|save) (?:this|that|the) (?:web )?table (?:to|in|into) (?:an? )?(?:excel(?: (?:file|workbook|sheet))?|spreadsheet)(?:[,.]?\s+(?:(all|the first|first) )?(?:(\d{1,2}|[a-z]+(?:[ -][a-z]+)?) )?(pages?))?$/i.exec(s))) {
    const limit = pageCount(m[2]);
    if (limit < 1 || limit > 30 || (!m[2] && m[1] && !/^all$/i.test(m[1])) ||
        (m[3] && /^page$/i.test(m[3]) !== (limit === 1))) return;
    return { op: 'table', limit };
  }
  if (/^fill (?:this|that|the)(?: (?:form|field|page))? (?:in )?(?:like|as|the same as) (?:i did |you did )?last time$/i.test(s)) return { op: 'reuse' };
  if (/^(?:do|repeat|apply) (?:this|that|it) (?:for|to|on) (?:every|each) row$/i.test(s)) return { op: 'rows' };
  if (/^(?:work (?:in|on)|use|read) (?:an? |my |the |this )?background tab(?: while i use another(?: one| tab)?)?$/i.test(s)) return { op: 'tabs' };
  if (/^(?:show|list|read)(?: me)? (?:all )?(?:my |the )?(?:open |browser )+tabs$/i.test(s)) return { op: 'tabs' };
  if (/^(?:read|inspect) (?:this|the|my) (?:active |current |browser )?tab$/i.test(s)) return { op: 'read' };
  if ((m = /^(press|click|fill|use) (?:element|control|button|field|link)(?: number)? (\d{1,3})(?: (?:with|using) (.{1,500}))? (?:in|on) (?:that|this|the) (?:browser |background )?tab$/i.exec(s))) {
    return { op: m[3] ? 'fill' : 'click', ref: +m[2], value: m[3] };
  }
}
module.exports = { choices, others, which, intent, choice };
