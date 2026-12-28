'use strict';
// "Reply thanks to all of these", "archive them all": the same for every mail he has just told them of, without the model.
// One question names everybody and the words; after that yes he sends them one after the other, counts, and stops at
// once when they say so. A mail that is out cannot be taken back, and the question says so.
const { Trouble } = require('./net');
const { nameOf, NOBODY } = require('./mail');

const MOST = 30;
const THESE = '(?:all(?: of)? (?:these|those|them|the (?:e-?mails|mails|people))|(?:these|those|them)(?: all)?|every ?(?:one|body)(?: of (?:these|those|them))?|each(?: one)? of (?:these|those|them))(?: (?:e-?mails|mails|messages|people))?';
const SHORT = {
  'thanks|thank you|thx|a thank you|thanks a lot|many thanks': 'Thank you!', 'got it|received|noted|understood': 'Got it, thank you!', 'ok|okay|sounds good|that works|fine': 'Sounds good!',
  'yes': 'Yes!', 'no thanks|no thank you|not interested': 'No, thank you.', 'will do|i will do that|i’ll do it|i\'ll do it': 'Will do!',
};
const words = Object.keys(SHORT).join('|');
const QUOTED = '["“]([^"“”]{1,400})["”]';
const REPLY = [
  new RegExp(`^(?:reply|answer|respond|write back|send|say)(?: with)? (?:(${words})|${QUOTED})(?: back)? to ${THESE}$`, 'i'),
  new RegExp(`^(?:reply|answer|respond|write back)(?: to)? ${THESE}(?: with|,? saying|:)? (?:(${words})|${QUOTED})$`, 'i'),
];
const ARCHIVE = new RegExp(`^archive (?:${THESE}|all)$`, 'i');

const and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const mails = (n) => (n === 1 ? 'one mail' : `${n} mails`);

/** @param said as they said it, since quoted words go out as they are @returns { do: 'reply', text } | { do: 'archive' } | null */
function bulkOf(said) {
  const t = said.trim().replace(/[.!?]+$/, '').replace(/^(?:(?:please|and|now|then|ok(?:ay)?|bob|can you|could you)[, ]+)+/i, '').replace(/,? (?:please|for me)$/i, '').replace(/\s+/g, ' ');
  for (const r of REPLY) {
    const m = r.exec(t);
    if (m) return { do: 'reply', text: m[2] || Object.entries(SHORT).find(([k]) => k.split('|').includes(m[1].toLowerCase()))[1] };
  }
  return ARCHIVE.test(t) ? { do: 'archive' } : null;
}

/** @param deps { mail, consent(question), going(): false once they stopped it, count(at, of) } */
async function reply(list, text, { mail, consent, going, count }) {
  const drafts = [], left = [];
  for (const m of list.slice(0, MOST)) {
    if (NOBODY.test(m.from.address)) left.push(`${nameOf(m.from)} takes no answers`);
    else {
      try {
        const d = await mail.write({ reply: m.n, text });
        // Two mails from one person need one thank you.
        if (!drafts.some((x) => x.everyone.join() === d.everyone.join())) drafts.push(d);
      } catch (e) {
        if (!(e instanceof Trouble)) throw e;
        left.push(`${nameOf(m.from)}: ${e.message.replace(/\.$/, '')}`);
      }
    }
    if (!going()) return { answer: 'Stopped. Nothing was sent.' };
  }
  const but = left.length ? ` Left out: ${and(left.slice(0, 4))}${left.length > 4 ? ` and ${left.length - 4} more` : ''}.` : '';
  if (!drafts.length) return { answer: `There is nobody I could answer.${but}` };
  const to = and(drafts.flatMap((d) => d.to).map((p) => (p.name ? `${p.name} <${p.address}>` : p.address)));
  if (!(await consent(`Send “${text}” to ${to}?${drafts.length > 1 ? ` That is ${drafts.length} mails, and they` : ' It'} can’t be taken back.`))) return { answer: 'Okay, nothing was sent.' };
  let n = 0;
  try {
    for (const d of drafts) {
      if (!going()) break;
      count(n + 1, drafts.length);
      await mail.send(d);
      n++;
    }
  } catch (e) {
    if (!(e instanceof Trouble)) throw e;
    return { answer: `${n ? `${mails(n)} went out, then it stopped` : 'Nothing was sent'}: ${e.message}`.replace(/^./, (c) => c.toUpperCase()) };
  } finally {
    count(0, 0);
  }
  return { answer: n < drafts.length ? `Stopped after ${n} of ${drafts.length}.` : `Sent to ${drafts.length === 1 ? nameOf(drafts[0].to[0]) : `all ${drafts.length}`}.${but}` };
}

async function archive(list, { mail }) {
  const done = await mail.archive(list.slice(0, 100).map((m) => m.n));
  return { answer: `Archived ${mails(done.length)}. You still find them under all mail or archive.` };
}

module.exports = { bulkOf, reply, archive };
