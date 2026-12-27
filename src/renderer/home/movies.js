// A private screening room. Each poster has a second face with the reasons
// for this household. No artwork, fonts or tracking pixels leave the PC.
import { panel } from './daily.js';

function illustration(type) {
  const wide = type === 'cinema', width = wide ? 520 : 280;
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 '+width+' 200');
  if (!wide) svg.setAttribute('preserveAspectRatio','xMidYMid slice');
  svg.setAttribute('aria-hidden','true');
  function paint(tag, attrs) {
    const node = document.createElementNS(svg.namespaceURI,tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    svg.append(node);
    return node;
  }
  const ink = '#101329', ivory = '#fff2c5', red = '#ff785d';
  const path = (d,fill) => paint('path',{d,fill});
  const line = (d,stroke,w = 1) => paint('path',{d,stroke,'stroke-width':w,fill:'none'});
  const dot = (cx,cy,r,fill) => paint('circle',{cx,cy,r,fill});
  const rect = (x,y,w,h,fill) => paint('rect',{x,y,width:w,height:h,fill});
  for (let i = 0; i < 44; i++) {
    const x = (i*i*43+27)%width, y = (i*53)%107;
    if (i%10) dot(x,y,.45+(i%3)/4,'#fff7');
    else path('M'+x+' '+y+'l1.3 5 4 1-4 1-1.3 5-1.3-5-4-1 4-1Z',ivory);
  }
  const skyline = (color,offset,depth) => {
    for (let i = 0; i < 25; i++) {
      const x = i*width/24-5, y = offset + (i*37+i*i*5)%depth;
      rect(x,y,width/24+1,200-y,color);
      rect(x+2,y-4,width/24-5,5,color);
      if (i%4 === 0) rect(x+4,y-15,1,16,color);
      for (let j = 0; j < 6; j++) {
        if ((i+j)%3) rect(x+3+(j%2)*5,y+4+8*Math.floor(j/2),2,3,(i+j)%4 ? '#ffe9a940' : '#ffd086');
      }
    }
  };
  if (wide) {
    path('M300 166 40 -10H162L306 166','#fff4bc2a').classList.add('mn-west');
    path('M429 174 550 -90H628L435 174','#fff4bc2a').classList.add('mn-east');
    dot(206,72,31,'#ffd7a5');
    skyline('#372f56',95,48);
    skyline('#181936',129,56);
    // A deco theatre with a scalloped, backlit marquee.
    path('M283 200V93h25V72h22V48h56V72h22V93h25V200Z',ink);
    line('M290 200V100h25V79h22V55h42V79h22V100h25V200',red,3);
    rect(347,22,22,86,'#ff6b54');
    rect(351,25,14,83,ink);
    for (const y of [35,49,63,77,91]) dot(358,y,4,ivory);
    rect(300,156,116,44,'#803248');
    for (const x of [312,335,358,381]) {
      rect(x,160,22,42,ink);
      rect(x+3,164,16,19,'#ffaf68');
      rect(x+5,168,12,15,'#b5554c');
    }
    path('M254 104H462L446 156H270Z','#ab3946');
    path('M257 109H459L447 146H269Z','#ff9761');
    path('M265 115H451L443 140H273Z',ivory);
    for (let i = 0; i < 21; i++) {
      dot(268+9*i,109,2,ivory).classList.add('mn-bulb');
      if (i < 19) dot(439-9*i,146,2,ivory).classList.add('mn-bulb');
    }
    const sign = paint('text',{x:359,y:134,fill:'#70213d','font-family':'Onest, sans-serif','font-size':17,'font-weight':850,'letter-spacing':5,'text-anchor':'middle'});
    sign.textContent = 'CINEMA';
    path('M0 196 155 176 291 195 493 187 533 183V200H0Z',ink);
  } else if (type === 'alpine') {
    dot(174,83,48,ivory);
    path('M0 88 45 65 88 102 137 74 182 118 245 84 280 105V200H0Z','#c9484a');
    path('M0 118 51 98 98 125 161 96 206 114 280 80V200H0Z','#77294a');
    path('M0 104 Q107 140 154 158L280 112V200H0Z','#321f3b');
    for (let i = 0; i < 28; i++) {
      const x = i*11, y = 72 + Math.sin(i/8)*70 + (i*9)%24;
      path('M'+x+' '+y+'l-8 20h4l-9 15h6l-10 16h15v50h5v-50h15l-10-16h6l-9-15h4Z',ink);
    }
  } else if (type === 'sea') {
    dot(107,83,32,'#f9f6ca');
    path('M194 67 0 50V104L194 73Z','#ffffe760');
    rect(0,124,280,76,'#136573');
    for (let i = 0; i < 30; i++) rect(68+((i*i*65)%72),127+i*2,12+i%17,.8,'#f9f6caa9');
    path('M185 130 193 72H206L212 130Z',ivory);
    path('M191 85H207L209 98H189ZM186 63 199 52 213 63Z',red);
    rect(190,64,19,11,ink);
    rect(194,65,11,9,ivory);
    path('M0 164 76 175 137 160 155 134 175 126 210 118 242 130 280 99V200H0Z',ink);
    path('M39 130 79 130 71 138H48Z',ink);
    path('M61 91V127H44ZM64 99V127H78Z',ivory);
    line('M122 45q6 -2 10 4q4 -6 10 -4M145 35q5 0 8 3q4 -5 8 -4',ink,1.5);
  } else {
    dot(135,79,44,'#ffd1cd');
    paint('ellipse',{cx:135,cy:79,rx:85,ry:12,fill:'none',stroke:'#fff5e7','stroke-width':3,transform:'rotate(-22 135 79)'});
    dot(134,69,34,'#ffd1cd');
    dot(184,43,6,'#ffbc85');
    skyline('#622f82',105,49);
    skyline('#261d48',124,51);
    path('M0 143 75 174 139 169 280 135V200H0Z',ink);
  }
  return svg;
}

export async function mount(el,opts) {
  const { ask, h, main, run, action, row, say, field, input, select, tick, confirm, leave, on, alive } = await panel(el,opts,'movies');
  let state;
  const tag = (text) => h('small',{},text);
  const title = (text) => h('h2',{tabindex:'-1'},text);
  const hint = (text) => h('p',{},text);
  const box = (...body) => h('section',{class:'daily-box'},...body);
  const send = async (act,value,i) => show(await ask('act',{act,value,i,revision:state.revision}));
  const button = (label,act,value,cls = '',i) => action(label,() => send(act,value,i),cls);
  const back = () => button('Back','back',null,'quiet');
  const face = (s) => h('header',{class:'mn-screen'+(s.stage === 'cards' ? ' mn-short' : '')},
    illustration('cinema'),h('div',{},h('span',{},s.stage === 'playing' ? 'NOW SHOWING' : 'ONE NIGHT ONLY'),
      h('h1',{tabindex:'-1'},'Movie ',h('em',{},'Night'))));
  function audience(s) {
    const seats = h('div',{class:'mn-seats'});
    const levels = [[-1,'Set age'],[18,'Adult'],...Array.from({length:18},(_,i) => [i,'Up to '+i])];
    const add = ({name = '',age = 18} = {}, focus = false) => {
      const who = input(name,{placeholder:'Name',maxlength:32,'aria-label':'Viewer name'});
      const limit = select(levels,age);
      limit.setAttribute('aria-label','Age limit');
      const remove = h('button',{type:'button',class:'btn quiet','aria-label':'Remove viewer',onclick:() => {
        seat.remove();
        if (!seats.childElementCount) add({},true);
        else seats.lastChild.querySelector('input').focus();
      }},'×');
      const seat = h('div',{class:'mn-seat'},who,limit,remove);
      seats.append(seat);
      if (focus) who.focus();
    };
    const allowed = () => seats.childElementCount < 8 || say('Choose up to eight people tonight.');
    const solo = () => { seats.replaceChildren(); add({name:'Me'},true); };
    const group = s.profile.people.length ? s.profile.people : [{}];
    group.slice(0,8).forEach((person) => add(person));
    const extras = (s.known || []).filter((person) => !group.some((p) => p.name === person.name));
    const country = select([['','Choose country'],...s.countries],s.profile.country);
    const services = s.services.map((name) => tick(name,s.profile.services.includes(name)));
    const seen = h('textarea',{class:'input',spellcheck:false,autocomplete:'off',placeholder:'One title per line'},s.profile.seen.join('\n'));
    const profile = () => {
      const people = [...seats.children].map((seat) => ({ name:seat.firstChild.value,age:Number(seat.querySelector('select').value) }));
      return {people,country:country.value,services:s.services.filter((_,i) => services[i].firstChild.checked),seen:seen.value.split(/\r?\n/)};
    };
    const start = () => send('group',profile());
    const sync = () => ask('draft',{revision:s.revision,profile:profile()}).catch((e) => say(e.message));
    const groupBox = box(tag('01   /   Guests'),title('Who’s watching?'),
      hint('Set a limit for each child. Every pick must fit the youngest viewer.'),seats,
      row(action('+ Add viewer',() => { if (allowed()) add({},true); }),action('Just me',solo,'quiet')),
      extras.length > 0 && row(...extras.map((person) => action('+ '+person.name,() => {
        if (allowed()) add(person,true);
      }))),
      h('details',{},h('summary',{},'Already seen'+(s.profile.seen.length ? ' · '+s.profile.seen.length : '')),
        field('Skip these titles',seen)));
    const streams = box(tag('02   /   Streaming'),title('Where can we watch?'),field('Country',country),
      h('div',{class:'mn-services',role:'group','aria-label':'Your services'},services));
    return [h('div',{class:'daily-grid mn-group',oninput:sync,onclick:(event) => {
      if (event.target.closest('button')) sync();
    }},groupBox,streams),
      h('div',{class:'mn-bottom'},hint('Three quick questions each. Say your answers or tap a choice.'),action('Continue',start,'flow'))];
  }
  function consent(s) {
    const {people,country,services} = s.profile;
    const names = people.map(({name,age}) => h('span',{},name+' · '+(age < 18 ? 'Up to '+age : 'Adult')));
    return box(tag('Tonight’s guest list'),h('div',{class:'mn-guest-list'},names),
      hint(country+'   /   '+services.join('  ·  ')),
      title(s.enabled ? 'Remember this for next time?' : 'Memory is off'),
      hint(s.enabled ? 'With a yes, I’ll encrypt names, age limits, country, services, watched titles and your morning ratings on this PC. You can forget them here.' :
        'I’ll keep this night in memory only while Bob stays open.'),
      hint('OpenAI receives answers, age limits, services, country and recent viewing history and ratings, without viewer names. JustWatch and Apple receive suggested titles and country to check the details.'),
      row(back(),button('Just tonight','consent',false),s.enabled && button('Yes, remember','consent',true,'flow')));
  }
  function survey(s) {
    const q = s.question;
    return box(h('div',{class:'mn-bottom'},tag('Question '+q.step+' of '+q.total),
      h('progress',{max:q.total,value:q.step,'aria-label':'Question progress'})),
    h('div',{class:'mn-ask'},h('span',{},q.name),title(q.ask)),
    h('div',{class:'mn-options'},q.choices.map(([id,label]) => button(label,'answer',id))),
    h('div',{class:'mn-bottom'},back(),hint('Say an answer or tap a choice.')));
  }
  function poster(s,m,i) {
    const style = ['alpine','sea','orbit'][i], number = '0'+(i+1);
    const front = h('span',{class:'mn-front'},illustration(style),
      h('span',{class:'mn-index'},number+'  /  '+(m.kind === 'series' ? 'Series' : 'Film')),
      h('strong',{},m.title),h('span',{class:'mn-turn'},'Why this one?  ↻'));
    const reverse = h('span',{class:'mn-reverse'},h('b',{},m.title),
      m.reasons.map((reason,j) => h('span',{},h('b',{},s.people[j]+'  '),reason)),
      h('span',{class:'mn-credits'},'Checked in '+s.country+' · '+m.hosts.join(' · ')),
      h('span',{class:'mn-turn'},'Show poster  ↻'));
    const turn = h('button',{type:'button',class:'mn-turner',onclick:() => run(() => send('select',null,i))},
      h('span',{class:'mn-reel'},front,reverse));
    const article = h('article',{class:'mn-pick mn-'+style,'aria-label':'Card '+(i+1)+', '+m.title},
      turn,h('div',{class:'mn-stub'},h('div',{class:'mn-meta'},
        h('span',{},String(m.year)),h('b',{},String(m.rating)),h('span',{},m.minutes+' min'+(m.kind === 'series' ? ' / ep' : ''))),
      m.verified ? button('Open '+m.service,'pick',null,'flow',i) :
        h('p',{class:'mn-unknown'},'I couldn’t confirm where it’s showing on your services.'),
      h('div',{class:'mn-replace'},[['seen','Seen it'],['shorter','Too long'],['older','Something older']].map(([id,label]) => {
        const swap = button(label,'swap',id,'quiet',i);
        swap.setAttribute('aria-label',label+' · '+m.title);
        return swap;
      }))));
    return article;
  }
  function mark(s) {
    main.querySelectorAll('.mn-pick').forEach((article,i) => {
      const flipped = s.flipped === i;
      article.classList.toggle('mn-chosen',i === s.selected);
      article.classList.toggle('mn-turned',flipped);
      article.querySelector('.mn-turner').setAttribute('aria-pressed',String(flipped));
      article.querySelector('.mn-front').setAttribute('aria-hidden',String(flipped));
      article.querySelector('.mn-reverse').setAttribute('aria-hidden',String(!flipped));
    });
  }
  function results(s) {
    if (!s.cards.length) return box(title('No matches left'),hint('Age limits always apply.'),button('Change preferences','back',null,'flow'));
    const setup = select([['','No setup'],...s.setups.map(({id,name}) => [id,name])],s.setup || '');
    setup.addEventListener('change',() => run(() => send('setup',setup.value)));
    return [h('div',{class:'mn-bottom'},h('div',{},title('Tonight’s picks'),hint('Turn a card to see why it fits. Voice swaps change card '+(s.selected+1)+'.')),
      s.setups.length > 0 && field('Use this setup when opening',setup)),
    h('div',{class:'mn-deck'},s.cards.map((m,i) => poster(s,m,i))),
    h('div',{class:'mn-bottom'},hint('Opening a title starts Film mode. Bob holds routine rule and task completion notices. Timers, approvals and important alerts still come through.'),
      button('Change group','back',null,'quiet'))];
  }
  function body(s) {
    if (s.stage === 'group') return audience(s);
    if (s.stage === 'consent') return consent(s);
    if (s.stage === 'survey') return survey(s);
    if (s.stage === 'checking') return box(tag('Finding tonight’s picks'),title('Checking the details…'),
      hint('I’ll check titles, running times, age ratings and streaming options in your country.'),button('Cancel','cancel'));
    if (s.stage === 'playing') {
      const time = new Date(s.playing.until).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
      return box(tag('Film mode   /   Until '+time),title(s.playing.title),hint(s.playing.message),
        hint('Bob is holding routine rule and task completion notices. Timers, approvals and important alerts still come through. Say “end Film mode” to bring messages back early.'),
        button('End Film mode','end',null,'flow'));
    }
    return results(s);
  }
  function show(s) {
    if (!alive() || (state && state.revision > s.revision)) return;
    const before = state;
    state = s;
    const same = s.stage === 'cards' && before?.stage === 'cards' && s.cards.length && before.cards.length === s.cards.length && before.prompt === s.prompt;
    say(s.note);
    if (same) {
      const picks = main.querySelectorAll('.mn-pick');
      s.cards.forEach((movie,i) => {
        if (movie.title === before.cards[i].title) return;
        const card = poster(s,movie,i);
        picks[i].replaceWith(card);
        card.querySelector('button').focus({preventScroll:true});
      });
      main.querySelector('.mn-bottom p').textContent = 'Turn a card to see why it fits. Voice swaps change card '+(s.selected+1)+'.';
      const setup = main.querySelector('.mn-bottom select');
      if (setup) setup.value = s.setup || '';
      mark(s);
      return;
    }
    const content = h('div',{class:'mn-content'},body(s));
    const header = face(s);
    if (!before) header.classList.add('mn-opening');
    main.replaceChildren(header,content);
    if (s.prompt) main.prepend(box(title('In one word, how was “'+s.prompt+'”?'),
      row(['Loved','Okay','Boring','Skip'].map((word) => button(word,'rate',word)))));
    if (s.saved) main.append(action('Forget Movie Night',() => confirm('Forget Movie Night?',
      'Remove the household, viewing limits, watched titles and ratings from this PC. This also ends Film mode.',[],'Forget',() => send('clear')),'quiet'));
    if (s.stage === 'cards') mark(s);
    if (before) content.querySelector('h2')?.focus();
  }
  on(async (event) => {
    if (event?.expired) {
      main.replaceChildren();
      state = null;
      say('Your account changed. Reopen Movie Night.');
      return leave();
    }
    if (event?.reveal && alive() && state) {
      const header = main.querySelector('.mn-screen');
      if (header) {
        header.classList.remove('mn-opening');
        header.scrollIntoView({block:'nearest'});
        header.getBoundingClientRect();
        header.classList.add('mn-opening');
      }
    }
    if (!event?.refresh || !alive()) return;
    if (event.cleared) { main.replaceChildren(); state = null; say(''); }
    try { show(await ask('view')); } catch (e) { say(e.message); }
  });
  await run(async () => show(await ask('view')));
  return leave;
}
