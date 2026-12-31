'use strict';
// Blender, when Bob works in its own window beside the user. What he makes out of sight is another matter, see ../craft/blender.
//
// Blender draws its whole interface itself, so Windows knows no button of it by name: keys, F3 and places are the only ways.
// All of this is for the keys as they come with Blender 4.2 to 5.x. F3 stands in for the keys of a number pad, which many
// laptops lack, and for signs that lie elsewhere on other keyboards. Code is never written into Blender's console: that could
// reach files and the network without any of Bob's questions.

const programs = [
  {
    key: 'blender', exe: ['blender'], said: /(?<!\b(?:an?|the|my|your|our|his|her|hand|stick|immersion|kitchen|food|smoothie|bar) )\bblender\b(?! (?:bottle|jug|jar|blades?|recipes?)\b)|\b(?:a|the|my|your|our) blender (?:file|window|project|scene|render|model|animation)\b/i,
    ideas: ['Round these edges', 'Light this scene nicely', 'Why is this face black?'],
    guide: 'Blender. Move the pointer into the intended editor. Check mode and selection first. Use visible controls or keys. Letters are sent with `key`, not `type`. g moves, r turns, s scales, then x, y or z and a number: key g z 2 enter. tab edit mode, shift+a add, shift+d copy, delete removes, ctrl+z undo. f3 searches this context. Read the match before enter. Check the result before repeating.',
    more: [
      [/\b(?:make|create|model|build|sculpt|design|add|put)\b(?! (?:it|this|that) \w+er\b)/i, 'Made by hand it is finished only with: its small parts (an apple: dimple, stalk, leaf), Shade Smooth, a material with its own Base Color on each part, a light, and key z, Material Preview, so that they see the colours. Do that unasked.', null, 'asked'],
      [/\b(?:view|look|see|show|zoom|closer|front|side|top|behind|frame|centre|center|find|lost|where)\b/i, 'View: home shows all; f3 with Frame Selected, or Viewpoint and Front, Right, Top or Camera; scroll zooms.'],
      [/\b(?:select|deselect|pick|click|choose|all|everything|only|these|this)\b/i, 'Select: click, a all, alt+a none, ctrl+i the others; in edit mode 1 points, 2 edges, 3 faces.'],
      [/\b(?:nothing happens|(?:does(?: not|n[’']t)|won[’']t|is(?: not|n[’']t)) (?:do|work|react|let)\w*|stuck|greyed)\b/i, 'If a command is missing, check the editor under the pointer, mode at top left and active object. Read any dialog first. Recheck the header or geometry before retrying. Never duplicate an operation just because its menu closed.'],
    ],
    jobs: [
      // Building
      [/\bextrud|\bpull (?:it|this|that|the \w+) (?:out|up)\b|\binset|\bpush (?:it|this|that|the \w+) in\b/i, 'Extrude: edit mode, key 3, click the face, key e, a number, enter. Inset: key i, a number, enter. Leaving an extrude with esc keeps the doubled points where they are: ctrl+z takes them away.'],
      [/\bloop ?-?cuts?\b|\bedge loops?\b.*\b(?:add|insert|put)|\b(?:add|insert|put) (?:\w+ ){0,3}(?:edge )?loops?\b/i, 'Loop cut: edit mode, pointer on an edge that the cut shall cross, key ctrl+r, a number for several, click, then right-click to keep it in the middle.'],
      [/\bbevel|\bchamfer|\bround(?:ed|er)?\b.*\b(?:edges?|corners?|it|this|these|off)\b|\bsofter edges/i, 'Bevel: edit mode, select the edges, key ctrl+b, a width, enter; f9 then sets the segments. Corners: ctrl+shift+b. Apply the scale before (object mode, ctrl+a, Scale), or it comes out uneven.'],
      [/\bknife\b|\bcut (?:a|an|the|this|through|across|along|into)\b|\bbisect|\bslice/i, 'Knife: edit mode, key k, click the points of the cut, enter; esc drops it. j joins two chosen points across a face. Straight through everything: f3, Bisect, then drag a line.'],
      [/\bmerge|\bdoubles\b|\bduplicate (?:vertices|verts|points)|\bweld/i, 'Merge: edit mode, select, key m, then At Center or By Distance. Doubles of the whole model: key a, key m, By Distance; it says below how many went.'],
      [/\bbridge|\bfill\b|\bholes?\b|\bclose (?:the|this) (?:gap|opening)/i, 'Holes: edit mode, click X Y +alt on its rim, key f for one face, or ctrl+f, Grid Fill. Two rims: select both, ctrl+e, Bridge Edge Loops. Every hole: key a, f3, Fill Holes.'],
      [/\bselect\b.*\b(?:loops?|rings?|linked|connected|island|part|similar)\b/i, 'Loops: click X Y +alt on one of its edges, with shift as well for one more. ctrl+l takes all that hangs together, l the piece under the pointer, ctrl+numadd grows, shift+g finds similar ones.'],
      [/\bproportional|\bsmoothly (?:move|pull|push)|\bsoft selection|\bdrag\w* (?:the )?(?:rest|area) along/i, 'Soft change: key o turns proportional editing on, then g, r or s; scroll while it moves sets how far it reaches, enter ends it. key o turns it off again.'],
      [/\bnormals?\b|\binside out\b|\b(?:black|dark|see-?through|missing|invisible) (?:face|spot|patch|side|part)s?\b|\b(?:face|side|patch)\w* (?:(?:is|are|looks?) )?(?:black|dark|missing|invisible)/i, 'Dark or missing faces mostly look inwards: edit mode, key a, key shift+n. If a patch stays dark there may be two faces in one place: key a, key m, By Distance.'],
      [/\bsmooth(?:er)?\b|\bfacett?ed\b|\bblocky\b|\bshad(?:e|ing) (?:smooth|flat)/i, 'Smooth look: object mode, right-click the object, Shade Smooth, or Shade Auto Smooth to keep the hard edges. Really rounder: key ctrl+2 adds a Subdivision Surface.'],
      [/\bappl(?:y|ied) (?:the )?(?:scale|rotation|transforms?|location)|\bstretched\b|\buneven/i, 'Apply: object mode, key ctrl+a, then Scale or All Transforms. Do it before bevels, UVs, rigs and exports; an object with a scale other than 1 (key n shows it) behaves oddly.'],
      [/\borigin\b|\bpivot\b|\b3d cursor|\bsnap/i, 'Origin: object mode, f3, Origin to Geometry, or Origin to 3D Cursor. shift+s moves the cursor or the selection to each other. shift+tab turns snapping on and off.'],
      [/\bjoin\b|\bseparate\b|\bparent|\bsplit\b|\bgroup\b/i, 'Join: select all, the main one last, key ctrl+j. Separate: edit mode, select, key p. Parent: the parent clicked last, key ctrl+p; alt+p takes it back. m puts objects into a collection.'],
      [/\bhide\b|\bunhide\b|\bisolate|\bonly (?:this|the) (?:object|one|part)/i, 'Hide: key h, all back with alt+h, hide the others with shift+h. What is hidden here may still be in the render: that is the camera sign in the Outliner.'],
      // Modifiers
      [/\bbooleans?\b|\bsubtract|\bcut (?:a |the )?(?:\w+ )?(?:hole|shape) (?:in|into|out|with)/i, 'Boolean: select the main object, add the modifier Boolean, Difference, pick the cutter, then hide it. Both must be closed, with scale applied; let them cross clearly, not lie face on face.'],
      [/\bmirror|\bsymmetr/i, 'Mirror: the modifier works about the origin of the object, so put that in the middle and apply the scale; Clipping holds the seam together. Just turned over once: key ctrl+m, x, enter.'],
      [/\bmodifiers?\b|\bsubdivi|\barray\b|\bsolidify|\bdecimate|\bthickness\b/i, 'Modifier: Properties editor, tab with the spanner, Add Modifier, then type its name. They work from top to bottom. With the pointer on one, ctrl+a applies it, x removes it. key ctrl+2 is Subdivision at once.'],
      [/\b(?:fewer|less|reduce|too many) (?:the )?(?:polygons?|polys?|triangles|tris|faces|vertices)|\bpoly ?-?count|\bretopo/i, 'Fewer faces: the modifier Decimate, Ratio 0.5 is half; it shows the count. Numbers for the scene: Viewport Overlays (top right), Statistics. For something that bends, f3, QuadriFlow Remesh is cleaner.'],
      // Sculpting, skin and nodes
      [/\bsculpt|\bbrush|\bremesh|\bdyntopo|\bclay\b/i, 'Sculpt: object mode, key ctrl+tab, Sculpt Mode. Drag to work; key f size, shift+f strength, ctrl held digs in, shift held smooths. ctrl+r remeshes evenly. From 4.3 the brushes are in the strip below.'],
      [/\buvs?\b|\bunwrap|\bseams?\b/i, 'UVs: apply the scale; edit mode, select edges, ctrl+e, Mark Seam; then key a, key u, Unwrap. Without seams: key u, Smart UV Project. The UV Editing tab at the top shows them flat.'],
      [/\btexture ?-?paint|\bpaint (?:on|onto|the|it|this)\b(?! weights?)/i, 'Texture paint: UVs first; the Texture Paint tab, + beside Texture Slots, Base Color. key f size, shift+f strength. The painted picture is a file of its own: Image, Save, or it is lost.'],
      [/\bgeometry nodes?|\bscatter|\bprocedural/i, 'Geometry nodes: the tab Geometry Nodes, New. Scatter: Distribute Points on Faces, Instance on Points, then Join Geometry with the surface. Everything runs from Group Input to Group Output.'],
      [/\bnodes?\b|\bimage texture|\bnormal map|\bshader editor|\bpbr\b|\btextures?\b/i, 'Nodes: shift+a and the name adds one, drag from dot to dot joins, x removes, m mutes, home shows all. Picture on it: Image Texture, Color into Base Color; roughness and normal maps on Non-Color.'],
      [/\bmaterials?\b|\bcolou?r\b|\bmetal|\bglass\b|\bshiny|\bglow|\bemission|\bglossy/i, 'Material: Properties, the ball tab, New: Base Color, Metallic, Roughness (0 is a mirror). Glass: Transmission 1, Roughness 0. Glow: Emission Strength. It shows only in Material Preview: key z, pick it.'],
      // Moving
      [/\barmature|\brig(?:ging|s|ged)?\b|\bbones?\b|\bskeleton/i, 'Rig: apply the scale; shift+a, Armature; edit mode, key e draws out the next bone. Then click the model, the armature with +shift, key ctrl+p, With Automatic Weights. Names with .L and .R can be mirrored.'],
      [/\bweights?\b|\bweight ?-?paint|\bdeform/i, 'Weights: click the armature, the model with +shift, key ctrl+tab, Weight Paint. Red follows the bone fully, blue not at all. Weights, Normalize All sets them right; key f is the brush size.'],
      [/\bpos(?:e|es|ing)\b/i, 'Pose: click the armature, key ctrl+tab. r turns a bone, alt+r and alt+g set it back, key a then i keeps the pose at this frame. ctrl+c, then ctrl+shift+v puts it on the other side.'],
      [/\brender\w*\b.*\b(?:video|animation|movie|mp4)|\b(?:video|mp4)\b/i, 'Video: Output tab, folder, FFmpeg Video (in 5.x first Media Type: Video), Encoding: MPEG-4 and H.264; ctrl+s; then ctrl+f12. It takes long and esc ends it. Many save PNG frames instead, which survive a crash.'],
      [/\bgraph editor|\bcurves?\b|\beas(?:e|ing)\b|\blinear\b|\bloop(?:s|ing)?\b|\bcyclic|\bbounce/i, 'Timing: ctrl+tab over the Dope Sheet turns it into the Graph Editor. Select keys, t sets how it runs between them (Linear, Bounce), v the handles, shift+e, Make Cyclic lets it go on for ever.'],
      [/\banimat|\bkey ?-?frames?\b|\btimeline|\bdope ?sheet|\bframes?\b/i, 'Animation: at the first frame key i in the 3D view, go on, change it, key i again. shift+left first frame, shift+right last, right one on, space plays. Keys in the Timeline: g and a number moves, shift+d copies.'],
      // Pictures
      [/\bcompositi?(?:ng|or)|\bbloom|\bglare|\bvignette/i, 'Compositor: the tab Compositing; tick Use Nodes in 4.x, press New in 5.x. shift+a, Glare between Render Layers and the last node makes things glow. It counts at the next f12.'],
      [/\btransparent|\bno background|\bwithout (?:a |the )?background|\balpha\b/i, 'No background: Properties, Render tab, Film, tick Transparent. Then Output tab: PNG, Color RGBA.'],
      [/\bnois[ey]|\bgrainy|\bcycles\b|\beevee\b|\bsamples?\b|\bslow\b|\bgpu\b/i, 'Render tab: EEVEE is quick, Cycles lifelike and slow. Grain in Cycles: Denoise, or more samples (256 is often enough). Graphics card: Edit, Preferences, System, then Device: GPU Compute.'],
      [/\brender|\boutput\b|\bresolution/i, 'Render: size and format in the Output tab, ctrl+s, then f12. In the window of the picture shift+alt+s saves it: nothing is kept by itself. f11 shows the last one, esc ends it.'],
      [/\bcamera|\bfocal|\bdepth of field|\bblurr?y background/i, 'Camera: set the view as it should be, f3, Align Active Camera to View. f3, Viewpoint Camera looks through it. Lens and Depth of Field: the camera tab in Properties, with the camera selected.'],
      [/\blight(?:s|ing)?\b|\blit\b|\bhdri?\b|\btoo dark|\bshadows?\b/i, 'Light: shift+a, Light, Area: a big one is soft, a small one hard; Power in its own tab. One strong from the side, one weak from the other, one behind. key z, Rendered shows it. World tab: Environment Texture for an HDRI.'],
      // Files and sizes
      [/\b3-?d ?-?print|\bprint(?:able|ing|er)?\b|\bmanifold|\bwatertight/i, 'For a printer: one closed body, real size, scale applied, walls of 1.2 mm or more. The extension 3D Print Toolbox checks it. f3, Export STL: a slicer reads each unit as 1 mm, so scale it for that.'],
      [/\bunits?\b|\b\d+(?:\.\d+)? ?(?:mm|cm|m|inch(?:es)?|met(?:er|re)s?)\b|\bdimensions?\b|\bexact size|\breal size/i, 'Size: object mode, key n, Item, Dimensions: click by position, type 5 cm, enter; then ctrl+a, Scale. Scene tab, Units sets Millimeters; Unit Scale 0.001 makes one unit a millimetre.'],
      [/\bexport|\bfbx\b|\bglb\b|\bgltf\b|\bstl\b|\bobj\b|\busd\b|\bunity\b|\bunreal\b|\bgodot\b/i, 'Export: apply scale and rotation, select it, f3, Export and the format. Tick the choice for selected objects only. Unity and Unreal: FBX. Web and Godot: glTF, Format glTF Binary (.glb).'],
      [/\bimport|\bappend|\bfrom another (?:file|project)/i, 'Import: f3, Import and the format. Out of another .blend: f3, Append, open the file, then the folder Object or Material. Too big or too small: s and a number, then ctrl+a, Scale.'],
      [/\brecover|\bcrash|\blost my|\bauto ?-?save|\bundo history/i, 'Lost work: File, Recover, Last Session or Auto Save. Older states lie beside the file as .blend1. Edit, Undo History goes back many steps.'],
      [/\bworkspace|\bfull ?screen|\bpanels?\b|\bside ?bar|\blayout\b/i, 'Room: ctrl+space lets the editor under the pointer fill the window, again brings all back. n opens the panel at the right, t the tools. ctrl+pagedown is the next tab at the top.'],
      [/\btext\b|\bletters\b|\blogo\b/i, 'Text: shift+a, Text; tab, backspace the old word, `type` the new one, tab. Its own tab has Font, and Extrude and Bevel under Geometry. To shape the letters: right-click, Convert To, Mesh.'],
      [/\bpython|\bscripts?\b|\bconsole\b/i, 'No code goes into the Python Console or the Text Editor, and no script of others is run: it could reach files and the internet. Do it by keys, modifiers or nodes.'],
    ],
  },
];

module.exports = { programs };
