'use strict';
// What Bob has found out by himself about how he is used, where that saves money: whether the
// dearer speed is worth it on this line, how often in a day he is needed again after a break, and
// which short requests take more than one step. Numbers only, never what was said. They are kept
// with the settings, so that the first request of the next day already profits.
const MINUTE = 60e3, HOUR = 60 * MINUTE;

const SLOW_MS = 2600; // the first words at the standard speed take longer than this: then it is worth a try
const KNOWN = 4, TRIES = 3; // first replies at the standard speed before he tries the other, and how many he tries
const CLEARLY = 0.6, SOONER_MS = 900; // the dear speed has to be at most this part of the other, and save this much
const LATEST = 7; // times that are kept of each speed
const LOOK_AGAIN = 10; // when paying for speed, one reply in so many goes at the standard one, to see whether it still has to
const REST = 40; // first replies until he tries again after the dear speed was no better

const BREAK = 28 * MINUTE; // after that the cache has let go of what was kept for half an hour
const LATE = 7 * HOUR; // so long after the first request of a day not enough of it is left for that
const COMPANION = 3; // needed anew so often in a day, twelve hours in the cache cost less than half an hour each time

/** Days begin at four in the morning, for those who are up late. */
const dayOf = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * MINUTE - 4 * HOUR) / (24 * HOUR));
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const numbers = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => Number.isFinite(v)));

class Habits {
  constructor(settings, now = Date.now) {
    Object.assign(this, { settings, now });
    const kept = settings?.get?.('habits');
    const { quick = {}, goesOn = {}, day = {} } = kept && typeof kept === 'object' ? kept : {};
    this.goesOn = numbers(goesOn);
    this.day = numbers(day); // { from: its first request, last: the latest, times: how often he was needed anew, before: the same of the day before }
    this.lanes = {}; // 'job' and 'talk', whose replies are not alike: { standard, fast: ms to the first words, worth, rest, since }
    for (const lane of ['job', 'talk']) this.lanes[lane] = { standard: [], fast: [], worth: quick[lane] === 1, rest: 0, since: 0 };
  }

  save() {
    const quick = Object.fromEntries(Object.entries(this.lanes).filter(([, l]) => l.worth).map(([k]) => [k, 1]));
    const goesOn = Object.fromEntries(Object.entries(this.goesOn).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    const { last, ...day } = this.day, text = JSON.stringify({ quick, goesOn, day }); // the disk is not kept busy just for the time of the latest one
    if (text === this.saved || !this.settings?.set) return;
    this.saved = text;
    this.settings.set({ habits: { quick, goesOn, day: this.day } });
  }

  // --- the speed ---------------------------------------------------------------
  /** Whether the first reply is worth twice the price: only where the standard speed keeps them waiting and the other does not. */
  hurry(lane = 'talk') {
    const l = this.lanes[lane];
    if (l.worth) return l.since < LOOK_AGAIN;
    return !l.rest && l.standard.length >= KNOWN && middle(l.standard) > SLOW_MS;
  }

  /** How long the first words of a reply took. */
  took(lane, tier, ms) {
    const l = this.lanes[lane];
    if (!l || !(ms > 0)) return;
    const dear = tier === 'fast', list = dear ? l.fast : l.standard;
    list.push(Math.min(ms, 30e3));
    if (list.length > LATEST) list.shift();
    if (l.worth) {
      l.since = dear ? l.since + 1 : 0;
      // One slow reply says nothing. Two in a row that came soon enough do.
      if (!dear && l.standard.length > 1 && l.standard.slice(-2).every((t) => t <= SLOW_MS)) Object.assign(l, { worth: false, fast: [], standard: l.standard.slice(-2) });
      else if (dear && l.fast.length >= KNOWN && middle(l.fast) > SLOW_MS && !this.better(l)) Object.assign(l, { worth: false, fast: [], rest: REST });
      return;
    }
    if (l.rest) l.rest--;
    if (!dear || l.fast.length < TRIES) return;
    if (this.better(l)) Object.assign(l, { worth: true, since: 0 });
    else Object.assign(l, { fast: [], rest: REST });
  }

  better({ standard, fast }) {
    if (!standard.length || !fast.length) return false;
    const usual = middle(standard), dear = middle(fast);
    return dear <= usual * CLEARLY && usual - dear >= SOONER_MS;
  }

  // --- the day -------------------------------------------------------------------
  /** Another request goes to the model. */
  used() {
    const now = this.now(), { day } = this;
    if (!day.from || dayOf(now) !== dayOf(day.from)) this.day = { from: now, last: now, times: 1, ...(day.times ? { before: day.times } : {}) };
    else {
      if (now - day.last > BREAK) day.times++;
      day.last = now;
    }
  }

  /**
   * How long to keep what every conversation begins with, when it has to be put in the cache anyway.
   * @returns '12h' or '30m', or '' when yesterday tells nothing yet
   */
  lifetime() {
    const { from, times, before, last } = this.day, now = this.now(), first = !from || dayOf(now) !== dayOf(from), usual = first ? times : before;
    if (!usual) return '';
    if (first) return usual >= COMPANION ? '12h' : '30m';
    // Today may be busier than yesterday was. Late in it there is not enough left to come.
    const again = times + (now - last > BREAK ? 1 : 0);
    return Math.max(again, usual) >= COMPANION && now - from < LATE ? '12h' : '30m';
  }
}

module.exports = { Habits, SLOW_MS, KNOWN, TRIES, LOOK_AGAIN, REST, COMPANION };
