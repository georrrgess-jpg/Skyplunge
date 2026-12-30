'use strict';
// Presentations and designs: Google Slides, PowerPoint and Canva. `guide` goes along every time, so it is short;
// `more` and `jobs` only when they are asked for. Of the jobs the first two that fit are told: what is special stands above what is common.
const { WEB } = require('./ways');
const { DECK, AUTOSAVE, SAVING, LOCKED } = require('./office');
const { asProgram, isLocked } = require('./where');

/** Something that is to be put there, not only spoken of. */
const put = (things) => new RegExp(`\\b(?:add|insert|put|place|paste|drop|use|show|need|want|include|upload|draw|get|make|create|find)\\b.*\\b(?:${things})\\b|^(?:an? |some )?(?:${things})(?= (?:with|of|here|on|in|about|for|please)\\b|[.!?]*$)`, 'i');
/** One colour for another, or the colours of all of it. */
const COLOURS = /\b(?:replace|change|swap|turn|make)\b.*\bcolou?rs?\b.*\b(?:everywhere|all|every|whole|entire|deck|presentation|theme)\b|\b(?:everywhere|all|every|whole|entire)\b.*\b(?:colou?rs?|blues?|reds?|greens?)\b|\b(?:theme|brand|company|school|our|house) colou?rs?\b/i;
/** A new deck, not only a new slide. */
const WHOLE = /\b(?:make|create|build|prepare|write|put together|need)\b(?! (?:the|this|that|these|those|my|our|it)\b).*\b(?:presentation|pitch|deck|(?<!speaker notes for (?:the|my|these) )slides|power ?point)\b(?! (?:view|mode))|^slides (?:about|on)\b/i;
const WHERE_TO = /\bslides? (?:number |no\.? )?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:first|second|third|fourth|fifth|last|next|previous) (?:slide|page)\b|\b(?:change|correct|fix|rewrite|reword|shorten|tighten|type|write|fill in|edit)\b.*\b(?:titles?|headings?|headlines?|sub ?titles?|texts?|wording|bullets?|points|sentences?|text box(?:es)?)\b/i;
const EXACT = /\bexact|\b(?:width|height)\b|\b\d+(?:[.,]\d+)? ?(?:x|by|×) ?\d+|\b\d+(?:[.,]\d+)? ?(?:cm|mm|px|pixels|inch(?:es)?|centimet\w+|millimet\w+)\b|\bsame size\b/i;
const SLIDE_SIZE = /\b(?:slide|page|presentation|deck) (?:size|format|ratio)|\b(?:16:9|4:3|16:10|9:16|widescreen)\b|\b(?:vertical|portrait|a4|square)\b.*\bslides?\b|\bslides? .*\b(?:vertical|portrait|a4|square)\b/i;
const EVENLY = /\bdistribut|\bevenly\b|\bsame (?:gap|distance|space|spacing)|\bequal(?:ly)? spac|\btidy (?:it |them |this |these )?up\b/i;
const ALIGN = /\balign|\b(?:line|lined|lining) (?:\w+ ){0,3}up\b|\b(?:cent(?:er|re)) (?:it|this|that|them|these|the)\b|\bin the (?:middle|cent(?:er|re)) of the (?:slide|page)/i;
const FRONT = /\b(?:to|in) (?:the )?(?:front|back)\b(?! of the (?:class|room))|\b(?:in front of|behind) the (?:text|title|picture|image|photo|shape|logo|box)|\bbring (?:it |this |that )?forward|\bsend (?:it |this |that )?back(?:ward)?s?\b|\blayers?\b/i;
const TURN = /\brotat|\bflip\b|\bmirror(?:ed)?\b|\bupside down|\b\d+ ?(?:degrees|°)/i;
const GROUP = /\b(?:un)?group (?:it|this|these|those|them|the|all|everything)\b|\b(?:un)?group(?:ed)? together/i;
const MOVE = /\b(?:re-?order|re-?arrange) .*\b(?:slides?|pages?)|\bmove (?:the |this |that |these )?(?:\w+ )?(?:slides?|pages?)\b|\b(?:slide|page) \d+ (?:to|before|after|behind)\b|\bmove slides\b/i;
const SKIP = /\b(?:skip|hide|unhide|leave out) (?:\w+ )?(?:\w+ )?(?:slides?|pages?)\b/i;
const REMOVE = /\b(?:delete|remove|throw out|get rid of) (?:the |this |that |these |all )?(?:\w+ )?(?:empty |blank )?(?:slides?|pages?)\b(?! numbers?)/i;
const ONE_BY_ONE = /\bone (?:after (?:another|the other)|by one|at a time)\b|\bby paragraph\b|\b(?:when|as) i click\b|\bon (?:a )?click\b/i;
const ANIMATE = /\banimat|\b(?:fly|fade|slide|zoom|float) in\b|\b(?:appear|come in)s?\b/i;
const TRANSITION = /\btransitions?\b|\bbetween (?:the )?(?:slides|pages)\b/i;
const NOTES = /\b(?:speaker|presenter|presentation) notes\b|\bnotes (?:for|to|under|on|in) (?:this|the|each|every|all|these|my)\b|\b(?:add|write|make|put|with|include) (?:\w+ )?notes\b/i;
const PRESENTER = /\bpresenter view\b|\b(?:see|read) my notes\b|\brehears|\bpractise|\bpractice (?:my|the|this)\b/i;
const PRESENTING = /\bstart (?:it )?(?:from|with|at) slide\b|\b(?:start|begin|run|give) (?:\w+ )?(?:presentation|presenting|slide ?show|show)\b|\bpresent (?:it|this|these|now|from|my|the|slide)\b|^present\b|\bfull ?screen\b|\bslide ?show\b/i;
const LOOP = /\bloop|\bkiosk|\bauto(?:matic(?:ally)?)?[- ]?(?:play|advance)|\bby itself\b|\bon its own\b|\bevery \d+ seconds|\bself-?running/i;
const CAPTIONS = /\b(?:captions?|subtitles?)\b/i;
const COMMENT = /\bcomments?\b|\bfeedback\b/i;
const SHARE = /\bshare (?:it|this|that|the|my|these|with)\b|\bsharing\b|\baccess\b|\bpermissions?\b|\bcollaborat/i;
const HISTORY = /\b(?:version|edit) history\b|\b(?:earlier|older|previous|old|last) version|\brestore (?:it|this|the|an?)\b/i;
const REPLACE = /\breplace (?:the )?(?:words?|names?) .* (?:with|by)\b|\bfind and replace\b|\breplace (?:every|all|each)\b|\b(?:replace|change|correct|swap)\b(?!.*\b(?:colou?rs?|fonts?|pictures?|images?|backgrounds?)\b).*\b(?:everywhere|in (?:the whole|all|every)|on (?:all|every)|throughout)\b|\brename .* everywhere\b/i;
const TEXT_SIZE = /\b(?:font|text) size\b|\b(?:text|title|letters|words|font|heading)\b.*\b(?:bigger|larger|smaller)\b|\b(?:bigger|larger|smaller) (?:text|title|letters|font)|\bspacing\b.*\b(?:lines?|text|letters?|paragraphs?)\b|\b(?:line|letter) spacing\b|\btext (?:does(?:n[’']t| not) fit|is cut off|runs over)/i;
const SAME_FORMAT = /\b(?:copy|same|paste|take over) (?:\w+ )?(?:formatting|style|format)\b|\b(?:look|looks) (?:just )?like (?:the|that) (?:other|first|title|one)\b|\bformat painter\b|\bpaint format\b/i;
const FONTS = /\bfonts?\b(?! size)/i;
const LAYOUT = /\blayouts?\b|\btwo columns\b|\btitle only\b/i;
const BETTER = /\bthemes?\b|\b(?:slide|new|nicer|better|clean|modern|look better) design\b|\blooks? (?:good|better|nice|nicer|professional|modern|great)\b|\bbeautif|\bprofessional\b|\bdesign (?:it|this|these|the slides?)\b/i;
const IN_LINE = /\b(?:contents|agenda|menu|buttons?|links?|jumps?|goes) (?:slide )?(?:that |which )?(?:to|with links|between|back to)\b.*\b(?:slides?|pages?|start|contents)\b|\bclickable (?:contents|agenda|menu|table)/i;
const LINK = /\blink (?:it|this|that|these|the|my|our)\b.*\bto\b|\b(?:add|insert|make|put|set|remove|open|with)\b.*\b(?:hyper)?links?\b(?! (?:to|with|for) (?:share|everyone|anyone))|\bhyperlinks?\b|\bclickable\b/i;
const ALT = /\balt(?:ernative)?[- ]text\b|\bdescri(?:be|ption)s? .*\b(?:pictures?|images?) .*\bblind\b/i;
const ACCESSIBLE = /\baccessib(?:le|ility)\b|\bscreen readers?\b|\breading order\b/i;
const RECORD = /\brecord\b.*\b(?:presentation|slides?|deck|myself|me|voice|narration|talk|it|this)\b|\bnarrat|\bvoice-?over\b/i;
const PRINT = /\bhand-?outs?\b|\bprint (?:it|this|the|these|them|out|with|all)\b|\bper page\b/i;
const VIDEO = put('videos?|youtube|clips?|movies?');
const SOUND = put('music|sounds?|audio|songs?');
const PICTURE = put('pictures?|images?|photos?|logos?');
const CHART = put('charts?|graphs?|diagrams? of the numbers|pie|bars?');
const TABLE = put('tables?(?! of contents)');
const SHAPES = put('shapes?|arrows?|lines?|circles?|rectangles?|boxe?s?|speech bubbles?');
const DIAGRAM = /\b(?:diagrams?|flow ?charts?|time ?lines?|org(?:ani[sz]ation)? charts?|hierarchy|cycle|smart ?art)\b|\b(?:show|draw|as) (?:the |a |our )?process\b/i;
const CROP = /\bcrop(?:ped|ping)?\b|\bcut (?:the |this )?(?:picture|image|photo|edges?)\b|\bround (?:picture|photo|image)|\b(?:picture|photo|image)s? .*\b(?:in|into|as) an? (?:circle|heart|star|shape|oval)\b|\bmask\b/i;
const PHOTO_LOOK = /\btransparen|\bopacity\b|\bbrightness\b|\bcontrast\b|\bblack and white\b|\brecolou?r\b|\bsee-through\b|\bfaded\b/i;
const SWAP = /\b(?:replace|swap|exchange|change) (?:the |this |that )(?:\w+ )?(?:picture|image|photo|logo)\b/i;
const BACKGROUND = /\bbackground\b(?! (?:music|noise|information|knowledge|of (?:the|this|that|a|our|my) (?:story|topic|project|war|case)))/i;

const AS_VIDEO = /\b(?:as|into|to) (?:an? )?(?:video|film|movie|mp4|gif|animation)\b|\bmp4\b|\bgif\b|\b(?:download|export|save) .*\bvideo\b/i;
/** The colour of one thing, when not everything is meant. */
const ONE_COLOUR = /^(?!.*\b(?:every|everywhere|all|whole|entire|background|theme|screen)\b).*(?:\b(?:make|turn|colou?r|paint)\b.*\b(?:red|blue|green|yellow|orange|purple|pink|white|black|gr[ae]y|brown)(?= highlight| please|[.!]?$)|\bchange the colou?r of\b)/i;
const BORDER = /\b(?:borders?|outlines?)\b(?! (?:first|of the (?:talk|text|deck|presentation)))/i;

const slides = {
  key: 'gslides', page: /(?:^| [-–] )Google Slides$/i, said: /\bgoogle slides?\b/i, ideas: DECK,
  guide: 'Google Slides. ctrl+m new slide. Before typing: the marked slide on the left is the open one; esc leaves a text, tab goes through the boxes, enter types in the one with handles. One message a slide, 3 to 5 short points in its own boxes. Any command: key alt+/ (Tool finder), wait for the box, type its name, enter. It saves by itself, ctrl+z takes back.',
  more: [
    [WHERE_TO, 'Other slide: ctrl+alt+shift+f to the small slides, home, then down until its number is marked, ctrl+alt+shift+c back to the slide. In a box enter, ctrl+a replaces all its text. `read` afterwards and compare.', null, 'asked'],
    [/\b(?:like this|same slide|duplicate|copy (?:of )?(?:this|the) (?:slide|box|page)|another one)\b/i, 'ctrl+d duplicates the slide or box.'],
    [/\b(?:new|blank|empty) (?:deck|presentation|slides|file)\b/i, 'New deck: open https://slides.new'],
  ],
  jobs: [
    [/\b(?:update|refresh)\b.*\b(?:charts?|graphs?|tables?|numbers|figures|linked)\b|\blinked (?:charts?|tables?|slides?|objects?)|\b(?:charts?|graphs?|tables?|numbers|cells) from (?:my |the |a |our )?(?:google )?(?:sheets?|spreadsheet)/i, 'Linked with Sheets: copy the chart or cells there, ctrl+v here, choose Link to spreadsheet, Paste. New numbers: click it, press Update; all of them: alt+/, "linked objects", Update all.'],
    [COLOURS, 'One colour everywhere: alt+/, "theme builder", the top slide on the left, press Colors, choose the theme colour, type the new hex. Only what uses theme colours follows; correct the rest by hand, then look at every slide.'],
    [/\bimport (?:a |the |my )?theme|\btheme (?:from|of) (?:another|the other|my other|an ?other)|\bsame theme as\b/i, 'Theme of another deck: alt+/, "change theme", press Import theme at the bottom right, pick the deck, choose the theme, press Import theme.'],
    [/\b(?:templates?|building blocks?|ready-?made)\b/i, 'Ready-made slides: press Insert, press Templates or Building blocks (also in the bar on the right), click one. Missing? They need English (US) as language; then alt+/, "change theme".'],
    [/\b(?:own|custom|new) layout|\bplaceholders?\b/i, 'Own layout: alt+/, "theme builder", right-click a layout on the left, Duplicate or New layout; press Insert, press Placeholder, draw the box. Rename at the top.'],
    [/\bmaster\b|\btheme builder\b|\b(?:logo|sign|footer|name|date)\b.*\b(?:every|each|all)\b|^(?!.*\b(?:notes|transitions?|animat\w*|background|numbers?|pdf|check|read|look at)\b).*\b(?:every|each|all) (?:the |of the )?(?:slides?|titles?|headings?)\b/i, 'Every slide at once: alt+/, "theme builder", click the top slide on the left, change font, size, place or add the logo there, close it with the x. Text that was formatted by hand does not follow.'],
    [SLIDE_SIZE, 'Slide size: alt+/, "page setup", choose Widescreen 16:9, Standard 4:3 or Custom (A4 upright 21 x 29.7 cm), Apply. It holds for all slides and moves what is on them: do it first, or look at all afterwards.'],
    [/\b(?:slide|page) numbers?|\bnumber the slides/i, 'Slide numbers: alt+/, type "slide numbers", enter; On, tick Skip title slides, Apply.'],
    [SKIP, 'Leaving one out: right-click the small slide on the left, press Skip slide. It stays in the file; the same again brings it back.'],
    [/\bimport|\bslides? from (?:another|the other|my old|an old|my other)\b|\bfrom my (?:old|other|last) (?:deck|presentation)/i, 'Slides from another deck: alt+/, type "import slides", enter; pick the file, click the slides, tick Keep original theme only if they shall keep their look, press Import slides.'],
    [MOVE, 'Moving slides: click the small one on the left, ctrl+up or ctrl+down moves it by one, ctrl+shift+up to the start, ctrl+shift+down to the end.'],
    [REMOVE, 'Deleting slides: click the small one on the left (shift+click for more), look which are marked, delete. ctrl+z brings them back.'],
    [/\bgrid view|\boverview\b|\ball (?:the )?slides (?:at once|side by side|together)\b/i, 'Overview: alt+/, "grid view", enter; double-click a slide to go back into it.'],
    [/\bguides?\b|\bsnap\b|\brulers?\b|\bmargins?\b/i, 'Guides: alt+/, "edit guides", Add new guide, type the place in cm or inches; they are on every slide. Things catch on them when View, Snap to, Guides is ticked.'],
    [EVENLY, 'Same distances: click one, shift+click the others (three or more), alt+/, "distribute horizontally" or "distribute vertically", enter.'],
    [ALIGN, 'Lining up: click one, shift+click the others, alt+/, "align left" (top, middle, center), enter. On the slide: "center on page horizontally" or "vertically".'],
    [EXACT, 'Exact size and place: click it, alt+/, "format options"; open Size & Rotation for width and height (Lock aspect ratio), Position for X and Y from the top left; type, enter.'],
    [TURN, 'Turning: click it, alt+/, "format options", Size & Rotation, type the degrees; alt+right turns by 15. Mirror: alt+/, "flip horizontally".'],
    [FRONT, 'What covers what: click it; ctrl+shift+up to the front, ctrl+shift+down to the back, ctrl+up and ctrl+down by one. Not reachable: tab goes to it.'],
    [GROUP, 'Grouping: click one, shift+click the others, ctrl+alt+g; ctrl+alt+shift+g takes them apart.'],
    [CROP, 'Cropping: double-click the picture, drag the black corners, enter. Into a shape: click it, the arrow next to Crop (Mask image), Shapes, pick; equal width and height in Format options make a circle.'],
    [/\breset (?:the |this )?(?:image|picture|photo)|\boriginal (?:picture|image|photo)/i, 'Picture as it was: click it, alt+/, "reset image", enter. Crop, colours and size changes go.'],
    [PHOTO_LOOK, 'Look of a picture: click it, alt+/, "format options"; Recolor (also black and white), Adjustments has Transparency, Brightness and Contrast.'],
    [SWAP, 'Other picture, same place: click it, press Replace image, press Upload from computer, the full path, enter. Look at the crop afterwards.'],
    [ALT, 'Alt text: click the picture, ctrl+alt+y, write in Description what it shows, close.'],
    [/\b(?:generate|ai|gemini|beautify|infographic|help me visuali[sz]e)\b/i, 'With Gemini, in some plans only: press Insert, press Help me visualize, then Image, Slide or Infographic; "Beautify this slide" makes a picture of it that cannot be edited as text. Check every word and number.'],
    [BACKGROUND, 'Background: alt+/, type "change background", enter; choose a colour or picture, Done, or Add to theme for all slides.'],
    [AS_VIDEO, 'As a video: press File, press Convert to video: it opens in Google Vids, each slide a scene, the notes as script (some plans only, up to 10 minutes); download the MP4 there. Slides itself has no MP4 download.'],
    [RECORD, 'Recording: press Record in the bar on the right, press Record video, allow camera and microphone. Not in every plan; else present and record the screen.'],
    [VIDEO, 'Video: press Insert, press Video, paste its YouTube address or pick one from Drive, press Insert. Start: Format options, Video playback, Play automatically or on click.'],
    [SOUND, 'Sound: press Insert, press Audio, pick a file from Drive (upload it there first), press Select. Format options, Audio playback: automatically, volume, Loop, Stop on slide change, Hide icon.'],
    [PICTURE, 'Picture: press Insert, press Image, press Upload from computer, the full path, enter; or Search the web. Resize only by a corner, or it is distorted.'],
    [CHART, 'Chart: press Insert, press Chart, the kind; then Open source changes its numbers in Sheets, and Update brings them in.'],
    [TABLE, 'Table: press Insert, press Table, pick the size. tab moves on through the cells. Rows and columns: right-click. Fill and borders are in the bar above.'],
    [DIAGRAM, 'Diagram: press Insert, press Building blocks (older: Diagram), Timeline, Process or another. Else shapes: a line drawn from dot to dot of two shapes stays with them.'],
    [/\bword ?art\b|\btext effects?\b|\bshadow\b|\breflection\b|\bglow\b/i, 'Effects: click the box, alt+/, "format options", Drop shadow or Reflection. Big letters as a picture: alt+/, "word art", type, enter.'],
    [SHAPES, 'Shape: press Insert, press Shape, the kind, then drag on the slide; shift keeps it round or square. Text goes straight into it. Lines: Insert, Line. Colour: Fill color above.'],
    [ONE_BY_ONE, 'Point by point: click the text box, alt+/, "animate", enter; Appear or Fade in, On click, tick By paragraph. press Play tests it.'],
    [TRANSITION, 'Transition: press Slide, press Transition; choose Fade, Apply to all slides. One calm kind is enough.'],
    [ANIMATE, 'Animation: click the thing, alt+/, "animate", enter; at the right choose the kind (Fade in, Fly in …), On click, After previous or With previous, and the speed. Drag to change the order.'],
    [IN_LINE, 'Jump to a slide: select the words or shape, ctrl+k, press Slides in this presentation, pick the slide, enter. Contents: one such link for each line, and one back on every slide.'],
    [LINK, 'Link: select the words or picture, ctrl+k, paste the address or pick a slide, enter.'],
    [NOTES, 'Speaker notes: ctrl+alt+shift+s puts the cursor under the slide, `write`; ctrl+alt+shift+c back. Not to be seen? alt+/, "show speaker notes".'],
    [PRESENTER, 'Presenter view: the arrow next to Slideshow, press Presenter view: notes, clock and next slide in a window of its own; keep that one on your own screen.'],
    [/\baudience|\bq ?& ?a\b|\bquestions from\b/i, 'Questions of the audience: in Presenter view press Audience tools, press Start new; the address is shown above the slides. a opens it while presenting.'],
    [CAPTIONS, 'Captions: while presenting ctrl+shift+c turns them on and off. The browser hears the microphone and needs leave for it. They are not saved.'],
    [LOOP, 'By itself: alt+/, "publish to web", choose the seconds, tick Start and Restart, Publish (confirm: everybody with the address can see it). Only for here: while presenting, the three dots, Auto-play, the seconds, Loop, Play.'],
    [/\blaser|\bpointer\b|\bdraw while\b|\bblack screen\b|\bblank (?:the )?screen\b/i, 'While presenting: l laser pointer, b black, w white, s notes, a number and enter jumps to that slide, esc ends.'],
    [PRESENTING, 'Presenting: ctrl+f5 from here, ctrl+shift+f5 from the start; right and left move, esc ends. Presenter view is under the arrow next to Slideshow.'],
    [REPLACE, 'Replace everywhere: ctrl+h, `set Find: ...`, `set Replace with: ...`, tick Match case for short words, press Replace all. It says how many.'],
    [/\bspell|\bgrammar|\bproofread|\btypos?\b/i, 'Proofread: `read` it all, correct with ctrl+h. Google’s own check: alt+/, "spell check", enter.'],
    [SAME_FORMAT, 'Same look: click the good one, ctrl+alt+c, click the other, ctrl+alt+v.'],
    [ONE_COLOUR, 'Colour of one thing: click the box once (esc if the cursor is in it); in the bar above Text color, or Fill color for the area; CUSTOM takes a hex. Better one of the theme’s colours.'],
    [BORDER, 'Border: click the box or picture; in the bar above Border color, Border weight, Border dash.'],
    [TEXT_SIZE, 'Text size: click the box once, ctrl+shift+. bigger, ctrl+shift+, smaller. Not under 18 point. Too much text: Format options, Text fitting, Shrink text on overflow; better fewer words. Lines: alt+/, "line spacing".'],
    [FONTS, 'Font: click the box, the name in the bar above, More fonts for others. The whole deck: alt+/, "theme builder", the top slide, set it there.'],
    [COMMENT, 'Comment: click what it is about, ctrl+alt+m, type (@ and the address asks somebody), ctrl+enter posts it: confirm when others are told.'],
    [/\blink (?:that |which )?(?:makes a copy|to copy|only shows)|\bforce (?:a )?copy\b|\bview-?only link\b/i, 'Special addresses: replace all from /edit in the address: /preview only shows it, /present starts it, /copy asks to make a copy. Who has no access sees nothing.'],
    [SHARE, 'Sharing: press Share, the address, enter, the role. Confirm before Send, and before "Anyone with the link".'],
    [HISTORY, 'Earlier versions: ctrl+alt+shift+h, click a time and look. Restoring replaces what is there: confirm. A name for now: alt+/, "name current version".'],
    [PRINT, 'Handouts: alt+/, "print preview", enter; change 1 slide without notes to 1 slide with notes or Handout with 2 to 9, then Print or Download as PDF.'],
    [/\b(?:pptx|power ?point) (?:file|deck|presentation)?.*\b(?:convert|google|edit|open here)|\bconvert\b.*\b(?:pptx|power ?point|google slides)/i, 'A PowerPoint file here: upload it to Drive, open it; .PPTX next to the name means it is still one. press File, press Save as Google Slides makes a real one. Look for shifted fonts.'],
    [/\b(?:jpe?g|png|picture|image)\b.*\b(?:slide|download|export)\b|\bslide .*\bas an? (?:picture|image|png|jpe?g)\b/i, 'This slide as a picture: press File, press Download, press PNG image or JPEG image. Only the open slide; it lands in Downloads.'],
    [/\bpdf\b|\bpower ?point\b|\bpptx\b|\bexport|\bdownload/i, 'Other format: press File, press Download, press PDF Document or Microsoft PowerPoint. It lands in Downloads.'],
    [/\boffline\b|\bwithout (?:the )?internet\b/i, 'Without internet: beforehand press File, press Make available offline (Chrome or Edge), and download a PDF to be safe.'],
    [LAYOUT, 'Layout: press Layout above the slide, pick by picture. What is in the boxes stays. alt+/, "reset slide" puts boxes back in place.'],
    [WHOLE, 'A whole deck fast: outline first (title, 4 to 8 slides, close). On each: double-click the title, type, esc, tab, enter, type the points, esc, ctrl+m. Theme last. Then look at them all.'],
    [BETTER, 'Look: press Theme above the slide, pick one in the pane on the right. Then layouts, one picture a slide, two colours, much empty space.'],
  ],
};

const powerpoint = {
  key: 'powerpoint', exe: ['powerpnt'], page: /\.pptx\b|^PowerPoint$|[-–|] (?:Microsoft )?PowerPoint(?: Online| for the web)?$/, said: /\bpower ?point\b/i, ideas: DECK,
  guide: 'PowerPoint. ctrl+m new slide, esc leaves a text, tab next box, f2 types in it. First look at the slide’s number (bottom left) and which box has handles. Title and text go into the slide’s own boxes: one message a slide, 3 to 5 short points. Any command: key alt+q, its name, enter.',
  more: [
    [WHERE_TO, 'Other slide: esc twice, pagedown or pageup; look at the number. f2, ctrl+a replaces a box’s text, ctrl+enter next box. `read` afterwards and compare.', null, 'asked'],
    [/\b(?:like this|same slide|duplicate|copy (?:of )?(?:this|the) (?:slide|box|page)|another one)\b/i, 'ctrl+d duplicates the box, ctrl+shift+d the slide.'],
    [AUTOSAVE, SAVING, asProgram],
    [null, LOCKED, isLocked],
  ],
  jobs: [
    [/\bmorph(?:s|ing)?\b/i, 'Morph: duplicate the slide (ctrl+shift+d), move, resize or recolour things on the second, press Transitions, press Morph. Something else shall turn into it? Same name beginning with !! for both in alt+f10.'],
    [/\b(?:summary|section|slide) zoom\b|\bzoom (?:slide|summary|overview)|\binteractive (?:contents|overview|agenda)/i, 'Zoom: `menu Insert > Zoom > Summary Zoom` (or Slide Zoom, Section Zoom), tick the slides, press Insert. While presenting a click goes in and comes back.'],
    [/\breplace (?:the |all )?fonts?\b|\bfonts?\b.*\b(?:everywhere|every|whole|all|deck|presentation)\b|\b(?:everywhere|whole|all|every)\b.*\bfonts?\b/i, 'Font of the whole deck: `menu Home > Replace > Replace Fonts`, the old one, the new one, press Replace, Close. For the theme: Design, Variants, Fonts.'],
    [/\bembed|\bfonts? (?:is|are|look)\b.*\b(?:other|another|missing|different)/i, 'Taking the fonts along: File, Options, Save, tick Embed fonts in the file, OK, then save. A few fonts do not allow it; PDF always keeps them.'],
    [COLOURS, 'Colours of the whole deck: press Design, the arrow at Variants, Colors, Customize Colors, set the accents, Save. Only what uses theme colours follows; look at every slide.'],
    [/\beye ?dropper|\b(?:colou?r) (?:from|of) (?:the |this )?(?:picture|logo|image|photo)|\bpick (?:up )?(?:a |the )?colou?r\b/i, 'Colour from the slide: click the shape, `menu Shape Format > Shape Fill > Eyedropper`, click the colour in the picture. Hex: More Fill Colors, Custom.'],
    [/\bmaster\b|\b(?:logo|sign|name|picture)\b.*\b(?:every|each|all)\b|^(?!.*\b(?:notes|transitions?|animat\w*|background|numbers?|pdf|check|read|look at)\b).*\b(?:every|each|all) (?:the |of the )?(?:slides?|titles?|headings?)\b/i, 'Every slide at once: `menu View > Slide Master`, change the top slide on the left (fonts, places, logo), press Close Master View. Text that was formatted by hand does not follow: Home, Reset.'],
    [/\b(?:slide|page) numbers?\b|\bnumber the slides|\bfooters?\b|\bdate on\b/i, 'Numbers and footer: `menu Insert > Slide Number`, tick Slide number, Footer or Date, tick Don’t show on title slide, press Apply to All.'],
    [SLIDE_SIZE, 'Slide size: `menu Design > Slide Size > Custom Slide Size`, choose or type width and height, OK, Ensure Fit. It holds for all slides: look at them afterwards.'],
    [/\bsections?\b/i, 'Sections: click the slide where it begins, `menu Home > Section > Add Section`, type the name, enter. Right-click its name: move, fold or remove it without its slides.'],
    [SKIP, 'Leaving one out: right-click the small slide on the left, press Hide Slide. It stays in the file; the same again shows it.'],
    [/\bcustom (?:slide ?)?show\b|\bonly (?:some|certain|these) (?:of the )?slides\b|\bshort version\b/i, 'Some slides only: `menu Slide Show > Custom Slide Show > Custom Shows`, New, name, tick the slides, Add, OK. Show starts it.'],
    [/\bre-?use slides?|\bslides? from (?:another|the other|my old|an old|my other|my last)\b/i, 'Slides from another deck: open it, click them on the left, ctrl+c, go back, click on the left, ctrl+v, press ctrl, then k keeps their look, h takes this one. Reuse Slides is gone in new versions.'],
    [MOVE, 'Moving slides: click the small one on the left, ctrl+up or ctrl+down moves it, ctrl+shift+up to the start. Slide Sorter in the View tab shows all.'],
    [REMOVE, 'Deleting slides: click the small one on the left (ctrl+click for more), look which are marked, delete. ctrl+z brings them back.'],
    [/\bselection pane\b|\brename (?:the )?(?:object|shape|box)|\bhide (?:the |this )?(?:object|shape|picture|box)|\bcan[’']?t (?:select|click)\b/i, 'Selection pane: alt+f10 lists everything on the slide; click to choose what is covered, f2 renames, the eye hides.'],
    [/\bguides?\b|\bgridlines?\b|\bsnap\b|\brulers?\b/i, 'Guides: alt+f9 shows them, drag one to move it; another: right-click it, Add Vertical Guide; shift+f9 grid. For all slides set them in the Slide Master.'],
    [EVENLY, 'Same distances: click one, shift+click the others, `menu Shape Format > Align > Distribute Horizontally` (or Vertically). For the whole width choose Align to Slide first.'],
    [ALIGN, 'Lining up: click one, shift+click the others, `menu Shape Format > Align > Align Left` or another. Alone it goes by the slide: Align Center and Align Middle. For pictures the tab is Picture Format.'],
    [EXACT, 'Exact size and place: right-click it, press Size and Position; at the right Height, Width, Lock aspect ratio, and Position from the Top Left Corner; type, enter.'],
    [TURN, 'Turning: right-click it, Size and Position, Rotation in degrees; alt+right turns by 15. Mirror: `menu Shape Format > Rotate > Flip Horizontal`.'],
    [FRONT, 'What covers what: ctrl+shift+] to the front, ctrl+shift+[ to the back. alt+f10 shows the order of all.'],
    [/\bmerge (?:\w+ ){0,2}shapes|\bunion\b|\bsubtract\b|\bcut (?:a |the )?(?:hole|shape)|\bcombine (?:the |these |both )?shapes/i, 'Merging shapes: click the one that stays, shift+click the other, `menu Shape Format > Merge Shapes > Union`; Subtract cuts the second out of the first, Intersect keeps what both cover.'],
    [GROUP, 'Grouping: click one, shift+click the others, ctrl+g; ctrl+shift+g takes them apart.'],
    [SAME_FORMAT, 'Same look: click the good one, ctrl+shift+c, click the other, ctrl+shift+v. Animations: Animations, Animation Painter.'],
    [/\bremove (?:the |its )?background\b|\bcut ?out\b/i, 'Without background: click the picture, `menu Picture Format > Remove Background`, mark with Areas to Keep or Remove, press Keep Changes. Then look at the edges.'],
    [CROP, 'Cropping: click the picture, `menu Picture Format > Crop`, drag the black corners, esc. Shape: Crop, Crop to Shape; a circle also needs Crop, Aspect Ratio, 1:1.'],
    [/\breset (?:the |this )?(?:image|picture|photo)|\boriginal (?:picture|image|photo)/i, 'Picture as it was: click it, `menu Picture Format > Reset Picture`; Reset Picture & Size also undoes crop and size.'],
    [PHOTO_LOOK, 'Look of a picture: click it, press Picture Format, then Transparency, Color or Corrections.'],
    [SWAP, 'Other picture, same place: right-click it, Change Picture, From a File, the full path, enter. Look at the crop afterwards.'],
    [ALT, 'Alt text: click the picture, `menu Picture Format > Alt Text`, one or two sentences on what it shows. Only decoration: tick Mark as decorative.'],
    [ACCESSIBLE, 'Accessibility: `menu Review > Check Accessibility`; work through the list: missing alt text and titles, contrast. Reading Order Pane in the same menu puts things in order.'],
    [/\b(?:compress|file (?:is )?(?:too )?(?:big|large)|smaller file|reduce the (?:file )?size|too big to)\b/i, 'Smaller file: click a picture, `menu Picture Format > Compress Pictures`, untick Apply only to this picture, 150 ppi, OK. Videos: File, Info, Compress Media. Both lose quality: keep a copy.'],
    [/\b(?:edit|change|update|new) (?:the )?(?:chart )?(?:data|numbers|values|figures)\b/i, 'Numbers of a chart: click it, `menu Chart Design > Edit Data`; `fill A1 ...` in the small sheet if it accepts it, then close it.'],
    [/\b(?:chart|table|cells|numbers|graph)\b.*\b(?:from|out of|with) (?:the |my |an? )?(?:excel|spreadsheet|workbook)|\bpaste special\b|\blinked (?:chart|table)|\bpaste (?:it )?as\b/i, 'From Excel: copy there, here ctrl+alt+v, Paste link keeps it tied to the file, Paste makes a copy. A chart: ctrl+v, press ctrl, choose Link Data. New numbers: right-click, Update Link.'],
    [BACKGROUND, 'Background: right-click an empty place, Format Background, Solid fill or Picture fill; Apply to All for the whole deck.'],
    [RECORD, 'Recording: press Record, press From Current Slide or From Beginning, the red button, speak; each slide keeps its own. Clear removes them. Export, Create a Video makes an MP4.'],
    [VIDEO, 'Video: `menu Insert > Video > This Device`, the full path, enter; Online Videos takes a YouTube address. Playback tab: Start Automatically, Trim Video.'],
    [SOUND, 'Sound: `menu Insert > Audio > Audio on My PC`, the full path, enter. Playback tab: Play in Background plays across slides, repeats and hides the icon.'],
    [/\bicons?\b|\bstock (?:images?|photos?)\b/i, 'Icons and stock pictures: `menu Insert > Icons`, type a word, click, press Insert. Graphics Format, Graphics Fill colours an icon.'],
    [PICTURE, 'Picture: `menu Insert > Pictures > This Device`, type the full path, enter. Stock Images are in the same menu. Resize only by a corner.'],
    [DIAGRAM, 'Bullets into a diagram: click in the text, `menu Home > Convert to SmartArt`, pick one. SmartArt Design, Convert, Convert to Shapes makes it free to move.'],
    [CHART, 'Chart: `menu Insert > Chart`, choose, enter. A small sheet opens: `fill A1 ...` there if it accepts it, then close it.'],
    [TABLE, 'Table: `menu Insert > Table > Insert Table`, set columns and rows, enter. tab moves on through the cells. Table Design has the styles, Layout rows and merging.'],
    [/\b(?:equation|formula)s?\b/i, 'Formula: click in the box, alt+=, type it like a/b, x^2 or \\sqrt(x) with a space after each part, right leaves it.'],
    [ONE_BY_ONE, 'Point by point: click the text box, press Animations, press Appear or Fade; `menu Animations > Effect Options > By Paragraph`; Start: On Click.'],
    [TRANSITION, 'Transitions: press Transitions, press Fade or Morph, press Apply To All. One calm kind for the whole deck.'],
    [ANIMATE, 'Animation: select the box, press Animations, press Appear or Fade; Start: On Click, With or After Previous. Animation Pane has the order, Move Earlier and Move Later change it.'],
    [IN_LINE, 'Jump to a slide: select the words or shape, ctrl+k, press Place in This Document, pick the slide, enter. Works while presenting.'],
    [LINK, 'Link: select the words or shape, ctrl+k, paste the address or choose Place in This Document, enter.'],
    [NOTES, 'Speaker notes: press Notes at the bottom, click the box under the slide, `write`. f6 also moves there.'],
    [PRESENTER, 'Presenter view: alt+f5 shows it even with one screen: notes, clock, next slide. Rehearse with Coach and Rehearse Timings are in the Slide Show tab; do not keep timings unless it shall run by itself.'],
    [LOOP, 'By itself: Transitions, tick After, the seconds, untick On Mouse Click, Apply To All; then `menu Slide Show > Set Up Slide Show`, tick Loop continuously until Esc, OK, f5.'],
    [CAPTIONS, 'Captions: Slide Show tab, tick Always Use Subtitles, Subtitle Settings has the languages; j while presenting turns them on and off. Needs internet.'],
    [/\blaser|\bpointer\b|\bdraw (?:on|while)\b|\bblack screen\b|\bblank (?:the )?screen\b/i, 'While presenting: ctrl+l laser, ctrl+p pen, e wipes it, b black, w white, ctrl+s all slides, a number and enter jumps there, esc ends.'],
    [PRESENTING, 'Presenting: f5 from the start, shift+f5 from this slide; a number and enter jumps to that slide, b makes it black, esc ends.'],
    [PRINT, 'Handouts: ctrl+p, change Full Page Slides to Notes Pages, Outline or 2 to 9 slides a page, then Print, or Microsoft Print to PDF as the printer.'],
    [AS_VIDEO, 'As a video: `menu File > Export > Create a Video`, Full HD, seconds per slide, press Create Video, name. The bar at the bottom shows when it is done. An animated GIF is in the same place.'],
    [/\b(?:png|jpe?g|picture|image)\b.*\b(?:slide|download|export)|\bslide .*\bas an? (?:picture|image|png|jpe?g)\b/i, 'Slide as a picture: f12, `set Save as type: PNG`, enter, press Just This One.'],
    [/\bpdf\b|\bexport|\bdownload/i, 'Other format: key f12, `set Save as type: PDF`, enter. Handouts and notes as PDF: Options in the same window.'],
    [REPLACE, 'Replace everywhere: ctrl+h, `set Find what: ...`, `set Replace with: ...`, tick Match case for short words, press Replace All. Text in pictures and charts stays.'],
    [/\bspell|\bgrammar|\bproofread|\btypos?\b/i, 'Proofread: `read` it all, correct with ctrl+h so that the look stays; f7 goes through what PowerPoint found.'],
    [/\boutline\b|\bfrom (?:a |the |my )?word\b/i, 'From an outline: `menu Home > New Slide > Slides from Outline`, the Word file: Heading 1 becomes a title, Heading 2 a point. View, Outline View shows all text at once.'],
    [COMMENT, 'Comment: click what it is about, `menu Review > New Comment`, type, ctrl+enter posts it (confirm when others are told).'],
    [SHARE, 'Sharing: press Share at the top right; it has to be in OneDrive. The address, Can edit or Can view. Confirm before Send.'],
    [HISTORY, 'Earlier versions: `menu File > Info > Version History` (files in OneDrive). Look first; Restore replaces what is there: confirm, or Save a copy.'],
    [/\bpassword|\bmark as final|\bprotect/i, 'Protecting: `menu File > Info > Protect Presentation`; Encrypt with Password asks for one that the user types and keeps: without it nobody opens the file again.'],
    [ONE_COLOUR, 'Colour of one thing: click its edge; `menu Home > Font Color` for text, `menu Shape Format > Shape Fill` for the area; More Colors, Custom takes a hex. Better one of the theme’s colours.'],
    [BORDER, 'Border: click it, `menu Shape Format > Shape Outline`, colour, Weight, Dashes, or No Outline; for a picture `menu Picture Format > Picture Border`.'],
    [TEXT_SIZE, 'Text size: select the box (esc once), ctrl+] bigger, ctrl+[ smaller; not under 18 point. Lines: `menu Home > Line Spacing`. Too much text: split it into two slides.'],
    [FONTS, 'Font: click the box, ctrl+shift+f or the name in the Home tab. The whole deck: `menu Home > Replace > Replace Fonts`.'],
    [LAYOUT, 'Layout: `menu Home > Layout > NAME`. Reset next to it puts boxes back in place.'],
    [WHOLE, 'A whole deck fast: outline first (title, 4 to 8 slides, close). On each: ctrl+enter to the title, type, ctrl+enter to the text, type, ctrl+m. Then look at them all.'],
    [/\b(?:look better )?design(?:er)?\b|\bthemes?\b|\blooks? (?:good|better|nice|nicer|professional|modern|great)\b|\bbeautif|\bprofessional\b/i, 'Look: press Design, pick a theme, then a Variant. press Designer (with Copilot: Design Suggestions in Home) offers layouts for this slide; click one. Not in every version.'],
    [SHAPES, 'Shape: `menu Insert > Shapes`, the kind, drag on the slide; shift keeps it round or square. Text goes straight into it.'],
  ],
};

const canva = {
  key: 'canva', exe: ['canva'], page: /[-–|] Canva$|^Canva(?:$| [-–|])/i, said: /\bcanva\b/i, ideas: ['Find a template', 'Change the colours', 'Download as PDF'],
  guide: 'Canva. Text: double-click, ctrl+a, type, esc; look first which page is marked and which box has handles. Elements, Uploads and Text are on the left. Things with a crown cost money: say so before using one. It saves by itself, ctrl+z takes back.',
  more: [
    [WHERE_TO, 'Right page: click its small picture below, or the page itself; the number is at the bottom. esc leaves a text, tab goes on to the next thing. `read` afterwards and compare.', null, 'asked'],
    [/\b(?:font|size|colou?rs?|align|spacing|bold|replace|everywhere|effects?|animat\w*|position|transparen\w*|move|bigger|smaller|crop|flip)\b/i, 'The bar above has what belongs to the chosen thing. ctrl+f finds and replaces, / opens Quick actions.', null, 'asked'],
    [put('texts?|headings?|lines?|circles?|rectangles?|shapes?|box(?:es)?'), 'With no text box open: t adds text, r rectangle, l line, c circle; ctrl+d duplicates, delete removes. More shapes: Elements.'],
  ],
  jobs: [
    // what costs money
    [/\b(?:remove|erase|delete|cut out|without|get rid of) (?:the |its |this )?(?:\w+ )?background\b|\bbackground remov|\bbg remover\b|\bcut ?out\b/i, 'Background away: belongs to paid plans; tell the user before using it. Click the picture, press Edit, press BG Remover (Background Remover), wait, look at the edges. Free ways: a cut-out from Elements, or a frame.'],
    [/\bresize (?:the |this |my )?(?:design|poster|page|post|flyer|whole|presentation|it (?:for|to|as))|\bmagic (?:switch|resize)\b|\b(?:for|as an?) (?:instagram|tiktok|facebook|linkedin|story|a story|a4|a3)\b|\b(?:other|another|different) (?:format|size)\b|\b(?:page|design) size\b/i, 'Other size: press Resize at the top (paid plans; say so first), choose, press Copy & resize so that the old one stays. Free: Create, Custom size, then copy everything over with ctrl+a, ctrl+c, ctrl+v.'],
    [/\bbrand (?:kit|colou?rs?|fonts?|logo)|\b(?:our|company|school|house) (?:colou?rs?|fonts?)\b/i, 'Brand: press Brand on the left, choose the kit, click a colour set or font to use it. Own logos and fonts there are for paid plans. Free: type the hex codes yourself, the logo as an upload.'],
    [/\bbulk\b|\bfrom (?:a |the |my )?(?:csv|list|spreadsheet)\b|\bone (?:page |card |design |certificate )?for each\b|\bfor (?:each|every) (?:name|person|guest|student|row)/i, 'One design for each row: press Apps, press Bulk create (paid plans), upload CSV or XLSX or type, right-click a text, Connect data, pick the column; press Continue, Generate. Try with two rows first.'],
    [HISTORY, 'Earlier versions: press File, press Version history (paid plans), look, press Restore (confirm) or Make a copy. Free: only ctrl+z, and copies made beforehand with File, Make a copy.'],
    [/\btranslat/i, 'Translate: press Apps or Resize, press Translate, the language, the pages; in most plans only a few for free. It makes a copy or changes the pages: look which is ticked.'],
    [/\bmagic write\b|\bcanva ai\b|\bwrite (?:it |this |the text )?with ai\b|\bmagic (?:media|design)\b/i, 'Canva’s own AI: choose the text, press Magic Write; pictures: Apps, Magic Media. Free accounts have a small allowance, paid ones more: Settings, Billing shows it. Plain words you can write yourself with `write`.'],
    [/\border (?:a |the |\d+ |some )?(?:prints?|posters?|cards?|flyers?|t-?shirts?|mugs?)|\bhave (?:it|this|them) printed\b/i, 'Ordering prints costs money: press Share, press Print with Canva, choose size and paper, stop at the price and confirm. For a printer nearby download PDF Print.'],
    // out of Canva
    [/\btransparent\b.*\b(?:background|png|logo|file|download)\b|\bpng\b.*\btransparent/i, 'Without background as a file: press Share, press Download, PNG, tick Transparent background (paid plans; say so first), press Download.'],
    [/\bpdf\b.*\bprint|\bprint(?:ing|er|able|shop| shop)?\b|\bbleed\b|\bcrop marks?\b|\bcmyk\b/i, 'For printing: press Share, press Download, PDF Print (300 dpi), tick Crop marks and bleed; for a home printer leave them off. CMYK is for paid plans. Check with File, Rulers and guides, Show print bleed; then press Download.'],
    [/\b(?:pptx|power ?point|google slides)\b.*\b(?:download|export|save|file|as)|\b(?:download|export|save|as|into|to)\b.*\b(?:pptx|power ?point)\b/i, 'As PowerPoint: press Share, press Download, PPTX, press Download. The text can be edited; animations and videos are lost, fonts change if they are not installed. Look through it in PowerPoint.'],
    [AS_VIDEO, 'Moving: press Share, press Download, MP4 Video (with sound), or GIF for a short one without, press Download. How long a page stays: the clock above it.'],
    [/\b(?:download|export|save) (?:only |just )?(?:page|slide|the (?:first|second|third|last)|some|this page)|\bonly (?:page|slide) \d/i, 'Some pages only: press Share, press Download, the kind, under Select pages untick All pages, tick those you need, Done, press Download.'],
    [/\bdownload|\bexport|\bpdf\b|\bpng\b|\bjpe?g\b|\bsvg\b|\bsave (?:it|this|that|the)\b/i, 'press Share, press Download, the kind, press Download; it lands in Downloads. PNG for pictures with text, JPG smaller, PDF Standard for mail and screen, PDF Print for printing, MP4 when it moves. SVG is for paid plans.'],
    // into Canva
    [/\bimport|\b(?:open|upload|edit|turn|bring)\b.*\b(?:pptx|power ?point|pdf|word (?:file|document)|google slides)\b/i, 'A file into Canva: on canva.com press Create (or Upload), press Upload files, the full path of the PPTX, PDF or DOCX, then open it in Projects; Google Slides: Import there. Text stays editable, not in scans; WordArt, 3D and fonts get lost: compare.'],
    [/\bdocs? (?:to|into) (?:a |an )?(?:decks?|presentation|slides)|\bdocument into (?:a |an )?(?:presentation|slides|deck)/i, 'A Canva Doc into slides: the old Convert button is gone. Take a presentation template and put the text in page by page, one thought a page; or in the Doc Pages, Add page type, Presentation.'],
    [/\bupload|\bmy own (?:pictures?|photos?|images?|logo)|\bfrom my (?:computer|pc|laptop|phone)\b/i, 'Own files: press Uploads on the left, press Upload files, type the full path, enter; when it is there click it. In a frame: drag it in.'],
    // size, place, order
    [/\bmargins?\b|\brulers?\b|\bguides?\b|\bguide lines?\b/i, 'Guides: press File, press Rulers and guides, then Show margins, or Add guides: 12 columns, 3 columns, 3x3 or Custom with exact numbers. Things catch on them. They are not printed.'],
    [EVENLY, 'Same distances: choose them all (shift+click), alt+shift+t tidies up; or press Position, Space evenly: Horizontally, Vertically.'],
    [ALIGN, 'Lining up: choose one or more (shift+click), press Position, in Arrange press Left, Center, Right, Top, Middle or Bottom. One alone goes by the page, several by one another.'],
    [EXACT, 'Exact numbers: click it, press Position, in Arrange under Advanced type Width, Height, X, Y and Rotate, enter. The lock at Ratio keeps the shape. X and Y count from the top left.'],
    [TURN, 'Turning: click it, press Position, type the degrees at Rotate, enter. Mirror: press Flip in the bar above, for pictures and graphics only.'],
    [FRONT, 'What covers what: ctrl+] forward, ctrl+[ backward. press Position, press Layers lists all on the page: click what cannot be reached, drag it up or down.'],
    [GROUP, 'Grouping: choose them (shift+click), ctrl+g; ctrl+shift+g takes them apart. Double-click goes to one inside.'],
    [/\b(?:un)?lock (?:it|this|that|these|the|all|everything|my)\b(?! (?:doors?|house|car|phone|screen|computer))|\bis locked\b/i, 'Locking: click it, alt+shift+l, or the lock in the small bar: position only, or position and looks. The same again opens it. What is locked is left out by find and replace.'],
    // pictures
    [/\b(?:photo|picture|image) frames?\b|\b(?:in|into|add|use|insert) an? (?:\w+ )?frame\b|\b(?:in|into|as) an? (?:circle|heart|star|shape|round shape|oval|letter)\b/i, 'Frame: press Elements, type "frame circle" (or another), press Frames, click one, then drag the picture onto it until it snaps in. Double-click moves the cut. Out again: right-click, Detach image.'],
    [/\b(?:photo|picture|image) grid\b|\bcollage\b|\bgrids?\b(?! view)|\bmood ?board\b/i, 'Collage: press Elements, type "grid", press Grids, click one, drag a picture into each part. Spacing in the bar above sets the gap. Double-click moves the cut.'],
    [SWAP, 'Other picture, same place: drag the new one from Uploads onto it until it snaps in; or right-click, Replace image. Then look at the cut.'],
    [/\b(?:set|make|use|put) .*\b(?:as|in|to|into) (?:the |a )?background\b|\bpage background\b|\bbackground (?:colou?r|picture|image|photo)|\b(?:change|make) (?:the )?background/i, 'Background: click an empty place of the page, press the colour tile above, choose or type a hex. Picture: right-click it, Set image as background; back with Detach image from background.'],
    [CROP, 'Cropping: double-click the picture, drag the corners, or press Crop for a fixed ratio, Done. Into a shape: a frame from Elements.'],
    [/\btransparen|\bopacity\b|\bsee-through\b|\bfaded\b/i, 'See-through: click it, press Transparency (the checked square) in the bar above, set 0 to 100. A page behind text: about 30.'],
    [/\bfilters?\b|\bbrightness\b|\bcontrast\b|\bblack and white\b|\bblur\b|\b(?:edit|adjust|improve) (?:the |this )?(?:photo|picture|image)|\bduotone\b|\bshadows?\b/i, 'Look of a picture: click it, press Edit: Adjust has brightness, contrast, saturation; Filters, and Effects such as Shadows, Duotone and Blur. Shadow for text: press Effects.'],
    [/\belements?\b|\bstickers?\b|\bicons?\b|\bgraphics?\b|\billustrations?\b|\bstock (?:photos?|images?)\b|\b(?:add|insert|put|find|want|need|get|use)\b(?!.*\bas (?:the |a )?background).*\b(?:pictures?|images?|photos?|logos?)\b/i, 'Finding things: your own are under Uploads; others: press Elements, type one or two plain words, enter, press Graphics or Photos. Filter Free leaves out what costs money. For a matching set click the three dots, See more like this.'],
    // looks
    [/\b(?:replace|change|swap)\b.*\bcolou?r\b.*\b(?:everywhere|all|every)\b|\b(?:everywhere|every|all)\b.*\bcolou?r\b/i, 'One colour everywhere: click something with it, press its colour tile, choose the new one or type the hex, then press Change all (Apply to all pages) at the bottom. Locked things and photos stay.'],
    [/\bstyles?\b(?! (?:of|from) )|\bpalette\b|\bcolou?r (?:scheme|combination|theme|set)s?\b|\bfont (?:set|pair|combination)s?\b|\bcolou?rs\b|\blooks? (?:good|better|nice|nicer|professional|modern)\b|\blook better design\b/i, 'Whole look: press Design, press Styles, click a palette or font set; again mixes the colours another way; press Apply to all pages. Then check that all text can still be read.'],
    [SAME_FORMAT, 'Same look: click the good one, press Copy style (the paint roller, ctrl+alt+c), click the other.'],
    [REPLACE, 'Replace everywhere: ctrl+f, `set Find: ...`, `set Replace with: ...`, press Replace all. It goes through all pages, not through locked things.'],
    [/\b(?:text|letter) effects?\b|\bcurved?\b.*\b(?:text|letters|words)\b|\b(?:text|letters|words)\b.*\bcurve|\bneon\b|\boutlined? (?:text|letters)/i, 'Effects for text: click it, press Effects: Shadow, Outline, Neon, Background; under Shape press Curve and set how much. One effect a page is enough.'],
    [ONE_COLOUR, 'Colour of one thing: click it, press the colour tile in the bar above, press a colour, or type the hex in the search box, enter. Several colours in a graphic: one tile each.'],
    [BORDER, 'Border: click the shape or picture, press Border style (the lines) in the bar above: kind, thickness, corners; its colour is the tile next to it.'],
    [TEXT_SIZE, 'Text size: click the box, type the number in the bar above, enter; ctrl+shift+. bigger, ctrl+shift+, smaller. Line and letter distance: press Spacing. A poster title takes about a tenth of the height.'],
    [FONTS, 'Font: click the text, press its font name above, type a name in the search, click. For all: press Change all at the bottom left. Two fonts are enough; with a crown costs money.'],
    // pages
    [/\b(?:page|slide) numbers?\b|\bnumber the (?:pages|slides)\b/i, 'Page numbers: press Text, under Dynamic text press Page numbers, choose format and pages, press Apply to all pages. They follow when pages move.'],
    [/\bgrid view\b|\boverview\b|\ball (?:the )?(?:pages|slides) (?:at once|together)/i, 'Overview: press Grid view at the bottom right (ctrl+alt+3 in the program); drag pages there, ctrl+click chooses several, double-click goes back in.'],
    [MOVE, 'Moving pages: press Grid view at the bottom right, drag the page to its place; then check the order.'],
    [SKIP, 'Leaving a page out: press the Hide (eye) sign of the page or right-click its small picture, Hide page. Presenting skips it; whoever copies the design still sees it.'],
    [REMOVE, 'Deleting pages: right-click the small picture of the page, press Delete page; look at the number first. ctrl+z brings it back.'],
    [/\b(?:new|another|add (?:a|an|\w+)|blank|empty|duplicate|copy (?:this|the)) (?:\w+ )?(?:page|slide)s?\b/i, 'New page: ctrl+enter, or the + next to the last one. The same again: right-click its small picture, Duplicate page. Its layouts are in Design, under the template.'],
    // movement, sound, presenting
    [ONE_BY_ONE, 'Point by point: each point a text of its own; click it, press Animate, choose a calm one, under Presentation settings switch on Appear on click. Click order sorts them.'],
    [TRANSITION, 'Transition: right-click between two pages below, press Add transition, choose Dissolve or Match & Move, press Apply between all pages. The last on the page and the first on the next have to be alike for a match.'],
    [ANIMATE, 'Animation: click the thing, or an empty place for the page, press Animate, pick; On enter, On exit or both. Some have a crown. All at once: the page animation, Apply to all pages. Remove animation is at the bottom.'],
    [/\btiming\b|\bhow long\b.*\b(?:page|slide|shown|seen)\b|\b(?:page|slide)s? .*\b\d+ seconds\b|\btrim\b|\bcut the (?:video|clip)\b/i, 'Times: the clock in the bar above sets the seconds of a page (Apply to all pages). One thing: right-click, Show element timing, drag its ends. Video: click it, press the scissors, drag the ends, Done.'],
    [VIDEO, 'Video: Uploads for your own, Elements, Videos for others; YouTube: paste its address on the page. The scissors above cut it, Playback has loop and autoplay.'],
    [SOUND, 'Sound: press Elements, press Audio, type a mood, listen, click. It lies under the pages; drag its ends, Volume and Fade above. With a crown it costs money.'],
    [NOTES, 'Speaker notes: press Notes at the bottom left, `write`; each page has its own. Printed: Download, PDF, tick Include notes.'],
    [/\bcanva live\b|\baudience\b|\bq ?& ?a\b|\bquestions from\b/i, 'Canva Live: press Present, Presenter view, press Canva Live, Start session; the audience goes to canva.live with the code. Others see it then: say so first.'],
    [LOOP, 'By itself: the arrow at Present (or Share, Present), Autoplay, choose the seconds a page, press Present. It repeats until esc.'],
    [PRESENTER, 'Presenter view: the arrow at Present, press Presenter view, press Present: two windows; share the one for the audience, keep the one with notes and clock. A phone steers it with Share remote control.'],
    [PRESENTING, 'Presenting: ctrl+alt+p or press Present, Full screen; right and left move, esc ends. In it: b blur, c confetti, d drumroll, q quiet, u curtain, 1 to 9 a timer of so many minutes.'],
    [RECORD, 'Recording: the arrow at Present, press Present and record, Go to recording studio, allow camera and microphone, Start recording. At the end there is a link and a download.'],
    // data, links, others
    [CHART, 'Chart: press Elements, press Charts, the kind; press Edit, fill the Data table at the left or upload a CSV or XLSX. Colours are above. Compare a few numbers afterwards.'],
    [TABLE, 'Table: press Elements, type "table", press Tables, click one. Double-click a cell to type, tab moves on; the three dots at a row or column add or delete. Merging: shift+click cells, right-click, Merge cells.'],
    [/\bqr\b/i, 'QR code: press Apps, type "QR code", open the one by Canva, paste the address, press Generate code. At least 2 cm in print, dark on light; try it with a phone.'],
    [LINK, 'Link: click the text or shape, ctrl+k, paste the address or pick a page of this design, enter. It works in PDF, on the web and when presenting, not in a PNG.'],
    [COMMENT, 'Comment: click the thing, ctrl+alt+n, type (@ names somebody and tells them: confirm), press Comment.'],
    [/\b(?:folders?|projects?)\b.*\b(?:move|put|make|create|new|sort)\b|\b(?:move|put|make|create|new|sort)\b.*\bfolders?\b/i, 'Folder: on canva.com press Projects, press Add new, Folder, the name. Into it: the three dots at the design, Move to folder. In an open design: File, Move to folder.'],
    [/\b(?:rename|change the name|call (?:it|this))\b/i, 'Name: click the title in the bar at the top, ctrl+a, type, enter.'],
    [/\b(?:deleted|lost) (?:my |the |a )?(?:design|page)|\b(?:from|in|out of) the trash\b/i, 'Deleted designs: on canva.com press Projects, press Trash, the three dots, Restore. They stay 30 days.'],
    [ALT, 'Alt text: right-click the picture, press Alternative text (or More first), write what it shows, up to 250 letters, Save.'],
    [ACCESSIBLE, 'Accessibility: press File, press Accessibility, Check design accessibility: contrast, small text, missing alt text; press a finding to go there.'],
    [/\b(?:schedule|publish|post) (?:it|this|the)\b.*\b(?:instagram|facebook|linkedin|tiktok|social|web|website|on|to)\b/i, 'Out into the world: press Share, then the network, Schedule (paid plans) or Website. Show the user text and picture first and confirm: others will see it at once.'],
    [SHARE, 'Sharing: press Share, the address and Can view, Can comment or Can edit. By link: change Only you can access to Anyone with the link, choose the role, Copy link. Confirm first: whoever gets the link gets in.'],
    // beginning
    [/\bcustom size\b|\bblank (?:design|canvas)\b/i, 'Own size: on canva.com press Create, press Custom size, choose the unit (px, mm, cm, in), `set Width: ...`, `set Height: ...`, press Create new design.'],
    [/\btemplates?\b|\b(?:make|create|design|start|need)\b(?! (?:the|this|it|that|these|sure)\b).*\b(?:presentation|slides|deck|poster|flyer|logo|invitation|cards?|cv|resume|menu|banner|post|story|brochure|certificate|infographic|thumbnail|design)\b/i, `Start from a template: open ${WEB.canva}, tick Free, click one that suits the content, press Customize this template. In an open design: press Design, Templates, search. Replace every sample text and picture.`],
    [DIAGRAM, 'Diagram: press Elements, type "flowchart", "timeline" or "mind map", click one. On a whiteboard: click a shape, the arrows at its sides add joined ones.'],
  ],
};

// Canva before PowerPoint: "Talk.pptx - Canva" is a page of Canva.
module.exports = { programs: [slides, canva, powerpoint] };
