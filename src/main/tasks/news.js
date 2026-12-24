'use strict';
// "Every hour, tell me if the price changes": before the model is asked again, a look that costs nothing at whether
// anything has changed since it last looked. Only for tasks that wait for something, and only where the look tells for
// certain: the page they were answered from is read again as it is, or the unread mails are compared. Whatever
// differs, fails or cannot be told goes the usual way, and once a day the model looks in any case.
const crypto = require('crypto');
const { repeats } = require('./when');

const DAY_MS = 23 * 3600e3;
const LARGEST = 3e6, PATIENCE_MS = 12e3, LEAST = 200; // letters of text; with fewer the page is made by its scripts
const MAILS = 20;

const WAITS = /^(?:(?:please|bob|can you|could you)[, ]+)*(?:check|see|look|watch|monitor|track|keep an eye|keep track|tell me|let me know|notify me|warn me)\b/i;
const CONDITION = /\b(?:if|when|once|as soon as|any(?:thing)? new|new|chang\w*)\b/i;
// With these it is not over when nothing is new, or it is about more than the look can see.
const DOES = /\b(?:send|write|open|post|repl(?:y|ies)|answer|add|save|fill|put|play|start|make|create|move|delete|archive|book|buy|order|update|copy|download|upload|click|press|log|remind|summar\w+|read)\b/i;
const MAIL = /\b(?:e-?mails?|mails?|inbox)\b/i;
const MORE = /\b(?:calendar|slack|teams|chat|whatsapp|messages?|page|site|website|folder|file|screen|window|weather|today|tomorrow|tonight|yet|still|after|before|until|since|older|overdue|late|days?|hours?|minutes?)\b/i;

/** Whether a task only waits for something to change, so often that it is worth it. */
const waits = (t) => t.when?.type === 'every' && repeats(t.when) && t.when.ms < DAY_MS && WAITS.test(t.prompt) && CONDITION.test(t.prompt) && !DOES.test(t.prompt);

const print = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);

/** What a page says, without what is another each time: clocks and how long ago something was. */
function words(html) {
  return html
    .replace(/<!--[^]*?-->|<(script|style|noscript|svg|template|head)\b[^]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&(?:nbsp|#160);/gi, ' ').replace(/&amp;/gi, '&').replace(/&#(\d+);/g, (_, n) => (n < 0x110000 ? String.fromCodePoint(Number(n)) : ' '))
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?(?: ?[ap]\.?m\b\.?)?/gi, ' ').replace(/\b\d+ (?:seconds?|minutes?|mins?|hours?) ago\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** Numbers that an answer gives, such as a price. Where one of them is on the page, the page is where it came from. */
const factsIn = (answer) => (String(answer).match(/\d[\d.,]*\d/g) || []).filter((n) => !/^(?:19|20)\d\d$/.test(n));

class News {
  /** @param deps { fetch, safe(url) throws for an address that may not be asked, mail() the connected mail or null, now } */
  constructor(deps) {
    Object.assign(this, { now: Date.now }, deps);
  }

  async page(url) {
    const at = this.safe(url), r = await this.fetch(String(at), { signal: AbortSignal.timeout(PATIENCE_MS), credentials: 'omit' });
    if (!r.ok || !/html|text\/plain/i.test(r.headers?.get?.('content-type') || '')) return '';
    if (Number(r.headers.get('content-length')) > LARGEST) return '';
    const text = await r.text();
    return text.length > LARGEST ? '' : words(text);
  }

  async mails() {
    const box = this.mail?.();
    if (!box) return null;
    const { mails, failed } = await box.list({ unread: true }, { count: MAILS });
    return failed?.length ? null : mails.map((m) => print(String(m.key)));
  }

  waits(t) {
    return waits(t);
  }

  aboutMail(t) {
    return MAIL.test(t.prompt) && !MORE.test(t.prompt);
  }

  /**
   * Looks before the model does, so that nothing which comes in while it is at work is taken for old.
   * @returns { same: true only when it is certain that there is nothing new, found: what there is now, for `keep` }
   */
  async before(t) {
    const { seen } = t, none = { same: false, found: null };
    if (!waits(t)) return none;
    const at = this.now(), fresh = !!seen && t.last?.how === 'done' && at - seen.at < DAY_MS;
    try {
      if (this.aboutMail(t)) {
        const mails = await this.mails();
        return mails ? { same: fresh && !!seen.mails && mails.every((m) => seen.mails.includes(m)), found: { mails, at } } : none;
      }
      if (!seen?.url) return none;
      const text = await this.page(seen.url), now = print(text);
      return text.length < LEAST ? none : { same: fresh && now === seen.print, found: { url: seen.url, print: now, at, text } };
    } catch {
      return none;
    }
  }

  /**
   * After the model has done it: what the next look is compared with. The first time only the address is known, so
   * what the page says counts from the second time on.
   * @param pages addresses that were opened for it  @param found see `before`
   * @returns what to keep with the task, or null
   */
  keep(t, { text, pages = [], found = null }) {
    if (!waits(t)) return null;
    if (found?.mails) return found;
    if (this.aboutMail(t) || new Set(pages).size !== 1) return null;
    const [url] = pages, unknown = { url, print: '', at: this.now() };
    if (found?.url !== url) return unknown;
    return factsIn(text).some((n) => found.text.includes(n)) ? { url, print: found.print, at: found.at } : unknown;
  }
}

module.exports = { News, waits, words, factsIn };
