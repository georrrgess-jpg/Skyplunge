'use strict';
// Lets the model put widgets on the user's screen and fill them: a packing list for a
// trip, the ingredients and steps of a recipe, the action items out of a mail. Plain
// requests such as "add milk to my shopping list" never get this far: ../widgets/skill.js
// does those on this PC.
const { readLook } = require('../widgets/look');
const { refuseSecret } = require('../memory/secrets');
const { readSpan, readWhen, cap } = require('../tasks/when');
const more = require('../sense/ops');
const { notesOf, places } = require('../widgets/by-name');
const { pair } = require('../widgets/units');

const HOWS = ['list', 'add', 'tick', 'untick', 'drop', 'note', 'counter', 'habits', 'countdown', 'timer', 'look', 'close', 'move', 'show'];
const FORMS = 'widget list TITLE | item | item, widget add TITLE | item, widget tick TITLE | item, widget drop TITLE | item, widget note TITLE | text, widget counter TITLE | name | name, widget habits | name | name, widget countdown TITLE | 2027-06-05, widget timer 8 min | Pasta, widget look TITLE | blue, handwritten font, widget move TITLE | top right | monitor 2 | bigger, widget show TITLE, widget close TITLE, widget convert | 5 miles | km, widget pc, widget month, widget clips';

/** Cards that are there once: no title, only what they show. */
const ONCE = {
  convert(skill, [one = '', two = '']) {
    const m = /^(\d+(?:[.,]\d+)?)?\s*(.+)$/.exec(one), units = m && pair(...[m[2], two].filter(Boolean));
    if (one && !units) throw new Error('widget convert | 5 miles | km');
    return skill.do_convert({ units, value: m?.[1] ? Number(m[1].replace(',', '.')) : 0 });
  },
  clips: (skill) => skill.do_clips(),
  pc: (skill) => skill.do_pc(),
  month: (skill, [at = '']) => skill.do_month({ at: /^\d{4}-\d\d$/.test(at) ? at : '' }),
};
const lookOf = (items) => readLook(items.join(' and ').replace(/,/g, ' and '));
const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const pack = (module.exports = {
  widgets: null, // { store, skill, setups, tasks }, from ../parts/widgets
  order: 43,
  when: /\b(?:check ?-?lists?|(?:shopping|grocery|packing|to-?do|the|this|my|a|reading|guest|cleaning) list|widgets?|sticky|counter|tracker|habits?|count ?down|action items|agenda|cook|cooking|recipe|bake|on (?:my|the) screen|steps? for|pack for|prepare for|timers?|stop ?watch|pomodoro|flash ?cards|time ?table|score ?board|progress bar|unit converter|clipboard shelf|plan (?:my|a|the|out)|(?:cards?|thing|one) (?:that |which )?you (?:just )?(?:made|created|put))\b/i,
  noScreen: /\b(?:check ?-?list|packing list|shopping list|grocery list|habit tracker|sticky note)\b(?!.*\b(?:this|these|that|those|it|here|page|screen)\b)|\b(?:cook|bake|recipe for)\b(?!.*\b(?:this|these|page|screen)\b)/i,
  section: `# Widgets
Cards of yours that stay on their screen, over any program, quicker than opening an app. For any checklist, steps to follow, sticky note, count or countdown, unless they name a program or file.
widget list TITLE | item | item       new, or more for one of that title; short items in the order they are needed
widget tick TITLE | item              also untick, drop
widget note TITLE | text
widget counter TITLE | name | name    a score or tally; no names for one count
widget habits | name | name
widget countdown TITLE | 2027-06-05
widget timer 8 min | Pasta             also interval 30 sec / 15 sec x 8 | NAME, pomodoro 25 / 5 x 4 | WHAT FOR, stopwatch, clock | PLACE
widget table TITLE | head, head | cell, cell
widget cards TITLE | question = answer     flashcards
widget week TITLE | 9:00: Mon Math, Wed Art
widget progress TITLE | 40%
widget convert | 5 miles | km         also pc (load, memory, battery), month | 2027-06, clips (what they copied)
widget look TITLE | blue, handwritten font, large, dark        only when they ask
widget move TITLE | top right | monitor 2 | bigger      a place, a monitor, a size, or any of these; also for explanation, hologram, task list and your own window
widget show TITLE                      brings back one that was closed
widget close TITLE
For a recipe: a list Ingredients, a list Steps, and a timer only once they reach that step.`,
  ops: {
    widget: {
      quiet: true,
      parse(rest, unescapeText = (s) => s) {
        const [head = '', ...parts] = rest.split('|').map((s) => s.trim());
        const how = (/^\S+/.exec(head)?.[0] || '').toLowerCase(), title = unescapeText(head.slice(how.length).trim().replace(/^["“]|["”]$/g, '')).slice(0, 80);
        if (ONCE[how]) return { how, title, items: [title, ...parts.map((s) => s.trim())].filter(Boolean) };
        if (!HOWS.includes(how) && !more.MORE.includes(how)) throw new Error(`write it like: ${FORMS}, ${Object.values(more.FORMS).join(', ')}`);
        const items = parts.map((s) => unescapeText(s).trim()).filter(Boolean).map((s) => (['list', 'add'].includes(how) ? cap(s) : s));
        if (more.MORE.includes(how)) return more.check({ how, title, items }), { how, title, items };
        if (!title && !['habits', 'note'].includes(how)) throw new Error(`widget ${how} needs a title`);
        if (['add', 'tick', 'untick', 'drop', 'look', 'countdown', 'note', 'move'].includes(how) && !items.length) throw new Error(`widget ${how} TITLE | ...`);
        if (how === 'look' && !lookOf(items)) throw new Error('that look is not one of mine: a colour, a font (round, handwritten, marker, bookish, code, typewriter, poster, easy), small, large, dark, light, see-through');
        if (how === 'timer' && !readSpan(title)) throw new Error('widget timer 8 min | NAME');
        return { how, title, items };
      },
      describe: ({ how, title }) => ({ list: `Making your ${title} list`.replace(/ list list$/i, ' list'), note: 'Writing you a note', timer: 'Setting a timer', close: '' }[how] ?? 'Updating your screen'),
      async run(agent, { how, title, items }, { batch }) {
        if (!pack.widgets) throw new Error('widgets are not there');
        const { store, skill, tasks, sense, placing } = pack.widgets;
        if (more.MORE.includes(how)) return void batch.notes.push(await more.make({ how, title, items }, { store, skill, sense: sense() }));
        if (ONCE[how]) return void (ONCE[how](skill, items), batch.notes.push('It is on their screen.'));
        const named = (kind) => {
          const all = store.items.filter((w) => !kind || w.kind === kind), want = plain(title), short = want.replace(/ (?:check ?)?list$/, '');
          return all.findLast((w) => plain(w.title) === want) || all.findLast((w) => plain(w.title).replace(/ (?:check ?)?list$/, '') === short) || null;
        };
        const must = (kind) => {
          const w = named(kind) || (!kind && ((ids) => ids.length === 1 && store.get(ids[0]))(skill.named(title)));
          if (!w) throw new Error(`there is no ${kind || 'widget'} called ${title}. There are: ${store.items.map((x) => `"${x.title}"`).slice(0, 20).join(', ') || 'none'}`);
          return w;
        };
        const show = (w) => (skill.touch(w.id), store.edit(w.id, { open: true, folded: false }));
        const entries = (w) => items.flatMap((said) => {
          const i = w.data.items.find((x) => plain(x.text) === plain(said)) || w.data.items.find((x) => plain(x.text).includes(plain(said)));
          const nth = !i && places(said, w.data.items.length);
          if (nth) return nth.map((n) => w.data.items[n].id);
          if (!i) throw new Error(`"${said}" is not on ${w.title}. On it: ${w.data.items.map((x) => x.text).slice(0, 30).join(', ')}`);
          return i.id;
        });
        if (['list', 'add', 'note', 'counter', 'habits', 'timer'].includes(how)) refuseSecret(title, items);
        if (how === 'list' || how === 'add') {
          const w = named('list');
          if (w) {
            const n = store.put(w.id, items).length;
            show(w);
            return void batch.notes.push(`"${w.title}" has ${n} more, ${w.data.items.length} in all.`);
          }
          const note = how === 'add' && (named('note') || ((fit) => fit.length === 1 && fit[0])(notesOf(title, store.items)));
          if (note) return show(store.edit(note.id, { data: { text: [note.data.text, ...items].filter(Boolean).join('\n') } })), void batch.notes.push(`The note "${note.title}" has it at its end.`);
          const made = store.add({ kind: 'list', title: cap(title), foreign: true, data: { items } });
          skill.touch(made.id);
          return void batch.notes.push(`"${made.title}" is on their screen with ${items.length} items.`);
        }
        if (how === 'move') return void batch.notes.push(await placing().tell(title, items));
        if (how === 'tick' || how === 'untick' || how === 'drop') {
          const w = must('list'), ids = entries(w);
          how === 'drop' ? store.drop(w.id, ids) : store.tick(w.id, ids, how === 'tick');
          show(w);
          return void batch.notes.push('Done.');
        }
        if (how === 'timer') {
          const { ms } = readSpan(title), name = cap(items[0] || 'Timer').slice(0, 40), list = tasks()?.list;
          if (!list) throw new Error('timers are not there');
          list.add({ title: /timer$/i.test(name) ? name : `${name} timer`, when: { type: 'timer', ms, ends: Date.now() + ms, left: null }, foreign: true });
          return void batch.notes.push('It is running.');
        }
        if (how === 'countdown') {
          const day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(items[0]), got = day ? null : readWhen(items[0], { now: Date.now() });
          const at = day ? new Date(+day[1], day[2] - 1, +day[3]).getTime() : got?.when?.type === 'at' ? got.when.at : 0;
          if (!at || at < Date.now()) throw new Error('widget countdown TITLE | 2027-06-05, a day that is still to come');
          return void skill.do_countdown({ at, whole: !!day, title: cap(title) });
        }
        const existing = named({ note: 'note', counter: 'counter', habits: 'habits' }[how]);
        if (how === 'note') existing ? show(store.edit(existing.id, { data: { text: items.join('\n') } })) : skill.touch(store.add({ kind: 'note', title: title || 'Note', foreign: true, data: { text: items.join('\n') } }).id);
        else if (how === 'counter') existing ? show(existing) : skill.touch(store.add({ kind: 'counter', title: cap(title), data: { rows: (items.length ? items : ['']).map((name) => ({ name: cap(name), n: 0 })) } }).id);
        else if (how === 'habits') skill.do_habits({ rows: items.map(cap) });
        else if (how === 'look') store.edit(must().id, { look: lookOf(items) });
        else if (how === 'show') show(must());
        else store.edit(must().id, { open: false });
        batch.notes.push('Done.');
      },
    },
  },
});
