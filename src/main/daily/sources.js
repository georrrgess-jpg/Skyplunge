'use strict';
// Where the morning paper takes its news from when nobody types an address: public feeds, grouped by what one likes to read.
// For each interest the first ones are asked, and the next ones step in when one does not answer or does not allow it.
// They can be tried against the real internet with: node test/paper-sources-live.js

const LIST = `
World
BBC World | https://feeds.bbci.co.uk/news/world/rss.xml
NPR World | https://feeds.npr.org/1004/rss.xml
The Guardian World | https://www.theguardian.com/world/rss
Al Jazeera | https://www.aljazeera.com/xml/rss/all.xml
France 24 | https://www.france24.com/en/rss
UN News | https://news.un.org/feed/subscribe/en/news/all/rss.xml
US news
NPR News | https://feeds.npr.org/1001/rss.xml
PBS NewsHour | https://www.pbs.org/newshour/feeds/rss/headlines
CBS News | https://www.cbsnews.com/latest/rss/main
The New York Times | https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml
Business
BBC Business | https://feeds.bbci.co.uk/news/business/rss.xml
NPR Business | https://feeds.npr.org/1006/rss.xml
CNBC | https://www.cnbc.com/id/100003114/device/rss/rss.html
The Guardian Business | https://www.theguardian.com/business/rss
Science
Science Daily | https://www.sciencedaily.com/rss/top/science.xml
NASA | https://www.nasa.gov/feed/
BBC Science | https://feeds.bbci.co.uk/news/science_and_environment/rss.xml
NPR Science | https://feeds.npr.org/1007/rss.xml
Phys.org | https://phys.org/rss-feed/
Tech
Ars Technica | https://feeds.arstechnica.com/arstechnica/index
The Verge | https://www.theverge.com/rss/index.xml
BBC Technology | https://feeds.bbci.co.uk/news/technology/rss.xml
MIT Technology Review | https://www.technologyreview.com/feed/
Wired | https://www.wired.com/feed/rss
Sports
ESPN | https://www.espn.com/espn/rss/news
BBC Sport | https://feeds.bbci.co.uk/sport/rss.xml
CBS Sports | https://www.cbssports.com/rss/headlines/
The Guardian Sport | https://www.theguardian.com/sport/rss
Culture
NPR Arts | https://feeds.npr.org/1008/rss.xml
BBC Arts | https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml
The Guardian Culture | https://www.theguardian.com/culture/rss
Smithsonian Magazine | https://www.smithsonianmag.com/rss/latest_articles/
Local
Gothamist (New York) | https://gothamist.com/feed
LAist (Los Angeles) | https://laist.com/index.rss
Block Club (Chicago) | https://blockclubchicago.org/feed/
WTOP (Washington, D.C.) | https://wtop.com/feed/
The Texas Tribune (Texas) | https://www.texastribune.org/feeds/main/
The Seattle Times (Seattle) | https://www.seattletimes.com/feed/
Boston.com (Boston) | https://www.boston.com/feed/
BBC London (London) | https://feeds.bbci.co.uk/news/england/london/rss.xml`;

const SOURCES = [];
let interest = '';
for (const line of LIST.trim().split('\n')) {
  const [name, url] = line.split(' | ');
  if (url) SOURCES.push({ name, url, interest });
  else interest = name;
}
const INTERESTS = [...new Set(SOURCES.map((s) => s.interest))];

const flat = (s) => String(s).toLowerCase().normalize('NFKD').replace(/^(?:the|a) /, '').replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SHORT = { nyt: 'new york times', nytimes: 'new york times', ars: 'ars technica', 'mit tech review': 'mit technology review', 'al jazeera english': 'al jazeera', 'un': 'un news', 'public radio': 'npr news', 'pbs': 'pbs newshour', 'cbs': 'cbs news' };
/** Sources that are called like this: "BBC", "the Guardian", "nyt". The general one comes first. */
function named(text) {
  const t = SHORT[flat(text)] || flat(text);
  if (t.length < 2) return [];
  const whole = SOURCES.filter((s) => flat(s.name) === t);
  return whole.length ? whole : SOURCES.filter((s) => flat(s.name).startsWith(`${t} `) || (t.length > 3 && flat(s.name).startsWith(t)));
}

/**
 * Which feeds to ask for one edition, in rounds: the second round only fills in for what the first did not bring.
 * @param p { interests, feeds: addresses of their own, off: addresses they don't want, town: the address of a local source }
 */
function plan(p) {
  const off = new Set(p.off || []), own = (p.feeds || []).map((url) => ({ url, interest: 'Your sites', own: true, name: p.names?.[url] || host(url) }));
  const first = [...own], then = [], known = new Set(own.map((s) => s.url)), many = p.interests?.length > 4 ? 1 : 2;
  for (const i of p.interests || []) {
    // Of all the places in the list only the one they live near is theirs.
    const all = SOURCES.filter((s) => s.interest === i && !off.has(s.url) && !known.has(s.url) && (i !== 'Local' || s.url === p.town));
    first.push(...all.slice(0, many));
    then.push(...all.slice(many));
  }
  // One from outside of what they chose, for the last story of the page.
  const others = INTERESTS.filter((i) => i !== 'Local' && !p.interests?.includes(i));
  const outside = p.interests?.length && others.length ? SOURCES.filter((s) => s.interest === ['Culture', 'Science', 'World', ...others].find((i) => others.includes(i)))[0] : null;
  return { first, then, outside };
}
function host(url) {
  return new URL(url).hostname.replace(/^(?:www|feeds?|rss)\./, '');
}
module.exports = { SOURCES, INTERESTS, named, plan, host };
