# Taught jobs, Blender and music editors

Windows check on 30 December 2026, starting at Bob 9.0.0 (`4faf1a86`). This is a development update. The installed application and public release are unchanged.

## Taught jobs

A successful click or a model saying “done” cannot by itself earn mastery. Bob checks the demonstrated end state. He looks for new receipts, saved values, actual cell addresses and the state of visible Settings controls. A download must be a single new, stable file. File operations must leave all required outputs in place. A source missing before a deletion proves nothing.

An interruption can leave the focus on a dismissed notice. For a demonstrated select-all replacement Bob checks the document name, finds a single document control and checks its focus before typing. He can reapply a demonstrated search if a notice left several download buttons. A keyboard choice such as “H” can now teach the selected value “High”.

- If a job sends something, include a visible confirmation in the demonstration when possible. If the app offers no receipt, check its history before repeating the job.
- Re-teach any existing lesson that already recorded the wrong source PDF or an abbreviated drop-down choice. This update does not rewrite stored lessons.
- Workbook addresses alone cannot identify one of several sheets. Bob treats that check as inconclusive. The tests write and read real XLSX files without opening Excel.

## Blender

Try “Make a teal film camera in Blender” or “Make a 3D model of a grand piano”. Simple single-object requests can start with a local draft. Extra instructions, references, changes to existing work and multi-object scenes retain the design loop. Bob still uses the normal Blender permission, code guard, render and quality checks. Later review can use the model.

The eight editable assemblies are a film camera, grand piano, telescope, espresso machine, birdhouse, wishing well, submarine and lighthouse. The piano spans 88 separate keys. Flat-face overlap checks now use the projected geometry to distinguish adjacent rotated parts from coincident faces. A missing final export leaves a warning alongside the usable scene.

Blender 5.2.3 LTS ran headlessly on Windows. All eight assemblies passed checks for transforms, geometry and materials. Both sample scenes rendered without detected holes, flipped geometry, floating parts or clipped framing. A simple camera request produced a scene and picture with no model request in the zero-review test. This does not measure artistic quality across arbitrary requests.

## Music and menus

Try “Where is the mixer in FL Studio?”, “How do I open the modifier stack in Blender?” or “Where is export in Ableton Live?”. Bob answers supported menu questions locally. A foreground editor takes priority over an implicit change to a recent draft. To work on a particular draft, say its title.

Bob checks exported project files and REAPER stem references, distinguishes opening a file from seeing its name in the expected editor, and checks FL Studio script contents before installation. Installing a script still requires consent. The user imports notes inside FL Studio. Live and BandLab handoffs prepare files and give import steps. Bob makes no upload.

The menu guidance draws on the [Blender keymap](https://docs.blender.org/manual/en/latest/interface/keymap/blender_default.html), [FL Studio shortcuts](https://www.image-line.com/fl-studio-learning-content/fl-studio-online-manual/html/basics_shortcuts.htm) and [Live keyboard navigation](https://www.ableton.com/en/live-manual/12/accessibility-and-keyboard-navigation/). Custom shortcuts and plugins can change how a particular window behaves.

## Verification

The five existing replay sets cover 54 demonstrations in five conditions each. The independent goal checks found 270 correct final states and zero incorrect completion claims. In 215 runs the model stand-in received no calls. In 43 runs Bob explicitly reported uncertainty, including 40 sends without a recorded receipt and three Settings runs. A correct final state in the simulator does not imply Bob could observe it. These are development fixtures, some used to diagnose the failures. They do not establish a success rate on unseen customer workflows.

Run each set with `node test/master-bench.js --set SET --jobs 4`, replacing SET with `known`, `unseen`, `blind`, `blind2` or `blind3`. The desktop, applications and model replies in this benchmark are simulated. The file changes are real and confined to test data.

```powershell
node --require ./test/own-home.js --test test/master-results.test.js test/studio-handoff.test.js test/blender-workshop.test.js
```

Set `BOB_BLENDER_EXE` to the local Blender executable for the end-to-end render test. Run the additional geometry checks from the repository root with the same executable.

```powershell
& $env:BOB_BLENDER_EXE --background --factory-startup --disable-autoexec --python-exit-code 1 --python test/blender-workshop.py
```

The music checks used Bob’s own exported REAPER, LMMS and DAWproject files, a Python stand-in for the FL piano roll, and simulated program windows. Live imports, playback and keyboard navigation in installed music applications still need testing. The installed Blender was used for modeling and rendering. Interactive menu operation was tested through routing and guidance fixtures.
