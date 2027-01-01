'use strict';
// Is somebody else seeing this screen or hearing this room? One answer for everybody who is about to show or say something that
// is meant for one pair of eyes: a shared screen, a slide show, a call, a recording. Only names of programs and windows are
// looked at, as in play/context.js; nothing of it is kept.
const { shares } = require('./play/context');

const CALLS = /^(?:ms-?teams|teams|zoom|webex\w*|ciscocollabhost|skype|slack|discord|whatsapp|signal|facetime)$/i;
const IN_CALL = /\b(?:meeting|call|huddle|besprechung)\b/i;
const MEET = /^Meet [-–]|\bgoogle meet\b|^zoom (?:meeting|webinar)\b/i;
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i;
const SHARE_BAR = /\b(?:screen|desktop|window|tab) (?:is being shared|sharing|share)\b|\bsharing (?:your |the |my |a )?(?:entire )?(?:screen|desktop|window|tab)\b|\bpresenting to\b|^you(?:['’]re| are) presenting\b/i;
const MEETERS = /^(?:ms-?teams|teams|zoom|cpthost|webex\w*|ciscocollabhost|skype|slack|discord|chrome|msedge|firefox|brave)$/i;
const RECORDER = /^(?:audacity|obs(?:32|64)?|streamlabs.*|reaper|audition|adobe audition|camtasia\w*|bandicam|soundrecorder|voicerecorder|ableton live.*|fl(?:64)?|cubase\w*|studio one|screenrec\w*|loom|sharex)$/i;
const base = (exe) => String(exe || '').replace(/\.exe$/i, '');

/**
 * @param windows [{ title, exe, front, minimized, className }] the front one first
 * @param status of play/windows.js, where there is one: { presenting, controlled, screen, talking }
 * @returns { seen, heard, taped, why }: why is the end of "While …"
 */
function company(windows = [], status = {}) {
  const { screen = [], talking = [] } = status, open = windows.filter((w) => w && !w.minimized);
  const show = open.some((w) => w.className !== undefined ? shares(w) : /^PowerPoint Slide Show\b/i.test(w.title || '')) && !open.some((w) => SHARE_BAR.test(w.title || ''));
  const shared = open.some((w) => MEETERS.test(base(w.exe)) && SHARE_BAR.test(w.title || '') && !/[|·] (?:microsoft )?(?:teams|edge)$/i.test((w.title || '').replace(/sharing toolbar/i, ''))) || !!status.controlled || screen.some((e) => MEETERS.test(e));
  const call = windows.some((w) => (CALLS.test(base(w?.exe)) && IN_CALL.test(w.title || '')) || MEET.test(w?.title || '')) || talking.some((e) => CALLS.test(e) || (BROWSER.test(e) && windows.some((w) => MEET.test(w?.title || ''))));
  const taped = talking.some((e) => RECORDER.test(e)) || RECORDER.test(base(open.find((w) => w.front)?.exe));
  const seen = show || shared || !!status.presenting;
  return { seen, heard: seen || call || taped, taped, why: shared ? 'your screen is shared' : seen ? 'a slide show is running' : call ? 'you are in a call' : taped ? 'you are recording' : '' };
}

module.exports = { company };
