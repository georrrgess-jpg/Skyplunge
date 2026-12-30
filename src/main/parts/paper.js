'use strict';
// The morning paper: collects from public news sites, chooses on this PC, has one request write it, and keeps it encrypted.
const { voice, record, page, ask } = require('../daily/common');
const { collect, address, discover, article, picture } = require('../daily/feeds');
const { prefs, due, groups, choose, packet, edition, reading: timeOf, usage, length, localDay, BRIEF } = require('../daily/paper');
const { SOURCES, INTERESTS, named, plan } = require('../daily/sources');
const { example } = require('../daily/paper-example');
const { responseCost } = require('../openai');
const { understand } = require('../live/ask');
const { tidy } = require('../language');
const { saveNew } = require('../save-once');
const { size } = require('../sheets/paper');
const WHOLE_MS = 170000, SITE_MS = 16000, STORY_MS = 12000;
const AGAIN_MIN = [5, 15, 45, 90]; // so long after no news came, as when the PC has only just started and is not online yet
const PICTURE_WIDE = 1100, PICTURE_MOST = 420000;

async function local(ctx, p) {
  const { parts } = ctx;
  const [day, ...scores] = await Promise.allSettled([
    Promise.resolve().then(() => parts.widgets?.inside?.day(0)),
    ...p.teams.map(async (team) => {
      const q = understand(team + ' score');
      const found = q && await parts.live?.scores.find(q);
      return found?.answer || team + ' · No score available';
    }),
  ]);
  const d = day.value || {}, time = (t) => t ? new Date(t).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) + ' ' : '';
  return {
    agenda: [...(d.events || []).map((x) => (x.allDay ? 'All day · ' : time(x.start)) + x.title),
      ...(d.tasks || []).map((x) => time(x.at) + x.title)].slice(0,5),
    weather:d.weather?.answer || '', scores:scores.map((x) => x.value).filter(Boolean),
  };
}
/** @param fetch* what the tests put in place of the internet */
module.exports = (ctx,{ fetchFeed = collect, fetchStory = article, fetchPicture = picture, find = discover } = {}) => {
  const db = record(ctx,'paper'), { home, speaker, talk } = ctx;
  let job, step = 0, selected = 0, reading = false, ends, wake = false, schedule, tries = 0, again = 0, begun = false;
  const rememberSchedule = (s) => {
    schedule = {schedule:s.p?.schedule,time:s.p?.time,done:s.attempted};
  };
  /** What a paper costs: what the last one of this length did cost, or before the first one a careful guess. */
  function price({ costs = {} },minutes) {
    if (costs[minutes]) return { usd:costs[minutes], measured:true };
    try {
      const { model, tier } = ctx.agent.thrift.pick({ asked:'', stuck:0 });
      return { usd:responseCost(model,usage(minutes).usage,tier), measured:false };
    } catch { return null; }
  }
  const show = () => {
    const s = db.read(), p = s.p && { ...s.p, interests:s.p.interests || [], names:s.p.names || {}, off:s.p.off || [] }, issue = s.issue && { ...s.issue, reading:timeOf(s.issue) };
    return { p, issue, message:s.message, selected, busy:!!job, step, aloud:!!reading, today:localDay(new Date()), key:!!ctx.settings.key(),
      prices:Object.fromEntries([3,5,10].map((m) => [m,price(s,m)])), interests:INTERESTS, sources:SOURCES.map(({ name,url,interest }) => ({ name,url,interest })) };
  };
  function idle() { if (job) throw Error('I am already making a paper. It is still in progress.'); }
  // Give up the stop control as soon as another part takes the voice, or the last word is said.
  function release() {
    if (!reading) return;
    reading = false;
    clearInterval(ends);
    for (const event of ['silence','audio','windows']) speaker?.off?.(event,release);
    if (edge.active()) home.tell('paper',{ aloud:false });
  }
  function stop() {
    if (!reading) return;
    release();
    speaker.stop();
  }
  function abort() { job?.abort(); job = null; step = 0; stop(); }
  function current(stamp) {
    const s = db.read();
    if (!s.issue || s.issue.at !== stamp) throw Error('There is a newer edition now. Open it again.');
    return s;
  }
  /** 1 looking, 2 reading, 3 writing */
  function at(n) {
    step = n;
    if (edge.active()) home.tell('paper',{ step });
  }
  /** Asks the sites of this edition. Later ones only step in for an interest that got nothing. */
  async function gather(p,signal) {
    const { first, then, outside } = plan(p), missed = [], items = [];
    const from = async (s,beyond = false) => {
      let got = [];
      try { got = await fetchFeed(s.url,AbortSignal.any([signal,AbortSignal.timeout(SITE_MS)])); } catch {}
      if (!got?.length) { if (!beyond) missed.push(s); return; }
      items.push(...got.map((x,place) => ({ ...x, place, interest:s.interest, ...(beyond && { outside:true }), ...(s.name && !s.own && { source:s.name.replace(/ \([^)]*\)$/,'') }) })));
    };
    await Promise.all([...first.map((s) => from(s)),outside && from(outside,true)]);
    for (const s of then) {
      if (signal.aborted) break;
      if (!items.some((x) => x.interest === s.interest)) await from(s);
    }
    return { items, missed:missed.map((s) => s.name) };
  }
  /** Reads the chosen stories on their own sites, where these allow it. One with nothing in it gives its place to the next. */
  async function deepen(picked,signal) {
    const all = [...picked.stories,...picked.spare], items = all.flatMap((g) => g.items.slice(0,2)).filter((x) => !x.text).slice(0,16);
    await Promise.all(items.map(async (x) => {
      try {
        const text = await fetchStory(x.link,AbortSignal.any([signal,AbortSignal.timeout(STORY_MS)]));
        if (length(text) > length(x.summary) + 20) x.text = text;
      } catch {}
    }));
    signal.throwIfAborted();
    const said = (g) => Math.max(...g.items.map((x) => length(x.text || x.summary)));
    const stories = picked.stories.slice(), spare = picked.spare.filter((g) => said(g) >= 60);
    stories.forEach((g,i) => { if (g !== picked.surprise && said(g) < 45 && spare.length) stories[i] = spare.shift(); });
    // The story there is most to say about among the best three leads the page.
    const lead = stories.slice(0,3).filter((g) => g !== picked.surprise).sort((a,b) => Number(said(b) > 150) - Number(said(a) > 150))[0];
    if (lead && said(stories[0]) < 90) stories.unshift(...stories.splice(stories.indexOf(lead),1));
    return { ...picked, stories };
  }
  async function photo(group,signal) {
    const item = group?.items.find((x) => x.picture);
    if (!item) return null;
    try {
      const { type, bytes } = await fetchPicture(item.picture,AbortSignal.any([signal,AbortSignal.timeout(STORY_MS)]));
      const { nativeImage } = ctx.electron || {}, img = type !== 'image/webp' && nativeImage?.createFromBuffer(bytes);
      if (img && !img.isEmpty()) {
        const { width, height } = img.getSize();
        if (width < 300 || height < 160) return null;
        const small = width > PICTURE_WIDE ? img.resize({ width:PICTURE_WIDE, quality:'best' }) : img;
        return { data:'data:image/jpeg;base64,' + small.toJPEG(80).toString('base64'), from:item.source };
      }
      return bytes.length < PICTURE_MOST ? { data:`data:${type};base64,` + bytes.toString('base64'), from:item.source } : null;
    } catch { return null; }
  }
  /** @param again asks for another edition on a day that has one already. Only the button and the sentence for it do. */
  async function make(manual,anew = false) {
    idle();
    const state = db.read(), { attempted } = state, date = new Date(), today = localDay(date);
    if (!state.p || (!manual && !due(state.p,attempted,date))) return show();
    if (state.issue?.day === today && !(manual && anew)) return show();
    const p = { ...state.p, interests:state.p.interests || [] };
    db.put({ ...state, attempted:today, message:'The last paper was interrupted. Press Make my paper to try again.' });
    rememberSchedule({p,attempted:today});
    const controller = job = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(WHOLE_MS)]);
    let cost = 0;
    try {
      at(1);
      const facts = local(ctx,p).catch(() => ({})), { items, missed } = await gather(p,signal);
      signal.throwIfAborted();
      const pool = groups(items,p,state.ratings);
      if (!pool.length) throw Error('none');
      at(2);
      const picked = await deepen(choose(pool,p,date),signal), image = p.picture === false ? null : photo(picked.stories[0],signal);
      const request = packet(picked);
      let reply, why = '';
      at(3);
      try { reply = await ask(ctx,BRIEF,request,signal,2000 + picked.minutes * 450,(usd) => { cost += usd; }); }
      catch (e) { why = !ctx.settings.key() ? 'key' : ctx.agent.spent >= ctx.agent.limit ? 'limit' : 'writer'; }
      const stories = edition(picked,request,reply);
      const issue = { day:today, at:date.getTime(), missed, stories, cost, picture:await image, facts:await facts, votes:{}, linksOnly:stories.some((s) => !s.body), why };
      signal.throwIfAborted();
      db.put({ ...state, attempted:today, issue, message:'', costs:{ ...state.costs, ...(cost > 0 && { [picked.minutes]:cost }) } });
      selected = tries = again = 0;
      begun = false;
    } catch (e) {
      if (job === controller) {
        // Nothing came and nothing was asked of the model, so it is tried again by itself, a few times and with more and more time between.
        const free = !cost && step < 3, later = !manual && free && tries < AGAIN_MIN.length;
        const next = { ...state, attempted:later || (manual && free) ? attempted : today };
        if (!manual) {
          again = later ? Date.now() + AGAIN_MIN[tries] * 60000 : 0;
          tries = later ? tries + 1 : 0;
          if (!later) begun = false;
        }
        db.put({ ...next, message:later ? 'No news came yet. Are you online? I’ll try again in a while.' : signal.aborted ? 'The news sites took too long. Try again later.' : 'I found no news today. Are you online? Look at “Where the news comes from” under Change my paper.' });
        rememberSchedule(next);
      }
    } finally {
      if (job === controller) {
        job = null;
        step = 0;
        home.tell('paper',{ refresh:true });
      }
    }
    return show();
  }
  function rate({ at:stamp, i, vote }) {
    idle();
    const s = current(stamp), story = storyAt(s.issue,i);
    if (![1,-1,0].includes(vote)) throw Error('Choose a story first.');
    const scores = new Map(Object.entries(s.ratings || {})), change = vote - (s.issue.votes[i] || 0);
    for (const k of story.keys) {
      const n = (scores.get(k) || 0) + change;
      scores.delete(k);
      if (n) scores.set(k,Math.max(-4,Math.min(4,n)));
    }
    s.issue.votes[i] = vote;
    selected = i;
    db.put({ ...s, ratings:Object.fromEntries([...scores].slice(-200)) });
    return show();
  }
  function storyAt(issue,i) {
    if (!Number.isInteger(i) || i < 0 || i >= issue.stories.length) throw Error('Choose a story of this edition first.');
    return issue.stories[i];
  }
  function speak(key,words) {
    if (!speaker || speaker.mode() === 'off' || speaker.muted?.()) throw Error('My voice is off or muted.');
    // The same request can arrive from the voice shortcut and the open panel.
    // A different selection, an explicit stop or a later replay still works.
    if (reading.key === key && Date.now() - reading.started < 800) return;
    stop();
    speaker.say(words,{ as:'windows' });
    reading = {key,started:Date.now()};
    for (const event of ['silence','audio','windows']) speaker.once?.(event,release);
    if (speaker.talking) {
      ends = setInterval(() => { if (!speaker.talking()) release(); },1500);
      ends.unref?.();
    }
    if (edge.active()) home.tell('paper',{ aloud:true });
  }
  function spokenStory(s) {
    return [s.title, s.conflict ? 'The sources disagree' : s.compare ? 'The numbers differ' : '', s.body || s.quote,
      'From ' + s.links.map((x) => x.source).join(' and ')].filter(Boolean).join('. ').replace(/([.!?])\. /g,'$1 ');
  }
  function read(stamp) {
    const { issue } = current(stamp);
    speak('paper-'+stamp,[...issue.stories.map(spokenStory), 'End of the paper.'].join('. '));
  }
  function readStory({at:stamp,i}) {
    const story = storyAt(current(stamp).issue,i);
    speak('story-'+stamp+'-'+i,spokenStory(story));
    selected = i;
  }
  function readHeadlines(stamp) {
    const { issue } = current(stamp);
    speak('headlines-'+stamp,issue.stories.map((s,i) => (i+1) + '. ' + s.title).join('. '));
  }
  const edge = page(ctx,'paper',{
    view:show,
    example:() => { const issue = example(); return { ...show(), issue:{ ...issue, reading:timeOf(issue) } }; },
    save(data) {
      idle();
      const s = db.read(), p = prefs(data);
      db.put({ ...s, p, message:'' });
      rememberSchedule({...s,p});
      return show();
    },
    /** "BBC" or the address of a site. Known ones cost no request; for others the site itself is asked where its feed is. */
    async find(text,check) {
      const known = named(text);
      if (known.length) return { sites:known.map(({ name,url,interest }) => ({ name,url,interest })) };
      const found = await find(text,AbortSignal.timeout(25000));
      check();
      return { sites:[{ name:found.name, url:address(found.url) }] };
    },
    create:(data) => make(true,data?.again === true),
    cancel() { abort(); const s = db.read(); if (s.p) db.put({ ...s, message:'' }); return show(); },
    read, readStory, readHeadlines, stop, rate,
    select({ at:stamp,i }) { storyAt(current(stamp).issue,i); selected = i; },
    async source({ at:stamp,i,index }) {
      const { links } = storyAt(current(stamp).issue,i);
      if (!Number.isInteger(index) || !links[index]) throw Error('Choose a source of this story.');
      const { link } = links[index];
      await (ctx.openLink || ((u) => ctx.shell.openExternal(u)))(address(link));
    },
    async pdf(stamp,check) {
      current(stamp);
      const win = home.window();
      const bytes = await win.webContents.printToPDF({ pageSize:size(), printBackground:true });
      check(true);
      const { filePath, canceled } = await ctx.electron.dialog.showSaveDialog(win,{ title:'Save morning paper', defaultPath:'Morning paper.pdf',filters:[{name:'PDF',extensions:['pdf']}] });
      if (!filePath || canceled) return '';
      check();
      current(stamp);
      const r = await saveNew(/\.pdf$/i.test(filePath) ? filePath : filePath+'.pdf',bytes);
      return (r.reused ? 'Already saved at ' : 'Saved to ') + r.file;
    },
    clear() { abort(); for (const x of db.list()) db.drop(x.id); schedule = null; return show(); },
  },stop);
  voice(talk,'paper',{ order:7.15, match(text,info = {}) {
    if (info.practice || info.wasAsked) return;
    const t = tidy(text).replace(/[?!.]+$/,'').toLowerCase();
    // “Write a new paper” is more likely about school.
    const fresh = /^(?:make|write|print|give|get)(?: me)? (?:a|my|the) new (?:edition of (?:my|the) (?:morning )?paper|morning (?:edition|paper))$|^(?:make|get)(?: me)? (?:a|my) new (?:edition|paper)$/.test(t);
    const open = fresh || /^(?:open |show |read |make )?(?:(?:my|the|today's) )?morning paper$/.test(t);
    const focused = () => edge.active() && home.window().isFocused() && home.window().isVisible();
    if (!open && !(focused() && /^(?:read it to me|more like this|less of that|stop reading)$/.test(t))) return;
    return { care:'soon', run:() => {
      if (!open && !focused()) return { answer:'Return to the morning paper first.', voice:'' };
      if (!edge.active() && ctx.parts?.quick?.show) ctx.parts.quick.show('paper');
      else if (!edge.active()) home.open('paper');
      else if (open) home.open();
      const { issue, p } = db.read();
      if (open && !p) return { answer:'Choose what you like to read about. Then I make your first paper.' };
      if (fresh || (/^make /.test(t) && issue?.day !== localDay(new Date()))) {
        if (!job) make(true,fresh).catch(() => {});
        return { answer:'I’m making your paper.' };
      }
      if (!issue) return { answer:'There is no paper yet. Press “Make my paper”, or say “Make my morning paper”.' };
      if (t.startsWith('read ')) { read(issue.at); return { answer:'Reading the paper.', voice:'' }; }
      if (t === 'stop reading') { stop(); return { answer:'Stopped.', voice:'' }; }
      if (!open) {
        const vote = t.startsWith('more') ? 1 : -1;
        if (issue.votes[selected] === vote) return {answer:'I have that already.',voice:''};
        rate({at:issue.at,i:selected,vote});
        home.tell('paper',{ refresh:true,keepStory:true });
        return { answer:'I’ll use that in the next edition.' };
      }
      return { answer:issue.day === localDay(new Date()) ? 'Here’s your paper.' : 'Here’s your last paper. Say “Make a new paper” for today’s.' };
    } };
  } });
  // At most one paper by itself per local day even after waking or restarting.
  async function tick(first=false) {
    if (wake || job || !db.list().length) return;
    wake = true;
    try {
      if (!schedule) rememberSchedule(db.read());
      if (first) begun = true;
      if (schedule.schedule === 'start' && !begun) return;
      if (!due(schedule,schedule.done,new Date())) begun = false;
      else if (Date.now() >= again && ctx.electron?.net?.isOnline?.() !== false) await make(false);
    } catch {} finally { wake = false; }
  }
  const timer = setInterval(tick,60000), start = setTimeout(() => tick(true),3500);
  timer.unref?.(); start.unref?.();
  ctx.onQuit?.(() => { clearTimeout(start); clearInterval(timer); abort(); });
  return { list:db.list, drop(id) { abort(); db.drop(id); schedule = null; home.tell('paper',{refresh:true}); } };
};
