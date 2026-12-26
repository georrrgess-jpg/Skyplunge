'use strict';
const { tidy } = require('../language');
const { DAYS } = require('./dinner');

// Also the allowlist used by the desktop widget. A pin can only navigate.
const tools = {
  paper:['Morning paper','Pull up the newspaper'],
  dinner:['Dinner planner','Show my dinner plan'],
  finish:['Finish it','Open Finish it'],
  shopping:['Groceries','Show my grocery list'],
  camera:['Camera','Open the camera page'],
  paperwork:['Paperwork','Open the paperwork helper'],
  translation:['Translation','Open screen translation'],
  guard:['Scam guard','Show scam guard'],
  sidekick:['Game sidekick','Open game sidekick'],
  evidence:['Evidence tables','Show evidence tables'],
  review:['Show me first','Open the review page'],
  play:['Desktop play','Show desktop play settings'],
};
const defaults = ['paper','dinner','shopping','finish','camera','paperwork'];
function preferences(raw={}) {
  const choose = (key,values) => values.includes(raw?.[key]) ? raw[key] : values[0];
  const pins = Array.isArray(raw?.pins) ? [...new Set(raw.pins.filter((s) => typeof s === 'string' && Object.hasOwn(tools,s)))].slice(0,8) : [];
  return { pins:pins.length ? pins : defaults.slice(), side:choose('side',['right','left']), width:choose('width',['regular','slim','wide']),
    size:choose('size',['normal','large','largest']), top:raw?.top === true, auto:raw?.auto === true,
    voice:raw?.voice !== false, compact:raw?.compact !== false, hints:raw?.hints !== false };
}
const target = (page) => page === 'shopping' ? 'dinner' : page;
const available = (page) => typeof page === 'string' && (page === 'quick' || Object.hasOwn(tools,page));
const names = {
  quick:/^(?:(?:bob's? |my )?desktop (?:tools|shortcuts|panel)|quick access|everyday tools)$/,
  dinner:/^(?:dinner plan(?:ner)?|meal plan(?:ner)?|weekly dinners|dinners for the week)$/,
  paper:/^(?:(?:morning|daily) )?(?:news ?paper|paper|news briefing|news digest)$/,
  finish:/^(?:finish it|pattern helper)$/,
  shopping:/^(?:dinner )?(?:shopping list|grocery list|groceries)$/,
  camera:/^camera (?:page|tool|helper)$/,
  paperwork:/^paperwork(?: helper| page)?$/,
  translation:/^(?:screen translation|translation (?:page|settings|tool))$/,
  guard:/^scam guard(?: page| settings)?$/,
  sidekick:/^game sidekick(?: page| settings)?$/,
  evidence:/^evidence tables?$/,
  review:/^review page$/,
  play:/^desktop play (?:settings|page)$/,
};
const days = DAYS.join('|').toLowerCase();
const dayCommand = new RegExp("^(?:(?:show me |show |what's |what is |open |read |cook |let's cook |start cooking |walk me through )?(?:the |my )?("+days+")(?:'s)? (?:meal|plate|recipe|dinner)|(?:show me |show |open |read |cook |what's for |start cooking |walk me through )(?:the )?(?:dinner|recipe|meal|plate) (?:on |for )?("+days+"))$");
function command(text,here='',today=new Date()) {
  if (typeof text !== 'string' || !text || text.length > 180) return;
  const s = tidy(text).toLowerCase().replace(/[?!.]+$/,'').replace(/\s+on (?:my |the )?(?:desktop|home screen|screen)$/,'');
  if (/^(?:pin|add|put|keep) (?:my |the |bob's )?(?:desktop tools|desktop shortcuts|everyday tools|quick access)(?: widget)?$/.test(s)) return {act:'pin'};
  if (/^(?:hide|unpin|remove) (?:my |the |bob's )?(?:desktop tools|desktop shortcuts|everyday tools|quick access)(?: widget)?$/.test(s)) return {act:'unpin'};
  if (/^(?:open |show |pull up |show me )?(?:the |my )?(?:desktop tools|quick access) widget$/.test(s)) return {act:'pin'};
  const named = /^(open|pull up|bring up|show me|show|let me see|take me to|give me|put|read me|read|guide me through|walk me through|help me with|how do i use) (?:my |the |today's |our )?(.+?)(?: today| for today| to me)?$/.exec(s);
  if (named) for (const [key,re] of Object.entries(names)) {
    if (!re.test(named[2])) continue;
    const read = named[1].startsWith('read');
    if (read && key !== 'paper') return;
    return {page:target(key),act:key === 'shopping' ? 'shopping' : read ? 'readPaper' : /through|help|how do/.test(named[1]) ? 'guide' : 'show'};
  }
  if (/^(?:my |the |today's )?(?:newspaper|morning paper|morning newspaper|daily paper)$/.test(s)) return {page:'paper',act:'show'};
  if (/^read (?:me )?(?:the |today's )?news(?: to me)?$/.test(s)) return {page:'paper',act:'readPaper'};
  if (/^(?:(?:tell|show) me )?(?:what's|what is) for dinner(?: tonight| today)?$/.test(s) ||
      /^(?:show|cook|walk me through|read) (?:me )?(?:tonight's dinner|dinner tonight)$/.test(s)) {
    return {page:'dinner',act:/cook|walk|read/.test(s) ? 'cook' : 'plate',day:DAYS[(today.getDay()+6)%7]};
  }
  const day = dayCommand.exec(s.replace(/^show me what's for /,"what's for "));
  if (day) return {page:'dinner',act:/cook|walk|read/.test(s) ? 'cook' : 'plate', day:DAYS.find((d) => d.toLowerCase() === (day[1] || day[2]))};
  if (!available(here)) return;
  if (/^(?:take me there|focus (?:the |this )?(?:step|field|control)|jump to (?:this |the )?step)$/.test(s)) return {act:'focus'};
  if (/^(?:guide me|guide me through this|walk me through (?:this|it)|show me how|help me with this|show the steps|start the guide)$/.test(s)) return {act:'guide'};
  if (/^(?:next step|what's next|what do i do next|(?:tell|show) me what to do next|previous step|back a step|repeat (?:this |the )?step|read (?:this |the )?step|stop (?:the )?guide|hide (?:the )?guide|stop guiding me)$/.test(s))
    return {act:/stop|hide/.test(s) ? 'end' : /previous|back/.test(s) ? 'previous' : /read|repeat/.test(s) ? 'repeat' : 'next'};
  if (/^(?:(?:show|open|use|switch to|go to) (?:the )?)?(?:full window|full view|side panel|compact view)$/.test(s)) return {act:/full/.test(s) ? 'full' : 'side'};
  if (/^(?:hide|dismiss|minimize) (?:the |my |bob's )?(?:panel|desktop panel|newspaper|dinner planner|morning paper)$/.test(s)) return {act:'hide'};
  if (here === 'paper') {
    const story = /^(?:(read|show|go to) (?:me )?(?:the )?)?(next|previous|last|first|lead|this|current|second|third|fourth|fifth|sixth|seventh|eighth) (?:story|article|headline)$/.exec(s);
    if (story) return {act:'story', which:story[2], read:story[1] === 'read'};
    if (/^(?:show|read)(?: me)? (?:the )?headlines$/.test(s)) return {act:'headlines',read:s.startsWith('read')};
    if (/^(?:back to|show) (?:the )?front page$/.test(s)) return {act:'front'};
  }
  if (here === 'dinner') {
    const aisle = /^(?:show|open|go to|jump to) (?:me )?(?:the )?([a-z &]{2,36}) aisle$/.exec(s);
    if (aisle) return {act:'shopping',aisle:aisle[1]};
    if (/^(?:cook this|start cooking|let's cook this|walk me through (?:the |this )?recipe|show (?:the |me the )?cooking steps)$/.test(s)) return {act:'cook'};
    if (/^(?:show|read)(?: me)? (?:the )?ingredients$/.test(s)) return {act:'ingredients',read:s.startsWith('read')};
    if (/^(?:next|previous) (?:dish|plate|day|dinner)$/.test(s)) return {act:'plate',delta:s.startsWith('next') ? 1 : -1};
    if (/^(?:show (?:me )?|edit )?(?:my |the )?home card$/.test(s)) return {act:'card'};
    const check = /^(check off|tick off|uncheck|untick) (?:the )?([a-z ]{2,40}?)(?: on (?:my |the )?(?:shopping|grocery) list)?$/.exec(s);
    if (check) return {act:'grocery',name:check[2],done:!check[1].startsWith('un')};
  }
  if (here === 'finish' && /^(?:preview (?:the |my )?(?:rule|changes|next five|results)|show (?:me )?the next five)$/.test(s)) return {act:'inspect'};
}
module.exports = { preferences, tools, target, available, command };
