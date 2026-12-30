'use strict';
// What can be said about the rules without the model: "what rules do I have", "pause the invoice rule",
// "yes, switch it on". Making one is the model's work, see ../packs/rules.js.

const { amend } = require('./amend');
const { sentence } = require('./rule');
const { rxi } = require('../patterns');

const YES = /^(?:(?:yes|yeah|yep|yup|sure|of course|absolutely|definitely|ok(?:ay)?|alright|please|go ahead|go for it|do it|do that|sounds (?:good|great|right)|looks? (?:good|right|great|fine)|that(?:'s| is|s) (?:right|good|it|fine|perfect)|perfect|great|fine|good|exactly|correct)[,.! ]*)+(?:bob)?$/i;
const NO = /^(?:no|nope|nah|not (?:now|yet|today)|don't|better not|rather not|leave it(?: off)?|later|maybe later|no,? thanks?|no,? thank you|never ?mind|forget it)$/i;
// A yes that deletes has to be a clear one: "great" or "fine" may be about something else.
const CLEAR_YES = /^(?:(?:yes|yeah|yep|yup|sure|please|ok(?:ay)?|go ahead|do it|do that|i'm sure|(?:delete|remove) (?:them|them all|all(?: of them)?|everything))[,.! ]*)+(?:bob)?$/i;
const ON = /^(?:(?:yes|yeah|ok(?:ay)?|sure|please|great|perfect|good|and|then|now)[,. ]+)*(?:please )?(?:switch|turn|put) (?:it|that|the rule|this)(?: rule)? (?:back )?on(?: please| now| then)?$|^(?:(?:yes|yeah|ok(?:ay)?|sure|great|perfect|good)[,. ]+)*(?:(?:switch|turn) on|activate|start|enable|use|keep) (?:it|that|the rule|this rule)$/i;
const RULE = '(?:the |my |that |this |your )?(.{1,50}?)? ?(?:rule|automation)';
const ALL = '(?:all(?: of)? )(?:(?:my|the|your) )?(?:rules|automations)|(?:my|the|your) (?:rules|automations)|every rule|everything automatic';
const SAYS = [
  ['list', /^(?:what|which)(?: are)?(?: of)?(?: all)?(?: my| the)? (?:rules|automations)(?: (?:do|have) i (?:have|got|made|set up)| are (?:there|on|off|active|running|switched on|paused)| (?:do|have) you (?:have|got))?$|^(?:show|list|open|see|go to|bring up)(?: me)? (?:all )?(?:of )?(?:my |the )?(?:rules|automations)(?: page)?$|^(?:do i have|have i got|are there) any (?:rules|automations)(?: (?:on|running|set up))?$|^how many (?:rules|automations) (?:do i have|have i got|are there)$|^what (?:do|are) my (?:rules|automations)(?: (?:do|doing))?$|^what (?:do|are) you (?:do(?:ing)?|have) (?:automatically|by yourself|on your own)(?: for me)?$|^what happens (?:automatically|by itself)$/i],
  ['did', rxi`^what (?:did|have|has) (?:${ALL}|${RULE}) (?:do|done|been doing)(?: (?:today|yesterday|lately|so far|recently|this week|for me|while i was (?:away|out|gone)))*$|^(?:did|has) ${RULE} (?:run|do(?:ne)? (?:anything|something)|work(?:ed)?)(?: (?:today|yesterday|yet|lately|already|this week))?$|^when did ${RULE} (?:last |first )?(?:run|do something|work)(?: last)?$|^how (?:often|many times) (?:did|has) ${RULE} (?:run|do(?:ne)? something|work(?:ed)?)(?: (?:today|this week|so far))?$|^(?:is|does) ${RULE} (?:still )?(?:on|running|working|work|off|paused)$`],
  ['undo', /^(?:undo|take back|revert|reverse) what (?:the |that |my )(?:(.{1,40}?) )?(?:rule|automation) (?:did|just did|has done)$|^(?:undo|take back|revert|reverse) (?:the |that |this |my )?(?:last )?(?:thing (?:the|that|my) )?(?:(.{1,40}?) )?(?:rule|automation)(?:'s)?(?: (?:run|thing|did|just did))?$|^the (?:(.{1,40}?) )?rule (?:got (?:that|it) wrong|did (?:that|it) wrong|was wrong|made a mistake)(?:[,.]? (?:undo|take back|revert) (?:it|that))?$/i],
  ['off', rxi`^(?:pause|stop|disable|switch off|turn off|deactivate|suspend|hold|halt) (?:(${ALL})|${RULE})(?: for (?:now|today))?$|^(?:switch|turn) (?:(${ALL})|${RULE}) off(?: for (?:now|today))?$|^put (?:(${ALL})|${RULE}) on (?:hold|pause)$|^no more (.{2,50}?) rule$`],
  ['on', rxi`^(?:resume|enable|switch on|turn on|start|activate|reactivate|restart|unpause|continue|go on with) (?:(${ALL})|${RULE})(?: again)?$|^(?:switch|turn|put) (?:(${ALL})|${RULE}) (?:back )?on(?: again)?$|^let ${RULE} run(?: again)?$`],
  ['remove', rxi`^(?:delete|remove|get rid of|forget|scrap|bin|clear|wipe|erase|throw (?:away|out)|drop) (${ALL}|(?:all(?: of)? )?(?:the |my |your |those |these )rules i (?:have|made|set up))$|^i (?:don't|do not|no longer) (?:need|want) (any (?:rules|automations)|${ALL})(?: any ?more| any longer)?$`],
  ['remove', rxi`^(?:delete|remove|get rid of|forget|scrap|bin|throw (?:away|out)|drop) ${RULE}$|^i (?:don't|do not|no longer) need ${RULE}(?: any ?more| any longer)?$`],
  ['test', rxi`^(?:test|try|try out|check|do a (?:test|dry|trial) run (?:of|for|with)|dry run|show me what|run a test (?:of|for|with)) ${RULE}(?: would do| does| out| again)?$|^what would ${RULE} do(?: now| today| with what'?s there)?$|^(?:give|let) ${RULE} (?:a try|a test|a go)$`],
];
const EITHER = new RegExp(`^(?:make|change|set|let|have) ${RULE}(?: so (?:that )?it(?:'s| is)?| to(?: be)?)? (.{3,120})$|^(?:in|for|with|on) ${RULE}[, ]+(.{3,120})$|^((?:take|leave|remove|drop|skip|cut) (?:out )?(?:the |that )?.{3,40}?) (?:out )?(?:of|from|in) ${RULE}$|^(?:rename|call) ${RULE} (?:to |as |into )?(.{2,50})$`, 'i');
// "When an invoice lands in Downloads, rename it": a wish for a rule, which only the model can put into a line. Without a
// word here the quick lane would take "my sheet" and "invoice" for a question about their papers.
const LANDS = '\\b(?:lands?|arrives?|comes? in|gets? (?:saved|downloaded|added)|(?:is|are) (?:saved|downloaded|added)|(?:is|are) (?:a )?new|appears?|shows? up|turns? up|i (?:download|save|get|receive|open|close|start|quit)|(?:opens?|closes?|starts?)(?=,))\\b';
// Outlook and Gmail have rules of their own, and those are made there.
const THEIRS = /\brules? (?:in|on|for|of|inside) (?:my |the )?(?:outlook|gmail|thunderbird|excel|router|firewall|e-?mails?|mails?|inbox)\b/i;
const MAKES = new RegExp(`^(?:from now on,? )?(?:when(?:ever)?|every ?time|each time|any ?time|as soon as|once|if) (?!(?:did|do|does|is|are|was|were|will|would|can|could|should|i (?:say|ask|tell))\\b)[^?]{0,120}?${LANDS}[^?]{0,120}?, (?:then )?(?:please )?(?!(?:did|do|does|what|who|where|how|why|is|are|will|can) )\\p{L}[^?]*$`
  + '|^(?:from now on,? )?(?:when(?:ever)?|every ?time|any ?time) there(?:\'s| is) (?:a |any )?new [^?]{3,100}?,? (?:then )?(?:move|put|file|copy|rename|sort|open|tell|add|save|send) [^?]{2,}$'
  + '|^(?:from now on,? )?(?:automatically |always )?(?:move|put|file|copy|rename|sort|save|add) (?:every|each|all|any) (?:new )?[^?]{3,80}?(?: from now on| automatically| by yourself| as (?:it|they) (?:comes?|arrives?|lands?)(?: in)?)$|^(?:from now on,? )automatically (?:move|put|file|copy|rename|sort|save|add) [^?]{4,120}$|^from now on,? (?:move|put|file|copy|rename|sort|save|add) (?:every|each|all|any|new) [^?]{4,120}$|^automatically (?:move|put|file|copy|rename|sort|save|add) (?:every|each|all|any|new|my) [^?]{4,120}$'
  + '|^(?:every|each|all|any) (?:new )?(?:pdfs?|files?|invoices?|receipts?|screenshots?|pictures?|photos?|documents?|bills?|downloads?|statements?|videos?|spreadsheets?) (?:that |which )?(?:(?:lands?|arrives?|comes?|i (?:download|save|get)|gets? saved|(?:is|are) saved)[^?]{0,60}? )?(?:in (?:my )?\\w+ )?(?:should|must|has to|have to|needs? to|goes?|gets?) [^?]{4,120}$'
  + '|^i(?:\'d like| want| need) (?:every|each|all|any) [^?]{3,60}?\\b(?:lands?|arrives?|comes? in|(?:i )?downloads?|gets? saved)\\b[^?]{0,40}? (?:to be \\w+|in|moved|renamed|filed|copied|sorted)\\b[^?]*$'
  + '|^(?:i(?:\'d like| want| need) (?:you to )?|let\'s |can we )?(?:make|create|set up|add|build|write|have|want) (?:me )?(?:an? |another )(?:new )?(?:rule|automation)\\b(?! of thumb)[^?]{4,}$', 'iu');
const tidy = (t) => t.trim().replace(/[‘’]/g, "'").replace(/[ ,]+(?:um+|uh+|er+|you know)\b,?(?= |[.!?]|$)/gi, '').replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|bob|please|can you|could you|would you|will you|and|so|um+|uh+|ok|okay|i want you to|i'd like you to|tell me)[ ,]+)+(?=\w)/i, '').replace(/[ ,]+(?:please|bob|thanks|thank you|for me)$/i, '');

/** @returns { act, name, all: about all of them } or null */
function understand(text) {
  const t = tidy(text);
  if (t.length > 120) return null;
  for (const [act, re] of SAYS) {
    const m = re.exec(t);
    if (!m) continue;
    const name = (m.slice(1).find(Boolean) || '').trim();
    if (/ (?:from|of|out of|in) (?:the|my|that) /i.test(` ${name.replace(/^all of /i, '')}`)) continue; // a part of it, not all of it
    if (act === 'remove' && (/^any /i.test(name) || / rules i /i.test(` ${name}`))) return { act, name: '', all: true };
    // "All my rules except the invoice rule" is not the invoice rule, and not all of them either.
    if (act === 'remove' && /\b(?:except|but|besides|apart|other than)\b/i.test(name)) return null;
    return rxi`^(?:${ALL})$`.test(name) || (!name && rxi`\\b(?:${ALL})\\b`.test(t) && act === 'did') ? { act, name: '', all: true } : { act, name };
  }
  const m = EITHER.exec(t);
  if (m) {
    const [, n1, w1, n2, w2, w3, n3, n4, w4] = m, what = w1 || w2 || w3 || (w4 && `call it ${w4}`), name = n1 || n2 || n3 || n4 || '';
    if (what && !/^(?:a|an|new|another)\b/i.test(name)) return { act: 'amend', name: name.trim(), what };
  }
  return null;
}

const FRESH = 3; // requests, for which "yes" may still be about it

/** @param deps { rules, own(), request(), page(), work(text): gives it to the model at once }  @returns something for session.use() */
function rulesSkill({ rules, own = () => true, request = () => 0, page, work }) {
  const { store } = rules;
  let offered = null, last = null; // { rule } waits to be switched on, or { run } for a yes; and the rule that was spoken of
  const does = (run, care = 'soon') => ({ care, run: async () => run().catch((e) => ({ answer: `${e.message.replace(/^\p{Ll}/u, (x) => x.toUpperCase()).replace(/\.$/, '')}.` })) });
  const fresh = () => offered && request() - offered.at <= (offered.gone ? 1 : FRESH) && (offered.gone || (offered.run ? store.runs.some((r) => r.id === offered.run && r.state === 'asking') : store.get(offered.rule) && !store.get(offered.rule).on));
  const about = (id) => (last = { rule: id, at: request() });
  const recent = () => (last && request() - last.at <= FRESH ? store.get(last.rule) : null);
  /** Changes it as they said, tries it out again, and asks whether it may go on. */
  async function change(rule, { patch, wrong }) {
    if (wrong) return { answer: wrong };
    const was = rule.on, next = { ...rule, ...patch };
    if (Object.keys(patch).join() === 'name') {
      const { name } = store.set(rule.id, patch);
      about(rule.id);
      if (!was) offered = { rule: rule.id, at: request() };
      return { answer: `It’s called “${name}” now.` };
    }
    await rules.change(rule.id, { trigger: next.trigger, steps: next.steps });
    about(rule.id);
    offered = { rule: rule.id, at: request() };
    return { answer: `Now it is: ${sentence(next).replace(/^W/, 'w')} Shall I switch it ${was ? 'back ' : ''}on?`, voice: `Changed. Shall I switch it ${was ? 'back ' : ''}on?` };
  }
  const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const dayOf = (at) => new Date(at).toDateString();
  const when = (at) => (dayOf(at) === dayOf(Date.now()) ? `today at ${clock(at)}` : dayOf(at) === dayOf(Date.now() - 86400e3) ? `yesterday at ${clock(at)}` : `on ${new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`);
  /** What one of them has done, or all. */
  function did(rule, t) {
    const back = /yesterday/i.test(t) ? 1 : 0, since = /today|yesterday/i.test(t) ? new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - back).getTime() : /week/i.test(t) ? Date.now() - 7 * 86400e3 : 0, to = back ? since + 86400e3 : Infinity;
    const runs = store.runs.filter((r) => (!rule || r.rule === rule.id) && r.at >= since && r.at < to), done = runs.filter((r) => r.state === 'done'), bad = runs.filter((r) => r.state === 'failed').length, one = done.at(-1), who = rule ? `“${rule.name}”` : 'Your rules', span = back ? ' yesterday' : since ? (/week/i.test(t) ? ' this week' : ' today') : '';
    const state = rule ? `${rule.on ? 'It is on' : 'It is paused'}.` : '';
    if (!runs.length) return `${who} ${rule ? 'has' : 'have'} done nothing${span || ' so far'}. ${state}`.trim();
    const what = one && `The last was “${one.shown?.name || one.name}”${one.shown?.to && one.shown.to !== one.shown.name ? `, now “${one.shown.to}”` : ''}, ${when(one.at)}.`;
    return [done.length ? `${who} did ${done.length === 1 ? 'one thing' : `${done.length} things`}${span}.` : '', what, bad ? `${bad === 1 ? 'One' : bad} did not work; the page says why.` : '', state].filter(Boolean).join(' ');
  }
  const on = async (id) => {
    offered = null;
    about(id);
    const rule = await rules.switch(id, true);
    return { answer: `“${rule.name}” is on.${rule.first ? ' I’ll show you the first one before I do it.' : ''}`, voice: rule.first ? 'It’s on. I’ll show you the first one before I do it.' : 'It’s on.' };
  };
  const skill = {
    heeds: 'all', order: 12, // a yes to the rule comes before what else a yes could mean
    offer: (rule) => (about(rule), (offered = { rule, at: request() })),
    asks: (run) => (offered = { run, at: request() }),
    match(text, { running = false, wasAsked = false, practice = false } = {}) {
      if (!own() && !practice) return null;
      const t = tidy(text);
      if (!running && !wasAsked && fresh()) {
        const { rule, run, gone } = offered, yes = (gone ? CLEAR_YES : YES).test(t);
        // Only those that were there when he asked, so that none goes that was made meanwhile.
        if (gone && (yes || NO.test(t))) return does(async () => {
          offered = null;
          if (!yes) return { answer: gone.length === 1 ? 'Okay, it stays.' : 'Okay, they all stay.' };
          const n = gone.filter((id) => rules.remove(id)).length;
          return { answer: `${n === 1 ? 'The rule is' : `All ${n} rules are`} deleted. What ${n === 1 ? 'it' : 'they'} did stays as it is.`, voice: 'Deleted.' };
        });
        if (run && (yes || NO.test(t))) return does(async () => {
          offered = null;
          const r = await rules.answer(run, yes);
          return { answer: !yes ? 'Okay, I left it alone and paused the rule.' : r.state === 'done' ? 'Done. From now on I do it by myself.' : r.state === 'waiting' ? 'I’ll finish it once the sheet is closed.' : 'That did not work. The reason is on the page.' };
        });
        if (rule && (yes || ON.test(t))) return does(() => on(rule));
        if (rule && NO.test(t)) return does(async () => ((offered = null), { answer: 'Okay, it stays off. You’ll find it in my window.' }));
      }
      // Right after it was made, a few words are enough to change it.
      const it = !running && !wasAsked && !practice && recent();
      const patch = it && !understand(text) && amend(t, it);
      if (patch) return does(() => change(it, patch));
      if (work && !running && !wasAsked && !practice && MAKES.test(t) && !THEIRS.test(t)) return { care: 'soon', run: async () => (work(text), true) };
      const got = understand(text);
      if (!got) return null;
      const { act, name, all } = got;
      if (act === 'did') {
        const only = !name || /^(?:it|that|this|the|my|last)$/i.test(name), rule = all ? null : only ? recent() || (store.rules.length === 1 ? store.rules[0] : null) : store.named(name);
        if (!store.rules.length || (name && !only && !rule)) return null;
        return does(async () => ({ answer: did(rule, t) }));
      }
      if (all && !store.rules.length && act !== 'list') return does(async () => ({ answer: 'You have no rules yet.' }));
      if (all && act === 'remove') return practice ? null : does(async () => {
        const ids = store.rules.map((r) => r.id), one = ids.length === 1;
        offered = { gone: ids, at: request() };
        return { answer: one ? `Shall I delete your only rule, “${store.rules[0].name}”?` : `Shall I delete all ${ids.length} rules? If you only want a break from them, say pause all my rules.` };
      });
      if (all && store.rules.length) return does(async () => {
        const want = act === 'on', some = store.rules.filter((r) => r.on !== want);
        let failed = 0;
        for (const r of some) await rules.switch(r.id, want).catch(() => failed++);
        return { answer: !some.length ? `They are all ${want ? 'on' : 'off'} already.` : `${some.length - failed === 1 ? 'One rule is' : `${some.length - failed} rules are`} ${want ? 'on' : 'paused'}.${failed ? ` ${failed === 1 ? 'One' : failed} could not be switched on; the page says why.` : ''}`, voice: want ? 'They’re on.' : 'Paused.' };
      });
      if (act === 'list') return does(async () => {
        page();
        const all = store.rules;
        return { answer: all.length ? `You have ${all.length === 1 ? 'one rule' : `${all.length} rules`}. ${all.slice(0, 3).map((r) => `${r.name}, which is ${r.on ? 'on' : 'off'}`).join('. ')}.` : 'You have no rules yet. Tell me one, such as: when an invoice lands in Downloads, move it to my invoices folder.' };
      });
      if (!store.rules.length && act !== 'undo') return null; // somebody else's rule, in a mail program for one
      const only = !name || /^(?:it|that|this|the|my|last)$/i.test(name);
      const rule = only ? recent() || (offered?.rule && store.get(offered.rule)) || (store.rules.length === 1 ? store.rules[0] : null) : store.named(name);
      if (act === 'undo') return does(async () => ({ answer: await rules.undo(rule && !only ? store.runs.findLast((r) => r.rule === rule.id && r.back.length)?.id : '') }));
      if (act === 'amend') {
        const made = rule && amend(got.what, rule, true);
        return made ? does(() => change(rule, made)) : null;
      }
      if (!rule) return does(async () => (page(), { answer: only ? 'Which one? Here they are.' : `I have no rule called ${name}. Here are the ones there are.` }));
      return does(async () => {
        if (act !== 'remove') about(rule.id);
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
