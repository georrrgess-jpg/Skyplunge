'use strict';
// A search may arrive while the browser is still putting up the page. The
// destination comes from Bob's own successful request, never from page text.
const { SITES, SEARCHES } = require('../phrases');
const { isBrowser, ofSite } = require('../apps');
const { pageTitle } = require('../guides');
const { isPrivate } = require('../hearing');
const { tidy } = require('../language');
const { BROWSERS } = require('../browsers');

const LOADING_MS = 8000;
const EMPTY = /^(?:new tab|new page|untitled|about:blank|blank page|loading[.…]*|google chrome|microsoft\W*edge|mozilla firefox|brave|vivaldi)?$/i;
// The first spelling is canonical (e.g. 'stack overflow' before 'stackoverflow').
const sites = new Map(Object.entries(SITES).reverse().map(([name, url]) => [url, name]));
const siteName = (url) => sites.get(url);
const searching = (text) => /^(?:search|look (?:up|for))\b/i.test(tidy(text));

/** The name of a known searchable destination, including a tab we switched to. */
function siteOf(step) {
  const url = step?.orOpen || (step?.kind === 'open' && step.target);
  const site = url && (step.where || siteName(url));
  return site && Object.hasOwn(SEARCHES, site) ? site : '';
}

/** "YouTube - Google Search" is about YouTube. "Highlights - YouTube" is on it. */
function onSite(w, site) {
  if (!w || !isBrowser(w) || isPrivate(w.title)) return false;
  const title = pageTitle(w.title || '').replace(/^\(\d+\)\s*/, '').replace(/ [-–—] (?:personal|work|profile \d+)$/i, '');
  if (site === 'youtube') return /^(?:.* [-–—|] )?youtube$/i.test(title);
  if (site === 'google') return /^(?:google|.+ [-–—] google search)$/i.test(title);
  if (title.toLowerCase().endsWith(' - ' + site)) return true;
  if (/ [-–—|] (?:google search|bing|yahoo search|youtube|wikipedia)$/i.test(title)) return false;
  if (site === 'reddit') return /^(?:reddit(?:$|:| [-–—|] )|.+ : reddit$)| [-–—|] reddit$/i.test(title);
  if (site === 'github') return /^(?:github(?:$|:| [-–—|] )|.+ [·|] github$)/i.test(title);
  return ofSite(title, site);
}

/** Kept only with this turn, outside the steps that go into history. */
function landing(step, w, browser) {
  const site = siteOf(step);
  if (!site) return null;
  const key = step.browser || ((step.kind === 'open' || step.opened) && browser) || '';
  const invalid = w && (!isBrowser(w) || isPrivate(w.title) || (key && BROWSERS[key]?.exe !== w.exe));
  return { site, browser: key, id: w?.id, exe: w?.exe, ready: onSite(w, site), invalid };
}

/** A new tab is evidence only during launch, never after seeing the actual page. */
function stillThere(last, w) {
  const { page } = last;
  if (!page || page.invalid || (page.id != null && (w?.id !== page.id || w?.exe !== page.exe))) return false;
  if (w && (!isBrowser(w) || isPrivate(w.title) || (page.browser && BROWSERS[page.browser]?.exe !== w.exe))) return false;
  if (onSite(w, page.site)) return true;
  return !page.ready && Date.now() - last.at < LOADING_MS && (!w || EMPTY.test(pageTitle(w.title || '')));
}

module.exports = { siteName, siteOf, searching, onSite, landing, stillThere };
