'use strict';
// Which whole days are taken: one rule for the calendar, for "am I free?" and for the hint that something is on then. A birthday, a
// holiday or the day on which something is due leaves the day free; being away and whatever goes on for several days does not.
const AWAY = /\b(?:trip|away|vacation|holidays? (?:in|to|at|with)|travel(?:ling|ing)?|flight|conference|retreat|leave|day off|out of (?:office|town)|visiting|festival|training|course|camp(?:ing)?|hospital|surgery)\b/i;
const NO_DAY = /\b(?:birthdays?|b-?day|turns? \d+|anniversary|name day|holiday\s*:|(?:bank|public|national|school) holidays?|day of|week \d+|due|deadline|expires?|payday|rent|bins?|trash|recycling|(?:mother|father|valentine|new year)'?s'? (?:day|eve)|christmas(?: (?:day|eve))?|easter(?: (?:sunday|monday))?|good friday|thanksgiving|halloween)\b/i;

const noDay = (title) => NO_DAY.test(String(title || '').replace(/[‘’]/g, "'"));
/** @param item of the calendar on this PC: a day without an hour. @returns whether that day is taken */
const blocks = (item) => !!item && (!!item.time || !noDay(item.title) || AWAY.test(item.title));
/** @param e an event of any calendar: a day or several for which they are away, so that whatever else is put there stands against it */
const away = (e) => !!e.allDay && !noDay(e.title) && (Math.round((e.end - e.start) / 86400e3) > 1 || AWAY.test(e.title || '') || /\bholidays?\b/i.test(e.title || ''));

module.exports = { AWAY, NO_DAY, noDay, blocks, away };
