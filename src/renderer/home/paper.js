// The morning paper: what one likes to read about, one front page to read, and the way through its stories.
import { panel } from './daily.js';

const STAGES = ['Look at the news sites','Read the stories','Write your paper'];
const half = (n) => (n % 1 ? (n > 1 ? Math.floor(n) : '') + '½' : String(n));
const minutes = (n) => half(n) + (n > 1 ? ' minutes' : ' minute');
/** What it costs, in words: cents, since nobody thinks in thousandths of a dollar. */
export function cents(price) {
  if (!price) return '';
  const n = price.usd * 100;
  return n < .8 ? 'less than 1 cent' : 'about ' + (n < 10 ? Math.round(n) : Math.ceil(n)) + (Math.round(n) === 1 ? ' cent' : ' cents');
}
const WHY = {
  key:'Add your OpenAI key in Settings, and I write every story for you. Until then you read the first lines from each site.',
  limit:'The spending limit is reached. So you read the first lines from each site today.',
  writer:'I could not write some of these stories in my own words. There you read the first lines from the site.',
};

export async function mount(el,opts) {
  const { h,ask,say,row,main,action,tick,leave,run,on,confirm,alive } = await panel(el,opts,'paper');
  const { ui } = opts, { head } = ui;
  // The way out of the page asks once whether to keep what was changed in these boxes.
  const field = (...args) => { const f = ui.field(...args); f.classList.add('daily-field'); return f; };
  let editing = false, example = false, reader, state, finding = false;
  const guide = (key,node) => { node.dataset.guide = key; return node; };

  const chips = (label,names,on,change) => h('div',{role:'group','aria-label':label,class:'daily-chips'},names.map(([value,words]) => tick(words,on.has(value),(e) => {
    if (e.target.checked) on.add(value);
    else on.delete(value);
    change?.();
  })));
  function editor({ p:saved,interests,sources,prices }) {
    const p = saved || { interests:['World','Tech','Science'], minutes:5, picture:true }, old = !!saved;
    const likes = new Set(p.interests || []), off = new Set(p.off || []), own = new Map((p.feeds || []).map((url) => [url,p.names?.[url] || new URL(url).hostname.replace(/^www\./,'')]));
    let long = p.minutes || 5;
    // The place, and the sources by interest, are only there for what is chosen.
    const place = ui.select('Where do you live?',[['','Choose the nearest place'],...sources.filter((s) => s.interest === 'Local').map((s) => [s.url,s.name])],p.town || '');
    const near = field('Local news from',place,'Not there? Add the site of your local paper below.');
    const from = h('div',{class:'paper-sources'});
    const drawSources = () => {
      near.hidden = !likes.has('Local');
      const groups = interests.filter((i) => i !== 'Local' && likes.has(i));
      from.replaceChildren(...groups.map((i) => {
        const all = sources.filter((s) => s.interest === i), used = new Set(all.filter((s) => !off.has(s.url)).map((s) => s.url));
        return h('div',{},h('b',{},i),chips('Sites for '+i,all.map((s) => [s.url,s.name]),used,() => all.forEach((s) => (used.has(s.url) ? off.delete(s.url) : off.add(s.url)))));
      }),groups.length ? '' : ui.note('Choose above what you like to read about.'));
    };
    const about = field('What do you like to read about?',chips('What you like to read about',interests.map((i) => [i,i]),likes,() => { about.wrong(''); near.wrong(''); drawSources(); }));
    const mine = h('ul',{class:'paper-mine'});
    const drawMine = () => {
      mine.replaceChildren(...[...own].map(([url,name]) => h('li',{},h('span',{title:url},name),h('button',{type:'button','aria-label':'Take out '+name,title:'Take out',onclick:() => { own.delete(url); drawMine(); site.focus(); }},'×'))));
      mine.hidden = !own.size;
    };
    const site = ui.input({placeholder:'BBC, or gazette.example.com','aria-label':'Add a site by its name or address',maxlength:300,autocomplete:'off',spellcheck:'false'});
    site.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); add.click(); } };
    const keep = (s) => { own.set(s.url,s.name); site.value = ''; drawMine(); say(s.name+' is in.'); site.focus(); };
    const add = ui.button('Add',async () => {
      const text = site.value.trim();
      sites.wrong('');
      if (!text) return site.focus();
      if (finding) return;
      finding = true;
      try {
        const { sites:found } = await ui.busy(add,ask('find',text));
        if (!alive() || !add.isConnected) return;
        if (found.length === 1) return keep(found[0]);
        // One publisher, several feeds: which one is theirs to say.
        ui.menu(add,found.map((s) => ({ text:s.name, run:() => keep(s) })));
      } catch (e) { sites.wrong(e.message); }
      finally { finding = false; }
    });
    const sites = field('Add a site of your own (if you like)',h('div',{},h('div',{class:'paper-add'},site,add),mine),'Its name or its address is enough. I find its news by myself.');
    const seg = ui.seg('How long',[[3,'3 minutes'],[5,'5 minutes'],[10,'10 minutes']],long,(v) => { long = v; priced(); });
    const when = ui.select('When',[['manual','When I ask for it'],['start','Each day when Bob starts'],['time','Every day at a time']],p.schedule || 'manual',(v) => { clock.hidden = v !== 'time'; priced(); });
    const time = ui.input({type:'time',value:p.time || '07:00'}), clock = field('At',time);
    clock.hidden = p.schedule !== 'time';
    const topics = ui.input({value:(p.topics || []).join(', '),placeholder:'Space, chess, housing',maxlength:260,autocomplete:'off'});
    const teams = ui.input({value:(p.teams || []).join(', '),placeholder:'Chiefs, Lakers',maxlength:260,autocomplete:'off'});
    const looks = new Set([p.picture !== false && 'picture',p.sunday && 'sunday',p.monochrome && 'monochrome'].filter(Boolean));
    const cost = h('div',{});
    const priced = () => cost.replaceChildren(ui.note('Making a paper uses a little of your OpenAI credit, '+(cents(prices?.[long]) || 'a few cents')+(when.value === 'manual' ? '' : ' each day')+'.','cost'));
    const save = action(old ? 'Save' : 'Make my paper',async () => {
      about.wrong(likes.size || own.size ? '' : 'Choose at least one, or add a site of your own.');
      if (!likes.size && !own.size) return about.querySelector('input').focus();
      near.wrong(likes.has('Local') && !place.value && likes.size === 1 && !own.size ? 'Choose a place, or add the site of your local paper.' : '');
      if (near.classList.contains('k-wrong')) return place.focus();
      const s = await ask('save',{feeds:[...own.keys()],names:Object.fromEntries(own),interests:[...likes],off:[...off],town:place.value,topics:topics.value,teams:teams.value,
        time:time.value,minutes:long,schedule:when.value,monochrome:looks.has('monochrome'),sunday:looks.has('sunday'),picture:looks.has('picture')});
      editing = false;
      if (!old) return create(s);
      show(s);
      say(s.issue?.day === s.today ? 'Saved. Your next edition uses it.' : 'Saved.');
    },'flow');
    drawSources(); drawMine(); priced();
    const card = (...body) => h('section',{class:'card k-free paper-question'},ui.fields(...body.map((f) => { f.classList.add('k-whole'); return f; })));
    const pair = h('div',{class:'paper-when'},guide('timing',field('When should it be ready?',when)),clock);
    return h('div',{class:'paper-form'},
      card(guide('topics',about),near,guide('feeds',sites)),
      card(field('How long should it take to read?',seg),pair),
      h('details',{class:'card k-free paper-more'},h('summary',{},'More choices'),ui.fields(field('Topics that go first (if you like)',topics,'With commas between.'),field('Your teams (if you like)',teams,'Up to three. I put their last score on the front page.')),
        h('div',{class:'daily-field'},h('b',{},'Where should the news come from?'),from),
        field('How it looks',chips('How it looks',[['picture','A picture with the first story'],['sunday','Longer on Sundays'],['monochrome','Black and white']],looks))),
      ui.acts({away:old && action('Cancel',() => { editing = false; show(state); },'quiet'),main:save}),
      cost,ui.note('Some sites don’t let me read them. I leave those out and tell you which.','tip'),ui.note('Your choices and your papers stay on this PC, encrypted.','safe'));
  }
  /** @param again another edition on a day that has one */
  async function create(s,again = false) {
    example = false;
    show({ ...s, busy:true, step:1 });
    show(await ask('create',{ again }));
    main.scrollIntoView({block:'start'});
  }
  function navigation({stories,at},start=0) {
    let selected = start, articles;
    const count = stories.length;
    const list = h('div',{id:'paper-index',class:'paper-index',hidden:true});
    const back = h('button',{type:'button',class:'paper-move',title:'Previous story (←)','aria-label':'Previous story',
      onclick:() => jump(selected-1)},'←');
    const next = h('button',{type:'button',class:'paper-move',title:'Next story (→)','aria-label':'Next story',
      onclick:() => jump(selected+1)},'→');
    const counter = h('span',{'aria-live':'polite','aria-atomic':'true'});
    const headlines = h('button',{type:'button',class:'paper-jump','aria-expanded':'false','aria-controls':list.id,
      onclick:() => expand(list.hidden)},'Headlines',counter);
    const front = h('button',{type:'button',class:'paper-front',onclick:top},'Front page');
    const nav = guide('front',h('nav',{class:'paper-nav','aria-label':'Story navigation'},
      h('div',{class:'paper-rail'},headlines,back,next,front),list));
    const links = stories.map(({title},i) => h('button',{type:'button','aria-controls':'paper-story-'+i,
      onclick:() => jump(i)},h('span',{},i+1),title));
    list.append(...links,h('div',{class:'paper-index-foot'},!example && action('Read headlines',() => ask('readHeadlines',at)),
      h('p',{class:'voice-tip'},example ? 'Use ← and → to move between stories.' : 'Say “next story” or “read this story”. Use ← and → to move between stories.')));
    function expand(open) {
      list.hidden = !open;
      headlines.setAttribute('aria-expanded',String(open));
      if (open) {
        nav.scrollIntoView({block:'nearest'});
        list.scrollTop = 0;
      }
    }
    function top() {
      expand(false);
      selectStory(0);
      const title = main.querySelector('h1');
      title.tabIndex = -1;
      title.focus({preventScroll:true});
      title.scrollIntoView({block:'start'});
    }
    function mark() {
      counter.textContent = (selected+1)+' / '+count;
      back.disabled = selected === 0;
      next.disabled = selected === count-1;
      for (const [i,a] of [...articles.children].entries()) {
        a.dataset.selected = String(selected === i);
        const feedback = a.querySelector('.paper-tools');
        if (i === selected) {
          guide('story',a);
          if (feedback) guide('feedback',feedback);
          links[i].setAttribute('aria-current','true');
        } else {
          delete a.dataset.guide;
          delete feedback?.dataset.guide;
          links[i].removeAttribute('aria-current');
        }
      }
    }
    function selectStory(i) {
      if (i === selected) return;
      selected = i;
      mark();
      if (!example) ask('select',{i,at}).catch((e) => say(e.message));
    }
    function jump(i = selected) {
      if (i < 0 || i >= count) {
        say(i < 0 ? 'This is the first story.' : 'This edition has '+count+(count === 1 ? ' story.' : ' stories.'));
        return false;
      }
      say('');
      expand(false);
      selectStory(i);
      const a = articles.children[i];
      a.focus({preventScroll:true});
      a.scrollIntoView({block:'start'});
      return true;
    }
    function keys(e) {
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return;
      if (e.key === 'Escape' && !list.hidden) {
        expand(false);
        headlines.focus();
      } else if (e.key === 'ArrowLeft') jump(selected-1);
      else if (e.key === 'ArrowRight') jump(selected+1);
      else return;
      e.preventDefault();
    }
    nav.addEventListener('keydown',keys);
    async function command({act,which,read}) {
      if (act === 'front') return top();
      if (example && (read || act === 'readPaper')) return say('This is only an example. Make a paper of your own, and I read it to you.');
      if (act === 'readPaper') return ask('read',at);
      if (act === 'headlines') {
        expand(true);
        headlines.focus({preventScroll:true});
        if (read) await ask('readHeadlines',at);
        return;
      }
      const jumps = {lead:0,first:0,second:1,third:2,fourth:3,fifth:4,sixth:5,seventh:6,eighth:7,
        last:count-1,this:selected,current:selected,next:selected+1,previous:selected-1};
      if (Object.hasOwn(jumps,which) && jump(jumps[which]) && read) await ask('readStory',{at,i:selected});
    }
    return {nav,select:selectStory,jump,command,bind(all) {
      articles = all;
      all.addEventListener('keydown',keys);
      mark();
    }};
  }
  function article(s,i,issue) {
    const { at,votes,picture } = issue;
    const vote = (value) => {
      const b = action(value === 1 ? 'More like this' : 'Less of that',async () => {
        const chosen = votes[i] === value ? 0 : value;
        show(await ask('rate',{at,i,vote:chosen}));
        main.querySelectorAll('article')[i].querySelector('[data-vote="'+value+'"]').focus({preventScroll:true});
        say(chosen ? 'I’ll use this in your next edition.' : 'Taken back.');
      },'quiet');
      b.dataset.vote = value;
      b.setAttribute('aria-pressed',String(votes[i] === value));
      return b;
    };
    const note = s.conflict ? 'The sources disagree here' : s.compare ? 'The sources give different numbers' : '';
    const node = h('article',{tabindex:0,'aria-labelledby':'story-title-'+i,id:'paper-story-'+i,class:s.surprise ? 'surprise' : ''},
      !i && picture && h('figure',{},h('img',{src:picture.data,alt:''}),h('figcaption',{},'Picture: '+picture.from)),
      h('small',{},s.surprise ? 'Something different' : s.interest || (i ? 'In short' : 'Lead story')),h('h3',{id:'story-title-'+i},s.title),
      note && h('strong',{},note),
      s.body && h('div',{class:'paper-text'},s.body.split('\n').filter(Boolean).map((p) => h('p',{},p))),
      !s.body && s.quote && h('p',{class:'paper-quote'},s.quote),
      h('div',{class:'byline'},s.links.map(({source,link},index) => {
        if (example) return h('span',{},source);
        const b = action(source + ' ↗',() => ask('source',{at,i,index}),'quiet');
        b.title = link;
        return h('div',{},b,h('span',{class:'print-url'},link));
      })),
      !example && h('div',{class:'paper-tools'},action('Read story',() => ask('readStory',{at,i}),'quiet'),vote(1),vote(-1)));
    node.addEventListener('focusin',() => reader?.select(i));
    node.addEventListener('click',() => reader?.select(i));
    return node;
  }
  function show(s) {
    reader = null;
    if (!example) state = s;
    const { p,issue,message,today,selected,busy,step,aloud,prices } = s;
    const current = issue?.day === today, price = cents(prices?.[p?.minutes]);
    el.dataset.aloud = String(!!aloud);
    const remake = (label,cls) => guide('build',action(label,() => create(s,current),cls));
    const settled = !busy && !editing;
    // One orange button: to make the paper while there is none for today, to have it read once there is.
    const acts = example ? null : issue && settled ? ui.acts({ quiet:action('Change my paper',() => { editing = true; show(s); },'quiet'),
      other:current ? [remake('New edition'+(price ? ' ('+price+')' : ''))] : [action('Read it to me',() => ask('read',issue.at),'paper-read'),action('Stop reading',() => ask('stop'),'paper-stop')],
      main:current ? [action('Read it to me',() => ask('read',issue.at),'flow paper-read'),action('Stop reading',() => ask('stop'),'paper-stop')] : remake('Make today’s paper','flow') }) : null;
    const text = example ? 'The news on this page is made up.' : !p || editing ? 'The news you care about, on one page, written short.' :
      p.schedule === 'time' ? 'Ready every day at '+new Date('2000-01-01T'+p.time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+' while Bob runs.' : p.schedule === 'start' ? 'Ready each day when Bob starts.' : 'Ready when you ask for it.';
    main.replaceChildren(head('Morning paper',text,acts));
    say(message);
    if (busy) return main.append(h('section',{class:'card k-free paper-making','aria-label':'Your paper is being made'},ui.steps(STAGES,{at:step || 1,across:true}),
      h('p',{},'This takes about a minute. You can close this page; the paper will be here.'),ui.acts({main:ui.button('Stop',() => ask('cancel').then(show,(e) => say(e.message)))})));
    if (example) main.append(h('section',{class:'card k-free daily-alert'},h('div',{class:'dinner-title'},h('h2',{},'This is an example'),h('p',{},'Yours has real news from the sites you choose.')),
      ui.acts({main:action('Make my own',() => { example = false; show(state); main.querySelector('.paper-form input')?.focus(); },'flow')})));
    else if (!p || editing) {
      if (!p) main.append(h('div',{class:'paper-first'},ui.example({ art:front(),title:'The Morning Paper',text:'An example, to see what you get. Costs nothing.',open:() => run(async () => { const made = await ask('example'); example = true; show(made); }) })));
      return main.append(editor(s));
    }
    if (!issue) return main.append(h('div',{class:'paper-none'},ui.empty('No paper yet',p.schedule === 'manual' ? 'Your choices are saved.' : 'The next one comes by itself. You can also have one now.',{ act:remake('Make my paper','flow') }),
      price && ui.note('This costs '+price+'.','cost')),ending(s));
    const { at,stories,facts = {},missed,reading } = issue;
    const sheet = h('section',{class:'folio' + (p?.monochrome && !example ? ' mono' : ''),'aria-label':'The paper'});
    reader = navigation(issue,example ? 0 : selected);
    // Without a key all of it is only quoted, so that is said before they wonder about it.
    if (issue.linksOnly && issue.why === 'key') main.append(ui.note(WHY.key,'tip'));
    main.append(reader.nav,sheet);
    const date = new Date(at).toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'});
    sheet.append(h('div',{class:'folio-line'},h('span',{},date),h('span',{},minutes(reading.minutes) + ' to read')),
      h('h2',{},'The Morning Paper'));
    const data = [['Your day',facts.agenda || []],['Weather',[facts.weather].filter(Boolean)],['Scores',facts.scores || []]].filter(([,a]) => a.length);
    if (data.length) sheet.append(h('aside',{},data.map(([name,lines]) => h('div',{},h('small',{},name),lines.map((x) => h('p',{},x))))));
    const articles = h('div',{class:'stories'},stories.map((x,i) => article(x,i,issue)));
    sheet.append(articles,h('footer',{},'End of the paper'));
    reader.bind(articles);
    if (example) return;
    main.append(h('div',{class:'paper-notes'},issue.linksOnly && issue.why !== 'key' && ui.note(WHY[issue.why] || WHY.writer,'bad'),
      missed?.length > 0 && ui.note('Left out today, because they did not answer or don’t allow it: ' + missed.join(', ') + '.'),
      issue.cost > 0 && ui.note('This edition cost '+cents({usd:issue.cost}).replace('about ','')+'.','cost')),ending(s));
  }
  const ending = ({ issue }) => guide('export',ui.acts({ away:action('Delete my paper and choices',() => confirm('Delete your paper and choices?', 'The edition, what you like to read about and your sites are deleted from this PC.', [],'Delete',async () => show(await ask('clear'))),'quiet'),
    other:issue && action('Save as PDF',async () => say(await ask('pdf',issue.at))) }));
  /** A small front page for the example card. */
  const front = () => h('span',{class:'paper-front-art','aria-hidden':'true'},h('b',{},'The Morning Paper'),h('i',{}),h('em',{}),h('em',{}),h('em',{}),h('em',{}));
  on((data) => {
    if (typeof data?.aloud === 'boolean') { el.dataset.aloud = String(data.aloud); if (state) state.aloud = data.aloud; return; }
    if (data?.step) {
      const steps = main.querySelector('.paper-making .steps');
      if (steps) steps.replaceWith(ui.steps(STAGES,{at:data.step,across:true}));
      else if (!editing) run(async () => show(await ask('view')));
      return;
    }
    if (data?.quick) {
      if (!['story','headlines','front','readPaper'].includes(data.quick.act)) return;
      if (!reader) return say(editing ? 'Save your changes first. Then we go back to the paper.' :
        main.querySelector('.paper-form') ? 'Choose what you like to read about first.' : 'Press Make my paper first.');
      return run(() => reader.command(data.quick));
    }
    if (!editing) run(async () => {
      example = false;
      show(await ask('view'));
      if (data?.keepStory) reader?.jump();
    });
  });
  await run(async () => show(await ask('view')));
  return leave;
}
