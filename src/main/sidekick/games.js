'use strict';
// Recognition uses window metadata only. A game in a browser tab is deliberately unsupported.
const { createHash } = require('node:crypto');
const { isBrowser } = require('../apps');
const { forbidden, openTitle } = require('../spaces/safe');
const { isSecret } = require('../memory/secrets');
const { isProtected } = require('../private-view');

// The program and its title must agree. A mixed game needs a fresh solo confirmation on each launch.
const games = new Map();
function add(name, programs, mixed = false, alias = name) {
  const game = { id: programs.split('|')[0], name, mixed, alias };
  for (const program of programs.split('|')) games.set(program, game);
}
add('Skyrim', 'skyrimse|tesv|skyrimvr');
add('Fallout 4', 'fallout4|fallout4vr');
add('Fallout: New Vegas', 'falloutnv', false, 'new vegas');
add('The Witcher 3', 'witcher3', false, 'witcher 3');
add('Cyberpunk 2077', 'cyberpunk2077');
add('Hollow Knight', 'hollow_knight');
add('Hollow Knight: Silksong', 'hollow knight silksong|silksong', false, 'silksong');
add('Hades', 'hades');
add('Hades II', 'hades2');
add('Celeste', 'celeste');
add('Sekiro', 'sekiro');
add('Starfield', 'starfield');
add('Hogwarts Legacy', 'hogwartslegacy|phoenix-win64-shipping');
add('Subnautica', 'subnautica');
add('God of War', 'gow');
add('Horizon Zero Dawn', 'horizonzerodawn');
add('Clair Obscur: Expedition 33', 'sandfall-win64-shipping', false, 'expedition 33');
add('Baldur’s Gate 3', 'bg3|bg3_dx11', true);
add('Elden Ring', 'eldenring', true);
add('Dark Souls III', 'darksoulsiii', true);
add('Minecraft', 'minecraft.windows|minecraft', true);
add('Terraria', 'terraria', true);
add('Stardew Valley', 'stardew valley|stardewvalley', true);
add('Red Dead Redemption 2', 'rdr2', true);
add('Grand Theft Auto V', 'gta5|gta5_enhanced', true);
add('Monster Hunter: World', 'monsterhunterworld', true);
add('No Man’s Sky', 'nms', true);
add('Valheim', 'valheim', true);

const MATCH_EXE = /^(?:cs2|csgo|dota2|valorant(?:-win64-shipping)?|fortniteclient-win64-shipping(?:_.*)?|fortnite|overwatch2?|league of legends|leagueclient(?:ux)?|r5apex(?:_dx12)?|rocketleague|rainbowsix(?:_vulkan|_dx11)?|tslgame|pubg|cod|codhq|modernwarfare|warzone|destiny2|haloInfinite|marvel-win64-shipping|marvelrivals|robloxplayerbeta|rustclient|escapefromtarkov|deadbydaylight-win64-shipping|deadlock|aces|bf2042|thefinals|discovery|owclient|smite|paladins|fallguys_client_game|brawlhalla|starcraft2|sc2_x64|eafc\d+|fc\d+|fifa\d+|tf_win64|bf1|bf4|bfv|bf6|huntgame|worldoftanks|worldofwarships(?:64)?|wotblitz|splitgate|portalwars(?:2?client)?-win64-shipping|xdefiant|deltaforceclient-win64-shipping|pioneergame|narakabladepoint|hemingway-win64-shipping|heroesofthestorm(?:_x64)?|hearthstone|mtga|lor|chivalry2-win64-shipping|mordhau(?:-win64-shipping)?|forhonor|insurgencyclient-win64-shipping|squadgame|hll-win64-shipping|battlebit|dayz(?:_x64)?|sotgame|among us|stumble guys|multiversus-win64-shipping|fragpunk|dungeoncrawler(?:-win64-shipping)?|crossfire)$/i;
const MATCH_TITLE = /\b(?:counter[- ]?strike|valorant|fortnite|overwatch|league of legends|dota 2|apex legends|rocket league|rainbow six siege|pubg|call of duty|warzone|marvel rivals|battlefield (?:\d+|v)|escape from tarkov|dead by daylight|the finals|team fortress 2|destiny 2|halo infinite|roblox|war thunder|world of (?:tanks|warships)|hunt: showdown|splitgate|xdefiant|arc raiders|naraka: bladepoint|smite 2|heroes of the storm|hearthstone|chivalry 2|mordhau|insurgency: sandstorm|hell let loose|battlebit|sea of thieves|dayz|multiversus)\b/i;
const ONLINE = /\b(?:competitive|ranked|unranked|pvp|pvevp|matchmaking|multi[ -]?player|multijoueur|mehrspieler|multijugador|multigiocatore|co[ -]?op|skyrim together|online|battle royale|deathmatch|arena match|team match|tournament|ladder|versus|esports|duel|lobby|invasion|invaded|invading|invader|[1-9]v[1-9])\b/i;
const HOST = /^(?:chrome|chromium|msedge(?:webview2)?|firefox|brave|arc|opera(?:gx)?|vivaldi|iexplore|librewolf|waterfox|zen|browser|applicationframehost|explorer|cmd|powershell|pwsh|windowsterminal|conhost|taskmgr|systemsettings|searchhost|notepad(?:\+\+)?|code|devenv|cursor|wordpad|winword|excel|powerpnt|outlook|acrobat|acrord32|ms-teams|teams|slack|discord|zoom|telegram|signal|whatsapp|obs\d*|mstsc|anydesk|teamviewer|steam|steamwebhelper|epicgameslauncher|battle\.net|riotclientservices|xbox|bob|electron|node|pythonw?|javaw?|rundll32|dllhost|svchost|credentialuibroker|lockapp|logonui|consent)$/i;
const LOCKED = /\b(?:private|passwords?|passcodes?|verification code|enter pin|sign[ -]?in|log[ -]?in|authenticate|authenticator|checkout|payment|credit card|billing|banking|wallet|account settings|purchase|storefront)\b|@|https?:|(?:^|\s)[a-z]:\\/i;
const exe = (w) => String(w?.exe || '').split(/[\\/]/).at(-1).replace(/\.exe$/i, '').trim().toLowerCase();
const folded = (s) => String(s || '').replace(/[™®©]/g, '').normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
const sameName = (a, b) => !!folded(a) && folded(a) === folded(b);
const unmarked = (s) => String(s || '').replace(/[™®©]/g, ''); // "Rainbow Six® Siege", "Battlefield™ 6"
const online = (s) => MATCH_TITLE.test(unmarked(s)) || ONLINE.test(s);
const hidden = (w) => !w?.id || !w.title || !exe(w) || w.bubble || isProtected(w.id) ||
  forbidden(w) || !openTitle(w.title) || LOCKED.test(w.title) || isSecret(w.title);
const unsafeHost = (w) => (HOST.test(exe(w)) && !known(w)) || isBrowser({ ...w, exe: exe(w) }) || /\b(?:launcher|browser|remote desktop|screen sharing)\b/i.test(w.title);
const known = (w) => {
  const key = exe(w);
  // With mods the title has a star or the name of the loader in it: "Minecraft* 1.20.1", "Minecraft Forge 1.20"
  if (/^javaw?$/.test(key) && /^minecraft(?: (?:neo)?forge| fabric| quilt)?\*? \d/i.test(w.title)) return games.get('minecraft');
  return games.get(key);
};
const matchesTitle = (w, game) => (' ' + folded(w.title) + ' ').includes(' ' + folded(game.alias) + ' ');
// Distinguish two unrelated games called Game.exe without keeping a path or a window title.
const customId = (w) => 'custom-' + createHash('sha256').update(exe(w) + '\n' + String(w.title).toLowerCase()).digest('hex');
const gameId = (w) => known(w)?.id || customId(w);
const matchGame = (w) => MATCH_EXE.test(exe(w)) || (!unsafeHost(w) && (MATCH_TITLE.test(unmarked(w.title)) ||
  /\b(?:competitive|ranked|pvp|matchmaking|multi[ -]?player|battle royale|deathmatch|[1-9]v[1-9])\b/i.test(w.title)));
const competitive = (w) => matchGame(w) || online(w.title || '') || online(exe(w).replace(/[-_]/g, ' '));
// A recognizable engine is sufficient to withhold a desktop capture, never to authorize a picture.
const engine = (w) => /-win(?:32|64)-shipping$/i.test(exe(w));
const canRegister = (w) => !hidden(w) && !unsafeHost(w) && (!known(w) || matchesTitle(w, known(w)));

function identity(input, w, program = input.programOf?.(w.id)) {
  if (!(program?.pid > 0) || (program.path && exe({ exe: program.path }) !== exe(w))) return '';
  return [String(w.id), program.pid, exe(w), w.title].join('\n');
}

const equal = (a, b) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => a[k] === b[k]);
function fullMonitor(input, w) {
  if (!w?.id || w.minimized) return null;
  const area = input.area?.(w.id);
  if (!(area?.w >= 320 && area.h >= 200) || area.w * area.h > 36e6) return null;
  const monitor = input.monitorAt?.(area.x + area.w / 2, area.y + area.h / 2);
  return equal(area, monitor) && equal(input.frame?.(w.id), area) ? area : null;
}

// A fullscreen-sized client alone also describes exclusive fullscreen. Reject it if Windows
// reports exclusive D3D, presentation mode, a screen lock, or cannot report its state.
let win32;
function borderless(id) {
  if (process.platform !== 'win32') return false;
  if (!win32) {
    const koffi = require('koffi'), user = koffi.load('user32.dll');
    win32 = {
      style: user.func('int32 __stdcall GetWindowLongW(intptr hwnd, int index)'),
      affinity: user.func('bool __stdcall GetWindowDisplayAffinity(intptr hwnd, _Out_ uint32 *value)'),
      state: koffi.load('shell32.dll').func('int32 __stdcall SHQueryUserNotificationState(_Out_ int32 *state)'),
    };
  }
  return permitsWindow(win32, id);
}
function permitsWindow(api, id) {
  const style = api.style(id, -16), state = [0], affinity = [0];
  if (!style || style & 0xc40000 || !(style & 0x10000000)) return false; // caption, sizing frame, or hidden
  if (api.affinity(id, affinity) && affinity[0]) return false;
  return api.state(state) === 0 && [2, 5].includes(state[0]);
}

module.exports = { canRegister, known, gameId, competitive, matchGame, engine, hidden, online, identity, sameName, fullMonitor, borderless, permitsWindow, equal };
