'use strict';
// The AI programs that Bob knows how to work with, and how he gets to each. Three rules hold for all sites and apps:
// he never sends by himself, he fills in by a link only where the maker's documentation says that such a link does NOT send
// (`link`, with the page that says so), and everywhere else the page is opened empty and the text goes in as one paste.
// Links with ?q= to the web pages are left out on purpose: they are undocumented, and some of them send at once.
//
//   cli     it is a program for the command line that takes jobs, see ./tools.js
//   paste   false: not even a paste by Bob, as its terms forbid tools of any kind; the user presses ctrl+v
//   good    in a few words, for a choice between two that the user has named
//   train   where the user switches off that what is typed is used for training
const enc = encodeURIComponent;
const AIDES = {
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/', said: /\b(?:chat ?gpt|chat g ?p ?t|gpt(?:[- ]?\d[\w.]*)?|open ?ai)\b/i, exe: ['chatgpt'], good: 'it can do the most different things in one place', train: 'Settings, Data controls, “Improve the model for everyone”' },
  claude: { name: 'Claude', url: 'https://claude.ai/new', said: /\b(?:claude|anthropic)\b(?! code)/i, exe: ['claude'], good: 'it writes and reasons well and says when it is unsure', train: 'its privacy settings',
    link: { scheme: 'claude', most: 14000, to: (t) => `claude://claude.ai/new?q=${enc(t)}`, says: 'https://claude.com/docs/desktop/deep-links' } },
  gemini: { name: 'Gemini', url: 'https://gemini.google.com/app', said: /\bgemini\b(?! (?:cli|notebook))/i, good: 'it is close to Google’s search, Docs and videos', train: 'Gemini Apps Activity' },
  copilot: { name: 'Copilot', url: 'https://copilot.microsoft.com/', said: /\b(?<!github )co-?pilot\b/i, exe: ['copilot', 'm365copilot'], good: 'it is close to your Microsoft files', train: 'its privacy settings' },
  perplexity: { name: 'Perplexity', url: 'https://www.perplexity.ai/', said: /\bperplexity\b/i, exe: ['perplexity'], good: 'it puts a source behind what it says', train: 'Account settings, Preferences, “AI data retention”' },
  notebooklm: { name: 'NotebookLM', url: 'https://notebooklm.google.com/', said: /\b(?:notebook ?lm|gemini notebook|notebook l\.? ?m\.?)\b/i, good: 'it answers only from your own sources' },
  midjourney: { name: 'Midjourney', url: 'https://www.midjourney.com/imagine', said: /\bmid ?journey\b/i, paste: false, media: true, good: 'it has the best eye for style' },
  ideogram: { name: 'Ideogram', url: 'https://ideogram.ai/', said: /\bideogram\b/i, media: true, good: 'it spells the words in a picture right' },
  runway: { name: 'Runway', url: 'https://app.runwayml.com/', said: /\brunway(?: ?ml)?\b/i, media: true, good: 'you control the camera' },
  suno: { name: 'Suno', url: 'https://suno.com/create', said: /\bsuno\b/i, paste: false, media: true, good: 'it makes whole songs with voices' },
  elevenlabs: { name: 'ElevenLabs', url: 'https://elevenlabs.io/app/', said: /\beleven ?labs\b/i, exe: ['elevenlabs'], media: true, good: 'its voices sound natural' },
  v0: { name: 'v0', url: 'https://v0.app/', said: /\bv[- ]?(?:0|zero)\b/i, good: 'it builds a page while you watch' },
  huggingface: { name: 'Hugging Face', url: 'https://huggingface.co/models', said: /\bhugging ?face\b/i, good: 'nearly all open models are there' },
  cursor: { name: 'Cursor', url: 'https://cursor.com/', said: /\bcursor\b/i, exe: ['cursor'], good: 'you see every change in the editor', link: { scheme: 'cursor', most: 4800, to: (t) => `cursor://anysphere.cursor-deeplink/prompt?text=${enc(t)}`, says: 'https://cursor.com/docs/reference/deeplinks' } },
  'claude-code': { name: 'Claude Code', cli: true, said: /\bclaude[- ]code\b/i, good: 'it works in the files of the project itself', family: 'claude' },
  codex: { name: 'Codex', cli: true, said: /\b(?:codex|kodex)\b/i, good: 'it works in the files, shut in by a sandbox', family: 'chatgpt' },
  'gemini-cli': { name: 'Gemini CLI', cli: true, said: /\bgemini (?:cli|command line|c\.? ?l\.? ?i\.?)\b/i, good: 'it works in the files and reads very much at once', family: 'gemini' },
};
const KEYS = Object.keys(AIDES);
/** Those that are named, in the order in which they are named. */
const named = (text) => KEYS.map((key) => ({ key, at: String(text).search(AIDES[key].said) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.key);

const BROWSERS = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i;
/** The titles of their pages. Articles about them have more in front, or the name of a site behind. */
const TITLES = [
  ['chatgpt', /^ChatGPT(?:$| [-–|])| [-–] ChatGPT$/i], ['notebooklm', /(?:^|[-–] )(?:NotebookLM|Gemini Notebook)$/i], ['claude', /^Claude$| [-–] Claude$/], ['gemini', /^(?:Google )?Gemini$|[-–] (?:Google )?Gemini$/],
  ['copilot', /^(?:Microsoft (?:365 )?)?Copilot(?:$| [-–|:])|[-–|] (?:Microsoft (?:365 )?)?Copilot$/], ['perplexity', /^Perplexity(?: AI)?$|[-–] Perplexity(?: AI)?$/i], ['midjourney', /^(?:Imagine|Explore|Create|Organize|Midjourney)?\s*[-–|]?\s*Midjourney$/i],
  ['suno', /^Suno(?:$| \|)|\| Suno$/], ['runway', /^Runway(?:$| \|)|[-–|] Runway$/], ['elevenlabs', /[|–-] ElevenLabs$|^ElevenLabs(?:$| [-–|])/], ['ideogram', /^Ideogram(?:$| [-–|])/], ['v0', /^v0(?:$| by )|[-–] v0(?: by Vercel)?$/], ['huggingface', /Hugging ?Face$|^HuggingChat$/],
];
const SUFFIX = /\s[-–—]\s(?:Google Chrome(?: for Testing)?|Chromium|Microsoft\W*Edge|Mozilla Firefox|Brave|Opera|Vivaldi|Arc)$/i;
/** Which of them a window is, or ''. */
function inWindow(w) {
  if (!w) return '';
  const exe = String(w.exe || '').toLowerCase().replace(/\.exe$/, '');
  for (const key of KEYS) if (AIDES[key].exe?.includes(exe)) return key;
  if (exe && !BROWSERS.test(exe)) return '';
  const title = String(w.title || '').trim().replace(SUFFIX, '').replace(/ and \d+ more pages?(?= [-–—] |$)/i, '').trim();
  for (const t of [title, title.replace(/\s[-–—]\s[^-–—]{1,40}$/, '')]) { const hit = TITLES.find(([, re]) => re.test(t)); if (hit) return hit[0]; }
  return '';
}

/**
 * How a prompt gets there.
 * @param has (scheme) => whether a program on this PC opens such links
 * @returns { url, filled: whether the link fills the box, paste: whether Bob may paste it }
 */
function way(key, prompt, has = () => false) {
  const a = AIDES[key], l = a.link, to = l && prompt.length <= l.most && has(l.scheme) ? l.to(prompt) : '';
  // Windows takes about 32,000 letters for a link, and signs outside the plain letters grow to three times their size.
  if (to && to.length < 26000) return { url: to, filled: true, paste: false };
  return { url: a.url, filled: false, paste: a.paste !== false };
}

module.exports = { AIDES, KEYS, named, inWindow, way };
