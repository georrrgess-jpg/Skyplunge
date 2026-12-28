'use strict';
// A temporary hold for Bob's non-urgent messages. The sender decides whether
// an alert is safe to defer. Never alter Windows or the user's saved settings.
const { nextMorning } = require('../memory/movie-night');
const { reaction } = require('./night');

function filmMode(ctx, memory, update, now = Date.now) {
  const {talk,agent} = ctx;
  let film, timer, guest, waiting, askedUntil = 0;
  const held = [];
  const end = () => {
    if (!film) return;
    clearTimeout(timer);
    film = null;
    for (const send of held.splice(0)) {
      try { Promise.resolve(send()).catch(() => {}); } catch { /* A sender's window may have closed. */ }
    }
    update();
  };
  function begin(movie, keep, message) {
    const {title,year,kind,minutes} = movie;
    const at = now(), until = at + (minutes+10)*60000;
    const item = { title,year,kind,minutes,at,due:nextMorning(at) };
    film = { title, genre:movie.genre || '', until, message };
    timer = setTimeout(end,until-at);
    timer.unref?.();
    guest = waiting = null;
    if (keep) {
      try { memory.pending(item); }
      catch { film.message += ' I couldn’t save the morning check-in.'; guest = item; }
    } else guest = item;
  }
  function morning() {
    const date = new Date(now()), hours = date.getHours();
    if (film || askedUntil > date.getTime() || hours < 6 || hours >= 12 || !talk.active || talk.state !== 'ready' || talk.muted || talk.busy ||
        talk.held || talk.asked || talk.speaking || talk.scribe?.on || talk.live?.line || ctx.speaker?.talking?.() ||
        agent?.running || agent?.approval || agent?.offered || ctx.electron?.powerMonitor?.getSystemIdleTime?.() >= 60) return;
    const item = guest || memory.read().pending;
    if (!item || item.asked || item.due > date.getTime() || item.due+6*3600e3 <= date.getTime()) return;
    const keep = !guest;
    // Mark it before speaking. A restart or a second clock tick must not ask twice.
    if (keep) memory.pending({ ...item, asked:true });
    else guest = null;
    askedUntil = item.due+6*3600e3;
    waiting = { item,keep,until:now()+90000,request:talk.request,epoch:talk.epoch };
    const text = 'In one word, how was “' + item.title + '”? Say “loved”, “okay”, “boring” or “skip”.';
    talk.emit('local-caption',{kind:'say',text,read:true});
    update();
    return true;
  }
  const prompt = () => waiting && waiting.epoch === talk.epoch && now() < waiting.until ? waiting.item.title : '';
  function rate(text) {
    const result = reaction(text);
    if (!prompt() || !result) throw Error('That check-in is closed.');
    const {item,keep} = waiting;
    if (keep) {
      if (result.skip) memory.pending(null);
      else memory.react(item,result.word,result.score);
    }
    waiting = null;
    return result.skip || !keep ? 'Thanks. I didn’t save a rating.' : 'Thanks. I’ll use that next time.';
  }
  function reset(retire = false) {
    if (retire) held.length = 0;
    askedUntil = 0;
    waiting = guest = null;
    end();
  }
  const clock = setInterval(() => {
    if (waiting && !prompt()) { waiting = null; update(); }
    try { morning(); } catch { /* A locked record stays private. */ }
  },60000);
  clock.unref?.();
  ctx.onQuit?.(() => { clearTimeout(timer); clearInterval(clock); held.length = 0; });
  return {
    begin,end,reset,morning,prompt,rate,
    status: () => film,
    quiet: () => !!film,
    listening: () => prompt() && waiting.request === talk.request,
    hold(fn) {
      if (!film || typeof fn !== 'function') return false;
      held.push(fn);
      return true;
    },
  };
}

module.exports = { filmMode };
