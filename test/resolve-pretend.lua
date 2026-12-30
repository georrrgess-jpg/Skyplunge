-- A pretend DaVinci Resolve for test/film-timelines.test.js: it knows only what the README of Resolve's scripting folder (24 July 2026) lists, checks what
-- each function is given, and stops the script at anything else. How the real one behaves beyond that README is a guess and marked so.
-- Usage: lua resolve-pretend.lua script.lua [option=value ...]   Lines that begin with @ are for the test.
local script, options = arg[1], {}
for i = 2, #arg do local k, v = arg[i]:match("^(%w+)=(.*)$") options[k] = v end
local out = print
local function tell(...) local t = { ... } for i = 1, #t do t[i] = tostring(t[i]) end out("@" .. table.concat(t, "\t")) end
local failures = {}
-- Every refusal is kept as well, as the script itself catches errors and goes on.
local function bad(text) failures[#failures + 1] = text error("PRETEND: " .. text, 0) end

-- What the README lists for each object. Those not built here answer with nil, as an older version would.
local LISTED = {
  Resolve = "GetMediaStorage GetProjectManager OpenPage GetCurrentPage GetProductName GetVersion GetVersionString",
  ProjectManager = "CreateProject GetCurrentProject SaveProject LoadProject CloseProject GetProjectListInCurrentFolder",
  Project = "GetMediaPool GetTimelineCount GetCurrentTimeline SetCurrentTimeline GetName SetName GetSetting SetSetting AddRenderJob GetRenderJobList StartRendering SetRenderSettings GetRenderFormats GetRenderCodecs SetCurrentRenderFormatAndCodec SetCurrentRenderMode RefreshLUTList",
  MediaPool = "GetRootFolder CreateEmptyTimeline AppendToTimeline ImportTimelineFromFile DeleteTimelines DeleteClips ImportMedia",
  MediaPoolItem = "GetName GetClipProperty",
  Timeline = "GetName GetStartFrame GetEndFrame GetStartTimecode GetTrackCount AddTrack SetTrackLock GetIsTrackLocked DeleteClips GetItemListInTrack AddMarker SetCurrentTimecode GetCurrentTimecode InsertFusionTitleIntoTimeline",
  TimelineItem = "GetName GetDuration GetStart GetEnd SetProperty GetProperty SetCDL GetNodeGraph SetLUT GetFusionCompByIndex",
  Graph = "GetNumNodes SetLUT GetLUT",
  FusionComp = "FindToolByID", FusionTool = "SetInput", -- from Fusion's own scripting guide
}
local without = {}
for name in (options.without or ""):gmatch("[%w.]+") do without[name] = true end
local function object(kind, methods)
  local known = {}
  for name in LISTED[kind]:gmatch("%S+") do known[name] = true end
  return setmetatable({}, {
    __index = function(_, name)
      if not known[name] then bad(kind .. " has no " .. tostring(name)) end
      local f = methods[name]
      if f == nil or without[kind .. "." .. name] then return nil end
      return function(self, ...)
        if type(self) ~= "table" or getmetatable(self) == nil then bad(name .. " was called without its object") end
        return f(...)
      end
    end,
    __newindex = function(_, name) bad(kind .. "." .. tostring(name) .. " was written to") end,
  })
end
local function want(value, kind, what) if type(value) ~= kind then bad(what .. " wants a " .. kind .. ", got " .. type(value)) end return value end
local function int(value, what) want(value, "number", what) if value % 1 ~= 0 then bad(what .. " wants a whole number, got " .. value) end return value end
local function has(list, word) return (" " .. list .. " "):find(" " .. word .. " ", 1, true) ~= nil end
local function only(t, names, what) want(t, "table", what) for k in pairs(t) do if not has(names, tostring(k)) then bad(what .. " does not know " .. tostring(k)) end end end
local function flat(s) return (tostring(s):gsub("%c", "?")) end

local COLOURS = "Blue Cyan Green Yellow Red Pink Purple Fuchsia Rose Lavender Sky Mint Lemon Sand Cocoa Cream"
local RATES = "23.976 24 25 29.97 30 50 59.94 60"
local saved, projects, current = 0, { ["Somebody's work"] = true }, nil
for name in (options.taken or ""):gmatch("[^|]+") do projects[name] = true end

local function newTimeline(name, rate)
  local whole = math.floor(tonumber(rate) + 0.5)
  local t = { name = name, tracks = { video = { {} }, audio = { {} } }, locks = {}, markers = {}, zero = whole * 3600, playhead = whole * 3600 }
  local function track(kind, i) if kind ~= "video" and kind ~= "audio" then bad("no track kind " .. tostring(kind)) end return t.tracks[kind][int(i, "trackIndex")] end
  function t.add(kind, i, from, long, what)
    local row = track(kind, i)
    if row == nil then return nil end
    if t.locks[kind .. i] then bad("that track is locked") end
    for _, other in ipairs(row) do if from < other.from + other.long and other.from < from + long then bad("two things in one place at " .. from .. " on " .. kind .. i .. ": " .. what .. " and " .. other.what) end end
    local item = { from = from, long = long, what = what, kind = kind, track = i, set = {} }
    item.object = object("TimelineItem", {
      GetName = function() return what end, GetDuration = function() return item.long end, GetStart = function() return item.from end, GetEnd = function() return item.from + item.long end,
      SetProperty = function(key, value) if not has("Pan Tilt ZoomX ZoomY Scaling", want(key, "string", "SetProperty")) then bad("no property " .. key) end item.set[key] = want(value, "number", key) return true end,
      SetCDL = function(map)
        only(map, "NodeIndex Slope Offset Power Saturation", "SetCDL")
        for _, v in pairs(map) do want(v, "string", "SetCDL") end
        for _, k in ipairs({ "Slope", "Offset", "Power" }) do if not map[k]:match("^%-?[%d.]+ %-?[%d.]+ %-?[%d.]+$") then bad("bad " .. k .. " " .. map[k]) end end
        item.set.CDL = map.Slope
        return true
      end,
      GetNodeGraph = function() return object("Graph", { SetLUT = function(node, file) int(node, "SetLUT") item.set.LUT = want(file, "string", "SetLUT") return options.lut ~= "no" end }) end,
      SetLUT = function(node, file) int(node, "SetLUT") item.set.LUT = want(file, "string", "SetLUT") return true end,
      GetFusionCompByIndex = function(n)
        int(n, "GetFusionCompByIndex")
        if not item.title then return nil end
        return object("FusionComp", { FindToolByID = function(id) return id == "TextPlus" and object("FusionTool", { SetInput = function(key, value) item.set[want(key, "string", "SetInput")] = value end }) or nil end })
      end,
    })
    row[#row + 1] = item
    return item
  end
  t.object = object("Timeline", {
    GetName = function() return t.name end, GetStartFrame = function() return t.zero end, GetStartTimecode = function() return "01:00:00:00" end,
    GetEndFrame = function() local last = t.zero for _, kind in pairs(t.tracks) do for _, row in ipairs(kind) do for _, item in ipairs(row) do last = math.max(last, item.from + item.long) end end end return last end,
    GetTrackCount = function(kind) return #t.tracks[kind] end,
    AddTrack = function(kind, sub) if kind == "audio" and sub ~= "stereo" then bad("an audio track without a kind is mono") end if #t.tracks[kind] >= tonumber(options.tracks or 99) then return false end t.tracks[kind][#t.tracks[kind] + 1] = {} return true end,
    SetTrackLock = function(kind, i, on) want(on, "boolean", "SetTrackLock") if track(kind, i) == nil then return false end t.locks[kind .. i] = on return true end,
    DeleteClips = function(items, ripple)
      want(items, "table", "DeleteClips")
      if ripple then bad("rippling would move the film") end
      for _, gone in ipairs(items) do for _, kind in pairs(t.tracks) do for _, row in ipairs(kind) do for i = #row, 1, -1 do if row[i].object == gone then table.remove(row, i) end end end end end
      return true
    end,
    GetItemListInTrack = function(kind, i) local list = {} for n, item in ipairs(track(kind, i) or {}) do list[n] = item.object end return list end,
    AddMarker = function(at, colour, name2, note, long, data)
      int(at, "AddMarker") want(name2, "string", "AddMarker") want(note, "string", "AddMarker") int(long, "AddMarker") want(data, "string", "AddMarker")
      if not has(COLOURS, want(colour, "string", "AddMarker")) then bad("no marker colour " .. colour) end
      if t.markers[at] then return false end
      t.markers[at] = { colour = colour, name = name2, note = note }
      return true
    end,
    SetCurrentTimecode = function(tc) local h, m, s, f = want(tc, "string", "SetCurrentTimecode"):match("^(%d%d):(%d%d):(%d%d):(%d%d)$") if not h then return false end t.playhead = ((h * 60 + m) * 60 + s) * whole + f return true end,
    -- A guess: on the highest track that is not locked, five seconds long.
    InsertFusionTitleIntoTimeline = function(name2)
      if name2 ~= "Text+" then return nil end
      for i = #t.tracks.video, 1, -1 do if not t.locks["video" .. i] then local item = t.add("video", i, t.playhead, whole * 5, "Text+") item.title = true return item.object end end
      return nil
    end,
  })
  return t
end

local function newProject(name)
  local p = { name = name, settings = { timelineFrameRate = "24" }, media = {}, jobs = {}, render = {} }
  -- pers=part of a file name:its frames for one of the timeline|...
  local function perOf(file) for part, value in (options.pers or ""):gmatch("([^:|]+):([%d.]+)") do if file:find(part, 1, true) then return tonumber(value) end end return 1 end
  local function made(name2) p.timeline = newTimeline(name2, p.settings.timelineFrameRate) return p.timeline.object end
  local pool = object("MediaPool", {
    CreateEmptyTimeline = function(name2) return made(want(name2, "string", "CreateEmptyTimeline")) end,
    AppendToTimeline = function(infos)
      local got = {}
      for _, info in ipairs(want(infos, "table", "AppendToTimeline")) do
        only(info, "mediaPoolItem startFrame endFrame mediaType trackIndex recordFrame", "clipInfo")
        local file = p.media[info.mediaPoolItem] or bad("that is no clip of the media pool")
        for _, k in ipairs({ "startFrame", "recordFrame", "trackIndex" }) do int(info[k], k) end
        want(info.endFrame, "number", "endFrame") -- a float is allowed
        if info.startFrame < 0 or info.endFrame <= info.startFrame then bad("an empty piece of " .. file) end
        local long = math.floor((info.endFrame - info.startFrame + (options.inclusive and 1 or 0)) / perOf(file) + 0.5)
        for _, kind in ipairs(info.mediaType == 1 and { "video" } or info.mediaType == 2 and { "audio" } or { "video", "audio" }) do
          local item = p.timeline.add(kind, info.trackIndex, info.recordFrame, long, file)
          if item == nil then return {} end
          item.first = info.startFrame
          got[#got + 1] = item.object
        end
      end
      return got
    end,
    ImportMedia = function(files)
      local got = {}
      for _, file in ipairs(want(files, "table", "ImportMedia")) do
        want(file, "string", "ImportMedia")
        if not (options.missing and file:find(options.missing, 1, true)) then local item = object("MediaPoolItem", {}) p.media[item] = file got[#got + 1] = item tell("media", flat(file)) end
      end
      return got
    end,
    ImportTimelineFromFile = function(file, how)
      only(how, "timelineName importSourceClips sourceClipsPath sourceClipsFolders interlaceProcessing", "importOptions")
      tell("import", file)
      if options.import == "no" then return nil end
      local t = made(how.timelineName)
      for from, long in (options.v1 or ""):gmatch("(%d+)%+(%d+)") do p.timeline.add("video", 1, p.timeline.zero + from, tonumber(long), "clip at " .. from) end
      return t
    end,
  })
  p.object = object("Project", {
    GetName = function() return name end, GetMediaPool = function() return pool end, SetCurrentTimeline = function(t) return p.timeline ~= nil and t == p.timeline.object end,
    SetSetting = function(key, value)
      want(key, "string", "SetSetting") want(value, "string", "SetSetting")
      if key == "timelineFrameRate" and (p.timeline or options.rate == "no" or not has(RATES, value)) then return false end
      p.settings[key] = value
      return true
    end,
    GetSetting = function(key) return p.settings[key] or "" end,
    GetRenderCodecs = function(format) return format == "mp4" and options.h264 ~= "no" and { ["H.264"] = "H264", ["H.265"] = "H265" } or {} end,
    SetCurrentRenderFormatAndCodec = function(format, codec) return format == "mp4" and codec == "H264" end,
    SetCurrentRenderMode = function(mode) return mode == 0 or mode == 1 end,
    SetRenderSettings = function(s) only(s, "SelectAllFrames MarkIn MarkOut TargetDir CustomName ExportVideo ExportAudio FormatWidth FormatHeight FrameRate", "SetRenderSettings") int(s.MarkIn, "MarkIn") int(s.MarkOut, "MarkOut") p.render = s return true end,
    AddRenderJob = function() if not p.render.TargetDir then return "" end p.jobs[#p.jobs + 1] = "job-" .. #p.jobs + 1 tell("job", p.render.MarkIn, p.render.MarkOut, p.render.TargetDir, p.render.CustomName) return p.jobs[#p.jobs] end,
    StartRendering = function(ids) want(ids, "table", "StartRendering") tell("rendering", ids[1]) return true end,
    RefreshLUTList = function() return true end,
  })
  return p
end

current = not options.empty and newProject("Somebody's work") or nil
local first = current
local manager = object("ProjectManager", {
  GetCurrentProject = function() return current and current.object end,
  SaveProject = function() if options.unsaved then return false end saved = saved + 1 tell("saved", flat(current.name)) return true end,
  CreateProject = function(name)
    want(name, "string", "CreateProject")
    if current == first and first and saved == 0 then bad("the open project was left without saving it") end
    if projects[name] then return nil end
    projects[name] = true
    current = newProject(name)
    tell("project", flat(name))
    return current.object
  end,
})
local app = object("Resolve", { GetProjectManager = function() return manager end, OpenPage = function(page) return page == "edit" end })

-- No files, no programs, no other libraries: that is how scripts were seen to run in the free 21.1.2, and ours never needs them.
local world = { print = out, pcall = pcall, type = type, tostring = tostring, tonumber = tonumber, ipairs = ipairs, pairs = pairs, math = math, table = table, string = string }
if options.app == "function" then world.Resolve = function() return app end
elseif options.app == "bmd" then world.bmd = { scriptapp = function(n) return n == "Resolve" and app or nil end }
elseif options.app ~= "none" then world.resolve = app end
setmetatable(world, {
  __index = function(_, k) if k ~= "resolve" and k ~= "Resolve" and k ~= "bmd" then bad("the script reads " .. k) end end,
  __newindex = function(_, k) bad("the script writes " .. k) end,
})
local code = assert(loadfile(script))
setfenv(code, world)
local ok, err = pcall(code)
if not ok then tell("crash", flat(err)) end
for _, text in ipairs(failures) do tell("refused", flat(text)) end
local p = current ~= first and current or nil
if p and p.timeline then
  tell("end", p.timeline.object:GetEndFrame() - p.timeline.zero)
  for _, kind in ipairs({ "video", "audio" }) do for i, row in ipairs(p.timeline.tracks[kind]) do
    table.sort(row, function(a, b) return a.from < b.from end)
    for _, item in ipairs(row) do
      local set = {}
      for k, v in pairs(item.set) do set[#set + 1] = k .. "=" .. flat(type(v) == "table" and table.concat(v, " ") or v) end
      table.sort(set)
      tell(kind, i, item.from - p.timeline.zero, item.long, item.first or "", flat(item.what), table.concat(set, ";"))
    end
  end end
  for at, m in pairs(p.timeline.markers) do tell("marker", at, m.colour, flat(m.name), flat(m.note)) end
  for k, on in pairs(p.timeline.locks) do if on then tell("locked", k) end end
end
