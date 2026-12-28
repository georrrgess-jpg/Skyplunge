'use strict';
// A local walkthrough of the exact steps that would run. It never opens a
// window, reads the desktop, starts a job, saves the answers or calls the model.
const { createHash } = require('crypto');
const { ready, linesOf } = require('./run');
const { explain, opOf } = require('./lines');
const { guarded } = require('./checkpoint');

function prepare(skill, said, about) {
  const got = ready(skill, said, about);
  if (got.missing) throw new Error(got.wrong ? `“${got.wrong}” is not a date I know. Try “today” or “March 3”.` : `Fill in “${got.missing.label}” first.`);
  const lines = linesOf(skill, got.values);
  // Re-resolve dates and edits at launch. A rehearsal never silently runs different steps.
  const version = createHash('sha256').update(JSON.stringify([skill.id, skill.name, skill.from, lines])).digest('hex');
  return { values: got.values, lines, version };
}

const HINT = {
  open: 'Check the app name or the whole address. A checkpoint next can make sure the right window opened.',
  focus: 'Use a distinctive window title so I can tell similar windows apart.',
  file: 'Use the full file name if several files have similar names.',
  press: 'Use the words printed on the control. Add a second name with | if the label sometimes changes.',
  key: 'This shortcut goes to the active window. Add a checkpoint first if focus may move.',
  type: 'This goes wherever the cursor is. Use “Fill in” to target a field by name.',
  set: 'I look for the field by its label. Keep private sign-in steps for yourself.',
  checkpoint: 'I check for a complete window title or a unique visible label. If it is missing, the skill stops here.',
  expect: 'This checks that a screen has loaded. Use a checkpoint for a required label.',
  until: 'I wait for text to appear. Use a checkpoint when it must match exactly.',
  confirm: 'I ask for your decision here unless you disabled approvals.',
  yours: 'Be ready to take over. Enter private details in the app yourself.',
  learned: 'I learned this from a video. I look for it by the names that have worked here, and check that the screen shows it.',
  byeye: 'I need the model to find this by sight. Replace it with a named control for local playback.',
};

function rehearse({ lines, version }) {
  const steps = lines.map((line, i) => {
    const step = explain(line), op = opOf(line);
    const duplicate = i > 0 && line === lines[i - 1] && step.kind === 'do';
    const caution = step.risky && op !== 'confirm' ? 'This may change or send something. Check the destination and your approval settings.' : '';
    const hint = duplicate ? 'This repeats the previous step exactly. Remove it if it would cause a duplicate.' : caution || HINT[op] || 'Check that this belongs here before you run the skill.';
    return { ...step, duplicate, hint };
  });
  return { steps, version, strict: guarded(lines) };
}

module.exports = { prepare, rehearse };
