'use strict';
// Programs that music is made with, for the times when Bob works in their windows. Making music without a window is ../craft/tools/music.js.
// Every key and menu here was found in the maker's manual or help pages, or in the program's source: a wrong key in a music
// program changes the song without a word, so what could not be confirmed is left out, and the menu is named instead.

// What musicians ask for, in their many words. The same in every program.
const ASKS = {
  record: /\brecord(?:ing|s)?\b(?! (?:label|player|box|store|deal))|\bsing (?:in|something|over)\b/i,
  quantise: /\bquanti[sz]|\b(?:on|to) the (?:beat|grid)\b|\btight(?:en|er)\b|\bout of time\b|\btiming\b|\bsnap (?:the |my |all )?notes\b/i,
  sidechain: /\bside[- ]?chain|\bduck(?:s|ing|ed)?\b|\bpump(?:s|ing|ed)?\b|\bmake room for the kick\b/i,
  shape: /\beq\b|\bequali[sz]|\bcompress(?:or|ion|ing)?\b(?!.*\b(?:files?|folder|zip)\b)|\bmuddy\b|\bharsh\b|\bvocal (?:chain|mix)|\bmix (?:the |my |these )?vocals?\b/i,
  tempo: /\btempo\b|\bbpm\b|\bbeats per minute\b|\b(?:song|track|beat|project|it|this) (?:\w+ )?(?:faster|slower)\b|\bspeed (?:up|of)\b/i,
  click: /\bmetronome\b|\bclick (?:track|sound)\b|\bcount(?:ing)?[- ]?in\b|\bcountdown\b/i,
  bring: /\bimport|\b(?:load|bring|drag|drop|insert|put|open|get|add)\b.*(?:\bmidi\b|\bwavs?\b|\bmp3\b|\baudio\b|\bsamples?\b|\.(?:midi?|wav|mp3|flac|ogg)\b)/i,
  out: /\bexport|\brender|\bbounce\b|\bmix ?down\b|\b(?:save|turn|download|make|get)\b.*(?:\bwav\b|\bmp3\b|\bflac\b|\baudio file\b)/i,
  stems: /\bstems?\b|\b(?:each|every|all|separate|individual|single) (?:the )?(?:tracks?|channels?) (?:as|to|into|in|on|separately|alone)\b|\bseparate files\b/i,
  split: /\b(?:extract|split|separate|isolate|remove|pull|take)\b.*\b(?:vocals?|voice|singing|drums|stems)\b.*\b(?:from|out|of|song|track|sample|clip|into)\b|\bacapella\b|\ba cappella\b/i,
  loop: /\bloop(?:s|ed|ing)?\b/i,
  transpose: /\btranspos|\boctaves?\b|\bsemi-?tones?\b|\bhalf steps?\b|\b(?:change|different|another|new|to the) (?:the )?key\b|\bkey of\b|\bnotes? (?:higher|lower|up|down)\b/i,
  automate: /\bautomat(?:e|ion|ing)\b|\bfade[- ]?(?:in|out)?\b|\bfilter sweep|\bover time\b|\bslowly (?:louder|quieter|opens?|closes?)\b/i,
  tune: /\bauto-?tune|\bpitch[- ]?correct|\btun(?:e|ing) (?:my |the |his |her |these |this )?(?:voice|vocals?|singing)\b|\b(?:vocals?|voice|singing)\b.*\b(?:out of tune|off[- ]key)\b/i,
  plugin: /\bvst\d?s?\b|\bplug-?ins?\b/i,
  track: /\b(?:add|new|insert|create|make|another)\b.*\b(?:tracks?|channels?|instruments?)\b/i,
  cut: /\b(?:split|cut|slice|chop)\b/i,
  double: /\bduplicat|\bcopy\b|\brepeat (?:it|this|the|that)\b/i,
};
const A = ASKS;

// Ableton writes the version and the edition into the name of the program: "Ableton Live 12 Suite.exe".
const LIVE = [9, 10, 11, 12, 13].flatMap((n) => ['suite', 'standard', 'intro', 'lite', 'trial', 'beta'].map((e) => `ableton live ${n} ${e}`));
const CUBASE = ['', 10, 11, 12, 13, 14, 15, 16].flatMap((n) => (n ? [`cubase${n}`, `cubase ${n}`] : ['cubase']));

/** A site's own pages: its name at the end after a dash, or at the beginning. "BandLab alternatives" is about something else. */
const site = (name) => new RegExp(`(?:^|[-–—|•] )${name}(?: Studio)?$|^(?:\\(\\d+\\+?\\) )?${name}(?: Studio)? [-–—|•] `, 'i');

const programs = [
  {
    key: 'flstudio', exe: ['fl64', 'fl', 'fl64 (scaled)', 'fl (scaled)'], title: /(?:^| [-–] )FL Studio(?: [\w.]+){0,2}$/i, said: /\bf\.? ?l\.? ?studio\b|\bfruity ?loops\b/i, ideas: ['Quantize these notes', 'Export this as WAV', 'Turn on the metronome'],
    guide: 'FL Studio. Windows by key: f5 Playlist, f6 Channel Rack, f7 Piano roll, f9 Mixer, f8 Plugin Picker, alt+f8 Browser. space plays and stops, r arms recording, l switches between the pattern and the whole song. Notes belong to a pattern; nothing is in the song before that pattern stands in the Playlist. Left-click puts in a step, note or clip, right-click removes it. Most of it is drawn, not named: look at the picture before a click, and after it.',
    more: [
      [/\b(?:mixer|piano roll|channel rack|playlist|pattern)\b/i, 'Check which panel is visible before toggling it. Verify the pattern, instrument or mixer insert in its header after switching. If a plugin is in front, return focus to FL before using panel shortcuts.'],
      [A.double, 'ctrl+b repeats what is selected right after itself; with nothing selected, all of it.'],
      [A.loop, 'A loop: fill the pattern, put it into the Playlist (f5), then ctrl+b for each time it should come again.'],
      [A.plugin, 'A plugin that isn’t listed: Options, Manage plugins (under File settings in some versions), tick Verify plugins, press Find installed plugins. Then tick its star or F column, and it is in the + of the Channel Rack. Never copy one into FL Studio’s own folder.'],
    ],
    jobs: [
      [A.quantise, 'Quantize: f7, select the notes (none selected means all), ctrl+q snaps them to the Snap setting; alt+q opens the finer one with strength and swing.'],
      [A.transpose, 'Transpose: f7, select the notes, ctrl+up or ctrl+down an octave, shift+up or shift+down one step.'],
      [A.sidechain, 'Sidechain: f9, select the kick’s track, right-click the send switch under the bass’s track, Sidechain to this track. On the bass: Fruity Limiter, COMP, right-click SIDECHAIN, pick the kick; lower THRES, raise the release.'],
      [A.tune, 'Tuning a voice: the menu at the clip’s top left in the Playlist, Pitch correct sample opens NewTone; right-click a note there to snap it to the nearest one. Live: Pitcher on its mixer track.'],
      [A.split, 'Voice or drums out of a song: the menu at the clip’s top left in the Playlist, Extract stems from sample (Producer Edition or higher). It takes minutes, and FL Studio doesn’t answer meanwhile.'],
      [A.stems, 'Stems: File, Export, WAV, tick Split mixer tracks. One WAV for each mixer track that isn’t muted, WAV only; each sound needs its own mixer track first.'],
      [A.out, 'Export: ctrl+r, or File, Export; name it, WAV or MP3, the full song and not the pattern, Start. Wait until its window is gone, then check that the file is there.'],
      [A.record, 'Recording a voice: press the microphone (One click recording) in the toolbar, into the playlist as an audio clip, pick the mono input. Needs Producer Edition and an ASIO device in Options, Audio settings. The computer’s sound should go to headphones.'],
      [A.click, 'Metronome: ctrl+m while the Piano roll isn’t in front (there it imports MIDI). The count-in is the Recording countdown button beside it.'],
      [/\bmidi\b.*\b(?:import|load|open|bring|into|in)\b|\b(?:import|load|open|bring|drag|drop|put)\b.*\bmidi?\b/i, 'MIDI in: File, Import, MIDI file, tick Create one channel per track. Untick Blend with existing data only if the pattern may be overwritten.'],
      [A.automate, 'Automation: right-click the knob, Create automation clip; it lands in the Playlist, right-click on it adds a point. In a plugin from others: move the knob, then use Last tweaked in the Browser.'],
      [A.shape, 'EQ and compression: f9, pick the voice’s track, a Slot on the right: Fruity Parametric EQ 2 (low rumble out first), then Fruity Limiter on COMP. Small moves, listen after each.'],
      [A.tempo, 'Tempo: the number in the toolbar at the top; change it a little and read it again.'],
    ],
  },
  {
    key: 'ableton', exe: [...LIVE, 'ableton live'], title: / [-–] Ableton Live \d+(?: \w+)?$|^Ableton Live\b/i, said: /\bab(?:le|el) ?ton\b|\blive 1[0-3] (?:suite|lite|intro|standard)\b/i, ideas: ['Quantize this clip', 'Export all tracks', 'Set the tempo to 120'],
    guide: 'Ableton Live. Use the view selector for Session (grid) or Arrangement (timeline). tab may move focus. shift+tab between a clip and the devices of its track. space plays and stops, f9 records; ctrl+t new audio track, ctrl+shift+t new MIDI track, ctrl+f searches the browser on the left. Use Back to Arrangement after launching Session clips. Single letters are commands too, so type only in an open field.',
    more: [
      [/\b(?:arrangement|session|import|stems|warp)\b/i, 'Check the timeline and track names first. After a drop, count lanes, check their starts and watch for Warp changing the duration. If clips are stacked on one track, undo only that drop before importing again.'],
      [A.cut, 'ctrl+e splits the clip at the selection, ctrl+j joins the selection to one clip.'],
      [A.double, 'Select it, then Edit, Duplicate.'],
      [A.track, 'ctrl+alt+t is a return track, ctrl+g groups the selected tracks, ctrl+shift+m puts an empty MIDI clip into the selected slot.'],
      [A.loop, 'Loop: select the bars in Arrangement, ctrl+l. In a clip: the Loop switch; audio needs Warp on.'],
      [/\bwarp|\bstretch|\bmatch(?:es)? the tempo|\bin time with\b/i, 'Warp: double-click the audio clip, switch Warp on, and it follows the tempo of the set; ctrl+i puts in a warp marker.'],
    ],
    jobs: [
      [A.quantise, 'Quantize: double-click the clip, select notes, ctrl+u; ctrl+shift+u has the settings (grid, amount).'],
      [A.transpose, 'Transpose: notes selected in the clip, up or down a step, shift+up or shift+down an octave. An audio clip: its Transpose control in Clip View.'],
      [A.sidechain, 'Sidechain: a Compressor on the bass, unfold it with the small triangle in its title bar, switch on Sidechain, Audio From: the kick’s track. Then lower the threshold.'],
      [A.split, 'Voice or drums out of a song: right-click the clip, Separate Stems to New Audio Tracks. Only Live 12 Suite from 12.3 on has it; say so otherwise.'],
      [A.stems, 'Stems: ctrl+shift+r, Rendered Track: All Individual Tracks (or Selected Tracks Only), the length from the start of the song, Encode PCM on, WAV, Export. Each track gets its own file.'],
      [/\bexport\b.*\bmidi\b|\bmidi\b.*\bexport\b|\bsave\b.*\bmidi\b/i, 'MIDI out: right-click the clip, Export MIDI Clip; one clip at a time, and the tempo doesn’t go with it.'],
      [A.out, 'Export: in Arrangement select all of the song first, ctrl+shift+r, Rendered Track: Main (Master in older versions), check start and length, Encode PCM on for WAV, Export.'],
      [/\bmidi\b/i, 'MIDI in: drag the .mid onto a MIDI track in Arrangement, or Create, Import MIDI file. Asked about its tempo, take it unless the set already has one. Each track needs an instrument from the browser before it is heard.'],
      [A.record, 'Recording: pick the input of the track, press its Arm button (red), then f9. ctrl+shift+c captures what was just played on a MIDI track without recording.'],
      [A.click, 'Metronome: o switches it.'],
      [A.automate, 'Automation: a shows it in Arrangement, choose the control on the track, click on the line for points; b draws. a again hides it.'],
      [A.tune, 'Tuning a voice: Auto Shift from the browser onto the track, with the key and scale of the song. It came with Live 12.1; older ones need a plugin for it.'],
      [A.plugin, 'Plugins: Options, Settings (Preferences in older versions), Plug-Ins, Use VST3 Plug-In System Folders on, Rescan; only 64-bit ones show. Then browser, Plug-Ins, drag it onto the track.'],
      [A.shape, 'Voice: from the browser onto the track, EQ Eight (rumble at the bottom out first), then Compressor. Small moves, listen after each.'],
      [A.tempo, 'Tempo: the first number at the top left; click it, type the number, enter.'],
    ],
  },
  {
    key: 'bandlab', page: site('BandLab'), said: /\bband ?lab\b/i, ideas: ['Add a drum track', 'Import this MIDI file', 'Download the mixdown'],
    guide: 'BandLab. The Studio at bandlab.com/studio. Keys there: space plays and stops, r records, m metronome, s slices the region, a shows automation, ctrl+/ lists all keys. Add Track is at the left, the MIDI Editor and AutoPitch are tabs at the bottom. Free accounts lose the Studio from 22 January 2027 (some earlier): when it asks for Pro or Max, say so and buy nothing; downloading old projects still works. Publishing shows a song to everybody: confirm first.',
    more: [
      [/\bsave\b|\brevision|\bversion/i, 'ctrl+s saves a revision; earlier ones stay.'],
      [/\b(?:how (?:long|many)|limits?|too long|maximum|max)\b/i, 'Limits: 15 minutes and 16 tracks a project, 32 tracks with a membership; tempo 40 to 240.'],
      [A.double, 'shift+d duplicates the track; a region is copied by dragging it with alt held.'],
    ],
    jobs: [
      [A.split, 'Voice or drums out of a song: bandlab.com/splitter, give it the file, then download the stems.'],
      [A.stems, 'Stems: the menu at the top left, Project, Download, Tracks, WAV, then Download beside each track.'],
      [/\bmidi\b.*\b(?:export|download|out|save)\b|\b(?:export|download|save)\b.*\bmidi\b/i, 'MIDI out: right-click the region, Export as Audio/MIDI.'],
      [A.out, 'Download: the menu at the top left, Project, Download, Mixdown As, WAV or M4A. Part of a song can’t be exported alone.'],
      [A.bring, 'Import: a new project has Import Audio/MIDI at the bottom of the New Track page; in one that is open press Drop a loop or an audio/MIDI/video file, then the file. Takes MIDI, WAV, MP3, M4A, OGG. Set the tempo first, and compare it after that.'],
      [A.quantise, 'Quantize: double-click the MIDI region, ctrl+a, q; or right-click the notes, Quantize, 1/8 or 1/16.'],
      [A.transpose, 'Transpose: notes selected in the MIDI Editor, up or down a step, with shift an octave. The whole song: Key beside the time signature, which asks whether the regions go along.'],
      [A.tune, 'Tuning a voice: select the voice track, the AutoPitch tab at the bottom left, switch it on, set Key and Scale, choose an effect.'],
      [A.tempo, 'Tempo: the arrow beside the metronome at the top, Tempo, a number from 40 to 240.'],
      [A.record, 'Recording: Add Track, Voice/Audio, allow the microphone if the browser asks, r starts and stops. Headphones on, or the song is recorded as well.'],
      [A.automate, 'Automation: a shows it; pick the control on the track, click on its line for points.'],
      [A.track, 'New track: Add Track, then Voice/Audio, Virtual Instruments, Drum Machine, Guitar, Bass, Sampler or Import Audio/MIDI.'],
      [A.shape, 'Voice: select the track, +Fx, a vocal preset, or EQ and a compressor from the list; listen after each.'],
    ],
  },
  {
    key: 'soundtrap', page: site('Soundtrap(?: by Spotify| Online)?'), said: /\bsoundtrap\b|\b(?:in|on|open|into) sound trap\b/i, ideas: ['Add a loop', 'Export as MP3', 'Record my voice'],
    guide: 'Soundtrap. The Studio in the browser: tracks on the left, what belongs to one is in the three dots at its header. Files are dropped into the area with the regions. Sharing or publishing a project shows it to others: confirm first.',
    jobs: [
      [A.stems, 'One track: point at its header, the three dots, Export track, WAV with or without effects.'],
      [A.out, 'Export: File, Export, or the Export button at the top right, then the format. School accounts: on the Projects page, the three dots, Download.'],
      [A.bring, 'Import: drag the .mid or audio file onto the area with the regions, or the three dots of a track, Import MIDI file.'],
      [A.tune, 'Tuning a voice: the voice track’s Vocal Tuner; it follows the key of the project, so set that first.'],
    ],
  },
  {
    key: 'lmms', exe: ['lmms'], title: / [-–] LMMS(?: [\w.-]+)?$|^LMMS\b/, said: /\blmms\b|\bl\.m\.m\.s\b/i, ideas: ['Open the piano roll', 'Export this song', 'Transpose an octave up'],
    guide: 'LMMS. Windows by key: ctrl+1 Song Editor, ctrl+2 Pattern Editor, ctrl+3 Piano Roll, ctrl+4 Automation Editor, ctrl+5 Mixer. space plays and stops the editor in front. An instrument is dragged from the left into the Song Editor. Recording a voice isn’t in it: say so, and record elsewhere.',
    jobs: [
      [A.transpose, 'Transpose: ctrl+3, select notes (none means all), shift+up or shift+down one step, ctrl+up or ctrl+down an octave.'],
      [A.quantise, 'Quantize: ctrl+3, the Quantize button in its toolbar; its arrow has positions or lengths alone.'],
      [A.stems, 'Stems: ctrl+shift+e exports each track as its own file into a folder.'],
      [/\bexport\b.*\bmidi\b|\bmidi\b.*\bexport\b|\bsave\b.*\bmidi\b/i, 'MIDI out: ctrl+m, or File, Export MIDI.'],
      [A.out, 'Export: ctrl+e, then name and kind of file.'],
      [A.bring, 'MIDI in: File, Import, the .mid file. Sounds: drag them from the left into the Song Editor.'],
    ],
  },
  {
    key: 'reaper', exe: ['reaper', 'reaper_x64'], title: / [-–] REAPER v[\d.]+/, ideas: ['Render this project', 'Record on this track', 'Split here'],
    said: /\breaper (?:project|session|daw|window|track|settings|preferences)\b|\b(?:in|into|open|launch|using) reaper\b(?! (?:costume|mask|outfit))|\bcockos\b/i,
    guide: 'REAPER. ctrl+t new track, ctrl+r records and stops, s splits the item at the cursor, m puts a marker, ctrl+p preferences. f4 lists every action with its key: type a word there, pick it, Run. Effects: the FX button of a track. What is on a track is an item.',
    jobs: [
      [A.stems, 'Stems: select the tracks, ctrl+alt+r, Source: the selected tracks (stems), WAV, press Render.'],
      [A.out, 'Export: ctrl+alt+r (File, Render), Source: Master mix, Bounds: Entire project, a name, the format, press Render.'],
      [A.track, 'An instrument: Insert, Virtual instrument on new track.'],
      [A.automate, 'Automation: with the track selected, v shows its volume line, p its pan.'],
      [A.quantise, 'Quantize: double-click the MIDI item, Edit, Quantize events; a lower strength keeps some feeling.'],
      [A.bring, 'Import: Insert, Media file, or drop the file into the window at the place it should begin.'],
      [A.record, 'Recording: the red button on the track arms it, choose its input there, ctrl+r starts, ctrl+r again stops.'],
      [A.sidechain, 'Sidechain: drag from the kick’s Route button to the bass, its send goes to channels 3/4; on the bass ReaComp, Detector input: the auxiliary input.'],
      [A.tune, 'Tuning a voice: FX, ReaTune, the correction tab: automatic, with the key and scale of the song.'],
    ],
  },
  {
    key: 'cubase', exe: CUBASE, title: /^Cubase(?: \w+){0,2} (?:Project|[-–])/i, said: /\bcubase\b|\bcue ?base\b/i, ideas: ['Export the mixdown', 'Turn on the metronome', 'Quantize this part'],
    guide: 'Cubase. c switches the metronome, p sets the locators to what is selected, f3 MixConsole, f11 VST Instruments. What is exported lies between the left and right locator: set them first. The Transport menu has play, record and cycle. Quantizing, exporting and importing are in the menus Edit and File.',
    jobs: [
      [A.stems, 'Stems: File, Export, Audio Mixdown, choose several channels, then add to the queue and start it; the files are in the folder Channel Batch.'],
      [A.out, 'Export: select all, p, then File, Export, Audio Mixdown, name, place, WAV or MP3, Export Audio.'],
      [A.quantise, 'Quantize: select the part or the notes, Edit, Quantize; Edit, Quantize Panel has the grid and the strength.'],
      [A.bring, 'MIDI in: File, Import, MIDI File; or drag it from Explorer into the project.'],
    ],
  },
  {
    key: 'studioone', exe: ['studio one', 'studio pro', 'fender studio pro'], title: /^(?:PreSonus )?Studio One\b|\bFender Studio Pro\b/i, ideas: ['Export the mixdown', 'Export the stems', 'Find a command'],
    said: /\b(?:in|into|open|launch|using) studio one\b(?! (?:bed|room|of|on|is))|\bstudio one (?:pro|artist|prime|\d)\b|\b(?:fender|presonus) studio\b/i,
    guide: 'Studio One. Since January 2026 it is called Fender Studio Pro; the menus are much the same. ctrl+k finds a command by its name and shows its key: use that rather than guess one. space stops. Help, Keyboard Shortcuts lists all of them. What is exported goes from the start marker to the end marker: set them first.',
    jobs: [
      [A.stems, 'Stems: Song, Export Stems, tick the tracks or channels on the right, WAV.'],
      [A.out, 'Export: Song, Export Mixdown, place and name, WAV or MP3, the range between the markers.'],
      [A.quantise, 'Quantize: select the notes or the part, ctrl+k, type quantize, pick it.'],
    ],
  },
  {
    key: 'reason', exe: ['reason'], title: /[-–] Reason(?: \d+)?$/, ideas: ['Export this song', 'Quantize this clip', 'Turn on the click'],
    said: /\breason (?:studios|1[0-4]|rack|sequencer)\b|\b(?:open|launch) reason(?=$|[.!?,]| (?:and|please|for me)\b)|\b(?:beat|song|loop|midi|mixer|sequencer|quanti[sz]e|synth|export)\b.*\bin reason\b/i,
    guide: 'Reason. f5 Main Mixer, f6 Rack, f7 Sequencer. c switches the click, ctrl+p the count-in, ctrl+enter records, ctrl+k quantizes the selected notes to the Quantize value. The song ends at the End Marker: sounds that ring on need it a little later.',
    jobs: [
      [A.stems, 'Stems: File, Bounce Mixer Channels, tick the channels, to disk as audio files.'],
      [A.out, 'Export: File, Export Song as Audio File; Export Loop takes only what lies between the locators.'],
      [A.bring, 'MIDI in: an empty new song first, then File, Import MIDI File, pick it in the Browser, Import.'],
    ],
  },
  {
    key: 'seratodj', exe: ['serato dj pro', 'serato dj lite', 'serato dj'], title: /^Serato DJ\b/i, said: /\bserato(?! (?:studio|sample))\b/i, ideas: ['Find a track', 'Load it on the left', 'Record my mix'],
    guide: 'Serato DJ. ctrl+f jumps to the search and leaves the crate, ctrl+shift+f searches crates; shift+left or shift+right loads the marked track onto that deck, ctrl+n starts a new recording. Help, Show Shortcut Keys lists the rest. When a set is playing, load nothing onto the deck that is heard without a yes.',
  },
  {
    key: 'seratostudio', exe: ['serato studio'], title: /^Serato Studio\b/i, said: /\bserato studio\b/i, ideas: ['Export this beat', 'Export the stems', 'Export only the loop'],
    guide: 'Serato Studio. A song is made of decks, such as drums and samples. Export has two tabs: Export Master for the whole mix, Export Stems for one file a deck, drum pads one by one if ticked; both as WAV or MP3, and only the loop region if wanted. Effects on the master don’t go into stems.',
  },
  {
    key: 'rekordbox', exe: ['rekordbox'], title: /^rekordbox\b/i, said: /\brekord ?box\b|\b(?:open|launch|in) record ?box\b/i, ideas: ['Export this playlist to USB', 'Import a folder', 'Find a track'],
    guide: 'rekordbox. EXPORT mode prepares a USB stick, PERFORMANCE mode plays. Playlists are in the tree on the left. When a set is playing, load nothing onto the deck that is heard without a yes.',
    jobs: [
      [/\busb\b|\bstick\b|\bexport|\bdevice\b/i, 'To a USB stick: EXPORT mode, right-click the playlist, Export Playlist, the stick. FAT32 or exFAT. Version 7.2.12 spoils sticks: update first. Formatting one deletes everything on it: confirm.'],
      [/\bimport|\badd (?:music|tracks|songs|a folder)/i, 'Music in: File, Import, Import Folder or Import Track; it is analysed then, which takes a while.'],
    ],
  },
];

module.exports = { programs, ASKS };
