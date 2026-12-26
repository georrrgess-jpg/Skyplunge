'use strict';
// Read no pixels, audio, page contents or keystrokes. Window names and programs are
// used only here, never retained in the scene, logged or sent to the renderer.
const { same } = require('./stage');

const CONFERENCE = /^(?:ms-?teams|teams(?:2|classic)?|msteams_8wekyb3d8bbwe|zoom(?:it|meetings|host)?|cpthost|webex(?:host|mta|meetings)?|atmgr|gotomeeting|g2m(?:comm|start)|lync|skype(?:app)?|ringcentral|bluejeans)$/i;
const SHARING = /^(?:obs(?:32|64)?|streamlabs(?: desktop| obs)?|loom|camtasiarecorder|screenclippinghost|quickassist|teamviewer(?:_desktop)?|anydesk|rustdesk|parsecd?|mstsc|msrdc|remoting_host|vncviewer|winvnc|g2mui|screenshare)$/i;
const CALL_TITLE = /(?:^|[|·:–—-]\s*)(?:meet\s*[-–—]|google meet\b|zoom (?:webinar|meeting|workplace)\b|(?:microsoft )?teams (?:call|meeting)\b|(?:video |voice |audio |group )?call (?:with|in progress)\b)|\b(?:meet\.google\.com|(?:teams\.microsoft|webex)\.com|zoom\.us|jitsi meet|in a (?:video )?call|voice connected|meeting in progress|webex meeting|teams meeting|slack huddle)\b/i;
const SHARE_TITLE = /\b(?:(?:is |are |you.re |currently )?sharing (?:your |the |a |my )?(?:entire )?(?:screen|monitor|desktop|window|display|tab)|(?:screen|desktop|window|tab|monitor|display) (?:is being shared|sharing|recording|share in progress)|presenting (?:to|your)|stop (?:screen )?sharing|sharing toolbar|being presented|remote assistance|chrome remote desktop)\b/i;
const GAME_CLASS = /^(?:UnityWndClass|UnrealWindow|Valve001|LWJGL|GLFW30|SDL_app|SDL_Window|RiotWindowClass|grcWindow)$/i;
const GAME_EXE = /^(?:javaw.*minecraft|minecraft(?:\.windows)?|robloxplayerbeta|fortniteclient-.+|valorant(?:-win64-shipping)?|cs2|dota2|league of legends|overwatch|r5apex|(?:.+-)?win(?:32|64)-shipping|eldenring|gta5|rocketleague|haloInfinite|destiny2|rainbowsix|cod|terraria|stardew valley)$/i;
const DESKTOP = /^(?:Progman|WorkerW|Shell_(?:Secondary)?TrayWnd|Windows\.UI\.Core\.CoreWindow\.Desktop)$/i;

function pauseFor(w, isGame) {
  const exe = String(w.exe || '').replace(/\.exe$/i, ''), title = w.title || '';
  // Muted and minimized calls still count. Some clients remove all indication
  // of an ongoing share from their title, so err on the side of staying home.
  if (SHARING.test(exe) || SHARE_TITLE.test(title)) return 'sharing';
  if (CONFERENCE.test(exe) || CALL_TITLE.test(title) ||
    (/^(?:discord(?:ptb|canary)?|slack|whatsapp|signal|messenger|telegram|facebook)$/i.test(exe) && /\b(?:call|huddle|streaming)\b/i.test(title))) return 'call';
  if (w.minimized) return '';
  if (GAME_EXE.test(exe) || GAME_CLASS.test(w.className) || (/^javaw?$/i.test(exe) && /\bminecraft\b/i.test(title)) || isGame?.(w)) return 'game';
  return '';
}

function covers(r, monitors) {
  return r && monitors.some((m) => r.x <= m.x + 1 && r.y <= m.y + 1 && r.x + r.w >= m.x + m.w - 1 && r.y + r.h >= m.y + m.h - 1);
}

/** Desk's front-to-back order and DWM frame (its placement for a maximized
 * window is the box it would restore to). Include the REAL foreground too:
 * split work may tell Desk a different app is in front. */
function inspect(ctx, system, monitors) {
  const raw = ctx.input.raw || ctx.input;
  const { reason, less } = system.status();
  if (reason) return { reason, less };
  const front = raw.foreground();
  const split = ctx.input.share?.active;
  let list = split ? raw.listWindows() : ctx.parts.desk.mover.windows();
  // Input.listWindows also returns [] on a native error. Confirm an empty
  // desktop directly so a failed survey can't be mistaken for a clear one.
  if (!split && list?.length === 0 && ctx.input.raw) list = raw.listWindows();
  const frames = [];
  const game = (w) => ctx.parts.sidekick?.isGame?.(w);
  if (!Array.isArray(list) || !monitors.length) return { reason: 'unknown' };
  const workingIn = split && ctx.input.share.home;
  const onOtherDisplay = workingIn && list.some((w) => !w.minimized && same(w.id, workingIn));
  // Desk deliberately skips tool windows. Browsers and meeting apps often put
  // the only screen-sharing indicator there. Also check untitled games.
  for (const other of system.extra(raw, front, list)) {
    if (DESKTOP.test(other.className)) continue;
    const reason = pauseFor(other, game);
    if (reason) return { reason };
    if ((other.front || !other.title) && covers(raw.frame?.(other.id), monitors)) return { reason: 'full' };
  }
  for (const w of list) {
    const info = system.info(w.id);
    if (DESKTOP.test(info.className)) continue;
    const pause = pauseFor({ ...w, ...info }, game);
    if (pause) return { reason: pause };
    if (w.minimized) continue;
    const frame = raw.frame(w.id);
    if (!frame || frame.w <= 0 || frame.h <= 0) continue;
    // A maximized document can have a border that extends beyond the monitor.
    // Only count it as full screen when its client area covers the display too.
    if (covers(frame, monitors) && (!info.caption || covers(raw.area?.(w.id) || frame, monitors))) return { reason: 'full' };
    frames.push({ id: w.id, front: onOtherDisplay ? same(workingIn, w.id) : same(front, w.id) || w.front, caption: info.caption, frame });
  }
  return { less, front, frames, reason: '' };
}

module.exports = { inspect, pauseFor, covers };
