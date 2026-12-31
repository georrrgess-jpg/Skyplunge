'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {command} = require('../src/main/daily/desktop');

test('Dinner requests resolve the week, evening, ingredients, list and a proposed change locally',() => {
  const sunday = new Date(2026,11,27,21,0);
  const cases = [
    [{act:'card'},'Plan dinner', 'Plan my meals for this week','Help me plan dinners','Create a weekly meal plan'],
    [{act:'show'},'Show me my meal plan for the week','What’s on our dinner plan?', 'Open meal prep'],
    [{act:'plate',day:'Sunday'},'What is the plan for dinner tonight?', 'Show me the recipe for tonight’s dinner'],
    [{act:'plate',day:'Monday'},'What are we having for supper tomorrow night?', 'What’s on the menu on Monday?', 'Show my dinner plan for tomorrow',
      'What’s on my meal plan for this Monday?', 'What’s on my dinner menu for tomorrow?'],
    [{act:'ingredients',day:'Tuesday',read:false},'Show ingredients for Tuesday'],
    [{act:'ingredients',day:'Tuesday',read:true},'Read me the ingredients for Tuesday’s dinner'],
    [{act:'replace',day:'Monday'},'Swap tomorrow’s meal','I need to change Monday’s dinner','Replace dinner on Monday'],
    [{act:'replace',day:'Monday',fast:true},'Find a quicker meal for tomorrow','Make Monday’s dinner faster','Something faster on Monday'],
    [{act:'pantry'},'What could we make with what’s in the fridge?', 'What can I cook with what I already have?', 'What should we make for supper?', 'What should I cook tonight?'],
    [{act:'pantry',day:'Sunday'},'What do we need for dinner tonight?', 'What’s on my shopping list for dinner tonight?'],
    [{act:'pantry',day:'Thursday'},'What groceries do I need for Thursday’s dinner?', 'What do I still need to buy for dinner on Thursday?'],
    [{act:'shopping'},'What’s on my dinner shopping list?', 'Open the grocery list for our meal plan','Which groceries do I need?'],
    [{act:'shopping',remaining:true},'What’s left on my grocery list?', 'What do I still need to buy for dinner?'],
  ];
  for (const [expected,...phrases] of cases) for (const text of phrases)
    assert.deepEqual(command(text,'',sunday),{page:'dinner',...expected},text);
  for (const [text,expected] of [
    ['Show remaining items',{act:'shopping',remaining:true}],['Show all items',{act:'shopping',remaining:false}],
    ['Mark the black beans as bought',{act:'grocery',name:'black beans',done:true}],
    ['Check the tomatoes off my grocery list',{act:'grocery',name:'tomatoes',done:true}],
    ['Uncheck the tomatoes on my grocery list',{act:'grocery',name:'tomatoes',done:false}],
    ['Change this meal',{act:'replace'}],
  ]) {
    assert.deepEqual(command(text,'dinner'),expected,text);
    assert.equal(command(text,'paper'),undefined,text);
    assert.equal(command(text),undefined,text);
  }
  for (const text of ['Swap Monday and Tuesday','Check off peas and buy lemons','Buy the groceries','Open my shopping list in Excel',
    'Make a shopping list with milk and eggs','Am I free for dinner tomorrow?', 'Show Friday’s dinner and send an email',
    'Change my dinner reservation on Friday','Read my allergies','Accept these plates','Send my dinner shopping list to Dana',
    'Mark the invoice as paid','Plan meals in Google Calendar','What’s the meal plan at school?',
    'What do I need for tomorrow?', 'Change Friday’s ingredients', 'What do we need for our dinner party on Friday?']) {
    assert.equal(command(text,'dinner'),undefined,text);
    assert.equal(command(text),undefined,text);
  }
});

test('A real Session restores an exact saved shopping list and still reaches Dinner explicitly',async (t) => {
  const pages = new Map();
  const {talk,ctx,widgets,requests,opened,agent} = await require('./all-parts').everyone(t,{real:true,pages});
  const {store,skill} = widgets.inside;
  const typed = (text) => talk.submit(text,{direct:'typed'});
  const count = requests.length;
  const send = t.mock.method(agent,'send',() => { throw Error('Unexpected model call'); });
  await typed('Make a shopping list with milk and eggs');
  const original = store.items.find((w) => w.title === 'Shopping list');
  const items = structuredClone(original.data.items);
  await typed('Hide my shopping list');
  assert.equal(original.open,false);
  await typed('Show my shopping list');
  assert.equal(original.open,true);
  assert.deepEqual(original.data.items,items);
  assert.equal(skill.recent.id,original.id);
  assert.equal(store.items.length,1);
  assert.deepEqual(opened,[]);

  await typed('Check off milk');
  await typed('Hide my shopping list');
  await typed('Make a grocery list with bread');
  await typed('Hide my grocery list');
  const grocery = store.items.find((w) => w.title === 'Grocery list');
  await talk.onFinal('Bob, could you show me my shopping list please?');
  assert.equal(original.open,true);
  assert.ok(original.data.items[0].done);
  assert.equal(grocery.open,false);
  await pages.get('start').run({direct:'typed',text:'Open the grocery list'});
  assert.equal(grocery.open,true);
  await typed('Hide my grocery list');
  await talk.submit('Show my grocery list',{by:'script',direct:'typed'});
  assert.equal(grocery.open,false);
  assert.deepEqual(opened,[]);

  const win = Object.assign(new EventEmitter(),{isVisible:()=>true,isFocused:()=>true});
  const events = [];
  ctx.home.window = () => win;
  ctx.home.tell = (name,data) => { if (name === 'quick-control') events.push(data.request); };
  await typed('Show my dinner shopping list');
  assert.deepEqual(opened,['dinner']);
  const quick = pages.get('quick');
  assert.equal(quick.arrive('dinner').request.act,'shopping');
  await talk.onFinal('Show my grocery list');
  assert.equal(events.at(-1).act,'shopping');
  assert.equal(grocery.open,false);
  await typed('Show my meal plan');
  assert.equal(events.at(-1).act,'plan');
  await talk.onFinal('Suggest a quicker meal for Thursday');
  assert.deepEqual(events.at(-1),{page:'dinner',act:'replace',day:'Thursday',fast:true});
  await talk.onFinal('What ingredients do we still need for Thursday’s dinner?');
  assert.deepEqual(events.at(-1),{page:'dinner',act:'pantry',day:'Thursday'});
  await typed('What should I cook tonight?');
  assert.deepEqual(events.at(-1),{page:'dinner',act:'pantry'});
  await typed('Show me the remaining groceries');
  assert.deepEqual(events.at(-1),{act:'shopping',remaining:true});
  await typed('Mark the black beans as bought');
  assert.deepEqual(events.at(-1),{act:'grocery',name:'black beans',done:true});
  quick.arrive('start');
  await typed('Show my grocery list for my meal plan');
  await typed('Open my shopping list in a side panel');
  assert.deepEqual(opened.filter(Boolean),['dinner','dinner','dinner']);
  assert.equal(grocery.open,false);
  store.edit(grocery.id,{title:'Weekend grocery list'});
  // Groceries and shopping are one: with no list of that very name it is the shopping list, and never the one for the weekend.
  store.edit(original.id,{open:false});
  await typed('Show my grocery list');
  assert.equal(original.open,true);
  assert.equal(opened.filter(Boolean).length,3);
  store.edit(original.id,{title:'Weekday shopping list'});
  await typed('Show my grocery list');
  assert.equal(opened.at(-1),'dinner');
  assert.equal(opened.filter(Boolean).length,4);
  assert.equal(grocery.open,false);
  assert.equal(send.mock.callCount(),0);
  assert.equal(requests.length,count);
});
