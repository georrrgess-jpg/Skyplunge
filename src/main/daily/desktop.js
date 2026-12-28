'use strict';
const { tidy } = require('../language');
const { dinnerCommand, shoppingName, listQuestion } = require('./dinner-commands');

// Also the allowlist used by the desktop widget. A pin can only navigate.
const tools = {
  calendar:['Calendar','Bring up the calendar'],
  writing:['Writing help','Open writing settings'],
  proof:['Proofreader','Open the proofreader'],
  templates:['Templates','Open my templates'],
  movies:['Movie night','Open movie night'],
  paper:['Morning paper','Pull up the newspaper'],
  dinner:['Dinner planner','Show my dinner plan'],
  finish:['Fill in the rest','Open fill in the rest'],
  shopping:['Groceries','Show my dinner shopping list'],
  camera:['Pictures','Open the camera page'],
  paperwork:['Fill in a form','Open the paperwork helper'],
  translation:['Translate a window','Open screen translation'],
  guard:['Check a link','Open check a link'],
  sidekick:['Help in a game','Open game sidekick'],
  evidence:['Table from files','Open table from files'],
  review:['Show me first','Open the review page'],
  play:['Play','Show desktop play settings'],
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
  calendar:/^(?:calendar|local calendar)$/,
  writing:/^(?:writing (?:settings|preferences|style|help)|dictation settings)$/,
  proof:/^(?:proof ?reader|proof ?reading|spell(?:ing)? ?checker)(?: page| settings)?$/,
  templates:/^(?:(?:text |mail )?templates|text shortcuts)(?: page)?$/,
  movies:/^movie night(?: picker)?$/,
  quick:/^(?:desktop (?:tools|shortcuts|panel|launcher)|quick access|everyday shortcuts|side panel (?:settings|options))$/,
  dinner:/^(?:(?:(?:weekly|this week's|family) )?(?:dinner|meal|supper|food|menu) (?:plans?|planning|planner|schedule|calendar)(?: (?:for )?(?:this|the) week)?|meal prep|(?:dinner|meal) menu|weekly (?:dinners|meals|menu)|(?:dinners|meals|menu) (?:for the week|this week))$/,
  paper:/^(?:(?:morning|daily) )?(?:news ?paper|paper|news briefing|news digest|news roundup|news reader)$/,
  finish:/^(?:finish it|fill in the rest|pattern helper|pattern (?:finder|completion)|finish by example)$/,
  shopping:shoppingName,
  camera:/^(?:camera (?:page|tool|helper)|pictures page)$/,
  paperwork:/^(?:fill in a form(?: page)?|paperwork(?: helper| page)?|form (?:helper|filler))$/,
  translation:/^(?:screen (?:translation|translator)|translate (?:a )?window|window translation|translation (?:page|settings|tool))$/,
  guard:/^(?:scam (?:guard|checker)(?: page| settings)?|check a link(?: page)?|link checker)$/,
  sidekick:/^(?:game|gaming) sidekick(?: page| settings)?$/,
  evidence:/^(?:evidence tables?|table from (?:my )?files|document comparison)$/,
  review:/^(?:review page|show me first)$/,
  play:/^(?:desktop play|play) (?:settings|page)$/,
};
const aliases = Object.entries(names);
const namedTool = /^(open(?: up)?|pull (?:me )?up|bring (?:me )?up|show me|show|launch|display|go to|switch to|see|let me see|take me (?:back )?to|get me|give me|put|read me|read|guide me through|walk me through|help me with|how do i use|where(?:'s| is)|where can i find) (.+)$/;
// Only an unqualified list name can stand for a saved desktop checklist.
// A meal, a planner, a requested layout or a tool name belongs to Dinner.
function shoppingTitle(text) {
  const s = tidy(text).toLowerCase().replace(/ on (?:my |the )?(?:desktop|home screen|screen)$/,'');
  const words = listQuestion.exec(s)?.[2] || namedTool.exec(s)?.[2] || s;
  const title = words.replace(/^(?:my|our|the|that|this) /,'');
  if (names.shopping.test(title) && !/\b(?:dinners?|meals?)\b/.test(title)) return title;
}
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
  if (/^read (?:me )?(?:the |today's )?news(?: to me)?$/.test(s)) return {page:'paper',act:'readPaper'};
  const dinner = dinnerCommand(s,here === 'dinner',today);
  if (dinner) return dinner;
  if (!here || here === 'home') return;
  if (/^(?:(?:show|open|use|switch to|go to|make it) (?:the |a )?)?(?:full window|full view|side panel|compact view)$/.test(s)) return {act:/full/.test(s) ? 'full' : 'side'};
  if (!available(here)) return;
  if (/^(?:take me there|focus (?:the |this )?(?:step|field|control)|jump to (?:this |the )?step)$/.test(s)) return {act:'focus'};
  if (/^(?:guide me|guide me through this|walk me through (?:this|it)|show me how|help me with this|show the steps|start the guide)$/.test(s)) return {act:'guide'};
  if (/^(?:next step|what's next|what do i do next|(?:tell|show) me what to do next|previous step|back a step|repeat (?:this |the )?step|read (?:this |the )?step|stop (?:the )?guide|hide (?:the )?guide|stop guiding me)$/.test(s))
    return {act:/stop|hide/.test(s) ? 'end' : /previous|back/.test(s) ? 'previous' : /read|repeat/.test(s) ? 'repeat' : 'next'};
  if (/^(?:hide|dismiss|minimize) (?:the |my |bob's )?(?:panel|desktop panel|newspaper|dinner planner|morning paper)$/.test(s)) return {act:'hide'};
  if (here === 'paper') {
    const story = /^(?:(read|show|go to) (?:me )?(?:the )?)?(next|previous|last|first|lead|this|current|second|third|fourth|fifth|sixth|seventh|eighth) (?:story|article|headline)$/.exec(s);
    if (story) return {act:'story', which:story[2], read:story[1] === 'read'};
    if (/^(?:show|read)(?: me)? (?:the )?headlines$/.test(s)) return {act:'headlines',read:s.startsWith('read')};
    if (/^(?:back to|show) (?:the )?front page$/.test(s)) return {act:'front'};
  }
  if (here === 'finish' && /^(?:preview (?:the |my )?(?:rule|changes|next five|results)|show (?:me )?the next five)$/.test(s)) return {act:'inspect'};
}
module.exports = { preferences, tools, target, available, command, shoppingTitle };
