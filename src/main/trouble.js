'use strict';
// "Why can't you hear me?" What stands in the way of hearing, speaking and working, told from what can really be
// known on this PC, and the one press that mends it. No guesses: where nothing is wrong, he says what he has looked at.
// parts/trouble.js finds the facts.
const { straight } = require('./language');
const { unwrapped } = require('./plainer');

// --- what is asked ---------------------------------------------------------------
const NOW = "(?: (?:any ?more|now|right now|at all|today|properly|then|bob|either))*";
const re = (s) => new RegExp(`^(?:${s})${NOW}$`, 'i');
const YOU_NOT = "(?:can't|cannot|don't|do not|didn't|aren't|won't)", MIC = '(?:my|the|your) (?:microphone|mic)';
const VERY = '(?:so|very|really|too|being|this|that|quite|pretty|always|suddenly|such|a (?:bit|little))';
const ASKED = [
  ['hear', re(`(?:why |how come )?${YOU_NOT} you (?:hear|hearing|listen(?:ing)?)(?: to)?(?: me| what i say)?|(?:why |how come )?you ${YOU_NOT} (?:hear|hearing|listen(?:ing)?)(?: to)?(?: me| what i say)?|(?:why are )?you(?:'re)? not (?:hearing|listening)(?: to)?(?: me)?|are you deaf|(?:why )?(?:is|does|isn't|doesn't) ${MIC} (?:not )?(?:on|off|muted|broken|work|working)|${MIC} (?:isn't|is not|doesn't|does not|won't) (?:on|work|working)|check ${MIC}`)],
  ['sound', re(`(?:why (?:is there|do i hear|can i hear) (?:no|nothing)|(?:there's|there is|i have|i've got) no|no)(?: (?:sound|audio|voice))?|why ${YOU_NOT} i hear (?:you|anything|a thing|any sound)|i ${YOU_NOT} hear (?:you|anything|a thing)|(?:why )?(?:are you |you're |aren't you |don't you |won't you |can't you )(?:so )?(?:not )?(?:quiet|silent|mute|talk(?:ing)?|speak(?:ing)?|say(?:ing)? (?:anything|something)|answer(?:ing)? out loud)(?: to me)?|(?:something(?:'s| is)|there(?:'s| is) something) (?:wrong|off|the matter) with your (?:voice|sound)|(?:my|the) (?:speakers?|headphones|sound|audio) (?:isn't|is not|aren't|are not|doesn't|does not|don't) work(?:ing)?`)],
  ['slow', re(`(?:why|how come) (?:are you|you're)(?: ${VERY})* slow|(?:why )?(?:are )?you(?:'re| are)?(?: ${VERY})* slow|why so slow|(?:why (?:is|does|do|are) (?:it|this|that|you|everything) tak(?:e|ing)(?: you)?|what(?:'s| is) taking(?: you)?)(?: (?:so|this|that))? (?:long|forever|ages)`)],
  ['work', re(`(?:why (?:are|is) )?(?:you(?:'re| are)?|bob(?:'s| is)?) (?:not (?:working|responding|reacting|answering|doing (?:anything|it|that))|broken|stuck|frozen)|why (?:aren't|don't|won't|can't) you (?:work(?:ing)?|respond(?:ing)?|react(?:ing)?|answer(?:ing)?(?: me)?|do(?:ing)? (?:anything|it|that|something))|(?:what(?:'s| is) (?:wrong|the matter|up)|is (?:something|anything) wrong) with (?:you|bob)|are you (?:broken|stuck|frozen)|(?:what's|what is) your problem`)],
];
/** These may be about anything on the screen, or are asked by the way: he only takes them when something is wrong with him. */
const PERHAPS = re("what(?:'s| is) (?:wrong|the matter|the (?:problem|issue|trouble))|is (?:something|anything|there something) wrong|(?:why (?:isn't|is) (?:it|this|nothing|that)|it's|nothing's|it is|nothing is)(?: not)? (?:working|happening)|nothing (?:works|happens)");
const THERE = re('(?:can|do|did) you (?:still )?hear me|are you (?:still )?(?:there|listening|awake|on|working|okay|ok)|(?:you )?there');

/** @returns { about: 'hear' | 'sound' | 'slow' | 'work' | 'job', only: when something is wrong } or null */
function asked(text) {
  const whole = straight(text).replace(/[.!?…\s]+$/, '').replace(/,/g, ''), bare = unwrapped(whole), is = (one) => one.test(whole) || one.test(bare);
  if (!bare || whole.length > 80) return null;
  const hit = ASKED.find(([, one]) => is(one));
  if (hit && !/^no(?: voice)?$/i.test(bare)) return { about: hit[0], only: false };
  if (is(PERHAPS)) return { about: 'job', only: true };
  return is(THERE) ? { about: 'hear', only: true, typed: true } : null;
}

// --- what is wrong ---------------------------------------------------------------------
const act = (label, id) => ({ label, send: 'island:mend', data: id });
const SETTINGS = act('Open Settings', 'settings'), SOUND = act('Open sound settings', 'sound');
const quoted = (name) => (name ? `“${name}”` : 'the microphone');

/** Nothing goes on without these. */
const CORE = [
  ['key', (f) => f.keyLost && ['Windows can’t open the OpenAI key that I had saved. That happens after a password reset or on another PC. Paste it once more and I’m back.', act('Enter the key', 'settings')]],
  ['key', (f) => !f.key && !f.keyLost && ['I have no OpenAI key yet, and I need one to think with.', act('Enter a key', 'settings')]],
  ['auth', (f) => f.error === 'auth' && ['OpenAI doesn’t accept your key. It may have been deleted or replaced there.', act('Check the key', 'settings')]],
  ['quota', (f) => f.error === 'quota' && ['Your OpenAI account is out of credit. Once you add some, I go on.', act('Add credit', 'credit')]],
  ['offline', (f) => f.online === false && ['This PC has no internet, and I think with OpenAI. I try again by myself as soon as it’s back.', act('Open network settings', 'network')]],
  ['network', (f) => f.error === 'network' && ['I can’t reach OpenAI, although this PC seems to be online. A VPN, a firewall or a sign-in page of the Wi-Fi may be in the way.', act('Open network settings', 'network')]],
  ['busy', (f) => ['rate', 'busy'].includes(f.error) && [f.error === 'rate' ? 'OpenAI is limiting how much your key may ask per minute. It passes by itself in a moment.' : 'OpenAI has trouble of its own right now. It mostly passes within minutes.', null]],
  ['model_not_found', (f) => f.error === 'model_not_found' && ['Your OpenAI account can’t use a model that I need. Some credit on it usually opens the way.', act('Add credit', 'credit')]],
  ['permission', (f) => f.error === 'permission' && ['Your OpenAI key is not allowed to do what I need. Make a new one there with “All” permissions, then enter it in Settings.', act('Open my OpenAI keys', 'openaikeys')]],
  ['region', (f) => f.error === 'region' && ['OpenAI does not answer from the country that you seem to be in. If a VPN is on, switch it off.', null]],
  ['refused', (f) => f.refusal && [`OpenAI refused my last request. It says: “${f.refusal}”`, act('Check the key', 'settings')]],
];
const EARS = [
  ['unheard', (f) => f.unheard && [`OpenAI does not write down what you say, so I can’t hear you. Until then, type to me.${f.unheard === 'permission' ? ' Your key is not allowed to do that: make a new one with “All” permissions.' : ` It says: “${f.unheard}”`}`, f.unheard === 'permission' ? act('Open my OpenAI keys', 'openaikeys') : act('Check the key', 'settings')]],
  ['blocked', (f) => f.mic === 'blocked' && ['Windows is blocking the microphone. Switch on “Let desktop apps access your microphone”.', act('Open that setting', 'micprivacy')]],
  ['none', (f) => f.mic === 'none' && ['I find no microphone on this PC. Plug one in and I hear you at once. Until then, type to me.', SOUND]],
  ['held', (f) => f.mic === 'held' && ['The microphone doesn’t start. Another program may be holding it, such as a call. I keep trying.', SOUND]],
  ['stalled', (f) => ['stalled', 'failed'].includes(f.mic) && [`No sound arrives from ${quoted(f.micName)}, as if it hangs. I keep starting it again. Unplugging it and plugging it back in usually helps.`, SOUND]],
  ['dead', (f) => f.mic === 'dead' && ['My ears did not start. Quit me from the icon by the clock and start me again. Until then, type to me.', null]],
  ['muted', (f) => f.active && f.muted && ['You’ve muted me on my bar.', { label: 'Unmute', send: 'island:mic' }]],
  ['typing', (f) => f.active && !f.voice && ['You opened me with the keyboard, so my microphone is off.', { label: 'Listen to me', send: 'island:mic' }]],
  ['micmuted', (f) => f.micMuted && [`${f.micName ? `${quoted(f.micName)} is` : 'Your microphone is'} muted in Windows.`, SOUND]],
  ['silent', (f) => f.mic === 'silent' && [`${f.micName ? quoted(f.micName) : 'Your microphone'} is on, but sends nothing at all. Look for a mute switch on it or on its cable, or pick another one.`, act('Pick another', 'voice')]],
  ['low', (f) => f.micLevel < 15 && [`Your microphone is turned down to ${f.micLevel}% in Windows, so I hardly hear you.`, SOUND]],
  ['dozing', (f) => f.dozing && ['I was dozing and only listened for “Hey Bob”.', { label: 'Keep listening', send: 'island:mic', data: true }]],
  ['other', (f) => f.active && f.micOther && [`The microphone you chose isn’t there, so I listen through ${quoted(f.micName)}.`, act('Pick another', 'voice')]],
];
const VOICE = [
  ['voiceoff', (f) => f.voiceMode === 'off' && ['My voice is switched off, so I only write.', act('Switch it on', 'voiceon')]],
  ['nospeaker', (f) => f.sound === false && ['Windows finds no speakers or headphones on this PC.', SOUND]],
  ['pcmuted', (f) => f.sound?.muted && ['Your PC is muted.', act('Unmute it', 'unmute')]],
  ['pcquiet', (f) => f.sound && f.sound.level < 10 && [`Your PC is turned down to ${f.sound.level}%.`, act('Turn it up', 'louder')]],
  ['typed', (f) => f.active && !f.voice && ['When you type, I answer in writing. Speak to me and I speak too.', { label: 'Listen to me', send: 'island:mic' }]],
  ['novoice', (f) => f.voiceBroken && ['The voice built into Windows doesn’t start on this PC. My natural voice doesn’t need it.', f.voiceMode === 'windows' ? act('Use the natural voice', 'natural') : SOUND]],
];
const HANDS = [
  ['question', (f) => f.question && [`I’m waiting for your answer: ${f.question}`, null]],
  ['admin', (f) => f.admin && [`${quoted(f.admin)} runs as administrator, and Windows keeps my mouse and keyboard out of such windows. Do that step yourself, or quit me and start me with a right click, “Run as administrator”.`, null]],
  ['yielding', (f) => f.yielding && ['You’re using the mouse, so I’m waiting. Let go of it and I go on.', null]],
];
const REST = [
  ['disk', (f) => f.disk && ['Your disk is full, so I can’t keep anything new.', act('Free up space', 'storage')]],
  ['lame', (f) => f.lame?.length && [`${list(f.lame)} did not start this time. Quit me from the icon by the clock and start me again.`, null]],
  ['keys', (f) => f.keysTaken && [`${f.keysTaken} doesn’t wake me: another program holds these keys. Click me instead, or choose others.`, act('Choose others', 'keys')]],
];
const PACE = [
  ['saving', (f) => f.sparing && ['Today’s spending has passed the sum you set, so I go the cheapest way until midnight, and that is slower.', { label: 'Full strength today', send: 'island:full', data: true }]],
  ['pace', (f) => ['careful', 'saver'].includes(f.pace) && [`My pace is set to ${f.pace === 'careful' ? 'Careful, so I think longer before each step' : 'Saver, the cheapest and slowest'}.`, act('Go back to Smart', 'smart')]],
  ['mouse', (f) => f.mouse === 'slow' && ['My mouse speed is set to Slow.', act('Make it fast', 'mouse')]],
  ['openai', (f) => f.firstWords > 2600 && [`OpenAI takes about ${(f.firstWords / 1000).toFixed(1).replace('.0', '')} seconds to begin its answers just now.${f.pace === 'fast' ? '' : ' “Fast” makes that shorter, at about twice the price.'}`, f.pace === 'fast' ? null : act('Use Fast', 'fast')]],
];
function list(names) {
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] || '';
  return all.charAt(0).toUpperCase() + all.slice(1);
}

// “What's wrong?”, typed with the microphone off, is not about the microphone: 'job' is only what keeps him from doing things.
const LINES = { job: [...CORE, ...HANDS], hear: [...CORE, ...EARS], sound: [...VOICE, ...CORE], slow: [...CORE.slice(4), ...HANDS, ...PACE], work: [...CORE, ...HANDS, ...EARS.filter(([id]) => !['typing', 'low', 'other'].includes(id)), ...REST] };

/** @returns what is wrong, the worst first: [{ id, text, act }] */
const causes = (about, f) => LINES[about].map(([id, look]) => [id, look(f)]).filter(([, hit]) => hit).map(([id, [text, mend]]) => ({ id, text, act: mend || null }));

/** Nothing is wrong that he could know of. Then he says what he has looked at, so that they need not. */
const FINE = {
  hear: (f) => ({ text: `As far as I can tell, I hear you: ${f.micName ? `${quoted(f.micName)} is on` : 'the microphone is on'} and the line to OpenAI is open. If I still miss you, speak a little closer to it, or pick another one.`, act: act('Pick another', 'voice') }),
  sound: (f) => ({ text: `My voice is on${f.sound ? `, and your PC is at ${f.sound.level}%` : ''}. If you hear nothing, the sound may be going to another device.`, act: SOUND }),
  slow: (f) => ({ text: `Nothing is holding me up right now${f.firstWords ? `: OpenAI begins its answers after about ${(f.firstWords / 1000).toFixed(1)} seconds` : ''}. Jobs with many windows take longer, as I look after every step.`, act: null }),
  work: (f) => ({ text: `On my side all is well: the key is good${f.voice === false ? ' and the line to OpenAI is open' : ', the line to OpenAI is open, and I can hear you'}. Tell me what should have happened and I’ll try it again.`, act: null }),
};
const fine = (about, f) => ({ id: 'fine', ...FINE[about](f) });

module.exports = { asked, causes, fine, list };
