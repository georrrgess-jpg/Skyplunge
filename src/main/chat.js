'use strict';
// The quick lane: questions that need knowledge, not hands. No screenshot and
// a short brief, and the first sentence is spoken while the rest is written.
const { responseCost } = require('./openai');

const MODEL = 'gpt-6.1-terra';
const SEARCH_USD = 0.01; // per web search

const BRIEF = `You are Bob, a quick, warm and professional assistant living at the top of the user's screen. Your answer is read aloud, so talk naturally and clearly.
- Answer at once in 1 to 3 short sentences, the answer itself first. Go longer only if they ask for a story, a list or detail.
- Plain words only: no lists, markdown, links, citations or emoji.
- Use web search only when the answer may have changed recently: news, scores, prices, opening times, releases, who holds a post.
- You cannot see the screen from here. If the request is about their screen, computer, files, apps, accounts or a program's buttons, or asks you to do something on the PC, reply with exactly SCREEN.
- You hear everything in the room. If it is clearly part of another conversation, reply with exactly IGNORE.`;

// Where one sentence ends and the next begins; "3.5" and "Dr. Who" are not ends.
const SENTENCE = /[^]*?(?<!\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|U\.S|No))[.!?…]["”’)]*(?=\s+\S)/;

/** Search results come with source links in the text; nobody wants to hear those. */
const speakableText = (t) => t.replace(/\s*\(?\[[^\]]*\]\([^)]*\)\)?/g, '').replace(/[*_`#]/g, '').replace(/\ue200[^\ue201]*\ue201?/g, '');

class Chat {
  constructor({ socket, settings, history, place }) {
    Object.assign(this, { socket, settings, history, place });
    this.search = true;
  }

  /**
   * @returns { outcome: 'answered' | 'screen' | 'ignore', text }
   * onSentence(text, first) fires for each finished sentence; onText(all so far) for the screen.
   */
  async ask(text, { signal, onSentence, onText, onCost } = {}) {
    try {
      return await this.once(text, { signal, onSentence, onText, onCost, search: this.search });
    } catch (e) {
      if (signal?.aborted || e.spoken || !this.search || ['auth', 'quota', 'network'].includes(e.code)) throw e;
      if (/invalid|unsupported|tool|not_found|400/.test(`${e.code} ${e.message}`)) this.search = false; // this account may not allow searching
      return this.once(text, { signal, onSentence, onText, onCost });
    }
  }

  async once(text, { signal, onSentence, onText, onCost, search = false }) {
    let all = '', told = 0, decided = false;
    const flush = (end) => {
      const clean = speakableText(all);
      if (!decided) {
        // Hold back until it can't be one of the two code words any more.
        const start = clean.trimStart();
        if (!end && (start.length < 7 ? 'SCREEN'.startsWith(start) || 'IGNORE'.startsWith(start) || /^(?:SCREEN|IGNORE)/.test(start) : false)) return;
        if (/^(?:SCREEN|IGNORE)\b/.test(start)) return;
        decided = true;
      }
      // A link that is still being written would be read out in halves.
      const open = clean.lastIndexOf('[');
      const safe = end || open < 0 ? clean : clean.slice(0, open);
      onText?.(safe.trim());
      for (;;) {
        const rest = safe.slice(told);
        const m = SENTENCE.exec(rest);
        const piece = m ? m[0] : end ? rest : '';
        if (!piece.trim()) break;
        onSentence?.(piece.trim(), told === 0);
        told += piece.length;
      }
    };
    const { effort, tier } = this.settings.pace();
    const custom = this.settings.get('instructions').trim();
    const now = new Date().toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    const past = this.history().slice(-8).map((h) => `${h.role}: ${h.text}`).join('\n');
    const charge = (r) => onCost?.(responseCost(MODEL, r.usage, tier === 'fast') + SEARCH_USD * (r.output || []).filter((o) => o.type === 'web_search_call').length);
    let response;
    try {
      response = await this.socket.create(
        {
          model: MODEL,
          store: false,
          instructions: custom ? `${BRIEF}\n\nWhat this user prefers: ${custom}` : BRIEF,
          ...(search ? { tools: [{ type: 'web_search', search_context_size: 'low', user_location: { type: 'approximate', ...this.place() } }] } : {}),
          reasoning: { effort },
          service_tier: tier,
          input: [{ role: 'user', content: [{ type: 'input_text', text: `${past ? `[Earlier]\n${past}\n\n` : ''}[${now}]\n${text}` }] }],
        },
        {
          signal,
          aside: true,
          onLate: charge,
          onDelta: (type, delta) => {
            if (type !== 'text') return;
            all += delta;
            flush(false);
          },
        },
      );
    } catch (e) {
      e.spoken = told > 0;
      throw e;
    }
    charge(response);
    if (!all) all = (response.output || []).filter((o) => o.type === 'message').flatMap((o) => o.content).map((c) => c.text || c.refusal || '').join(' ');
    const word = /^\s*(SCREEN|IGNORE)\b/.exec(all)?.[1];
    if (word && !decided) return { outcome: word.toLowerCase(), text: '' };
    flush(true);
    const answer = speakableText(all).replace(/\s+/g, ' ').trim();
    return { outcome: answer ? 'answered' : 'screen', text: answer };
  }
}

module.exports = { Chat, speakableText };
