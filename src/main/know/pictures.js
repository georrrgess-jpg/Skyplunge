'use strict';
// Photos, drawings and design: Photoshop and its neighbours, worked in their own windows on Windows. A line goes along only with a
// request about that, so each pattern is kept narrow. What costs credits or cannot be taken back says so.
// Whole designs made without any program are the tool ../craft/tools/picture.js, not this.
const { titled } = require('./where');

const inClassic = (w) => !w || titled(/\bClassic\b|\.lrcat\b/i)(w); // both Lightrooms are lightroom.exe
const inCloud = (w) => !!w && !inClassic(w);

const BACKGROUND = '(?:back ?ground|backdrop)';
const GONE = '(?:remove|delete|erase|take (?:out|away|off)|get rid of|cut (?:out|away)|clear|no|without|clean up)';
const THING = '(?:person|people|man|woman|guy|girl|boy|dog|cat|bird|car|object|thing|product|sign|wires?|cables?|power lines?|tourists?|bystanders?|strangers?|photo ?bomber|logo|watermark|text|date stamp|bin|trash can|tree|pole|branch|crowd|shadow|reflection|glare|stain)';
const re = (s) => new RegExp(s, 'i');

const photoshop = [
  // cutting out
  [/\b(?:hair|fur|fluffy|feathers?)\b(?!.*\bcolou?r)/i, 'Hair and fur: `menu Select > Subject`, key ctrl+alt+r, press Refine Hair. Set Output To: New Layer with Layer Mask, OK. A coloured fringe left: tick Decontaminate Colors there. Look at it on a dark and on a light background.'],
  [re(`\\b(?:change|replace|swap|put|make|turn|new|different|another|white|black|blue|green|red|plain|solid)\\b.*\\b${BACKGROUND}(?! (?:layer|blur))|\\b${BACKGROUND}\\b.*\\b(?:colou?r|white|black|blue|green|red|grey|gray|pink|yellow|to an?)\\b`), 'New background: press Remove Background in Properties (it makes a mask), then `menu Layer > New Fill Layer > Solid Color`, OK, pick, OK, and key ctrl+[ until it lies below. A picture instead: `menu File > Place Embedded`, enter, the same.', null, re(`\\b(?:blur|remove|delete|cut)\\w*\\b.*\\b${BACKGROUND}|\\btransparent\\b|\\bblur\\w*|\\bout of focus\\b`)],
  [re(`\\b${GONE}\\b.*\\b${BACKGROUND}|\\bcut (?:it|him|her|this|that|them|me|the \\w+) out\\b|\\bcut ?-?out\\b|\\bisolate\\b|\\b${BACKGROUND} (?:gone|away|off|out(?! of focus))\\b|\\bmake .*${BACKGROUND} transparent`), 'Background away: select the photo’s layer, press Remove Background in Properties (under Quick Actions). It only hides it with a mask: paint on the mask with white to bring back, black to hide. Keep it see-through: export as PNG.'],
  [/\bsky\b/i, 'Sky: `menu Edit > Sky Replacement`, pick a sky, move Shift Edge and Fade Edge until the line looks right, Output To New Layers, OK. The light of the ground is matched too. No credits.'],
  [/\bselect (?:the |only |just )?(?!all\b|every|layers?\b|the layers?\b|this layer)\w+|\bselection\b/i, 'Selecting: `menu Select > Subject` for who or what is in front; for one thing key w, then drag a frame around it (Object Selection). shift adds, alt takes away. key ctrl+shift+i turns it round, ctrl+d ends it.', null, /\bselect (?:the )?(?:whole|entire|font)/i],
  // size and shape
  [/\b(?:all|every|each|many|lots of|whole folder|batch|hundred|\d{2,}) ?(?:of )?(?:the |my |these )?(?:photos|pictures|images|files|jpe?gs|picture|photo|image)?\b.*\b(?:at once|folder|batch|resize|convert|same)\b|\bbatch\b|\b(?:resiz\w*|convert|export|scale|rename|edit|save) (?:all|every|each|these \d+|a whole folder)\b(?! (?:the |my )?layers?)/i, 'Many files: `menu File > Scripts > Image Processor` resizes and converts a whole folder. For other steps record an action first (alt+f9), then `menu File > Automate > Batch`. Always another folder as the destination.'],
  [/\bcrop\b|\b(?:picture|photo|image|it|this) square\b|\b\d ?(?::|by|to) ?\d\b(?=.*\b(?:ratio|format|crop|instagram))|\bcut off the (?:edges?|sides?|top|bottom)\b|\btrim\b/i, 'Crop: key c, choose the ratio at the left of the options bar (4 : 5, 1 : 1; type others into the two boxes), untick Delete Cropped Pixels so that nothing is lost, drag the frame, enter. `menu Image > Trim` cuts empty edges.'],
  [/\bstraighten|\b(?:crooked|tilted|slanted|not (?:level|straight))\b|\b(?:level|fix) the horizon|\bhorizon\b/i, 'Straighten: key c, press Straighten in the options bar, drag along the horizon or an upright edge, enter. Content-Aware or Generative Expand in Fill would fill the corners; the second may cost credits.'],
  [/\bperspective|\bkeystone|\b(?:buildings?|walls?|lines?) (?:is|are|looks?|lean\w*|fall\w*)|\bfrom the side\b.*\bflat\b/i, 'Perspective: `menu Edit > Perspective Warp`, lay a grid over each side, press Warp in the options bar, drag the pins, enter. For a photographed page: hold down Crop in the tools, Perspective Crop Tool, a corner on each corner, enter.'],
  [/\b(?:canvas|more (?:room|space) (?:around|at|on)|add (?:a )?(?:margin|space around))\b/i, 'Canvas: key ctrl+alt+c, tick Relative for “so much more”, choose the Anchor (the side that stays), OK. It adds empty room; the picture keeps its size.'],
  [/\b(?:extend|expand|uncrop|widen|make .* wider)\b/i, 'Extend the picture: key c, drag the frame beyond the edge, Fill: Generative Expand, enter, Generate. Costs credits, so ask first. For plain edges Fill: Content-Aware does it without.'],
  [/\b(?:upscale|enlarge|low res\w*|higher resolution|pixelated|too small to print)\b/i, 'Enlarge: key ctrl+alt+i, tick Resample, choose Preserve Details 2.0, `set Width: ...`, OK; good up to about twice. `menu Image > Generative Upscale` does more, as a new file, but costs credits: ask first.'],
  [/\b(?:flip|mirror)\b|\brotate\b|\bturn it (?:left|right|upside)/i, 'Turn or mirror: one layer `menu Edit > Transform > Flip Horizontal` (or Rotate 90 Clockwise); everything `menu Image > Image Rotation`. Freely: key ctrl+t, drag outside a corner, enter.'],
  // files
  [/\bsmall(?:er)? (?:jpe?g|file)|\b(?:save|export|download|send) .*\bjpe?gs?\b|\bas an? jpe?g\b|\bfile (?:is )?too (?:big|large)\b|\bunder \d+ ?(?:kb|mb)\b/i, 'Small JPG: key ctrl+alt+shift+w, Format JPG, Quality 5 or 6 of 7 (75% in old ones), Width 2000 px or what is needed, tick Convert to sRGB, press Export. The size it will have is shown under the preview. The PSD stays.'],
  [/\bpng\b|\btransparent|\bsee-?through/i, 'Transparent PNG: hide the background layer (its eye), so that a checkered pattern shows; key ctrl+alt+shift+w, Format PNG, tick Transparency, press Export. JPG cannot be transparent.', null, /\bas (?:a )?gif|animat/i],
  [/\bfor (?:the )?(?:web|website|internet|instagram|email|e-mail)\b|\bresiz|\bimage size\b|\b(?:make|scale) (?:this|the|it) ?(?:picture|image|photo)? ?(?:smaller|down)\b|\b\d{3,4} ?(?:px|pixels)\b/i, 'Size: key ctrl+alt+i, unit Pixels, `set Width: 1600`, Resample ticked, OK; long side 1600 to 2000 for a website, 1080 wide for Instagram. Then export with ctrl+alt+shift+w, so that the original stays: never ctrl+s over it.'],
  [/\bbleed\b|\bpdf\b|\bfor (?:the )?print(?:er|ing|s)?\b|\bprint shop\b/i, 'PDF for print: 300 ppi, and the background 3 mm over each edge (ctrl+alt+c, Relative, +6 mm both ways). key ctrl+alt+s, Format Photoshop PDF, Save, preset High Quality Print or the shop’s PDF/X. It sets no trim box: tell the shop the 3 mm.'],
  [/\bcmyk\b/i, 'CMYK: first save a copy (ctrl+alt+s), as bright colours are lost for good. key ctrl+y only shows how it would print. Then `menu Edit > Convert to Profile`, choose the print shop’s profile. Many shops prefer RGB: ask.'],
  [/\bcolou?r profile|\bsrgb\b|\badobe rgb\b|\bcolou?rs? (?:look|are) (?:different|wrong|dull|off) (?:in|on|after|online)/i, 'Colour profile: `menu Edit > Convert to Profile`, sRGB IEC61966-2.1, OK keeps the look; that is right for screens. Assign Profile changes the look: only when a profile is missing or wrong.'],
  [/\bartboards?\b/i, 'Artboards: `menu Layer > New > Artboard`, choose a preset or type the size. All out at once: `menu File > Export > Artboards to Files`. Layers dragged onto one belong to it.'],
  [/\bcontact sheet|\bthumbnails? of all|\boverview of (?:all )?(?:the |my )?(?:photos|pictures)/i, 'Contact sheet: `menu File > Automate > Contact Sheet II`, press Choose for the folder, set columns and rows, tick Use Filename As Caption, OK. It takes a while; touch nothing meanwhile.'],
  [/\b(?:actions?|record (?:the |these |my )?steps|macro)\b/i, 'Action: key alt+f9, press Create new action, name it, press Record, do the steps once, press Stop. Play it on another picture with Play. Undo of a whole action: Window, History.'],
  [/\b(?:gif|animat\w+|frame by frame|timeline)\b/i, 'GIF: each frame on a layer. `menu Window > Timeline`, press Create Frame Animation, in the panel’s menu Make Frames From Layers, set the time under the frames. key ctrl+alt+shift+s, GIF, Looping Options Forever, press Save.'],
  [/\b(?:crash\w*|recover|unsaved|lost my (?:work|file)|auto ?save|didn[’']?t save)\b/i, 'After a crash: start Photoshop again, it opens what it could save as “Recovered”; save that at once under a new name. Else look in %AppData%\\Adobe, the folder of that version, AutoRecover, and copy, never move. What was closed without saving is gone.'],
  // light and colour
  [/\bwhite balance|\b(?:too|looks?) (?:yellow|orange|blue|green|warm|cold)\b|\bcolou?r cast\b|\b(?:yellow|orange|blue|green) (?:tint|cast|tinge)\b/i, 'White balance: `menu Filter > Convert for Smart Filters`, key ctrl+shift+a (Camera Raw), under Color take the pipette and click something that should be neutral grey, or set White balance Auto; OK. Quick: key ctrl+shift+b.'],
  [/\bblack (?:and|&) white\b|\bmonochrome\b|\bgr[ea]y ?scale\b|\bb&w\b/i, 'Black and white: `menu Layer > New Adjustment Layer > Black & White`, OK, then press Auto and move the colours: Reds make skin lighter, Blues the sky darker. The colours stay underneath.'],
  [/\bteeth\b/i, 'Teeth: zoom in with z and a click, select them with the Quick Selection Tool. `menu Layer > New Adjustment Layer > Hue/Saturation`, OK, choose Yellows, Saturation about -50, then Master, Lightness +5 to +10. Stop before they glow.'],
  [/\b(?:change|make|turn|paint|recolou?r|give)\b.*\b(?:colou?r|red|blue|green|yellow|pink|purple|orange|black|white)\b.*|\brecolou?r/i, 'Another colour for one thing: select it (key w, drag a frame around it), `menu Layer > New Adjustment Layer > Hue/Saturation`, OK, move Hue. For something white, grey or black tick Colorize first. The mask keeps it to that thing.', null, /\b(?:text|title|font|letters?|headline|background|backdrop|teeth|sky|gradient)\b/i],
  [/\b(?:brighten|brighter|too dark|under ?exposed|darken|too bright|over ?exposed|lighter|more light|contrast|flat|dull|exposure|shadows? (?:up|lighter|too dark))\b/i, 'Light: `menu Layer > New Adjustment Layer > Curves`, OK, drag the middle of the line up (brighter) or down, a slight S for contrast. Only dark parts: `menu Image > Adjustments > Shadows/Highlights` on a copy (ctrl+j).', null, /\bdouble exposure/i],
  [/\bmatch (?:the )?colou?rs?|\b(?:same|matching) (?:colou?rs?|look|light|tone)\b|\blooks? pasted\b|\bfit (?:in|into) the (?:scene|background)|\bharmoni[sz]e\b/i, 'Match colours: ctrl+j, `menu Image > Adjustments > Match Color`, Source: the other open picture, Fade to soften, OK. Harmonize in the bar under the picture fits a cut-out into its scene, light and shadow too, but costs credits: ask first.'],
  [/\b(?:vibran\w*|saturat\w*|vivid|pop|colou?rful|washed ?out|(?:warmer|cooler) colou?rs|colou?rs? (?:warmer|cooler|stronger|weaker))\b/i, 'Stronger colours: `menu Layer > New Adjustment Layer > Vibrance`, OK, Vibrance +20 to +40 spares the skin, Saturation hardly. Warmer or cooler: Photo Filter in the same menu, Density about 20%.', null, /\bpop music\b|\bpop ?-?up\b/i],
  [/\bsepia\b|\b(?:vintage|retro|faded|old(?:er)?|film) (?:look|style|effect|photo effect)\b|\blook (?:old|vintage|retro|aged)\b/i, 'Old look: `menu Layer > New Adjustment Layer > Black & White`, OK, tick Tint for sepia. Then a Curves layer with its lower left end drawn up a little (faded blacks) and some grain.'],
  // mending
  [/\bred.?eyes?\b/i, 'Red eyes: hold down the healing tools at j, Red Eye Tool, click each pupil once. If it gets too dark: ctrl+z, lower Darken Amount in the options bar.'],
  [/\b(?:generat(?:e|ive)|add an? \w+ (?:to|into|in) (?:the|this|my) (?:photo|picture|image|scene)|ai)\b/i, 'Generative Fill: draw around the place (key l), a little larger than the thing, `menu Edit > Generative Fill`, say what in a few words, press Generate. Each go costs credits, some models many: confirm with the user first. It lands on a layer of its own.'],
  [/\b(?:pimples?|spots?|blemish\w*|acne|zits?|moles?|scars?|mark on)\b/i, 'Spots: new layer (ctrl+shift+n, enter), hold down the healing tools at j, Spot Healing Brush Tool, tick Sample All Layers, size with [ and ] just over the spot, one click each. Moles and scars belong to the person: only if asked.'],
  [/\bdust\b|\bscratch\w*|\bold (?:photo|picture)\b|\brestore\b/i, 'Dust and scratches: ctrl+j, `menu Filter > Noise > Dust & Scratches`, Radius 2 to 4, Threshold 10 to 20 so that detail stays, OK. Single scratches: Spot Healing Brush at j along the line. Then colour: key ctrl+shift+b.'],
  [re(`\\b${GONE}\\b.*\\b${THING}\\b|\\b(?:content.?aware|remove tool)\\b|\\bsomething out of (?:the|this|my) (?:photo|picture)`), 'Remove something: hold down the tools at j, Remove Tool, tick Sample All Layers, on a new layer paint over it with its shadow; Find distractions takes wires or people. By hand: draw around it (l), `menu Edit > Content-Aware Fill`, OK. No credits for either.'],
  [/\b(?:skin|wrinkles?|retouch|portrait|beauty|face (?:smoother|softer))\b/i, 'Skin, gently: spots with the healing brush on a new layer. Then ctrl+j, key ctrl+shift+a, Texture -10 to -20, OK, alt+click Add layer mask, and paint the skin in with white at 40%. Pores stay; shape, age and skin colour are the person’s own.'],
  [/\bdodge\b|\bburn(?:ing)? (?:in|tool)\b|\bdodge and burn\b|\b(?:lighten|darken) (?:parts|some areas|certain)/i, 'Dodge and burn: key ctrl+shift+n, Mode Overlay, tick Fill with Overlay-neutral color, OK. Key o, Exposure 5 to 10%, large soft brush: brighten strokes with Dodge, alt darkens. Lower the layer’s opacity at the end.'],
  [/\bsharp(?:en|er)?\b|\bblurry\b|\bout of focus photo\b/i, 'Sharpen last, at the final size: `menu Filter > Convert for Smart Filters`, `menu Filter > Sharpen > Unsharp Mask`, Amount about 100, Radius 1, Threshold 2, OK. Look at it with ctrl+1. A really blurred photo does not become sharp.'],
  [/\b(?:nois[ey]|grain\w*|speckles)\b/i, 'Noise: `menu Filter > Convert for Smart Filters`, key ctrl+shift+a, Detail, Luminance 20 to 40, OK; more looks like plastic. Film grain is in the same window under Effects, Grain about 20.'],
  [re(`\\bblur\\w*\\b.*\\b${BACKGROUND}|\\b${BACKGROUND}\\b.*\\bblur|\\b${BACKGROUND}\\b.*\\bout of focus|\\bbokeh\\b|\\bdepth of field\\b|\\bportrait mode\\b`), 'Blurred background: `menu Select > Subject`, key ctrl+j puts them on a layer of their own. Select the layer below, `menu Filter > Convert for Smart Filters`, `menu Filter > Blur > Gaussian Blur`, 8 to 20, OK. A glow around them: Remove Tool there first.'],
  [/\bblur\b|\bpixelate\b|\b(?:hide|censor|cover) (?:the |a |his |her |this )?(?:face|name|number|plate|address)/i, 'Blur a part: select it (m or l), `menu Filter > Blur > Gaussian Blur`, OK. To hide a name, number or face use `menu Filter > Pixelate > Mosaic` with large cells, or better a solid box, and export flat: a PSD still has it underneath.'],
  [/\bvignette|\bdark(?:er)? (?:edges|corners)/i, 'Vignette: `menu Filter > Convert for Smart Filters`, key ctrl+shift+a, Effects, Vignetting -15 to -30, OK. It should be felt, not seen.'],
  [/\bliquify|\b(?:slimmer|thinner|skinnier|bigger (?:eyes|muscles|breasts)|smaller (?:nose|waist)|reshape)\b/i, 'Liquify (ctrl+shift+x, Forward Warp, large brush, small pushes) is for things: a fold in cloth, a bent edge, liquid. Bob does not change the body or face of a person with it; say so and offer light, colour and crop.'],
  [/\bdouble exposure|\btwo (?:photos|pictures) (?:into one|over each other|blended)|\bblend (?:two|the two|both)/i, 'Double exposure: person cut out in front of white, `menu File > Place Embedded` the second picture above, enter, key ctrl+alt+g clips it to the person, then v and shift+alt+s (Screen). Soften with a layer mask and a large black brush.'],
  [/\b(?:put|place|bring|move|paste|add) (?:me|him|her|us|them|the (?:person|man|woman|dog|cat|car|product)) (?:in|on|at|into|onto|in front of|next to)\b|\bmerge (?:the |these |those )?(?:two |2 )?(?:photos|pictures|images)\b|\bcollage\b|\bcomposite\b/i, 'Into another picture: cut out with Remove Background in Properties, drag the layer onto the other file’s tab, ctrl+t for the size, enter, then match light, colour and sharpness and paint a soft shadow on a layer below. Feet need contact with the ground.'],
  [/\bwatermark\b|\bcopyright\b/i, 'Watermark: text or logo on its own layer, white, opacity 20 to 40%, across what matters, not in a corner that can be cropped. For many pictures record it as an action and use `menu File > Automate > Batch`.', null, re(`\\b${GONE}\\b`)],
  [/\bround(?:ed)? (?:the )?corners?\b|\b(?:draw|add|put|make) (?:an? )?(?:\w+ )?(?:circle|rectangle|square|arrow|line|star|triangle)\b(?! crop)/i, 'Shapes: key u, choose Rectangle, Ellipse, Line or Custom Shape by holding it down, Shape in the options bar, set Fill and Stroke, drag (shift keeps it even). Rounded corners: Properties. For a photo: the shape below it, then ctrl+alt+g.'],
  [/\b(?:white|black|thin|thick|colou?red|simple) (?:border|frame)\b|\b(?:border|frame) (?:around|round|to) (?:it|the (?:photo|picture|image)|this)\b|\badd (?:a )?(?:border|frame)\b/i, 'Frame: key ctrl+alt+c, Relative, `set Width: 100`, `set Height: 100` pixels, Canvas extension color White, OK. The picture must be on Background or have a white layer below.'],
  [/\blike (?:a |an )?(?:oil )?(?:painting|drawing|cartoon|sketch|comic)\b|\b(?:cartoon|painting|sketch|comic|watercolou?r) (?:effect|filter|look|style)\b/i, 'Painted look: `menu Filter > Convert for Smart Filters`, then `menu Filter > Filter Gallery` (Poster Edges, Dry Brush, Watercolor), OK; it needs RGB and 8 bits. Oil Paint is under Filter, Stylize.'],
  // text
  [/\b(?:text|words?|title|name|letters?)\b.*\b(?:behind|in ?between)\b/i, 'Text behind somebody: write the text over the photo. Select the photo’s layer, `menu Select > Subject`, key ctrl+j, then ctrl+] until this copy lies above the text. Large letters, and leave enough of them to read.'],
  [/\b(?:text|write|words?|type|title)\b.*\b(?:on|along|around|following) (?:a |the )?(?:path|circle|curve|line|shape|logo|badge)\b/i, 'Text on a path: key u, Ellipse Tool, Path instead of Shape in the options bar, draw (or a line with the pen, p). Key t, click right on the line, type, ctrl+enter. Key a moves it along, or to the inside.'],
  [/\b(?:curved?|arch(?:ed)?|arc|bent|bend|wavy|warp(?:ed)?)\b.*\b(?:text|words?|title|letters?|type)\b|\b(?:text|words?|title|letters?|type)\b.*\b(?:curved?|arch|arc|bent|bend|wavy|warp)\b/i, 'Curved text: select the text layer, `menu Type > Warp Text`, Style Arc or Flag, Bend 20 to 30, OK; it can still be edited. New versions also have Circle, Arch and Bow in Properties under Dynamic Text.'],
  [/\b(?:picture|photo|image|texture|pattern)\b.*\b(?:in|inside|into|within)\b.*\b(?:text|letters?|words?|title|shape)\b|\bclip(?:ping)? mask\b|\btext mask\b/i, 'Picture in letters: very thick text; its layer directly below the photo’s. Select the photo’s layer, key ctrl+alt+g. Move the photo with v until the letters show the best of it. The same key ends it.'],
  [/\b(?:outline|stroke|contour)\b|\bborder (?:on|around|to) (?:the |my )?(?:text|letters?|title|logo|shape)/i, 'Outline: `menu Layer > Layer Style > Stroke`, Size 3 to 8 px, Position Outside, pick the colour, OK. Only the outline: Fill at 0% in the Layers panel, which leaves the style.'],
  [/\b(?:drop )?shadows?\b(?!.*\b(?:up|lighter|too dark|remove))|\bglow\b/i, 'Drop shadow: `menu Layer > Layer Style > Drop Shadow`, Opacity 25 to 40%, Distance small, Size large, so that it is soft; the same Angle for all. For a thing on the ground also a soft dark ellipse under it. Glow is Outer Glow there.'],
  [/\bgradients?\b|\b(?:gold(?:en)?|metallic) (?:text|letters|effect)\b|\b(?:text|letters|title) (?:look )?(?:gold(?:en)?|metallic|silver)\b|\bfade from\b/i, 'Gradient on a layer: `menu Layer > Layer Style > Gradient Overlay`, click the bar for the colours, Angle, OK. As a background: `menu Layer > New Fill Layer > Gradient`. Two near colours look better than five.'],
  [/\bmissing fonts?\b|\bfonts? (?:is|are) missing\b|\byellow triangle\b/i, 'Missing fonts: what Adobe Fonts has comes by itself. For the rest the Type menu has Resolve (or Manage) Missing Fonts. Do not click into such a text before that: it would change its look.'],
  [/\b(?:install|add|new|download(?:ed)?|use (?:my|this)) (?:a |the |this |my |another )?(?:new )?fonts?\b/i, 'New font: right-click the .ttf or .otf file in Explorer, press Install, if the user trusts where it is from; Photoshop finds it without a restart. More are in `menu Type > More from Adobe Fonts`.'],
  [/\b(?:change|edit|fix|correct|replace|bigger|smaller|different|another|add|write|type|colou?r)\b.*\b(?:text|title|headline|words?|letters?|font|date|name)\b|\b(?:text|title|headline|font)\b.*\b(?:bigger|smaller|bold|colou?r|say|red|white|black|blue|green|yellow)\b|\bwrite (?!an? (?:e-?mail|letter|message|report|essay)).*\b(?:on|in|over|under|across|at) (?:the|it|this|top)\b/i, 'Text: v, double-click the letters (or t for new ones), ctrl+a selects all of that layer, type, ctrl+enter ends. Font, size and colour are in Properties while its layer is selected. A picture of letters is no text and cannot be edited.'],
  // layers
  [/\b(?:new|duplicate|copy|delete|rename|hide|show|remove) (?:this |the |a |an? empty |that |my )?(?:new )?(?:empty )?layers?\b|\blayers? (?:up|down|above|below)\b/i, 'Layers: ctrl+shift+n, enter new; ctrl+j copy; delete removes the selected one (nothing may be selected in the picture); double-click its name to rename; the eye hides it; ctrl+] and ctrl+[ move it up and down.', null, /\bmask|\bmerge/i],
  [/\bblend(?:ing)? modes?\b|\b(?:multiply|screen mode|overlay mode|soft light)\b/i, 'Blend modes, with v taken: shift+alt+m Multiply (white vanishes), shift+alt+s Screen (black vanishes), shift+alt+o Overlay (contrast), shift+alt+f Soft Light, shift+alt+n Normal. A digit sets the opacity, 5 is 50%.'],
  [/\bsmart objects?\b|\bwithout losing quality\b|\bnon-?destructive/i, 'Smart object: `menu Layer > Smart Objects > Convert to Smart Object` before scaling, warping or filtering: all can be changed later, and quality stays. Painting on it needs a new layer above.'],
  [/\bmock-?ups?\b|\breplace contents\b/i, 'Mockup: double-click the small picture of the layer named like “Your design here”; it opens as a file. `menu File > Place Embedded` your design, enter, ctrl+s, ctrl+w: the mockup shows it. Saving changes the mockup file: work on a copy.'],
  [/\b(?:layer )?masks?\b|\bpart of (?:the|this|a) layer\b/i, 'Layer mask: `menu Layer > Layer Mask > Reveal All`, key b, d, then paint: black hides, white brings back, x swaps the two. Soft brush for soft edges. shift+click the mask turns it off. Better than the eraser, which is for good.'],
  [/\b(?:align|cent(?:er|re)|line (?:them |it |these )?up|distribute|evenly|spac(?:e|ed|ing) (?:them|out)|in the middle)\b/i, 'Align: ctrl+click the layers, `menu Layer > Align > Horizontal Centers`; three or more also `menu Layer > Distribute`. In the middle of the picture: ctrl+a first, then Align, then ctrl+d.'],
  [/\b(?:guides?|grid|rulers?)\b/i, 'Guides: key ctrl+r rulers, drag guides out of them. Columns and margins: New Guide Layout in the View menu (under Guides in new versions). ctrl+; shows and hides guides, ctrl+\' the grid.'],
  [/\b(?:merge|flatten|combine) .*\blayers?\b|\bone layer\b/i, 'Merging: key ctrl+alt+shift+e puts all that is seen on a new layer and keeps the others: nearly always the better way. ctrl+e merges the selected ones for good. For order: ctrl+g groups them.'],
  [/\b(?:locked|can(?:no|[’'])t (?:edit|move|change|paint|select|do anything)|won[’']?t (?:let|move|work)|not (?:letting|working)|nothing happens|greyed out)\b/i, 'Nothing works: esc or enter ends what is open (text, crop, transform). ctrl+d: a tiny selection may hold the brush. Check that the right layer is selected, seen and not locked; double-click Background, OK unlocks it. Mode must be RGB, 8 bits.'],
  // the program itself
  [/\blayers? (?:panel|window|list|tab)?.*\b(?:gone|lost|missing|disappeared|where|vanished|find|can[’']?t see)\b|\bwhere (?:is|are) (?:the |my )?layers?\b/i, 'Layers panel: key f7. If all panels are gone: key tab brings them back.'],
  [/\b(?:tools?|toolbar|panels?|options bar|everything|menus?)\b.*\b(?:gone|lost|missing|disappeared|vanished|messed up|back)\b|\breset (?:the |my )?(?:workspace|layout|screen|panels|tools?)\b|\bworkspace\b/i, 'All back in place: key tab (shows panels), key f until the normal window is there, then in `menu Window > Workspace` Essentials (Default), then Reset Essentials. Tools alone: `menu Window > Tools`. One odd tool: Reset Tool, by right-click in the options bar.'],
  [/\b(?:undo|history|go back|step back|as it was|before i|revert|original (?:back|again))\b/i, 'Back: ctrl+z step by step, ctrl+shift+z forward again; `menu Window > History` jumps to any step, the picture at its top is how it was opened. f12 throws away everything since the last save: ask first.'],
];
/** A fourth entry says what the line is not about, so that no other pattern has to be longer. */
const jobs = (list) => list.map(([when, text, where, unless]) => [unless ? { test: (t) => when.test(t) && !unless.test(t) } : when, text, ...(where ? [where] : [])]);

const programs = [
  {
    key: 'photoshop', exe: ['photoshop'], said: /\bphoto ?shop\b/i, ideas: ['Remove the background', 'Resize this picture', 'Export for the web'],
    guide: 'Photoshop. Check first which layer is selected (f7). Keep the original: ctrl+j copies a layer; prefer adjustment layers, masks, smart objects. Letters are tools once no text is open (ctrl+enter ends it): v move, w select, c crop, b brush, j heal, t text. ctrl+t transform: enter accepts, esc drops. ctrl+d deselect, ctrl+0 fit, ctrl+z undo. An open dialog blocks the rest. Any command: ctrl+f, its name, enter. Generate costs credits: ask first. ctrl+s overwrites.',
    more: [
      [/\b(?:brush|paint|draw|erase)\b/i, 'Brush: b, [ and ] size, shift+[ softer, shift+] harder, digits opacity, alt+click picks a colour, x swaps the two, d makes them black and white. Paint on a new layer: ctrl+shift+n, enter.'],
      [/\b(?:new|blank|empty|start) (?:file|document|picture|image|canvas|project)\b/i, 'New file: key ctrl+n, a preset or Width and Height, 300 ppi for print and 72 for screens, press Create.'],
      [/\b(?:add|insert|place|put|import|bring in) .*\b(?:picture|photo|image|logo|file)\b/i, 'Another picture in: `menu File > Place Embedded`, type its path, enter; size it by a corner, enter. It is a smart object then.'],
      [/\bsave\b/i, 'ctrl+s saves as PSD with all layers, over the old one; ctrl+shift+s under another name, ctrl+alt+s a copy.'],
    ],
    jobs: jobs(photoshop),
  },
  {
    key: 'gimp', exe: ['gimp', 'gimp-3', 'gimp-3.0', 'gimp-3.2', 'gimp-3.4', 'gimp-2.10', 'gimp-2.99'], said: /\bgimp\b/i, ideas: ['Remove the background', 'Scale this picture', 'Export as PNG'],
    guide: 'GIMP. key /, the command’s name, enter finds everything. ctrl+s saves only its own XCF; PNG and JPG are made with ctrl+shift+e. Keys: m move, r rectangle, u fuzzy select, shift+o by colour, shift+c crop, shift+s scale, shift+t transform, t text, h heal, c clone. ctrl+shift+a selects nothing: when a tool seems dead, a selection is in the way. ctrl+l shows the layers, ctrl+shift+j fits the picture, ctrl+z undo.',
    jobs: [
      [/\bbackground\b|\btransparent|\bcut ?out\b/i, 'Background away: `menu Layer > Transparency > Add Alpha Channel`, key u, click the background, delete, ctrl+shift+a. One even colour goes cleaner with `menu Layer > Transparency > Color to Alpha`. Then export as PNG.'],
      [/\bresiz|\bscale\b|\bsmaller\b|\bbigger\b|\bpixels\b/i, 'Size: `menu Image > Scale Image`, `set Width: 1600`, press Scale. The chain keeps the proportions. One layer only: shift+s.'],
      [/\bcrop\b/i, 'Crop: key shift+c, drag, adjust the edges, enter. Fixed ratio: tick Fixed in the tool’s options and type 4:5. `menu Image > Crop to Content` cuts empty edges.'],
      [/\bstraighten|\bcrooked|\brotate/i, 'Straighten: key shift+r, turn with the arrow keys or type the Angle, press Rotate. Quarter turns: `menu Image > Transform`.'],
      [/\bbright|\bdark|\bcontrast|\bexposure/i, 'Light: `menu Colors > Curves`, drag the middle up or down, OK. In GIMP 3 it stays editable under fx in the layer list.'],
      [/\bwhite balance|\btoo (?:yellow|orange|blue)|\bcolou?r cast/i, 'White balance: `menu Colors > Auto > White Balance`. Gentler: `menu Colors > Color Temperature`.'],
      [/\bblack and white|\bgr[ea]y ?scale|\bdesaturat/i, 'Black and white: `menu Colors > Desaturate > Desaturate`, try the modes, OK.'],
      [/\b(?:spot|pimple|blemish|scratch|dust|remove (?:the|this|that|a) (?:person|object|thing|wire))/i, 'Mending: key h, ctrl+click a clean place near it, then paint over the spot. Larger things: key c (clone) the same way, with a soft brush, on a copy of the layer (ctrl+shift+d).'],
      [/\bblur/i, 'Blur: select the part, `menu Filters > Blur > Gaussian Blur`, OK. To hide something use Pixelize in the same menu with large blocks.'],
      [/\bsharp/i, 'Sharpen last: `menu Filters > Enhance > Sharpen (Unsharp Mask)`, Amount about 0.5, OK.'],
      [/\btext\b|\btitle\b|\bwrite (?:something|on|it on|over)\b/i, 'Text: key t, click, type; font, size and colour are in the tool’s options. Double-click it with t to change it. Shadow: `menu Filters > Light and Shadow > Drop Shadow`.'],
      [/\bmask/i, 'Layer mask: `menu Layer > Mask > Add Layer Mask`, White, press Add; paint black to hide, white to show.'],
      [/\bexport|\bsave\b|\bpng\b|\bjpe?g\b/i, 'Export: key ctrl+shift+e, type the name with .png or .jpg, press Export, for JPG Quality 85, press Export. It warns on closing because the XCF is not saved: that is something else.'],
      [/\b(?:panels?|tool ?box|layers?|docks?|windows?)\b.*\b(?:gone|lost|missing|back|disappeared)/i, 'Lost panels: key tab brings them back, or `menu Windows > Recently Closed Docks`. ctrl+b toolbox, ctrl+l layers.'],
    ],
  },
  {
    key: 'photopea', page: /^Photopea(?:$| ?[|:–-])|[|–@-] ?Photopea$/i, said: /\bphoto ?pea\b/i, ideas: ['Remove the background', 'Resize this picture', 'Export as PNG'],
    guide: 'Photopea. Works like Photoshop, in the browser, and opens PSD files; nothing is uploaded. The browser keeps ctrl+t, ctrl+n and ctrl+w for itself, so never press ctrl+w: transform is ctrl+alt+t. ctrl+j copies a layer, ctrl+d deselects, ctrl+z undo; v move, c crop, b brush, t text. ctrl+s downloads a PSD; without that all is lost when the tab closes. The free version shows ads: do not click them. AI tools need a paid plan.',
    jobs: [
      [/\bbackground\b|\bcut ?out\b|\btransparent/i, 'Background away: `menu Select > Remove BG` makes a mask that hides it; paint black or white on the mask to mend it. By hand: `menu Select > Magic Cut`. Export as PNG.'],
      [/\bresiz|\bimage size|\bpixels\b|\bsmaller\b/i, 'Size: `menu Image > Image Size`, width in px, OK. More room around it: `menu Image > Canvas Size`.'],
      [/\bcrop\b|\bstraighten/i, 'Crop: key c, choose the ratio at the top, drag, enter.'],
      [/\bexport|\bpng\b|\bjpe?g\b|\bdownload|\bsave\b|\bpdf\b/i, 'Export: `menu File > Export as > PNG` (or JPG, PDF), size and quality, press Save; it lands in Downloads. ctrl+s gives the PSD with its layers.'],
      [/\bbright|\bdark|\bcontrast|\bcolou?r\b|\bblack and white/i, 'Light and colour: `menu Layer > New Adjustment Layer`, then Curves, Hue/Saturation or Black & White; it can be changed later.'],
      [/\btext\b|\bfont/i, 'Text: key t, click, type, ctrl+enter. A font of their own: drop its file onto the page, or press Load Font in the font list.'],
      [/\bopen (?:a|this|my|the|another) (?:\w+ )?(?:psd|picture|photo|image)|\bimport\b|\bpsd\b/i, 'Open: key ctrl+o, type the path, enter. Into the open picture: `menu File > Open & Place`.'],
      [/\bremove\b|\bspot\b|\bheal/i, 'Mending: Spot Healing Brush (j), size with [ and ], paint over it. Larger: select it, `menu Edit > Fill`, Content-Aware.'],
    ],
  },
  {
    key: 'illustrator', exe: ['illustrator'], said: /\b(?:adobe|in|open|use|using|with) illustrator\b|^illustrator\b/i, ideas: ['Turn this into vectors', 'Outline the text', 'Export for the web'],
    guide: 'Illustrator. Vectors: shapes with a fill and a stroke. Keys when no text is open (esc ends it): v select, a single points, p pen, t text, m rectangle, l ellipse, shift+m shape builder, i pipette, x swaps fill and stroke in front, shift+o artboard. ctrl+g group, ctrl+2 lock, alt+ctrl+2 unlock all, ctrl+[ and ctrl+] order, ctrl+0 fit, ctrl+y outlines only, ctrl+z undo. Double-click goes into a group, esc out. Generative tools cost credits: ask first.',
    jobs: [
      [/\b(?:trace|vectori[sz]e|into (?:a )?vectors?|jpe?g to vector)\b/i, 'Picture to vectors: select it, `menu Object > Image Trace > Make`, choose a preset in Properties (Black and White Logo, 6 Colors), press Expand, ctrl+shift+g. Few colours and a sharp original work best.'],
      [/\b(?:outlines?|curves)\b.*\b(?:text|fonts?|type|letters)\b|\b(?:text|fonts?|type|letters)\b.*\b(?:outlines?|curves|shapes)\b/i, 'Text to shapes: select it, key ctrl+shift+o. It can then not be edited as text: keep a copy (ctrl+c, ctrl+f) first.'],
      [/\b(?:merge|unite|combine|weld|subtract|cut .* out of|pathfinder|shape builder)\b/i, 'Joining shapes: select them, key shift+m, drag across what belongs together, alt+click takes a piece away. Or Unite and Minus Front in Properties, Pathfinder.'],
      [/\bclipping mask|\b(?:picture|photo|image) (?:in|into|inside) (?:a |the )?(?:shape|circle|text)/i, 'Clipping mask: the shape on top, select both, key ctrl+7. alt+ctrl+7 releases it.'],
      [/\bexport|\bpng\b|\bsvg\b|\bfor (?:the )?web/i, 'Export: key alt+ctrl+e (Export for Screens), choose artboards, format PNG or SVG, scale, press Export Artboard. SVG is best for logos on websites.'],
      [/\bpdf\b|\bbleed\b|\bprint/i, 'PDF for print: `menu File > Document Setup` Bleed 3 mm. key alt+ctrl+s, Save a Copy, Adobe PDF, preset PDF/X-4, Marks and Bleeds, tick Use Document Bleed Settings, press Save PDF.'],
      [/\balign|\bcent(?:er|re)\b|\bdistribute/i, 'Align: select, then the Align buttons in Properties. To the page: Align To Artboard. Click one of the selected again and it stays where it is.'],
      [/\bartboards?\b|\bpage size/i, 'Artboards: key shift+o, click + in Properties or draw one, type W and H, esc.'],
      [/\bcurved?\b.*\btext|\btext\b.*\b(?:circle|curve|path)/i, 'Text on a path: draw the circle or line, hold down Type in the tools, Type on a Path Tool, click the line, type, esc.'],
      [/\brecolou?r|\bchange (?:all )?(?:the )?colou?rs?|\bcolou?r scheme/i, 'Other colours: select all, `menu Edit > Edit Colors > Recolor Artwork`, drag the points on the wheel or pick from a library. One colour everywhere: `menu Select > Same > Fill Color`.'],
      [/\b(?:offset|sticker|cut line|contour|border)\b/i, 'Edge around a shape: `menu Object > Path > Offset Path`, 3 mm, Joins Round, OK; for a cut line give it only a stroke and unite the pieces.'],
      [/\btool(?:s|bar)?\b.*\b(?:gone|missing|lost)|\bpanels?\b.*\b(?:gone|missing|lost)|\breset (?:the )?workspace/i, 'All back in place: key tab, then `menu Window > Workspace > Essentials` and Reset Essentials. All tools: `menu Window > Toolbars > Advanced`.'],
    ],
  },
  {
    key: 'affinity', exe: ['affinity', 'designer', 'photo', 'publisher'], said: /\baffinity (?:designer|photo|publisher|by canva|studio)\b|\b(?:in|open|use|using|with|start) affinity\b|^affinity\b(?! for)/i, ideas: ['Resize this picture', 'Cut this out', 'Export as PDF'],
    guide: 'Affinity. Since late 2025 it is one free app by Canva (sign-in needed) with the studios Vector, Pixel and Layout at the top left; the older Designer, Photo and Publisher 2 are single programs with personas in the same place. The AI tools need a paid Canva plan. A missing tool is in another studio. Curves and the like are layers, editable later. ctrl+j copies, ctrl+g groups, ctrl+z undo, ctrl+0 fits. Saving makes its own file; for PNG or PDF use File, Export.',
    jobs: [
      [/\bexport|\bpng\b|\bjpe?g\b|\bpdf\b|\bprint|\bbleed/i, 'Export: `menu File > Export`, choose PNG, JPEG or PDF, size, press Export. For print PDF (for print) or PDF/X-4 and tick Include bleed.'],
      [/\bbackground\b|\bcut ?out\b|\bselect\b/i, 'Cutting out: Pixel studio (Photo), Selection Brush over the person or thing, press Refine, paint the hair, Output New layer with mask, press Apply. One-click removal is an AI tool of the paid plan.'],
      [/\bresiz|\bsmaller\b|\bpixels\b/i, 'Size: `menu Document > Resize Document` in Photo and Pixel, width in px, press Resize. Otherwise set the size in Export.'],
      [/\bcrop\b|\bstraighten/i, 'Crop: Crop Tool (c in Photo and Pixel), choose the ratio in the bar at the top, press Straighten and drag along the horizon, press Apply.'],
      [/\bbright|\bdark|\bcontrast|\bcolou?rs?\b|\bblack and white/i, 'Light and colour: `menu Layer > New Adjustment Layer`, or the Adjustments panel: Curves, White Balance, HSL, Black & White. Double-click it in the layers to change it.'],
      [/\b(?:remove|spot|object|heal|blemish)\b/i, 'Remove something: Pixel studio (Photo), Inpainting Brush Tool, paint over it on a copy of the layer; it fills in from around. No credits.'],
      [/\b(?:outlines?|curves|vector)\b/i, 'Text to shapes: select it, `menu Layer > Convert to Curves`; the text cannot be edited after that, so keep a copy.'],
      [/\bopen\b.*\b(?:psd|ai|pdf|indesign|idml)\b/i, 'It opens PSD, AI (with PDF inside), PDF, SVG and IDML with ctrl+o; check fonts and effects, as some are changed. The new app’s files do not open in version 2.'],
    ],
  },
  {
    key: 'krita', exe: ['krita'], said: /\bkrita\b/i, ideas: ['Make a new layer', 'Resize the canvas', 'Export as PNG'],
    guide: 'Krita. For painting. Keys: b brush, e turns it into an eraser and back (when it only erases, that is why), [ ] size, i and o opacity, k darker, l lighter, x swaps colours, d black and white, / the last brush, f6 brush presets. t move, ctrl+t transform, c crop, f fill, ctrl+r rectangle select. insert new layer, ctrl+j copies it, m mirrors only the view, 5 puts it straight, tab hides all panels. ctrl+enter finds any command. ctrl+s saves KRA.',
    jobs: [
      [/\bexport|\bpng\b|\bjpe?g\b|\bsave\b/i, 'Export: `menu File > Export`, name with .png or .jpg, save, OK. The KRA with its layers is ctrl+s.'],
      [/\bcanvas\b|\bresiz|\bscale\b|\bsize\b/i, 'Size of the picture: key ctrl+alt+i. More room around it: key ctrl+alt+c.'],
      [/\b(?:pressure|tablet|pen|stylus)\b/i, 'Pen without pressure: `menu Settings > Configure Krita`, Tablet Settings, change between WinTab and Windows Ink, OK, start Krita again. Save first.'],
      [/\bstabili[sz]|\bsmooth(?:er)? lines|\bshaky/i, 'Steadier lines: with b taken, in Tool Options Brush Smoothing: Stabilizer, a higher Distance.'],
      [/\banimat|\bframes?\b|\btimeline/i, 'Animation: `menu Window > Workspace > Animation`, right-click a frame in the Timeline, Create Blank Frame. `menu File > Render Animation` makes the video.'],
      [/\bsymmetr|\bmandala|\bmirror/i, 'Symmetry: key q (Multibrush), Type Symmetry or Mandala in Tool Options. Mirror lines are also in the bar at the top. m only turns the view.'],
      [/\bpalette|\bcolou?rs? (?:wheel|gone)|\bdockers?\b|\bpanels?\b/i, 'Panels: `menu Settings > Dockers`, tick Advanced Color Selector, Layers, Tool Options. All hidden: key tab.'],
      [/\blineart|\bline art|\bfill\b|\bcolou?r (?:in|it)/i, 'Colouring line art: lines on their own layer above, set to Multiply (alt+shift+m); on a layer below key f, and in Tool Options grow the area by 2 px and refer to all layers.'],
      [/\bseamless|\btile|\bpattern\b/i, 'Seamless pattern: key shift+w (wrap around) shows the picture tiled while painting; again ends it.'],
    ],
  },
  {
    key: 'inkscape', exe: ['inkscape'], said: /\bink ?scape\b/i, ideas: ['Trace this picture', 'Page to the drawing', 'Export as PNG'],
    guide: 'Inkscape. Free vector drawing, saves SVG. Keys: s select, n points, r rectangle, e ellipse, b pen, p pencil, t text, d pipette. ? opens a search for any command. ctrl+shift+f fill and stroke, ctrl+shift+a align, ctrl+g group, ctrl+shift+g ungroup, ctrl+d duplicate, pageup and pagedown order, 5 whole page, 4 whole drawing. A click on a colour at the bottom fills, shift+click sets the stroke.',
    jobs: [
      [/\btrace\b|\bvectori[sz]e|\binto (?:a )?vectors?/i, 'Picture to vectors: `menu File > Import`, select it, key alt+shift+b, Single scan for a logo, Multicolor for more, press Update, press Apply. The vectors lie on top: move them off and delete the picture.'],
      [/\bexport|\bpng\b|\bpdf\b/i, 'Export: key ctrl+shift+e, Page, Drawing or Selection, width in px or 300 DPI, choose the file, press Export. PDF: key ctrl+shift+s and choose PDF.'],
      [/\bpage\b.*\b(?:size|fit|drawing)|\bresize (?:the )?(?:page|canvas)|\bcrop\b/i, 'Page to the drawing: ctrl+a, key ctrl+shift+r. Exact size: key ctrl+shift+d. Crop a picture: draw a shape over it, select both, `menu Object > Clip`, Set Clip.'],
      [/\b(?:unite|union|combine|merge|subtract|difference|cut .* out)\b/i, 'Joining shapes: select both, `menu Path > Union`; Difference there cuts the top one out of the lower, Intersection keeps what they share.'],
      [/\btext\b.*\b(?:path|curve|circle|outline)|\bcurved text/i, 'Text on a path: select the text and the line, `menu Text > Put on Path`. Text to shapes, for a printer or cutter: key ctrl+shift+c; not editable after that.'],
      [/\balign|\bcent(?:er|re)\b|\bdistribute/i, 'Align: key ctrl+shift+a, Relative to: Page or Last selected, then the button.'],
      [/\b(?:stroke|outline|border|line) (?:width|thicker|thinner|colou?r)|\bthicker\b|\bthinner\b/i, 'Line: key ctrl+shift+f, Stroke style for the width, Stroke paint for the colour.'],
      [/\b(?:laser|cricut|cutter|cutting|dxf|vinyl)\b/i, 'For a cutter: everything as paths (ctrl+shift+c), lines to shapes ctrl+alt+c, pieces united, page in mm, saved as Plain SVG or DXF.'],
    ],
  },
  {
    key: 'lightroom', exe: ['lightroom', 'lightroomclassic'], said: /\blightroom\b|\bin light room\b/i, ideas: ['Brighten this photo', 'Same look for all of these', 'Export as JPG'],
    guide: 'Lightroom. There are two: Classic (Library, Develop at the top right, files stay in their folders) and the cloud one, called only Lightroom. The photo file is never changed; it is seen only in the export. Never move or rename photos in Explorer, or it loses them: do it inside. Both: g grid, 1 to 5 stars, 0 none, ctrl+z undo, Reset takes all edits away. Some AI tools cost credits: ask first. Deleting from the disk needs a confirm.',
    more: [
      [null, 'Classic keys: d Develop, e large view, z zoom, r crop, y before and after, p pick, x reject, u neither, tab hides the sides, ctrl+/ all keys of this module.', inClassic],
      [null, 'Cloud keys: e Edit, c crop, h heal, b brush, shift+a Auto, shift+e export, z pick, x reject. The panels are at the right edge.', inCloud],
    ],
    jobs: [
      [/\b(?:bright|dark|exposure|auto|better|edit)\w*\b/i, 'Light: key d, ctrl+u for Auto as a start, then Exposure; Highlights down and Shadows up a little. Double-click a slider’s name to reset it.', inClassic],
      [/\b(?:bright|dark|exposure|auto|better|edit)\w*\b/i, 'Light: key e, key shift+a for Auto as a start, then Exposure; Highlights down and Shadows up a little. Double-click a slider to reset it.', inCloud],
      [/\bwhite balance|\btoo (?:yellow|orange|blue|warm|cold)/i, 'White balance: key d, key w, click something neutral grey.', inClassic],
      [/\bwhite balance|\btoo (?:yellow|orange|blue|warm|cold)/i, 'White balance: key e, Color, the pipette, click something neutral grey.', inCloud],
      [/\b(?:same|copy|sync|paste|apply|all of (?:them|these)|others?)\b.*\b(?:settings?|look|edits?|photos?|pictures?|these|them|others)\b/i, 'Same look for many: on the good one key ctrl+shift+c, tick what to copy (not crop and masks), press Copy; select the others in the grid (g), key ctrl+shift+v.', inClassic],
      [/\b(?:same|copy|sync|paste|apply|all of (?:them|these)|others?)\b.*\b(?:settings?|look|edits?|photos?|pictures?|these|them|others)\b/i, 'Same look for many: on the good one key ctrl+c, select the others in the grid (g), key ctrl+v.', inCloud],
      [/\bexport|\bjpe?g\b|\bsave\b/i, 'Export: select the photos, key ctrl+shift+e, folder, JPEG, Quality 80, sRGB, Long Edge 2048 for the web or no resize for print, press Export.', inClassic],
      [/\bexport|\bjpe?g\b|\bsave\b/i, 'Export: select the photos, key shift+e, JPG, the size, press Export, choose the folder.', inCloud],
      [/\bcrop\b|\bstraighten|\bcrooked/i, 'Crop: key r in Classic, c in the other; choose the Aspect, press Auto to straighten, enter.'],
      [/\b(?:sky|mask|only the|just the|subject|background|part of)\b/i, 'Only a part: open Masking, press Subject, Sky or Background, wait, then its own sliders. Add and Subtract with a brush mend the mask.'],
      [/\b(?:nois[ey]|grainy|denoise)\b/i, 'Noise: Detail, press Denoise, amount about 50 (raw files, takes a while), or move Luminance to 20 to 40.'],
      [/\b(?:spot|remove|dust|heal|object|wire)\b/i, 'Remove something: open Remove, paint over it. With Generative AI ticked larger things go better; it takes no credits so far.'],
      [/\bblack and white|\bb&w\b/i, 'Black and white: key v in Develop, again for colour; then the B&W mix of the colours.', inClassic],
      [/\b(?:import|memory card|sd card|camera)\b/i, 'Import: key ctrl+shift+i, choose the card on the left, Copy at the top, the folder on the right, press Import.', inClassic],
      [/\b(?:cull|sort out|best ones|rate|stars?|pick)\b/i, 'Choosing: caps lock on, then p pick or x reject goes on by itself; filter by flag under the grid. Rejected ones are deleted only after a confirm.', inClassic],
      [/\b(?:missing|can(?:no|[’'])t (?:be )?f(?:ind|ound)|question mark|exclamation)\b/i, 'Missing photo: in the Library click the ! on it, press Locate, choose the file, tick Find nearby missing photos. A missing folder: right-click it, Find Missing Folder.', inClassic],
      [/\bpresets?\b|\bfilters?\b/i, 'Presets: in Develop on the left (Classic) or Presets under Edit; hold the mouse over one to see it, click. New ones: + there, Import Presets.'],
    ],
  },
];

module.exports = { programs };
