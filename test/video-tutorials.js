'use strict';
// 15 written tutorials for five programs, for video-tutorial-bench.js. YouTube can't be reached where this is tested, so
// the words are ours, in the way that people talk in such videos, and in the small letters of machine captions. Three are
// for older versions, with the names of then. The menus of GIMP, Inkscape and Audacity are written down from the versions
// of today; those of LibreOffice Calc and Writer are read out of the program that is installed (menusOfOffice below).
const fs = require('node:fs');

const REG = '/etc/libreoffice/registry', CONF = '/usr/lib/libreoffice/share/config/soffice.cfg/modules';
const plainXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** The menus of the LibreOffice on this PC with its own English labels, or null. @param app 'calc' or 'writer' */
function menusOfOffice(app) {
  if (!fs.existsSync(`${CONF}/s${app}/menubar/menubar.xml`)) return null;
  const labels = {}, mine = app === 'calc' ? 'CalcCommands' : 'WriterCommands';
  for (const f of fs.readdirSync(REG).filter((x) => x.endsWith('.xcd'))) {
    const text = fs.readFileSync(`${REG}/${f}`, 'utf8');
    for (const part of text.split('<oor:component-data').slice(1)) {
      const set = /oor:name="(\w+Commands)"/.exec(part.slice(0, part.indexOf('>')))?.[1];
      if (set !== mine && set !== 'GenericCommands') continue;
      for (const node of part.split(/<node\s+oor:name="/).slice(1)) {
        const id = node.slice(0, node.indexOf('"'));
        if (!id.startsWith('.uno:')) continue;
        const own = /oor:name="ContextLabel"[^>]*>\s*<value(?: xml:lang="en-US")?>([^<]*)</.exec(node) || /oor:name="Label"[^>]*>\s*<value(?: xml:lang="en-US")?>([^<]*)</.exec(node);
        if (own && (set === mine || !labels[plainXml(id)])) labels[plainXml(id)] = plainXml(own[1]).replace('~', '&').replace('%PRODUCTNAME', 'LibreOffice');
      }
    }
  }
  const root = [], stack = [root];
  for (const m of fs.readFileSync(`${CONF}/s${app}/menubar/menubar.xml`, 'utf8').matchAll(/<(\/?)menu:(menuitem|menu)\b([^>]*?)(\/?)>/g)) {
    if (m[1]) { stack.pop(); continue; }
    const id = plainXml(/menu:id="([^"]*)"/.exec(m[3])?.[1] || ''), item = { name: labels[id] || labels[id.split('?')[0]] || '' };
    if (item.name) stack.at(-1).push(item);
    if (m[2] === 'menu' && !m[4]) stack.push((item.sub = []));
  }
  return root.map((x, i) => ({ ...x, key: `Alt+${(/&(\w)/.exec(x.name)?.[1] || String(i)).toUpperCase()}` }));
}

/** "File: Open..., Recent > (A, B), Close" as menus. */
function bar(text) {
  const items = (s) => {
    const out = [];
    let depth = 0, at = '';
    for (const c of `${s},`) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && !depth) { if (at.trim()) out.push(at.trim()); at = ''; } else at += c; }
    return out.map((x) => { const m = /^(.+?) > \((.*)\)$/.exec(x); return m ? { name: m[1], sub: items(m[2]) } : { name: x }; });
  };
  return text.trim().split('\n').map((l) => { const [name, rest] = [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1)]; return { name: `&${name}`, key: `Alt+${name[0]}`, sub: items(rest) }; });
}
const OK = { OK: 'ok', Cancel: 'ok' };
const GIMP = {
  program: 'GIMP', exe: 'gimp', name: 'harbor.png',
  bar: bar(`File: New..., Open..., Open as Layers..., Create > (From Clipboard, Screenshot...), Save, Save As..., Save a Copy..., Revert, Overwrite harbor.png, Export As..., Print..., Close View, Quit
Edit: Undo, Redo, Undo History, Cut, Copy, Copy Visible, Paste, Clear, Fill with FG Color, Fill with BG Color, Stroke Selection..., Preferences
Select: All, None, Invert, Float, By Color, From Path, Sharpen, Border..., Feather..., Shrink..., Grow..., Remove Holes, Distort..., Save to Channel
View: New View, Zoom > (Zoom Out, Zoom In, Fit Image in Window, Fill Window), Show Selection, Show Layer Boundary, Show Guides, Show Grid, Fullscreen
Image: Duplicate, Mode > (RGB, Grayscale, Indexed...), Encoding > (8 bit integer, 16 bit integer), Transform > (Flip Horizontally, Flip Vertically, Rotate 90° clockwise, Rotate 90° counter-clockwise, Rotate 180°), Canvas Size..., Fit Canvas to Layers, Fit Canvas to Selection, Print Size..., Scale Image..., Crop to Selection, Crop to Content, Merge Visible Layers..., Flatten Image, Align Visible Layers..., Guides > (New Guide..., Remove all Guides), Configure Grid..., Image Properties
Layer: New Layer..., New from Visible, New Layer Group, Duplicate Layer, Anchor Layer, Merge Down, Delete Layer, Stack > (Raise Layer, Lower Layer), Mask > (Add Layer Masks..., Apply Layer Masks, Delete Layer Masks), Transparency > (Add Alpha Channel, Remove Alpha Channel, Color to Alpha..., Semi-Flatten..., Threshold Alpha..., Alpha to Selection), Transform > (Flip Horizontally, Flip Vertically, Arbitrary Rotation...), Layer Boundary Size..., Layers to Image Size, Scale Layer..., Resize Layer to Selection, Crop to Content
Colors: Color Balance..., Color Temperature..., Hue-Chroma..., Hue-Saturation..., Saturation..., Exposure..., Shadows-Highlights..., Brightness-Contrast..., Levels..., Curves..., Invert, Linear Invert, Auto > (Equalize, White Balance, Stretch Contrast..., Stretch Contrast HSV, Color Enhance), Components > (Channel Mixer..., Extract Component...), Desaturate > (Color to Gray..., Desaturate..., Mono Mixer..., Sepia...), Threshold..., Colorize..., Posterize..., Color to Alpha...
Filters: Repeat Last, Reset all Filters, Blur > (Focus Blur..., Gaussian Blur..., Lens Blur..., Pixelize..., Motion Blur > (Circular..., Linear...)), Enhance > (Antialias, Deinterlace..., High Pass..., Noise Reduction..., Red Eye Removal..., Sharpen (Unsharp Mask)..., Wavelet-decompose...), Distorts > (Lens Distortion..., Ripple..., Waves...), Light and Shadow > (Bloom..., Drop Shadow..., Lens Flare..., Vignette...), Noise > (HSV Noise..., Hurl...), Artistic > (Cartoon..., Oilify..., Softglow...), Decor > (Add Border..., Old Photo..., Round Corners...)
Windows: Recently Closed Docks, Dockable Dialogs > (Tool Options, Layers, Channels, Paths), Single-Window Mode
Help: Help, Tip of the Day, About GIMP`),
  windows: {
    scale: { on: 'Image > Scale Image', head: 'Scale Image', fields: { Width: '4000', Height: '3000' }, buttons: { Scale: 'ok', Cancel: 'ok' } },
    sharpen: { on: 'Filters > Enhance > Sharpen (Unsharp Mask)', head: 'Sharpen (Unsharp Mask)', fields: { Radius: '3', Amount: '0.5', Threshold: '0' }, buttons: OK },
    light: { on: 'Colors > Brightness-Contrast', head: 'Brightness-Contrast', fields: { Brightness: '0', Contrast: '0' }, buttons: OK },
    shadow: { on: 'Filters > Light and Shadow > Drop Shadow', head: 'Drop Shadow', fields: { X: '20', Y: '20', 'Blur radius': '10', Opacity: '0.5' }, buttons: OK },
    alpha: { on: ['Layer > Transparency > Color to Alpha', 'Colors > Color to Alpha'], head: 'Color to Alpha', fields: { 'Transparency threshold': '0' }, buttons: OK },
    out: { on: 'File > Export As', title: 'Export Image', fields: { Name: 'harbor.png' }, buttons: { Export: 'how', Cancel: 'ok' } },
    how: { title: 'Export Image as JPEG', fields: { Quality: '90' }, buttons: { Export: 'ok', Cancel: 'ok' } },
  },
};
const INKSCAPE = {
  program: 'Inkscape', exe: 'inkscape', name: 'logo.svg',
  bar: bar(`File: New..., New from Template..., Open..., Revert, Save, Save As..., Save a Copy..., Save Template..., Import..., Export..., Print..., Clean Up Document, Document Properties..., Document Resources..., Close, Quit
Edit: Undo, Redo, Undo History..., Cut, Copy, Paste, Paste in Place, Paste Size > (Paste Size, Paste Width, Paste Height), Find and Replace..., Clone > (Create Clone, Create Tiled Clones..., Unlink Clone), Make a Bitmap Copy, Duplicate, Delete, Select All, Select All in All Layers, Select Same > (Fill and Stroke, Fill Color, Stroke Color), Invert Selection, Deselect, Resize Page to Selection, XML Editor..., Preferences...
View: Zoom > (Zoom In, Zoom Out, Zoom Page, Zoom Selection), Display Mode > (Normal, Outline), Page Grid, Guides, Rulers, Fullscreen
Layer: Add Layer..., Rename Layer..., Show/Hide Current Layer, Duplicate Current Layer, Delete Current Layer, Layers and Objects...
Object: Layers and Objects..., Fill and Stroke..., Object Properties..., Symbols..., Paint Servers..., Selectors and CSS..., Group, Ungroup, Pop Selected Objects out of Group, Clip > (Set Clip, Set Inverse Clip, Release Clip), Mask > (Set Mask, Release Mask), Pattern > (Objects to Pattern, Pattern to Objects), Raise to Top, Raise, Lower, Lower to Bottom, Rotate 90° CW, Rotate 90° CCW, Flip Horizontal, Flip Vertical, Transform..., Align and Distribute..., Arrange...
Path: Object to Path, Stroke to Path, Trace Bitmap..., Union, Difference, Intersection, Exclusion, Division, Cut Path, Combine, Break Apart, Split Path, Fracture, Flatten, Inset, Outset, Dynamic Offset, Linked Offset, Fill between Paths, Simplify, Reverse, Path Effects...
Text: Text and Font..., SVG Font Editor..., Unicode Characters..., Put on Path, Remove from Path, Flow into Frame, Unflow, Convert to Text, Remove Manual Kerns, Check Spelling...
Filters: Repeat Last Effect, Filter Settings..., Bevels > (Bloom..., Diffuse Light..., Emboss), Blurs > (Apparition, Blur..., Feather), Shadows and Glows > (Drop Shadow..., Glow..., Inner Shadow), Textures > (Bark, Clouds)
Extensions: Repeat Last Extension, Manage Extensions..., Arrange > (Deep Ungroup..., Restack...), Color > (Brighter, Darker, Grayscale), Generate from Path > (Extrude..., Motion..., Offset...), Modify Path > (Add Nodes..., Straighten Segments...), Render > (Barcode > (Classic..., QR Code...), Calendar..., Grids > (Cartesian Grid...))
Help: Inkscape Manual, Keys and Mouse Reference, About Inkscape`),
  windows: {
    trace: { on: 'Path > Trace Bitmap', head: 'Trace Bitmap', fields: { Threshold: '0.450', Speckles: '2' }, buttons: { Apply: 'trace', Close: 'ok' } },
    fill: { on: 'Object > Fill and Stroke', head: 'Fill and Stroke', fields: { Blur: '0', Opacity: '100', RGBA: '000000ff' }, buttons: { Close: 'ok' } },
    align: { on: 'Object > Align and Distribute', head: 'Align and Distribute', fields: {}, buttons: { 'Center on vertical axis': 'align', 'Center on horizontal axis': 'align', Close: 'ok' } },
    out: { on: 'File > Export', head: 'Single Image', fields: { Width: '512', DPI: '96' }, buttons: { Export: 'ok', Close: 'ok' } },
  },
};
const AUDACITY = {
  program: 'Audacity', exe: 'audacity', name: 'talk.wav',
  bar: bar(`File: New, Open..., Recent Files > (None), Close, Save Project > (Save Project, Save Project As..., Backup Project...), Export Audio..., Export Other > (Export Labels..., Export MIDI...), Import > (Audio..., Labels..., MIDI..., Raw Data...), Page Setup..., Print..., Exit
Edit: Undo, Redo, Cut, Delete, Copy, Paste, Duplicate, Remove Special > (Split Cut, Split Delete, Silence Audio, Trim Audio), Audio Clips > (Split, Split New, Join Clips), Labels > (Add Label at Selection, Edit Labels...), Metadata..., Preferences...
Select: All, None, Tracks > (In All Tracks, In All Sync-Locked Tracks), Region > (Left at Playback Position, Right at Playback Position, Track Start to Cursor), At Zero Crossings
View: Zoom > (Zoom In, Zoom Normal, Zoom Out, Zoom to Selection), Track Size > (Fit to Width, Fit to Height), Toolbars > (Reset Toolbars, Transport Toolbar), Mixer..., Undo History...
Transport: Playing > (Play/Stop, Loop Play), Recording > (Record, Record New Track), Rescan Audio Devices
Tracks: Add New > (Mono Track, Stereo Track, Label Track, Time Track), Mix > (Mix Stereo Down to Mono, Mix and Render), Resample..., Remove Tracks, Mute/Unmute > (Mute All Tracks, Unmute All Tracks)
Generate: Chirp..., Noise..., Silence..., Tone..., Rhythm Track...
Effect: Repeat Last Effect, Volume and Compression > (Amplify..., Auto Duck..., Compressor..., Limiter..., Loudness Normalization..., Normalize...), Fading > (Adjustable Fade..., Crossfade Clips, Fade In, Fade Out, Studio Fade Out), Pitch and Tempo > (Change Pitch..., Change Speed and Pitch..., Change Tempo..., Paulstretch...), EQ and Filters > (Bass and Treble..., Classic Filters..., Filter Curve EQ..., Graphic EQ..., High-Pass Filter..., Low-Pass Filter...), Noise Removal and Repair > (Click Removal..., Noise Gate..., Noise Reduction..., Repair), Delay and Reverb > (Delay..., Echo..., Reverb...), Distortion and Modulation > (Distortion..., Phaser..., Tremolo..., Wahwah...), Special > (Invert, Repeat..., Reverse, Truncate Silence...)
Analyze: Contrast..., Plot Spectrum..., Find Clipping..., Beat Finder..., Label Sounds...
Tools: Plugin Manager..., Macro Manager..., Screenshot..., Reset Configuration
Help: Getting Started, Manual, About Audacity`),
  windows: {
    noise: { on: 'Effect > Noise Removal and Repair > Noise Reduction', head: 'Noise Reduction', fields: { 'Noise reduction (dB)': '6', Sensitivity: '6.00', 'Frequency smoothing (bands)': '6' }, buttons: { 'Get Noise Profile': 'ok', OK: 'ok', Close: 'ok' } },
    norm: { on: 'Effect > Volume and Compression > Normalize', head: 'Normalize', fields: { 'Remove DC offset': true, 'Normalize peak amplitude to': '0.0' }, buttons: { Apply: 'ok', Cancel: 'ok' } },
    comp: { on: 'Effect > Volume and Compression > Compressor', head: 'Compressor', fields: { 'Threshold (dB)': '-10', 'Ratio (:1)': '2' }, buttons: { Apply: 'ok', Cancel: 'ok' } },
    quiet: { on: 'Effect > Special > Truncate Silence', head: 'Truncate Silence', fields: { Threshold: '-20', Duration: '0.5' }, buttons: { Apply: 'ok', Cancel: 'ok' } },
    out: { on: 'File > Export Audio', title: 'Export Audio', fields: { 'File Name': 'talk' }, buttons: { Export: 'ok', Cancel: 'ok' } },
  },
  keys: { 'ctrl+a': '' },
};
const calc = () => ({
  program: 'LibreOffice Calc', exe: 'soffice', name: 'costs.ods', bar: menusOfOffice('calc'),
  windows: {
    sort: { on: 'Data > Sort', title: 'Sort', fields: { 'Sort Key 1': 'Column A', Descending: false }, buttons: OK },
    sub: { on: 'Data > Subtotals', title: 'Subtotals', fields: { 'Group by': '- none -' }, buttons: OK },
    valid: { on: 'Data > Validity', title: 'Validity', fields: { Allow: 'All values', Minimum: '', Maximum: '' }, buttons: OK },
    pivot: { on: ['Insert > Pivot Table', 'Data > Pivot Table > Insert or Edit'], title: 'Select Source', fields: { 'Current selection': true }, buttons: { OK: 'layout', Cancel: 'ok' } },
    layout: { title: 'Pivot Table Layout', fields: { 'Row Fields': '', 'Data Fields': '' }, buttons: OK },
    pdf: { on: 'File > Export as PDF', title: 'PDF Options', fields: { Pages: '' }, buttons: { Export: 'ok', Cancel: 'ok' } },
  },
});
const writer = () => ({
  program: 'LibreOffice Writer', exe: 'soffice', name: 'letter.odt', bar: menusOfOffice('writer'),
  windows: {
    toc: { on: 'Insert > Table of Contents and Index > Table of Contents, Index or Bibliography', title: 'Table of Contents, Index or Bibliography', fields: { Title: 'Table of Contents', 'Evaluate up to level': '10' }, buttons: OK },
    page: { on: 'Insert > Page Number', title: 'Page Number Wizard', fields: { Position: 'Bottom of Page (Footer)', Alignment: 'Center', 'Include page total': false }, buttons: OK },
    cols: { on: 'Format > Columns', title: 'Columns', fields: { Columns: '1', Spacing: '0.20"' }, buttons: OK },
    mark: { on: 'Format > Watermark', title: 'Watermark', fields: { Text: '', Transparency: '50%' }, buttons: OK },
    style: { on: 'Format > Page Style', title: 'Page Style: Default Page Style', fields: { Left: '0.79"', Right: '0.79"' }, buttons: OK },
    pdf: { on: 'File > Export As > Export as PDF', title: 'PDF Options', fields: { Pages: '' }, buttons: { Export: 'ok', Cancel: 'ok' } },
  },
});

const menu = (at, way, words, more) => ({ at, does: 'menu', path: way.split(' > '), label: way.split(' > ').at(-1), words, ...more });
const press = (at, label, words, more) => ({ at, does: 'press', label, words, ...more });
const set = (at, label, value, words, more) => ({ at, does: 'set', label, value, words, ...more });
const hand = (at, words) => ({ at, does: 'hand', label: '', words });
/**
 * Each: { title, world, version, old, said: [[second, words]], steps as one who reads right would list them, now: where a
 * thing of the video is in this version, want: what has to have been done in the end }
 */
exports.tutorials = () => [
  { title: 'Brighten and crop a photo', world: GIMP, version: '3.0', said: [[3, 'hey everyone today a really quick one'], [20, 'draw a box around what you want to keep'], [27, 'then go to image and click crop to selection'], [38, 'next go to colors brightness contrast'], [46, 'I set the brightness to 25 that looks good to me'], [55, 'and click ok'], [63, 'to save it go to file export as'], [70, 'type in a name and click export'], [77, 'I leave the quality at 85 and click export again']],
    steps: [hand(20, 'Draw a box around what you want to keep'), menu(27, 'Image > Crop to Selection', 'Cut the photo to the box'), menu(38, 'Colors > Brightness-Contrast', 'Open brightness and contrast', { see: ['Brightness'] }), set(46, 'Brightness', '25', 'Make it brighter', { taste: true, why: 'it depends on your photo' }), press(55, 'OK', 'Close it'), menu(63, 'File > Export As', 'Save it as a picture', { see: ['Export Image'] }), press(70, 'Export', 'Go on to the quality'), set(77, 'Quality', '85', 'Choose the quality'), press(79, 'Export', 'Save it')],
    want: ['press Image > Crop to Selection', 'press Colors > Brightness-Contrast', 'set Brightness 25', 'press OK', 'press File > Export As', 'press Export', 'set Quality 85', 'press Export'] },
  { title: 'Resize and sharpen for the web', world: GIMP, version: '2.8', old: true, said: [[4, 'in gimp 2.8 open your photo'], [15, 'go to image scale image'], [22, 'set the width to 1200 and hit scale'], [36, 'now go to filters enhance sharpen'], [45, 'set the sharpness to 40 and click ok']],
    steps: [menu(15, 'Image > Scale Image', 'Open the size', { see: ['Width'] }), set(22, 'Width', '1200', 'Make it 1200 wide'), press(25, 'Scale', 'Do it'), menu(36, 'Filters > Enhance > Sharpen', 'Open the sharpening', { meaning: 'makes edges crisper', see: ['Sharpness'] }), set(45, 'Sharpness', '40', 'Sharpen it', { taste: true, why: 'more looks harsh' }), press(48, 'OK', 'Close it')],
    now: { Sharpen: 'Filters > Enhance > Sharpen (Unsharp Mask)', Sharpness: 'Amount' },
    want: ['press Image > Scale Image', 'set Width 1200', 'press Scale', 'press Filters > Enhance > Sharpen (Unsharp Mask)', 'set Amount 40', 'press OK'] },
  { title: 'Make a background see-through', world: GIMP, version: '2.99', said: [[10, 'first right go to layer transparency add alpha channel'], [22, 'now go to colors color to alpha'], [31, 'and press ok the white is gone'], [40, 'I add a drop shadow under filters light and shadow drop shadow'], [49, 'set the opacity to 0.3 and click ok']],
    steps: [menu(10, 'Layer > Transparency > Add Alpha Channel', 'Let the layer be see-through'), menu(22, 'Colors > Color to Alpha', 'Take out the white', { see: ['Transparency threshold'] }), press(31, 'OK', 'Take it'), menu(40, 'Filters > Light and Shadow > Drop Shadow', 'Add a shadow', { see: ['Opacity'] }), set(49, 'Opacity', '0.3', 'Make the shadow light', { taste: true, why: 'how strong you like it' }), press(53, 'OK', 'Close it')],
    want: ['press Layer > Transparency > Add Alpha Channel', 'press Colors > Color to Alpha', 'press OK', 'press Filters > Light and Shadow > Drop Shadow', 'set Opacity 0.3', 'press OK'] },
  { title: 'Turn a scan into a vector', world: INKSCAPE, version: '0.92', old: true, said: [[8, 'click on your picture'], [14, 'go to path trace bitmap'], [21, 'I set the threshold to 0.5'], [27, 'then hit ok and close the window'], [40, 'and now go to file export png image'], [48, 'set the width to 1024 and press export']],
    steps: [hand(8, 'Click on your picture'), menu(14, 'Path > Trace Bitmap', 'Open the tracing', { see: ['Threshold'] }), set(21, 'Threshold', '0.5', 'Choose how much turns black', { taste: true, why: 'it depends on the scan' }), press(27, 'OK', 'Trace it', { meaning: 'starts the tracing' }), press(30, 'Close', 'Close the window'), menu(40, 'File > Export PNG Image', 'Export the picture', { meaning: 'saves as a picture', see: ['Width'] }), set(48, 'Width', '1024', 'Make it 1024 wide'), press(51, 'Export', 'Save it')],
    now: { OK: 'Apply', 'Export PNG Image': 'File > Export' },
    want: ['press Path > Trace Bitmap', 'set Threshold 0.5', 'press Apply', 'press Close', 'press File > Export', 'set Width 1024', 'press Export'] },
  { title: 'Put an outline around text', world: INKSCAPE, version: '1.3', said: [[5, 'click your text'], [11, 'go to path object to path'], [18, 'then press control d to duplicate it'], [25, 'go to path outset'], [31, 'open object fill and stroke'], [38, 'I set the opacity to 80'], [45, 'and go to object lower to bottom']],
    steps: [hand(5, 'Click your text'), menu(11, 'Path > Object to Path', 'Turn the text into shapes'), { at: 18, does: 'key', label: '', value: 'ctrl+d', words: 'Make a copy of it' }, menu(25, 'Path > Outset', 'Make the copy larger'), menu(31, 'Object > Fill and Stroke', 'Open the colors', { see: ['Opacity'] }), set(38, 'Opacity', '80', 'Make it a little see-through', { taste: true, why: 'your look' }), menu(45, 'Object > Lower to Bottom', 'Put it behind the text')],
    want: ['press Path > Object to Path', 'key ctrl+d', 'press Path > Outset', 'press Object > Fill and Stroke', 'set Opacity 80', 'press Object > Lower to Bottom'], keys: { 'ctrl+d': '' } },
  { title: 'Center a logo on the page', world: INKSCAPE, version: '1.4', said: [[6, 'go to edit select all'], [12, 'go to object group'], [18, 'then object align and distribute'], [26, 'click center on vertical axis'], [31, 'and center on horizontal axis'], [40, 'finally edit resize page to selection']],
    steps: [menu(6, 'Edit > Select All', 'Take all of it'), menu(12, 'Object > Group', 'Make it one thing'), menu(18, 'Object > Align and Distribute', 'Open the aligning', { see: ['Center on vertical axis'] }), press(26, 'Center on vertical axis', 'Center it sideways'), press(31, 'Center on horizontal axis', 'Center it up and down'), menu(40, 'Edit > Resize Page to Selection', 'Fit the page to it')],
    want: ['press Edit > Select All', 'press Object > Group', 'press Object > Align and Distribute', 'press Center on vertical axis', 'press Center on horizontal axis', 'press Edit > Resize Page to Selection'] },
  { title: 'Take the hiss out of a recording', world: AUDACITY, version: '2.3', old: true, said: [[7, 'mark a second where nobody talks'], [14, 'go to effect noise reduction'], [20, 'click get noise profile'], [27, 'now press control a to select everything'], [33, 'and go to effect noise reduction again'], [39, 'set the noise reduction to 12 and click ok'], [52, 'then file export export as mp3'], [58, 'and press save']],
    steps: [hand(7, 'Mark a second where nobody talks'), menu(14, 'Effect > Noise Reduction', 'Open the noise reduction', { see: ['Get Noise Profile'] }), press(20, 'Get Noise Profile', 'Let it learn the hiss'), { at: 27, does: 'key', label: '', value: 'ctrl+a', words: 'Take all of it' }, menu(33, 'Effect > Noise Reduction', 'Open it again', { see: ['Get Noise Profile'] }), set(39, 'Noise reduction', '12', 'How much hiss goes', { taste: true, why: 'more makes voices thin' }), press(43, 'OK', 'Do it'), menu(52, 'File > Export > Export as MP3', 'Save it as MP3', { meaning: 'saves the sound', see: ['Export Audio'] }), press(58, 'Save', 'Save it', { meaning: 'writes the file' })],
    now: { 'Noise Reduction': 'Effect > Noise Removal and Repair > Noise Reduction', 'Noise reduction': 'Noise reduction (dB)', 'Export as MP3': 'File > Export Audio', Save: 'Export' },
    want: ['press Effect > Noise Removal and Repair > Noise Reduction', 'press Get Noise Profile', 'key ctrl+a', 'press Effect > Noise Removal and Repair > Noise Reduction', 'set Noise reduction (dB) 12', 'press OK', 'press File > Export Audio', 'press Export'] },
  { title: 'Make a voice louder and even', world: AUDACITY, version: '3.4', said: [[9, 'press control a'], [15, 'go to effect volume and compression compressor'], [24, 'set the threshold to minus 18 and click apply'], [35, 'then go to effect volume and compression normalize'], [43, 'set normalize peak amplitude to minus 1'], [50, 'and click apply']],
    steps: [{ at: 9, does: 'key', label: '', value: 'ctrl+a', words: 'Take all of it' }, menu(15, 'Effect > Volume and Compression > Compressor', 'Open the compressor', { see: ['Threshold'] }), set(24, 'Threshold', '-18', 'Where it begins to work', { taste: true, why: 'how loud you spoke' }), press(28, 'Apply', 'Do it'), menu(35, 'Effect > Volume and Compression > Normalize', 'Open the normalizing', { see: ['Normalize peak amplitude to'] }), set(43, 'Normalize peak amplitude to', '-1', 'Leave a little room at the top'), press(50, 'Apply', 'Do it')],
    now: { Threshold: 'Threshold (dB)' },
    want: ['key ctrl+a', 'press Effect > Volume and Compression > Compressor', 'set Threshold (dB) -18', 'press Apply', 'press Effect > Volume and Compression > Normalize', 'set Normalize peak amplitude to -1', 'press Apply'] },
  { title: 'Cut the pauses out of a talk', world: AUDACITY, version: '3.2', said: [[6, 'go to select all'], [12, 'open effect special truncate silence'], [20, 'I put the duration to 0.3'], [28, 'press apply'], [36, 'now tracks mix mix stereo down to mono'], [44, 'and file export audio export']],
    steps: [menu(6, 'Select > All', 'Take all of it'), menu(12, 'Effect > Special > Truncate Silence', 'Open the pauses', { see: ['Duration'] }), set(20, 'Duration', '0.3', 'How long a pause may stay', { taste: true, why: 'how fast you want it' }), press(28, 'Apply', 'Do it'), menu(36, 'Tracks > Mix > Mix Stereo Down to Mono', 'Make it one channel'), menu(44, 'File > Export Audio', 'Save it', { see: ['Export Audio'] }), press(47, 'Export', 'Write the file')],
    want: ['press Select > All', 'press Effect > Special > Truncate Silence', 'set Duration 0.3', 'press Apply', 'press Tracks > Mix > Mix Stereo Down to Mono', 'press File > Export Audio', 'press Export'] },
  { title: 'Make a long table easy to read', world: calc(), version: '7.5', said: [[8, 'go to view freeze cells freeze first row'], [17, 'then data auto filter'], [25, 'go to data sort'], [31, 'tick descending and click ok'], [42, 'and file export as pdf'], [49, 'click export']],
    steps: [menu(8, 'View > Freeze Cells > Freeze First Row', 'Keep the first row in view'), menu(17, 'Data > AutoFilter', 'Put a filter on each column'), menu(25, 'Data > Sort', 'Open the sorting', { see: ['Descending'] }), set(31, 'Descending', 'on', 'Largest first'), press(34, 'OK', 'Sort it'), menu(42, 'File > Export as PDF', 'Open the PDF', { see: ['PDF Options'] }), press(49, 'Export', 'Write it')],
    want: ['press View > Freeze Cells > Freeze First Row', 'press Data > AutoFilter', 'press Data > Sort', 'set Descending on', 'press OK', 'press File > Export as PDF', 'press Export'] },
  { title: 'Sum up a table by month', world: calc(), version: '24.8', said: [[9, 'click insert pivot table'], [16, 'keep current selection and press ok'], [28, 'I put month into row fields'], [35, 'and amount into the data fields'], [44, 'click ok']],
    steps: [menu(9, 'Insert > Pivot Table', 'Start a pivot table', { see: ['Select Source'] }), press(16, 'OK', 'Take what is marked', { see: ['Pivot Table Layout'] }), set(28, 'Row Fields', 'Month', 'One row for each month'), set(35, 'Data Fields', 'Amount', 'Add up the amounts'), press(44, 'OK', 'Make it')],
    want: ['press Insert > Pivot Table', 'press OK', 'set Row Fields Month', 'set Data Fields Amount', 'press OK'] },
  { title: 'Allow only numbers in a column', world: calc(), version: '24.2', said: [[7, 'mark the column'], [13, 'go to data validity'], [20, 'set allow to whole numbers'], [28, 'set the minimum to 1 and the maximum to 31'], [39, 'and click ok'], [47, 'then protect it under tools protect sheet']],
    steps: [hand(7, 'Mark the column'), menu(13, 'Data > Validity', 'Open the rules', { see: ['Validity'] }), set(20, 'Allow', 'Whole Numbers', 'Only whole numbers'), set(28, 'Minimum', '1', 'From 1'), set(31, 'Maximum', '31', 'up to 31'), press(39, 'OK', 'Take it'), menu(47, 'Tools > Protect Sheet', 'Protect the sheet')],
    want: ['press Data > Validity', 'set Allow Whole Numbers', 'set Minimum 1', 'set Maximum 31', 'press OK', 'press Tools > Protect Sheet'] },
  { title: 'Add a table of contents', world: writer(), version: '7.6', said: [[10, 'go to insert table of contents and index'], [14, 'and choose table of contents index or bibliography'], [24, 'type Contents as the title'], [32, 'set evaluate up to level to 2'], [40, 'and hit ok']],
    steps: [menu(10, 'Insert > Table of Contents and Index > Table of Contents, Index or Bibliography', 'Open the contents', { see: ['Evaluate up to level'] }), set(24, 'Title', 'Contents', 'Name it', { taste: true, why: 'your own heading' }), set(32, 'Evaluate up to level', '2', 'Only two levels'), press(40, 'OK', 'Put it in')],
    want: ['press Insert > Table of Contents and Index > Table of Contents, Index or Bibliography', 'set Title Contents', 'set Evaluate up to level 2', 'press OK'] },
  { title: 'Number the pages', world: writer(), version: '24.2', said: [[8, 'open insert page number'], [16, 'set the alignment to right'], [24, 'tick include page total'], [30, 'click ok'], [39, 'then go to format page'], [46, 'set left to 1 inch and click ok']],
    steps: [menu(8, 'Insert > Page Number', 'Open the page numbers', { see: ['Alignment'] }), set(16, 'Alignment', 'Right', 'On the right', { taste: true, why: 'where you like it' }), set(24, 'Include page total', 'on', 'Say how many there are'), press(30, 'OK', 'Put them in'), menu(39, 'Format > Page', 'Open the page', { meaning: 'margins and size of the page', see: ['Left'] }), set(46, 'Left', '1"', 'A wider margin'), press(49, 'OK', 'Take it')],
    now: { Page: 'Format > Page Style' },
    want: ['press Insert > Page Number', 'set Alignment Right', 'set Include page total on', 'press OK', 'press Format > Page Style', 'set Left 1"', 'press OK'] },
  { title: 'A draft in two columns', world: writer(), version: '24.2', said: [[9, 'go to format columns'], [15, 'set columns to 2 and press ok'], [26, 'next format watermark'], [33, 'the text is Draft'], [41, 'click ok'], [50, 'go to file export as export as pdf'], [57, 'and click export']],
    steps: [menu(9, 'Format > Columns', 'Open the columns', { see: ['Spacing'] }), set(15, 'Columns', '2', 'Two of them'), press(18, 'OK', 'Take it'), menu(26, 'Format > Watermark', 'Open the watermark', { see: ['Watermark'] }), set(33, 'Text', 'Draft', 'Write what stands there', { taste: true, why: 'your own word' }), press(41, 'OK', 'Put it in'), menu(50, 'File > Export As > Export as PDF', 'Open the PDF', { see: ['PDF Options'] }), press(57, 'Export', 'Write it')],
    want: ['press Format > Columns', 'set Columns 2', 'press OK', 'press Format > Watermark', 'set Text Draft', 'press OK', 'press File > Export As > Export as PDF', 'press Export'] },
];
/** Five more, written after everything had been set right for those above, each for an older version: they were run once before anything else was changed. */
exports.later = () => [
  { title: 'Soften a portrait', world: { ...GIMP, windows: { ...GIMP.windows, blur: { on: 'Filters > Blur > Gaussian Blur', head: 'Gaussian Blur', fields: { 'Size X': '1.50', 'Size Y': '1.50' }, buttons: OK }, stretch: { on: 'Colors > Auto > Stretch Contrast', head: 'Stretch Contrast', fields: { 'Keep colors': true }, buttons: OK } } }, version: '2.8', old: true, said: [[6, 'go to layer duplicate layer'], [13, 'then filters blur gaussian blur'], [20, 'put the horizontal blur radius to 8'], [27, 'and ok'], [35, 'now colors auto normalize'], [44, 'and file export']],
    steps: [menu(6, 'Layer > Duplicate Layer', 'Make a copy of the layer'), menu(13, 'Filters > Blur > Gaussian Blur', 'Open the blur', { see: ['Horizontal'] }), set(20, 'Horizontal', '8', 'How soft it gets', { taste: true, why: 'it depends on the size of the photo' }), press(27, 'OK', 'Do it'), menu(35, 'Colors > Auto > Normalize', 'Use the whole range of light', { meaning: 'stretches the contrast' }), menu(44, 'File > Export', 'Save the picture', { see: ['Export Image'] })],
    now: { Horizontal: 'Size X', Normalize: 'Colors > Auto > Stretch Contrast', Export: 'File > Export As' },
    want: ['press Layer > Duplicate Layer', 'press Filters > Blur > Gaussian Blur', 'set Size X 8', 'press OK', 'press Colors > Auto > Stretch Contrast', 'press File > Export As'] },
  { title: 'A code to scan', world: { ...INKSCAPE, windows: { ...INKSCAPE.windows, qr: { on: 'Extensions > Render > Barcode > QR Code', title: 'QR Code', fields: { Text: 'www.inkscape.org' }, buttons: { Apply: 'ok', Close: 'ok' } } } }, version: '0.92', old: true, said: [[7, 'extensions render barcode qr code'], [15, 'type your address as the text'], [22, 'click apply'], [30, 'now path union'], [38, 'then file export png image'], [46, 'put the dpi at 300 and export']],
    steps: [menu(7, 'Extensions > Render > Barcode > QR Code', 'Open the codes', { see: ['Text'] }), set(15, 'Text', 'example.com', 'What it says', { taste: true, why: 'your address' }), press(22, 'Apply', 'Draw it'), menu(30, 'Path > Union', 'Make it one shape'), menu(38, 'File > Export PNG Image', 'Export the picture', { see: ['DPI'] }), set(46, 'DPI', '300', 'Fine enough to print'), press(49, 'Export', 'Save it')],
    now: { 'Export PNG Image': 'File > Export' },
    want: ['press Extensions > Render > Barcode > QR Code', 'set Text example.com', 'press Apply', 'press Path > Union', 'press File > Export', 'set DPI 300', 'press Export'] },
  { title: 'Warm up a voice', world: { ...AUDACITY, windows: { ...AUDACITY.windows, bass: { on: 'Effect > EQ and Filters > Bass and Treble', head: 'Bass and Treble', fields: { 'Bass (dB)': '0', 'Treble (dB)': '0' }, buttons: { Apply: 'ok', Cancel: 'ok' } } } }, version: '2.4', old: true, said: [[8, 'effect bass and treble'], [15, 'set the bass to 3'], [22, 'hit apply'], [31, 'go to effect fade in'], [40, 'and effect normalize'], [47, 'click ok']],
    steps: [menu(8, 'Effect > Bass and Treble', 'Open bass and treble', { see: ['Bass'] }), set(15, 'Bass', '3', 'A little more bass', { taste: true, why: 'your voice' }), press(22, 'Apply', 'Do it'), menu(31, 'Effect > Fade In', 'Fade in the start'), menu(40, 'Effect > Normalize', 'Open the normalizing', { see: ['Remove DC offset'] }), press(47, 'OK', 'Do it')],
    now: { Bass: 'Bass (dB)', OK: 'Apply' },
    want: ['press Effect > EQ and Filters > Bass and Treble', 'set Bass (dB) 3', 'press Apply', 'press Effect > Fading > Fade In', 'press Effect > Volume and Compression > Normalize', 'press Apply'] },
  { title: 'A second sheet with a heading', world: calc(), version: '4.4', old: true, said: [[8, 'go to insert sheet'], [16, 'now mark the cells'], [22, 'go to format merge cells merge and center cells'], [31, 'then insert rows'], [40, 'and format page']],
    steps: [menu(8, 'Insert > Sheet', 'Add a sheet', { meaning: 'inserts a sheet' }), hand(16, 'Mark the cells'), menu(22, 'Format > Merge Cells > Merge and Center Cells', 'Make one wide cell'), menu(31, 'Insert > Rows', 'Add a row', { meaning: 'inserts a row above' }), menu(40, 'Format > Page', 'Open the page', { meaning: 'margins and size of the page' })],
    now: { Sheet: 'Sheet > Insert Sheet', Rows: 'Sheet > Insert Rows > Rows Above', Page: 'Format > Page Style' },
    want: ['press Sheet > Insert Sheet', 'press Format > Merge and Unmerge Cells > Merge and Center Cells', 'press Sheet > Insert Rows > Rows Above', 'press Format > Page Style'] },
  { title: 'A letter with a table', world: writer(), version: '4.4', old: true, said: [[8, 'go to table insert table'], [17, 'then insert fields page number'], [26, 'now format bullets and numbering'], [35, 'and file export as pdf'], [43, 'press export']],
    steps: [menu(8, 'Table > Insert > Table', 'Put in a table', { meaning: 'inserts a table' }), menu(17, 'Insert > Fields > Page Number', 'Put in the number of the page'), press(20, 'OK', 'Take it'), menu(26, 'Format > Bullets and Numbering', 'Open the lists'), menu(35, 'File > Export as PDF', 'Open the PDF', { see: ['PDF Options'] }), press(43, 'Export', 'Write it')],
    now: { Table: 'Table > Insert Table' },
    want: ['press Table > Insert Table', 'press Insert > Page Number', 'press OK', 'press Format > Bullets and Numbering', 'press File > Export As > Export as PDF', 'press Export'] },
];
exports.menusOfOffice = menusOfOffice;
