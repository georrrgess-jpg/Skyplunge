'use strict';
// "When does the sun set?" from the service that also gives the weather. Only the town is sent, and once a day.
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const DAY = '(?: (today|tonight|tomorrow|tomorrow (?:morning|evening|night)|this (?:morning|evening)))?', IN = '(?: in (.{2,40}?))?', WHEN = "(?:when|what time|(?:at )?what time)(?:'s| is| does| will| do)?(?: the)?";
const RISE = '(?:sunrise|sun ?up|dawn|sun (?:rise|rises|come up|comes up|coming up|rising|be up)|it (?:get|start getting|be) light|it (?:start to )?get light)', SET = '(?:sunset|sundown|sun ?down|sun (?:set|sets|go down|goes down|going down|setting|be down))', DARK = '(?:dusk|it (?:get|be|start getting|start to get) dark|it going to (?:get|be) dark|it getting dark)';
const TIME = `(?:(${RISE})|(${SET})|(${DARK}))`;
const FORMS = [
  ['at', `${WHEN} ${TIME}${DAY}${IN}${DAY}`],
  ['at', `(?:the )?(?:(sunrise)|(sunset))()(?: times?)?${DAY}${IN}${DAY}`],
  ['at', `(?:what(?:'s| is) the (?:time of )?|when(?:'s| is) today's )(?:(sunrise)|(sunset))()(?: time)?${DAY}${IN}${DAY}`],
  ['left', `how (?:long|much (?:time|longer)|many (?:hours|minutes))(?: is it| do (?:i|we) have(?: left)?| is there| left| are there)?(?: until| till| before| to)(?: the)? ${TIME}${DAY}${IN}`],
  ['light', `how (?:much|many (?:hours of)) (?:daylight|light)(?: (?:is|do (?:i|we) have))?(?: (?:still )?left)()()()${DAY}${IN}`],
  ['up', `(?:is|has) (?:(?:the )?sun (?:still up|up yet|up|already up|set(?: already| yet)?|down(?: already| yet)?|gone down(?: already| yet)?)|it (?:still light|dark)(?: already| yet| outside| out)*)()()()${DAY}${IN}`],
  ['length', `how (?:long is the day|long are the days|many hours of (?:daylight|sun|light) (?:are there|do we have|do i have|will there be))()()()${DAY}${IN}${DAY}`],
].map(([kind, s]) => [kind, new RegExp(`^${s}$`, 'i')]);
const HINT = /\bsun(?:rise|set|down| ?up)\b|\bsun (?:go|goes|come|comes|rise|rises|set|sets|still|up|down)\b|\b(?:get|getting) (?:dark|light)\b|\bdaylight\b|\b(?:does|is|will|has) the sun$/i;

/** @returns { kind: 'at' | 'left' | 'light' | 'up' | 'length', rise, dark, day: 0 | 1, place } or null */
function sunQuestion(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|and)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you )?(?:please )?(?:tell me |do you know )?/i, '').replace(/[ ,]+please$/i, '');
  if (t.length > 90) return null;
  for (const [kind, re] of FORMS) {
    const m = re.exec(t);
    if (!m) continue;
    const place = m[5] || '';
    if (/^(?:the|my|this|that|your|a|an|here|space|winter|summer|spring|autumn|january|february|march|april|may|june|july|august|september|october|november|december|\d+)\b/i.test(place)) return null;
    return { kind, rise: !!m[1], dark: !!m[3], day: /tomorrow/i.test(`${m[4] || ''} ${m[6] || ''}`) ? 1 : 0, place };
  }
  return null;
}

const RAD = Math.PI / 180, MIN = 60e3;
/** How many minutes it takes after sunset until it is dark there (the sun six degrees down), or null where it does not get so. */
function dusk(latitude, day) {
  const tilt = -23.44 * RAD * Math.cos((2 * Math.PI * (day + 10)) / 365), at = latitude * RAD;
  const hour = (height) => Math.acos((Math.sin(height * RAD) - Math.sin(at) * Math.sin(tilt)) / (Math.cos(at) * Math.cos(tilt))) / RAD;
  const minutes = (hour(-6) - hour(-0.833)) * 4;
  return Number.isFinite(minutes) ? Math.round(minutes) : null;
}

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).replace(/\s/g, ' ');
/** "2 hours and 10 minutes" */
function long(ms) {
  const all = Math.max(1, Math.round(ms / MIN)), h = Math.floor(all / 60), m = all % 60, of = (n, w) => n && `${n} ${w}${n === 1 ? '' : 's'}`;
  return [of(h, 'hour'), of(m, 'minute')].filter(Boolean).join(' and ');
}

class Sun {
  /** @param weather () => the Weather of ../weather */
  constructor({ weather, now = Date.now }) {
    Object.assign(this, { weather, now });
    this.kept = new Map(); // place -> { until, promise }: the sun keeps to its times, so once a day will do
  }

  read({ place: asked }) {
    const key = asked.toLowerCase(), w = this.weather(), old = this.kept.get(key), home = asked ? '' : JSON.stringify(w.home?.() || '');
    if (old && old.home === home && this.now() < old.until) return old.promise;
    const entry = { until: Infinity, home };
    entry.promise = w.find(asked).then(async (place) => {
      const d = await w.json(FORECAST, { latitude: place.latitude, longitude: place.longitude, daily: 'sunrise,sunset', timezone: 'auto', forecast_days: 2 });
      const zone = d.utc_offset_seconds * 1000, times = (list) => list.slice(0, 2).map((t) => Date.parse(`${t}Z`)); // written without a zone, in the time of that place
      const got = { place, zone, rise: times(d.daily.sunrise), set: times(d.daily.sunset) };
      if (![zone, ...got.rise, ...got.set].every(Number.isFinite)) throw new Error('the times are not there');
      entry.until = (Math.floor((this.now() + zone) / 864e5) + 1) * 864e5 - zone; // midnight there
      return got;
    });
    this.kept.set(key, entry);
    entry.promise.catch(() => this.kept.get(key) === entry && this.kept.delete(key));
    if (this.kept.size > 20) this.kept.delete(this.kept.keys().next().value);
    return entry.promise;
  }

  match(text, about = {}) {
    if (about.wasAsked || !this.weather()) return null;
    const q = sunQuestion(text);
    if (!('spoken' in about) && !about.practice && (q || HINT.test(text))) this.read(q || { place: '' }).catch(() => {});
    return q && { care: 'soon', run: () => this.answer(q) };
  }

  async answer(q) {
    try {
      const { place, zone, rise, set } = await this.read(q);
      const here = this.now() + zone, dark = set.map((t) => t + (dusk(place.latitude, Math.floor(here / 864e5) % 365.25) ?? NaN) * MIN); // the clock of that place, as if it were that of Greenwich
      return { answer: `${this.tell(q, { here, rise, set, dark }, `in ${place.name}`)}.` };
    } catch (e) {
      console.error('Sunrise and sunset:', e.message);
      return null;
    }
  }

  tell({ kind, rise: up, dark: night, day }, { here, rise, set, dark }, there) {
    const when = (d) => (d ? 'tomorrow' : 'today'), light = here > rise[0] && here < set[0];
    if (kind === 'length') return `The day is ${long(set[day] - rise[day])} long ${when(day)} ${there}`;
    if (kind === 'light' && light) return `${long(set[0] - here).replace(/^./, (c) => c.toUpperCase())}. The sun sets at ${clock(set[0])} ${there}`;
    if (kind === 'up' || kind === 'light') return light ? `The sun is up until ${clock(set[0])} ${there}` : here < rise[0] ? `The sun is not up yet. It rises at ${clock(rise[0])} ${there}` : `The sun set at ${clock(set[0])} ${there}`;
    const dusky = night && Number.isFinite(dark[0]), times = up ? rise : dusky ? dark : set;
    const d = day || (here >= times[0] && (up || kind === 'left') ? 1 : 0), over = here >= times[d];
    const at = `${clock(times[d])} ${when(d)} ${there}`, left = kind === 'left' && !day ? `, ${long(times[d] - here)} from now` : '';
    if (dusky) return over ? `It has been dark since about ${clock(dark[0])} ${there}` : `It gets dark at about ${at}${left}. The sun sets at ${clock(set[d])}`;
    return over ? `The sun set at ${at}` : `The sun ${up ? 'rises' : 'sets'} at ${at}${left}`;
  }
}

module.exports = { Sun, sunQuestion, dusk };
