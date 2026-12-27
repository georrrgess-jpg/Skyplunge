// Private Home workspace. The renderer gets a page of locations at a time.
// Suggestions and source text only ever become text nodes in this view.
import { panel } from './daily.js';

const sections = { outline: 'Outline', terms: 'Terms', numbers: 'Numbers', claims: 'Claims', references: 'References', figures: 'Figures', style: 'Style', conflicts: 'Possible conflicts', where: 'Find passages' };
const jobs = {
  consistent: ['Make consistent','Unify terminology, spelling, headings and tone.'],
  shorten: ['Shorten to length','Trim repetition while preserving facts and citations.'],
  fact: ['Bring in a fact','Update relevant passages throughout the document.'],
  contradictions: ['Check contradictions','Compare claims across chapters and cite both passages.'],
  order: ['Rebuild the order','Propose a reading order that keeps chapters intact.'],
  chapter: ['Write a chapter','Fill a gap using the vocabulary and voice of the manuscript.'],
  brief: ['Executive brief','Add a concise opening brief for managers.'],
};
const labels = { spelling: 'Spelling', terminology: 'Terminology', headings: 'Headings', tone: 'Tone', mixed: 'Mixed edits', issues: 'Check these passages',
  ...Object.fromEntries(Object.entries(jobs).map(([k,v]) => [k,v[0]])) };
const num = (n) => Number(n).toLocaleString();
const money = (n) => !n ? '$0.00' : n < 0.001 ? 'under $0.001' : '$' + n.toFixed(n < 0.1 ? 3 : 2);
const duration = (s) => s < 60 ? Math.max(1,s) + ' sec' : Math.ceil(s / 60) + ' min';
const place = (at) => 'p. ' + num(at.page) + '  ·  ¶ ' + num(at.i+1);

export async function mount(el, deps) {
  const { ui } = deps;
  const { ask, h, main, action, row, say, run, field, input, select, tick, confirm, leave, alive, on } = await panel(el,deps,'manuscript');
  const box = (key, ...nodes) => h('div',{ class: 'ms-' + key },...nodes);
  const p = (s) => h('p',{},s);
  const b = (s) => h('strong',{},s);
  const title = (s) => h('h2',{},s);
  const cap = (s) => h('small',{},s);
  const tab = (label, active, click, cls = 'tab', ...rest) => h('button',{ type:'button', class:'ms-' + cls, 'aria-pressed':String(active), onclick:click }, label,...rest);
  const mark = (...paths) => h('span',{ class:'ms-icon' },ui.icon(...paths));
  let state, section = 'outline', current = 'map', choice = 'consistent', group, draft = {}, query = '', offset = 0, series, focus;
  let turn = 0, popup, auto, queued;
  const send = (op,data = {}) => ask(op,{ ...data, revision: state?.revision });
  const error = (e) => { if (alive()) say(e.message || 'Try again.'); };
  const dismiss = () => { popup?.(); popup = null; };
  const replace = (value) => {
    if (!alive() || !value || (state && value.revision < state.revision)) return;
    if (value.intent) queued = value.intent;
    const changed = state?.doc?.name !== value.doc?.name;
    const before = state?.review?.stage;
    state = value;
    if (changed) {
      section = 'outline';
      draft = {};
      group = focus = series = undefined;
      query = '';
      offset = 0;
      current = state.review ? 'review' : 'map';
    }
    if (before && before !== 'done' && state.review?.stage === 'done') {
      current = 'review';
      group = null;
    }
    if (queued && state.doc) {
      if (queued.job) {
        choice = queued.job;
        draft = { ...queued };
        current = 'jobs';
      } else if (queued.where != null) {
        section = 'where';
        query = queued.where;
        focus = query ? undefined : state.focus;
        series = undefined;
        current = 'map';
        offset = 0;
      } else if (queued.resume && state.review) current = 'review';
      queued = null;
    }
    render();
  };
  async function open(op) {
    say(op === 'forget' || op === 'close' ? '' : 'Reading the document and mapping every paragraph on this PC…');
    const result = await send(op);
    say('');
    if (result) replace(result);
  }
  const choose = () => action('Choose a document', () => open('choose'),'main');
  const forget = () => action('Forget review',() => confirm('Forget this review?', 'This removes the saved suggestions and progress from this PC. Your original and any exported copies stay as they are.',[], 'Forget review', () => open('forget')), 'quiet');
  function landing() {
    const leaves = box('book', h('i'), h('i'), box('paper',h('span',{},'01'),h('i'),h('i'),h('i'),h('i'),h('i'),h('i'), h('i')));
    leaves.setAttribute('aria-hidden','true');
    const info = (n,t,s) => box('feature',h('span',{},n),box('stack',b(t),p(s)));
    return [
      box('cover',box('lead',cap('Word  /  Plain text'),h('h1',{},'Long documents'),
        p('Follow an idea across chapters. Check every mention, review suggestions together and save a separate Word copy.'),
        row(choose()),p('The first read and document map stay on this PC.')),leaves),
      state.saved && box('resume',box('stack',cap(state.saved.done ? 'Review ready' : 'Paused review'), b(state.saved.name),
        p(new Date(state.saved.at).toLocaleString())), row(forget(),action('Reopen review',() => open('restore'),'main'))),
      box('features',info('01','Map the manuscript','See terms, repeated numbers, claims and possible conflicts with locations.'),
        info('02','Choose an editing pass','Check cost and time before sharing any sections with OpenAI.'),
        info('03','Review the copy','Accept groups or keep revisions tracked. Bob checks the Word structure locally.')),
    ];
  }

  function header() {
    const { doc } = state, m = doc.map;
    return box('head',box('badge',mark('M6 2h8l5 5v15H5V2zM14 2v6h5M8 12h8M8 16h6')),
      box('lead',cap(doc.proposed ? 'Preview of the copy' : 'Document map  /  On this PC'),h('h1',{},doc.name),
        p([num(m.words) + ' words',num(m.chapters) + (m.chapters === 1 ? ' section' : ' sections'),
          (m.estimated ? '≈ ' : '') + num(m.pages) + (m.pages === 1 ? ' page' : ' pages'),num(m.locked) + ' protected'].join('  ·  '))),
      !state.busy && row(action('Refresh',() => open('refresh'),'quiet'), action('Close',() => open('close'),'quiet')));
  }
  function go(k) {
    current = k;
    offset = 0;
    say('');
    render();
  }
  function route(k,q = '',anchor,seriesId) {
    section = k;
    query = q;
    focus = anchor;
    series = seriesId;
    go('map');
  }
  function navigator() {
    const r = state.review;
    return box('tabs',tab('Document map',current === 'map',() => go('map')),
      tab('Editing jobs',current === 'jobs',() => go('jobs')),
      r && tab('Review',current === 'review',() => go('review'),'tab',h('span',{},r.stage === 'done' ? r.total : '…')));
  }
  function pager(total,limit) {
    if (total <= limit) return null;
    const move = (n) => { offset += n; render(); };
    const a = action('Previous',() => move(-limit)), z = action('Next',() => move(limit));
    a.disabled = offset === 0;
    z.disabled = offset + limit >= total;
    return box('pages',a,p(num(offset+1) + '–' + num(Math.min(total,offset+limit)) + ' of ' + num(total)),z);
  }

  async function passage(i, original = false) {
    const stamp = turn, r = await send('passage',{ i,original });
    if (!alive() || turn !== stamp) return;
    dismiss();
    popup = ui.dialog({ title:r.chapter, wide:true, immediate:true, first:'heading',
      text:[place(r),r.lock && r.lock + ' · protected'].filter(Boolean).join('  ·  '),
      body:box('passage',r.previous && p(r.previous),h('div',{},r.text || 'Blank paragraph'),r.next && p(r.next)),
      acts:(close) => ui.acts({ other:ui.button('Close',close), main:ui.button('Where else?',() => { close(); route('where','',r.i); },'main') }),
    });
  }
  const location = (at,text) => h('button',{ type:'button',class:'ms-place', onclick:() => run(() => passage(at.i,current === 'review')) },
    h('span',{},place(at),at.lock ? '  ·  Protected' : ''),text && h('div',{},text));
  function mapRow(r) {
    const other = r.other;
    const uses = r.count > 1 ? action(num(r.count) + ' places',() => route(section,'',undefined,r.index),'quiet') : null;
    const heading = section === 'outline', label = heading ? r.label : r.meaning ? r.label + '  ·  ' + r.meaning : r.label;
    if (other) return box('finding',cap(r.label + ' differs'),box('pair',location(r.at,r.left),location(other,r.right)));
    const cell = h('button',{ type:'button', class:'ms-row-button', onclick:() => run(() => passage(r.at.i)) },
      h('span',{},place(r.at),!heading && '   ·   ' + r.at.chapter),b(label),
      !heading && !['claims','figures'].includes(section) && p(r.at.excerpt));
    const item = box('map-row',cell,uses);
    if (heading) item.dataset.depth = Math.min(r.level || 1,4);
    return item;
  }

  function mapPanel() {
    const { counts,style,estimated } = state.doc.map;
    const nav = box('side',Object.entries(sections).map(([k,v]) =>
      tab(v,k === section,() => route(k),'item',counts[k] != null && h('span',{},num(counts[k])))));
    const body = box('panel'), target = box('results');
    if (section === 'style') {
      const detail = (s,v) => box('fact',p(s),b(v));
      body.append(title('Style'),box('facts',detail('Voice',style.voice),detail('Words per sentence',style.sentence),detail('Headings',style.headings),detail('Questions',style.questions)),
        cap('Recurring language'),box('tags', style.vocabulary.map((w) => action(w,() => route('where',w)))));
      return box('split',nav,body);
    }
    const where = section === 'where';
    const find = input(query,{ type:'search',maxlength:240,placeholder: where ? 'Try renewal fees or delivery dates' : 'Search ' + sections[section].toLowerCase(), 'aria-label':'Find in the map' });
    const search = h('form',{ class:'ms-search',onsubmit:(e) => { e.preventDefault(); route(section,find.value.trim()); } },find,h('button',{ type:'submit',class:'btn' },'Find'));
    body.append(box('line',title(sections[section]),series != null ? action('All ' + sections[section].toLowerCase(),() => route(section),'quiet') :
      !where && action('Find passages',() => route('where'),'quiet')),
      where ? p('Where do we say something else about this? Search for a topic or open a passage and choose “Where else?”.') :
      section === 'conflicts' ? p('These statements may disagree. Compare their scope and dates before drawing a conclusion.') :
      p(estimated ? 'Page numbers are estimates. Each paragraph number is exact.' : 'Locations follow page breaks in the source file.'),
      search,target);
    if (where && focus != null) body.insertBefore(p('Related to paragraph ' + num(focus+1)),target);
    const stamp = turn;
    send('browse',{ key:section,q:query,offset,focus,index:series }).then(({ total,rows }) => {
      if (!alive() || turn !== stamp) return;
      target.replaceChildren(...rows.map(mapRow));
      if (!rows.length) target.append(p(query || where ? 'No matching passages. Try a different phrase.' : 'I didn’t find any here.'));
      const more = pager(total,24);
      if (more) target.append(more);
    }).catch(error);
    return box('split',nav,body);
  }

  async function preflight(resume = false) {
    const data = resume ? { resume } : { ...draft, job:choice === 'consistent' ? draft.scope || choice : choice };
    const stamp = turn, price = await send('estimate',data);
    if (!alive() || turn !== stamp) return;
    const cost = box('cost',box('stack',cap('Estimated use'),b(money(price.usd))),box('stack',cap('Time'),b('≈ ' + duration(price.seconds))),box('stack',cap('Workers'),b(price.workers)));
    const content = box('preflight',cost,p(num(price.pending) + ' sections left across ' + num(price.requests) + ' requests, including final checks. Actual time and cost may vary.'),
      p('Each worker sees its assigned text, a compact map and neighboring excerpts. OpenAI receives the sections in separate requests. Your original stays unchanged.'),
      p('Progress is encrypted on this PC when available. Leaving this page pauses the job.'),
      price.allowProtected && b('You allowed changes to protected wording. Word structures stay locked.'),
      price.replaces && b('Starting will replace the previous saved review.'),
      !price.hasKey ? b('Add a key in Settings to start.') : price.usd > price.remaining && b('About ' + money(price.remaining) + ' left this session. Bob will pause at the spending limit.'));
    popup = ui.dialog({ title: (resume ? 'Continue · ' : '') + labels[price.job], body:content, immediate:true, first:'heading',
      acts:(close) => {
        const start = ui.button(resume ? 'Resume review' : 'Start review',() => {
          close();
          run(async () => {
            const result = await send('start',{ token:price.token });
            current = 'review';
            group = undefined;
            offset = 0;
            replace(result);
          });
        },'main');
        start.disabled = !price.hasKey || !(price.remaining > 0);
        return ui.acts({ other:ui.button('Cancel',close),main:start });
      } });
  }
  function jobPanel() {
    const { original, chapters } = state.doc;
    const jobList = box('side',Object.entries(jobs).map(([k,[name]]) =>
      tab(name,k === choice,() => { draft = {}; choice = k; render(); },'item')));
    const setup = box('panel',title(jobs[choice][0]),p(jobs[choice][1]));
    if (choice === 'consistent') {
      const scope = select([['consistent','All four checks'],...['terminology','spelling','headings','tone'].map((k) => [k,labels[k]])],draft.scope || 'consistent');
      scope.onchange = () => { draft.scope = scope.value; };
      setup.append(field('Focus',scope));
    }
    if (choice === 'shorten') {
      draft.target ??= Math.max(1,Math.floor(original.words * 0.75));
      const number = input(draft.target,{ type:'number',min:'1',max:original.words-1 });
      number.oninput = () => { draft.target = number.valueAsNumber; };
      setup.append(field('Target word count',number),p('Now ' + num(original.words) + ' words. You’ll see the actual word count before exporting.'));
    }
    if (choice === 'chapter') {
      draft.anchor ??= chapters.length - 1;
      const position = select([[-1,'Beginning'],...chapters.map((s,i) => [i,'After ' + s])],draft.anchor);
      position.onchange = () => { draft.anchor = Number(position.value); };
      setup.append(field('Insert at',position));
    }
    const detail = h('textarea',{ class:'input',rows:3,maxLength:1200,placeholder: choice === 'fact' ? 'The renewal period changed to 45 days.' :
      choice === 'chapter' ? 'Describe the missing chapter and the points it should cover.' : 'Names, preferred words or anything to keep in mind…',
      oninput:(e) => { draft.request = e.target.value; } });
    detail.value = draft.request || '';
    setup.append(field(choice === 'fact' ? 'New fact' : choice === 'chapter' ? 'Chapter brief' : 'Notes for Bob (optional)',detail));
    if (!['brief','contradictions','chapter'].includes(choice)) setup.append(
      tick('Allow changes to protected wording for this pass',!!draft.allowProtected,(e) => { draft.allowProtected = e.target.checked; }),
      p('Quotes, legal text, formulas and tables stay untouched by default. Complex Word layouts remain locked.'));
    setup.append(box('foot',p('Each pass starts from the original.'),action('Check time & cost',() => preflight(),'main')));
    return box('split',jobList,setup);
  }

  function progress() {
    const r = state.review, done = r.completed + r.checked + Number(r.stage === 'seams');
    const paused = !state.busy, total = r.parts + 1 + r.seams;
    return box('resume',box('stack',cap(paused ? 'Paused' : r.stage === 'seams' ? 'Checking transitions' : r.stage === 'review' ? 'Checking the map' : 'Reviewing sections'),
      b(labels[r.job]),ui.meter('Review progress',Math.min(1,done / total)),
      p(num(r.completed) + ' of ' + num(r.parts) + ' sections  ·  ' + num(r.checked) + ' of ' + num(r.seams) + ' transition checks  ·  ' + money(r.usd))),
      paused ? row(forget(),action('Review & resume',() => preflight(true),'main')) : action('Pause',async () => replace(await send('pause'))));
  }
  function difference(before,after) {
    const a = before.split(/(\s+)/), z = after.split(/(\s+)/);
    let left = 0, right = 0;
    while (left < a.length && left < z.length && a[left] === z[left]) left++;
    while (right < Math.min(a.length,z.length)-left && a.at(-1-right) === z.at(-1-right)) right++;
    const part = (arr,tag) => h('div',{},arr.slice(0,left).join(''),h(tag,{},arr.slice(left,arr.length-right).join('')),right ? arr.slice(-right).join('') : '');
    return box('diff',before && box('stack',cap('Original'),part(a,'del')),box('stack',cap(before ? 'Proposed' : 'Insert'),part(z,'ins')));
  }
  async function decide(mode,k) {
    const data = await send('decide',{ kind:group,mode,k });
    replace(data);
  }
  function reviewRow(r) {
    if (group === 'issues') return box('finding',b(r.reason),box('pair',r.at && location(r.at,r.at.excerpt),r.other && location(r.other,r.other.excerpt)));
    const btn = action(r.excluded ? 'Include' : 'Exclude',() => decide(r.excluded ? 'include' : 'omit',r.k),'quiet');
    return box('change' + (r.excluded ? ' ms-excluded' : ''),box('line',b(r.reason),btn),
      r.at ? location(r.at) : p(group === 'order' ? 'Chapter order' : 'Beginning of the document'),difference(r.before,r.text));
  }
  function reviewPanel() {
    const r = state.review;
    if (!r || r.stage !== 'done') return box('panel',title('Chapter review'),p('Completed sections are kept so Bob can continue where he stopped. The final pass checks the transitions and the document map.'));
    const groups = [...r.groups,...(r.issues ? [{ kind:'issues',total:r.issues }] : [])];
    if (!groups.some((item) => item.kind === group)) { group = groups[0]?.kind; offset = 0; }
    const choice = groups.find((item) => item.kind === group);
    const nav = box('side',groups.map((item) => tab(labels[item.kind],item.kind === group,() => { group = item.kind; offset = 0; render(); },'item',
      h('span',{},item.kind === 'issues' ? item.total : item.included + '/' + item.total))));
    const body = box('panel');
    const save = action('Save Word copy',async () => {
      say('Checking the Word copy on this PC…');
      const result = await send('save');
      say(result ? result.name + ' saved · ' + result.tracked + ' tracked, ' + result.accepted + ' accepted. Layout, numbering and references checked locally.' : '');
    },'main');
    save.disabled = !r.included;
    const accepted = groups.filter((g) => g.mode === 'accept').reduce((n,g) => n + g.included,0);
    const summary = box('resume',box('stack',cap('Review complete  /  ' + money(r.usd)),b(r.summary),
      r.target && p(num(state.doc.map.words) + ' words in the copy · target ' + num(r.target)),
      r.skipped > 0 && p(num(r.skipped) + ' suggestions failed local checks and were left out.'),
      r.total ? p(r.included - accepted + ' tracked  ·  ' + accepted + ' accepted  ·  ' + (r.total-r.included) + ' excluded') : p('No changes proposed.')),
      row(forget(),r.total ? save : null));
    if (!choice) return [summary];
    body.append(title(labels[group]));
    if (group !== 'issues') body.append(
      p(!choice.included ? 'Excluded from the copy.' : choice.mode === 'accept' ? 'Applied directly to the copy. These changes won’t need accepting in Word.' : 'Tracked in Word with a reason for each change.'),
      row(choice.mode === 'accept' || !choice.included ? action('Track group',() => decide('track')) : null,
        choice.mode !== 'accept' && action('Accept group',() => decide('accept')),
        choice.included > 0 && action('Exclude group',() => decide('omit'),'quiet')));
    const list = box('results'), stamp = turn;
    body.append(list);
    send('group',{ kind:group,offset }).then(({ rows,total }) => {
      if (!alive() || turn !== stamp) return;
      list.replaceChildren(...rows.map(reviewRow));
      const more = pager(total,12);
      if (more) list.append(more);
    }).catch(error);
    return [summary,box('split',nav,body)];
  }
  function render() {
    if (!alive()) return;
    turn++;
    const busyReview = state.review && state.review.stage !== 'done';
    if (state.busy === 'running' && current === 'jobs') current = 'review';
    const page = !state.doc ? landing() : [header(),state.message && box('notice',state.message),
      !state.stale && navigator(), !state.stale && busyReview && progress(),
      !state.stale && (current === 'jobs' ? jobPanel() : current === 'review' && state.review ? reviewPanel() : mapPanel())];
    if (state.transient) page.unshift(box('notice','This review can only be kept until Bob closes. Local encrypted storage is unavailable.'));
    main.replaceChildren(...page.flat().filter(Boolean));
  }
  function close() {
    dismiss();
    clearTimeout(auto);
    el.replaceChildren();
    leave();
  }
  on((event) => {
    if (!alive()) return;
    if (event.expired) {
      close();
      el.append(p('Reopen Long documents for this account.'));
      return;
    }
    if (!event.refresh) return;
    clearTimeout(auto);
    auto = setTimeout(async () => {
      try {
        const value = await ask('view');
        if (!alive()) return;
        if (value.revision !== state?.revision) dismiss();
        replace(value);
      } catch (e) { error(e); }
    },65);
  });
  try { replace(await ask('view')); }
  catch (e) { close(); throw e; }
  return close;
}
