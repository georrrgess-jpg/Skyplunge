import { panel } from './daily.js';

export async function mount(el,opts) {
  const { h,ask,say,row,main,action,input,select,field,tick,leave,run,on,confirm } = await panel(el,opts,'paper');
  let editing = false, reader;
  function guide(key,node) {
    node.dataset.guide = key;
    return node;
  }
  function editor(p) {
    const feeds = h('textarea',{ class:'input', rows:4, spellcheck:'false', placeholder:'One https:// feed address per line' });
    feeds.value = (p.feeds || []).join('\n');
    const topics = input((p.topics || []).join(', '),{placeholder:'Space, local news, music'});
    const teams = input((p.teams || []).join(', '),{placeholder:'Up to three, separated by commas'});
    const minutes = select([[3,'3 minutes · skim'],[5,'5 minutes · standard'],[10,'10 minutes · with sources']],p.minutes || 5);
    const schedule = select([['manual','Only when I ask'],['start','First start each day'],['time','Every day at…']],p.schedule || 'manual');
    const time = input(p.time || '07:00',{type:'time'});
    schedule.onchange = () => { time.disabled = schedule.value !== 'time'; };
    schedule.onchange();
    const bw = tick('Black and white',p.monochrome), sunday = tick('Longer on Sunday',p.sunday);
    return h('section',{class:'daily-box'},h('h2',{},'Editor’s desk'),
      guide('feeds',field('Public RSS or Atom feeds · up to eight',feeds)),
      h('div',{class:'daily-grid'},guide('topics',field('Topics',topics)),field('Teams',teams),field('Reading target',minutes),
        guide('timing',field('Make my edition',schedule)),field('Local time',time)),
      row(bw,sunday),h('p',{},'Bob checks site permissions and groups headlines here. One paid model request per edition uses feed titles, excerpts and ranking signals. Your day, weather and scores come separately from your connected services.'),
      h('p',{},'Use public feeds that permit summaries. Scheduled editions run while Bob is open. Changes to sources and interests apply to the next edition.'),
      action('Save preferences',async () => {
        const s = await ask('save',{feeds:feeds.value,topics:topics.value,teams:teams.value,time:time.value,minutes:minutes.value,schedule:schedule.value,
          monochrome:bw.querySelector('input').checked, sunday:sunday.querySelector('input').checked});
        editing = false;
        show(s);
        say(s.issue?.day === s.today ? 'Saved on this PC for your next edition.' : 'Saved on this PC. Choose Make paper to read now.');
      },'flow'));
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
      onclick:() => jump(i)},h('span',{},String(i+1).padStart(2,'0')),title));
    list.append(action('Read headlines',() => ask('readHeadlines',at)),
      h('p',{class:'voice-tip'},'Say “next story” or “read this story”. Use ← and → to move between stories.'),...links);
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
        const feedback = a.querySelector('.daily-actions');
        if (i === selected) {
          guide('story',a);
          guide('feedback',feedback);
          links[i].setAttribute('aria-current','true');
        } else {
          delete a.dataset.guide;
          delete feedback.dataset.guide;
          links[i].removeAttribute('aria-current');
        }
      }
    }
    function selectStory(i) {
      if (i === selected) return;
      selected = i;
      mark();
      ask('select',{i,at}).catch((e) => say(e.message));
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
      if (act === 'readPaper') return ask('read',at);
      if (act === 'front') return top();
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
  function show({ p,issue,message,today,selected,busy }) {
    reader = null;
    const schedule = p?.schedule === 'time' ? 'Daily at ' + p.time + ' local time' : p?.schedule === 'start' ? 'First start of the day' : 'On demand';
    const current = issue?.day === today;
    const build = p && !busy && !editing && !current && guide('build',action('Make paper',async () => {
      say('Checking sites and preparing the front page…');
      show(await ask('create'));
    },'flow'));
    const header = h('header',{ class:'daily-head' },h('div',{},h('small',{},current ? 'TODAY’S EDITION' : issue ? 'PREVIOUS EDITION' : 'AT HOME'),h('h1',{},'Morning paper'),
      h('p',{},p ? p.feeds.length + (p.feeds.length === 1 ? ' feed · ' : ' feeds · ') + schedule : 'Choose the sources you’d like with your coffee.')),
      row(p && !busy && action(editing ? 'Back' : 'Edit paper',async () => {editing = !editing; show(await ask('view'));}),
        build));
    main.replaceChildren(header);
    say(busy ? 'Preparing today’s front page…' : message);
    if (!p || editing) return main.append(editor(p || {}));
    if (issue) {
      const { at,stories,facts,missed,votes } = issue;
      const sheet = h('section',{class:'folio' + (p.monochrome ? ' mono' : '')});
      const actions = guide('export',row(action('Read it to me',() => ask('read',at),'flow'),action('Stop reading',() => ask('stop')),
        action('Save PDF',async () => say(await ask('pdf',at)))));
      reader = navigation(issue,selected);
      main.append(actions,reader.nav,sheet);
      const date = new Date(at).toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'});
      sheet.append(h('div',{class:'folio-line'},h('span',{},date),h('span',{},issue.minutes + ' min target')),
        h('h2',{},'The Morning Paper'));
      const data = [['My day',facts.agenda || []],['Weather',[facts.weather].filter(Boolean)],['Scoreboard',facts.scores || []]].filter(([,a]) => a.length);
      if (data.length) sheet.append(h('aside',{},data.map(([name,lines]) => h('div',{},h('small',{},name),lines.map((s) => h('p',{},s))))));
      const articles = h('div',{class:'stories'});
      stories.forEach((s,i) => {
        const vote = (value) => {
          const b = action(value === 1 ? 'More like this' : 'Less of that',async () => {
            const chosen = votes[i] === value ? 0 : value;
            show(await ask('rate',{at,i,vote:chosen}));
            main.querySelectorAll('article')[i].querySelector('[data-vote="'+value+'"]').focus({preventScroll:true});
            say(chosen ? 'I’ll use this in your next edition.' : 'Preference removed.');
          },votes[i] === value ? 'flow' : 'quiet');
          b.dataset.vote = value;
          b.setAttribute('aria-pressed',String(votes[i] === value));
          return b;
        };
        const story = h('article',{tabindex:0,'aria-labelledby':'story-title-'+i,id:'paper-story-'+i,class:s.surprise ? 'surprise' : ''},
          h('small',{},s.surprise ? 'Beyond your usual' : !i ? 'Lead story' : 'Brief 0' + i),h('h3',{id:'story-title-'+i},s.title),
          (s.conflict || s.compare) && h('strong',{},s.conflict ? 'Sources disagree' : 'Figures differ · compare reports'),
          s.body && h('p',{},s.body),
          h('div',{class:'byline'},s.links.map(({source,link},index) => {
            const b = action(source + ' ↗',() => ask('source',{at,i,index}),'quiet');
            b.title = link;
            return h('div',{},b,h('span',{class:'print-url'},link));
          })),row(action('Read story',() => ask('readStory',{at,i})),vote(1),vote(-1)));
        const choose = () => reader?.select(i);
        story.addEventListener('focusin',choose);
        story.addEventListener('click',choose);
        articles.append(story);
      });
      sheet.append(articles,h('footer',{},'◆   End of this edition   ◆'));
      reader.bind(articles);
      if (missed.length) main.append(h('p',{},'Skipped unavailable or restricted feeds · ' + missed.join(', ')));
      if (issue.linksOnly) main.append(h('p',{},'Where a rewrite was unavailable, only the original headline and source are shown. Check your model key and budget in Settings.'));
      if (stories.length < 6) main.append(h('p',{},'A shorter issue today. Add varied feeds for more distinct stories and a surprise.'));
    } else {
      const next = p.schedule === 'manual' ? 'Choose Make paper to collect today’s stories.' :
        p.schedule === 'start' ? 'Your paper is scheduled for the first time Bob starts each day. Choose Make paper to read now.' :
        'Bob checks your feeds daily at ' + p.time + ' while running. Choose Make paper to read now.';
      main.append(h('section',{class:'folio paper-empty'},h('h2',{},'The Morning Paper'),
        h('h3',{},busy ? 'Preparing your first edition' : 'Your sources are ready'),h('p',{},busy ? 'Your paper will appear here when it’s ready.' : next)));
    }
    main.append(action('Forget my paper',() => confirm('Remove this paper?', 'Delete the edition, schedule, saved feeds and preferences on this PC.', [],'Forget',async () => show(await ask('clear'))),'quiet'));
  }
  on((data) => {
    if (data?.quick) {
      if (!['story','headlines','front','readPaper'].includes(data.quick.act)) return;
      if (!reader) return say(editing ? 'Finish editing your preferences to return to the paper.' :
        main.querySelector('textarea') ? 'Add public feeds and save your preferences first.' : 'Open an edition with Make paper first.');
      return run(() => reader.command(data.quick));
    }
    if (!editing) run(async () => {
      show(await ask('view'));
      if (data?.keepStory) reader?.jump();
    });
  });
  await run(async () => show(await ask('view')));
  return leave;
}
