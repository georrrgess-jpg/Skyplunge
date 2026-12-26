'use strict';
// What people say about the board, handled on this machine: "copy that",
// "save the diagram", "make it bigger", "put it in my document".
//
// The same words are said all day about documents, so nothing here runs on a
// guess. A bare "it" means the board only right after it was drawn or used;
// "the chart" only while a chart is there and they have not moved on; what only
// the board can be ("the diagram", "the mind map" with a mind map on it) always.
// Everything else goes to the model, which knows what is on the board.
const { KIND } = require('./parse');

const NOUN = '(?:mind|org|organi[sz]ation(?:al)?|flow|family|bar|line|pie|donut|doughnut|area|column|stacked|scatter|gantt|venn|swot|sequence|network|bubble|ring) ?(?:chart|graph|diagram|map|tree|plot|analysis|matrix)|infographic|diagram|board|chart|graph|plot|map|tree|table|comparison|timeline|roadmap|plan|schedule|pyramid|funnel|cycle|matrix|dashboard|picture|image|drawing|sketch|painting|illustration|visual|visuali[sz]ation';
const WORD = '(?:((?!(?:to|an?|the|into|as|in|on|at|for|of|and|or|with|from|it|this|that) )[\\p{L}\\p{N}-]+) )??';
const REF = new RegExp(`\\b(?:the|this|that|your|my) ${WORD}${WORD}(${NOUN})\\b((?: that)? you (?:just )?(?:made|drew|created|did|painted)| (?:that(?: i|’|')?s )?on (?:the|your) board)?`, 'u');
const PLAIN = new Set(['new', 'whole', 'last', 'latest', 'finished', 'entire', 'full', 'big', 'little', 'nice', 'current']);
/** What else people call a kind. The first words are said of nothing else, the others also of what is in their documents. */
const CALLED = {
  flow: ['', 'chart'], net: ['', 'map'], mind: ['', 'map'], tree: ['', 'tree chart'], timeline: ['', 'timeline'], table: ['', 'table comparison'], matrix: ['', 'matrix'], swot: ['', 'matrix'], gantt: ['', 'plan schedule roadmap chart timeline'],
  pyramid: ['pyramid', ''], funnel: ['funnel', 'chart'], cycle: ['', 'cycle'], info: ['infographic', ''], kpi: ['', 'dashboard'], progress: ['', 'chart'],
};
for (const k of ['bar', 'stacked', 'line', 'area', 'pie', 'donut', 'scatter']) CALLED[k] = ['', 'chart graph plot'];

/** How surely "the sales chart" is what is on the board: 3 always, 2 as long as they have not moved on, 1 only right after, 0 not at all. */
function sureOf([, one, two, noun, ours], on) {
  const extra = [one, two].filter(Boolean), title = String(on.title || '').toLowerCase().split(/[^\p{L}\p{N}]+/u);
  if (ours) return 3;
  if (!extra.every((w) => PLAIN.has(w) || title.includes(w))) return 0;
  if (noun === 'board') return 3;
  const named = extra.some((w) => title.includes(w)), word = noun.replace(/organi[sz]ation(?:al)?/, 'org');
  if (/^(?:picture|image|drawing|sketch|painting|illustration|visual|visuali[sz]ation)$/.test(word)) return on.kind === 'picture' ? (/^(?:picture|image|visual)/.test(word) && !named ? 2 : 3) : 1;
  if (on.kind === 'picture') return 0;
  if (word === 'diagram') return 3;
  const [first, second] = word.split(/ /), kind = KIND.get(first) || KIND.get(word.replace(/ /g, '')), shown = on.shown;
  if (second || KIND.get(word.replace(/ /g, '')) === shown) {
    // "The pie chart", "the mind map", "the flowchart"
    const like = kind === shown || (kind === 'pie' && shown === 'donut') || (kind === 'bar' && shown === 'stacked') || (word === 'family tree' && shown === 'tree');
    if (second || /chart$|map$/.test(word)) return like ? (/^(?:mind|org|flow|venn|gantt|swot|family)/.test(word) ? 3 : 2) : 0;
  }
  const [only, also] = CALLED[shown] || ['', ''];
  return only.split(' ').includes(word) ? 3 : also.split(' ').includes(word) || (!shown && word === 'chart') ? (named ? 3 : 2) : 0;
}

const IT = '(?:it|that|this|@it)';
const DOC = '(?:in|into|to|on|onto) (?:my|the|this|that) (?:\\w+ )?(?:document|doc|docs|word|email|mail|message|slide|slides|presentation|page|sheet|spreadsheet|chat|notes?|file)', HERE = '(?:(?:in |right )?here|in there|there)';

const RULES = [
  // [pattern, what to do, how sure it must be when they name it, is a bare "it" enough right after?]
  [`(?:copy|grab) ${IT}(?: (?:to|onto) (?:the|my) clipboard)?`, 'copy', 2, true],
  [`copy ${IT} as (?:an? )?svg`, 'copysvg', 2, true],
  [`copy ${IT} as (?:an? )?(?:picture|image|png)`, 'copy', 2, true],
  [`(?:save|keep|download|export) ${IT}(?: (?:as (?:an? )?(?:picture|image|png|file)|to my (?:pictures|computer|pc)|for me))?`, 'save', 2, true],
  [`(?:save|download|export) ${IT} as (?:an? )?svg`, 'savesvg', 2, true],
  [`(?:save|download|export) ${IT} as (?:an? )?pdf`, 'savepdf', 2, true],
  [`(?:save|download|export) ${IT} as (?:an? )?(?:web ?page|html(?: (?:page|file))?|page|animation)`, 'savehtml', 2, true],
  [`(?:close|hide|dismiss|put away) @it|put @it away`, 'close', 2, false],
  [`(?:remove|clear|wipe|get rid of) @it`, 'close', 1, false],
  [`(?:put|insert|add|drop|place|paste) @it (?:${DOC}|${HERE})`, 'insert', 2, false],
  [`(?:put|insert|add|drop|place) ${IT} ${DOC}`, 'insert', 2, true], // but "paste it" is about their own clipboard
  [`(?:make|get) ${IT} (?:a (?:bit|little) |much |even )?(?:bigger|larger)|enlarge ${IT}`, 'bigger', 2, true],
  [`(?:make|get) ${IT} (?:a (?:bit|little) |much |even )?smaller|shrink ${IT}`, 'smaller', 2, true],
  [`zoom (?:in|out)(?: on ${IT})?`, 'zoom', 2, true],
  [`(?:move|put) ${IT} (?:to|on) the (?:left|right|middle|cent(?:er|re))(?: side)?`, 'move', 2, true],
  [`(?:make|turn|switch) ${IT} (?:to )?(?:dark|light|white|black)(?: mode)?|(?:use )?(?:a )?(?:dark|light) (?:background|mode) (?:for|on) @it`, 'look', 2, true],
].map(([p, ...rest]) => [new RegExp(`^(?:${p})$`), ...rest]);
const ON_SCREEN = new Set(['bigger', 'smaller', 'zoom', 'move', 'look']); // can be about marks on the screen as well

const TURNS = { bar: 'bar', column: 'column', 'horizontal bar': 'hbar', line: 'line', area: 'area', pie: 'pie', donut: 'donut', doughnut: 'donut', ring: 'donut', stacked: 'stacked', 'stacked bar': 'stacked', table: 'table', 'mind map': 'mind', mindmap: 'mind', tree: 'tree', 'org chart': 'tree', cycle: 'cycle', timeline: 'timeline', pyramid: 'pyramid', funnel: 'funnel', waterfall: 'waterfall', process: 'steps' };
const TURN = new RegExp(`^(?:make|turn|change|show|convert|switch) ${IT} (?:into |to |as |in )?(?:an? |the )?(${Object.keys(TURNS).sort((a, b) => b.length - a.length).join('|')})(?: chart| graph| diagram)?(?: instead)?$`);
const SIDEWAYS = new RegExp(`^(?:turn|flip|make|rotate|lay) ${IT} (?:sideways|horizontal|vertical|on its side|the other way(?: (?:round|around))?)$|^flip ${IT}$`);
const AGAIN = /^(?:show|open|bring) (?:me )?(?:back )?@it(?: again| back| up)+$/;

/**
 * @param on what is on the board: { kind, title, shown: the kind of diagram }
 * @param fresh "it" can only be the board  @param near they still look at the same window  @param inked Bob has drawn on the screen as well
 * @returns { act, arg } or null
 */
function boardPhrase(text, { on = { kind: 'diagram' }, fresh = false, near = fresh, inked = false } = {}) {
  let t = String(text).toLowerCase().replace(/[.!?,]+/g, ' ').replace(/^(?:\s*(?:hey |ok(?:ay)? )?bob\b)?\s*(?:(?:can|could|would) you |please |now |and |ok(?:ay)? )*/, '').replace(/\s+/g, ' ').trim().replace(/(?: (?:please|for me|now|thanks|thank you|bob))+$/, '');
  const ref = REF.exec(t), sure = ref ? sureOf(ref, on) : 1;
  if (!sure) return null;
  if (ref) t = `${t.slice(0, ref.index)}@it${t.slice(ref.index + ref[0].length)}`;
  const may = (least, bare) => (ref ? fresh || sure === 3 || (sure === 2 && least > 1 && near) : bare && fresh);

  const turn = TURN.exec(t);
  if (turn) return may(2, true) ? { act: 'kind', arg: TURNS[turn[1]] } : null;
  if (SIDEWAYS.test(t)) return may(2, true) ? { act: 'turn' } : null;
  if (AGAIN.test(t)) return sure > 1 ? { act: 'again' } : null; // it is not on the board, so nothing else can be meant by it
  for (const [re, act, least, bare] of RULES) {
    if (!re.test(t)) continue;
    // "Clear the table" is about their sheet, "clear the board" is not.
    if (act === 'close' && least === 1 ? !(fresh || ref[3] === 'board' || ref[4]) : !may(least, bare)) return null;
    // "Make it bigger" is about the bubble that Bob drew last, unless they name the diagram.
    if (ON_SCREEN.has(act) && inked && !ref) return null;
    if (act === 'zoom') return { act: 'view', arg: /^zoom in/.test(t) ? 'in' : 'out' };
    if (act === 'bigger' || act === 'smaller') return { act: 'view', arg: act };
    if (act === 'move') return { act: 'view', arg: /left/.test(t) ? 'left' : /right/.test(t) ? 'right' : 'center' };
    if (act === 'look') return { act, arg: /dark|black/.test(t) };
    return { act };
  }
  return null;
}

/** For session.use: does these things at once, as long as something is on the board. */
function boardSkill({ board, sketch, talk, agent, input }) {
  const does = {
    copy: async () => (await board.copy(), 'Copied. You can paste it anywhere.'),
    copysvg: async () => (await board.copy(null, 'svg'), 'Copied as SVG.'),
    save: async () => (await board.save(), 'Saved in your Pictures, in the Bob folder.'),
    savesvg: async () => (await board.save(null, 'svg'), 'Saved as SVG in your Pictures, in the Bob folder.'),
    savepdf: async () => (await board.save(null, 'pdf'), 'Saved as a PDF in your Pictures, in the Bob folder.'),
    savehtml: async () => (await board.save(null, 'html'), 'Saved as a page in your Pictures, in the Bob folder. It plays in any browser.'),
    close: async () => (board.close(), 'Put away.'),
    view: async (how) => { const said = await board.view(how); return typeof said === 'string' ? said : ''; },
    look: async (dark) => (board.look(dark), ''),
    // Null passes the wish on to the model, for whom it may still make sense.
    kind: async (kind) => {
      const done = sketch?.turnInto(kind);
      return done ? (done === true ? '' : done) : null;
    },
    turn: async () => (sketch?.turn() ? '' : null),
    again: async () => (sketch?.again() ? '' : null),
    insert: async () => {
      const front = input.listWindows().find((w) => w.front);
      if (!front) return (await board.copy(), 'It’s copied. Click where you want it, then press Control V.');
      const giveBack = await board.lend();
      try {
        await talk.perform({ kind: 'paste', doing: 'Pasting it' });
      } catch (e) {
        if (e.refused) giveBack();
        else await board.copy(); // the model goes on with it
        throw e;
      }
      giveBack(); // what they had copied themselves
      return 'There you go.';
    },
  };
  return {
    match(text) {
      const now = board.current(), on = now || sketch?.last;
      if (!on) return null;
      const own = !now || now.id === sketch?.last?.id; // else it is an explanation, which cannot become a pie
      const shown = now?.kind === 'picture' || !own ? null : sketch?.last?.kind;
      const about = { on: { kind: now?.kind || 'diagram', title: on.title, shown }, inked: talk.inked };
      // Most sentences are about something else, and looking where they are takes a moment.
      const found = boardPhrase(text, { ...about, fresh: true }) && boardPhrase(text, { ...about, ...(now ? board.attention() : {}) });
      if (!found || (found.act === 'again') === !!now) return null;
      if (/^(?:kind|turn)$/.test(found.act) && (now.kind !== 'diagram' || !own)) return null;
      return {
        care: found.act === 'insert' || found.act === 'close' ? 'certain' : 'soon',
        run: async () => {
          try {
            const answer = await does[found.act](found.arg);
            if (now && found.act !== 'close') board.used();
            return answer === null ? null : { answer };
          } catch (e) {
            if (e.refused) return { answer: 'Okay, I won’t.' };
            if (found.act !== 'insert') return { answer: 'That did not work, sorry. Please try it once more.' };
            // The model can look for the right place; the picture is ready to paste.
            agent.note(`The picture on the board is on the clipboard, ready to paste with key ctrl+v. A direct paste did not work: ${e.message}`);
            return null;
          }
        },
      };
    },
  };
}

module.exports = { boardPhrase, boardSkill };
