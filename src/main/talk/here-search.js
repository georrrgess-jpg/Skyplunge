'use strict';
// "Search for lofi beats" with YouTube in front, "look for lamps here", "type lamps in the search bar": done in the
// search box of what is in front, without the model. "Google lamps", "search the web" and "search my files" say
// themselves that they mean something else and never come here.
const { isBrowser, toUrl } = require('../apps');
const { straight } = require('../language');
const { short } = require('../outline');
const { sleep } = require('../input');
const { OWN, SEARCHES } = require('../phrases');
const { placeIn, reallyThere, goInto, boxesIn } = require('../own-search');
const { front } = require('../meant-field');
const { typeInto } = require('../typing');

const ASKED_MS = 60e3;
const CHANGES_MS = 2500; // so long a page may take to show that it has searched
const OPENING = /^(?:(?:hey |ok |okay )?bob[, ]+)?(?:(?:please|now|and|just|can you|could you|would you|will you|go ahead and|i(?:'d| would) like (?:you )?to|i want (?:you )?to|let's)[, ]+)*/i;
const HERE = '(?: (?:right )?(?:here|on here|in here|on (?:this|the) (?:site|website|store|shop|app)|in (?:this|the) (?:app|program|folder|window|store|shop|document|doc|sheet|spreadsheet|mailbox)))';
const SEARCH = new RegExp(`^(?:search|look|do a search|run a search)(${HERE})? for (.+?)(${HERE})?$`, 'i');
const SHORTER = new RegExp(`^search (?:(this (?:site|website|store|shop|app|folder|document|mailbox)) for )?(.+?)(${HERE})?$`, 'i');
const BAR = /^(?:type|put|enter|write|insert|key in)(?: in)? (.+?) (?:in(?:to)?|in to|on) (?:(?:the|this|that|its|their|my) )?(?:([a-z][\w. ]{1,18}?)(?:'s)? )?(?:(search|address|url|location) (?:bar|box|field)|(search and address|address and search) bar)( and (?:search|press enter|hit enter|go))?$/i;
// With its name: the program of that name may be in front, and then it is not for its page in the browser.
const APPS = '(spotify|teams|whatsapp|(?:the )?(?:microsoft )?store|settings)';
const NAMED = new RegExp(`^(?:search|look)(?: (?:in|on|through))?(?: the| my)? ${APPS} for (.+)$|^(?:search|look) for (.+?) (?:in|on)(?: the| my)? ${APPS}(?: app)?$`, 'i');
// A new tab is in no site yet, so there it is the web.
const FRESH = /^(?:open|make|give me|start|create)(?: up)?(?: me)? (?:a |another )?(?:new|fresh|blank|empty) (?:browser )?tab(?: (?:in|on) (?:chrome|edge|firefox|(?:the|my) browser))?,? (?:and then |and |then |to )(.+)$/i;
// Said of another place than the one in front, or a wish with more to it.
const ELSEWHERE = /\b(?:google|bing|the web|the internet|online|on the net|new tab|on this page|in this page|on (?:youtube|amazon|spotify|reddit|wikipedia|ebay|netflix|maps)|on my (?:pc|computer|laptop|drive)|(?:my|the) (?:files|folders|documents|downloads|notes|history|board|memory|calendar|contacts|emails?|messages|photos))\b/i;
const MORE = /\b(?:and then|then|and (?:open|play|click|press|tell|show|find|read|send|buy|add|put|take|make|write|get|go|see|check|compare|summari[sz]e|save|download|order|pick|choose|give|let|start|copy)|which|cheapest|best (?:one|deal)|so that|until|if|when|because)\b|[;:?]/i;
const NOUNS = /^(?:it|this|that|them|those|these|him|her|something|anything|up|again|more|everything|files?|a (?:file|document|folder|photo|picture|note|way|place|job|recipe)|the (?:file|folder|document|photo|picture|note))\b/i;

/** @returns { q, bar: 'search' | 'address' | '', enter, here, tab: it is for the web, in a new tab } for what may be a search in what is in front, or null */
function understand(text) {
  const t = straight(text).replace(/[.!…\s]+$/, '').replace(OPENING, '').replace(/,? (?:please|for me|thanks|thank you)$/i, '').trim();
  const fresh = FRESH.exec(t);
  if (fresh) {
    const wish = understand(fresh[1]);
    return wish && !wish.bar && !wish.here && !wish.named ? { ...wish, tab: true } : null;
  }
  const bar = BAR.exec(t);
  if (bar) {
    const q = bar[1].replace(/^["“'‘]|["”'’]$/g, '').trim(), named = /^(?:browser|chrome|edge|firefox|website|site|page|app|window|main|big|top)$/i.test(bar[2] || '') ? '' : bar[2] || '';
    return !q || q.length > 200 || /^(?:it|this|that|something|the (?:text|name|title|address))$/i.test(q) ? null : { q, bar: bar[3]?.toLowerCase() === 'search' ? 'search' : 'address', enter: !!bar[5], here: true, ...(named && { named: named.toLowerCase() }) };
  }
  const at = NAMED.exec(t);
  if (at) return { q: (at[2] || at[3]).replace(/^["“'‘]|["”'’]$/g, '').trim(), bar: '', enter: true, here: true, named: (at[1] || at[4]).toLowerCase() };
  const long = SEARCH.exec(t), m = long || SHORTER.exec(t);
  if (!m) return null;
  const quoted = /^["“'‘].+["”'’]$/.test(m[2]), q = m[2].replace(/^["“'‘]|["”'’]$/g, '').trim(), here = !!(m[1] || m[3]);
  if (!q || q.length > 100 || (!quoted && (MORE.test(q) || NOUNS.test(q) || OWN.test(q)))) return null;
  if (ELSEWHERE.test(t.replace(m[2], quoted ? '' : m[2]))) return null;
  // Without "for" only a few plain words are a search: "search engine settings" may be anything.
  if (!long && !here && (/^(?:for|on|in|through|within|the|my|a|an|with|using|by|up|and|or|to|engines?|bars?|results?|history|settings?)\b/i.test(q) || q.split(/\s+/).length > 6)) return null;
  return { q, bar: '', enter: true, here };
}

class HereSearch {
  /** @param knows (text) => whether a phrase of the instant lane understands it, such as "search for lamps on Amazon" */
  constructor({ talk, agent, knows = () => false }) {
    Object.assign(this, { talk, agent, knows });
    this.order = 49.4; // last of all: "search my notes" and the like belong to others
    this.open = null; // which box? { boxes, wish, at }
  }

  match(text, { running = false, wasAsked = false, practice = false } = {}) {
    if (running || wasAsked) return null;
    const { open } = this, box = open && Date.now() - open.at < ASKED_MS && this.which(open, text);
    if (box) return { care: 'certain', run: () => ((this.open = null), this.run(open.wish, box)) };
    if (open && !practice) this.open = null;
    const wish = understand(text), w = wish && (front(this.agent) || (wish.tab && {}));
    if (!w) return null;
    const place = wish.tab ? null : placeIn(w);
    if (wish.named) {
      if (!place || !(wish.named === place.key || wish.named === place.name.toLowerCase() || wish.named.endsWith(place.key)) || (!wish.bar && isBrowser(w))) return null;
    } else if (this.knows(text)) return null;
    if (wish.tab) return { care: 'certain', run: () => this.web(wish) };
    if (wish.bar === 'address') return isBrowser(w) || w.exe === 'explorer' ? { care: 'certain', run: () => this.run(wish) } : null;
    if (wish.bar) return { care: 'certain', run: () => this.run(wish) };
    // In a document "search for lamps" may as well be for the web, unless it is said that it is for here.
    return place && (!place.find || wish.here) ? { care: 'certain', run: () => this.run(wish) } : null;
  }

  which({ boxes }, text) {
    const t = straight(text).toLowerCase().replace(/[.!?…]+$/, '').replace(/^(?:um |uh |in )?(?:the )?/, '').replace(/ (?:one|box|bar)$/, '').trim();
    const nth = { first: 0, top: 0, upper: 0, '1': 0, second: 1, bottom: 1, lower: 1, '2': 1, last: boxes.length - 1 }[t];
    if (nth !== undefined) return boxes[nth] || null;
    const hits = boxes.filter((b) => t.length > 1 && b.name.toLowerCase().includes(t));
    return hits.length === 1 ? hits[0] : null;
  }

  /** What is opened comes in a new tab of itself, so nothing has to be typed for it. */
  async web({ q }) {
    const { talk, agent } = this, signal = talk.stopped?.signal, { epoch } = talk, doing = `Searching the web for “${short(q, 60)}”`;
    if (!agent.running) agent.halted = false;
    try {
      await agent.vet(doing);
      if (epoch !== talk.epoch) return true;
      talk.setState?.('acting', doing);
      await agent.open(`${SEARCHES.google}${encodeURIComponent(q)}`, null, signal);
      return epoch !== talk.epoch ? true : { answer: `Searched the web for “${short(q, 60)}” in a new tab.`, voice: '' };
    } catch (e) {
      if (epoch !== talk.epoch || e.name === 'Aborted') return true;
      if (e.refused) return { answer: 'Okay, I won’t.', voice: '' };
      return null;
    }
  }

  async run(wish, box = null) {
    const { talk, agent } = this, signal = talk.stopped?.signal, { epoch } = talk;
    const over = () => epoch !== talk.epoch;
    if (!agent.running) agent.halted = false; // an earlier stop is over
    try {
      const w = front(agent), place = wish.bar === 'address' ? null : placeIn(w), what = `“${short(wish.q, 60)}”`;
      // A page can call itself anything. Its address says what it is.
      const own = place && !box && (await reallyThere(agent, place, w)) ? place : null;
      if (!own && !box && !wish.bar) return null;
      const where = own ? own.name : 'this page', doing = wish.enter ? `Searching ${where} for ${what}` : `Typing ${what} there`;
      await agent.vet(doing);
      if (over()) return true;
      talk.setState?.('acting', doing);
      const notes = [], enter = wish.enter && !own?.live;
      if (wish.bar === 'address') {
        await agent.input.combo(['ctrl', 'l'], signal);
        await typeInto(agent, wish.q + (wish.enter ? '\n' : ''), { signal, expect: { kind: 'address', keys: 'ctrl+l' } });
        return over() ? true : { answer: wish.enter ? (toUrl(wish.q) || !isBrowser(w) ? `I went to ${what}.` : `The browser is searching the web for ${what}.`) : `${what} is in the address bar. Press Enter to go there.` };
      }
      let into = own;
      if (!own) {
        const boxes = box ? [box] : await boxesIn(agent, signal);
        if (!boxes.length) return null; // the model has eyes for it
        if (boxes.length > 1) {
          this.open = { boxes, wish, at: Date.now() };
          return { answer: `There are ${boxes.length === 2 ? 'two' : boxes.length} search boxes here: ${boxes.slice(0, 3).map((b) => `“${short(b.name, 40)}”`).join(' and ')}. Which one?` };
        }
        into = { name: `“${short(boxes[0].name, 40)}”`, box: null, at: boxes[0] };
      }
      const has = await goInto(agent, into, signal);
      if (over()) return true;
      const before = await this.state(w);
      // What was looked for last is still in it.
      if (has.value || has.long) await agent.input.combo(['ctrl', 'a'], signal);
      await typeInto(agent, wish.q + (enter ? '\n' : ''), { signal, notes, expect: { kind: 'site', place: into } });
      if (over()) return true;
      if (!wish.enter) return { answer: `${what} is in the search box${own ? ` of ${own.name}` : ''}.`, voice: '' };
      if (!(await this.answers(w, before))) {
        const url = own && isBrowser(w) && SEARCHES[own.key];
        if (!url) return { answer: `I put ${what} into the search box of ${where} and pressed Enter. I can’t tell from here whether it found something.` };
        // The box did not take the Enter. A shop and an encyclopedia stay the one of that country.
        const host = ['amazon', 'ebay', 'wikipedia'].includes(own.key) && /^(?:https?:\/\/)?([\w-]+(?:\.[\w-]+)+)(?=[/?#]|$)/.exec(before.address)?.[1];
        await agent.open(`${host ? url.replace(/^https:\/\/[^/]+/, `https://${host}`) : url}${encodeURIComponent(wish.q)}`, null, signal);
      }
      agent.note(`Bob did this by himself just now: searched ${where} for ${what}`);
      return over() ? true : { answer: `Here is what ${where} has for ${what}.`, voice: '' };
    } catch (e) {
      if (over() || e.name === 'Aborted') {
        if (!over() && !agent.running) talk.setState?.('ready');
        return true;
      }
      if (e.refused) return { answer: 'Okay, I won’t.', voice: '' };
      agent.note(`A shortcut for this did not work: ${e.message}. Do it the normal way`);
      return null;
    }
  }

  /** What tells that a page or a program has gone on: its title, and the address in the bar. */
  async state(w) {
    const { input, uia } = this.agent, title = input.foregroundTitle?.() || '';
    const said = isBrowser(w) ? await Promise.resolve(uia.address?.(w.id, input.windowInfo(w.id))).catch(() => null) : null;
    return { title, address: said?.address || '' };
  }

  async answers(w, before) {
    if (!isBrowser(w)) return true; // the results come below the box, with no new title
    for (const end = Date.now() + CHANGES_MS; Date.now() < end; await sleep(60)) {
      const now = await this.state(w);
      if (now.title !== before.title || (now.address && now.address !== before.address)) return true;
    }
    return !before.address; // nobody can say
  }
}

module.exports = { HereSearch, understand };
