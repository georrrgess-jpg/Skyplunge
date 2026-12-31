'use strict';
// What the pieces of "Carry over" hand to each other, and how much of it there may be. See DESIGN-carry.md.
const LIMITS = Object.freeze({
  files: 60,      // in one batch
  rows: 200,      // out of one source or one batch
  fields: 40,     // of one target
  pages: 12,      // of a scan
  letters: 200000, // of one source that are looked at
  known: 5000,    // rows of a sheet that are searched for the same entry
  block: 10,      // rows of a batch that are written at once
  fresh: 10 * 60e3, // for so long "do that for the rest" means the last one
  keep: 7 * 864e5,  // what waits is let go of after that
});
const TYPES = Object.freeze(['date', 'time', 'amount', 'number', 'code', 'name', 'mail', 'phone', 'address', 'link', 'text']);
/** sure: proven. doubt: has a value, or options, and a reason. empty: nothing found. yours: only the user may fill it in. */
const STATES = Object.freeze(['sure', 'doubt', 'empty', 'yours']);

/** Something that he may say to the user as it is. @param code for the program, see each module */
class Trouble extends Error {
  constructor(message, code = 'no', more = {}) {
    super(message);
    Object.assign(this, { name: 'Trouble', code, short: true }, more);
  }
}
module.exports = { LIMITS, TYPES, STATES, Trouble };
