'use strict';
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
function intent(words) {
  const s = words.trim().replace(/^(?:(?:hey )?bob[,! ]+)?(?:(?:can|could|would) you )?(?:please )?/i, '').replace(/(?:,? please)?[.?!]*$/i, '');
  let m;
  if (/^(?:stop|cancel|end) (?:the )?(?:browser link|tab (?:work|job)|working (?:in|on) (?:these |my |this |the )?(?:browser )?tabs?)$/i.test(s)) return { op: 'stop' };
  if ((m = /^(?:connect|link|set up|install|open|show(?: me)?|bring up) (?:(?:the|my|bob['’]s?) )?(?:(chrome|edge|firefox) )?(?:browser(?: link)?|(?:browser )?(?:extension|add-on))(?: (?:for|in|on|to) (chrome|edge|firefox))?$/i.exec(s)) &&
      !/^(?:open|show(?: me)?|bring up) (?:my |the )?(?:(?:chrome|edge|firefox) )?browser$/i.test(s)) {
    return { op: 'open', browser: (m[1] || m[2])?.toLowerCase() };
  }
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
module.exports = { choices, which, intent };
