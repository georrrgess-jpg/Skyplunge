'use strict';
// "When does the sun set?" from the service that also gives the weather. Only the town is sent.
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const SUN = /^(?:(?:when|what time)(?:'s| is| does| will| do)?(?: the)? (?:(sunrise|sunset)|sun (rise|set|come up|go down|rises|sets|comes up|goes down)|it get (dark|light))|when(?:'s| is) it going to get (dark|light))(?: (today|tonight|tomorrow))?(?: in (.{2,40}?))?(?: (today|tonight|tomorrow))?$/i;

/** @returns { rise, day: 0 | 1, place } or null */
function sunQuestion(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|and)[ ,]+)*(?:bob[ ,.!]+)?/i, '').replace(/[ ,]+please$/i, '');
  const m = SUN.exec(t);
  if (!m || (m[6] && /^(?:the|my|this|that|your|a|an|here)\b/i.test(m[6]))) return null;
  return { rise: /rise|come|light/i.test(m[1] || m[2] || m[3] || m[4]), day: /tomorrow/i.test(m[5] || m[7] || '') ? 1 : 0, place: m[6] || '' };
}

class Sun {
  /** @param weather () => the Weather of ../weather */
  constructor({ weather, now = Date.now }) {
    Object.assign(this, { weather, now });
  }

  read(q) {
    const w = this.weather();
    return w.find(q.place).then((place) => w.remember(w.reports, `sun ${place.latitude},${place.longitude}`, () => w.json(FORECAST, { latitude: place.latitude, longitude: place.longitude, daily: 'sunrise,sunset', timezone: 'auto', forecast_days: 2 })).then((d) => ({ place, d })));
  }

  match(text, about = {}) {
    const q = !about.wasAsked && this.weather() && sunQuestion(text);
    if (!q) return null;
    if (!('spoken' in about)) this.read(q).catch(() => {});
    return { care: 'soon', run: () => this.answer(q) };
  }

  async answer({ rise, day, place: asked }) {
    try {
      const { place, d } = await this.read({ place: asked });
      const at = (i) => d.daily[rise ? 'sunrise' : 'sunset'][i];
      const there = this.now() + d.utc_offset_seconds * 1000, over = (i) => Date.parse(`${at(i)}Z`) < there; // the times of that place, written without a zone
      const m = /T(\d\d):(\d\d)/.exec(at(rise && !day && over(0) ? (day = 1) : day));
      const clock = `${Number(m[1]) % 12 || 12}:${m[2]} ${m[1] < 12 ? 'AM' : 'PM'}`;
      return { answer: `The sun ${!day && over(0) ? 'set' : rise ? 'rises' : 'sets'} at ${clock} ${day ? 'tomorrow' : 'today'} in ${place.name}.` };
    } catch (e) {
      console.error('Sunrise and sunset:', e.message);
      return null;
    }
  }
}

module.exports = { Sun, sunQuestion };
