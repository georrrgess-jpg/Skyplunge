// Each plate is drawn from its ingredients, with a stable arrangement for each dish.
import { panel } from './daily.js';
const dollars = (n) => '$' + n.toFixed(2);
const greens = ['spinach','basil','broccoli','avocado','cucumber','lime','peas','zucchini'];
const labelReminder = 'Read the label on every product. Check ingredients and cross-contact before cooking.';
const singular = (s) => s.toLowerCase().trim().replace(/oes$/,'o').replace(/s$/,'');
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
function plate(recipe) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 260;
  canvas.setAttribute('aria-hidden','true');
  const ctx = canvas.getContext('2d');
  let seed = 31 + recipe.id;
  const rand = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  function dot(x,y,r,h,color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x,y,r,h,0,0,Math.PI*2); ctx.fill();
  }
  ctx.translate(130,130);
  dot(0,0,125,125,'#cdc9bc');
  dot(0,-4,124,124,'#fffbee');
  dot(0,-4,104,104,'#dedacf');
  dot(0,0,101,101,'#f5eddb');
  const food = recipe.foods.filter((k) => !['olive oil','cumin'].includes(k));
  const colors = { tomato:'#f05234', 'crushed tomatoes':'#df4528', carrot:'#f89726', pepper:'#f03722', 'black beans':'#693948', lentils:'#ac733a', corn:'#fec63c', feta:'#fffcf4', mozzarella:'#fdf4df', mushrooms:'#b38463', tuna:'#d78576', bread:'#bb692f', lemon:'#ffd02e', chickpeas:'#dfa852' };
  for (let i=0; i<105; i++) {
    const k = food[i % food.length], a = (i % food.length + rand() * 1.4) * Math.PI*2 / food.length, r = Math.sqrt(rand()) * 76;
    ctx.save(); ctx.translate(r*Math.cos(a),r*Math.sin(a)); ctx.rotate(rand()*6);
    const leaf = greens.includes(k);
    const w = k === 'peas' || k === 'rice' ? 7 : leaf ? 23 : k === 'pasta' ? 20 : 9+rand()*8;
    const height = k === 'rice' ? 3 : k === 'peas' ? 7 : leaf ? 12 : w * .72;
    dot(1,3,w+1,height+1,'#67402646');
    const color = leaf ? (rand()>.5 ? '#43874b' : '#7bb548') : colors[k] || ({tofu:'#ffefc6','sweet potato':'#fd8e32',onion:'#f5d1e6',rice:'#fff9e4'})[k] || '#f1c471';
    if (['tofu','potato','sweet potato','feta'].includes(k)) {
      ctx.fillStyle = color;
      ctx.fillRect(-w*.77,-height*.77,w*1.54,height*1.54);
    } else dot(0,0,w,height,color);
    dot(-3,-3,w*.55,leaf ? 1.3 : 3,'#fff6bc66');
    if (k === 'tomato' || k === 'cucumber') dot(0,0,w*.65,height*.72,'#fff0a55c');
    ctx.restore();
  }
  return canvas;
}
export async function mount(el, opts) {
  const { ask:request,h,main,action,row,say,field,input,select,tick,confirm,leave,on,run,alive } = await panel(el,opts,'dinner');
  let state, chosen, editing = false, cardChanged = false, step = -1;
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
    if (!node.hasAttribute('tabindex') && !node.matches('button, input')) node.tabIndex = -1;
    node.focus({preventScroll:true});
    node.scrollIntoView({block,inline:'nearest'});
  }
  function items(p) {
    return h('ul',{class:'dinner-items'},p.items.map((i) => h('li',{},
      h('span',{},i.name, i.have && h('em',{},'On hand')),h('b',{},i.quantity))));
  }
  function read(p,index,automatic = false) {
    return ask('read',{day:p.day,id:p.id,step:index,automatic});
  }
  function timer(p) {
    return !!p.timer && action('Start '+p.timer+' min timer',async () => say(await ask('timer',p.day)));
  }
  async function leaveCooking() {
    await ask('stop');
    show(state);
    focus(main.querySelector('.dinner-recipe'),'start');
  }
  async function cooking(p,index) {
    if (state.pending) return say('Review and accept the proposed plates first.');
    if (index < 0 || index >= p.steps.length) return say(index < 0 ? 'You’re at the first step.' : 'That’s the last step. Choose Done when you’re finished.');
    step = index;
    el.dataset.cooking = 'true';
    const last = step === p.steps.length-1;
    const position = 'Step '+(step+1)+' of '+p.steps.length;
    const heading = h('h2',{tabindex:-1},p.steps[step]);
    const previous = action('Previous',() => cooking(p,step-1));
    previous.disabled = step === 0;
    const current = h('section',{class:'daily-box dinner-walk','aria-label':p.name},
      h('div',{class:'dinner-intro'},plate(p),h('div',{},h('small',{},p.day+' · '+p.minutes+' min'),h('h1',{},p.name),
        h('p',{},state.card.servings+' servings · '+p.gear))),
      h('p',{class:'read-label'},labelReminder),
      h('div',{class:'dinner-track'},h('small',{},position),h('progress',{value:step+1,max:p.steps.length,'aria-label':'Recipe progress'})),
      heading,
      row(previous,action('Repeat step',() => read(p,step)),action(last ? 'Done' : 'Next step',() => last ? leaveCooking() : cooking(p,step+1),'flow')),
      row(timer(p),action('Stop reading',() => ask('stop'),'quiet'),action('Exit recipe',leaveCooking,'quiet')),
      h('details',{},h('summary',{},'Ingredients · '+p.items.length),items(p),action('Read ingredients',() => read(p,'ingredients'))),
      h('p',{class:'dinner-hint voice-tip'},'Say “next step”, “previous step” or “repeat this step”.'));
    main.replaceChildren(current);
    focus(heading,'center');
    await read(p,step,true);
  }
  // The same comparison is used for Swap, Faster and a hand-picked plate.
  // Nothing changes on disk while choosing or cancelling a replacement.
  async function preview(p,choice = {}) {
    if (!p.choices.length) return say('No other dinners match your home card for '+p.day+'.');
    if (choice.fast && !p.choices.some((x) => x.minutes < p.minutes)) return say('This is already the quickest option for '+p.day+'.');
    const {meal,list,total,revision} = await ask('preview',{day:p.day,id:p.id,revision:state.revision,...choice});
    if (!alive() || chosen !== p.day || document.querySelector('dialog[open]')) return;
    const before = new Map(state.list.map((x) => [x.name,x]));
    const added = list.filter((x) => !before.has(x.name));
    const removed = state.list.filter((x) => !list.some((y) => y.name === x.name));
    const changed = list.filter((x) => before.has(x.name) && before.get(x.name).amount !== x.amount);
    const cost = Math.round(total*100)-Math.round(state.total*100);
    const difference = cost ? dollars(Math.abs(cost)/100)+(cost > 0 ? ' more' : ' less') : 'same cost';
    const line = (title,rows) => !!rows.length && h('p',{},h('b',{},title+' · '),rows.join(', '));
    const detail = h('div',{class:'dinner-preview',role:'region','aria-label':'Replacement details',tabindex:0},
      h('div',{class:'dinner-intro'},plate(meal),
        h('div',{},h('h3',{},meal.name),h('p',{},meal.minutes+' min · '+meal.gear+' · ~'+dollars(meal.cost)))),
      line('Ingredients',meal.items.map((x) => x.name+' ('+x.quantity+(x.have ? ', on hand' : '')+')')),
      h('p',{},labelReminder),
      h('div',{class:'dinner-impact'},
        h('b',{},'Week estimate · '+dollars(total)+' ('+difference+')'),
        total > state.card.budget && h('strong',{},dollars(total-state.card.budget)+' over budget'),
        line('Add to list',added.map((x) => x.name)),
        line('Remove from list',removed.map((x) => x.name)),
        line('New amounts',changed.map((x) => x.name+' ('+x.quantity+')')),
        line('Will be unchecked',changed.filter((x) => before.get(x.name).done).map((x) => x.name)),
        !added.length && !removed.length && !changed.length && h('p',{},'Shopping list unchanged.')));
    confirm('Change '+p.day+'’s dinner?', 'Replace '+p.name+' ('+p.minutes+' min) with this dish?', detail,
      state.pending ? 'Update proposal' : 'Replace dinner',async () => {
        const next = await ask('replace',{day:p.day,pick:meal.id,revision});
        show(next,next.pending ? 'Review your proposed plates before cooking.' : p.day+' is now '+meal.name+'.');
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
    if (!p.choices.length) return h('p',{},'This is the only dinner that fits your home card for '+p.day+'.');
    const alternatives = select([['','Choose a replacement…'],...p.choices.map((x) => [x.id,x.name+' · '+x.minutes+' min · ~'+dollars(x.cost)])],'');
    const see = previewButton('Preview',() => preview(p,{pick:+alternatives.value}));
    see.disabled = true;
    alternatives.onchange = () => { see.disabled = alternatives.value === ''; };
    return h('div',{class:'dinner-replace'},field('Replace '+p.day,alternatives),see);
  }
  const shoppingItems = new Map(), queued = new Map();
  let checking = false;
  function pantry() {
    const section = main.querySelector('.dinner-pantry');
    if (!section || !comparing || state.pending) return;
    const matches = pantryMatches(state).filter(({meal}) => !quickOnly || meal.minutes <= 15);
    const rows = matches.map(({meal,fridge,checked,missing}) => {
      const counts = [fridge.length+' on hand',checked.length+' checked off'].join(' · ');
      const see = action('View recipe',() => {
        chosen = meal.day;
        comparing = false;
        show(state);
        focus(main.querySelector('.dinner-recipe'),'start');
      });
      see.setAttribute('aria-label','View recipe for '+meal.name+' on '+meal.day);
      return h('div',{class:'pantry-match',role:'group','data-day':meal.day,'aria-label':meal.day+' · '+meal.name},
        h('div',{},h('small',{},meal.day+' · '+meal.minutes+' min'),h('h3',{},meal.name),
          h('p',{},counts),missing.length ? h('p',{},h('b',{},'Still on the list · '),missing.map((i) => i.quantity+' '+i.name).join(', ')) :
            h('strong',{},'All ingredients marked')),
        see);
    });
    section.querySelector('.pantry-results').replaceChildren(...(rows.length ? rows : [
      h('p',{},'No planned meals take 15 minutes or less. Clear the time filter to see the full week.')]));
  }
  function compare(day) {
    if (state.pending) return say('Review your proposed dinners first.');
    if (day) { quickOnly = false; chosen = day; }
    comparing = true;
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
      tip.textContent = next ? 'Try “check off '+next.name+'” or “untick '+next.name+'”.' : 'All items checked. You can uncheck any item to put it back on the list.';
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
  function shoppingList({card,list,total,pending}) {
    const shopping = h('section',{class:'daily-box dinner-shopping','data-guide':'shopping'},
      h('h2',{},'Shopping list'),h('p',{},dollars(total)+' estimated · '+dollars(card.budget)+' budget' + (total > card.budget ? ' · Over budget' : '')));
    if (!list.length) {
      shopping.append(h('p',{},'You have everything listed.'));
      return shopping;
    }
    shopping.append(h('div',{class:'dinner-track'},h('small',{}),h('progress',{max:list.length,'aria-label':'Shopping list progress'})));
    const aisles = [...new Set(list.map((i) => i.aisle))];
    const jump = select([['','Jump to an aisle…'],...aisles.map((a) => [a,a])],'');
    jump.setAttribute('aria-label','Jump to an aisle');
    jump.onchange = () => { if (jump.value) { focusAisle(jump.value); jump.value = ''; } };
    const filter = h('button',{type:'button',class:'btn dinner-filter',onclick:() => {
      remainingOnly = !remainingOnly;
      countItems();
    }},'Remaining only');
    if (!pending || aisles.length > 1) shopping.append(h('div',{class:'dinner-shopping-tools'},!pending && filter,aisles.length > 1 && jump));
    if (!pending) shopping.append(h('p',{class:'dinner-hint voice-tip'}));
    for (const aisle of aisles) {
      const section = h('section',{class:'dinner-aisle','data-aisle':aisle},
        h('div',{},h('h3',{},aisle),h('span',{class:'aisle-count'})));
      for (const item of list.filter((i) => i.aisle === aisle)) {
        const line = tick([h('span',{},item.name),h('b',{},item.quantity)],item.done);
        const box = line.querySelector('input');
        shoppingItems.set(item.name,box);
        box.disabled = pending;
        box.onchange = () => queueCheck(item,box);
        section.append(line);
      }
      shopping.append(section);
    }
    if (!pending) shopping.append(h('div',{class:'daily-actions dinner-export'},
      action('Copy unchecked',async () => { await ask('copy'); say('Copied the remaining items.'); }),
      action('Email me',async () => {
        const d = await ask('prepare');
        if (!alive()) return;
        confirm('Send to '+d.address+'?', 'Only the remaining items will be sent.', h('pre',{},d.text),'Send email',async () => {
          await ask('send',d.token); say('Shopping list sent.');
        });
      })));
    return shopping;
  }
  function toggleCard() {
    if (!editing) {
      editing = true;
      show(state);
      return focus(main.querySelector('.daily-grid input'));
    }
    const close = async () => {
      const latest = await ask('view');
      editing = false;
      show(latest);
      focus(main.querySelector('.daily-alert h2, .dish[aria-pressed=true]'));
    };
    if (!cardChanged) return close();
    confirm('Discard your edits?', 'The changes to your home card will be lost.', [],'Discard edits',close);
  }
  function show(s, message) {
    state = s;
    cardChanged = false;
    delete el.dataset.cooking;
    step = -1;
    shoppingItems.clear();
    const { card: c, plates, total, pending, alerts, excluded } = s;
    if (!plates.length || pending) comparing = quickOnly = remainingOnly = false;
    const selected = plates.find((p) => p.day === chosen) || plates[0];
    chosen = selected?.day;
    const header = h('header', { class:'daily-head' }, h('div',{},h('small',{},'AT HOME'),h('h1',{},'Dinner planner'),
      h('p',{}, plates.length ? plates.length + (plates.length === 1 ? ' dinner · ' : ' dinners · ') + c.servings + ' servings each · ' + dollars(total) + ' estimated' : 'Start with what you have. Pick the nights you want to cook.')),
      plates.length && (!pending || editing) ? row(!editing && !comparing && action('What can I cook?',compare,'flow'),
        !editing && action('Shopping list',() => focusAisle()),
        action(editing ? 'Close card' : 'Edit home card',toggleCard)) : null);
    main.replaceChildren(header);
    if (message) say(message);
    if (editing || !plates.length) {
      const who = input(c.who,{placeholder:'Two adults, one child',maxlength:100}), servings = input(c.servings,{type:'number',min:1,max:16}),
        dislikes = input(c.dislikes,{placeholder:'Mushrooms, tuna'}), allergies = input(c.allergies,{placeholder:'Milk, sesame, peanuts',maxlength:450}),
        fridge = input(c.fridge,{placeholder:'Spinach, avocado, tomatoes',maxlength:600}), minutes = input(c.minutes,{type:'number',min:5,max:120}),
        budget = input(c.budget,{type:'number',min:1,max:2000});
      const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
      const gear = ['pan','microwave','oven'];
      const checks = (names, selected, title) => h('div',{role:'group','aria-label':title,class:'daily-actions'},names.map((n) => tick(n,selected.includes(n))));
      const daysBox = checks(days,c.days,'Dinner days'), kitchen = checks(gear,c.gear,'Kitchen gear');
      const values = (box,names) => names.filter((n,i) => box.children[i].querySelector('input').checked);
      main.append(h('section',{class:'daily-box',oninput:() => {cardChanged = true;}},h('h2',{},'Home card'),h('div',{class:'daily-grid'},
        guided('servings',field('Who eats',who)),field('Total servings',servings),field('Dislikes',dislikes),guided('allergies',field('Allergies · comma-separated names',allergies)),
        guided('time',field('Weeknight minutes',minutes)),field('Budget for these days · USD',budget)),
        h('h3',{},'Kitchen gear · a bowl is assumed'), guided('gear',kitchen),h('h3',{},'Dinner days'),guided('days',daysBox),
        guided('fridge',field('What’s on hand? Use commas. Listed foods count as fully stocked.',fridge)),
        h('p',{},'Saved encrypted on this PC. The local checker knows common English ingredient names and some aliases. Always read product labels and check for cross-contact.'),
        action('Plan dinners',async () => {
          for (const n of [servings,minutes,budget]) if (!n.value || !n.reportValidity()) return say('Check the serving, time and budget fields.');
          const next = await ask('plan',{who:who.value,servings:+servings.value,dislikes:dislikes.value,allergies:allergies.value,
            minutes:+minutes.value,budget:+budget.value,fridge:fridge.value,days:values(daysBox,days),gear:values(kitchen,gear)});
          editing = false;
          show(next);
          focus(main.querySelector('.daily-alert h2, .dish[aria-pressed=true]'));
        },'flow')));
    }
    if (editing) return;
    if (pending) main.append(h('section',{class:'daily-box daily-alert','data-guide':'review'}, h('h2',{},'Use these replacements?'),
      h('p',{},'I excluded dishes with ' + [...new Set([...alerts,...excluded])].join(', ') + '. Review the proposed plates and their ingredients.'),
      row(action('Use these plates',async () => show(await ask('accept')),'flow'),action('Change the card',() => { editing = true; show(state); }),
        action('Discard',async () => { editing = false; show(await ask('discard')); }))));
    if (plates.length) {
      if (comparing && !pending) {
        const done = action('Back to week',() => {
          comparing = false;
          show(state);
          focus(main.querySelector('.dish[aria-pressed=true]'));
        });
        main.append(h('section',{class:'daily-box dinner-pantry','aria-label':'Pantry match'},
          h('div',{class:'daily-head'},h('h2',{},'Pantry match'),done),
          h('p',{},'Your planned dinners, sorted by fewest unchecked items and then by cooking time. I count foods you marked on hand or checked off. Check your actual supply and product labels.'),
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
      }},h('small',{},p.day), plate(p),h('b',{},p.name),h('span',{},p.minutes+' min · ~'+dollars(p.cost))))));
      const p = selected;
      const swap = previewButton('Swap',() => preview(p)), faster = previewButton('Faster',() => preview(p,{fast:true}));
      swap.disabled = !p.choices.length;
      faster.disabled = !p.choices.some((x) => x.minutes < p.minutes);
      if (faster.disabled) faster.title = 'This is already the quickest option for '+p.day+'.';
      const controls = row(swap,faster,
        action(p.liked ? '♥ Liked' : '♡ Like',async () => show(await ask('like',p.day))));
      const ingredients = h('div',{class:'dinner-ingredients','data-guide':'ingredients'},h('h3',{},'Ingredients'),items(p),
        h('p',{class:'read-label'},labelReminder));
      const recipe = h('section',{class:'daily-box dinner-recipe','aria-label':p.name},h('small',{},p.day + ' · ' + p.gear),h('h2',{},p.name),
        !pending && row(action('Start cooking',() => cooking(p,0),'flow'),action('Read ingredients',() => read(p,'ingredients'),'quiet')),
        !pending && controls, replacements(p),ingredients,
        h('ol',{'data-guide':pending ? null : 'cooking'},p.steps.map((line) => h('li',{},line))),
        !pending && row(action('Let’s cook',async () => say(await ask('cook',p.day))),timer(p)),
        !pending && h('p',{},'“Let’s cook” opens the ingredients and steps as desktop checklists.'));
      main.append(h('div',{class:'daily-pair'},recipe,shoppingList(s)));
      countItems();
    }
    if (plates.length) main.append(action('Forget my planner',() => confirm('Forget the planner?', 'Remove your home card, likes and list from this PC.',[],'Forget',async () => show(await ask('clear'))),'quiet'));
  }
  async function navigate({act,day,delta,name,done,aisle,read:aloud,remaining,fast}) {
    if (document.querySelector('dialog[open]')) return;
    if (act === 'card') {
      if (step >= 0) await ask('stop');
      if (!editing && state.plates.length) { editing = true; show(state); }
      return focus(main.querySelector('.daily-grid input'));
    }
    if (editing || !state.plates.length) {
      say(editing ? 'Finish editing your home card first.' : 'Choose your dinner days and plan your first week.');
      return focus(main.querySelector('.daily-grid input'));
    }
    const plates = state.plates;
    const p = day ? plates.find((p) => p.day === day) :
      delta ? plates[plates.findIndex((p) => p.day === chosen)+delta] : selected();
    if (!p) return say(day ? day+' isn’t planned. Select it in your home card.' : 'That’s the end of the plan.');
    if (state.pending && (act === 'cook' || act === 'grocery' || aloud)) {
      say('Review and accept your plates first.');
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
      main.replaceChildren();
      say('');
      document.querySelector('dialog[open] .daily-dialog')?.closest('dialog').dispatchEvent(new Event('cancel',{cancelable:true}));
      return ask('view').then((s) => { if (alive()) show(s); }).catch((e) => say(e.message));
    }
    if (!state) return;
    return run(async () => {
      if (data?.quick) return navigate(data.quick);
      if (cardChanged) return say('Your edits are still here. Choose Plan dinners to use this card.');
      if (step >= 0) await ask('stop');
      if (data?.day) chosen = data.day;
      editing = false;
      show(await ask('view'));
    });
  });
  await run(async () => show(await ask('view')));
  return leave;
}
