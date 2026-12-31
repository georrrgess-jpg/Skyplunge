'use strict';
// What he says when a request broke off: what happened, what became of the request, what he tried, and the one
// thing they can do. What OpenAI itself writes is for programmers, so it goes to the log and not on their screen,
// except where he does not know the reason: then its words are all there is to go by, and he quotes them.
const WHY = {
  network: ['I can’t reach OpenAI', 'I tried several times.', 'Check your internet connection, then say “try again”.'],
  rate: ['OpenAI is limiting how much I may ask at the moment', 'I waited and tried several times.', 'Give it a minute, then say “try again”.'],
  busy: ['OpenAI has trouble of its own at the moment', 'I tried several times.', 'Give it a minute, then say “try again”.'],
  nokey: ['I have no OpenAI key yet', '', 'Add one in Settings, then ask me again. It takes about three minutes.'],
  auth: ['OpenAI didn’t accept your key', '', 'Check the key in Settings, then ask me again.'],
  quota: ['Your OpenAI account is out of credit', '', 'Add some, then say “try again”.'],
  incomplete: ['The answer from OpenAI kept breaking off', 'I tried several times.', 'Say “try again”, or ask for a smaller part of it.'],
  model_not_found: ['Your OpenAI account can’t use a model that I need', '', 'It may need some credit first, at platform.openai.com.'],
  permission: ['Your OpenAI key is not allowed to do what I need', '', 'Make a new one with “All” permissions and enter it in Settings.'],
  region: ['OpenAI does not answer from the country that you seem to be in', '', 'If a VPN is on, switch it off, then say “try again”.'],
};
const SHOWN = 160; // letters of what OpenAI wrote
const quoted = (s) => `“${s.length > SHOWN ? `${s.slice(0, SHOWN).replace(/\s+\S*$/, '')}…` : s}”`;
/** An error that no server sent: something in him, or in Windows. */
const own = (e) => e.name !== 'ApiError' && (!e.code || /^(?:E[A-Z]{3,}|ERR_\w+)$/.test(e.code));
const codeOf = (e) => (e.code === 'auth' && /^I need your OpenAI key/.test(e.message || '') ? 'nokey' : e.status >= 500 || /^(?:5\d\d|server_error|overloaded\w*|internal\w*error)$/.test(e.code) ? 'busy' : e.code);
const OURS = /[’“]|^(?:That|OpenAI|Your|The|I|Can't)\b.*\.$/; // written for them, not by a server

/**
 * @param e the error, with a `code`  @param job { title, begun, question } the request it happened to, or null when nothing was asked, such as while listening
 * @returns one or two sentences for the bar
 */
function trouble(e, job = null) {
  if (e.code === 'budget') return 'I stopped at your spending limit. You can raise it on the Cost page.';
  if (e.code === 'search_limit') return 'I couldn’t limit what a web search costs on this connection, so I left it. You chose the cheapest way.';
  const [why, tried, todo] = WHY[codeOf(e)] || [];
  if (!job?.title) return why ? `${why}. ${todo.replace(/, then say “try again”/, '').replace(/^Say “try again”, or.*$/, 'Please say it again.')}` : e.said ? `OpenAI refused that. It says: ${quoted(e.said)}` : OURS.test(e.message || '') ? e.message : `Something went wrong ${own(e) ? 'on my side' : 'between me and OpenAI'}. Please say it again.`;
  const state = job.question ? `I couldn’t answer “${job.title}”` : job.begun ? `“${job.title}” is only partly done` : `“${job.title}” is not done yet`;
  if (!why && e.said) return `OpenAI refused that, so ${state}. It says: ${quoted(e.said)}`;
  if (!why) return `Something went wrong ${own(e) ? 'on my side' : 'between me and OpenAI'}, so ${state}. Say “try again”, or ask for it in other words.`;
  return [`${why}, so ${state}.`, !job.question && !e.after && tried, todo].filter(Boolean).join(' ');
}

module.exports = { trouble };
