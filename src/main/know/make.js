'use strict';
// Pictures, video and sound.
const { WEB } = require('./ways');
const DESIGN = ['Line these up', 'Export this as PNG', 'Make a copy'];

const programs = [
  {
    key: 'canva', exe: ['canva'], page: /[-–|] Canva$|^Canva(?:$| [-–|])/i, said: /\bcanva\b/i, ideas: ['Find a template', 'Change the colours', 'Download as PDF'],
    guide: 'Canva. Double-click text to change it, then ctrl+a and type. Elements, Uploads and Text are on the left. Things with a crown cost money. It saves by itself, ctrl+z takes back.',
    more: [
      [/\btemplate|\b(?:make|create|design|new|start)\b/i, `Start from a template: open ${WEB.canva}, press Customize this template.`],
      [/\b(?:add|put|text|draw|shape|line|circle|copy|duplicate|group)\b/i, 'With no text box open: t adds text, r rectangle, l line, c circle; ctrl+d duplicates, ctrl+g groups, delete removes.'],
      [/\bdownload|\bexport|\bpdf|\bpng|\bprint|\bsave|\bshare/i, 'press Share, press Download, pick PNG, PDF Standard or PDF Print, press Download; it lands in Downloads.'],
    ],
  },
  {
    key: 'figma', exe: ['figma'], page: /[-–] Figma$|^Figma(?:$| [-–|])/i, said: /\bfigma\b/i, ideas: DESIGN,
    guide: 'Figma. Keys: v move, f frame, r rectangle, o ellipse, l line, p pen, t text, i pick a colour. enter goes into a frame, shift+enter out, esc deselects; ctrl+d duplicate, ctrl+g group, shift+a auto layout, shift+1 fit all, shift+2 fit the selection, ctrl+k finds any command. Exact numbers go into X, Y, W and H on the right, enter. Export is at the bottom right. In a file you can only view, comment or copy it first. It saves by itself.',
  },
  {
    key: 'photoshop', exe: ['photoshop'], said: /\bphoto ?shop\b/i, ideas: ['Remove the background', 'Resize this picture', 'Export for the web'],
    guide: 'Photoshop. Check the selected layer first. Keys: v move, m select, w quick or object selection, c crop, b brush, e eraser, t text (ctrl+enter ends it), z zoom, d black and white, [ and ] brush size. ctrl+j copies the layer, ctrl+t transform (enter accepts), ctrl+l levels, ctrl+u hue, ctrl+alt+i image size, ctrl+alt+c canvas size, ctrl+d deselect, ctrl+0 fit, ctrl+z undo. Remove Background is in Properties. Export: ctrl+alt+shift+w. ctrl+f searches commands.',
  },
  {
    key: 'vlc', exe: ['vlc'], said: /\bvlc\b/i, ideas: ['Pause', 'Turn on subtitles', 'Jump ahead a minute'],
    guide: 'VLC. space pause, f full screen, m mute, shift+right 3 seconds on, alt+right 10, ctrl+right a minute (left goes back), ctrl+t to a time, ] faster, [ slower, = normal speed, v next subtitles, b next sound track, n next, p previous, e one frame, shift+s picture of the frame, ctrl+o open file, ctrl+n open an address.',
  },
  {
    key: 'obs', exe: ['obs64', 'obs32', 'obs'], said: /\bobs\b(?: studio)?/i, ideas: ['Start recording', 'Add my screen', 'Is my mic on?'],
    guide: 'OBS Studio. A scene holds sources: + under Sources, Display, Window or Game Capture, Video Capture Device is the camera; the one higher in the list is in front. press Start Recording, press Stop Recording; File, Show Recordings opens the folder. Before recording, look that the preview shows the picture and the Audio Mixer moves when they speak. Never change scenes or settings while it records unless asked. Start Streaming is live at once: always confirm.',
    more: [
      [/\b(?:mp4|mkv|format|remux|convert)\b/i, 'The format is in Settings, Output, Recording. An .mkv becomes .mp4 with File, Remux Recordings, without loss.'],
      [/\b(?:mic|microphone|noise|quiet|loud(?:er)?|voice)\b/i, 'Microphone: right-click it in the Audio Mixer, Filters, +: Noise Suppression, then Compressor, then Limiter last. The meter should reach yellow, never red.'],
      [/\bblack\b|\bnothing (?:there|shows)|\b(?:can.?t|cannot) see\b/i, 'Black picture: try the other capture (Game Capture for a game, Display Capture for the rest), then see that the source is not hidden (eye) or covered by one above it.'],
      [/\b(?:size|fit|full|bigger|smaller|move|corner|resize|crop)\b/i, 'Drag the red edges to size it, alt and drag crops, or right-click it, Transform, Fit to Screen.'],
    ],
  },
];

module.exports = { programs };
