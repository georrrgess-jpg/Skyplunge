'use strict';
// What a sign looks like and what the button behind it is called: whoever sees the screen says "the gear", while
// Windows knows it as Settings. Each is [the sign as it is said, how such buttons are named].

const SIGNS = [
  [/^(?:gears?|cog(?:wheel)?s?|sprocket)$/, /^(?:settings|preferences|options|setup|configur\w+|customi[sz]e|manage|einstellungen|paramètres|parametres|ajustes|impostazioni|instellingen)\b/],
  [/^(?:trash|trash ?can|(?:rubbish |waste )?bin|garbage(?: can)?|dust ?bin|waste ?basket)$/, /^(?:delete|remove|trash|bin|erase|discard|move to (?:trash|bin)|loschen|supprimer|eliminar|elimina|verwijderen)\b/],
  [/^(?:magnif\w+(?: glass)?|loupe|lens)$/, /^(?:search|find|look up|suche\w*|rechercher|buscar|cerca|zoeken)\b/],
  [/^(?:hamburger|burger|(?:three|3) (?:horizontal )?(?:lines|bars|stripes))$/, /^(?:(?:main|open|toggle|show|app|site|navigation)? ?(?:menu|navigation|nav|sidebar|side ?bar|navigation (?:menu|drawer|pane))|menu\b.*)$/],
  [/^(?:paper ?clip|clip)$/, /^(?:attach\w*|add attachment|add (?:a )?file|upload|insert file)\b/],
  [/^(?:(?:three|3) (?:vertical |horizontal )?dots|dots|ellipsis|kebab|meatballs?|overflow|more dots)$/, /^(?:more|(?:more |other |see )?(?:options|actions)|overflow|customi[sz]e and control|settings and more|additional)\b/],
  [/^(?:pencil|pen)$/, /^(?:edit|compose|write|rename|modify|new (?:message|mail|email|note)|bearbeiten|modifier|editar|modifica)\b/],
  [/^(?:floppy(?: disk)?|disk(?:ette)?)$/, /^(?:save|speichern|enregistrer|guardar|salva|opslaan)\b/],
  [/^(?:bell)$/, /^(?:notifications?|alerts?|activity|reminders?|subscribe|\d+ notifications?)\b/],
  [/^(?:heart)$/, /^(?:like|love|(?:add to )?(?:favou?rites?|wish ?list|saved)|save)\b/],
  [/^(?:star)$/, /^(?:star|(?:add to |mark as )?(?:favou?rites?|bookmarks?)|bookmark|rate)\b/],
  [/^(?:house)$/, /^home\b/],
  [/^(?:plus|plus sign|cross plus)$/, /^(?:add|new|create|insert|compose|zoom in|increase|more)\b/],
  [/^(?:minus|minus sign)$/, /^(?:remove|zoom out|decrease|less|collapse)\b/],
  [/^(?:funnel)$/, /^(?:filters?|sort and filter)\b/],
  [/^(?:printer)$/, /^print\b/],
  [/^(?:shopping )?(?:cart|trolley|basket|bag)$/, /^(?:(?:shopping |view |open |your |my )?(?:cart|basket|bag|trolley)|\d+ items?)\b/],
  [/^(?:person|head|silhouette|avatar|profile picture|round picture|face|user)$/, /^(?:(?:my |your |google |open )?(?:account|profile|user)|account manager|you|me|sign ?in|log ?in)\b/],
  [/^(?:speech bubble|chat bubble|speech balloon|bubble)$/, /^(?:comments?|add (?:a )?comment|chats?|messages?|messaging|reply)\b/],
  [/^(?:eye)$/, /^(?:show|view|preview|hide|visib\w+|reveal|watch)\b/],
  [/^(?:chain|chain link)$/, /^(?:(?:copy |insert |add |get |share )?(?:hyper)?link)\b/],
  [/^(?:paper ?plane|air ?plane|plane)$/, /^(?:send|submit|share|direct messages?|messages?)\b/],
  [/^(?:envelope|letter)$/, /^(?:e ?mail|mail|inbox|messages?|contact|mark as (?:un)?read)\b/],
  [/^(?:clock)$/, /^(?:history|recent\w*|time|schedule|snooze|watch later|alarm)\b/],
  [/^(?:mic(?:rophone)?)$/, /^(?:mic(?:rophone)?|(?:un)?mute|turn (?:on|off) mic\w*|voice|dictat\w*|search by voice|record)\b/],
  [/^(?:camera|video camera|camcorder)$/, /^(?:camera|(?:start|stop|turn (?:on|off)) (?:video|camera)|video|photo|take (?:a )?photo|search by image)\b/],
  [/^(?:speaker|loudspeaker)$/, /^(?:volume|(?:un)?mute|sound|audio|speakers?)\b/],
  [/^(?:circular arrow|round arrow|circle arrow|arrow in a circle|curved arrow)$/, /^(?:refresh|reload|sync|restart|retry|try again|undo|redo)\b/],
  [/^(?:left arrow|arrow left|back arrow|arrow (?:pointing )?(?:to the )?left)$/, /^(?:back|go back|previous|navigate up)\b/],
  [/^(?:right arrow|arrow right|forward arrow|arrow (?:pointing )?(?:to the )?right)$/, /^(?:next|forward|go forward|go|submit)\b/],
  [/^(?:down(?:ward)? arrow|arrow down|download arrow)$/, /^(?:down ?loads?|expand|show more|scroll down|more)\b/],
  [/^(?:up(?:ward)? arrow|arrow up)$/, /^(?:up ?load|send|scroll (?:up|to top)|back to top|collapse|share)\b/],
  [/^(?:pad ?lock|lock)$/, /^(?:lock|security|privacy|view site information|unlock)\b/],
  [/^(?:globe|world)$/, /^(?:language|public|web(?:site)?|region|translate)\b/],
  [/^(?:push ?pin|thumb ?tack)$/, /^(?:un)?pin\b/],
  [/^(?:grid|waffle|(?:nine|9) dots|squares)$/, /^(?:(?:google )?apps|app launcher|grid\b.*)/],
  [/^(?:question ?mark)$/, /^(?:help|support|get help)\b/],
  [/^(?:play triangle|triangle)$/, /^play\b/], [/^(?:two bars|(?:two|2) lines)$/, /^pause\b/], [/^(?:scissors)$/, /^cut\b/],
  [/^(?:ribbon)$/, /^(?:bookmark|save)\b/], [/^(?:thumbs? up)$/, /^(?:i )?like\b/], [/^(?:thumbs? down)$/, /^(?:i )?dislike\b/], [/^(?:door|exit)$/, /^(?:log ?out|sign ?out|leave|exit)\b/],
  [/^(?:paint ?bucket|bucket)$/, /^(?:fill|shading|paint)\b/], [/^(?:sliders|equali[sz]er)$/, /^(?:filters?|settings|adjust\w*|customi[sz]e)\b/], [/^(?:sun|moon|half moon)$/, /^(?:(?:dark|light) (?:mode|theme)|theme|appearance|toggle theme|switch to (?:dark|light))/],
];

/** What such a button may be called, when a label (already plain) says what its sign shows; else null. */
function meaning(label) {
  const said = label.replace(/ (?:shaped )?(?:button|icon|sign|symbol|menu|image|logo)$/, '').replace(/ (?:icon|sign|symbol)$/, '').replace(/^(?:the|a|an|little|small) /, '');
  return SIGNS.find(([sign]) => sign.test(said))?.[1] || null;
}

module.exports = { meaning, SIGNS };
