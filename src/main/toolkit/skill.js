'use strict';
// "Combine these PDFs", "make this photo smaller than 2 MB", "find duplicate files": understood here and done on
// this PC, without the model and without opening a program. ./wishes.js reads the words, ./toolkit.js does the work.
const fs = require('fs');
const path = require('path');
const hands = require('../undo/hands');
const bin = require('../undo/bin');
const { identical } = require('../save-once');
const { choice } = require('../hand/choice');
const { understand, tidy } = require('./wishes');
const errands = require('./errands');
const { size, count } = require('./toolkit');
const { KINDS, kindOfFile } = require('./kinds');
const { LETTER } = require('./letters');

const FRESH_MS = 20 * 60e3; // "it" is what was made for this long
const GIVEN_MS = 4 * 60e3; // what was dropped on him is "these" for this long, or until something was done with it
const GIVEN = 2000; // so many at once
const THAT_MS = 5 * 60e3; // and "undo that" is about it for this long
const HINT = /\b(?:pdfs?|files?|documents?|photos?|pictures?|images?|pics?|scans?|screen ?shots?|jpe?gs?|pngs?|webps?|hei[cf]s?|tiffs?|csvs?|xlsx|excel|spread ?sheets?|zip|unzip|unpack|archive|compress|shrink|merge|combine|rotate|resize|rename|convert|split|smaller|duplicates?|disk|drive|space|storage|biggest|largest|large|big|pages?|these|them|it|full|extras?|copies|doubles|tidy|organi[sz]e|downloads?|folders?|desktop)\b|\.\w{3,4}\b/i;
const EXTRAS = /^(?:yes,? )?(?:delete|remove|bin|trash|throw (?:away|out)|get rid of|clean up)(?: all)?(?: of)? (?:the |those |these |my )?(?:them|extras?|extra (?:copies|files|ones)|duplicates?|duplicate files|copies|doubles)$/i;
const BACK = /^(?:undo|revert|reverse|take back)(?: (?:that|it|this|the last (?:one|thing|step)))?$|^take (?:that|it) back$/i;
// "Open it", "where is it?", said right after something was made.
const THING = '(?:it|that|them|(?:the|that|this)(?: new| finished)? (?:file|files|result|copy|pdfs?|pictures?|photos?|images?|spreadsheet|workbook|excel file|zip|document))';
const OPEN = new RegExp(`^(?:open|show(?: me)?|view|pull up|bring up|let me see|let’?'?s see)(?: up)? ${THING}(?: up)?(?: now| for me)?$`, 'i');
const WHERE = new RegExp(`^(?:(?:show|open|reveal)(?: me)? (?:${THING} in (?:the |its |a |their )?(?:folder|file explorer|explorer)|(?:the|that|its) (?:new )?folder|where (?:it|that|they)(?:’s|'s| is| are| went)?)|where(?:’s|'s| is| are| did you (?:save|put)| did) ${THING}(?: go| saved| now)*)$`, 'i');
const RUNS = /\.(?:exe|msi|msix|bat|cmd|com|ps1|vbs|js|jar|reg|scr|lnk|url)$/i; // is shown and never started like this
const DRAWN = /^(?:toword|straighten|searchable|topics|smaller|convert|resize|tables|text)$/; // needs the hidden page
const LATER = /^(?:(?:ok(?:ay)?|so|oh)[, ]+)*(?:and )?(?:then|next|after that|afterwards)\b/i;
const DOING = { toword: 'Making a Word document', straighten: 'Laying it straight', searchable: 'Reading the scan', merge: 'Putting them together', topdf: 'Making a PDF', split: 'Splitting it', keep: 'Taking the pages out', drop: 'Taking the pages out', turn: 'Turning it', order: 'Putting the pages in order', stamp: 'Writing on the pages', gather: 'Putting them together', topics: 'Making pictures of the pages', smaller: 'Making it smaller', resize: 'Changing the size', convert: 'Converting', text: 'Reading it', folder: 'Making a folder', shift: 'Moving files', months: 'Putting them in folders', double: 'Making a copy', bin: 'To the Recycle Bin', restore: 'Looking in the Recycle Bin', zipto: 'Zipping', arrange: 'Sorting the folder', nosize: 'Looking', where: 'Looking', count: 'Counting', newest: 'Looking', find: 'Looking through your folders', open: 'Looking for the folder', tables: 'Looking for tables', sheet: 'Converting', zip: 'Zipping', unzip: 'Unpacking', twins: 'Comparing your files', room: 'Measuring your files', rename: 'Renaming', tidy: 'Tidying', about: 'Looking at it' };

// Over at once and with nothing to show for it, so that the next wish in the same sentence can follow.
const SHORT = new Set(['bin', 'restore', 'arrange', 'folder', 'shift', 'months', 'double', 'tidy']);

class ToolSkill {
  /** @param deps toolkit, found, talk, agent, files, shell, journal, takeBack() of ../parts/undo.js, changed() the history has something new */
  constructor(deps) {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(deps)); // the journal is only there once all parts are
    Object.assign(this, { order: 14.02, brief: true, spot: true, last: null, extras: null });
  }

  /** What was made a moment ago, for "it" and "them". */
  fresh = () => (this.last && Date.now() - this.last.at < (this.last.given ? GIVEN_MS : FRESH_MS) ? this.last : null);

  match(text, { wasAsked, practice, running, brief } = {}) {
    if (wasAsked || (running && LATER.test(text))) return null; // that is for when the job is done
    const bare = tidy(text), where = WHERE.test(bare);
    if (BACK.test(bare)) return this.back();
    const opened = (where || OPEN.test(bare)) && this.open(where);
    if (opened || !(HINT.test(text) || errands.HINT.test(text))) return opened || null;
    if (this.extras && Date.now() - this.extras.at < FRESH_MS && EXTRAS.test(bare)) return { care: 'certain', run: () => this.clear(text) };
    const last = this.fresh(), wish = understand(text, { made: last ? kindOfFile(last.files[0]) : '', folder: !practice && /^explorer$/i.test(this.found.front()?.exe || '') });
    if (wish && !practice) {
      if (wish.what?.pointed || (wish.what?.dir && !wish.what.name) || wish.what?.both) this.found.ahead();
      if (DRAWN.test(wish.do)) this.toolkit.darkroom.warm?.();
    }
    if (!wish) return this.errand(text, bare, practice, brief);
    return brief && !SHORT.has(wish.do) ? null : { care: 'soon', files: true, run: () => this.run(text, wish) };
  }

  /** The small jobs of every day: a folder, moving, copying, finding. See ./errands.js. */
  errand(text, bare, practice, brief) {
    const folder = /^explorer$/i.test(this.found.front()?.exe || ''), wish = errands.understand(bare, { folder });
    if (!wish || (brief && !SHORT.has(wish.do))) return null;
    if (wish.do === 'zipto' && !(wish.wish = understand(wish.zip, { folder }))) return null;
    if (!practice && (wish.what || [wish.in, wish.to].includes('here'))) this.found.ahead();
    return { care: wish.do === 'bin' ? 'certain' : 'soon', files: true, all: !!wish.fresh, run: () => this.run(text, wish) }; // all: a new folder and what goes into it are one wish
  }

  /**
   * Files that were dropped on the bar: they are "these" now, and he asks what to do with them.
   * @param alone a single picture, which is also what "draw this" is about
   */
  async given(paths, alone = false) {
    const all = (await Promise.all(paths.filter((p) => typeof p === 'string' && path.isAbsolute(p)).slice(0, GIVEN).map(async (file) => ({ file, s: await fs.promises.stat(file).catch(() => null) })))).filter((f) => f.s);
    if (!all.length) return;
    const files = all.map((f) => f.file), kinds = new Set(files.map((f, i) => (all[i].s.isDirectory() ? 'folder' : kindOfFile(f)))), kind = kinds.size === 1 ? [...kinds][0] : '', n = files.length, some = kind && kind !== 'folder' ? KINDS[kind] : null;
    this.last = { files, at: Date.now(), given: true };
    if (alone) return;
    const these = n === 1 ? `this ${some && kind !== 'file' ? some.one : 'file'}` : `these ${some && kind !== 'file' ? some.many : 'files'}`, does = (label, data) => ({ label, send: 'island:submit', data });
    const acts = [
      ...(n > 1 && [...kinds].every((k) => k === 'pdf' || k === 'picture') ? [does('Make one PDF', `Combine ${these} into one PDF`)] : []),
      ...(files.every((f) => LETTER.test(f)) ? [does(n > 1 ? 'To PDFs' : 'To PDF', `Convert ${these} to PDF`)] : []),
      ...(n > 1 && files.every((f) => KINDS.sheet.ext.test(f)) ? [does('Make one Excel file', `Combine ${kind ? these : 'these spreadsheets'} into one Excel file`)] : []),
      ...(kind === 'pdf' && n === 1 ? [does('Sign or change it', 'Work on this PDF')] : []),
      ...(kind === 'pdf' || kind === 'picture' ? [does('Make smaller', `Compress ${these}`)] : []),
      ...(kind === 'pdf' && n === 1 ? [does('Split', 'Split this PDF into single pages')] : kind === 'csv' ? [does('To Excel', `Convert ${these} to Excel`)] : kind === 'zip' ? [does('Unzip', `Unzip ${these}`)] : []),
      ...(kind === 'zip' ? [] : [does('Zip', `Zip ${these}`)]),
    ].slice(0, 3);
    const rows = all.map(({ file, s }) => (s.isDirectory() ? { kind: 'folder', ext: '', name: path.basename(file), about: 'a folder' } : { kind: kindOfFile(file) || 'file', ext: path.extname(file).slice(1, 5).toLowerCase(), name: path.basename(file), about: size(s.size) }));
    this.talk.emit('caption', { kind: 'done', text: `Got ${n === 1 ? 'it' : 'them'}. What shall I do with ${n === 1 ? 'it' : some && kind !== 'file' ? `these ${n} ${some.many}` : `these ${n} files`}?`, voice: '', card: { type: 'files', rows: rows.slice(0, 5), ...(n > 5 ? { more: n - 5 } : {}) }, acts });
  }

  /** A journal of its own, which only begins with the first change. */
  log(text) {
    let job = null;
    const open = () => (job ||= this.journal.begin({ text: text.slice(0, 300), how: 'instant' }));
    return {
      note: (step) => this.journal.step(open(), step), mark: (step, more) => this.journal.mark(open(), step, more),
      over: (said) => {
        if (!job) return null;
        this.journal.patch(job, { end: Date.now(), said, outcome: 'done' });
        this.journal.close(job);
        this.changed();
        return job.steps.some((s) => !s.failed) ? job.id : null;
      },
    };
  }

  /**
   * @param options what the question is about, piece by piece, see ../hand/choice.js. "Only the pictures" is then a yes to these.
   * @param where what he says to "what would go where"
   * @returns false, true, or with options those that the yes is for
   */
  async ask(question, { always = false, options = null, where = null } = {}) {
    if (!always && this.agent.settings.get('approval') === 'never') return options || true;
    if (!this.agent.running) this.agent.halted = false; // an earlier stop is over
    if (!options) return (await this.agent.askApproval(question)).yes;
    let some = options;
    const read = choice({ question, options, many: true, verbs: 'move|tidy|sort|do' }).read;
    const each = (text) => {
      const r = read(text);
      if (r?.show && where) return this.talk.emit('caption', { kind: 'ask', text: `${where()} Shall I?` }), true;
      if (!r?.pick || !['only', 'not', 'named'].includes(r.how)) return false; // a plain yes or no goes the usual way
      some = r.pick;
      this.agent.answer(true);
      return true;
    };
    return (await this.agent.askApproval(question, { each })).yes && some;
  }

  /** Does something that may take a while: it can be stopped, says how far it is, and tells what came of it even when they have gone on talking. */
  async work(text, doing, fn) {
    const { talk, agent } = this, { epoch, request } = talk, ctl = new AbortController(), mine = () => talk.request === request && !agent.running;
    const watch = setInterval(() => talk.epoch !== epoch && ctl.abort(), 100), log = this.log(text);
    let shown = '';
    const say = (more = '') => {
      const now = [doing, more].filter(Boolean).join(': ');
      if (now !== shown && mine() && !ctl.signal.aborted) talk.setState('acting', (shown = now));
    };
    say();
    let got;
    try {
      const ask = async (q, how) => {
        const yes = await this.ask(q, how);
        if (yes) (shown = ''), say();
        return yes;
      };
      got = await fn({ signal: ctl.signal, say, log, ask, check: agent.settings.get('approval') === 'always' ? (names) => ask(`${doing}: ${names}? The original stays.`) : null });
      if (!got) got = { answer: 'Okay, I left it.' };
    } catch (e) {
      if (e.code === 'aborted' || talk.epoch !== epoch) got = true;
      else if (e.pass) got = null;
      else {
        if (!e.said) console.error('File tools:', e);
        const why = e.message.replace(/[.]?$/, '.');
        got = { answer: e.said ? `${why[0].toUpperCase()}${why.slice(1)}` : 'Something went wrong with that file, and nothing was changed.', mood: 'sad' };
      }
    } finally {
      clearInterval(watch);
      const id = log.over(got?.answer || '');
      if (id && got?.answer) got.acts = [...(got.acts || []), { label: 'Undo', send: 'island:undo', data: id }].slice(0, 4);
    }
    if (talk.epoch !== epoch) return true;
    if (got?.answer && talk.request !== request) {
      talk.say(text, got, { aside: agent.running }); // they have asked for something else meanwhile, and still want to know
      return true;
    }
    return got;
  }

  run(text, wish) {
    return this.work(text, wish.how === 'copy' ? 'Copying files' : DOING[wish.do], async (job) => {
      const got = await (this.errands?.can(wish) ? this.errands : this.toolkit)[this.errands?.can(wish) ? 'run' : 'do'](wish, job).catch((e) => {
        // What was only guessed to be about files, or has a name that is no file's, is for the model after all.
        if (e.said && ((wish.what?.loose && (e.unfit || /select|can’t tell which/i.test(e.message))) || e.missing)) e.pass = true;
        throw e;
      }).finally(() => (this.found.early = null)); // the next wish may be about something else
      return got && this.told(got);
    });
  }

  told({ said, voice, files, card, known, show, twins, reused }) {
    if (files.length) this.last = { files, show, request: this.talk.request, at: Date.now(), reused: reused?.length === files.length };
    this.extras = twins?.length ? { files: twins, at: Date.now(), reviewed: this.toolkit.review?.current?.()?.review } : null;
    const one = files[0], dir = show || one;
    const acts = [
      ...(one && files.length === 1 ? [{ label: 'Open', send: 'island:open', data: one }] : files.length && show ? [{ label: 'Open folder', send: 'island:open', data: show }] : []),
      ...(twins?.length ? [{ label: 'Delete the extras', send: 'island:submit', data: 'Delete the extra copies' }] : []),
      ...(dir ? [{ label: 'Show in folder', send: 'island:show', data: show && files.length ? one : dir }] : []),
    ];
    return { answer: said, voice, ...(card?.rows.length ? { card } : {}), known, acts };
  }

  /** "Open it", when the last thing they asked for was a file. What can run is only shown. */
  open(folder) {
    const { last, talk } = this;
    if (!last || last.given || !(talk.request - last.request <= 1) || this.agent.running) return null;
    const { files, show } = last, one = files[0], bare = files.length > 1 && show, reveal = !bare && (folder || RUNS.test(one) || files.length > 1);
    return { care: 'certain', run: async () => {
      if (!(await fs.promises.stat(bare || one).catch(() => null))) return { answer: `“${path.basename(bare || one)}” isn’t there any more.`, mood: 'sad' };
      if (reveal) this.shell.showItemInFolder(one);
      else await this.files.open(bare || one);
      last.request = talk.request;
      return { answer: reveal ? `${files.length > 1 ? 'They’re' : 'It’s'} in ${path.basename(path.dirname(one))}.` : `“${path.basename(bare || one)}” is open.`, voice: reveal ? undefined : 'Here you go.' };
    } };
  }

  /** "Undo that", right after something of this kind: ../parts/undo.js takes it for the program in front. */
  back() {
    if (this.last?.reused && this.talk.request - this.last.request <= 1 && !this.agent.running) {
      return { care: 'certain', run: async () => ({ answer: 'That file was already there. I didn’t make a new copy to undo.' }) };
    }
    const [job] = this.journal.jobs;
    if (!this.last || this.last.given || this.agent.running || Date.now() - this.last.at > THAT_MS || !job || job.undone || job.how !== 'instant' || !job.steps.some((s) => ['made', 'folder', 'move'].includes(s.op) && this.last.files.some((f) => s.to === f || f.startsWith(s.to + path.sep)))) return null;
    return { care: 'certain', run: async () => {
      this.talk.setState('acting', 'Taking it back');
      const answer = await this.takeBack();
      this.last = null;
      return { answer };
    } };
  }

  /** The copies go to the Recycle Bin, after a yes, and one of each stays. */
  clear(text) {
    const { files: extras, at, reviewed } = this.extras;
    return this.work(text, 'To the Recycle Bin', async (job) => {
      const { signal, say, log } = job;
      const select = () => this.toolkit.choose(job, extras, ({ file, keep, size: bytes }) => ({
        title: `Recycle ${this.toolkit.where.short(file)}`,
        detail: `${size(bytes)} · Keep ${this.toolkit.where.short(keep)}`,
      }));
      // A reviewed search can finish with a separate "Delete the extras" button.
      const files = reviewed ? await this.toolkit.review.run({ review: true }, select) : await select();
      const all = `${count(files.length, 'extra copy', 'extra copies')}`;
      // Always asked: it is about many files that nobody has looked at one by one.
      if (!this.agent.running) this.agent.halted = false;
      if (!(await this.agent.askApproval(`Put the ${all} in the Recycle Bin? One of each stays.`)).yes) return { answer: 'Okay, they all stay.' };
      let done = 0, room = 0;
      for (const { file, keep, size: was } of files) {
        if (signal.aborted) break;
        // Only what is still the same, with the other one still there.
        const [a, b] = await Promise.all([hands.stamp(file), hands.stamp(keep)]);
        if (![a, b].every((s) => s && s.size === was && s.time < at)) continue;
        if (!(await identical(file, keep, was))) continue;
        if (signal.aborted) break;
        const step = log.note({ op: 'bin', from: file, time: Date.now() });
        try {
          log.mark(step, { at: await bin.put(file) });
          done++;
          room += was;
          say(`${done} of ${files.length}`);
        } catch {
          log.mark(step, { failed: true });
        }
      }
      this.extras = null;
      return { answer: `${count(done, 'copy', 'copies')} ${done === 1 ? 'is' : 'are'} in the Recycle Bin, ${size(room)} in all.${done < files.length ? ` ${files.length - done} stayed, as they have changed or could not be moved.` : ''} Emptying the bin frees the room.`, voice: `Done, ${count(done, 'copy', 'copies')} ${done === 1 ? 'is' : 'are'} in the Recycle Bin.` };
    });
  }
}

module.exports = { ToolSkill };
