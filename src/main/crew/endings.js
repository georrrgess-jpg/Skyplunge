'use strict';
// Whether the end of a background job is worth a word. What he makes or does behind their windows ends in silence, whether it
// worked or not: it lies in the Workshop, and he knows about it when he is asked. Three things are still said, as nobody
// would find them otherwise: what needs them, an answer that they asked for, and what they wanted to be told about.
// A job marked `answers` is one whose outcome is the answer, like a commit or a run of the tests: that is said either way.
// The setting `ends` moves that: 'answers' as above, 'all' for a word about each job, 'none' for nothing but what needs them.
const { kindOf } = require('./telling');

const ANSWERS = new Set(['web', 'think']); // what they bring are words to read; the others make or do something
/** "… and tell me when it's done", "let me know once that is finished", "notify me when it's ready". */
const TELL_ME = /\b(?:tell|notify|alert|ping|call|remind|warn|inform)\s+(?:me|us)\s+(?:when|once|as soon as|after|if|how (?:it|that) (?:went|goes)|what (?:came|comes) of)\b|\blet\s+(?:me|us)\s+know\b|\bgive\s+(?:me|us)\s+a\s+(?:shout|call|heads[- ]?up|ping|sign)\b|\b(?:say|speak up)\s+(?:so|something)?\s*(?:when|once)\s+(?:it|that|you)\b/i;
/** It stopped at something that only they can put right. */
const STOPPED = /\b(?:sign(?:ed)? in|log(?:ged)? in|password|passcode|captcha|two[- ]factor|session limit|spending limit|api key|openai key|out of credit)\b/i;

const asksToBeTold = (text) => TELL_ME.test(String(text || '').replace(/[’]/g, "'"));

/**
 * @param job as in ../jobs.js  @param how the setting  @param finished (job) => whether others may build on it
 * @param waited whether they have asked how long it takes, and so wait for it
 */
function worthAWord(job, { how = 'answers', finished, waited = false }) {
  const kind = kindOf(job, finished);
  if (how === 'all' || kind === 'yours') return true;
  if (kind === 'bad' && STOPPED.test(`${job.problem || ''} ${job.line || ''}`)) return true;
  if (kind === 'bad' && job.partial && job.retryBlocked) return true; // a step may be half done, and only they can look
  if (how === 'none') return false;
  if (job.answers || job.wanted) return true;
  if (kind === 'bad' && job.left?.some((j) => j.local)) return true; // they count on it that the computer is off, or the window closed, by now
  if (waited || asksToBeTold(job.text) || asksToBeTold(job.wish)) return true;
  return (kind === 'done' || kind === 'part') && ANSWERS.has(job.kind) && !job.data?.tool && !job.data?.files?.length;
}

module.exports = { worthAWord, asksToBeTold };
