'use strict';
// "Make a note, my password for the mail is …": a note on the screen, a list or the calendar can be read by anybody who walks
// past. He says so in one sentence, repeats nothing of it, sends it nowhere, and offers the rest. It comes before everybody else
// who writes something down; those check it once more themselves, see refuseSecret() in ../memory/secrets.js.
const { tellsSecret, NO_SECRETS, blot } = require('../memory/secrets');

const KEEPS = /\b(?:notes?|note down|write (?:down|it down|this down|that down)|write|jot|put|add|save|keep|store|remind|reminder|list|calendar|sticky|sheet|card|take (?:this |that )?down|log)\b/i;
/** It goes into a field or to somebody, and they have said so themselves: that is another question than keeping it. */
const ELSEWHERE = /\b(?:log ?in|sign ?in|log me|sign me|type|enter|paste|fill|unlock|connect|join|send|e-?mail (?:it|this|that|him|her|them|to)|message|text|reply|tell (?!me)|forget|delete|remove|erase|change|reset|new password|generate|create a (?:strong |new )?password|password manager|remember)\b|\b(?:in|into) (?:the|this|that) (?:field|box|form|page|site|window)\b/i;
/** Only told: "my wifi password is …". */
const JUST_TOLD = /^(?:(?:hey|ok|okay|so|and|please|bob|by the way|just so you know)[\s,]+)*(?:my|our|the|here(?:'s| is) (?:my|our|the))\b/i;

module.exports = ({ talk, agent }) => {
  /** What remains when the secret is left out, if that is still worth a note. */
  const rest = (text) => (/\b(?:list|calendar|remind)\b/i.test(text) ? 'Say it without the secret, and I’ll put it there.' : 'Say it without the secret, and I’ll write the note.');
  talk.use({
    heeds: 'words', order: -5, own: true,
    match(text, { running = false, wasAsked = false } = {}) {
      const t = String(text).replace(/[‘’]/g, "'");
      if (!tellsSecret(t) || ELSEWHERE.test(t)) return null;
      const keeps = KEEPS.test(t);
      // A running job or an open question of his may be waiting for exactly this.
      if (!keeps && (running || wasAsked || agent.running || agent.approval || !JUST_TOLD.test(t) || /\?\s*$/.test(t))) return null;
      return { care: 'soon', whole: true, run: async () => ({ answer: `${NO_SECRETS} ${keeps ? rest(t) : ''}`.trim(), secret: true }) };
    },
  });
  // Nothing of it stays in the talk either, which goes along with the next request.
  const { remember } = agent;
  // "… is sunflower, capital S, and then 4 4 1": what follows belongs to it.
  const without = (text) => { const t = String(text); return tellsSecret(t) && !ELSEWHERE.test(t) ? blot(t).replace(/(left out\])[^]*$/, '$1') : blot(t); };
  if (remember) agent.remember = function (role, text) { return remember.call(this, role, role === 'user' ? without(text) : text); };
  return {};
};
