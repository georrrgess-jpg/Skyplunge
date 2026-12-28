// The dinner planner. Three questions make a week: its plates, one recipe in full, and the shopping list by aisle.
import { panel } from './daily.js';
import { plate } from './dinner-plates.js';
import { GEAR, people, shelf } from './dinner-own.js';
const dollars = (n) => '$' + n.toFixed(2), about = (n) => '$' + Math.round(n);
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const labelReminder = 'Read the label on every product. I check what is in it, and cannot see what it touched.';
const singular = (s) => s.toLowerCase().trim().replace(/oes$/,'o').replace(/s$/,'');
const listed = (text) => String(text || '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
// A checked shopping entry covers the whole plan. A fridge entry is the
// household's own estimate. Neither is a live measurement of what's left.
export function pantryMatches({plates,list,pending}) {
  if (pending) return [];
  const bought = new Set(list.filter((item) => item.done).map((item) => item.name));
  return plates.map((meal) => {
    const fridge = [], checked = [], missing = [];
    for (const item of meal.items) {
      const where = item.have ? fridge : bought.has(item.name) ? checked : missing;
      where.push(item);
    }
    return {meal,fridge,checked,missing};
  }).sort((a,b) => a.missing.length-b.missing.length || a.meal.minutes-b.meal.minutes);
}
export async function mount(el, opts) {
  const { ask:request,h,main,action,row,say,tick,confirm,leave,on,run,alive } = await panel(el,opts,'dinner');
  const { ui } = opts, { head } = ui, field = (...args) => { const f = ui.field(...args); f.classList.add('daily-field'); return f; };
  let state, chosen, editing = false, cardChanged = false, step = -1, side = 'week';
  let comparing = false, quickOnly = false, remainingOnly = false;
  let generation = 0;
  // An earlier IPC reply must not restore a preview or a card after Forget.
  async function ask(name,data) {
    const sent = generation;
    const response = await request(name,data);
    if (generation !== sent) throw Error('Your planner was cleared.');
    return response;
  }
  const selected = () => state.plates.find((p) => p.day === chosen);
  const guided = (key,node) => { node.dataset.guide = key; return node; };
  function focus(node,block='nearest') {
    if (!node) return;
    if (!node.hasAttribute('tabindex') && !node.matches('button, input, select')) node.tabIndex = -1;
    node.focus({preventScroll:true});
    node.scrollIntoView({block,inline:'nearest'});
  }
  function items(p) {
    return h('ul',{class:'dinner-items'},p.items.map((i) => h('li',{},
      h('span',{},i.name, i.have && h('em',{},'You have it')),h('b',{},i.quantity))));
  }
  function read(p,index,automatic = false) {
    return ask('read',{day:p.day,id:p.id,step:index,automatic});
  }
  function timer(p) {
    return !!p.timer && action('Start '+p.timer+' min timer',async () => say(await ask('timer',p.day)));
  }
  const facts = (p) => [p.minutes+' min',GEAR[p.gear],'about '+dollars(p.cost),p.own ? 'your recipe' : p.from].filter(Boolean).join(' · ');
  async function leaveCooking() {
    await ask('stop');
    show(state);
    focus(main.querySelector('.dinner-recipe'),'start');
  }
  async function cooking(p,index) {
    if (state.pending) return say('Look over these dinners first.');
    if (index < 0 || index >= p.steps.length) return say(index < 0 ? 'You’re at the first step.' : 'That’s the last step. Choose Done when you’re finished.');
    step = index;
    el.dataset.cooking = 'true';
    const last = step === p.steps.length-1;
    const heading = h('h2',{tabindex:-1},p.steps[step]);
    const previous = action('Previous',() => cooking(p,step-1));
    previous.disabled = step === 0;
    main.replaceChildren(h('section',{class:'card k-free dinner-walk','aria-label':p.name},
      h('div',{class:'dinner-intro'},plate(p),h('div',{},h('h1',{},p.name),
        h('p',{},[p.day,'for '+people(state.card.servings),facts(p)].join(' · ')))),
      ui.note(labelReminder,'wait'),
      h('div',{class:'dinner-track'},h('small',{},'Step '+(step+1)+' of '+p.steps.length),h('progress',{value:step+1,max:p.steps.length,'aria-label':'Recipe progress'})),
      heading,
      row(previous,action('Repeat step',() => read(p,step)),timer(p),action(last ? 'Done' : 'Next step',() => last ? leaveCooking() : cooking(p,step+1),'flow')),
      h('details',{},h('summary',{},'Ingredients · '+p.items.length),items(p),action('Read them to me',() => read(p,'ingredients'))),
      row(action('Put it on the desktop',async () => say(await ask('cook',p.day)),'quiet'),action('Stop reading',() => ask('stop'),'quiet'),action('Leave the recipe',leaveCooking,'quiet')),
      h('p',{class:'dinner-hint voice-tip'},'Say “next step”, “previous step” or “repeat this step”.')));
    focus(heading,'center');
    await read(p,step,true);
  }
  // The same comparison is used for Swap, Faster and a hand-picked plate.
  // Nothing changes on disk while choosing or cancelling a replacement.
  async function preview(p,choice = {}) {
    if (!p.choices.length) return say('No other dinner fits your answers for '+p.day+'.');
    if (choice.fast && !p.choices.some((x) => x.minutes < p.minutes)) return say('This is already the quickest dinner for '+p.day+'.');
    const {meal,list,total,revision} = await ask('preview',{day:p.day,id:p.id,revision:state.revision,...choice});
    if (!alive() || chosen !== p.day || document.querySelector('dialog[open]')) return;
    const before = new Map(state.list.map((x) => [x.name,x]));
    const added = list.filter((x) => !before.has(x.name));
    const removed = state.list.filter((x) => !list.some((y) => y.name === x.name));
    const changed = list.filter((x) => before.has(x.name) && before.get(x.name).quantity !== x.quantity);
    const cost = Math.round(total*100)-Math.round(state.total*100);
    const difference = cost ? dollars(Math.abs(cost)/100)+(cost > 0 ? ' more' : ' less') : 'same cost';
    const line = (title,rows) => !!rows.length && h('p',{},h('b',{},title+': '),rows.join(', '));
    const detail = h('div',{class:'dinner-preview',role:'region','aria-label':'Replacement details',tabindex:0},
      h('div',{class:'dinner-intro'},plate(meal),
        h('div',{},h('h3',{},meal.name),h('p',{},facts(meal)))),
      line('Ingredients',meal.items.map((x) => x.name+' ('+x.quantity+(x.have ? ', you have it' : '')+')')),
      h('p',{},labelReminder),
      h('div',{class:'dinner-impact'},
        h('b',{},'The week is then about '+dollars(total)+' ('+difference+')'),
        total > state.card.budget && h('strong',{},dollars(total-state.card.budget)+' over your budget'),
        line('New on the list',added.map((x) => x.name)),
        line('Off the list',removed.map((x) => x.name)),
        line('New amounts',changed.map((x) => x.name+' ('+x.quantity+')')),
        line('Will be unchecked',list.filter((x) => before.get(x.name)?.done && !x.done).map((x) => x.name)),
        !added.length && !removed.length && !changed.length && h('p',{},'The shopping list stays as it is.')));
    confirm('Change '+p.day+'’s dinner?', 'Take this instead of '+p.name+' ('+p.minutes+' min)?', detail,
      state.pending ? 'Use this one' : 'Replace dinner',async () => {
        const next = await ask('replace',{day:p.day,pick:meal.id,revision});
        side = 'week';
        show(next,next.pending ? 'Look over these dinners before you cook.' : p.day+' is now '+meal.name+'.');
        focus(main.querySelector('.daily-alert h2, .dinner-recipe'),'start');
      });
    // The shared dialog lives under body, outside the panel's reading size.
    const dialog = detail.closest('dialog'), sizes = getComputedStyle(main);
    // Let the question scroll with the comparison. At high zoom it can fill
    // the whole dialog by itself. Keep the original heading for aria-labelledby.
    detail.prepend(...dialog.querySelectorAll(':scope > h2, :scope > p'));
    for (const key of ['--t-2','--t-3','--t-4']) dialog.style.setProperty(key,sizes.getPropertyValue(key));
  }
  // Keep the opener focused while preparing a dialog. Escape returns there.
  const previewButton = (label,fn) => h('button',{type:'button',class:'btn','aria-haspopup':'dialog',onclick:() => run(fn)},label);
  function replacements(p) {
    if (!p.choices.length) return ui.note('This is the only dinner that fits your answers for '+p.day+'.');
    // By kitchen, so that a long list can be found through.
    const alternatives = h('select',{class:'input'},h('option',{value:''},'Choose another dinner…'));
    const kitchens = new Map();
    for (const x of p.choices) kitchens.set(x.own ? 'Your recipes' : x.from,[...(kitchens.get(x.own ? 'Your recipes' : x.from) || []),x]);
    for (const [name,all] of [...kitchens].sort(([a],[b]) => (b === 'Your recipes')-(a === 'Your recipes') || a.localeCompare(b)))
      alternatives.append(h('optgroup',{label:name},all.map((x) => h('option',{value:String(x.id)},x.name+' · '+x.minutes+' min · '+about(x.cost)))));
    const see = previewButton('Preview',() => preview(p,{pick:+alternatives.value}));
    see.disabled = true;
    alternatives.onchange = () => { see.disabled = alternatives.value === ''; };
    return h('div',{class:'dinner-replace'},field('Something else for '+p.day,alternatives),see);
  }
  const shoppingItems = new Map(), queued = new Map();
  let checking = false;
  function pantry() {
    const section = main.querySelector('.dinner-pantry');
    if (!section || !comparing || state.pending) return;
    const matches = pantryMatches(state).filter(({meal}) => !quickOnly || meal.minutes <= 15);
    const rows = matches.map(({meal,fridge,checked,missing}) => {
      const see = action('View recipe',() => {
        chosen = meal.day;
        comparing = false;
        show(state);
        focus(main.querySelector('.dinner-recipe'),'start');
      });
      see.setAttribute('aria-label','View recipe for '+meal.name+' on '+meal.day);
      return h('div',{class:'pantry-match',role:'group','data-day':meal.day,'aria-label':meal.day+' · '+meal.name},
        plate(meal),
        h('div',{},h('h3',{},meal.name),h('small',{},meal.day+' · '+meal.minutes+' min · '+[fridge.length && fridge.length+' at home',checked.length && checked.length+' checked off'].filter(Boolean).join(' · ')),
          missing.length ? h('p',{},h('b',{},'Still on the list: '),missing.map((i) => i.quantity+' '+i.name).join(', ')) :
            h('strong',{},'You have everything for it')),
        see);
    });
    section.querySelector('.pantry-results').replaceChildren(...(rows.length ? rows : [
      h('p',{},'No dinner of this week takes 15 minutes or less.')]));
  }
  function compare(day) {
    if (state.pending) return say('Look over these dinners first.');
    if (day) { quickOnly = false; chosen = day; }
    comparing = true;
    side = 'week';
    show(state);
    focus(main.querySelector(day ? '.pantry-match[data-day="'+day+'"]' : '.dinner-pantry h2'),'start');
  }
  function focusAisle(aisle) {
    const heading = main.querySelector('.dinner-shopping h2');
    if (!aisle) return focus(heading,'start');
    const key = (s) => s.toLowerCase().replace('&','and');
    const target = [...main.querySelectorAll('.dinner-aisle:not([hidden]) h3')].find((el) => key(el.textContent) === key(aisle));
    if (!target) say(remainingOnly ? 'Nothing left to buy in that aisle.' : 'There are no items in that aisle this week.');
    focus(target || heading,'start');
  }
  function countItems() {
    const done = state.list.filter((x) => x.done).length, count = state.list.length;
    const shopping = main.querySelector('.dinner-shopping');
    const meter = shopping?.querySelector('progress');
    if (!meter) return;
    meter.value = done;
    meter.previousElementSibling.textContent = done === count ? 'List complete' : (count-done)+' of '+count+' left';
    meter.setAttribute('aria-valuetext',done+' of '+count+' checked');
    const filter = shopping.querySelector('.dinner-filter');
    if (filter) filter.setAttribute('aria-pressed',String(remainingOnly));
    const tip = shopping.querySelector('.voice-tip');
    if (tip) {
      const next = state.list.find((x) => !x.done);
      tip.textContent = next ? 'Say “check off '+next.name+'”, or tick it here.' : 'All of it is checked off. Uncheck an item to put it back on the list.';
    }
    for (const button of shopping.querySelectorAll('.dinner-export button')) button.disabled = count === done;
    const left = new Map();
    for (const item of state.list) {
      const control = shoppingItems.get(item.name);
      if (!control) continue;
      control.checked = queued.get(item.name) ?? item.done;
      control.parentElement.hidden = remainingOnly && item.done;
      if (!item.done) left.set(item.aisle,(left.get(item.aisle) || 0)+1);
    }
    for (const section of shopping.querySelectorAll('.dinner-aisle')) {
      const amount = left.get(section.dataset.aisle) || 0;
      section.hidden = remainingOnly && !amount;
      section.querySelector('.aisle-count').textContent = amount ? amount+' left' : 'Complete';
    }
    const jump = shopping.querySelector('select');
    if (jump) {
      jump.hidden = remainingOnly && left.size < 2;
      for (const option of jump.options) {
        if (!option.value) continue;
        option.hidden = option.disabled = remainingOnly && !left.has(option.value);
      }
    }
  }
  async function checkItem(name,done,spoken=false) {
    const matches = state.list.filter((x) => singular(x.name) === singular(name));
    if (matches.length !== 1) return say('Name one item exactly as it appears in your shopping list.');
    const [item] = matches, previous = document.activeElement;
    if (item.done !== done) state = await ask('check',{name:item.name,amount:item.amount,done});
    if (!alive()) return;
    const moved = previous !== document.activeElement;
    countItems();
    pantry();
    if (queued.size) return;
    say((done ? 'Checked off ' : 'Unchecked ')+item.name+'.');
    if (moved) return;
    // In the filtered view the checked control just disappeared. Keep the
    // keyboard in the aisle, or on the filter when the last item is done.
    const items = [...shoppingItems.values()], control = shoppingItems.get(item.name);
    const visible = (input) => !input.parentElement.hidden;
    const next = items.slice(items.indexOf(control)).find(visible) || items.findLast(visible);
    focus(next || main.querySelector('.dinner-filter'),spoken ? 'center' : 'nearest');
  }
  function queueCheck(item,control) {
    // A second click can arrive before the encrypted write resolves. Drain
    // the latest choice per item in order, restoring saved checks on errors.
    if (!checking && main.hasAttribute('aria-busy')) {
      control.checked = state.list.find((x) => x.name === item.name).done;
      return;
    }
    queued.set(item.name,control.checked);
    if (checking) return;
    run(async () => {
      checking = true;
      try {
        let failed;
        while (queued.size && alive()) {
          const [name,done] = queued.entries().next().value;
          queued.delete(name);
          // Each write is independent. A failed item should not silently
          // drop the rest of the checks made while it was saving.
          try { await checkItem(name,done); }
          catch (e) { failed ||= e; }
        }
        if (failed) throw failed;
      } finally {
        checking = false;
        queued.clear();
        if (alive() && state) countItems();
      }
    });
  }
  function shoppingList({card,list,total,pending,unpriced}) {
    const shopping = guided('shopping',h('section',{class:'card k-free dinner-shopping'},
      h('div',{class:'dinner-title'},h('h2',{},'Shopping list'),h('p',{},'About '+dollars(total)+' of your $'+card.budget+(total > card.budget ? '. That is over your budget.' : '.')+(unpriced ? ' '+unpriced+(unpriced === 1 ? ' item has' : ' items have')+' no price.' : '')))));
    if (!list.length) {
      shopping.append(h('p',{},'You have everything already.'));
      return shopping;
    }
    shopping.append(h('div',{class:'dinner-track'},h('small',{}),h('progress',{max:list.length,'aria-label':'Shopping list progress'})));
    const aisles = [...new Set(list.map((i) => i.aisle))];
    const jump = h('select',{class:'input','aria-label':'Jump to an aisle'},[['','Jump to an aisle…'],...aisles.map((a) => [a,a])].map(([value,label]) => h('option',{value},label)));
    jump.onchange = () => { if (jump.value) { focusAisle(jump.value); jump.value = ''; } };
    const filter = h('button',{type:'button',class:'btn dinner-filter',onclick:() => {
      remainingOnly = !remainingOnly;
      countItems();
    }},'Remaining only');
    if (!pending || aisles.length > 1) shopping.append(h('div',{class:'dinner-shopping-tools'},!pending && filter,aisles.length > 1 && jump));
    for (const aisle of aisles) {
      const section = h('section',{class:'dinner-aisle','data-aisle':aisle},
        h('div',{},h('h3',{},aisle),h('span',{class:'aisle-count'})));
      for (const item of list.filter((i) => i.aisle === aisle)) {
        const line = tick([h('span',{},item.name,item.uses && h('small',{},item.uses)),h('b',{},item.quantity)],item.done);
        const box = line.querySelector('input');
        shoppingItems.set(item.name,box);
        box.disabled = pending;
        box.onchange = () => queueCheck(item,box);
        section.append(line);
      }
      shopping.append(section);
    }
    if (!pending) shopping.append(h('p',{class:'dinner-hint voice-tip'}),h('div',{class:'daily-actions dinner-export'},
      action('Copy the list',async () => { await ask('copy'); say('Copied what is still to buy.'); }),
      action('Email me',async () => {
        const d = await ask('prepare');
        if (!alive()) return;
        confirm('Send to '+d.address+'?', 'Only what is still to buy is sent.', h('pre',{},d.text),'Send email',async () => {
          await ask('send',d.token); say('Shopping list sent.');
        });
      })),ui.note('Prices are my estimate for a US store, not your store’s.'));
    return shopping;
  }
  function toggleCard() {
    if (!editing) {
      editing = true;
      side = 'week';
      show(state);
      return focus(main.querySelector('.dinner-form select'));
    }
    const close = async () => {
      const latest = await ask('view');
      editing = false;
      show(latest);
      focus(main.querySelector('.daily-alert h2, .dish[aria-pressed=true]'));
    };
    if (!cardChanged) return close();
    confirm('Discard your changes?', 'Your answers stay as they were.', [],'Discard changes',close);
  }
  // Three questions, with an answer in each already, so that one press gives a week.
  function form({card:c,usual,kitchens,pending}) {
    const chips = (names,on,label) => h('div',{role:'group','aria-label':label,class:'dinner-chips'},names.map((n) => { const [value,words] = [n,n].flat(); return tick(names === DAYS ? n.slice(0,3) : words,on.includes(value)); }));
    const values = (box,names) => names.map((n) => [n].flat()[0]).filter((_,i) => box.children[i].querySelector('input').checked);
    const own = listed(c.allergies), known = (x) => usual.find((u) => u.toLowerCase() === x.toLowerCase());
    const allergies = chips(usual,own.map(known).filter(Boolean),'Common allergies');
    const others = ui.input({value:own.filter((x) => !known(x)).join(', '),maxlength:300,placeholder:'Mustard, celery',autocomplete:'off'});
    const dislikes = ui.input({value:c.dislikes,maxlength:300,placeholder:'Mushrooms, tuna',autocomplete:'off'});
    const servings = ui.select('How many people',Array.from({length:16},(_,i) => [i+1,people(i+1)]),c.servings);
    const minutes = ui.select('Time on weekdays',[...new Set([15,20,30,45,60,90,c.minutes])].sort((a,b) => a-b).map((n) => [n,'Up to '+n+' minutes']),c.minutes);
    const budget = ui.input({type:'number',min:1,max:2000,value:c.budget});
    const fridge = ui.input({value:c.fridge,maxlength:600,placeholder:'Spinach, rice, eggs',autocomplete:'off'});
    let diet = c.diet;
    const eats = ui.seg('What you eat',[['anything','Everything'],['pescatarian','Fish, no meat'],['vegetarian','Vegetarian'],['vegan','Vegan']],diet,(v) => { diet = v; cardChanged = true; });
    const tastes = chips(kitchens,c.tastes,'Cuisines');
    const days = chips(DAYS,c.days,'Evenings to cook');
    days.querySelectorAll('input').forEach((x,i) => x.setAttribute('aria-label',DAYS[i]));
    const GEARS = [['pan','Stove'],['oven','Oven'],['microwave','Microwave']], gear = chips(GEARS,c.gear,'What you cook with');
    const money = field('Grocery budget in dollars',budget), nights = field('Which evenings',days), extra = field('Anything else to keep out',others,'With commas between. I look through every ingredient and every step, also for what often hides, such as milk in bread.');
    const whole = (f) => { f.classList.add('k-whole'); return f; };
    const question = (n,title,text,...body) => h('section',{class:'card k-free dinner-question'},h('div',{class:'dinner-title'},h('h2',{},h('span',{class:'dinner-n','aria-hidden':'true'},n),title),text && h('p',{},text)),ui.fields(...body));
    const go = action('Plan dinners',async () => {
      money.wrong(budget.value && budget.checkValidity() ? '' : 'Write an amount from 1 to 2000.');
      if (!budget.value || !budget.checkValidity()) return budget.focus();
      const evenings = values(days,DAYS);
      nights.wrong(evenings.length ? '' : 'Choose at least one evening.');
      if (!evenings.length) return;
      let next;
      extra.wrong('');
      try {
        next = await ask('plan',{who:c.who,servings:+servings.value,diet,tastes:values(tastes,kitchens),dislikes:dislikes.value,
          allergies:[...values(allergies,usual),...listed(others.value)].join(', '),
          minutes:+minutes.value,budget:+budget.value,fridge:fridge.value,days:evenings,gear:values(gear,GEARS)});
      } catch (e) {
        if (/in English/.test(e.message)) return extra.wrong(e.message);
        throw e;
      }
      editing = false;
      show(next);
      focus(main.querySelector('.daily-alert h2, .dish[aria-pressed=true]'));
    },'flow');
    return h('div',{class:'dinner-form',oninput:() => { cardChanged = true; }},
      question('1','Who eats?','',guided('servings',field('How many people',servings)),guided('days',whole(nights))),
      question('2','What must stay out?','',guided('allergies',whole(field('Allergies',allergies))),whole(extra),whole(field('What you eat',eats)),whole(field('Foods to skip (if you like)',dislikes))),
      question('3','What do you like, and what is there?','',whole(field('Cuisines (if you like)',tastes)),guided('time',field('Time on weekdays',minutes)),money,
        guided('gear',whole(field('What do you cook with?',gear))),guided('fridge',whole(field('What do you have already?',fridge,'With commas between. I use it up first and leave it off the shopping list.')))),
      ui.acts({away:(editing || pending) && action('Cancel',toggleCard,'quiet'),main:go}),
      ui.note('Your answers stay on this PC, encrypted. Planning costs nothing.','safe'));
  }
  const own = shelf({ui,ask,h,run,say,field,show,state:() => state,
    days:(id) => (state.pending ? [] : state.plates.filter((p) => p.id !== id && p.choices.some((x) => x.id === id)).map((p) => p.day)),
    cook:(id,button) => ui.menu(button,state.plates.filter((p) => p.id !== id && p.choices.some((x) => x.id === id)).map((p) => ({text:p.day+', instead of '+p.name,run:() => { chosen = p.day; run(() => preview(p,{pick:id})); }}))),
  });
  function show(s, message) {
    state = s;
    cardChanged = false;
    delete el.dataset.cooking;
    step = -1;
    shoppingItems.clear();
    const { card: c, plates, total, pending, alerts, excluded, unknown } = s;
    if (!plates.length || pending) comparing = quickOnly = remainingOnly = false;
    if (pending) side = 'week';
    const selected = plates.find((p) => p.day === chosen) || plates[0], filling = side === 'week' && (editing || !plates.length);
    chosen = selected?.day;
    const planned = plates.length > 0 && !pending;
    main.replaceChildren(head('Dinner planner',
      plates.length ? [plates.length,plates.length === 1 ? 'dinner' : 'dinners','for',people(c.servings)+',','about',about(total),'of groceries.'].join(' ') : 'Three questions, and I plan your week with a shopping list. I know '+s.cookbook+' dinners.',
      planned && !editing && ui.acts({quiet:[action('Change my answers',toggleCard,'quiet')],other:action('Plan a new week',async () => {
        const next = await ask('fresh');
        side = 'week';
        show(next,next.pending ? '' : 'Here is another week.');
      })})));
    if (message) say(message);
    if (!editing && !pending) {
      const tabs = ui.tabs('Dinner planner',[['week',plates.length ? 'This week' : 'Plan a week'],['recipes','Your recipes',s.own.length]],side,(id) => { side = id; show(state); main.querySelector('.tabs [aria-current]').focus(); });
      main.append(h('div',{class:'dinner-bar'},tabs,planned && side === 'week' && ui.acts({other:[!comparing && action('What can I cook?',compare),Object.assign(action('Shopping list',() => focusAisle()),{className:'btn dinner-jump'})]})));
    }
    if (side === 'recipes') return own.draw(), main.append(own.el);
    if (filling) {
      if (!plates.length) main.append(h('div',{class:'dinner-first'},ui.example({art:plate({id:59,foods:['rice','salmon','avocado','cucumber','sesame seeds'],main:'fish'}),title:'A week for two',text:'Five dinners with their shopping list. It opens at once and costs nothing.',open:() => run(async () => show(await ask('example')))})));
      main.append(form(s));
      return;
    }
    if (s.example) main.append(h('section',{class:'card k-free daily-alert','data-guide':'review'},h('div',{class:'dinner-title'},h('h2',{},'This is an example'),
      h('p',{},'Five dinners for two people. Use this week as it is, or answer three questions for one of your own.')),
      ui.acts({away:action('Close the example',async () => show(await ask('discard')),'quiet'),other:action('Use this week',async () => show(await ask('accept'))),main:action('Plan my own',async () => { show(await ask('discard')); focus(main.querySelector('.dinner-form select')); },'flow')})));
    else if (pending) main.append(h('section',{class:'card k-free daily-alert','data-guide':'review'},h('div',{class:'dinner-title'},h('h2',{},'Look over these dinners'),
      h('p',{},'I left out every dish with ' + [...new Set([...alerts,...excluded])].join(', ') + '. Bought foods that often hide it count too. Check the ingredients of each evening before you use the plan.')),
      ui.acts({away:action('Discard',async () => { editing = false; show(await ask('discard')); },'quiet'),
        other:action('Change my answers',() => { editing = true; show(state); }),main:action('Use these dinners',async () => show(await ask('accept')),'flow')})));
    if (unknown?.length) main.append(ui.note('I don’t know “'+unknown.join('”, “')+'” as an allergy. I only leave out ingredients that are called exactly that.','bad'));
    if (s.stale) main.append(ui.note('This plan is more than a week old.','wait',ui.link('Plan a new week',() => run(async () => show(await ask('fresh'),'Here is another week.')))));
    if (comparing && !pending) {
      const done = action('Back to week',() => {
        comparing = false;
        show(state);
        focus(main.querySelector('.dish[aria-pressed=true]'));
      });
      main.append(h('section',{class:'card k-free dinner-pantry','aria-label':'What can I cook?'},
        h('div',{class:'daily-head'},h('div',{class:'dinner-title'},h('h2',{},'What can I cook?'),h('p',{},'The dinners of this week. First those with the least still to buy, by what you have at home and checked off.')),done),
        tick('15 minutes or less',quickOnly,(e) => { quickOnly = e.target.checked; pantry(); }),
        h('div',{class:'pantry-results','aria-live':'polite'})));
      pantry();
    }
    const moveDay = (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const days = [...e.currentTarget.children], i = days.indexOf(e.target);
      const index = {ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:days.length-1}[e.key];
      if (i !== -1 && days[index]) { e.preventDefault(); focus(days[index]); }
    };
    main.append(h('div',{class:'plates','data-guide':'plates',role:'group','aria-label':'Dinner days',onkeydown:moveDay},plates.map((p) => h('button',{class:'dish','aria-pressed':String(chosen === p.day), onclick:() => {
      chosen = p.day; show(state); focus(main.querySelector('.dish[aria-pressed=true]'));
    }},h('small',{},p.day), plate(p),h('b',{},p.name),h('span',{},p.minutes+' min · '+about(p.cost))))));
    const p = selected;
    const swap = previewButton('Swap',() => preview(p)), faster = previewButton('Faster',() => preview(p,{fast:true}));
    swap.disabled = !p.choices.length;
    faster.disabled = !p.choices.some((x) => x.minutes < p.minutes);
    if (faster.disabled) faster.title = 'This is already the quickest dinner for '+p.day+'.';
    const like = action('Like',async () => show(await ask('like',p.day)),'dinner-like');
    like.prepend(ui.icon('M12 20C8.5 17.2 3 13.3 3 8.9A4.7 4.7 0 0 1 12 6.7A4.7 4.7 0 0 1 21 8.9C21 13.3 15.5 17.2 12 20Z'));
    like.setAttribute('aria-pressed',String(p.liked));
    like.title = p.liked ? 'It comes up more often.' : 'Then it comes up more often.';
    const recipe = h('section',{class:'card k-free dinner-recipe','aria-label':p.name},
      h('div',{class:'dinner-intro'},h('div',{},h('h2',{},p.name),h('p',{},p.day+' · '+facts(p)))),
      h('div',{class:'dinner-do'},!pending && action('Start cooking',() => cooking(p,0),'flow'),swap,faster,!pending && like),
      h('div',{class:'dinner-ingredients','data-guide':'ingredients'},h('h3',{},'For '+people(c.servings)),items(p),ui.note(labelReminder,'wait')),
      h('div',{'data-guide':pending ? null : 'cooking'},h('h3',{},'How it goes'),ui.steps(p.steps)),
      replacements(p));
    main.append(h('div',{class:'dinner-pair'},recipe,shoppingList(s)));
    countItems();
    if (!pending) main.append(h('div',{class:'dinner-foot'},ui.note('Your answers, plan and recipes stay on this PC, encrypted.','safe'),
      action('Delete my plan and answers',() => confirm('Delete your plan and answers?', 'Your answers, likes and shopping list go from this PC. Your own recipes stay.',[],'Delete',async () => { chosen = null; show(await ask('clear')); }),'quiet')));
  }
  async function navigate({act,day,delta,name,done,aisle,read:aloud,remaining,fast}) {
    if (document.querySelector('dialog[open]')) return;
    if (side !== 'week') { side = 'week'; show(state); }
    if (act === 'card') {
      if (step >= 0) await ask('stop');
      if (!editing && state.plates.length) { editing = true; show(state); }
      return focus(main.querySelector('.dinner-form select'));
    }
    if (editing || !state.plates.length) {
      say(editing ? 'Finish your answers first.' : 'Answer the three questions first, then I plan your week.');
      return focus(main.querySelector('.dinner-form select'));
    }
    const plates = state.plates;
    const p = day ? plates.find((p) => p.day === day) :
      delta ? plates[plates.findIndex((p) => p.day === chosen)+delta] : selected();
    if (!p) return say(day ? day+' isn’t planned. Add it under “Change my answers”.' : 'That’s the end of the plan.');
    if (state.pending && (act === 'cook' || act === 'grocery' || aloud)) {
      say('Look over these dinners first.');
      return focus(main.querySelector('.daily-alert h2'));
    }
    if (step >= 0) {
      if (act === 'end') return leaveCooking();
      if (act === 'repeat') {
        focus(main.querySelector('.dinner-walk h2'),'center');
        return read(p,step);
      }
      if (act === 'next' || act === 'previous') return cooking(p,step+(act === 'next' ? 1 : -1));
      if (act === 'ingredients' && p.day === chosen) {
        const box = main.querySelector('details');
        box.open = true;
        focus(box.querySelector('summary'),'start');
        if (aloud) await read(p,'ingredients');
        return;
      }
    }
    if (!['show','plate','shopping','grocery','ingredients','cook','pantry','plan','replace'].includes(act)) return;
    if (step >= 0) await ask('stop');
    if (act === 'pantry') return compare(day);
    if (act === 'plan') {
      comparing = false;
      show(state);
      return focus(main.querySelector('.dish[aria-pressed=true]'),'start');
    }
    if (step >= 0 || chosen !== p.day) { chosen = p.day; show(state); }
    if (act === 'cook') return cooking(p,0);
    if (act === 'replace') {
      focus(main.querySelector('.dinner-recipe'),'start');
      return preview(p,{fast});
    }
    if (act === 'shopping') {
      if (typeof remaining === 'boolean' && !state.pending) { remainingOnly = remaining; countItems(); }
      return focusAisle(aisle);
    }
    if (act === 'grocery') return checkItem(name,done,true);
    if (act === 'ingredients') {
      focus(main.querySelector('.dinner-ingredients'),'start');
      if (aloud) await read(p,'ingredients');
      return;
    }
    focus(main.querySelector(act === 'plate' ? '.dinner-recipe' : '.dish[aria-pressed=true]'),'start');
  }
  on((data) => {
    // The busy guard normally ignores extra commands. Forget must remove
    // sensitive details immediately, even while a request is in flight.
    if (data?.cleared) {
      generation++;
      queued.clear();
      shoppingItems.clear();
      state = chosen = null;
      editing = cardChanged = false;
      side = 'week';
      main.replaceChildren();
      say('');
      document.querySelector('dialog[open] .daily-dialog')?.closest('dialog').dispatchEvent(new Event('cancel',{cancelable:true}));
      return ask('view').then((s) => { if (alive()) show(s); }).catch((e) => say(e.message));
    }
    if (!state) return;
    return run(async () => {
      if (data?.quick) return navigate(data.quick);
      if (cardChanged) return say('Your changes are still here. Choose “Plan dinners” to use them.');
      if (data?.proposed) {
        const found = await ask('proposed');
        if (!found) return;
        if (step >= 0) await ask('stop');
        editing = false;
        side = 'recipes';
        show(await ask('view'));
        return own.review(found);
      }
      if (step >= 0) await ask('stop');
      if (data?.day) chosen = data.day;
      editing = false;
      show(await ask('view'));
    });
  });
  await run(async () => show(await ask('view')));
  return leave;
}
