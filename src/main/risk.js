'use strict';
// Local safety net. The model is told to `confirm` before risky steps; this
// checks its commands independently, so a forgotten confirm still stops here.
const { mnemonic } = require('./menus/labels');
const stakes = require('./stakes');

const RISKY_LABEL =
  /\b(send|post|publish|tweet|share now|reply|forward|delete|remove|erase|discard|empty (the )?(trash|recycle bin)|move to (the )?(trash|recycle bin|bin)|clear (all )?(the |your |my )?(browsing |site |search |watch |download )?(data|history)|buy|purchase|pay|place (your |my |an? )?(order|bid)|(complete|confirm|finish) (the |your |my )?(order|purchase|payment|booking|reservation)|bid now|order now|check ?out|book now|reserve|subscribe|unsubscribe|donate|transfer|withdraw|deposit|uninstall|format|factory reset|reset (this )?pc|sign (the )?(document|contract)|approve|authori[sz]e|deactivate|close account|cancel (the |your |my |this )?(subscription|order|booking|membership)|submit)\b/i;

// The same buttons in the languages that programs and sites here are most often in. They stand at the beginning, or are all there is.
const RISKY_ABROAD = new RegExp(`^(?:${[
  '(?:ab|ver)?senden|jetzt (?:kaufen|bestellen|bezahlen|buchen)|(?:zahlungspflichtig |kostenpflichtig )?(?:bestellen|kaufen|bezahlen)|(?:endgültig )?löschen|entfernen|veröffentlichen|weiterleiten|antworten|deinstallieren|überweisen|genehmigen',
  'envoyer|supprimer|acheter|payer|commander|publier|transférer|répondre|désinstaller|effacer|approuver',
  'enviar|eliminar|borrar|comprar|pagar|publicar|reenviar|responder|desinstalar|aprobar|realizar (?:el )?pedido',
  'invia|elimina|acquista|compra|paga|pubblica|inoltra|rispondi|disinstalla|ordina|approva',
  'verzenden|versturen|verwijderen|kopen|(?:nu )?betalen|bestellen|plaatsen|doorsturen|beantwoorden|goedkeuren',
  'excluir|apagar|remover|encaminhar|aprovar|finalizar (?:a )?compra',
  'wyślij|usuń|kup(?: teraz)?|zapłać|opublikuj', 'отправить|удалить|купить|оплатить|опубликовать',
].join('|')})(?![\\p{L}])`, 'iu');
const RISKY_FAR = /送信|削除|購入|支払|注文|发送|發送|删除|刪除|购买|購買|付款|삭제|보내기|구매|결제/; // what is done stands at the end there
const HARMLESS_ABROAD = /filter|sortier|\btri(?:er)?\b|ordenar|ordina per|cookies?/i;

// What is harmless about a label is taken out of it, and only then is the rest looked at. So one harmless word never covers a
// risky one beside it: “Submit search” is fine, “Delete search history” and “Submit and do not ask again” are not.
// "New post" only opens an empty one, but "Publish new post" sends it out, so a word before it keeps the question.
// Cancel closes a box, but not when it ends something they pay for or have booked.
const HARMLESS = [
  // Not doing it, or taking it back, goes for all that follows in the same breath: “Don’t send”, “Cancel delete”, “Undo post”.
  /\b(?:don't|dont|do not|never)\b.*?(?=[,.;!?]|\band\b|\bthen\b|\bbut\b|$)/gi,
  /\b(?:undo|cancel(?! (?:the |your |my |this )?(?:subscription|order|booking|membership)\b))\b.*?(?=[,.;!?]|\band\b|\bthen\b|\bbut\b|\bor\b|$)/gi,
  // A place to look for things, whatever the things are called.
  /^\W*(?:(?:type|press|start typing|enter|click|tap)\b.{0,30}? to )?(?:search|filter|sort|find)\b.*?(?=[,.;!?&/]|\band\b|\bthen\b|$)/gi,
  /\bsubmit (?:(?:the|your|my|this|a) )?(?:\w+ )?search\b(?! \w)|\b(?:post|reply|order|transfer|payment)s? (?:search|filter|sort)\b/gi,
  /\b(?:remove|delete|clear) (?:all )?(?:the |this |these |your )?(?:\w+ )?(?:filters?|sort(?:ing)?(?: order)?|formatting)\b(?! \w)/gi,
  // A field to write in: “Reply box”, “Send a message text box”, “Post composer”. Not “Delete text box”, which does something.
  /\b(?:(?:send|reply|post|forward|publish|tweet|submit|(?:pay|transfer|order|deposit|withdraw|donate|bid|purchase)(?=[^,.;]* (?:amount|sum|number|date|name|note|reference)\b))\b[^,.;]{0,40}? )(?:box|field|area|input|composer|editor)\b(?! \w)/gi,
  // Where such things are chosen, and not the thing itself
  /\b(?:(?:send|reply|post|forward|share|submit) (?:tab|menu|options|settings|a copy to me)|(?:delete|remove) options)\b(?! [a-z])|\bsend (?:to back|backward)(?! [a-z])/gi,
  /(?:\b(?:create|write|add|start|compose|make) (?:a )?|(?<![a-z] ))new post\b/gi,
  /\bformat (?:menu|painter|cells|tab|options)\b|\bremove (?:\w+ ){0,3}from (?:\w+ ){0,2}play ?list\b/gi,
  /^\W*posts? (?:title|by|from)\b.*|\bposts? (?:title|by|from)\b/gi,
];

const CHAT_WINDOW =
  /\b(whatsapp|discord|slack|teams|messenger|telegram|signal|instagram|messages|imessage|google chat|snapchat|wechat|linkedin messaging|x \/ messages|direct messages)\b/i;

const TERMINAL_WINDOW = /\b(terminal|powershell|command prompt|cmd\.exe|windows powershell|bash|wsl|ubuntu)\b/i;

const DANGEROUS_COMMAND = new RegExp([
  // files that are gone for good, also written without a blank: del/f/s/q, rd/s
  /\brm\s+\S|\brmdir\b|\b(?:del|erase)[ \t]|(?<![\w./\\-])(?:del|erase|rd)\/\w|remove-item|\bri\s+\S|clear-content|\brd\s+\S/,
  // programs, disks, the PC
  /\btaskkill\b|stop-process|\bformat(?:\.com)?\s+(?:\/\S+\s+)*[a-z]:|\bdiskpart\b|\bshutdown\b|stop-computer|restart-computer|\bmkfs|\bdd\s+if=|format-volume|clear-disk|vssadmin\s+delete/,
  // the registry
  /\breg(?:\.exe)?\s+(?:add|delete|import|restore|load|unload)\b|\bregedit(?:\.exe)?\s+[/-]s\b/,
  // what others work with too
  /git\s+push\s+.*(?:--force|-f\b|--delete|--mirror)|git\s+reset\s+--hard|git\s+clean\s+-\w*f|git\s+branch\s+-D|git\s+checkout\s+(?:--\s+)?\.|\b(?:npm|yarn|pnpm|cargo)\s+(?:un)?publish|twine\s+upload|docker\s+(?:system|volume|image)\s+prune|kubectl\s+delete|terraform\s+(?:apply|destroy)|drop\s+(?:table|database|schema)|truncate\s+table|delete\s+from/,
  // a command that nobody can read, or that comes straight from the internet. PowerShell takes any beginning of -EncodedCommand.
  /set-executionpolicy|invoke-expression|\biex\b|\b(?:powershell|pwsh)(?:\.exe)?\b.*\s[-/–](?:ec?|en(?:c\w*)?|(?:ep|ex\w*)\s+(?:bypass|unrestricted))(?![\w-])/,
  /\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^|]{0,2000}\|\s*(?:sudo\s+)?(?:sh|bash|zsh|cmd|python3?(?!\s+-m))\b|\|\s*(?:pwsh|powershell)\b/,
].map((r) => r.source).join('|'), 'i');
// cmd passes over ^ and "" within a word and PowerShell over a backtick, so d^el is del as well.
const dangerous = (typed) => DANGEROUS_COMMAND.test(typed) || (/[\^`]|""|''/.test(typed) && DANGEROUS_COMMAND.test(typed.replace(/[\^`]|""|''/g, '')));

// Where text is only text. "Teams meeting.docx - Word" is no chat, whatever it is called.
const DOCUMENTS = new Set(['word', 'excel', 'powerpoint', 'lowriter', 'localc', 'gdocs', 'gsheets', 'gslides', 'notepad']);
const EDITORS = ['terminal', 'vscode', 'visualstudio', 'jetbrains']; // editors have a terminal inside them too, and nothing tells which of the two has the cursor
const FILE_WINDOW = /\b(file explorer|explorer|pcmanfm|thunar|desktop|downloads|documents|pictures|recycle bin)\b/i;

// Windows asks this when a file of that name is there already. The old one would be gone for good.
const OVERWRITES = /^(?:confirm save as|replace or skip files?|confirm (?:file|folder) replace|confirm replace|speichern unter bestätigen|confirmer l.enregistrement|confirmar guardar como|conferma salva\S* con nome|opslaan als bevestigen|confirmar salvar como)(?!\p{L})/iu;
// Programs that ask it in a box with another title say it in the box.
const REPLACES = /\balready exists\b|\b(?:replace|overwrite) (?:it|this|them|the|existing)\b|bereits vorhanden|existiert bereits|existe déjà|ya existe|esiste già|bestaat al(?!\p{L})|já existe/iu;
const GOES_AHEAD = /^&?(?:yes|ok|replace|overwrite|ja|oui|sí|sì|sim|ersetzen|remplacer|reemplazar|sostituisci|vervangen|substituir)(?!\p{L})/iu;
// The box a program shows before it closes: with this button the work since the last saving is gone for good.
const LOSES = /^&?(?:don['’]?t save|do not save|discard(?: (?:all )?(?:changes|draft|edits))?|(?:close|exit|quit|leave|continue) without saving|nicht speichern|änderungen verwerfen|verwerfen|ne pas enregistrer|no guardar|non salvare|niet opslaan|não (?:salvar|guardar)|nie zapisuj|не сохранять)(?!\p{L})/iu;
// "Close Word without saving" has said so already. "Don't save it on the desktop" has not.
const GIVES_UP = /\bwithout (?:saving|keeping)\b|\b(?:discard|throw away|throw out|get rid of|lose) (?:\w+ ){0,3}(?:changes?|edits?|draft|work|document|file|it|them|that|everything)\b|\b(?:don['’]?t|do not|no need to|never) (?:bother )?(?:to )?(?:sav(?:e|ing)|keep)(?: (?:it|them|that|anything|(?:the|my|any) (?:changes?|edits?|document|file|draft)))?(?=\s*(?:$|[,.;!?]|and\b|or\b|then\b|when\b|just\b))/i;
const replaces = (name) => GOES_AHEAD.test(mnemonic(name || '').trim());

const THROWS = 'Go on without saving? The changes would be lost.';

// In a mail program these three open an empty answer and send nothing: the question comes at Send. Anywhere else “Reply” may well be
// the button that puts the comment out.
const MAIL = new Set(['outlook', 'outlookweb', 'gmail']);
const OPENS_DRAFT = /^(?:reply(?: to)?(?: all)?|forward|(?:allen )?antworten|weiterleiten|répondre(?: à tous)?|transférer|responder(?: a todos)?|reenviar)$/iu;

// Excel and Word call it so when a sheet becomes a PDF on this PC: nobody else gets to see that.
const PDF_BOX = /\bpublish as\b|\bpdf or xps\b/i;
/** The box says that something would be gone, or warns of it, and this button goes along with that. */
const SAVES = /\b(?:save|keep|speichern|enregistrer|guardar|salvare|opslaan|salvar)\b[^.?!\n]*\?/i; // "Save your changes? They would be lost." Yes.
const goesOn = ({ words = '', elementName }, wish) => !(SAVES.test(words) && replaces(elementName)) && ((!!stakes.lost(words) && !GIVES_UP.test(wish)) || (!!stakes.warns(words) && !/\b(?:anyway|all the same|regardless|trotzdem)\b/i.test(wish)));

const quoted = (text) => `“${text.trim().slice(0, 80)}”?`;
/** The question names the part that is dangerous, which in a long text may stand far below its beginning. */
const runs = (text) => `Run ${quoted(dangerous(text.trim().slice(0, 80)) ? text : text.split(/[\r\n]+/).find(dangerous) || text)}`;
const sends = (text) => `Send ${quoted(text)}`;

function labelRisk(label) {
  if (!label) return null;
  // Native menus can report D&elete, S&end or &Löschen. Keep the raw
  // check too in case the ampersand is literal text in a web control.
  return riskIn(label) || (label.includes('&') ? riskIn(mnemonic(label)) : null);
}

function riskIn(label) {
  const abroad = RISKY_ABROAD.exec(label.trim()) || (label.length < 16 && RISKY_FAR.exec(label));
  if (abroad && !HARMLESS_ABROAD.test(label)) return abroad[0];
  if (!RISKY_LABEL.test(label)) return null;
  const rest = HARMLESS.reduce((t, re) => t.replace(re, ' | '), label.replace(/[‘’]/g, "'")); // the bar keeps the words on both sides apart
  return RISKY_LABEL.exec(rest)?.[0] || null;
}

/**
 * @param cmd     parsed command
 * @param ctx     { windowTitle, elementName, typed, unseen, over, words, wish } where `wish` is what the user asked for in their own words, `typed` is what
 *                Bob has typed since the last submit, and `unseen` means that nobody
 *                has looked at what is in the box; `over` are the titles of the boxes on top of that
 *                window, which may not be in front yet, `words` is what the box says and `items` what can be ticked and pressed in it, and
 *                `type` and `on` are what Windows says about the thing itself, and
 *                `form` is false when it is certain that there is nothing to fill in
 * @returns null when fine, otherwise a short question for the user
 */
function assess(cmd, ctx = {}) {
  const title = ctx.windowTitle || '', overwrites = [title, ...(ctx.over || [])].some((t) => OVERWRITES.test(t)) || REPLACES.test(ctx.words || '');

  const loses = (name) => LOSES.test(mnemonic(name || '').trim()) && !GIVES_UP.test(ctx.wish || '');

  if (cmd.op === 'click' || cmd.op === 'double') {
    const hit = labelRisk(ctx.elementName) || labelRisk(cmd.label);
    const name = ctx.elementName || cmd.label || '', wish = ctx.wish || '';
    if (overwrites && replaces(name)) return stakes.replaceable(wish) ? null : stakes.replacing(ctx);
    if (loses(name)) return THROWS;
    const mail = MAIL.has(ctx.app) && [ctx.elementName, cmd.label].filter(Boolean).every((n) => OPENS_DRAFT.test(mnemonic(n).trim()));
    if (ctx.chip?.harmless && /^(?:remove|delete|clear|entfernen|löschen|supprimer|retirer|eliminar|quitar|rimuovi|verwijderen)\b/i.test(name.trim())) return null;
    if (stakes.harmlessTick(ctx.type, ctx.on, name)) return null;
    if (stakes.approves(wish, name) || (/^publish$/i.test(name.trim()) && PDF_BOX.test(title + (ctx.over || []).join()))) return null;
    if ((hit && !mail) || stakes.deed(name, ctx)) return `Click “${mnemonic(name).slice(0, 60)}”?`;
    return stakes.onward(name) && goesOn(ctx, wish) ? `Click “${mnemonic(name).slice(0, 60)}”?` : null;
  }

  const shell = TERMINAL_WINDOW.test(title) || EDITORS.includes(ctx.app), chat = CHAT_WINDOW.test(title) && !DOCUMENTS.has(ctx.app) && !EDITORS.includes(ctx.app);
  // A line break in what is pasted is an Enter to a command window, and some of them ask for none: there any text may run.
  if (['paste', 'write'].includes(cmd.op)) {
    const text = (ctx.typed || '') + (cmd.text || ''), lines = /[\r\n]/.test(cmd.text || '');
    if ((lines || ctx.app === 'terminal') && shell && dangerous(text)) return runs(text);
    return lines && chat && text.trim() ? sends(text) : null;
  }

  const presses =
    cmd.op === 'key'
      ? cmd.combos.map((c) => c.join('+'))
      : cmd.op === 'type' && /[\r\n]/.test(cmd.text)
        ? ['enter']
        : [];
  if (!presses.length) return null;
  if (overwrites && (presses.some((p) => /^(?:alt\+)?[yjos]$/.test(p)) || replaces(ctx.elementName))) return stakes.replaceable(ctx.wish || '') ? null : stakes.replacing(ctx);
  if (loses(ctx.elementName)) return THROWS;
  // Enter or Space on a focused button presses it.
  if (ctx.elementName && (labelRisk(ctx.elementName) || (stakes.deed(ctx.elementName, ctx) && !stakes.approves(ctx.wish || '', ctx.elementName)) || (stakes.onward(ctx.elementName) && goesOn(ctx, ctx.wish || '')))) return `Press “${ctx.elementName.slice(0, 60)}”?`;
  const typed = (ctx.typed || '') + (cmd.op === 'type' ? cmd.text : '');
  const enter = presses.some((p) => /^(ctrl\+|win\+)?(enter|return)$/.test(p));

  if (enter && shell && dangerous(typed)) return runs(typed);
  if (enter && chat && ctx.unseen) return 'Send this?';
  if (enter && chat && typed.trim()) return sends(typed);
  if (presses.some((p) => p === 'ctrl+enter')) return 'Send this?';
  if (presses.includes('alt+s') && (/^outlook/.test(ctx.app) || /\boutlook\b|- message\b/i.test(title))) return 'Send this email?';
  // "Press delete three times" goes on to the files after it.
  const times = presses.filter((p) => /^(?:shift\+)?del(?:ete)?$/.test(p)).length;
  if (presses.some((p) => /^shift\+del(?:ete)?$/.test(p))) return times > 1 ? `Permanently delete ${times} items, one after the other?` : 'Permanently delete the selected item?';
  // On Windows 10 a folder's window is called what the folder is called, so the name says nothing there.
  if (times && (FILE_WINDOW.test(title) || ctx.app === 'explorer')) return times > 1 ? `Delete ${times} files, one after the other?` : 'Delete the selected file?';
  return null;
}

const REFUSAL = /\b(no|nope|nah|not|don'?t|do not|wait|stop|cancel|hold on|hang on|never ?mind|skip)\b/i;
const YES = /\b(yes|yeah|yea|yep|yup|sure|ok|okay|fine|proceed|continue|do it|go ahead|go for it|confirm|confirmed|approve|approved|send it|please do|correct|sounds good|absolutely|definitely|of course)\b/i;
const YES_WORDS = /^(?:(?:yes|yeah|yea|yep|yup|sure|ok|okay|then|proceed|continue|please|do|it|that|go|ahead|for|confirm|confirmed|approve|approved|send|correct|sounds|good|great|absolutely|definitely|of|course|thanks|thank|you|now|right|fine|perfect)\b\W*)+$/i;

// Said in more words than one, and meaning nothing else. What to do with "it" is only taken after a yes.
const OPENING = '(?:(?:yes|yeah|yep|yup|sure|ok|okay|alright|all right|great|perfect|please)[\\s,.!]+)';
const YES_PLAINLY = new RegExp(`^(?:${OPENING}*(?:(?:go|carry) on(?: then)?|sure thing|just do it|al(?:l )?right(?: then)?|affirmative|i confirm|by all means|fine by me|i(?:'m| am) sure|(?:all|(?:that|it)(?:'s| is|(?: looks| sounds))|looks|sounds) (?:fine|good|great|ok|okay|right|perfect|correct)(?: (?:by|with|to|for) me)?)|${OPENING}+(?:you (?:can|may)|(?:delete|remove|buy|send|post|book|order|submit|pay|install|close|replace|click|press|run) (?:it|them|that)|all of (?:it|them)|that one))[\\s.!]*$`, 'i');
const NO_PLAINLY = /^(?:(?:just )?leave (?:it|that)(?: (?:for now|alone))?|(?:maybe )?later|negative)[\s.!]*$/i;

// The same where people say it another way, as the whole answer only. "Cheers", "sound" and "crack on" say thanks or that they have
// heard it, "aye right" and "nae bother" say something else again: none of them is a yes.
const WHO = '(?:boss|mate|pal|love|chief|sir|ma\'am|lad|lass|hen|bro|man)';
const YES_THERE = new RegExp(`^(?:(?:och |oh )?aye(?:[\\s,.!]+(?:aye|yes|please|go on(?: then)?|go for it|do it|${WHO}|that's (?:fine|grand|it)))*|(?:yes|yeah|yep|yup|sure|ok|okay|go on|go ahead)[\\s,.!]+(?:please[\\s,.!]+)?${WHO})[\\s.!]*$`, 'i');
const NO_THERE = new RegExp(`^(?:(?:och |oh |ah )?(?:naw|nae|nah)(?:[\\s,.!]+(?:naw|nah|no|thanks|ta|cheers|leave it|${WHO}))*|(?:naw[\\s,.!]+)?(?:dinnae|dinna|don't) (?:bother|dae it|do it)(?: with (?:it|that))?)[\\s.!]*$`, 'i');

const NO_REFUSAL = /\b(?:no (?:problem|worries|bother|objections?)(?: (?:at all|with (?:that|it|me)))?|not a problem|why not)\b(?=[\s,.!?]*(?:$|(?:go|do|send|please|sure|yes|yeah|ok|okay)\b))/gi;
const ASKS_BACK = /^(?:(?:wait|hold on|hang on|not sure|hmm|(?:just )?a (?:sec|second|moment)|one (?:sec|second|moment))[\s,.!-]+)+(?:(?:so|and|but)[\s,]+)?(?:what|who|which|where|when|why|how|is|are|does|did|was|were|will|can|has|have)\b(?! not\b)/i;

/** Only an unmixed yes counts. Anything with a "no" or "wait" in it refuses. */
function classifyAnswer(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/^(hey |ok |okay )?bob\b[,!. ]*/i, '').replace(/[,!. ]*\bbob[.!]*$/i, '');
  // "Sure, why not" and "yes, no problem" refuse nothing; without a yes of their own they say too little.
  const plain = t.replace(NO_REFUSAL, ' ').replace(/^[\s,.!]+|[\s,.!]+$/g, '');
  if (plain !== t.replace(/[\s,.!]+$/, '')) return plain ? classifyAnswer(plain) : 'other';
  if (ASKS_BACK.test(t)) return 'other'; // "wait, what does it say": that wants an answer, and the question stays open
  if (REFUSAL.test(t)) return t.split(/\s+/).length <= 5 ? 'no' : 'other'; // longer ones carry a new instruction
  if (NO_PLAINLY.test(t) || NO_THERE.test(t)) return 'no';
  return (YES.test(t) && YES_WORDS.test(t)) || YES_PLAINLY.test(t) || YES_THERE.test(t) ? 'yes' : 'other';
}

// Discovery can only reveal structure. An ordinary "no risk found" is not
// permission. Require an exact label, its real UIA parent and the right
// pattern, both when planning and on the live object in the worker.
const BAR_MENU = /^(?:File|Edit|View|Insert|Tools|Window|Help|Layout|Display|Panels|Navigation|Project|Data|Analysis|Objects|Layers|Image|Selection|Filters|Graph|Plot|Table|Report|Statistics|Drawing|Measure|Design|Model|Simulation|Geometry|Audio|Track|Effects|Transport|Playback|Bookmarks|Workspace)$/i;
const SAFE_PAGE = /^(?:Home|View|Insert|Layout|Display|Tools|Help|Data|Analysis|Design|Drawing|Model|Properties|Details|General|Overview|Summary|Charts|Reports|Layers|Statistics|Navigation|Review|Window|Format|History|Preview)$/i;
const INFO_BOX = /^(?:Keyboard Shortcuts|Keyboard Reference|Shortcut Keys|About)$/i;
function programAction(r, surface) {
  if (!r || r.enabled !== true || r.visible !== true || r.password !== false || r.toggleable !== false ||
      typeof r.name !== 'string' || !r.name || labelRisk(r.name) || r.dialog || r.ambiguous || r.obscured ||
      (r.help && (typeof r.help !== 'string' || labelRisk(r.help) || /\b(?:save|close|install|log[ -]?in|sign[ -]?in|payment|discard|overwrite|launch)\b/i.test(r.help)))) return '';
  if (surface === 'main' && r.type === 50011 && r.parent === 50010 && r.expandable === true &&
      r.open === 0 && BAR_MENU.test(r.name)) return 'expand';
  if (surface === 'main' && r.type === 50019 && r.parent === 50018 && r.selectable === true &&
      r.selected === false && SAFE_PAGE.test(r.name)) return 'select';
  if (surface === 'help' && r.type === 50011 && r.parent === 50009 && r.invoke === true &&
      r.expandable === false && INFO_BOX.test(r.name)) return 'info';
  return '';
}

// These vetoes apply even in a help window. Unknown dialogs are left alone.
function programDialog(name, labels) {
  return typeof name === 'string' && INFO_BOX.test(name) && Array.isArray(labels) && labels.length > 0 &&
    !labels.some((s) => typeof s !== 'string' || labelRisk(s) || LOSES.test(s) || REPLACES.test(s) ||
      /\b(?:save|apply|sign[ -]?in|log[ -]?in|password|permission|approve|confirm|allow|yes|no|install|update|subscribe|upgrade|register|admin(?:istrator)?|changes?|overwrite|payment|credit card|billing)\b/i.test(s));
}

module.exports = { assess, replaces, classifyAnswer, labelRisk, programAction, programDialog };
