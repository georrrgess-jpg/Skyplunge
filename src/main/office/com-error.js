'use strict';

/**
 * What went wrong with a program. `code` is one of
 *   missing   it is not installed            closed   it is not running
 *   nothing   no document, or nothing there that fits
 *   busy      it turns calls away for now    slow     it did not answer in time
 *   protected Protected View                 gone     it was closed meanwhile
 *   unknown   it is too old to know that     stopped  the user stopped it
 *   failed    anything else, in the program's own words
 */
class ComError extends Error {
  /** @param number what Windows calls it */
  constructor(code, message, number = 0) {
    super(message);
    Object.assign(this, { code, number });
  }
}

module.exports = { ComError };
