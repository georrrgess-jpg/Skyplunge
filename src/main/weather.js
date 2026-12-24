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
  async answer({ place: asked, when, about }) {
    const place = await this.find(asked);
    const { current: c, daily: d } = await this.report(place);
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
      const lead = { rain: day.wet >= 60 ? 'Yes, probably. ' : day.wet >= 25 ? 'Maybe. ' : 'Doesn’t look like it. ', snow: snowy(day) && day.wet >= 40 ? 'Yes, probably. ' : 'Doesn’t look like it. ' }[about] || '';
      const feel = Math.abs(feels - t) >= 3 ? `, and feels like ${feels}` : '';
      const voice = about === 'rain' || about === 'snow' ? `${lead}${wetness(day)}.` : `It’s ${t} degrees and ${kind(c.weather_code)[1]}. ${wetness(day)}.`;
      return { answer: `${lead}It’s ${t} degrees and ${kind(c.weather_code)[1]} ${where}${feel}. ${wetness(day)}, with a high of ${day.hi}.`, voice, common: true, card: card(place, c.weather_code, `${t}°`, day.hi, day.lo, day.wet, c.is_day === 0) };
    }
    const name = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : day.name;
    const lead = { rain: day.wet >= 60 && !snowy(day) ? 'Yes, probably. ' : day.wet >= 25 ? 'Maybe. ' : 'Doesn’t look like it. ', snow: snowy(day) && day.wet >= 40 ? 'Yes, probably. ' : 'Doesn’t look like it. ' }[about] || '';
    return { answer: `${lead}${name} ${where} looks ${kind(day.code)[1]}, with a high of ${day.hi} and a low of ${day.lo}. ${wetness(day)}.`, voice: about === 'rain' || about === 'snow' ? `${lead}${wetness(day)}.` : `${name} looks ${kind(day.code)[1]}, with a high of ${day.hi}. ${wetness(day)}.`, common: true, card: card(place, day.code, `${day.hi}°`, day.hi, day.lo, day.wet) };
  }
}

const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const card = (place, code, temp, hi, lo, wet, night = false) => ({ type: 'weather', icon: kind(code)[0] + (night && ['clear', 'partly'].includes(kind(code)[0]) ? '-night' : ''), temp, hi, lo, wet, place: place.name });

/** "America/New_York" names a town close enough for the weather until the user gives a better one. */
function townFromZone(zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const town = zone.split('/').pop().replace(/_/g, ' ');
  return /^(UTC|GMT|Etc)/i.test(zone) || !zone.includes('/') ? { town: 'London' } : { town, zone };
}

module.exports = { Weather, townFromZone, kind };
