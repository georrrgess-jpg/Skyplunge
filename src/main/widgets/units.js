'use strict';
// What the converter on the screen knows: units by what they measure, and the money of the world by the
// daily rates of the European Central Bank, which are free, need no account and are told nothing but "today's, please".
const fs = require('fs');
const { writeSync } = require('../safe-file');

// [name, sign, words people use, how much of the first one it is]
const GROUPS = {
  length: [['Meters', 'm', 'met(?:er|re)s?', 1], ['Kilometers', 'km', 'kilomet(?:er|re)s?|kms?|k', 1000], ['Centimeters', 'cm', 'centimet(?:er|re)s?|cms?', 0.01], ['Millimeters', 'mm', 'millimet(?:er|re)s?|mms?', 0.001], ['Miles', 'mi', 'miles?', 1609.344], ['Yards', 'yd', 'yards?|yds?', 0.9144], ['Feet', 'ft', 'feet|foot|ft', 0.3048], ['Inches', 'in', 'inch(?:es)?', 0.0254]],
  weight: [['Kilograms', 'kg', 'kilo(?:gram)?s?|kgs?', 1], ['Grams', 'g', 'grams?|gs?', 0.001], ['Tonnes', 't', 'tonnes?|tons?', 1000], ['Pounds', 'lb', 'pounds?|lbs?', 0.45359237], ['Ounces', 'oz', 'ounces?|oz', 0.028349523125], ['Stone', 'st', 'stones?', 6.35029318]],
  heat: [['Celsius', '°C', 'celsius|centigrade|c', 1], ['Fahrenheit', '°F', 'fahrenheit|f', 1], ['Kelvin', 'K', 'kelvin', 1]],
  volume: [['Liters', 'l', 'lit(?:er|re)s?|l', 1], ['Milliliters', 'ml', 'millilit(?:er|re)s?|mls?', 0.001], ['Gallons', 'gal', 'gallons?|gals?', 3.785411784], ['Pints', 'pt', 'pints?|pts?', 0.473176473], ['Cups', 'cup', 'cups?', 0.2365882365], ['Fluid ounces', 'fl oz', 'fluid ounces?|fl ?oz', 0.0295735295625], ['Tablespoons', 'tbsp', 'tablespoons?|tbsps?', 0.01478676478125], ['Teaspoons', 'tsp', 'teaspoons?|tsps?', 0.00492892159375]],
  speed: [['Kilometers an hour', 'km/h', 'kilomet(?:er|re)s? (?:an|per) hour|km\\/h|kmh|kph', 1], ['Miles an hour', 'mph', 'miles? (?:an|per) hour|mph', 1.609344], ['Meters a second', 'm/s', 'met(?:er|re)s? (?:a|per) second|m\\/s', 3.6], ['Knots', 'kn', 'knots?', 1.852]],
  area: [['Square meters', 'm²', 'square met(?:er|re)s?|sqm', 1], ['Square feet', 'ft²', 'square (?:feet|foot)|sq ?ft', 0.09290304], ['Acres', 'ac', 'acres?', 4046.8564224], ['Hectares', 'ha', 'hectares?', 10000], ['Square kilometers', 'km²', 'square kilomet(?:er|re)s?', 1e6], ['Square miles', 'mi²', 'square miles?', 2589988.110336]],
  data: [['Megabytes', 'MB', 'megabytes?|mbs?', 1], ['Gigabytes', 'GB', 'gigabytes?|gigs?|gbs?', 1000], ['Terabytes', 'TB', 'terabytes?|tbs?', 1e6], ['Kilobytes', 'KB', 'kilobytes?|kbs?', 0.001]],
};
const MONEY = [['US dollars', 'USD', '(?:us |american )?dollars?|usd|bucks'], ['Euros', 'EUR', 'euros?|eur'], ['British pounds', 'GBP', '(?:british )?pounds? sterling|british pounds?|gbp|quid|pounds?'], ['Japanese yen', 'JPY', '(?:japanese )?yen|jpy'], ['Swiss francs', 'CHF', '(?:swiss )?francs?|chf'], ['Canadian dollars', 'CAD', 'canadian dollars?|cad'], ['Australian dollars', 'AUD', 'australian dollars?|aud'], ['Chinese yuan', 'CNY', '(?:chinese )?(?:yuan|renminbi)|cny|rmb'], ['Indian rupees', 'INR', '(?:indian )?rupees?|inr'], ['Mexican pesos', 'MXN', '(?:mexican )?pesos?|mxn'], ['Swedish kronor', 'SEK', '(?:swedish )?krono?r|sek'], ['Norwegian kroner', 'NOK', 'norwegian krone[rn]?|nok'], ['Danish kroner', 'DKK', 'danish krone[rn]?|dkk'], ['Polish zloty', 'PLN', '(?:polish )?z[lł]oty|pln'], ['Turkish lira', 'TRY', '(?:turkish )?lira|try'], ['Brazilian reais', 'BRL', '(?:brazilian )?rea(?:l|is)|brl'], ['South Korean won', 'KRW', '(?:south )?(?:korean )?won|krw'], ['New Zealand dollars', 'NZD', 'new zealand dollars?|nzd'], ['Singapore dollars', 'SGD', 'singapore dollars?|sgd'], ['Hong Kong dollars', 'HKD', 'hong kong dollars?|hkd'], ['South African rand', 'ZAR', '(?:south african )?rand|zar']];
const NAMES = { money: 'Money', length: 'Length', weight: 'Weight', heat: 'Heat', volume: 'Volume', speed: 'Speed', area: 'Area', data: 'Data' };
const FIRST = { money: ['EUR', 'USD'], length: ['mi', 'km'], weight: ['kg', 'lb'], heat: ['°C', '°F'], volume: ['l', 'gal'], speed: ['mph', 'km/h'], area: ['m²', 'ft²'], data: ['GB', 'MB'] };

const all = [...MONEY.map(([name, sign, words]) => ({ group: 'money', name, sign, words })), ...Object.entries(GROUPS).flatMap(([group, list]) => list.map(([name, sign, words, worth]) => ({ group, name, sign, words, worth })))];
const signed = (sign) => all.find((u) => u.sign === sign) || null;
/** What a word may mean: "pounds" are money and a weight. */
const unitsNamed = (said) => {
  const s = String(said).trim().toLowerCase().replace(/^degrees? /, '');
  return all.filter((u) => u.sign.toLowerCase() === s || new RegExp(`^(?:${u.words})$`, 'i').test(s));
};
/** For the page: { money: { name, first, units: [[sign, name, worth]] } } */
const table = () => Object.fromEntries(Object.entries(NAMES).map(([group, name]) => [group, { name, first: FIRST[group], units: all.filter((u) => u.group === group).map((u) => [u.sign, u.name, u.worth || 0]) }]));

/** A pair that goes together, out of what was said. @returns { group, from, to } or null */
function pair(a, b) {
  const as = unitsNamed(a), bs = b ? unitsNamed(b) : [];
  for (const x of as) for (const y of bs) if (x.group === y.group && x !== y) return { group: x.group, from: x.sign, to: y.sign };
  if (b || !as.length) return null;
  const [x] = as, other = FIRST[x.group].find((s) => s !== x.sign);
  return { group: x.group, from: x.sign, to: other };
}

/** The daily list of the bank: { day, rates: { USD: 1.17, … } } for one euro, or null when it is something else. */
function readRates(xml) {
  const day = /\btime=['"](\d{4}-\d\d-\d\d)['"]/.exec(xml)?.[1], rates = { EUR: 1 };
  for (const m of String(xml).matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) if (Number(m[2]) > 0) rates[m[1]] = Number(m[2]);
  return day && Object.keys(rates).length > 5 ? { day, rates } : null;
}
const SOURCE = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
class Rates {
  constructor({ file, fetch, now = Date.now }) {
    Object.assign(this, { file, fetch, now, at: 0, tried: 0, got: null });
    try {
      const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (kept.day && kept.rates?.USD > 0) this.got = { day: kept.day, rates: kept.rates };
      this.at = Number(kept.at) || 0;
    } catch {}
  }
  /** Those of today, or the last there were when there is no internet. */
  fresh() {
    return (this.asking ||= this.ask().finally(() => (this.asking = null)));
  }
  async ask() {
    if (this.now() - this.at < 8 * 36e5 || this.now() - this.tried < 60e3) return this.got;
    this.tried = this.now();
    try {
      const r = await this.fetch(SOURCE, { signal: AbortSignal.timeout(8000) }), got = r.ok && readRates(await r.text());
      if (got) {
        Object.assign(this, { got, at: this.now() });
        writeSync(this.file, JSON.stringify({ ...got, at: this.at }));
      }
    } catch (e) {
      console.error('Rates:', e.message);
    }
    return this.got;
  }
}

module.exports = { table, pair, signed, unitsNamed, readRates, Rates, NAMES, FIRST };
