'use strict';
const choices = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox' };
const which = (exe) => ({ chrome: 'chrome', msedge: 'edge', firefox: 'firefox' })[String(exe || '').toLowerCase().replace(/\.exe$/, '')];
const number = (n) => n === 'twelve' ? 12 : Number(n);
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
  if ((m = /^(?:copy|export|put|save) (?:this|that|the) (?:web )?table (?:to|in|into) (?:an? )?(?:excel(?: (?:file|workbook|sheet))?|spreadsheet)(?:,?\s+(?:all )?(?:(\d{1,2}|twelve) )?pages)?$/i.exec(s))) return { op: 'table', limit: m[1] ? number(m[1].toLowerCase()) : 12 };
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
