'use strict';
// A difficult dictation gets one short text-only pass. A failed or slow
// request leaves the local wording in place. No field contents go along.
const { wordOf } = require('../openai');
const { privateLine } = require('../translation/layout');
const { isDelicate } = require('../memory/secrets');
const { modelPrompt, validate } = require('./clean');

function canSpend({ settings, agent, talk }) {
  return !settings.sessionSaver && !settings.sparing && !talk.localTask?.() && !talk.fromPreviousAccount?.() && settings.key?.() &&
    agent.spent < agent.limit && agent.socket?.once && agent.thrift;
}

async function polish(ctx, prepared, options, signal, guard) {
  const { plain, raw, needsModel } = prepared;
  if (!needsModel || !canSpend(ctx) || [raw, options.style || ''].some((s) => privateLine(s) || isDelicate(s))) return plain;
  const { agent, talk } = ctx, { socket, thrift } = agent, { session } = thrift;
  const timed = AbortSignal.any([signal, AbortSignal.timeout(4500)]);
  try {
    const { model, tier, effort } = thrift.pick({ asked: '', stuck: 0 });
    const { instructions, payload } = modelPrompt(prepared, options);
    const body = {
      model, store: false, service_tier: tier, reasoning: { effort }, instructions,
      ...(thrift.refused?.has('marks') ? {} : { prompt_cache_options: { mode: 'explicit' } }),
      max_output_tokens: Math.min(3200, 250 + raw.length * 2),
      input: [{ role: 'user', content: [{ type: 'input_text', text: payload }] }],
    };
    let paid = false, refused = false;
    const charge = (response) => {
      if (paid) return;
      paid = true;
      refused = response.output?.some((o) => o.content?.some((c) => c.refusal));
      const usd = thrift.cost(model, response, tier);
      if (Number.isFinite(usd) && usd > 0) talk.addCost(usd, true, null, 'think', session);
    };
    const beforeSend = () => {
      timed.throwIfAborted();
      guard();
      if (session !== thrift.session || !canSpend(ctx)) throw new Error('Local only');
    };
    // create() can retry. Use the same single-attempt transport as Translation.
    const once = { create: (body, opts) => socket.once(body, opts) };
    const result = (await wordOf(once, body, { signal: timed, settled: () => false, charge, beforeSend })).trim();
    return !timed.aborted && !refused && session === thrift.session && result && validate(prepared, result) ? result : plain;
  } catch {
    return plain;
  }
}

module.exports = { polish };
