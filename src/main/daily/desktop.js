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
  quick:/^(?:desktop (?:tools|shortcuts|panel|launcher)|quick access|everyday (?:tools|shortcuts))$/,
  dinner:/^(?:(?:(?:weekly|this week's|family) )?(?:dinner|meal|supper|food|menu) (?:plans?|planning|planner|schedule|calendar)|(?:dinner|meal) menu|weekly (?:dinners|meals|menu)|(?:dinners|meals|menu) (?:for the week|this week))$/,
  paper:/^(?:(?:morning|daily) )?(?:news ?paper|paper|news briefing|news digest|news roundup|news reader)$/,
  finish:/^(?:finish it|pattern helper|pattern (?:finder|completion)|finish by example)$/,
  shopping:/^(?:(?:dinner|meal|weekly) )?(?:shopping list|grocery list|grocery checklist|groceries|list of groceries)$/,
  camera:/^camera (?:page|tool|helper)$/,
  paperwork:/^(?:paperwork(?: helper| page)?|form (?:helper|filler))$/,
  translation:/^(?:screen (?:translation|translator)|translate window|window translation|translation (?:page|settings|tool))$/,
  guard:/^scam (?:guard|checker)(?: page| settings)?$/,
  sidekick:/^(?:game|gaming) sidekick(?: page| settings)?$/,
  evidence:/^(?:evidence tables?|document comparison)$/,
  review:/^(?:review page|show me first)$/,
  play:/^desktop play (?:settings|page)$/,
};
const aliases = Object.entries(names);
const days = DAYS.join('|').toLowerCase();
const when = days+'|tonight|today|tomorrow';
const dinnerDay = new RegExp("^(?:(?:show me |tell me )?(?:what's|what is) (?:planned )?for (?:dinner|supper)|what (?:are we|am i) (?:having|eating|making|cooking)(?: for (?:dinner|supper))?|(?:show me|show|open|read|cook|start cooking|walk me through) (?:my |the |our )?(?:dinner|supper|recipe|meal))(?: (?:for |on )?("+when+"))?$");
const onDay = new RegExp("^(?:(?:show me|show|open|read|cook|start cooking|walk me through|what's|what is) )?(?:the |my |our )?("+when+")(?:'s)? (?:meal|plate|recipe|dinner|supper)$");
const namedTool = /^(open(?: up)?|pull (?:me )?up|bring (?:me )?up|show me|show|launch|display|go to|switch to|see|let me see|take me (?:back )?to|get me|give me|put|read me|read|guide me through|walk me through|help me with|how do i use|where(?:'s| is)|where can i find) (.+)$/;
const toolName = (words) => {
  const name = words.replace(/^(?:my |the |that |this |today's |our )?((?:your |bob'?s )(?:own |built[- ]in )?)?/,'')
    .replace(/(?: today| for today| to me| in bob| of yours| (?:that )?you (?:have|made|built))$/,'');
  const short = name.replace(/ (?:feature|function|thing|tool|helper|app|software|page|panel|section|screen)$/,'');
  // “Open camera” belongs to Windows. The words “your camera” are explicit.
  if (/^(?:your |bob'?s )/.test(words) && /^(?:camera|webcam)$/.test(short)) return 'camera';
  if (short !== name && /^(?:meal|dinner|supper)$/.test(short)) return 'dinner';
  for (const [key,re] of aliases) if (re.test(name) || short !== name && re.test(short)) return key;
};
function command(text,here='',today=new Date()) {
  if (typeof text !== 'string' || !text || text.length > 180) return;
  const s = tidy(text).toLowerCase().replace(/[?!.]+$/,'').replace(/\s+on (?:my |the )?(?:desktop|home screen|screen)$/,'')
    .replace(/^whats /,"what's ").replace(/\bfull[- ]?screen(?: mode)?$/,'full screen');
  // "Make this full screen" is local only while Bob has the keyboard. A
  // named tool can also be opened in a particular layout from another app.
  if (/^(?:open|make|put|show) (?:bob|bob's window|your window) (?:in )?full screen$/.test(s)) return {act:'openScreen'};
  if (here) {
    if (/^(?:(?:go|enter|use|switch to|go to|turn on|make (?:it|this|this window|the window|bob|your window)(?: go)?|put (?:it|this|bob) in) )?full screen$/.test(s)) return {act:'screen'};
    if (/^(?:(?:exit|leave|close|turn off|get out of|come out of) full screen|(?:go |switch )?back to (?:the )?(?:normal|previous) (?:size|view|window))$/.test(s)) return {act:'restore'};
    if (s === 'toggle full screen') return {act:'toggleScreen'};
  }
  const layout = / (?:in |as |to |into |on )?(?:a |the )?(full screen|full window|side panel|compact view)$/.exec(s);
  if (layout) {
    const page = interpret(s.slice(0,layout.index).replace(/^make /,'open '),here,today);
    if (page?.page) return {...page,frame:layout[1] === 'full screen' ? 'screen' : layout[1] === 'full window' ? 'full' : 'side'};
  }
  return interpret(s,here,today);
}
function interpret(s,here,today) {
  if (/^(?:(?:open|show|show me|go to) (?:the |my )?)?pantry match$/.test(s) ||
      /^what (?:can|could) (?:we|i) (?:cook|make)(?: for dinner)? (?:with what (?:we|i) have(?: on hand)?|with (?:my |our )?(?:groceries|ingredients)|from (?:my |our |the )?(?:dinner|meal) plan)$/.test(s) ||
      here === 'dinner' && /^what can (?:we|i) (?:cook|make)(?: tonight| now)?$/.test(s)) return {page:'dinner',act:'pantry'};
  if (/^(?:pin|add|put|keep) (?:my |the |bob's )?(?:desktop tools|desktop shortcuts|everyday tools|quick access)(?: widget)?$/.test(s)) return {act:'pin'};
  if (/^(?:hide|unpin|remove) (?:my |the |bob's )?(?:desktop tools|desktop shortcuts|everyday tools|quick access)(?: widget)?$/.test(s)) return {act:'unpin'};
  if (/^(?:open |show |pull up |show me )?(?:the |my )?(?:desktop tools|quick access) widget$/.test(s)) return {act:'pin'};
  const named = namedTool.exec(s);
  const key = toolName(named ? named[2] : s);
  if (key && (named || ['dinner','shopping','paper','quick'].includes(key) && s !== 'paper')) {
    const verb = named?.[1] || '';
    const read = verb.startsWith('read');
    if (read && key !== 'paper') return;
    return {page:target(key),act:key === 'shopping' ? 'shopping' : read ? 'readPaper' : /through|help|how do/.test(verb) ? 'guide' : 'show'};
  }
  if (/^(?:what(?:'s| is) on (?:my |the |our )?(?:grocery|shopping) list|what (?:do (?:we|i) (?:still )?need (?:to buy )?for (?:dinner|the week)|groceries (?:do we|do i) need))$/.test(s)) return {page:'dinner',act:'shopping'};
  if (/^(?:what (?:are we|am i) (?:eating|having|cooking)(?: for dinner)? this week|what(?:'s| is) (?:on (?:the |our )?menu|for dinner) this week)$/.test(s)) return {page:'dinner',act:'show'};
  if (/^read (?:me )?(?:the |today's )?news(?: to me)?$/.test(s)) return {page:'paper',act:'readPaper'};
  const dish = s.replace(/^read me /,'read ').replace(/\bplate\b/,'meal');
  const day = dinnerDay.exec(dish) || onDay.exec(dish);
  if (day && (day[1] || /(?:dinner|supper)$/.test(s))) {
    const weekday = DAYS.find((d) => d.toLowerCase() === day[1]) || DAYS[(today.getDay()+(day[1] === 'tomorrow' ? 7 : 6))%7];
    return {page:'dinner',act:/^(?:cook|walk|read|start cooking)/.test(s) ? 'cook' : 'plate',day:weekday};
  }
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
    if (/^(?:back to (?:my |the )?(?:week|plan|dinners)|(?:stop|exit|leave|close) (?:the )?(?:recipe|cooking mode))$/.test(s)) return {act:'plan'};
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
