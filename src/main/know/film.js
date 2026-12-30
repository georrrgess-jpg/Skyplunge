'use strict';
// Cutting films and cleaning up sound in the programs for it. Versions as of the end of 2026: Resolve 21.1, Audacity 4 (and 3.7,
// which many still have), Premiere 26, After Effects 26. A key stands here only when two sources agree on it; where they do not,
// as with ripple delete in Resolve, the menu is named instead. The files that Bob's own film tool hands over are named here as well.

const SUBTITLES = /\bsub-?titles?\b|\bcaptions?\b|\bsrt\b|\btranscri\w+/i;
const VERTICAL = /\bvertical\b|\b9 ?(?::|by|x) ?16\b|\bportrait\b|\btik ?tok|\breels?\b|\bshorts\b|\baspect ratio\b|\bsquare\b/i;
const EXPORT = /\bexport|\brender|\bdeliver\b|\bh\.? ?26[45]\b|\bmp ?4\b|\b(?:save|get|make) (?:it|this|that|the (?:film|video|movie)) (?:as|to|into)\b|\bready for (?:youtube|instagram|tik ?tok)/i;
const SLOW = /\blag\w*|\bstutter\w*|\bchoppy\b|\bjerky\b|\bprox(?:y|ies)\b|\bplay(?:s|back|ing)?\b.*\b(?:slow|badly|smooth\w*)|\b(?:slow|smooth\w*)\b.*\bplay(?:s|back|ing)?\b/i;
const OFFLINE = /\boffline\b|\brelink|\bmissing (?:media|files?|clips?|footage)|\b(?:media|clips?|footage) (?:is |are )?(?:missing|not found|gone)|\bred (?:clips?|screen|frames?)\b/i;
const SPEED = /\bslow ?(?:-|down|motion|mo)|\bspeed|\bretim\w+|\bfaster\b|\bslower\b|\btime-? ?lapse|\bfreeze|\bbackwards?\b|\breverse/i;
const SHAKY = /\bstabili[sz]\w+|\bshak(?:y|ing|es)\b|\bwobbl\w+|\bsteady\b/i;
const DUCK = /\bduck\w*|\b(?:music|song)\b.*\b(?:under|below|behind|quieter|lower|softer|over|drown\w*)\b|\b(?:lower|turn down) the (?:music|song)\b/i;
const LOUD = /\bloud(?:er|ness)?\b|\blufs\b|\bnormali[sz]\w+|\btoo quiet\b|\b(?:same|even|different) (?:volume|level|loudness)s?\b/i;
const NOISE = /\bnois[ey]\w*|\bhiss\w*|\bhum\b|\bhumming\b|\bbuzz\w*|\becho\w*|\breverb\b|\bwind\b|\bbackground sounds?\b|\bfan\b|\bvoice isolation|\bisolate\b|\b(?:voice|audio|sound|dialogue)\b.*\bclean\w*|\bclean\w*.*\b(?:voice|audio|sound|dialogue|recording)\b/i;
const CUT = /\bcut\b|\bcutting\b|\bsplit|\btrim|\bblade\b|\brazor\b|\bripple|\bshorten\b|\b(?:remove|delete|take out)\b.*\b(?:part|section|bit|gaps?|seconds?|beginning|start|end|clips?|scene)\b/i;
const TRANSITION = /\btransitions?\b|\b(?:cross|dip)[- ]?(?:fade|dissolve)s?\b|\bdissolve|\bfade (?:in|out|to|from)\b|\bcross ?fade/i;
const TITLE = /\btitles?\b|\btext\b|\blower thirds?\b|\bcredits\b|\bheadline\b/i;
const COLOUR = /\bcolou?r|\bgrad(?:e|ing)\b|\bwhite balance|\bexposure\b|\b(?:too|so) (?:dark|bright|blue|orange|yellow|flat)\b|\bcontrast\b|\bcinematic\b|\bsaturat\w+/i;
const GREEN = /\bgreen ?screen|\bblue ?screen|\bchroma|\bkey(?:er|ing)\b|\bkey (?:out|it out)\b/i;
const IMPORT = /\bimport|\b(?:add|bring in|load|put in)\b.*\b(?:clips?|videos?|footage|media|files?|music|photos?)\b/i;
const NEW_FILM = 'Before you cut in here, make a copy of the timeline (sequence, project) and work on that.';

const programs = [
  {
    key: 'resolve', exe: ['resolve'], said: /\bda ?vinci resolve\b|\b(?:in|into|inside|open|start|launch|using) (?:da ?vinci|resolve)\b|\b(?:export|send|move|bring|import|take)\b.* (?:to|into|for) resolve$|\bresolve(?:[’']s)? (?:timeline|project|studio|free|page|script)s?\b/i, ideas: ['Add a cross dissolve', 'Even out the loudness', 'Export for YouTube'],
    guide: 'DaVinci Resolve. Pages: shift+2 Media, 3 Cut, 4 Edit, 5 Fusion, 6 Color, 7 Fairlight (sound), 8 Deliver. Click the timeline first, or keys go elsewhere. space plays, left and right one frame, i and o mark in and out, shift+z shows the whole timeline, n snapping, ctrl+s saves, ctrl+z takes back. The Inspector is top right. A watermark or a dialog about Studio: that effect costs money. ctrl+alt+k lists all keys.',
    more: [
      [IMPORT, 'ctrl+i imports into the Media Pool. If it asks to change the frame rate to that of the clip, press Change while the timeline is empty. Then drag the clips to the timeline.'],
      [/\b(?:studio|free version|pro version|watermark|upgrade|paid)\b/i, 'Only in Studio (paid once): Voice Isolation, Magic Mask, subtitles from audio, Smart Reframe, noise reduction for pictures, SuperScale, scripts from 21.1 on. Buying: always confirm.'],
      [/\b(?:cut|edit|make|shorten|assemble|rearrange)\b.*\b(?:film|video|timeline|movie|whole|everything)\b/i, NEW_FILM.replace('timeline (sequence, project)', 'timeline (right-click it in the pool, Duplicate Timeline)')],
    ],
    jobs: [
      [/\b(?:export|save|send|give)\b.*\b(?:timeline|project|xml|edl)s?\b.*\b(?:xml|fcp\w*|edl|otio|premiere|another program|archive)\b|\barchive\b/i, 'Hand on the timeline: File, Export, Timeline, type FCPXML (Premiere wants FCP 7 XML), name, Save. It holds no pictures, only where they are. A whole project: Project Manager (shift+1), right-click it, Export Project Archive takes the media along.'],
      [/\b(?:import|open|load|bring in)\b.*\b(?:timeline|fcp ?xml|xml|otio|edl|your (?:cut|edit))s?\b|\bfcpxml\b|\botio\b/i, 'Import a timeline: File, Import, Timeline, the .fcpxml that Bob made (else .otio, .edl). Keep “Automatically import source clips into media pool” ticked, press OK. Subtitles come apart from it, as .srt.'],
      [/\bscripts?\b(?! (?:for|of) (?:the|my|a) (?:video|film))|\bpython\b|\blua\b|\bmacros?\b/i, 'Script: Workspace, Scripts, “Bob - NAME” (Bob’s are in Lua). A new one may be listed only after a restart of Resolve. Python in there needs Studio since 21.1; if a script does nothing or is refused, import the .fcpxml instead: File, Import, Timeline.'],
      [SUBTITLES, 'Subtitles: ctrl+i the .srt, drag it from the Media Pool onto the timeline; look: Inspector, Track. From speech only in Studio: Timeline, AI Tools, Create Subtitles from Audio. Into the picture: Deliver, Video, tick Export Subtitle, Format: Burn into video.'],
      [VERTICAL, 'Vertical: right-click the timeline in the Media Pool, Duplicate Timeline; on the copy Timelines, Timeline Settings: untick Use Project Settings, tick Use vertical resolution. Then per clip Inspector, Zoom until it fills, Position X to the face.'],
      [OFFLINE, 'Media offline: the files were moved or renamed. Select the red clips in the Media Pool, right-click, Relink Selected Clips, choose the folder they are in now. No new import is needed.'],
      [SLOW, 'Smooth playback: menu Playback, Timeline Proxy Resolution, Half or Quarter; Render Cache, Smart. Still slow: right-click the clips in the Media Pool, Generate Proxy Media, then Playback, Proxy Handling, Prefer Proxies. The export is not affected.'],
      [EXPORT, 'Export: shift+8, choose the YouTube or H.264 Master preset, name and folder, untick uploading, press Add to Render Queue, press Render All. Frame rate as the timeline. It asks before it replaces a file: confirm. Uploading straight from here: confirm.'],
      [DUCK, 'Music under voice: put them on tracks of their own; Fairlight (shift+7), on the music track Track FX, Ducker, its source is the voice track. By hand: about 12 to 18 dB below the voice.'],
      [LOUD, 'Loudness: select the clips, right-click, Normalize Audio Levels, a loudness mode such as ITU-R BS.1770-4, target -14 LUFS (podcast -16), true peak -1. Not Sample Peak: that only looks at the highest point. The meter’s target is in Project Settings, Fairlight.'],
      [NOISE, 'Noise in a voice: Voice Isolation in the Inspector, Audio, is Studio only. Free: Fairlight FX Noise Reduction and De-Hummer from the Effects list onto the clip, and an EQ with a high-pass at 80 to 100 Hz. Listen after each.'],
      [/\beq\b|\bequali[sz]er\b|\bcompress(?:or|ion)\b|\bdynamics\b|\bmuffled\b|\blimiter\b|\bsibilan\w+|\bde-?ess/i, 'Voice: Fairlight (shift+7), double-click EQ in the track’s strip: high-pass at 80, a little less at 300 Hz, a little more at 3 kHz; double-click Dynamics: compressor 3:1 with 3 to 6 dB of reduction. A limiter at -1 dB on the bus.'],
      [SHAKY, 'Stabilise: select the clip, Inspector, Video, Stabilization, mode Perspective (Similarity or Translation when it looks like rubber), press Stabilize. It zooms in a little; it is best done before a change of speed.'],
      [SPEED, 'Speed: ctrl+r shows Retime Controls on the clip; its arrow has percentages, Freeze Frame and Reverse. Smooth slow motion: Inspector, Retime and Scaling, Retime Process: Optical Flow. Below 50 % only what was filmed at 50 fps or more looks good.'],
      [GREEN, 'Green screen: the background on V1, the clip on V2; Effects, Open FX, 3D Keyer onto the clip, in the Inspector choose the picker and stroke over the green, then Despill. In Fusion: shift+space, Delta Keyer, between MediaIn and MediaOut.'],
      [/\bfusion\b|\bmerge node|\btext ?\+|\btext plus\b|\banimat\w+/i, 'Fusion: shift+space adds a node by name. One picture over another needs a Merge: yellow input the background, green the foreground; the last node goes to MediaOut. Text+ is easier from Effects, Titles on Edit; the diamond beside a value sets a keyframe.'],
      [/\btrack(?:er|ing)?\b.*\b(?:face|window|object|person|car|it|him|her|motion)\b|\b(?:follow|track) (?:the|his|her|my) (?:face|car|person)\b|\bpower windows?\b|\bvignette\b|\b(?:only|just) (?:the|his|her|my) (?:face|sky|person|eyes)\b/i, 'One part of the picture: Color (shift+6), new node with alt+s, Window palette, a circle around it, Softness up; then the Tracker palette, track forward. The change is made in that node.'],
      [/\bqualifier\b|\bskin\b|\b(?:change|make) the colou?r of\b|\b(?:only|just) (?:the )?(?:blue|green|red|yellow|orange|sky)\b/i, 'One colour only: Color (shift+6), new node with alt+s, Qualifier palette, stroke over the colour with the picker, Highlight (the wand above the picture) shows what is chosen; raise Denoise and Blur Radius, then change Hue or Saturation in that node.'],
      [/\bluts?\b|\blog\b|\bs-?log\b|\bd-?log\b|\bv-?log\b|\bcube file/i, 'LUT: Color (shift+6), LUTs panel, right-click one, Apply LUT to Current Node; own .cube files: Project Settings, Color Management, Open LUT Folder, then Update Lists. Correct the exposure in a node before it. Too strong: Key palette, Key Output Gain below 1.'],
      [/\bmatch\b|\b(?:look|colou?rs?) (?:the )?(?:same|alike)\b|\bfit together\b/i, 'Match shots: Color (shift+6), select the clip to be changed, right-click the thumbnail of the good one, Shot Match to This Clip. Then correct by eye with the scopes (Parade).'],
      [COLOUR, 'Colour: Color (shift+6). Balance first: Lift dark parts, Gamma the middle, Gain bright ones, until the scopes (Parade) run from just above 0 to just below 1023, the three colours level. The look in a new node (alt+s); ctrl+d switches a node off to compare.'],
      [TITLE, 'Title: Edit (shift+4), Effects, Titles, drag Text or Text+ above the picture, write it in the Inspector. Keep it inside the safe area and on for three seconds at least; Lower Third is in the same list.'],
      [TRANSITION, 'Transition: select the cut, ctrl+t adds a cross dissolve. It needs spare material on both sides of the cut: trim both clips by half a second if nothing comes. Drag its edge to change the length. Fades: the white handles in the upper corners of the clip.'],
      [CUT, 'Cut: ctrl+b splits at the playhead. Select the piece: menu Edit, Ripple Delete closes the gap, Delete Selected leaves it. Trim, Ripple, Start to Playhead (End to Playhead) does both at once. Dragging an edge ripples in trim mode (t); a goes back.'],
      [/\b(?:studio|free version|pro version|watermark|upgrade|paid)\b/i, 'Only in Studio (paid once): Voice Isolation, Magic Mask, subtitles from audio, Smart Reframe, noise reduction for pictures, Speed Warp, SuperScale, more than UHD at 60 fps, scripts in Python from 21.1 on. Buying: always confirm.'],
    ],
  },
  {
    key: 'audacity', exe: ['audacity'], said: /(?<!\b(?:the|sheer|such) )\baudacity\b(?! (?:of|to)\b)|\bthe audacity (?:project|window|file)\b/i, ideas: ['Remove the noise', 'Shorten the silences', 'Export as MP3'],
    guide: 'Audacity. First select, then the effect: ctrl+a takes everything, a drag over the wave a part, shift+click up to there. space plays and stops, ctrl+z takes back, ctrl+f shows all, ctrl+e the selection, ctrl+r repeats the last effect, ctrl+t keeps only the selection, ctrl+i splits, ctrl+b sets a label. Effects are greyed out while it plays or is paused: stop first. ctrl+s saves only the project; others need an export: ctrl+shift+e.',
    more: [
      [/\b(?:make|clean|improve|better|fix|polish|edit|master|professional)\b.*\b(?:podcast|voice|recording|sound|audio|interview|episode|it)\b|\bpodcast\b/i, 'Order for a voice: cut, Noise Reduction, High-Pass Filter 80 Hz, a little EQ, Compressor, Loudness Normalization -16 LUFS (YouTube -14), Limiter -1 dB, export. Keep the original file.'],
      [/\baudacity (?:4|four|3|three)\b|\bversion\b|\baup[34]?\b|\bmacros?\b|\bold project/i, 'Audacity 4 (September 2026) keeps projects as .aup4 and turns a .aup3 into a copy that 3 cannot open. 4.0 has no macros, time tracks or mixer yet.'],
      [/\brealtime\b|\breal[- ]time\b|\bnon-?destructive|\bmaster (?:effects?|track)\b|\bundo later\b/i, 'e opens the effects panel: Add effect there works while it plays and changes no wave; at the bottom are those for the whole mix.'],
    ],
    jobs: [
      [/^(?!.*\b(?:insert|add|generate)\b).*\b(?:pauses?|silences?|gaps?|dead air)\b/i, 'Pauses: select, Effect, Special, Truncate Silence: threshold about -35 dB (closer to the noise if words get cut), duration 0.7 s, truncate to 0.4 s. With several speakers on tracks, all together, not independently, or they drift apart.'],
      [NOISE, 'Noise, in two steps: select one or two seconds of noise alone, Effect, Noise Removal and Repair, Noise Reduction, press Get Noise Profile. Then ctrl+a, the same effect again, 6 to 12 dB, OK. A hum: Notch Filter at 50 Hz (America 60). Echo it cannot take out.'],
      [/\bclicks?\b|\bpops?\b|\bcrackl\w+|\bplosives?\b|\bbreath\w*/i, 'Clicks: zoom in with ctrl+e, select under 128 samples, Effect, Noise Removal and Repair, Repair; many of them: Click Removal. Pops of p and b: select them, High-Pass Filter at 100 Hz. Breaths: select, Amplify -10 dB, not silence.'],
      [LOUD, 'Loudness: ctrl+a, Effect, Volume and Compression, Loudness Normalization, perceived loudness -16 LUFS for a podcast, -14 for YouTube and Spotify. Then Limiter -1 dB. Normalize alone only looks at the highest peak.'],
      [/\bcompress(?:or|ion)\b|\blimiter\b|\beven out\b|\b(?:whispers?|shouts?|quiet and loud|loud and quiet)\b/i, 'Even level: Effect, Volume and Compression, Compressor: ratio 3:1, threshold so that 3 to 6 dB are taken away, attack 5 to 10 ms, release about 100 ms. After it Loudness Normalization, then Limiter -1 dB.'],
      [/\beq\b|\bequali[sz]er\b|\bbass\b|\btreble\b|\bmuffled\b|\btinny\b|\bboomy\b|\bclearer\b|\bfilter curve\b/i, 'EQ: Effect, EQ and Filters, Filter Curve EQ: nothing below 80 Hz, 2 to 3 dB less at 250 to 400 Hz against boom, 2 to 3 dB more at 3 to 5 kHz for clearness. Less is more; preview it.'],
      [DUCK, 'Music under voice: the music track directly above the voice track, select the music, Effect, Volume and Compression, Auto Duck, about -14 dB. In 4 it asks which track leads. Then Fade Out over its last seconds.'],
      [/\bfad(?:e|es|ing)\b|\bcross ?fade/i, 'Fade: select the first or last seconds, Effect, Fading, Fade In or Fade Out (Studio Fade Out sounds softer). Two pieces: Crossfade Clips where they meet.'],
      [/\blabels?\b|\bchapters?\b|\b(?:into|as) (?:separate|several|single|different|\w+) (?:files|songs|tracks|parts)\b|\bsplit .*\b(?:songs|tracks|files|parts)\b/i, 'Into several files: at each beginning ctrl+b, type the name, enter. Then export: in 4 ctrl+shift+e, type Labeled regions as separate audio files; in 3 File, Export Audio, Multiple Files, by labels. The label becomes the file name. Existing files: confirm.'],
      [/\bexport|\bmp ?3\b|\bwav\b|\bflac\b|\bm4a\b|\bconvert\b|\bsave (?:it |this )?as\b/i, 'Export: ctrl+shift+e, name, folder and format; MP3 192 kbps for music, 128 mono is enough for a voice, WAV for further work. Also only the selection, in the same window. An existing file is replaced: confirm. ctrl+s would only save the project.'],
      [/\b(?:speed|faster|slower|tempo|pitch|higher|deeper)\b/i, 'Speed: Effect, Pitch and Tempo, Change Tempo keeps the voice as high as it was, Change Pitch only the height, Change Speed and Pitch both.'],
      [/\brecord\b|\brecording (?:a|my|the|nothing|does)|\bmicrophone\b|\bmic\b/i, 'Record: choose the microphone under Audio Setup, r starts, space stops. Peaks between -12 and -6 dB; red at 0 cannot be repaired. Leave five seconds of silence at the start, the noise reduction needs them.'],
      [/\bimport|\b(?:add|open|load|join|append|put)\b.*\b(?:file|music|track|recording|intro|jingle|song)s?\b/i, 'Another file in it: ctrl+shift+i, it comes on a track of its own. One after the other: drag the clip by its upper edge to the end of the first. Same track: ctrl+x, click there, ctrl+v.'],
      [/\bcut\b|\bcutting\b|\bsplit|\btrim|\b(?:remove|delete|take out)\b.*\b(?:part|section|bit|seconds?|beginning|start|end|word|ums?|sentence|cough)s?\b/i, 'Cut out: select it, listen with space, press delete. Whether the rest moves up: in 3 it does; 4 leaves a gap where it is set so, then shift+delete closes it on this track, ctrl+delete on all. z puts the edges where nothing clicks. ctrl+i only splits.'],
      [/\baudacity (?:4|four|3|three)\b|\bversion\b|\baup[34]?\b|\bmacros?\b|\bold project/i, 'Audacity 4 (September 2026) keeps projects as .aup4 and turns a .aup3 into a copy that 3 cannot open. Some of 3 is missing in 4.0, such as macros, time tracks and the mixer. Both can be on one PC.'],
    ],
  },
  {
    key: 'premiere', exe: ['adobe premiere pro', 'adobe premiere', 'adobe premiere pro (beta)', 'adobe premiere (beta)'], said: /\b(?:adobe )?premiere pro\b|\badobe premiere\b|\b(?:in|into|with|open|start|launch|use|using) premiere\b|\bpremiere (?:sequence|timeline|project)\b/i, ideas: ['Add captions', 'Make it vertical', 'Export for YouTube'],
    guide: 'Premiere Pro. Click the timeline first, keys go to the panel with the blue frame; none while a text is being typed. v select, c razor, space plays, i and o mark, ctrl+k cuts at the playhead, q and w cut away what is left or right of it and close the gap, shift+delete is ripple delete, ctrl+d puts a video transition on the cut, ctrl+shift+d one for sound, ctrl+r speed, g audio gain, ctrl+i import, ctrl+m export, ctrl+s save, ctrl+z back. ctrl+alt+k lists all keys.',
    more: [
      [/\b(?:cut|edit|make|shorten|assemble|rearrange)\b.*\b(?:film|video|sequence|movie|whole|everything)\b/i, NEW_FILM.replace('timeline (sequence, project)', 'sequence (right-click it in the Project panel, Duplicate)')],
      [/\b(?:generat\w+|extend|firefly|credits|stock)\b/i, 'Generative Extend and Adobe Stock use up credits or cost money: confirm.'],
    ],
    jobs: [
      [/\b(?:import|open|load)\b.*\b(?:xml|timeline|edl|your (?:cut|edit))s?\b|\bfcp ?xml\b/i, 'Import a timeline: ctrl+i, the .xml that Bob made; it becomes a sequence in a bin of its own. A .fcpxml Premiere cannot read. If it asks where media is: Locate, one file, the others follow.'],
      [/\bfiller|\bums?\b|\bpauses?\b|\bsilences?\b|\bby text\b|\btranscript\b/i, 'Pauses and ums: Window, Text, Transcript tab, Transcribe; the funnel there finds pauses and filler words, select them, delete; it cuts the sequence too. Do it before there are captions.'],
      [SUBTITLES, 'Captions: Window, Text, Transcribe, then Captions tab, Create captions from transcript; their look is under Properties. An .srt comes in with ctrl+i, then drag it onto the sequence. When exporting: Captions, Burn Captions Into Video, or a file beside it.'],
      [VERTICAL, 'Vertical: select the sequence, menu Sequence, Auto Reframe Sequence, Vertical 9:16, press Create; it makes a new one. Look at every cut and correct with Position in the effects of the clip.'],
      [OFFLINE, 'Media offline: right-click the clip in the Project panel, Link Media, press Locate, choose the file where it is now. The others of that folder follow.'],
      [SLOW, 'Smooth playback: the box with Full under the picture, 1/2 or 1/4. enter renders the timeline. Large files: right-click the clips in the Project panel, Proxy, Create Proxies; Toggle Proxies under the picture.'],
      [EXPORT, 'Export: ctrl+m, preset Match Source - Adaptive High Bitrate or a YouTube one, H.264, file name and Location, press Export. Leave the switches for YouTube and other sites off; uploading: confirm. A file with that name: confirm.'],
      [DUCK, 'Music under voice: Window, Essential Sound; select the voice, press Dialogue; select the music, press Music, tick Ducking, press Generate Keyframes. Changed the cut? Generate again.'],
      [LOUD, 'Loudness: Window, Essential Sound, select the voice clips, press Dialogue, Loudness, Auto-Match. For the whole: the export has Effects, Loudness Normalization. g sets the gain of single clips.'],
      [NOISE, 'Noise: Window, Essential Sound, select the voice, press Dialogue, Enhance under Enhance Speech, Mix Amount about 70 %. More by hand under Repair: Reduce Noise, DeHum, Reduce Reverb.'],
      [SHAKY, 'Stabilise: Effects, Warp Stabilizer onto the clip. It works in the background, wait for it. If it wobbles: Method: Position, Scale, Rotation. With changed speed: right-click, Nest first.'],
      [SPEED, 'Speed: select the clip, ctrl+r, a percentage, tick Ripple Edit so that the rest moves. Smooth slow motion: Time Interpolation: Optical Flow. A still: right-click, Add Frame Hold.'],
      [GREEN, 'Green screen: the clip on V2, Effects, Ultra Key onto it, in Effect Controls take the picker of Key Color and click the green; look at it with Output: Alpha Channel, then Matte Cleanup.'],
      [COLOUR, 'Colour: Window, Lumetri Color; Basic Correction, press Auto, then exposure, contrast and white balance by the scopes (Window, Lumetri Scopes). For all clips: an adjustment layer above them. A look: Creative, Look, Intensity below 60.'],
      [TITLE, 'Title: the Type tool (T in the tools), click into the picture and write; v when done. Font, size, alignment and shadow are under Properties. Templates: Window, Graphics Templates; some are from Stock and paid: confirm.'],
      [TRANSITION, 'Transition: v, click the cut, ctrl+d (sound ctrl+shift+d). It needs spare material on both sides, else frames are repeated. Its length: double-click it.'],
      [CUT, 'Cut: ctrl+k at the playhead, all tracks ctrl+shift+k. Take a piece out: select it, shift+delete closes the gap, delete leaves it. q and w do nothing when no track is targeted: click V1 and A1 at the left.'],
    ],
  },
  {
    key: 'aftereffects', exe: ['afterfx', 'afterfx (beta)'], said: /\b(?:adobe|in|into|with|open|start|launch|use|using) after ?effects\b|\baftereffects\b|\bafter effects (?:project|composition|comp|template)\b/i, ideas: ['Animate this text', 'Ease the keyframes', 'Render this'],
    guide: 'After Effects. Everything is a layer in a composition, the upper one covers. Select the layer, then p position, s scale, r rotation, t opacity, a anchor point, u all with keyframes; the stopwatch beside a value starts keyframes. space previews, ctrl+n new composition, ctrl+y solid, ctrl+t text, ctrl+d duplicates, f9 eases keyframes, alt+[ and alt+] trim the layer at the playhead, ctrl+shift+d splits it, ctrl+shift+c pre-composes. For short pieces, not whole films.',
    more: [
      [/\btemplate|\bstock\b|\bplug-?ins?\b/i, 'Templates have their texts in compositions called Edit or Placeholder: double-click until the text layer is there. Plugins and Stock may cost money: confirm.'],
    ],
    jobs: [
      [EXPORT, 'Render: Composition, Add to Render Queue, click the text beside Output Module for the format (H.264 for sharing), beside Output To for the place, press Render. An existing file: confirm. With transparency: QuickTime, channels RGB + Alpha.'],
      [/\btrack(?:ing|er)?\b|\bfollow/i, 'Follow something: double-click the layer, Window, Tracker, Track Motion, the box on a spot with contrast, press the arrow to the right, Edit Target: a null object, Apply. Then tie the text to that null with Parent.'],
      [GREEN, 'Green screen: Effect, Keying, Keylight, the picker of Screen Colour on the green; View: Screen Matte: raise Clip Black, lower Clip White until it is black and white. Draw a rough mask first.'],
      [/\banimat\w+|\bmove\b|\bmotion\b|\bfly|\bkeyframes?\b|\bbounc\w+|\bease\b|\bpop(?: in)?\b/i, 'Animate: at the start p (or s, t), click the stopwatch, go on 15 to 20 frames, change the value; select the keyframes, f9. Text by letters: the layer’s Animate, or Effects & Presets, Text. Motion blur on, 10 to 20 frames a move.'],
      [/\badjustment\b|\ball layers\b|\bglow\b|\bblur\b|\bcolou?r/i, 'For all layers below: ctrl+alt+y, an adjustment layer, and the effect on that one. Effects & Presets has a search box; the values are in Effect Controls.'],
      [/\b(?:size|length|longer|shorter|duration|vertical|fps|frame rate|resolution)\b/i, 'Size, length, frame rate: Composition, Composition Settings. A longer composition does not lengthen its layers: drag their ends too.'],
      [/\bmask|\breveal\b|\bmatte\b|\bcut out\b/i, 'Show only a part: select the layer, draw with the rectangle or pen: a mask. With the shape of another layer: its Track Matte column, choose that layer.'],
    ],
  },
  {
    key: 'capcut', exe: ['capcut'], page: /[-–|] CapCut$|^CapCut(?:$| [-–|])/i, said: /\bcap ?cut\b/i, ideas: ['Add auto captions', 'Cut out the pauses', 'Make it vertical'],
    guide: 'CapCut. Media, Audio, Text, Stickers, Effects, Transitions and Captions are at the top left; what belongs to the selected clip is at the right. On the PC: ctrl+i imports, drag the clip to the timeline, space plays, ctrl+b splits at the playhead, q and w delete what is left or right of it, delete removes, ctrl+z back. It saves by itself. What is marked Pro costs money, and then the export asks for it: confirm, or take another.',
    more: [
      [/\bpro\b|\bpaid\b|\bpay\b|\bsubscri\w+|\bfree\b/i, 'Before exporting, look for the word Pro on effects, captions and templates that are used: one of them is enough to ask for a subscription. Replace it; subscribing: always confirm.'],
    ],
    jobs: [
      [SUBTITLES, 'Captions: Captions (in older ones under Text), Auto captions, the language spoken, press Generate; correct words in the list at the right, the look applies to all. May need Pro. Own .srt: Captions, Add captions, import. As a file: export, tick Captions, SRT.'],
      [VERTICAL, 'Vertical: Ratio under the picture, 9:16. Then enlarge the clip until it fills, or Video, Canvas, Blur. Keep text away from the top and the lowest fifth, there the app has its buttons.'],
      [EXPORT, 'Export: the button at the top right; name, folder, 1080p, H.264, mp4, the frame rate of the clips. Then it offers to share: close that, publishing needs a confirm.'],
      [NOISE, 'Noise: select the clip, Audio at the right, tick Reduce noise; listen, too much sounds like water. Enhance voice is Pro.'],
      [LOUD, 'Loudness: select all clips with a voice, Audio at the right, tick Normalize loudness (may be Pro; else Volume by ear, clip by clip). Music about 15 to 20 dB below it with Volume.'],
      [SPEED, 'Speed: select the clip, Speed at the right, Normal for one value, Curve for a ramp. Smooth slow motion below 1x is offered there.'],
      [GREEN, 'Green screen: the clip on the upper track, Video, Cutout (Remove BG), Chroma key, picker on the green, then Intensity and Shadow.'],
      [new RegExp(`${DUCK.source}|\\b(?:music|song|sound effects?|voice-?over)\\b`, 'i'), 'Music: Audio at the top (its own songs may be Pro or not allowed outside TikTok), or ctrl+i for a file; drag it under the clip, cut it at the end of the film, Volume at the right about -18 dB under a voice, Fade out 2 s.'],
      [/\btemplate/i, 'Template: they are on the start page; choose one that is not Pro, press Use template, replace each clip. It decides the length of every shot.'],
      [TRANSITION, 'Transition: Transitions at the top, drag it onto the cut; Apply to all is at the right. Without spare material at the cut it will not stay.'],
      [TITLE, 'Title: Text at the top, Add text, drag it above the clip, write it at the right. An animation for it is under Animation there. What has the word Pro on it: take another.'],
    ],
  },
  {
    key: 'clipchamp', exe: ['clipchamp'], page: /[-–|] (?:Microsoft )?Clipchamp$|^(?:Microsoft )?Clipchamp(?:$| [-–|])/i, title: /^(?:Microsoft )?Clipchamp$|[-–|] (?:Microsoft )?Clipchamp$/i, said: /\bclip ?champ\b/i, ideas: ['Add captions', 'Trim this clip', 'Export in 1080p'],
    guide: 'Clipchamp. Import media at the left, drag it to the timeline. space plays, s splits at the playhead, delete removes the selected piece; the gap goes with the bin that shows when the mouse is over it (Delete this gap). What belongs to the selected clip is at the right: Captions, Audio, Fade, Filters, Speed. It saves by itself. Export at the top right: up to 1080p is free; 4K and what has a diamond need a subscription: confirm.',
    more: [
      [/\bwork (?:account|or school)|\bsharepoint\b|\bonedrive\b/i, 'With a work account the project and the export are in OneDrive; sharing the link lets others see it: confirm.'],
    ],
    jobs: [
      [SUBTITLES, 'Captions: Captions at the right, Transcribe media, the language, press Transcribe. Then correct the transcript there, and Download captions gives the .srt. The sound is sent to Microsoft for it: say so when it is private.'],
      [/\bpauses?\b|\bsilences?\b|\bfiller/i, 'Pauses: select the clip, Auto cut under the AI symbol, if it is there; it finds those over about 3 s, delete them all or one by one. Shorter ones: s before and after, delete.'],
      [VERTICAL, 'Vertical: the size button above the picture, 9:16. Then select the clip, Crop to fill, and drag it so that the face is in the middle.'],
      [NOISE, 'Noise: right-click the clip, Audio, Detach audio, select that, Audio at the right, Noise suppression. Listen before the export.'],
      [EXPORT, 'Export: the button at the top right, 1080p (720p for mail). It lands in Downloads. YouTube, TikTok and others are offered there: uploading needs a confirm.'],
    ],
  },
  {
    key: 'descript', exe: ['descript'], page: /[-–|] Descript$|^Descript(?:$| [-–|])/i, said: /\bdescript\b/i, ideas: ['Remove filler words', 'Shorten the pauses', 'Turn on Studio Sound'],
    guide: 'Descript. The text is the film: delete words in the script and the picture and sound go with them. Work in a copy (duplicate the composition) before large cuts. A wrong word in the transcript: select it, alt+c, correct it; plain typing there would change the film. ctrl+z back. AI tools use up credits of the plan. Everything is stored online. Export is at the top right.',
    more: [
      [/\b(?:regenerat\w+|overdub|ai voice|voice clone|clone|avatar|say something else)\b/i, 'A made voice only for the user’s own one, or with that person’s consent: confirm. It uses credits.'],
    ],
    jobs: [
      [/\bfiller|\bums?\b|\buhs?\b/i, 'Filler words: AI Tools at the right, Remove filler words, look through the list, then delete all; a few may stay, or the talk sounds chopped. It leaves out by itself what cannot be cut cleanly.'],
      [/\bpauses?\b|\bsilences?\b|\bgaps?\b/i, 'Pauses: AI Tools at the right, Shorten word gaps; for example longer than 1 s down to 0.5 s, press Shorten all. A single one: right-click in the script, Edit word gap.'],
      [new RegExp(`${NOISE.source}|\\bstudio sound\\b`, 'i'), 'Studio Sound: select the track or clip, turn it on in the panel at the right, about 60 to 80 %; at 100 the voice sounds made. It uses credits.'],
      [new RegExp(`${EXPORT.source}|\\bmp ?3\\b|\\bpublish\\b|\\bsrt\\b|\\bsubtitles?\\b`, 'i'), 'Export at the top right, Destination: Local export, then video (mp4), audio (mp3, wav, m4a) or subtitles. The free plan goes to 720p. A web link shows it to others: confirm.'],
    ],
  },
];

module.exports = { programs };
