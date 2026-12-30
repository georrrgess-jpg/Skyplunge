'use strict';
// DaVinci Resolve: where it is, whether its scripts can be used, and a script that builds a cut (see README.md) as a new project in it.
//
// The main road for everybody is a timeline file (timelines.js, FCPXML) and File > Import > Timeline in Resolve. The script is for those whose
// Resolve still runs scripts, and does what such a file cannot: project settings, the look, marker colours, a job in the render list.
//
// The script is Lua, as Resolve needs nothing else installed for that. Its code is all ours and always the same; what comes from the cut stands
// in one table of quoted values, so a file name or a title can never turn into code.
//
// Written after the README of Resolve’s own scripting folder (of 24 July 2026) and run against a strict pretend Resolve in the tests. NOT tried
// in a real one, as none can run here. What is only reported by others and not in that README is marked “reported” below.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const safe = require('../../safe-file');
const { matching } = require('../find');
const { rateOf, source, spine, inside, tracks, audible, voice, picture, cdl, lutOf, timecode, line } = require('./timelines');

const MARK = '-- Made by Bob for DaVinci Resolve.'; // the first line of our scripts: only files with it are ever changed or removed
const QUESTION = 'Shall I put a small script into DaVinci Resolve’s own script folder? You then start it there under Workspace > Scripts, and it builds the film as a new project without touching your others.';

// ----------------------------------------------------------------------------------------------------------------------- values for Lua

/** A text as Lua writes it: only quotes, backslashes and control characters mean anything between quotes, and each becomes a number. */
// eslint-disable-next-line no-control-regex
const quote = (s) => `"${String(s).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').replace(/["\\\u0000-\u001f\u007f]/g, (c) => `\\${String(c.charCodeAt(0)).padStart(3, '0')}`)}"`;
function lua(v, deep = 1) {
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('A number for the script is none.'); return String(+v.toFixed(6)); }
  if (typeof v === 'string') return quote(v);
  const pad = '  '.repeat(deep), list = Array.isArray(v) ? v.map((e) => lua(e, deep + 1)) : Object.entries(v).filter(([, e]) => e !== undefined && e !== null).map(([k, e]) => { if (!/^[a-z]\w*$/i.test(k)) throw new Error('A name in the script has to be ours.'); return `${k} = ${lua(e, deep + 1)}`; });
  const flat = `{ ${list.join(', ')} }`;
  return !list.length ? '{}' : flat.length < 150 && !flat.includes('\n') ? flat : `{\n${list.map((l) => `${pad}${l},`).join('\n')}\n${'  '.repeat(deep - 1)}}`;
}

// ------------------------------------------------------------------------------------------------------------------------- the script

const CODE = `
local problems, done = {}, {}
local function problem(text) problems[#problems + 1] = text print("  ! " .. text) end
local function say(text) print("  " .. text) end

-- Versions differ in what they know, so each function is looked for first, and an error in one does not end the whole.
local function can(object, name)
  local ok, found = pcall(function() return object[name] end)
  return ok and found ~= nil
end
local function call(object, name, ...)
  if object == nil or not can(object, name) then return nil end
  local ok, a = pcall(object[name], object, ...)
  if not ok then problem(name .. " did not work: " .. tostring(a)) return nil end
  return a
end
local function finish(stopped)
  print("")
  if stopped then print("Stopped: " .. stopped) else print("Done: " .. job.title) end
  if #problems > 0 then print(#problems .. " thing(s) to look at:") for i, text in ipairs(problems) do print("  " .. i .. ". " .. text) end end
end

local function main()
  print("Bob: " .. job.title)
  -- The menu gives scripts a ready “resolve”; the others are for the Console and older versions.
  local app = resolve
  if app == nil and type(Resolve) == "function" then local ok, got = pcall(Resolve) if ok then app = got end end
  if app == nil and bmd ~= nil and can(bmd, "scriptapp") then local ok, got = pcall(bmd.scriptapp, "Resolve") if ok then app = got end end
  if app == nil then return finish("this DaVinci Resolve does not let scripts in. From 21.1 on that needs the Studio version. Use File > Import > Timeline with the .fcpxml file instead.") end
  local manager = call(app, "GetProjectManager")
  if manager == nil then return finish("Resolve did not give me its projects.") end

  -- Making a project leaves the open one, so that is saved first. If that fails nothing is done, or somebody’s work would be lost.
  if call(manager, "GetCurrentProject") ~= nil and not call(manager, "SaveProject") then
    return finish("I couldn't save the project that is open. Save it yourself (Ctrl+S), then start this script again.")
  end
  local project, name
  for i = 1, 60 do
    name = job.title .. (i > 1 and (" " .. i) or "")
    project = call(manager, "CreateProject", name) -- nothing comes back when the name is taken
    if project ~= nil then break end
  end
  if project == nil then return finish("Resolve did not make a new project.") end
  say("New project: " .. name)

  -- The rate can only be set while there is no timeline yet.
  local function set(key, value) if not call(project, "SetSetting", key, value) then problem("The project setting " .. key .. " stayed as it was (wanted: " .. value .. ").") end end
  set("timelineResolutionWidth", tostring(job.width))
  set("timelineResolutionHeight", tostring(job.height))
  set("timelineFrameRate", job.rate)
  local rate = tonumber((tostring(call(project, "GetSetting", "timelineFrameRate") or ""):match("[%d%.]+")))
  if rate == nil or math.abs(rate - job.fps) > 0.02 then return finish("The project runs at " .. tostring(rate) .. " frames a second instead of " .. job.rate .. ", so every cut would be in the wrong place.") end

  local pool = call(project, "GetMediaPool")
  if pool == nil then return finish("Resolve did not give me the media pool.") end
  local timeline
  if job.file then
    timeline = call(pool, "ImportTimelineFromFile", job.file, { timelineName = job.title, importSourceClips = true })
    if timeline == nil then return finish("Resolve could not import " .. job.file .. ". Try File > Import > Timeline by hand.") end
  else
    timeline = call(pool, "CreateEmptyTimeline", job.title)
    if timeline == nil then return finish("Resolve did not make a timeline.") end
  end
  call(project, "SetCurrentTimeline", timeline)
  local zero = call(timeline, "GetStartFrame") or 0

  -- Colour, for a clip that is already on the timeline.
  local luts = false
  local function look(item, clip)
    if clip.cdl then
      local c = clip.cdl
      if not call(item, "SetCDL", { NodeIndex = "1", Slope = c.slope, Offset = c.offset, Power = c.power, Saturation = c.saturation }) then problem("The colours of " .. clip.name .. " could not be set.") end
    end
    if clip.lut then
      if not luts then luts = true call(project, "RefreshLUTList") end
      local graph = call(item, "GetNodeGraph") -- from version 19 on; before, the clip itself took it
      local ok
      if graph ~= nil then ok = call(graph, "SetLUT", 1, clip.lut) else ok = call(item, "SetLUT", 1, clip.lut) end
      if not ok then problem("The LUT " .. clip.lut .. " was not taken for " .. clip.name .. ". Resolve only takes those in its own LUT folder (Project Settings > Color Management > Open LUT Folder).") end
    end
  end

  if job.file then
    -- Everything is in the file; only what it cannot hold is put on top. Clips are found by their place, as crosses move their edges.
    local span = (call(timeline, "GetEndFrame") or 0) - zero
    if math.abs(span - job.frames) > 1 then problem("The timeline is " .. span .. " frames long instead of " .. job.frames .. ".") end
    local rows = {}
    for _, clip in ipairs(job.clips) do
      if clip.cdl or clip.lut then
        rows[clip.track] = rows[clip.track] or call(timeline, "GetItemListInTrack", "video", clip.track) or {}
        local middle, found = zero + clip.at + math.floor(clip.frames / 2), nil
        for _, item in ipairs(rows[clip.track]) do
          local from = call(item, "GetStart") or 0
          if middle >= from and middle < from + (call(item, "GetDuration") or 0) then found = item end
        end
        if found then look(found, clip) else problem("I didn't find " .. clip.name .. " again on the timeline, so its colours are missing.") end
      end
    end
  else
    local media = {}
    for i, file in ipairs(job.media) do
      local got = call(pool, "ImportMedia", { file })
      media[i] = type(got) == "table" and got[1] or nil
      if media[i] == nil then problem("Resolve could not open " .. file .. ".") end
    end
    for _ = (call(timeline, "GetTrackCount", "video") or 1) + 1, job.pictures do if not call(timeline, "AddTrack", "video") then problem("There is a video track too few.") end end
    for _ = (call(timeline, "GetTrackCount", "audio") or 1) + 1, job.sounds do if not call(timeline, "AddTrack", "audio", "stereo") then problem("There is an audio track too few.") end end

    -- endFrame is the frame after the last one (reported, the README does not say). Should a version count otherwise, the length shows it.
    -- For a file of another rate it is no whole frame; the README allows that.
    local slack = 0
    local function put(clip)
      if media[clip.media] == nil then return nil end
      local more = slack
      for try = 1, 3 do
        local info = { mediaPoolItem = media[clip.media], startFrame = clip.first, endFrame = clip.last + more * clip.per, trackIndex = clip.track, recordFrame = zero + clip.at }
        if clip.only then info.mediaType = clip.only end
        local got = call(pool, "AppendToTimeline", { info })
        local item = type(got) == "table" and got[1] or nil
        if item == nil then problem(clip.name .. " could not be put at frame " .. clip.at .. ".") return nil end
        local off = clip.frames - (call(item, "GetDuration") or clip.frames)
        if off == 0 then slack = more return item end
        if try == 3 or math.abs(off) > 2 or not can(timeline, "DeleteClips") then problem(clip.name .. " at frame " .. clip.at .. " is " .. math.abs(off) .. " frame(s) too " .. (off > 0 and "short" or "long") .. ".") return item end
        call(timeline, "DeleteClips", got, false)
        more = more + off
      end
    end
    for _, clip in ipairs(job.clips) do
      local item = put(clip)
      if item ~= nil and clip.only ~= 2 then
        for _, p in ipairs({ { "Scaling", clip.scaling }, { "ZoomX", clip.zoom }, { "ZoomY", clip.zoom }, { "Pan", clip.pan }, { "Tilt", clip.tilt } }) do
          if p[2] and not call(item, "SetProperty", p[1], p[2]) then problem(p[1] .. " of " .. clip.name .. " could not be set.") end
        end
        look(item, clip)
      end
    end
    for _, clip in ipairs(job.heard) do put(clip) end

    -- Titles go in at the playhead, on a track that Resolve chooses. The tracks below are locked meanwhile, so that no title can push the film.
    if #job.titles > 0 then
      local ok = can(timeline, "SetTrackLock") and can(timeline, "InsertFusionTitleIntoTimeline") and zero == job.zero
      for kind, count in pairs({ video = job.pictures, audio = job.sounds }) do for i = 1, count do if ok and not call(timeline, "SetTrackLock", kind, i, true) then ok = false end end end
      local top = job.pictures
      for _, title in ipairs(job.titles) do
        -- each on a track of its own, as they may overlap at Resolve's own length
        if ok and call(timeline, "AddTrack", "video") then top = top + 1 else ok = false end
        local item = ok and call(timeline, "SetCurrentTimecode", title.timecode) and call(timeline, "InsertFusionTitleIntoTimeline", "Text+") or nil
        local from = item and call(item, "GetStart")
        if item and (from ~= zero + title.at or from + (call(item, "GetDuration") or 0) > zero + job.frames) then call(timeline, "DeleteClips", { item }, false) item = nil end
        local comp = item and call(item, "GetFusionCompByIndex", 1)
        local tool = comp and call(comp, "FindToolByID", "TextPlus")
        if tool then
          pcall(function() tool:SetInput("StyledText", title.text) tool:SetInput("Center", { 0.5, title.y }) tool:SetInput("Red1", title.red) tool:SetInput("Green1", title.green) tool:SetInput("Blue1", title.blue) end)
          say("Title “" .. title.name .. "” is in; its length is Resolve's own, set it to " .. title.seconds .. " s if you want.")
        else
          if item then call(timeline, "DeleteClips", { item }, false) end
          problem("Put the title “" .. title.name .. "” in yourself, at " .. title.timecode .. " (see the marker).")
          call(timeline, "AddMarker", title.at, "Cream", "Title: " .. title.name, title.text, title.frames, "")
        end
        if ok and not call(timeline, "SetTrackLock", "video", top, true) then ok = false end
      end
      for kind, count in pairs({ video = top, audio = job.sounds }) do for i = 1, count do call(timeline, "SetTrackLock", kind, i, false) end end
    end
  end

  for _, m in ipairs(job.markers) do
    -- one frame holds one marker only
    local ok
    for shift = 0, 3 do if not ok then ok = call(timeline, "AddMarker", m.at + shift, m.colour, m.name, m.note, 1, "") end end
    if not ok then problem("The marker “" .. m.name .. "” could not be set.") end
  end

  if job.captions then
    -- The README has no way to put a subtitle file on the timeline, so it only gets into the media pool.
    local got = call(pool, "ImportMedia", { job.captions })
    if type(got) == "table" and got[1] then say("The subtitles are in the media pool: drag them onto the timeline to use them.") else problem("Import the subtitles yourself: File > Import > Subtitle, " .. job.captions) end
  end
  for _, text in ipairs(job.limits) do problem(text) end

  -- One job in the render list, exactly as long as the film.
  local codecs, codec = call(project, "GetRenderCodecs", "mp4"), nil
  if type(codecs) == "table" then for _, id in pairs(codecs) do if id == "H264" then codec = id end end end
  if not (codec and call(project, "SetCurrentRenderFormatAndCodec", "mp4", codec)) then problem("This Resolve does not offer MP4 with H.264: choose a format on the Deliver page.") end
  call(project, "SetCurrentRenderMode", 1)
  local settings = { SelectAllFrames = false, MarkIn = zero, MarkOut = zero + job.frames - 1, CustomName = job.name, ExportVideo = true, ExportAudio = true, FormatWidth = job.width, FormatHeight = job.height }
  if job.folder then settings.TargetDir = job.folder end
  local id
  if call(project, "SetRenderSettings", settings) then id = call(project, "AddRenderJob") end
  if type(id) ~= "string" or id == "" then problem("There is no render job yet: choose a folder on the Deliver page and press Add to Render Queue.")
  elseif job.start then if call(project, "StartRendering", { id }) then say("Rendering has begun.") else problem("Rendering did not start: press Render All on the Deliver page.") end
  else say("The film is in the render list: press Render All on the Deliver page.") end

  if #problems > 0 then
    local ok
    for at = 0, 20 do if not ok then ok = call(timeline, "AddMarker", at, "Red", "Bob: please look at this", table.concat(problems, "\\n"), 1, "") end end
  end
  if not call(manager, "SaveProject") then problem("The new project is not saved yet: press Ctrl+S.") end
  call(app, "OpenPage", "edit")
  finish()
end

main()
`;

const COLOURS = { blue: 'Blue', red: 'Red', green: 'Green', yellow: 'Yellow', purple: 'Purple', cyan: 'Cyan', pink: 'Pink' };
const isAbsolute = (f) => path.win32.isAbsolute(f) || path.posix.isAbsolute(f);
const need = (f, what) => { if (typeof f !== 'string' || !isAbsolute(f)) throw new Error(`The script needs the whole path of ${what}.`); return f; };

/**
 * The script for Workspace > Scripts.
 * @param options {
 *   mode: 'build' (clip by clip, hard cuts) or 'import' (takes the timeline from `fcpxml`, a file made by timelines.js: with crosses, fades, speed and titles),
 *   fcpxml: its path, captions: path of an .srt, folder: where the film is to go, name: its file name without ending, render: true starts the rendering at once }
 */
function script(cut, { mode, fcpxml = '', captions = '', folder = '', name = '', render = false } = {}) {
  const importing = (mode || (fcpxml ? 'import' : 'build')) === 'import', fps = rateOf(cut.rate || cut.fps), rate = Number(fps.n) / Number(fps.d), paths = [], row = (list) => tracks(inside(cut, list));
  const media = (id) => { const file = need(cut.media[id].path, 'each file'); if (!paths.includes(file)) paths.push(file); return paths.indexOf(file) + 1; };
  const over = row(cut.over), music = row(cut.music), main = spine(cut), limits = [];
  /** Source frames from the start of the file. A clip with another speed goes in at its own speed, as scripts have no way to set one. */
  const piece = (clip, head, at, frames, track) => {
    const src = source(cut, clip), srcRate = Number(src.rate.n) / Number(src.rate.d), per = src.still ? 1 : srcRate / rate, first = src.frame(head);
    return { name: line(src.media.name), media: media(clip.media), first, last: first + Math.max(1, Math.round(frames * per * 1e6) / 1e6), per, at, frames, track };
  };
  const seen = (clip, head, at, frames, track) => {
    const p = picture(cut, clip), [x, y] = p.at(p.zoom[0]), colour = cdl(clip.look, cut.look), all = (v) => v.join(' '), lut = lutOf(cut, clip);
    return { ...piece(clip, head, at, frames, track), only: audible(cut, clip) ? undefined : 1, scaling: p.fill ? 3 : 2, // SCALE_FIT and SCALE_FILL
      zoom: p.zoom[0] === 1 ? undefined : p.zoom[0], pan: Math.round(x) || undefined, tilt: -Math.round(y) || undefined, lut: lut ? need(lut, 'the LUT') : undefined,
      cdl: colour ? { slope: all(colour.slope), offset: all(colour.offset), power: all(colour.power), saturation: String(colour.saturation) } : undefined };
  };
  const clips = [...main.map((i) => seen(i.clip, i.head, i.start, i.frames, 1)), ...over.flatMap((r, t) => r.map((c) => seen(c, 0, c.at, c.frames, t + 2)))];
  const all = [...(cut.video || []), ...(cut.over || [])], sound = over.length + 1;
  if (!importing) {
    const crosses = main.filter((i) => i.cross).length, sped = all.filter((c) => cut.media[c.media].kind === 'video' && c.speed > 0 && c.speed !== 1).length;
    if (crosses || cut.fadeIn > 0 || cut.fadeOut > 0) limits.push(`Scripts cannot make transitions: ${crosses ? `${crosses} of them ${crosses === 1 ? 'is a hard cut' : 'are hard cuts'}` : 'the fades are missing'}. The .fcpxml file has them (File > Import > Timeline).`);
    if (sped) limits.push(`Scripts cannot change the speed: ${sped} clip${sped === 1 ? ' plays' : 's play'} at normal speed.`);
    if (all.some((c) => c.gain) || cut.music?.length) limits.push('Scripts cannot set levels: turn the music down yourself, or import the .fcpxml file.');
    if (all.some((c) => c.zoom && c.zoom[0] !== c.zoom[1])) limits.push('Slow zooms stand still here, at their first size.');
  }
  if (all.some((c) => c.look?.lut && cut.look?.lut && c.look.lut !== cut.look.lut)) limits.push('A clip can carry one LUT here: those with their own do without the one for the whole film.');
  if (all.some((c) => c.fit === 'blur')) limits.push('The blurred picture behind upright clips is missing: their sides are black.');
  const f = Math.round(rate), job = {
    title: line(cut.title).slice(0, 80) || 'Film', width: cut.width, height: cut.height, rate: String(Math.round(rate * 1000) / 1000), fps: rate, frames: cut.frames, zero: f * 3600,
    file: importing ? need(fcpxml, 'the .fcpxml file') : undefined, captions: captions ? need(captions, 'the subtitles') : undefined, folder: folder ? need(folder, 'the folder for the film') : undefined,
    name: (line(name || cut.title).replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').replace(/[ .]+$/, '') || 'Film').slice(0, 100), start: render === true,
    pictures: 1 + over.length, sounds: sound + music.length, clips, heard: importing ? [] : [...main.map((i) => [voice(cut, i.clip), i.head, i.start, i.frames, 1]), ...over.flatMap((r, t) => r.map((c) => [voice(cut, c), 0, c.at, c.frames, t + 2]))].filter(([v]) => v?.apart)
      .concat(music.flatMap((r, t) => r.map((c) => [c, 0, c.at, c.frames, sound + t + 1]))).map((v) => ({ ...piece(...v), only: 2 })), // sound that is not from the picture's own file
    titles: importing ? [] : inside(cut, cut.titles).map((t) => { const [red, green, blue] = (/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(t.colour || '') || [0, 'ff', 'ff', 'ff']).slice(1, 4).map((v) => parseInt(v, 16) / 255); return { name: line(t.text), text: [t.text, t.sub].filter(Boolean).join('\n'), at: t.at, frames: t.frames, seconds: Math.round(t.frames / rate * 10) / 10, timecode: timecode(f * 3600 + t.at, fps, false), y: { lower: 0.18, top: 0.82 }[t.place] || 0.5, red, green, blue }; }),
    markers: (cut.markers || []).filter((m) => m.at >= 0 && m.at < cut.frames).map((m) => ({ at: m.at, name: line(m.name) || 'Marker', note: line(m.note), colour: COLOURS[m.colour] || 'Blue' })), limits,
  };
  job.media = importing ? [] : paths;
  return `${MARK}\n-- It makes a new project and leaves your others alone. Run it in Resolve: Workspace > Scripts.\n\nlocal job = ${lua(job)}\n${CODE}`;
}

// ------------------------------------------------------------------------------------------------------- where the scripts and Resolve are

/** The user’s own script folder. “Utility” is listed on every page, “Edit” only on the Edit page. (The README writes %APPDATA%\\Roaming, but %APPDATA% already is that folder.) */
function folders({ env = process.env, platform = process.platform } = {}) {
  const base = platform === 'win32' ? env.APPDATA && path.win32.join(env.APPDATA, 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'Fusion', 'Scripts')
    : platform === 'darwin' ? path.posix.join(env.HOME || '', 'Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts') : path.posix.join(env.HOME || '', '.local/share/DaVinciResolve/Fusion/Scripts');
  return base ? [(platform === 'win32' ? path.win32 : path.posix).join(base, 'Utility')] : [];
}
const ours = (file) => { try { return fs.readFileSync(file, 'utf8').startsWith(MARK); } catch { return false; } };
const fileName = (name) => `${`Bob - ${line(name).replace(/^Bob - /, '').replace(/\.lua$/i, '').replace(/[^\p{L}\p{N} _-]/gu, ' ').replace(/\s+/g, ' ').trim() || 'Film'}`.slice(0, 64).trim()}.lua`;

/** Puts a script there. The caller has asked the user (QUESTION). @returns { file, name } name as it stands in the menu; Resolve lists new scripts after a restart */
function install(text, name, { dir = folders()[0] } = {}) {
  if (!dir) throw new Error('I didn’t find DaVinci Resolve’s script folder.');
  if (!String(text).startsWith(MARK)) throw new Error('Only scripts that Bob has made go there.');
  fs.mkdirSync(dir, { recursive: true });
  let file = path.join(dir, fileName(name));
  for (let i = 2; fs.existsSync(file) && !ours(file); i++) file = path.join(dir, fileName(`${name} ${i}`)); // somebody else’s script stays
  safe.writeSync(file, text);
  return { file, name: path.basename(file, '.lua') };
}
function installed({ dir = folders()[0] } = {}) {
  try { return fs.readdirSync(dir).filter((f) => /\.lua$/i.test(f) && ours(path.join(dir, f))).map((f) => ({ name: f.replace(/\.lua$/i, ''), file: path.join(dir, f) })); } catch { return []; }
}
/** @returns whether there was one of ours by this name */
function remove(name, options) {
  const one = installed(options).find((s) => s.name === name || s.name === fileName(name).replace(/\.lua$/, ''));
  if (one) safe.drop(one.file);
  return Boolean(one);
}

/** For craft/find.js. */
const find = { exe: ['Resolve.exe'], places: ['%ProgramFiles%\\Blackmagic Design\\DaVinci Resolve\\Resolve.exe', '%ProgramW6432%\\Blackmagic Design\\DaVinci Resolve\\Resolve.exe'], linux: ['/opt/resolve/bin/resolve'] };
const where = () => (process.platform === 'win32' ? find.places : find.linux).map((p) => matching(p)[0]).find(Boolean) || '';

const reg = (args) => new Promise((resolve) => { execFile('reg.exe', args, { windowsHide: true, timeout: 8000, maxBuffer: 4e6 }, (_e, out = '') => resolve(String(out))); });
/**
 * The version, from what its installer wrote into the registry: Resolve is not started for it. @returns { version: '21.0.2.10' or '', studio: true or null }
 * null means not known: the entry of the Studio version is not known to say so, and nothing else on the PC does without starting it.
 */
async function version({ ask = process.platform === 'win32' ? reg : async () => '' } = {}) {
  const root = 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall', keys = [...(await ask(['query', root, '/s', '/f', 'DaVinci Resolve', '/d'])).matchAll(/^(HKEY_[^\r\n]+?)\s*$/gm)].map((m) => m[1]);
  for (const key of keys) {
    const out = await ask(['query', key]), value = (n) => new RegExp(`^\\s*${n}\\s+REG_\\w+\\s+(.+?)\\s*$`, 'm').exec(out)?.[1] || '', name = value('DisplayName');
    // its panels, keyboards and the render node have entries of their own
    if (/^DaVinci Resolve(?: Studio)?(?: [\d.]+)?$/i.test(name) && /^\d+\.\d+/.test(value('DisplayVersion'))) return { version: value('DisplayVersion'), studio: /Studio/i.test(name) || null };
  }
  return { version: '', studio: null };
}

/**
 * Whether a script from the menu can work. Blackmagic’s notes for 21.1 (September 2026) say that advanced scripting and Python now need the Studio
 * version. What is left of Lua in the free one is not written down and reports differ: Puget Systems says that all scripting is gone, others saw Lua scripts still
 * listed and run on 21.1.0, and on 21.1.2 run but without getting at Resolve. So the free version counts as able only up to 21.0.
 */
function scriptable({ version: v = '', studio = null } = {}) {
  const [major, minor = 0] = String(v).split('.').map(Number), known = major > 0, late = known && (major > 21 || (major === 21 && minor >= 1));
  if (known && major < 17) return { yes: false, why: 'This DaVinci Resolve is too old for my script. Importing the timeline file may still work.' };
  if (studio === true) return { yes: true, why: known ? 'DaVinci Resolve Studio runs scripts.' : 'DaVinci Resolve Studio runs scripts, as long as it is version 17 or later.' };
  if (!known) return { yes: false, why: 'I can’t tell which DaVinci Resolve this is, so I give you a timeline file to import. That works in every version.' };
  if (late) return { yes: false, why: studio === false ? 'Since 21.1 the free DaVinci Resolve no longer lets scripts like mine in. Import the timeline file instead.' : 'Since 21.1 only DaVinci Resolve Studio is sure to run scripts. The timeline file can be imported in both.' };
  return { yes: true, why: 'This version still runs scripts, also the free one.' };
}

module.exports = { script, scriptable, folders, install, installed, remove, find, where, version, QUESTION, MARK, lua, quote };
