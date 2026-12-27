'use strict';
// One writing session. The controller verifies focus and owns the overlay
// and keys. Only a changed paragraph can start another suggestion.
const { local, sensitive } = require('./suggest-local');
const { cloud, wordAt } = require('./suggest-cloud');

const QUIET = 400;
const sameField = (a, b) => a && ['hwnd', 'pid', 'id', 'app', 'field', 'line'].every((k) => a[k] === b[k]);
const sameOptions = (options, last) => options.cloud === true && (options.files === true) === last.files &&
  (options.style ?? '') === last.style;

function suggestions(ctx, { now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
  let last, live, ignored = 0;
  // Keep just the offsets of previously quiet paragraphs, never their words.
  const pauses = new Map();
  const key = (t) => [t.hwnd, t.pid, t.id, t.app, t.line].join('\0');
  function remember() {
    if (last?.line == null) return;
    if (ignored) pauses.set(key(last), ignored);
    else pauses.delete(key(last));
    if (pauses.size > 80) pauses.delete(pauses.keys().next().value);
  }

  function stop() {
    const job = live;
    if (!job) return;
    live = null;
    if (job.timer != null) cancel(job.timer);
    job.controller?.abort();
    if (job.shown) job.callbacks.hide?.();
  }
  // The overlay can be cancelled while loading or fail to bind its keys.
  // It still needs to be hidden, but only a visible offer can be ignored.
  function painted() { if (live?.shown) live.painted = true; }
  function accepted() { ignored = 0; stop(); }
  function dismiss() { if (live?.painted) ignored++; stop(); }
  function reset(keep = false) {
    if (keep) remember();
    else pauses.clear();
    last = null; ignored = 0; stop();
  }

  function update(context, options = {}, callbacks = {}) {
    const at = now();
    if (!context?.caret || context.password || context.readonly || context.private || context.payment || context.blocked ||
        typeof context.text !== 'string' || !context.text.trim()) return reset();
    const { hwnd, pid, id, app, field, text, line } = context;
    const same = sameField(last, context);
    const { cloud: enabled, files, style = '' } = options;
    if (same && text === last.text) {
      // A fresh UIA reading may move the caret by a pixel. It must not
      // restart the quiet period or revive a dismissed or failed offer.
      if (live?.controller && !sameOptions(options, last)) stop();
      if (live) live.callbacks = callbacks;
      return;
    }
    if (sensitive(text)) return reset();
    if (!same) { remember(); ignored = pauses.get(key(context)) || 0; }
    // Typing through the same completion one letter at a time is one offer.
    else if (live?.painted && !(text.startsWith(last.text) && (last.text + live.shown).startsWith(text))) ignored++;
    stop();
    last = { hwnd, pid, id, app, field, text, line };
    if (ignored >= 3) return;

    const job = live = { callbacks };
    const current = () => live === job && (!job.controller || sameOptions(options, last)) &&
      (!job.callbacks.current || job.callbacks.current() === true);
    // UIA runs asynchronously. The next poll or key can invalidate this
    // reading even during the final check, before it returns.
    const verify = async () => current() && (!job.callbacks.verify || await job.callbacks.verify() === true) && current();
    const offer = (words, source) => {
      if (!words || !current()) return;
      job.shown = words;
      job.painted = job.callbacks.waitForPaint !== true;
      const meta = { source, latency: Math.max(0, now() - at) };
      if (job.callbacks.show(words, meta) === false) {
        job.shown = '';
        job.painted = false;
      }
    };
    const match = local(ctx, text, options);
    if (match) return offer(match.text, match.source);
    if (enabled !== true || wordAt(text, 4) < 0 || typeof style !== 'string') return;
    const tone = style.replace(/\s+/gu, ' ').trim();
    if (sensitive(tone)) return;
    Object.assign(last, { files: files === true, style });
    job.controller = new AbortController();
    const remaining = () => Math.max(0, Math.ceil(QUIET - (now() - at)));
    async function ask() {
      if (live !== job) return;
      const wait = remaining();
      if (wait) { job.timer = later(ask, wait); return; }
      job.timer = null;
      const { signal } = job.controller;
      try {
        if (!await verify()) return;
        const words = await cloud(ctx, text, { files: files === true, style: tone.slice(0, 500) },
          { signal, current, verify, paid: job.callbacks.charge });
        offer(words, 'cloud');
      } catch {
        // A cancellation, unavailable model or broken connection should
        // leave the user typing uninterrupted. Never retry this paragraph.
      }
    }
    job.timer = later(ask, remaining());
  }

  return { update, cancel: stop, painted, accepted, dismiss, reset };
}

module.exports = { suggestions };
