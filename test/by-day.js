'use strict';
// In the small hours Bob asks which day "tomorrow" is, and that is right. Tests in which people say "tomorrow" without meaning
// this load this file first: for them the same day has got on to three in the afternoon. The clock goes on from there.
// Up to eleven, as Bob may take over another time zone than the one that this begins in. A clock that was set already stays
// as it is: a test has that of daytime.js, and may have been given an early hour on purpose.
require('./own-home');
const Real = Date, now = new Real(), set = process.env.BOB_TEST_CLOCK || !/\[native code\]/.test(String(Real));
const ahead = !set && now.getHours() < 11 ? new Real(now.getFullYear(), now.getMonth(), now.getDate(), 15).getTime() - now.getTime() : 0;
if (ahead) {
  global.Date = class Date extends Real {
    constructor(...a) { a.length ? super(...a) : super(Real.now() + ahead); }
    static now() { return Real.now() + ahead; }
  };
}
