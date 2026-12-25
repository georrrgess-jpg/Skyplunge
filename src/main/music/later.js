'use strict';
// "Stop the music in 30 minutes", "at eleven" or "after this song": it fades out by itself and is paused, for
// falling asleep or for the end of a break. Nothing is said when it happens, and nothing is started by it.
const { duration, clock } = require('../pc/phrases');

const MUSIC = '(?:the |my |this )?(?:music|song|songs|playlist|playback|podcast|audio ?book|radio|spotify)', END = '(?:stop|pause|turn off|switch off|shut off|end|fade out|kill|cut)';
const TIME = '(?:(?:in|after) (.{2,30})|at (.{1,20}))';
const LATER = [new RegExp(`^${END} ${MUSIC} ${TIME}$`, 'i'), new RegExp(`^(?:turn|fade|switch) ${MUSIC} (?:off|out) ${TIME}$`, 'i')];
const FIRST = new RegExp(`^${TIME},? (?:${END} ${MUSIC}|(?:turn|fade|switch) ${MUSIC} (?:off|out))$`, 'i');
const TIMER = new RegExp(`^(?:set |start |put on )?(?:a |the )?(?:(.{2,30}?) )?(?:music |spotify )(?:sleep )?timer(?: (?:for|of) (.{2,30}))?$`, 'i');
const SONG = '(?:this|the|the current) (?:song|track|one|episode)', OVER = '(?:ends|is over|finishes|is done|is finished)';
const AFTER = [new RegExp(`^${END} ${MUSIC} (?:(?:after|when) ${SONG}(?: ${OVER})?|when (?:it|this) ${OVER})$`, 'i'), new RegExp(`^(?:after ${SONG}|when ${SONG} ${OVER}),? ${END} ${MUSIC}$`, 'i')];
const STAY = new RegExp(`^(?:(?:don't|do not) (?:${END}) ${MUSIC}(?: (?:any ?more|after all|then))?|keep ${MUSIC} (?:on|playing|going)|(?:cancel|stop|forget|turn off) (?:the |my )?(?:music|spotify) (?:sleep )?timer)$`, 'i');
const WHEN = new RegExp(`^(?:when|what time) (?:will|does|is) ${MUSIC} (?:stop|end|turn off|go(?:ing)? off|going to (?:stop|end))$|^how long (?:is|will) (?:left (?:on|of) )?(?:the |my )?music (?:sleep )?timer(?: run)?$`, 'i');
const FADE = new RegExp(`^(?:fade out ${MUSIC}|fade ${MUSIC} out|let ${MUSIC} fade(?: out)?)(?: (?:now|slowly|gently))*$`, 'i');
const LEFT = new RegExp(`^(?:how (?:much|long|much time) (?:is|does) (?:still )?(?:left (?:of|on|in|for) )?${SONG}(?: (?:have |has )?(?:left|to go|still go))?|how (?:much|long) (?:is )?left (?:of|on|in) ${SONG}|when (?:is|does) ${SONG} (?:over|end|finish))$`, 'i');
const LONGEST = 12 * 36e5;

/** @returns { act: 'at', at } | { act: 'after' | 'stay' | 'when' | 'fade' } | { act: 'left', whole: how long it is altogether } or null */
function read(text, now = Date.now()) {
  const t = text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|ok(?:ay)?|please|bob|can you|could you|would you|will you)[,! ]+)+/i, '').replace(/,? (?:please|bob|for me)$/i, '');
  if (t.length > 90) return null;
  if (FADE.test(t)) return { act: 'fade' };
  if (LEFT.test(t)) return { act: 'left', whole: !/left|to go|over|end|finish/i.test(t) };
  if (AFTER.some((re) => re.test(t))) return { act: 'after' };
  if (STAY.test(t)) return { act: 'stay' };
  if (WHEN.test(t)) return { act: 'when' };
  const m = LATER.map((re) => re.exec(t)).find(Boolean) || FIRST.exec(t), timer = !m && TIMER.exec(t);
  const span = m ? m[1] : timer && (timer[2] || timer[1]), ms = span ? duration(span.replace(/^about /i, '').replace(/^(\d+)[- ](minute|hour)$/i, '$1 $2s')) : 0;
  const at = ms ? now + ms : m?.[2] ? clock(m[2], now) : 0;
  return at > now && at - now <= LONGEST ? { act: 'at', at } : null;
}

/** "30 minutes", "an hour and 5 minutes" */
function long(ms) {
  if (ms < 59500) return `${Math.max(1, Math.round(ms / 1000))} second${ms < 1500 ? '' : 's'}`;
  const min = Math.round(ms / 6e4), h = Math.floor(min / 60), m = min % 60;
  return [h && (h === 1 ? 'an hour' : `${h} hours`), m && (m === 1 ? 'a minute' : `${m} minutes`)].filter(Boolean).join(' and ');
}
const played = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000)), m = Math.floor(s / 60), one = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return m > 59 ? long(ms) : [m && one(m, 'minute'), s % 60 && one(s % 60, 'second')].filter(Boolean).join(' and ');
};
const time = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** @param o { music, fade(going) => makes it quieter bit by bit and @returns how to have it as loud as before } */
function laterSkill({ music, fade = async () => () => {}, now = Date.now }) {
  let due = null; // { at, timer } or { after: true, off }
  const clear = () => {
    clearTimeout(due?.timer);
    due?.off?.();
    due = null;
  };
  async function stop(mine) {
    const going = () => due === mine;
    if (!(await music.now().catch(() => null))?.playing) return void (going() && clear());
    const back = await fade(going);
    // Said in the middle of it: "keep the music on".
    if (going() && (await music.now().catch(() => null))?.playing) await music.act('pause');
    setTimeout(back, going() ? 500 : 0).unref?.(); // for the next time, once it is silent
    if (going()) clear();
  }
  const DOES = {
    async at({ at }) {
      clear();
      const mine = (due = { at });
      mine.timer = setTimeout(() => stop(mine).catch((e) => console.error('Music:', e.message)), at - now());
      const s = await music.now().catch(() => null);
      return { answer: `The music fades out in ${long(at - now())}, at ${time(at)}.${s && !s.playing ? ' It’s paused right now.' : ''}` };
    },
    async after() {
      const s = await music.now().catch(() => undefined);
      if (!s?.title) return s === undefined ? null : { answer: 'I can’t see a song playing on this PC.' };
      clear();
      const mine = (due = { after: true });
      mine.off = music.onTrack((next) => due === mine && next && next.title !== s.title && (clear(), next.playing && music.act('pause')), 400);
      return { answer: `The music stops after ${s.title}.` };
    },
    async fade() {
      if (!(await music.now().catch(() => null))?.playing) return { answer: 'Nothing is playing that I could fade out.' };
      clear();
      stop((due = { at: now() })).catch((e) => console.error('Music:', e.message));
      return { answer: 'Fading it out.', voice: '' };
    },
    async left({ whole }) {
      const s = await music.now().catch(() => undefined);
      if (s === undefined) return null;
      if (!s?.title) return { answer: 'I can’t see a song playing on this PC.' };
      if (!(s.length > 0) || (!whole && !(s.at >= 0))) return { answer: `${s.app || 'The player'} doesn’t say how long ${s.title} is.` };
      return { answer: whole ? `${s.title} is ${played(s.length)} long.` : s.length - s.at < 1000 ? `${s.title} is just ending.` : `${played(s.length - s.at)} of ${s.title} ${/^1 (?:minute|second)$/.test(played(s.length - s.at)) ? 'is' : 'are'} left.` };
    },
    async stay() {
      clear();
      return { answer: 'Okay, the music stays on.' };
    },
    async when() {
      return { answer: due.after ? 'After this song.' : `At ${time(due.at)}, in ${long(due.at - now())}.` };
    },
  };
  return {
    order: 9.5, // before the reminders, for which "in 30 minutes" would do as well
    brief: true,
    close: clear,
    match(text, { running, wasAsked } = {}) {
      if (wasAsked) return null;
      const r = read(text, now());
      if (!r || (running && !/^(?:when|left)$/.test(r.act)) || (/^(?:stay|when)$/.test(r.act) && !due)) return null;
      return { care: r.act === 'left' ? 'now' : 'soon', reads: r.act === 'left', run: () => DOES[r.act](r) };
    },
  };
}

module.exports = { laterSkill, read };
