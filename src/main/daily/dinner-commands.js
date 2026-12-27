'use strict';
// A day names a plate in the saved week. No calendar or shopping service is
// involved. Changing a plate opens a preview in the protected planner.
const { DAYS } = require('./dinner');
const when = '(?:this )?(?:'+DAYS.join('|').toLowerCase()+')|tonight|today|tomorrow|this evening';
const atEnd = new RegExp(" (?:for |on )?("+when+")(?: night| evening)?$");
const inFront = new RegExp("^("+when+")(?: night| evening)?(?:'s)? (.+)$");
const shoppingName = /^(?:(?:(?:dinner|meal)(?: plan(?:ner)?)?|weekly) )?(?:(?:shopping|grocery) (?:check)?list|groceries|list of groceries)(?: (?:for|from|in) (?:my |our |the )?(?:dinner|meal)(?:s| plan(?:ner)?)?)?$/;
const listQuestion = /^(?:show me |tell me )?what(?:'s|s| is) (still |left |remaining )?on (?:the |our |my )?(.+)$/;
const mealQuestion = /^(?:(?:show me |tell me )?what(?:'s| is) (?:planned |the plan )?for (?:dinner|supper)|what (?:are we|am i) (?:having|eating|making|cooking)(?: for (?:dinner|supper))?|what did (?:we|i) plan for (?:dinner|supper)|what(?:'s| is) on (?:the |our |my )?(?:menu|(?:dinner|meal) (?:menu|plan)))$/;
const plateVerb = /^(show(?: me)?|open|read(?: me)?|cook|start cooking|walk me through|what's|what is|swap|replace|change|switch|find|suggest|give me|make) (.+)$/;
const needs = /^(?:what do (?:we|i) (?:still )?need(?: to (?:buy|get|pick up))?|(?:what|which) (?:groceries|ingredients) do (?:we|i) (?:still )?need) for (.+)$/;
const groceriesFor = /^(?:show(?: me)? |open |what(?:'s| is) (?:left |still )?on )(?:my |the |our )?(?:(?:shopping|grocery) list|groceries) for (.+)$/;

function plateRequest(s,today) {
  s = s.replace(/^i (?:want|need) to (?=swap |replace |change )/,'');
  const end = atEnd.exec(s);
  const words = end ? s.slice(0,end.index) : s;
  const [,verb,rest] = plateVerb.exec(words) || [];
  const needed = needs.exec(words) || groceriesFor.exec(words);
  const object = (needed?.[1] || rest || words).replace(/^(?:the|my|our) /,'');
  const front = !end && inFront.exec(object.replace(/^(?:recipe|ingredients) for /,''));
  const time = (end?.[1] || front?.[1])?.replace(/^this /,'');
  if (!time && !/(?:dinner|supper)$/.test(words)) return;
  const day = DAYS.find((d) => d.toLowerCase() === time) || DAYS[(today.getDay()+(time === 'tomorrow' ? 7 : 6))%7];
  if (mealQuestion.test(words)) return {page:'dinner',act:'plate',day};
  const subject = front?.[2] || object;
  if (needed) {
    if (time && /^(?:dinner|meal|supper)$/.test(subject)) return {page:'dinner',act:'pantry',day};
    return;
  }
  if (time && (/^(?:(?:make|do) )?something (?:quicker|faster)$/.test(words) ||
      verb === 'make' && /^(?:dinner|meal|supper) (?:quicker|faster)$/.test(subject) ||
      /^(?:find|suggest|give me|show me)$/.test(verb) && /^a (?:faster|quicker) (?:dinner|meal|supper)$/.test(subject)))
    return {page:'dinner',act:'replace',day,fast:true};
  if (!/^(?:(?:dinner|supper|meal)(?: recipe| plan| ingredients)?|recipe|plate|ingredients)$/.test(subject)) return;
  if (time && /^(?:swap|replace|change|switch)$/.test(verb) && !subject.endsWith('ingredients')) return {page:'dinner',act:'replace',day};
  if ((!front && !verb) || /^(?:swap|replace|change|switch|find|suggest|give me|make)$/.test(verb)) return;
  if (object.startsWith('ingredients for ') || subject.endsWith('ingredients')) {
    if (/^(?:show|read|open)/.test(verb)) return {page:'dinner',act:'ingredients',day,read:verb.startsWith('read')};
    return;
  }
  return {page:'dinner',act:/^(?:cook|walk|read|start cooking)/.test(verb) ? 'cook' : 'plate',day};
}

function dinnerCommand(s,here,today) {
  if (/^(?:(?:open|show|show me|go to) (?:the |my )?)?pantry match$/.test(s) ||
      /^what (?:can|could) (?:we|i) (?:cook|make)(?: for dinner| tonight)? (?:with what (?:we|i) (?:already )?have(?: on hand| in (?:the|our|my) fridge)?|(?:with|from) what(?:'s| is) in (?:the|my|our) (?:fridge|pantry)|with (?:my |our )?(?:groceries|ingredients)|from (?:my |our |the )?(?:(?:dinner|meal) plan|fridge|pantry))$/.test(s) ||
      /^what (?:can|could|should) (?:we|i) (?:cook|make)(?: for (?:dinner|supper)(?: tonight)?| tonight)$/.test(s) ||
      here && /^what can (?:we|i) (?:cook|make)(?: tonight| now)?$/.test(s)) return {page:'dinner',act:'pantry'};
  if (/^(?:help me )?(?:plan (?:my |our |the )?(?:dinners?|meals?|suppers?)|(?:make|create|build|start) (?:me |us )?(?:a |my |our )?(?:weekly )?(?:dinner|meal|supper) plan)(?: (?:for )?(?:the|this) week)?$/.test(s))
    return {page:'dinner',act:'card'};
  if (/^(?:what (?:are we|am i) (?:eating|having|cooking|making)(?: for (?:dinner|supper))?|what(?:'s| is) (?:on (?:the |our |my )?menu|for dinner)) (?:this week|for the week)$/.test(s) ||
      /^what(?:'s| is) (?:on )?(?:the |our |my )?(?:meal|dinner) plan(?: (?:for )?(?:this|the) week)?$/.test(s) ||
      here && /^what(?:'s| is) on (?:the |our |my )?menu$/.test(s))
    return {page:'dinner',act:'show'};
  const question = listQuestion.exec(s);
  if (question && shoppingName.test(question[2]))
    return {page:'dinner',act:'shopping',...(question[1] && {remaining:true})};
  if (/^what do (?:we|i) (?:still )?need (?:to (?:buy|get|pick up) )?for (?:dinner|the week|this week|(?:my |our |the )?(?:dinner|meal) plan)$/.test(s) ||
      /^(?:what|which) groceries do (?:we|i) (?:still )?need(?: for (?:dinner|this week|the week))?$/.test(s))
    return {page:'dinner',act:'shopping',...(s.includes('still') && {remaining:true})};
  const plate = plateRequest(s,today);
  if (plate || !here) return plate;
  if (/^(?:back to (?:my |the )?(?:week|plan|dinners)|(?:stop|exit|leave|close) (?:the )?(?:recipe|cooking mode))$/.test(s)) return {act:'plan'};
  if (/^(?:show (?:me )?(?:only )?(?:the )?(?:remaining|unchecked) (?:items|groceries)|hide (?:the )?(?:checked|completed) items|what (?:else )?do (?:we|i) (?:still )?need to (?:buy|get))$/.test(s))
    return {act:'shopping',remaining:true};
  if (/^show (?:me )?all (?:the )?(?:items|groceries)$/.test(s)) return {act:'shopping',remaining:false};
  const aisle = /^(?:show|open|go to|jump to) (?:me )?(?:the )?([a-z &]{2,36}) aisle$/.exec(s);
  if (aisle) return {act:'shopping',aisle:aisle[1]};
  if (/^(?:cook this|start cooking|let's cook this|walk me through (?:the |this )?recipe|show (?:the |me the )?cooking steps)$/.test(s)) return {act:'cook'};
  if (/^(?:show|read)(?: me)? (?:the )?ingredients$/.test(s)) return {act:'ingredients',read:s.startsWith('read')};
  if (/^(?:next|previous) (?:dish|plate|day|dinner)$/.test(s)) return {act:'plate',delta:s.startsWith('next') ? 1 : -1};
  if (/^(?:show (?:me )?|edit )?(?:my |the )?home card$/.test(s)) return {act:'card'};
  if (/^(?:swap|change|replace) (?:this|the) (?:meal|dinner|dish|plate)$/.test(s)) return {act:'replace'};
  if (/^(?:something (?:quicker|faster)|make (?:it|this) (?:quicker|faster))$/.test(s)) return {act:'replace',fast:true};
  const item = s.replace(/ (on|from|off) (?:my |the |our )?(?:dinner )?(?:shopping|grocery) list$/,(_,prefix) => prefix === 'off' ? ' off' : '');
  const check = /^(check off|tick off|cross off|uncheck|untick) (?:the )?([a-z ]{2,40})$/.exec(item) ||
    /^(check|tick|cross) (?:the )?([a-z ]{2,40}) off$/.exec(item) ||
    /^(mark) (?:the )?([a-z ]{2,40}?) (?:as )?(?:bought|done)$/.exec(item);
  if (check && !/\b(?:and|then|or)\b/.test(check[2])) return {act:'grocery',name:check[2],done:!check[1].startsWith('un')};
}
module.exports = { dinnerCommand, shoppingName, listQuestion };
