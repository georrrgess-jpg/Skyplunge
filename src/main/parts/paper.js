'use strict';
const { voice, record, page, ask } = require('../daily/common');
const { collect, address } = require('../daily/feeds');
const { prefs, due, groups, packet, edition, localDay, BRIEF } = require('../daily/paper');
const { understand } = require('../live/ask');
const { tidy } = require('../language');
const { saveNew } = require('../save-once');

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
module.exports = (ctx,{fetchFeed=collect}={}) => {
  const db = record(ctx,'paper'), { home, speaker, talk } = ctx;
  let job, selected = 0, reading = false, wake = false, schedule;
  const rememberSchedule = (s) => {
    schedule = {schedule:s.p?.schedule,time:s.p?.time,done:s.attempted};
  };
  const show = () => {
    const { p, issue, message } = db.read();
    return { p, issue, message, selected, busy:!!job, today:localDay(new Date()) };
  };
  function idle() { if (job) throw Error('An edition is already in progress.'); }
  // Give up the stop control as soon as another part takes the voice.
  function release() {
    reading = false;
    for (const event of ['silence','audio','windows']) speaker?.off?.(event,release);
  }
  function stop() {
    if (!reading) return;
    release();
    speaker.stop();
  }
  function abort() { job?.abort(); job = null; stop(); }
  function current(stamp) {
    const s = db.read();
    if (!s.issue || s.issue.at !== stamp) throw Error('Reopen the current edition.');
    return s;
  }
  async function make(manual) {
    idle();
    const state = db.read(), { p, attempted } = state, date = new Date(), today = localDay(date);
    if (!p || (!manual && !due(p,attempted,date))) return show();
    if (state.issue?.day === today) return show();
    db.put({ ...state, attempted:today, message:'The previous edition was interrupted. Choose Make paper to retry.' });
    rememberSchedule({p,attempted:today});
    const controller = job = new AbortController();
    const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(95000)]);
    try {
      const feeds = await Promise.allSettled(p.feeds.map((url) => fetchFeed(url,AbortSignal.any([signal,AbortSignal.timeout(16000)]))));
      const missed = p.feeds.filter((_,i) => !feeds[i].value?.length).map((u) => new URL(u).hostname);
      const pool = groups(feeds.flatMap((x) => x.value || []),p,state.ratings);
      signal.throwIfAborted();
      if (!pool.length) throw Error('No recent stories. Check your feed URLs and permissions.');
      const request = packet(pool,p,date);
      let reply;
      const facts = local(ctx,p).catch(() => ({}));
      try { reply = await ask(ctx,BRIEF,request,signal,4000); } catch {}
      const stories = edition(pool,request,reply);
      const issue = { day:today, at:date.getTime(), minutes:request.minutes, missed, stories,
        facts:await facts, votes:{}, linksOnly:stories.some((s) => !s.body) };
      signal.throwIfAborted();
      db.put({ ...state, attempted:today, issue, message:'' });
      selected = 0;
    } catch (e) {
      if (job === controller) db.put({ ...state, attempted:today, message:signal.aborted ? 'I ran out of time. Try again later.' : 'No edition today. Check the public feed addresses and site permissions.' });
    } finally {
      if (job === controller) {
        job = null;
        home.tell('paper',{ refresh:true });
      }
    }
    return show();
  }
  function rate({ at, i, vote }) {
    idle();
    const s = current(at), story = storyAt(s.issue,i);
    if (![1,-1,0].includes(vote)) throw Error('Select a story first.');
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
    if (!Number.isInteger(i) || i < 0 || i >= issue.stories.length) throw Error('Select an available story first.');
    return issue.stories[i];
  }
  function speak(key,words) {
    if (!speaker || speaker.mode() === 'off' || speaker.muted?.()) throw Error('Bob’s voice is off or muted.');
    // The same request can arrive from the voice shortcut and the open panel.
    // A different selection, an explicit stop or a later replay still works.
    if (reading.key === key && Date.now() - reading.started < 800) return;
    stop();
    speaker.say(words,{ as:'windows' });
    reading = {key,started:Date.now()};
    for (const event of ['silence','audio','windows']) speaker.once?.(event,release);
  }
  function spokenStory(s) {
    return [s.title, s.conflict ? 'Sources disagree' : s.compare ? 'Figures differ' : '', s.body,
      'From ' + s.links.map((x) => x.source).join(' and ')].filter(Boolean).join('. ');
  }
  function read(at) {
    const { issue } = current(at);
    speak('paper-'+at,[...issue.stories.map(spokenStory), 'End of the paper.'].join('. '));
  }
  function readStory({at,i}) {
    const story = storyAt(current(at).issue,i);
    speak('story-'+at+'-'+i,spokenStory(story));
    selected = i;
  }
  function readHeadlines(at) {
    const { issue } = current(at);
    speak('headlines-'+at,issue.stories.map((s,i) => (i+1) + '. ' + s.title).join('. '));
  }
  const edge = page(ctx,'paper',{
    view:show,
    save(data) {
      idle();
      const s = db.read(), p = prefs(data);
      db.put({ ...s, p, message:'' });
      rememberSchedule({...s,p});
      return show();
    },
    create:() => make(true),
    read, readStory, readHeadlines, stop, rate,
    select({ at,i }) { storyAt(current(at).issue,i); selected = i; },
    async source({ at,i,index }) {
      const { links } = storyAt(current(at).issue,i);
      if (!Number.isInteger(index) || !links[index]) throw Error('Choose an available source.');
      const { link } = links[index];
      await (ctx.openLink || ((u) => ctx.shell.openExternal(u)))(address(link));
    },
    async pdf(at,check) {
      current(at);
      const win = home.window();
      const bytes = await win.webContents.printToPDF({ pageSize:'A4', printBackground:true });
      check(true);
      const { filePath, canceled } = await ctx.electron.dialog.showSaveDialog(win,{ title:'Save morning paper', defaultPath:'Morning paper.pdf',filters:[{name:'PDF',extensions:['pdf']}] });
      if (!filePath || canceled) return '';
      check();
      current(at);
      const r = await saveNew(/\.pdf$/i.test(filePath) ? filePath : filePath+'.pdf',bytes);
      return (r.reused ? 'Already saved at ' : 'Saved to ') + r.file;
    },
    clear() { abort(); for (const x of db.list()) db.drop(x.id); schedule = null; return show(); },
  },stop);
  voice(talk,'paper',{ order:7.15, match(text,info = {}) {
    if (info.practice || info.wasAsked) return;
    const t = tidy(text).replace(/[?!.]+$/,'').toLowerCase();
    const open = /^(?:open |show |read |make )?(?:(?:my|the|today's) )?morning paper$/.test(t);
    const focused = () => edge.active() && home.window().isFocused() && home.window().isVisible();
    if (!open && !(focused() && /^(?:read it to me|more like this|less of that|stop reading)$/.test(t))) return;
    return { care:'soon', run:() => {
      if (!open && !focused()) return { answer:'Return to the morning paper first.', voice:'' };
      if (!edge.active() && ctx.parts?.quick?.show) ctx.parts.quick.show('paper');
      else if (!edge.active()) home.open('paper');
      else if (open) home.open();
      const { issue } = db.read();
      if (!issue) return { answer:'Choose your feeds and make the first edition in Morning paper.' };
      if (t.startsWith('read ')) { read(issue.at); return { answer:'Reading the paper.', voice:'' }; }
      if (t === 'stop reading') { stop(); return { answer:'Stopped.', voice:'' }; }
      if (!open) {
        const vote = t.startsWith('more') ? 1 : -1;
        if (issue.votes[selected] === vote) return {answer:'That preference is already saved.',voice:''};
        rate({at:issue.at,i:selected,vote});
        home.tell('paper',{ refresh:true,keepStory:true });
        return { answer:'I’ll use that in the next edition.' };
      }
      return { answer:'Here’s your latest edition.' };
    } };
  } });
  // At most one automatic attempt per local day even after waking or restarting.
  async function tick(first=false) {
    if (wake || job || !db.list().length) return;
    wake = true;
    try {
      if (!schedule) rememberSchedule(db.read());
      if (schedule.schedule === 'start' && !first) return;
      if (due(schedule,schedule.done,new Date())) await make(false);
    } catch {} finally { wake = false; }
  }
  const timer = setInterval(tick,60000), start = setTimeout(() => tick(true),3500);
  timer.unref?.(); start.unref?.();
  ctx.onQuit?.(() => { clearTimeout(start); clearInterval(timer); abort(); });
  return { list:db.list, drop(id) { abort(); db.drop(id); schedule = null; home.tell('paper',{refresh:true}); } };
};
