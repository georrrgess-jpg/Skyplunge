'use strict';
// Long jobs that nobody watches. How far a job is gets written down after every step, so that a crash, a restart or
// an empty account costs none of it: he says so when he is there again, and goes on with what is still open. While
// the PC is locked or asleep he waits for it, and while he works it does not go to sleep under him.
const fs = require('fs');
const path = require('path');
const { read, write, writeSync, forget } = require('../safe-file');
const { blot } = require('../memory/secrets');

const OLD_MS = 3 * 24 * 3600e3; // nobody wants a job from last week to go on
const JUST_MS = 30 * 60e3; // so long "go on" by itself means the job that broke off
const OFFER_MS = 2500; // after he is up, so that he does not talk into the greeting
const AWAKE_MS = 3000; // the network needs a moment after sleep
const cut = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

const LEAD = "(?:(?:yes|yeah|ok|okay|alright|please|and|now|bob|can you|could you|you can)[, ]+)*", NAMED = '(?:(?:the|that|this|your|my) )?(?:(?:unfinished|interrupted|earlier|previous|last|old|broken off) )?(?:job|task|work|list)';
const GOES = '(?:go on|go ahead|carry on|continue|keep going|resume|pick up|finish)';
const GO_ON = new RegExp(`^${LEAD}${GOES}(?: with)?(?: (?:it|that|the rest))?(?: from there| (?:from )?where you (?:left off|were|stopped))?(?: please)?$`, 'i');
const GO_ON_IT = new RegExp(`^${LEAD}(?:${GOES}(?: with| on)? ${NAMED}|(?:do|finish) the rest of ${NAMED})(?: (?:from there|from before|you were (?:doing|on|at)|(?:from )?where you (?:left off|were|stopped)|again|please))*$`, 'i');
const DROP = /^(?:please )?(?:forget|drop|delete|remove|cancel|discard|leave) (?:about )?(?:the|that|your|my) (?:unfinished|interrupted|broken off) (?:job|task|work|list)(?: please)?$/i;
const WHAT = /^(?:what (?:job |task )?(?:is|was)(?: still)? (?:unfinished|interrupted)|what were you (?:doing|working on|at) (?:before|when) .{3,40}|(?:is|was) (?:there )?(?:anything|something|any job|a job) (?:still )?(?:unfinished|interrupted)|do you have (?:an|any) unfinished (?:jobs?|work|tasks?))$/i;

module.exports = (ctx) => {
  const { app, agent, talk, onQuit } = ctx, { powerMonitor } = require('electron'), blocker = (ctx.electron || require('electron')).powerSaveBlocker;
  const file = path.join(app.getPath('userData'), 'unfinished.json'), ms = ctx.longMs ?? 1;
  let waiting = null; // the job that broke off: what agent.kept() gave, and `since`, `here` when it was in this session
  let mine = false; // whether what is on the disk is the job that runs now
  let line = Promise.resolve(), awake = null, offered = false;

  // --- on the disk --------------------------------------------------------------------------------
  const clean = (job) => JSON.parse(JSON.stringify(job, (k, v) => (typeof v === 'string' ? blot(v) : v)));
  const queue = (fn) => (line = line.then(fn).catch((e) => console.error('The unfinished job:', e.message)));
  /** What is done in a private window leaves no trace here either, see parts/recall.js. */
  const secret = () => !!ctx.parts?.recall?.secret?.();
  function save() {
    if (!agent.running || agent.halted || agent.by || !agent.ledger.long) return;
    if (secret()) return void (mine && wipe());
    mine = true;
    const text = JSON.stringify({ version: 1, job: clean(agent.kept()) });
    queue(() => write(file, text));
  }
  function wipe() {
    mine = false;
    queue(async () => (await fs.promises.rm(file, { force: true }), forget(file)));
  }
  function load() {
    const kept = read(file)?.job;
    if (kept?.wish && Date.now() - kept.at < OLD_MS) waiting = { ...kept, since: kept.at };
    else if (kept) wipe();
  }
  load();

  // --- while he works --------------------------------------------------------------------------------
  const rest = () => {
    if (awake !== null) blocker?.stop(awake);
    awake = null;
  };
  agent.on('turned', () => {
    if (awake === null && agent.running && agent.ledger.turns > 2) awake = blocker?.start('prevent-display-sleep') ?? null;
    save();
  });
  // In the middle of a repetition of sixty, too: nothing that is done may be done twice.
  agent.on('did', ({ cmd }) => (agent.ledger.tally || agent.made.length) && !['expect', 'until', 'say', 'note'].includes(cmd.op) && save());
  agent.on('rounds', (r) => r && save());
  agent.on('approval', rest); // until they are back the PC may sleep
  agent.on('state', (s, detail) => /^Waiting(?: for the internet|, )/.test(detail || '') && rest());
  agent.on('begin', () => {
    mine = false;
    if (waiting) waiting.past = true; // from now on "go on" by itself may be about the newer one
  });
  agent.on('finished', () => {
    rest();
    const op = agent.ended?.op, long = agent.ledger.long && !agent.by;
    if (op === 'done' || op === 'ignore') return void (mine && wipe());
    if (op === 'ask' && !agent.halted) return; // their answer finds it as it is
    if (!long) return;
    waiting = { ...agent.kept(), since: Date.now(), here: true };
    if (agent.halted && mine) wipe(); // they stopped it, so it is not brought up again by itself
  });

  powerMonitor?.on?.('lock-screen', () => agent.hold('locked'));
  powerMonitor?.on?.('unlock-screen', () => (agent.release('asleep'), agent.release('locked')));
  powerMonitor?.on?.('suspend', () => agent.hold('asleep'));
  powerMonitor?.on?.('resume', () => setTimeout(() => agent.release('asleep'), AWAKE_MS * ms));

  // --- going on ------------------------------------------------------------------------------------------
  const there = () => (waiting && Date.now() - waiting.since < OLD_MS ? waiting : null);
  /** "23 of 60 are done", "it was at “Compare the prices”", or nothing. */
  function far({ ledger = {}, plan }) {
    const { items = [] } = ledger.tally || {}, done = items.filter(([, state]) => state === 1).length;
    if (items.length > 1) return `${done} of ${items.length} ${done === 1 ? 'is' : 'are'} done`;
    return plan?.list?.[plan.at - 1] ? `I was at “${cut(plan.list[plan.at - 1], 50)}”` : '';
  }
  function offer() {
    const job = there();
    if (offered || !job || job.here || !talk.active || agent.running || agent.approval || agent.offered || talk.busy > 0 || talk.asked) return;
    offered = true;
    const how = far(job), question = 'Should I go on with it?';
    agent.offered = { question, request: 'go on with the unfinished job', at: Date.now() };
    talk.emit('caption', { kind: 'say', text: `“${cut(job.wish)}” was cut off before it was finished${how ? `; ${how}` : ''}. ${question}` });
  }
  const later = () => setTimeout(offer, OFFER_MS * ms).unref?.();
  talk.on('state', ({ state }) => state === 'ready' && !offered && there() && later());

  function goOn() {
    const job = waiting;
    waiting = null;
    talk.jobs?.begin?.(job.wish);
    agent.send(`Go on with this, which broke off: ${job.wish}`, { from: job });
    if (!job.here) wipe();
    save();
    return true;
  }
  talk.use({
    order: 4,
    match(text, { running = false, wasAsked = false } = {}) {
      const job = there(), t = text.trim().replace(/[’]/g, "'").replace(/[.!?\s]+$/, '');
      if (!job || running || t.length > 90) return null;
      if (DROP.test(t)) return { care: 'soon', run: async () => ((waiting = null), wipe(), { answer: 'Okay, that one is forgotten.' }) };
      if (WHAT.test(t)) return { care: 'soon', run: async () => ({ answer: `“${cut(job.wish)}” is not finished${far(job) ? `; ${far(job)}` : ''}. Say “go on with the unfinished job” and I do the rest.` }) };
      const just = !wasAsked && !agent.parked && !job.past && Date.now() - job.since < JUST_MS && GO_ON.test(t);
      return just || GO_ON_IT.test(t) ? { care: 'certain', run: async () => goOn() } : null;
    },
  });

  onQuit?.(() => {
    rest();
    if (!agent.running || !agent.ledger.long || agent.by || agent.halted) return;
    try {
      if (secret()) return void fs.rmSync(file, { force: true });
      writeSync(file, JSON.stringify({ version: 1, job: clean(agent.kept()) }));
    } catch (e) {
      console.error('The unfinished job:', e.message);
    }
  });
  return { load, unfinished: there, drop: () => ((waiting = null), wipe()), goOn, settled: () => line, file };
};
