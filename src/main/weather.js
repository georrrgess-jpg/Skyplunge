'use strict';
// Weather without the model. Data by Open-Meteo.com (CC BY 4.0), place names
// from GeoNames. Only the name of a town is sent, never anything about the user.

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const PLACES = 'https://geocoding-api.open-meteo.com/v1/search';
const FRESH_MS = 10 * 60e3;

const kind = (code) =>
  code === 0 ? ['clear', 'clear'] : code <= 2 ? ['partly', code === 1 ? 'mostly clear' : 'partly cloudy'] : code === 3 ? ['cloud', 'cloudy'] : code <= 48 ? ['fog', 'foggy'] : code <= 57 ? ['rain', 'drizzly'] : code <= 67 ? ['rain', code >= 66 ? 'icy with freezing rain' : code === 65 ? 'pouring' : 'rainy'] : code <= 77 ? ['snow', code === 75 ? 'snowing hard' : 'snowy'] : code <= 82 ? ['rain', 'showery'] : code <= 86 ? ['snow', 'snowy'] : ['storm', 'stormy'];

class Weather {
  /** @param home() the user's town, @param fahrenheit() how they read temperatures */
  constructor({ fetch: get = fetch, home, fahrenheit }) {
    Object.assign(this, { get, home, fahrenheit });
    this.places = new Map();
    this.reports = new Map();
  }

  async json(url, params) {
    const r = await this.get(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error(`weather service answered ${r.status}`);
    return r.json();
  }

  /** Reads from memory for ten minutes, and shares a request that is already on its way. */
  remember(map, key, make) {
    const old = map.get(key);
    if (old && Date.now() - old.at < (map === this.places ? Infinity : FRESH_MS)) return old.value;
    const value = make();
    map.set(key, { at: Date.now(), value });
    value.catch(() => map.delete(key));
    return value;
  }

  find(name) {
    const { town, zone } = name ? { town: name } : this.home();
    return this.remember(this.places, `${town}|${zone || ''}`.toLowerCase(), async () => {
      // "Portland, Oregon": look up the town, then use the rest to choose.
      const [first, ...more] = town.split(',').map((s) => s.trim());
      const { results = [] } = await this.json(PLACES, { name: first, count: 10, language: 'en', format: 'json' });
      const hint = more.join(' ').toLowerCase();
      const best = results.find((r) => zone && r.timezone === zone) || results.find((r) => hint && [r.admin1, r.country, r.country_code].some((x) => x && x.toLowerCase().includes(hint))) || results[0];
      if (!best) throw Object.assign(new Error(`no place called ${town}`), { unknown: town });
      return { name: best.name, latitude: best.latitude, longitude: best.longitude };
    });
  }

  report(place) {
    const f = this.fahrenheit();
    return this.remember(this.reports, `${place.latitude},${place.longitude},${f}`, () =>
      this.json(FORECAST, {
        latitude: place.latitude,
        longitude: place.longitude,
        current: 'temperature_2m,apparent_temperature,weather_code,is_day',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
        hourly: 'temperature_2m,precipitation_probability,weather_code',
        temperature_unit: f ? 'fahrenheit' : 'celsius',
        timezone: 'auto',
        forecast_days: 7,
      }),
    );
  }

  /** Starts fetching while the question is still being asked. */
  prepare(q) {
    this.find(q.place).then((p) => this.report(p)).catch(() => {});
  }

  /**
   * @returns { answer, card, voice } in words a person would use. What is spoken leaves out the town, which they know, and what the
   * card shows as well. There are only so many such sentences, so most of them have been made before.
   */
  async answer({ place: asked, when, about, part }) {
    const place = await this.find(asked);
    const report = await this.report(place), { current: c, daily: d } = report;
    const hours = part && hoursOf(report, when, part);
    if (hours?.length) return this.spell(hours, { place, when, part, about, night: PARTS[part]?.[0] >= 18 });
    const days = d.time.map((date, i) => ({
      name: new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
      hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), wet: d.precipitation_probability_max[i] ?? 0, code: d.weather_code[i],
    }));
    const where = `in ${place.name}`;
    const snowy = (x) => kind(x.code)[0] === 'snow';
    const wetness = (x) => (x.wet >= 60 ? `${snowy(x) ? 'Snow' : 'Rain'} is likely` : x.wet >= 25 ? `There’s a ${x.wet} percent chance of ${snowy(x) ? 'snow' : 'rain'}` : 'It should stay dry');

    if (when === 'week' || when === 'weekend') {
      const span = when === 'week' ? days : days.filter((x) => /^S/.test(x.name));
      const wet = span.filter((x) => x.wet >= 50).map((x) => x.name);
      const lo = Math.min(...span.map((x) => x.lo)), hi = Math.max(...span.map((x) => x.hi));
      const worst = span.find((x) => x.wet >= 50) || span[0];
      return {
        answer: `${when === 'week' ? 'This week' : 'This weekend'} ${where}, expect ${lo} to ${hi} degrees. ${wet.length ? `It’ll likely be wet on ${wet.length > 3 ? 'most days' : list(wet)}.` : 'It should stay mostly dry.'}`,
        voice: `Expect ${lo} to ${hi} degrees. ${wet.length ? `It’ll likely be wet on ${wet.length > 3 ? 'most days' : list(wet)}.` : 'It should stay mostly dry.'}`,
        common: true,
        card: card(place, worst.code, `${hi}°`, hi, lo, worst.wet),
      };
    }
    let i = when === 'now' || when === 'today' ? 0 : when === 'tomorrow' ? 1 : days.findIndex((x) => x.name.toLowerCase() === when);
    if (i < 0) i = 0;
    const day = days[i];
    if (when === 'now' || (when === 'today' && about === 'all')) {
      const t = Math.round(c.temperature_2m), feels = Math.round(c.apparent_temperature);
      const lead = { ice: c.temperature_2m <= (this.fahrenheit() ? 34 : 1) ? 'Yes. ' : 'No. ', dry: drying(day.wet), rain: day.wet >= 60 ? 'Yes, probably. ' : day.wet >= 25 ? 'Maybe. ' : 'Doesn’t look like it. ', snow: snowy(day) && day.wet >= 40 ? 'Yes, probably. ' : 'Doesn’t look like it. ' }[about] || '';
      const feel = Math.abs(feels - t) >= 3 ? `, and feels like ${feels}` : '';
      const voice = about === 'rain' || about === 'snow' ? `${lead}${wetness(day)}.` : `It’s ${t} degrees and ${kind(c.weather_code)[1]}. ${wetness(day)}.`;
      return { answer: `${lead}It’s ${t} degrees and ${kind(c.weather_code)[1]} ${where}${feel}. ${wetness(day)}, with a high of ${day.hi}.`, voice, common: true, card: card(place, c.weather_code, `${t}°`, day.hi, day.lo, day.wet, c.is_day === 0) };
    }
    const name = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : day.name;
    const lead = { ice: icy(day.lo, this.fahrenheit()), dry: drying(day.wet), rain: day.wet >= 60 && !snowy(day) ? 'Yes, probably. ' : day.wet >= 25 ? 'Maybe. ' : 'Doesn’t look like it. ', snow: snowy(day) && day.wet >= 40 ? 'Yes, probably. ' : 'Doesn’t look like it. ' }[about] || '';
    return { answer: `${lead}${name} ${where} looks ${kind(day.code)[1]}, with a high of ${day.hi} and a low of ${day.lo}. ${wetness(day)}.`, voice: about === 'rain' || about === 'snow' ? `${lead}${wetness(day)}.` : `${name} looks ${kind(day.code)[1]}, with a high of ${day.hi}. ${wetness(day)}.`, common: true, card: card(place, day.code, `${day.hi}°`, day.hi, day.lo, day.wet) };
  }
}

/** Part of a day, hour by hour: "Yes, probably from about 3 PM. This afternoon in Leeds looks rainy, 11 to 13 degrees." */
Weather.prototype.spell = function spell(hours, { place, when, part, about, night }) {
  const wet = Math.max(...hours.map((h) => h.wet)), from = hours.find((h) => h.wet >= 50), temps = hours.map((h) => h.t), lo = Math.min(...temps), hi = Math.max(...temps);
  const worst = hours.reduce((a, b) => (b.wet > a.wet || (b.wet === a.wet && b.code > a.code) ? b : a)), snow = kind(worst.code)[0] === 'snow';
  const after = from && from !== hours[0] ? ` from about ${clock(from.hour)}` : '';
  const lead = { ice: icy(lo, this.fahrenheit()), dry: drying(wet), rain: wet >= 60 && !snow ? `Yes, probably${after}. ` : wet >= 25 ? 'Maybe. ' : 'Doesn’t look like it. ', snow: snow && wet >= 40 ? `Yes, probably${after}. ` : 'Doesn’t look like it. ' }[about] || '';
  const name = part === 'later' ? 'The rest of today' : part === 'tonight' ? 'Tonight' : when === 'tomorrow' ? `Tomorrow ${part}` : `This ${part}`;
  const range = lo === hi ? `around ${hi} degrees` : `${lo} to ${hi} degrees`;
  const chance = wet >= 60 ? `${snow ? 'Snow' : 'Rain'} is likely${lead.includes(after) && after ? '' : after}` : wet >= 25 ? `There’s a ${wet} percent chance of ${snow ? 'snow' : 'rain'}` : 'It should stay dry';
  const rest = lead.startsWith('Yes') && about !== 'ice' ? '' : ` ${chance}.`;
  const looks = kind(worst.code)[1];
  return { answer: `${lead}${name} in ${place.name} looks ${looks}, ${range}.${rest}`, voice: `${lead}${name} looks ${looks}, ${range}.${rest}`, common: true, card: card(place, worst.code, `${hi}°`, hi, lo, wet, night) };
};

const PARTS = { morning: [6, 12], afternoon: [12, 18], evening: [18, 23], night: [20, 30], tonight: [18, 30], later: [0, 24] };
/** The hours of that part of the day that are still to come; none when it is over, or when nothing is known by the hour. */
function hoursOf({ current, hourly: h, daily }, when, part) {
  const [a, b] = PARTS[part] || [], first = daily?.time?.[when === 'tomorrow' ? 1 : 0];
  if (!h?.time || !first || a === undefined) return [];
  const from = h.time.findIndex((t) => t.startsWith(first)), now = when === 'tomorrow' || !current?.time ? '' : `${current.time.slice(0, 13)}:00`;
  if (from < 0) return [];
  return h.time.map((time, i) => ({ time, hour: i - from, t: Math.round(h.temperature_2m[i]), wet: h.precipitation_probability?.[i] ?? 0, code: h.weather_code[i] })).filter((x) => x.hour >= a && x.hour < b && x.time >= now);
}
const clock = (h) => (h % 24 === 0 ? 'midnight' : h % 24 === 12 ? 'noon' : `${h % 12} ${h % 24 < 12 ? 'AM' : 'PM'}`);
const icy = (low, f) => (low <= (f ? 34 : 1) ? `It may well be: it goes down to ${Math.round(low)}. ` : `Not likely, it stays above ${Math.floor(low) - 1}. `);
const drying = (wet) => (wet >= 60 ? 'Probably not. ' : wet >= 25 ? 'Not for certain. ' : 'Yes, it should. ');

const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const card = (place, code, temp, hi, lo, wet, night = false) => ({ type: 'weather', icon: kind(code)[0] + (night && ['clear', 'partly'].includes(kind(code)[0]) ? '-night' : ''), temp, hi, lo, wet, place: place.name });

/** "America/New_York" names a town close enough for the weather until the user gives a better one. */
function townFromZone(zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const town = zone.split('/').pop().replace(/_/g, ' ');
  return /^(UTC|GMT|Etc)/i.test(zone) || !zone.includes('/') ? { town: 'London' } : { town, zone };
}

module.exports = { Weather, townFromZone, kind };
