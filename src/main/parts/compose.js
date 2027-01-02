'use strict';
// “Write this” owns a single utterance. The hold shortcut owns every final
// utterance up to release. Neither hands the words back as commands.
const { isSecret } = require('../memory/secrets');
const { isStop } = require('../local');
const { prepare, rewrite } = require('../writing/clean');
const { polish } = require('../writing/compose-model');
const { pin, verify, write, here, fingerprint } = require('../writing/compose-field');
const { saysHow } = require('../text/wishes');

const WAIT = 45000, KEEP = 90000;
const FOCUS = 'Click in an editable text field first. I leave private and password fields alone.';
const MOVED = 'The field or cursor changed. I stopped writing. Check the text before continuing.';
const NO_WORDS = 'I didn’t catch any words to write.';
const WRONG = 'I couldn’t check the text. Please check the field before asking again.';
const LEAD = /^(?:(?:(?:hey |ok |okay )?bob|please|(?:can|could|would) you)[,\s.!]+)+/i;
const WRITE = /^write this(?=$|[\s,:.!?…])[,:.!?…]*\s*/i;
const CHANGES = [
  [/^(?:no[,\s.!]+)?(?:write it )?word[ -]for[ -]word$/i, 'raw'],
  [/^(?:make|turn) (?:that|it|this) (?:into )?a (?:bullet(?:ed)? )?list$/i, 'list'],
  [/^(?:make (?:that|it|this) )?(?:more friendly|friendlier)$/i, 'friendly'],
];
const STOP = /^(?:stop|cancel|never mind|stop (?:writing|dictation)|cancel dictation)[.!?]*$/i;

module.exports = (ctx, { now = Date.now } = {}) => {
  const { talk, agent } = ctx;
  let active, last, forgetAt;
  const preferences = ({ app, field }) => ({ app, field, style: ctx.parts?.writing?.options()?.style });
  const privateWords = (s) => isSecret(s) || /[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/.test(s);
  const tell = (text, kind = 'say') => { talk.emit('local-caption', { text, kind }); return false; };
  const forget = () => { clearTimeout(forgetAt); last = null; };
  const occupied = () => !talk.active || talk.dozing || talk.asked || talk.busy > 0 || talk.answering ||
    agent.running || agent.approval || agent.studio?.job || agent.retiring || talk.jobs?.starting || talk.localTask?.() ||
    talk.scribe?.on || agent.composer?.focused?.() || talk.fromPreviousAccount?.();
  const current = (job) => job === active && !job.stop.signal.aborted && job.account === talk.account && job.epoch === talk.epoch &&
    job.request === talk.request && !(job.mic && talk.muted) && !occupied();
  const fresh = () => last && last.account === talk.account && last.epoch === talk.epoch && now() < last.until;

  function close(job) {
    if (job !== active) return;
    active = null;
    clearTimeout(job.timer);
    job.stop.abort();
    talk.emit('compose-end', { mic: job.mic, hold: job.hold });
  }
  function cancel() {
    if (active) close(active);
    forget();
  }

  // A pause inside a long hold can produce a whole sentence. Show the
  // local draft while the key is down, without typing or asking the model.
  async function preview(job) {
    const raw = job.words;
    if (job.tooLong || privateWords(raw)) return;
    const field = await job.target;
    if (!field || !current(job) || job.busy || !verify(field, await pin(ctx))) return;
    if (!current(job) || job.busy || job.words !== raw) return;
    const { plain } = prepare(raw, preferences(field));
    if (plain) tell(plain);
  }

  function start({ hold = false, words = '', change, mic = true } = {}) {
    if (active) return null;
    if (occupied()) {
      tell('Finish the current request before dictating.', 'error');
      return null;
    }
    // A key hold starts outside Session.privateRequest. Retire delayed
    // follow-ups from the last request before checking the keyboard.
    if (hold) talk.request = (talk.request || 0) + 1;
    const { account, epoch, request } = talk;
    const job = active = { hold, mic, words, change, account, epoch, request, stop: new AbortController() };
    if (!change) forget();
    talk.emit('compose-start', { mic, hold });
    if (mic && talk.muted) {
      close(job);
      tell('The microphone is muted.', 'error');
      return null;
    }
    // Pin before speech arrives. Even when this check fails, consume the
    // utterance that follows so dictated instructions cannot run as a job.
    job.target = pin(ctx).catch(() => null);
    if (!words && !change) {
      tell(hold ? 'Listening. Release the keys to write.' : 'Go ahead. I’ll write your next thought.');
      job.target.then((field) => { if (!field && current(job) && !job.busy) tell(FOCUS, 'error'); });
      job.timer = setTimeout(() => {
        if (current(job)) tell('Dictation timed out.', 'error');
        close(job);
      }, hold ? 120000 : WAIT);
      job.timer.unref?.();
    }
    return job;
  }

  async function finish(job) {
    if (!job || job.busy) return false;
    job.busy = true;
    clearTimeout(job.timer);
    try {
      const field = await job.target;
      if (!current(job)) return false;
      if (!field) {
        forget();
        return tell(FOCUS, 'error');
      }
      const guard = () => {
        if (!current(job) || !here(ctx, field)) throw new Error(MOVED);
      };
      guard();
      const options = preferences(field);
      const previous = job.change && fresh() ? last : null;
      const raw = previous ? previous.raw : job.words;
      let text;
      if (job.change) {
        if (!previous || previous.fingerprint !== fingerprint(field)) {
          forget();
          return tell(MOVED, 'error');
        }
        text = job.change === 'raw' ? raw : rewrite(previous.text, job.change, options);
        if (!text || text === previous.text) return tell('I left the wording as it was.');
        tell(text);
      } else {
        if (raw.length > 4000 || job.tooLong) return tell('That was too long. Dictate a shorter passage.', 'error');
        if (!raw.trim()) return tell(NO_WORDS, 'error');
        if (privateWords(raw)) return tell('Please enter private details yourself.', 'error');
        const prepared = prepare(raw, options);
        if (!prepared.plain?.trim()) return tell(NO_WORDS, 'error');
        tell(prepared.plain);
        // A long hold or a pause may have left the original window behind.
        if (!verify(field, await pin(ctx))) throw new Error(MOVED);
        guard();
        text = await polish(ctx, prepared, options, job.stop.signal, guard);
      }
      guard();
      const result = await write(ctx, field, text, previous, job.stop.signal, guard);
      if (!current(job)) return false;
      forget();
      if (!result) return tell(WRONG, 'error');
      last = { ...result, raw, account: job.account, epoch: job.epoch, until: now() + KEEP };
      forgetAt = setTimeout(forget, KEEP);
      forgetAt.unref?.();
      tell(result.text, 'done');
      return true;
    } catch (e) {
      if (current(job)) tell(e.message === MOVED ? MOVED : WRONG, 'error');
      return false;
    } finally {
      close(job);
    }
  }

  const api = {
    order: 3.9, own: true,
    get on() { return !!active; },
    get holding() { return !!active?.hold && !active.busy; },
    get busy() { return !!active?.busy; },
    press: () => !!start({ hold: true }),
    release: async () => api.holding && finish(active),
    cancel,
    takes(text) {
      if (!active) return false;
      const s = text.trim();
      if (isStop(s) || STOP.test(s)) { cancel(); tell('Dictation canceled.'); return true; }
      if (active.busy) return true;
      if (!s) return true;
      if (active.words.length + s.length > 4000) active.tooLong = true;
      else active.words += (active.words ? ' ' : '') + s;
      if (active.hold) preview(active).catch(() => {}); // a missing preview must never end a hold
      else void finish(active);
      return true;
    },
    match(text, about = {}) {
      const t = text.trim().replace(LEAD, '');
      // “Write this down for me” belongs to the word-for-word scribe.
      const startAt = !/^write this (?:down|in|into|on|for|to|as|about)\b/i.test(t) && !saysHow(t) && WRITE.exec(t); // “write this more politely” is for the rewriter
      const change = !startAt && fresh() && CHANGES.find(([r]) => r.test(t.replace(/(?:,? please)?[.?!]*$/i, '')))?.[1];
      if (!startAt && !change) return null;
      const { epoch, account } = talk;
      return { care: 'certain', run: async () => {
        if (epoch !== talk.epoch || account !== talk.account) return true;
        if (about.practice || about.wasAsked || about.running || !['typed', 'spoken'].includes(about.direct)) {
          tell('Ask me directly when you’re ready to dictate.', 'error');
          return true;
        }
        const words = startAt && !/^write this(?:,? please)?[.?!]*$/i.test(t) ? t.slice(startAt[0].length) : '';
        const job = start({ words, change, mic: !change && !words });
        if (job && (words || change)) await finish(job);
        return true;
      } };
    },
  };
  talk.compose = api;
  talk.use(api);
  talk.on('asked', forget);
  talk.on('stopped', cancel);
  talk.on('account-changed', cancel);
  talk.on('state', ({ state }) => { if (state === 'off') cancel(); });
  const power = ctx.electron?.powerMonitor;
  power?.on?.('lock-screen', cancel);
  power?.on?.('suspend', cancel);
  ctx.onQuit?.(() => {
    cancel();
    power?.removeListener?.('lock-screen', cancel);
    power?.removeListener?.('suspend', cancel);
  });
  return api;
};
