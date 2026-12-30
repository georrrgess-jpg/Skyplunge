'use strict';
// Files that few people need on a day are read when they are first used, and not while Bob starts:
//
//   const { build, read } = late(() => require('./deck'));     every name is a function or a class that loads the file when called
//   const deck = late(() => require('./deck'));  deck.build(…)
//
// Only functions and classes can wait like that; test/late.test.js looks that nothing else is taken this way. What a file does
// at once with the thing, such as adding it to a list, or `instanceof`, needs the file itself.
const late = (load) => {
  let there = null;
  const names = new Map(), module = () => (there ||= load());
  return new Proxy({}, {
    get(_, name) {
      if (typeof name !== 'string') return undefined;
      if (!names.has(name)) names.set(name, function (...args) { return new.target ? new (module()[name])(...args) : module()[name](...args); });
      return names.get(name);
    },
  });
};

/** A Map whose values are read from their files one by one, when somebody asks for them. @param from { key: () => value } */
class LateMap extends Map {
  constructor(from) {
    super();
    this.from = new Map(Object.entries(from));
  }

  get(key) {
    if (!super.has(key) && this.from.has(key)) super.set(key, this.from.get(key)());
    return super.get(key);
  }

  has(key) { return super.has(key) || this.from.has(key); }
  delete(key) { return [this.from.delete(key), super.delete(key)].some(Boolean); }
  keys() { return [...new Set([...this.from.keys(), ...super.keys()])].values(); }
  get size() { return [...this.keys()].length; }
  *entries() { for (const k of this.keys()) yield [k, this.get(k)]; }
  *values() { for (const [, v] of this.entries()) yield v; }
  [Symbol.iterator]() { return this.entries(); }
  forEach(fn) { for (const [k, v] of this.entries()) fn(v, k, this); }
}

module.exports = { late, LateMap };
