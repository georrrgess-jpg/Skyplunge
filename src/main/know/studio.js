'use strict';
// Short, read-only directions. An imperative still goes through Bob's
// normal desktop controls and confirmation flow.
const names = {
  blender: 'Blender', flstudio: 'FL Studio', ableton: 'Ableton Live', lmms: 'LMMS',
  reaper: 'REAPER', bandlab: 'BandLab', cubase: 'Cubase', studioone: 'Studio One',
  reason: 'Reason', bitwig: 'Bitwig', soundtrap: 'Soundtrap',
};
const routes = {
  blender: [
    [/^(?:command|menu|operator) search$|^search$/, 'Move over the editor you want, then press F3. Check the command and mode before pressing Enter. If it’s missing, check the editor and mode first.'],
    [/^(?:edit mode|object mode|mode selector)$/, 'In the 3D Viewport, use the mode selector at the upper left. If Edit Mode is unavailable, select an editable object first. Check the mode label before changing geometry.'],
    [/^(?:modifiers?|modifier (?:stack|tab))$/, 'Select the object, then open the wrench in Properties and choose Add Modifier. Check the object name and the modifier stack before applying anything.'],
    [/^(?:frame selected|selected object|my object)$/, 'Move over the 3D Viewport and use F3, then Frame Selected. If nothing is selected, select the object by name in the Outliner first.'],
    [/^(?:uv editor|shader editor|geometry nodes|graph editor|outliner|timeline)$/, 'Use the editor type selector at the left end of an area’s header. Pick the named editor and check its header before using shortcuts.'],
    [/^(?:apply scale|apply transforms?)$/, 'Select the intended object in Object Mode. In the 3D Viewport, open Object > Apply. For Scale, check that the dimensions stayed the same and the scale reads 1 on each axis.'],
    [/^(?:output settings|output properties|render size|resolution)$/, 'Open Output Properties in the Properties editor. Under Format, check resolution and percentage together. The output folder is under Output.'],
    [/^(?:render result|render window)$/, 'Use Render > View Render. Check the Image Editor’s image selector for Render Result and the correct slot.'],
  ],
  flstudio: [
    [/^piano roll$/, 'Select the intended instrument in the Channel Rack, then use F7 if its Piano roll is hidden. Check the instrument name at the top before editing notes.'],
    [/^playlist$/, 'Use View > Playlist or F5 if hidden. Look for the timeline and track lanes. Switch to Song mode to hear the arrangement.'],
    [/^mixer$/, 'Use View > Mixer or F9 if hidden. Check the insert name and meter before changing a fader.'],
    [/^channel rack$/, 'Use View > Channel rack or F6 if hidden. Check the current pattern and channel before entering steps.'],
    [/^(?:browser|plugin picker)$/, 'Open View and choose Browser for files or use F8 for the Plugin Picker. Check which window appeared before typing a search.'],
  ],
  ableton: [
    [/^(?:arrangement(?: view)?|session(?: view)?)$/, 'Use the view selector at the upper right. Arrangement has horizontal lanes and Session has a grid of clip slots. Tab can move keyboard focus instead, depending on Navigate settings.'],
    [/^(?:export|export audio|export audio\/video|render)$/, 'Choose File > Export Audio/Video or Ctrl+Shift+R. Check the rendered track, start and length before exporting.'],
    [/^(?:browser|search)$/, 'Press Ctrl+F and check that the Browser search field has focus before typing.'],
  ],
  reaper: [
    [/^(?:actions?|actions? list|command search)$/, 'Choose Actions > Show action list. Check the section and filter by command name. Select the exact action before choosing Run.'],
    [/^(?:render|export|render dialog)$/, 'Choose File > Render. Check Source, Bounds and the output path. Confirm the resulting file and its duration before rendering again.'],
  ],
  lmms: [
    [/^(?:song editor|piano roll|mixer)$/, 'Use Ctrl+1 for Song Editor, Ctrl+3 for Piano Roll or Ctrl+5 for Mixer. Check the editor title before pressing Space.'],
  ],
  bandlab: [[/^(?:import|import audio|import midi)$/, 'In Studio, choose Add Track, then Import Audio/MIDI. Choose a file only when you’re ready to upload it.']],
  cubase: [[/^(?:mixconsole|mixer)$/, 'Use F3 if MixConsole is hidden. Check the channel name before adjusting its level.']],
  studioone: [[/^(?:command search|search)$/, 'Use Ctrl+K and type the command name. Check the exact command and its shortcut in the list.']],
};

function active(win) {
  if (!win) return '';
  const exe = (win.exe || '').replace(/\.exe$/i, '').toLowerCase();
  if (/^bitwig studio(?: \d+)?$/.test(exe)) return 'bitwig';
  const key = require('../guides').appOf({ exe, title: win.title || '' });
  return Object.hasOwn(names, key) ? key : '';
}

function directions(text, win) {
  const m = /^(?:where(?: is|’s|'s)|where (?:can|do) i find|how (?:can|do) i (?:find|open|get to)) (?:the )?(.+?)(?: in (blender|fl studio|ableton(?: live)?|lmms|reaper|bandlab|cubase|studio one))?[?.!]*$/i.exec(text.trim());
  if (!m) return '';
  const key = m[2] ? Object.keys(names).find(k => names[k].toLowerCase() === m[2].toLowerCase() || k === m[2].toLowerCase()) : active(win);
  const answer = routes[key]?.find(([re]) => re.test(m[1].toLowerCase()))?.[1];
  return answer ? names[key] + ' — ' + answer : '';
}
// Both the general project coordinator and the studio route follow-ups.
// A named draft or a job still in progress retains its usual priority.
function inEditor(text, project, input) {
  if (!project || !['music','blender'].includes(project.tool)) return false;
  if (/\b(?:you (?:made|created)|your (?:beat|model)|bob[’']s)\b/i.test(text)) return false;
  if (project.title?.length > 3 && text.toLowerCase().includes(project.title.toLowerCase())) return false;
  const front = input?.front?.(), key = active(front);
  // What is open there is the thing itself: then it goes on in its source, and not by the mouse in a file that is made anew.
  if (front && (project.files || []).some((f) => String(front.title || '').includes(String(f.path).split(/[\\/]/).pop()))) return false;
  return !!key && (key === 'blender') === (project.tool === 'blender');
}
module.exports = { active, directions, inEditor };
