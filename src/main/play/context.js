'use strict';
// Is there a real reason for him to stay in his bar? Read no pixels, audio, page contents or keystrokes. Window names and
// programs are used only here, never retained in the scene, logged or sent to the renderer.
//
// Only what is happening counts, never what could happen: a call program that is merely open, a microphone in use, or a page
// about screen sharing is no reason. What counts is a screen that is being shown to others, everywhere, and a game or a film
// that has a monitor for itself, on that monitor alone.
const { same } = require('./stage');

const base = (exe) => String(exe || '').replace(/\.exe$/i, '');
const CONFERENCE = /^(?:ms-?teams|teams(?:2|classic)?|zoom(?:it|meetings|host)?|cpthost|webex(?:host|mta|meetings)?|ciscocollabhost|atmgr|gotomeeting|g2m(?:comm|start)|lync|skype(?:app)?|ringcentral|bluejeans|discord(?:ptb|canary)?|slack|whatsapp(?:\.root)?|signal|telegram|messenger)$/i;
const BROWSER = /^(?:chrome|msedge|firefox|brave|opera(?:_gx)?|vivaldi|arc|chromium|iexplore|librewolf|waterfox|zen|duckduckgo|thorium)$/i;
const CALL_TITLE = /(?:^|[|·:–—-]\s*)(?:meet\s*[-–—]|google meet\b|zoom (?:webinar|meeting)\b|(?:microsoft )?teams (?:call|meeting)\b|(?:video |voice |audio |group )?call (?:with|in progress)\b)|\b(?:in a (?:video )?call|voice connected|meeting in progress|webex meeting|teams meeting|slack huddle)\b/i;
// The small windows that meeting programs and browsers lay over everything while they show the screen to others
const SHARE_TITLE = /\b(?:(?:is |are |you.re |currently )?sharing (?:your |the |a |my )?(?:entire )?(?:screen|monitor|desktop|window|display|tab)|(?:screen|desktop|window|tab|monitor|display) (?:is being shared|sharing|share in progress)|presenting (?:to|your)|stop (?:screen )?sharing|(?:sharing|share) (?:toolbar|control bar|statusbar)|being presented)\b/i;
const SHARE_CLASS = /^(?:ZPFloatToolbarClass|CptHostFloatToolbar\w*|ZPShareToolbar\w*)$/i;
const SHOW = /^(?:screenClass|SlideShowClass)$/i, SHOW_TITLE = /^PowerPoint Slide Show\b/i;
const GAME_CLASS = /^(?:UnityWndClass|UnrealWindow|Valve001|LWJGL|GLFW30|SDL_app|SDL_Window|RiotWindowClass|grcWindow)$/i;
const GAME_EXE = /^(?:javaw.*minecraft|minecraft(?:\.windows)?|robloxplayerbeta|fortniteclient-.+|valorant(?:-win64-shipping)?|cs2|dota2|league of legends|overwatch|r5apex|(?:.+-)?win(?:32|64)-shipping|eldenring|gta5|rocketleague|haloInfinite|destiny2|rainbowsix|cod|terraria|stardew valley)$/i;
const PLAYER = /^(?:vlc|mpc-(?:hc|be)(?:64)?|mpv(?:net)?|potplayer(?:mini)?(?:64)?|wmplayer|video\.ui|microsoft\.media\.player|netflix|kodi|plex(?:htpc)?|smplayer|gom|kmplayer|disneyplus|primevideo)$/i;
const FILM_TITLE = /\b(?:youtube|netflix|prime video|disney\+?|hulu|twitch|vimeo|hbo max|max|paramount\+?|peacock|apple tv|plex|crunchyroll|dailymotion|bilibili|iplayer)\b(?! (?:music|studio))/i;
// Full screen is how some like to work: a page read with F11, a document, a terminal, a desktop far away
const WORK = /^(?:winword|excel|powerpnt|outlook|onenote|acrobat|acrord32|sumatrapdf|foxit\w*|code|cursor|devenv|idea64|pycharm64|webstorm64|sublime_text|notepad(?:\+\+)?|windowsterminal|cmd|powershell|pwsh|explorer|mstsc|msrdc|notion|obsidian|figma|photoshop|illustrator|calibre|kindle|applicationframehost)$/i;
const DESKTOP = /^(?:Progman|WorkerW|Shell_(?:Secondary)?TrayWnd|Windows\.UI\.Core\.CoreWindow\.Desktop|XamlExplorerHostIslandWindow|ForegroundStaging|MultitaskingViewFrame)$/i;

const isGameWindow = (w, isGame) => {
  const exe = base(w.exe);
  return GAME_EXE.test(exe) || GAME_CLASS.test(w.className) || (/^javaw?$/i.test(exe) && /\bminecraft\b/i.test(w.title || '')) || !!isGame?.(w);
};

/** Is this window itself the sign that others see the screen? @param small a tool window or one that lies over all others */
function shares(w, small) {
  const title = w.title || '';
  return SHOW.test(w.className) || SHOW_TITLE.test(title) || SHARE_CLASS.test(w.className) || /^cpthost$/i.test(base(w.exe)) || (!!small && SHARE_TITLE.test(title));
}

/** What a window that covers a whole monitor is there for: 'game' | 'film' | 'full', or '' when it is ordinary work */
function fills(w, isGame) {
  const exe = base(w.exe), title = w.title || '';
  if (isGameWindow(w, isGame)) return 'game';
  if (PLAYER.test(exe) || (BROWSER.test(exe) && FILM_TITLE.test(title))) return 'film';
  return BROWSER.test(exe) || WORK.test(exe) || CONFERENCE.test(exe) || w.maximized ? '' : 'full';
}

const covers = (r, m) => !!r && r.x <= m.x + 1 && r.y <= m.y + 1 && r.x + r.w >= m.x + m.w - 1 && r.y + r.h >= m.y + m.h - 1;
const NAMES = { chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', brave: 'Brave', 'ms-teams': 'Teams', msteams: 'Teams', teams: 'Teams', zoom: 'Zoom', cpthost: 'Zoom', discord: 'Discord', slack: 'Slack', powerpnt: 'PowerPoint', webexhost: 'Webex', ciscocollabhost: 'Webex' };
const nameOf = (exe) => NAMES[base(exe).toLowerCase()] || '';
const alike = (a, b) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Desk's front-to-back order and DWM frame (its placement for a maximized window is the box it would restore to). Include the
 * REAL foreground too: split work may tell Desk a different app is in front.
 * @returns { sharing: others see the screen, who: the program that shows it, full: { monitor id: 'game' | 'film' | 'full' },
 *            call: they are talking to somebody, less: Windows' animations are off, front, frames: the windows to sit on }
 */
function inspect(ctx, system, monitors) {
  const raw = ctx.input.raw || ctx.input, status = system.status();
  const { less = false, screen = [], talking = [] } = status, seen = { sharing: false, who: '', full: {}, call: false, less };
  const front = raw.foreground(), split = ctx.input.share?.active;
  let list = split ? raw.listWindows() : ctx.parts.desk.mover.windows();
  // Input.listWindows also returns [] on a native error: ask once more, directly.
  if (!split && list?.length === 0 && ctx.input.raw) list = raw.listWindows();
  if (!Array.isArray(list)) list = [];
  const frames = [], covered = new Set(), exes = [];
  const game = (w) => ctx.parts.sidekick?.isGame?.(w);
  const show = (exe) => { seen.sharing = true; seen.who ||= nameOf(exe); };
  if (status.presenting || status.controlled) show();
  const workingIn = split && ctx.input.share.home;
  const onOtherDisplay = workingIn && list.some((w) => !w.minimized && same(w.id, workingIn));
  /** The nearest window that covers a monitor says what that monitor is used for. @param screen it goes over the taskbar as well */
  const fill = (w, frame, screen) => {
    for (const m of monitors) {
      if (covered.has(String(m.id)) || !covers(frame, screen ? m : m.work || m)) continue;
      covered.add(String(m.id));
      const what = screen && fills(w, game);
      if (what) seen.full[m.id] = what;
    }
  };
  // Desk deliberately skips tool windows. Browsers and meeting apps often put the only screen-sharing indicator there.
  const others = [...system.extra(raw, front, list)].map((w) => ({ ...w, other: true }));
  const all = [...others, ...list].map((w, i) => ({ w, z: w.z ?? i - 1e4 })).sort((a, b) => a.z - b.z);
  for (const { w: found } of all) {
    const w = found.other ? found : { ...found, ...system.info(found.id) };
    if (DESKTOP.test(w.className)) continue;
    exes.push(base(w.exe));
    if (!w.minimized && shares(w, w.other)) {
      show(w.exe);
      if (w.other) continue;
    }
    if (CALL_TITLE.test(w.title || '')) seen.call = true;
    // What lies over everything and lets the mouse through is decoration, unless it is being used.
    if (w.minimized || (w.over && w.other && !w.front)) continue;
    const frame = raw.frame?.(w.id);
    if (!frame || frame.w <= 0 || frame.h <= 0) continue;
    // A maximized document can have a border that extends beyond the monitor, and with a hidden taskbar it covers all of it.
    // It counts as full screen only without a caption, or when its client area covers the display too and it is not maximized.
    fill(w, frame, !(w.caption && w.maximized) && (!w.caption || monitors.some((m) => covers(raw.area?.(w.id) || frame, m))));
    if (!w.other) frames.push({ id: w.id, front: onOtherDisplay ? same(workingIn, w.id) : same(front, w.id) || !!w.front, caption: w.caption, frame });
  }
  // A picture of the screen goes to a program for calls or to a page: it is being shown. A recorder, a game bar or a wallpaper
  // that takes pictures is nothing to hide from, and does not see him anyway. Windows forgets to cross out a program that
  // crashed while it did so, so the program has to be running.
  const running = (exe) => exes.some((e) => alike(e, exe));
  const shower = screen.find((exe) => (CONFERENCE.test(exe) || BROWSER.test(exe)) && running(exe));
  if (shower) show(shower);
  if (talking.some((exe) => (CONFERENCE.test(exe) || BROWSER.test(exe)) && running(exe))) seen.call = true;
  // Drawn past Windows, a game may be in no list at all: then the monitor of whatever is in front is taken.
  if (status.exclusive && !Object.keys(seen.full).length) {
    const at = front && raw.frame(front), m = at && monitors.find((m) => at.x + at.w / 2 >= m.x && at.x + at.w / 2 < m.x + m.w && at.y + at.h / 2 >= m.y && at.y + at.h / 2 < m.y + m.h);
    if (m) seen.full[m.id] = 'game';
  }
  return { ...seen, front, frames };
}

module.exports = { inspect, shares, fills, covers, isGameWindow };
