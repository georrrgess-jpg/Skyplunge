'use strict';
// What can be said about the rules without the model: "what rules do I have", "pause the invoice rule",
// "yes, switch it on". Making one is the model's work, see ../packs/rules.js.

const YES = /^(?:(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|go ahead|do it|sounds good|looks (?:good|right)|perfect|great)[,.! ]*)+(?:bob)?$/i;
const NO = /^(?:no|nope|nah|not (?:now|yet)|don't|leave it(?: off)?|no,? thanks?|no,? thank you|never ?mind)$/i;
const ON = /^(?:(?:yes|yeah|ok(?:ay)?|sure|please|great|perfect)[,. ]+)*(?:please )?(?:switch|turn) (?:it|that|the rule|this)(?: rule)? on(?: please| now)?$|^(?:(?:switch|turn) on|activate|start) (?:it|that|the rule)$/i;
const RULE = '(?:the |my |that |this )?(.{1,50}?)? ?(?:rule|automation)';
const SAYS = [
  ['list', /^(?:what|which)(?: are my)? (?:rules|automations)(?: do i have| are (?:there|on|active|running)| have i (?:got|made))?$|^(?:show|list|open)(?: me)? (?:all )?(?:of )?(?:my|the) (?:rules|automations)$|^do i have any (?:rules|automations)$/i],
  ['undo', /^undo what (?:the |that |my )(?:(.{1,40}?) )?rule (?:did|just did)$|^(?:undo|take back|revert) (?:the |that |this |my )?(?:last )?(?:thing (?:the|that|my) )?(?:(.{1,40}?) )?rule(?:'s)?(?: (?:run|thing|did|just did))?$/i],
  ['off', new RegExp(`^(?:pause|stop|disable|switch off|turn off|suspend) ${RULE}$|^(?:switch|turn) ${RULE} off$`, 'i')],
  ['on', new RegExp(`^(?:resume|enable|switch on|turn on|start|activate|restart|unpause|continue) ${RULE}$|^(?:switch|turn) ${RULE} (?:back )?on$`, 'i')],
  ['remove', new RegExp(`^(?:delete|remove|get rid of|forget) ${RULE}$`, 'i')],
  ['test', new RegExp(`^(?:test|try|try out|do a test run (?:of|for)|show me what) ${RULE}(?: would do| out| again)?$`, 'i')],
];
// "When an invoice lands in Downloads, rename it": a wish for a rule, which only the model can put into a line. Without a
// word here the quick lane would take "my sheet" and "invoice" for a question about their papers.
const MAKES = /^(?:from now on,? )?(?:when(?:ever)?|every ?time|each time|any ?time|as soon as|once) (?!(?:did|do|does|is|are|was|were|will|would|can|could|should|i (?:say|ask|tell))\b)[^?]{0,120}?\b(?:lands?|arrives?|comes? in|gets? (?:saved|downloaded)|(?:is|are) (?:saved|downloaded|added)|appears?|shows? up|turns? up|i (?:download|save|get|receive|open|close|start|quit)|(?:opens?|closes?|starts?)(?=,))\b[^?]{0,120}?, (?:then )?(?:please )?(?!(?:did|do|does|what|who|where|how|why|is|are|will|can) )\p{L}[^?]*$/iu;
const tidy = (t) => t.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|bob|please|can you|could you|and)[ ,]+)+/i, '').replace(/[ ,]+(?:please|bob)$/i, '');

/** @returns { act, name } or null */
function understand(text) {
  const t = tidy(text);
  if (t.length > 120) return null;
  for (const [act, re] of SAYS) {
    const m = re.exec(t);
    if (m) return { act, name: (m.slice(1).find(Boolean) || '').trim() };
  }
  return null;
}

const FRESH = 3; // requests, for which "yes" may still be about it

/** @param deps { rules, own(), request(), page(), work(text): gives it to the model at once }  @returns something for session.use() */
function rulesSkill({ rules, own = () => true, request = () => 0, page, work }) {
  const { store } = rules;
  let offered = null; // { rule } waits to be switched on, or { run } for a yes
  const does = (run, care = 'soon') => ({ care, run: async () => run().catch((e) => ({ answer: `${e.message.replace(/^\p{Ll}/u, (x) => x.toUpperCase()).replace(/\.$/, '')}.` })) });
  const fresh = () => offered && request() - offered.at <= FRESH && (offered.run ? store.runs.some((r) => r.id === offered.run && r.state === 'asking') : store.get(offered.rule) && !store.get(offered.rule).on);
  const on = async (id) => {
    offered = null;
    const rule = await rules.switch(id, true);
    return { answer: `“${rule.name}” is on.${rule.first ? ' I’ll show you the first one before I do it.' : ''}`, voice: rule.first ? 'It’s on. I’ll show you the first one before I do it.' : 'It’s on.' };
  };
  const skill = {
    order: 12, // a yes to the rule comes before what else a yes could mean
    offer: (rule) => (offered = { rule, at: request() }),
    asks: (run) => (offered = { run, at: request() }),
    match(text, { running = false, wasAsked = false, practice = false } = {}) {
      if (!own() && !practice) return null;
      const t = tidy(text);
      if (!running && !wasAsked && fresh()) {
        const { rule, run } = offered, yes = YES.test(t);
        if (run && (yes || NO.test(t))) return does(async () => {
          offered = null;
          const r = await rules.answer(run, yes);
          return { answer: !yes ? 'Okay, I left it alone and paused the rule.' : r.state === 'done' ? 'Done. From now on I do it by myself.' : r.state === 'waiting' ? 'I’ll finish it once the sheet is closed.' : 'That did not work. The reason is on the page.' };
        });
        if (rule && (yes || ON.test(t))) return does(() => on(rule));
        if (rule && NO.test(t)) return does(async () => ((offered = null), { answer: 'Okay, it stays off. You’ll find it in my window.' }));
      }
      if (work && !running && !wasAsked && !practice && MAKES.test(t)) return { care: 'soon', run: async () => (work(text), true) };
      const got = understand(text);
      if (!got) return null;
      const { act, name } = got;
      if (act === 'list') return does(async () => {
        page();
        const all = store.rules;
        return { answer: all.length ? `You have ${all.length === 1 ? 'one rule' : `${all.length} rules`}. ${all.slice(0, 3).map((r) => `${r.name}, which is ${r.on ? 'on' : 'off'}`).join('. ')}.` : 'You have no rules yet. Tell me one, such as: when an invoice lands in Downloads, move it to my invoices folder.' };
      });
      if (!store.rules.length && act !== 'undo') return null; // somebody else's rule, in a mail program for one
      const only = !name || /^(?:it|that|this|the|my|last)$/i.test(name);
      const rule = only ? (offered?.rule && store.get(offered.rule)) || (store.rules.length === 1 ? store.rules[0] : null) : store.named(name);
      if (act === 'undo') return does(async () => ({ answer: await rules.undo(rule && !only ? store.runs.findLast((r) => r.rule === rule.id && r.back.length)?.id : '') }));
      if (!rule) return does(async () => (page(), { answer: only ? 'Which one? Here they are.' : `I have no rule called ${name}. Here are the ones there are.` }));
      return does(async () => {
        if (act === 'on') return on(rule.id);
        if (act === 'off') return await rules.switch(rule.id, false), { answer: `“${rule.name}” is paused.`, voice: 'Paused.' };
        if (act === 'remove') return rules.remove(rule.id), { answer: `“${rule.name}” is deleted. What it did stays as it is.`, voice: 'Deleted.' };
        const test = await rules.test(rule.id);
        page();
        if (!rule.on) skill.offer(rule.id);
        return { answer: test.examples.length ? `Here is what “${rule.name}” would do. Nothing was touched.${rule.on ? '' : ' Shall I switch it on?'}` : `${test.why}.` };
      });
    },
  };
  return skill;
}

module.exports = { rulesSkill, understand, MAKES };
