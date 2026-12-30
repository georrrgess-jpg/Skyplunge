'use strict';
// Does what was understood (./words.js) or written by the model (../packs/projects.js) in one of the user's projects. The
// pieces are beside this file; here they are put together, with the one question before anything is changed or started.
const { late } = require('../late');
const fs = require('fs');
const path = require('path');
const { list: filesOf, place, open, bytes, said } = require('./files');
const { digest, commands: commandsOf } = require('./read');
const { find, piece, around } = require('./search');
const { explain } = require('./trace');
const { hide } = require('./hidden');
const patch = late(() => require('./patch'));
const conflict = require('./conflict');
const talk = require('./talk');
const { hunt } = require('./hunt');
const right = require('./right');
const precise = require('./precise');
const { Deeds, list, many, number, upper } = late(() => require('./deeds'));

const LONG = new Set(['fix', 'why', 'run', 'settle', 'hunt', 'push', 'pull']); // these take a while, so they go on beside everything else
const RUNS = { test: 'tests', build: 'build', lint: 'linter' };
const SHOWN = 6000; // letters of a change that are shown

class Engineer {
  /**
   * @param o { git, commands, which, store: { get(dir), ok(dir, cmd), allow(dir, cmd), used(dir) }, start: of ../craft/run.js, now }
   * What is done gets `how`: { dir, name, ask(question, { always }), think(messages, { first, stuck }), step(text), show(markdown), signal, book }
   */
  constructor({ git, commands, which, store, start, now = Date.now }) {
    Object.assign(this, { git, commands, which, store, start, now, deeds: new Deeds({ git, now }) });
  }

  long(wish) { return LONG.has(wish.do) || (wish.do === 'commit' && !wish.message) || (wish.do === 'error' && wish.deep); }

  files(dir) { return filesOf(dir, this.git); }

  /** @returns { said, detail, known, undo … } or null after a no */
  async run(wish, how) {
    const { dir } = how, { deeds } = this;
    if (dir && (!/^(?:where|look|read)$/.test(wish.do) || !this.store.get(dir))) this.store.used(dir);
    switch (wish.do) {
      case 'status': return deeds.status(dir);
      case 'branch': { const { branch, doing } = await deeds.state(dir); return { said: branch ? `You’re on ${branch}${doing ? `, in the middle of a ${doing}` : ''}.` : 'You’re not on any branch right now, but on a single commit. Make a branch before you commit anything.' }; }
      case 'branches': return deeds.branches(dir);
      case 'today': return deeds.today(dir, wish);
      case 'log': return deeds.log(dir, { ...wish, file: wish.file ? (await place(dir, wish.file, { files: await this.files(dir) }).catch(() => ({ name: wish.file }))).name : '' });
      case 'diff': return this.diff(dir, wish);
      case 'commit': return this.commit(wish, how);
      case 'undoCommit': return deeds.undoCommit(dir, { ...how, n: wish.n || 1 });
      case 'reword': return deeds.reword(dir, wish.message, how);
      case 'moveCommit': return deeds.moveCommit(dir, wish.to, how);
      case 'create': return deeds.create(dir, wish.name, wish);
      case 'switch': return deeds.switch(dir, wish.name, how);
      case 'deleteBranch': return deeds.deleteBranch(dir, wish.name, how);
      case 'merge': return this.merge(wish, how);
      case 'rebase': return deeds.rebase(dir, wish.name, how);
      case 'stash': return deeds.stash(dir);
      case 'unstash': return deeds.unstash(dir);
      case 'unstage': return deeds.unstage(dir, wish.file ? [await this.inGit(dir, wish.file, 'staged')] : []);
      case 'restore': return deeds.restore(dir, wish.file, how);
      case 'discard': return deeds.discard(dir, { ...how, files: wish.file ? [await this.inGit(dir, wish.file, 'open')] : [] });
      case 'goBack': return deeds.goBack(dir, wish.to, how);
      case 'push': return deeds.push(dir, { ...how, force: wish.force });
      case 'pull': return deeds.pull(dir, how);
      case 'tag': return deeds.tag(dir, wish.name, { ...how, drop: wish.drop });
      case 'lost': return deeds.lost(dir, { ...how, branch: wish.branch });
      case 'begin': return deeds.begin(dir, how);
      case 'stop': return deeds.stop(dir, how);
      case 'finish': return deeds.finish(dir, how);
      case 'conflicts': return this.conflicts(how);
      case 'take': return this.take(wish, how);
      case 'settle': return this.settle(wish, how);
      case 'hunt': return this.hunt(wish, how);
      case 'look': return this.look(how);
      case 'where': return this.where(wish, how);
      case 'read': return this.read(wish, how);
      case 'check': return this.check(wish, how);
      case 'patch': return this.patch(wish.text, how, wish);
      case 'run': return this.test(wish, how);
      case 'why': return this.why(wish, how);
      case 'error': return this.error(wish, how);
      case 'fix': return this.fix(wish, how);
      default: throw said(`I don’t know how to ${wish.do}`);
    }
  }

  // --- looking ------------------------------------------------------------------------------------------------------
  async look({ dir }) {
    const d = await digest(dir, await this.files(dir), this.git), runs = Object.values(d.commands);
    const how = (n) => runs.find((c) => c.name === n)?.what;
    return { said: `${d.name} is ${d.languages.length ? `mostly ${list(d.languages.slice(0, 2))}` : 'a project'}, ${d.files} files${d.begins.length ? `, and begins in ${d.begins[0]}` : ''}.${how('start') ? ` You start it with “${how('start')}”${how('test') ? ` and test it with “${how('test')}”` : ''}.` : how('test') ? ` You test it with “${how('test')}”.` : ''}`, detail: `${d.says ? `${d.says}\n\n` : ''}\`\`\`\n${d.digest}\n\`\`\``, known: d.digest };
  }

  async where({ what, used }, { dir, signal }) {
    const hits = await find(dir, await this.files(dir), what, { signal, most: used ? 14 : 8 });
    if (!hits.length) return { said: `I find nothing about ${what} in ${path.basename(dir)}.`, known: 'nothing found', missing: true };
    const first = used ? hits.filter((h) => !h.name) : hits, top = (first.length ? first : hits)[0], places = [...new Set(hits.map((h) => h.file))];
    const rows = hits.map((h) => `- **${h.file}:${h.line}** \`${h.text.replace(/`/g, '’').slice(0, 110)}\``).join('\n');
    return { said: used ? `It’s used in ${many(new Set(first.map((h) => h.file)).size || 1, 'file')}, first in ${top.file}, line ${top.line}.` : `In ${top.file}, line ${top.line}${top.name ? `: ${top.name}` : ''}.${places.length > 1 ? ` There’s more in ${list(places.slice(1, 3).map((f) => path.posix.basename(f)))}.` : ''}`, detail: rows, known: hits.map((h) => `${h.file}:${h.line} ${h.text}`).join('\n'), hits };
  }

  async read({ file, from = 0, to = 0 }, { dir }) {
    const at = await place(dir, file, { files: await this.files(dir) }), { text } = await open(at.file), last = text.split('\n').length, a = from || 1, b = Math.min(last, to || (from ? from + 60 : 160));
    if (a > last) throw said(`${at.name} has only ${last} lines`);
    return { said: `${at.name}, lines ${a} to ${b}.`, known: `${at.name} (${last} lines)\n${piece(text, a, Math.min(b, a + 400))}`.slice(0, 16000) };
  }

  /** Whether a file is right, or what a cron line or a pattern means. */
  async check({ cron = '', regex = '', file = '', kind = '' }, { dir }) {
    if (cron) return right.cron(cron, new Date(this.now()));
    if (regex) return right.regex(regex);
    const files = await this.files(dir), names = kind ? right.meant(kind, files) : [(await place(dir, file, { files })).name];
    if (!names.length) throw said(`I find no ${kind} in ${path.basename(dir)}`);
    const all = [], known = [];
    for (const name of names.slice(0, 12)) {
      const { text } = await open((await place(dir, name)).file), wrong = right.faults(dir, name, text, files), broken = wrong.length ? '' : await patch.syntax(name, text, await this.looks());
      all.push(...(broken ? [broken] : wrong).map((s) => ({ name, s })));
      if (precise.kindOf(name) === '' && !/\.(?:py|jsx|mjs)$/.test(name)) known.push(`${name}: a kind of file that can’t be checked here`);
    }
    const what = names.length === 1 ? path.posix.basename(names[0]) : `${number(names.length)} files`, hints = all.filter((x) => right.advice(x.s)), bad = all.filter((x) => !hints.includes(x)), n = bad.length, first = bad[0] || hints[0], line = first && hide(first.s).replace(/^line (\d+): /, 'in line $1, ').replace(/\bBetter: /, '').replace(/[.\s]*$/, '.');
    if (!n && known.length) return { said: `I can’t check files like ${what}.`, known: known.join('\n') };
    return { said: n ? `${upper(many(n, 'thing'))} in ${what}${n === 1 ? '' : ', the first'}: ${line}` : `I find nothing wrong in ${what}.${first ? ` One tip, ${line}` : ''}`, detail: all.length > 1 ? all.slice(0, 30).map((x) => `- ${names.length > 1 ? `${x.name}, ` : ''}${hide(x.s)}`).join('\n') : '', known: all.length ? all.map((x) => `${x.name}, ${hide(x.s)}`).join('\n') : `${names.join(', ')}: nothing wrong found` };
  }

  async diff(dir, { file = '' }) {
    const at = file ? [(await place(dir, file, { files: await this.files(dir) })).name] : [], text = await this.deeds.trimmed(dir, ['HEAD'], at, 7000), { fresh } = await this.deeds.state(dir);
    return { said: text || fresh.length ? 'Here’s what has changed since the last commit.' : 'Nothing has changed since the last commit.', detail: text && `\`\`\`diff\n${text}\n\`\`\``, known: `${text || 'no changes in files that git knows'}${fresh.length ? `\nnew files: ${fresh.slice(0, 30).join(', ')}` : ''}` };
  }

  /** The file that is meant among those that git sees as open or staged. */
  async inGit(dir, name, kind) {
    const s = await this.deeds.state(dir), low = name.toLowerCase().replace(/\\/g, '/'), hits = s[kind].filter((f) => f.toLowerCase() === low || f.toLowerCase().endsWith(`/${low}`));
    if (hits.length > 1) throw said(`several files are called ${name}: ${list(hits)}`);
    if (!hits.length) throw said(kind === 'staged' ? `${name} isn’t marked for the next commit` : `${name} has no open changes`);
    return hits[0];
  }

  // --- running ------------------------------------------------------------------------------------------------------
  /** Asks once for each command as it is written now; another text under the same name is asked for anew. */
  async allowed(dir, cmd, { ask, more = '' }) {
    if (!more && this.store.ok(dir, cmd)) return ask(`Run “${cmd.what}” in ${path.basename(dir)}?`, { small: true });
    if (!(await ask(`Run “${cmd.what}” in ${dir}?${cmd.does ? ` It starts: ${hide(cmd.does).slice(0, 160)}${hide(cmd.does).length > 160 ? ' … and more that is too long to show; look at it first if the project isn’t yours' : ''}.` : ''}${more} ${this.store.ok(dir, cmd) ? '' : 'I’ll remember that for this project.'}`.trim()))) return false;
    this.store.allow(dir, cmd);
    return true;
  }

  async command(dir, name, files) {
    const all = commandsOf(dir, files), cmd = all[name] || (name === 'test' && Object.values(all).find((c) => /^test/.test(c.name)));
    if (name === 'start' || /^(?:start|dev|serve|watch)$/.test(name)) throw said(`that one runs until it’s stopped, so start it in your terminal${cmd ? ` with “${cmd.what}”` : ''}`);
    if (!cmd) throw said(name === 'test' ? 'I find no tests in this project' : `this project has no command called ${name}${Object.keys(all).length ? `; it has ${list(Object.keys(all), 5)}` : ''}`);
    return cmd;
  }

  async test({ name = 'test', only = '' }, how) {
    const { dir, step = () => {}, signal } = how, files = await this.files(dir), cmd = await this.command(dir, name, files);
    if (only) only = (await place(dir, only, { files })).name;
    if (!(await this.allowed(dir, cmd, how))) return null;
    step(`Running ${RUNS[cmd.name] ? `the ${RUNS[cmd.name]}` : cmd.what}`);
    const r = await this.commands.run(dir, cmd, { signal, files, only });
    return this.told(r, cmd);
  }

  told(r, cmd) {
    const what = RUNS[cmd.name] ? `The ${RUNS[cmd.name]}` : cmd.what, more = cmd.name === 'test', { passed, failed } = r.counts || {};
    if (r.ok) return { said: more ? `All tests pass${passed ? `, ${passed} of them` : ''}.` : `${what} went through.`, known: `${cmd.what}: passed${passed ? `, ${passed}` : ''}`, ok: true };
    const n = failed || r.tests.length, where = r.own ? ` ${more && r.test?.file === r.own.file ? 'See' : 'It comes from'} ${r.own.file}, line ${r.own.line}.` : '';
    const line = r.late ? `${what} ${r.message}.` : `${more ? `${n ? upper(many(n, 'test')) : 'The tests'} ${n === 1 ? 'fails' : 'fail'}${r.tests[0] ? `: “${r.tests[0].slice(0, 80)}”` : ''}.` : `${what} failed.`}${r.message ? ` It says: ${r.message.replace(/\.$/, '').slice(0, 140)}.` : ''}`;
    return { said: r.known ? `${more ? 'The tests didn’t get through.' : `${what} failed.`} ${r.known.say}` : `${line}${where}${more || r.own ? ' Shall I find out why?' : ''}`, offer: r.known ? '' : 'why', detail: `${r.tests.length > 1 ? `${r.tests.slice(0, 12).map((t) => `- ${t}`).join('\n')}\n\n` : ''}\`\`\`\n${hide(require('./trace').gist(r.text, 1600))}\n\`\`\``, known: `${cmd.what}: failed${n ? `, ${n}` : ''}\n${hide(require('./trace').gist(r.text, 1500))}`, result: r, ok: false };
  }

  // --- changing -----------------------------------------------------------------------------------------------------
  async looks() { return { node: await this.commands.has('node'), python: await this.commands.has('python'), start: this.start }; }

  /** Shows a change, asks, and writes it. @returns the names of the files, or null after a no */
  async apply(p, tell, { dir, ask, show = () => {}, book }) {
    show(`${p.parts.length === 1 ? 'The change' : `The changes in ${number(p.parts.length)} files`} I’d make:\n\n\`\`\`diff\n${p.diff.length > SHOWN ? `${p.diff.slice(0, SHOWN)}\n… and more` : p.diff}\n\`\`\``);
    const what = tell ? ` ${tell.replace(/[.\s]*$/, '.')}` : '';
    if (!(await ask(`Change ${list(p.asks, 5)} in ${path.basename(dir)}?${what}${p.careful?.length ? ` ${p.careful.slice(0, 2).join(' ')}` : ''}${book?.keeps === false ? ' I couldn’t undo it later, as I’m set to keep nothing.' : ''}`))) return null;
    return patch.write(p, { dir, book });
  }

  /** A change that is written out already, by the model at the screen. */
  async patch(text, how) {
    const { dir } = how, p = await patch.plan(text, { dir, files: await this.files(dir), look: await this.looks() }), done = await this.apply(p, '', how);
    return done && { said: `Changed ${list(done.map((f) => path.posix.basename(f)))}.`, known: `written: ${p.asks.join(', ')}`, changed: done };
  }

  /** What is known of the project at the head of a question to the model: little, as the code itself says most. */
  async about(dir, files, whole = false) {
    if (whole) return `The project:\n${(await digest(dir, files, this.git)).digest}`;
    const cmds = commandsOf(dir, files);
    return `The project ${path.basename(dir)} has ${files.length} files.${cmds.test ? ` Tests: ${cmds.test.what}.` : ''}`;
  }

  async fix({ wish, file = '' }, how) {
    const { dir, think, step = () => {}, signal } = how, files = await this.files(dir), seen = new talk.Seen(dir, files);
    step('Looking for the place');
    const named = [...new Set([...wish.matchAll(/(?<![\w./\\-])[\w./\\-]{0,200}[\w-]{1,80}\.\w{1,6}\b/g)].map((m) => m[0]).concat(file || []))];
    for (const f of named.slice(0, 3)) await seen.add(f).catch(() => {});
    const hits = await find(dir, files, wish, { most: 5, signal });
    for (const h of hits.slice(0, seen.all.size ? 2 : 3)) await seen.near(h.file, h.line).catch(() => {});
    const r = await talk.change({ dir, files, wish, about: await this.about(dir, files, true), news: hits.length ? `Places that may matter:\n${hits.map((h) => `${h.file}:${h.line} ${h.text}`).join('\n')}` : '', seen, think, look: await this.looks(), step, signal });
    if (r.cannot) return { said: upper(r.cannot.replace(/[.\s]*$/, '.')), cannot: true };
    if (!r.plan) return { said: r.tell };
    const done = await this.apply(r.plan, r.tell, how);
    if (!done) return null;
    return this.proven({ done, tell: r.tell }, how, { files, seen, wish });
  }

  /** After a change the tests are run, if that was allowed before; what broke is put right once. */
  async proven({ done, tell }, how, { files, seen, wish, cmd = null, again = 1, run = false }) {
    const { dir, step = () => {}, signal, think } = how, did = `${tell ? tell.replace(/[.\s]*$/, '.') : `Changed ${list(done.map((f) => path.posix.basename(f)))}.`}`, detail = done.map((f) => `- ${f}`).join('\n');
    cmd ||= commandsOf(dir, files).test;
    if (!cmd || !(run || this.store.ok(dir, cmd))) return { said: `${did} It’s in ${list(done.map((f) => path.posix.basename(f)))}.${cmd ? ' I haven’t run the tests.' : ''}`, detail, changed: done };
    step('Running the tests');
    const r = await this.commands.run(dir, cmd, { signal, files });
    if (r.ok) return { said: `${did} All tests pass${r.counts.passed ? `, ${r.counts.passed} of them` : ''}.`, detail, changed: done, ok: true };
    if (!again) return { said: `${did} But ${r.tests.length ? `${many(r.tests.length, 'test')} still ${r.tests.length === 1 ? 'fails' : 'fail'}` : 'the tests still fail'}: ${(r.tests[0] || r.message).slice(0, 100)}. Say “undo that” to take it back.`, detail: this.told(r, cmd).detail, changed: done, ok: false };
    await seen.again();
    const next = await talk.change({ dir, files, wish, about: await this.about(dir, files), news: `You changed ${done.join(', ')}. The tests still fail.\n${await talk.trouble(r, seen, { files })}`, seen, think, look: await this.looks(), step, signal });
    if (!next.plan) return { said: `${did} But the tests still fail${next.tell || next.cannot ? `: ${(next.tell || next.cannot).replace(/[.\s]*$/, '')}` : ''}.`, detail: this.told(r, cmd).detail, changed: done, ok: false };
    const more = await this.apply(next.plan, next.tell, how);
    if (!more) return { said: `${did} The tests still fail, and the second change you didn’t want.`, changed: done, ok: false };
    return this.proven({ done: [...new Set([...done, ...more])], tell: next.tell || tell }, how, { files, seen, wish, cmd, again: again - 1, run });
  }

  /** Runs the tests, finds the cause of what fails, and offers the change that mends it. */
  async why({ name = 'test' }, how) {
    const { dir, think, step = () => {}, signal } = how, files = await this.files(dir), cmd = await this.command(dir, name, files);
    if (!(await this.allowed(dir, cmd, how))) return null;
    step('Running the tests');
    const r = await this.commands.run(dir, cmd, { signal, files });
    if (r.ok) return { said: 'They all pass right now, so nothing has to be put right.', ok: true };
    if (r.known) return this.told(r, cmd);
    return this.mend(r, `Find out why ${cmd.what} fails${r.tests.length ? ` (${r.tests.slice(0, 4).join('; ')})` : ''}, and mend the cause.`, how, { files, cmd, run: true });
  }

  async mend(r, wish, how, { files, cmd = null, run = false }) {
    const { dir, think, step = () => {}, signal } = how, seen = new talk.Seen(dir, files);
    step('Finding the cause');
    const news = await talk.trouble(r, seen, { files }), got = await talk.change({ dir, files, wish, about: await this.about(dir, files), news, seen, think, look: await this.looks(), step, signal });
    if (!got.plan) return { said: upper((got.tell || got.cannot).replace(/[.\s]*$/, '.')), known: got.tell };
    const done = await this.apply(got.plan, got.tell, how);
    if (!done) return { said: `Okay, I changed nothing. The cause: ${(got.tell || 'see the change above').replace(/[.\s]*$/, '.')}` };
    return this.proven({ done, tell: got.tell }, how, { files, seen, wish, cmd, run });
  }

  /** An error that stands in their terminal, or that the model hands on. */
  async error({ text, fix = false }, how) {
    const { dir } = how, files = await this.files(dir), e = explain(text, { files, dir });
    if (e.known) return { said: e.known.say, known: e.known.say };
    if (!e.message && !e.own) return { said: '', missing: true };
    if (!e.own) return { said: `It says: ${hide(e.message).replace(/\.$/, '')}. None of the lines it names is in ${path.basename(dir)}.`, known: hide(e.message), missing: true };
    if (!how.think) { const { text: t } = await open((await place(dir, e.own.file)).file), { from, to } = around(t, e.own.line, 30); return { said: `${hide(e.message).slice(0, 160)}. It comes from ${e.own.file}, line ${e.own.line}.`, known: `${hide(e.message)}\n${e.own.file}\n${piece(t, from, to, e.own.line)}` }; }
    return this.mend(e, `${fix ? 'Mend the cause of' : 'Explain in one sentence, and mend if it is a fault in the code,'} this error.`, how, { files });
  }

  // --- git, where it takes more than git ------------------------------------------------------------------------------
  async commit({ message = '', files: only = [] }, how) {
    const { dir, think, step = () => {}, signal } = how, ready = await this.deeds.ready(dir, { only }), s = ready.state;
    if (!message) {
      step('Finding words for it');
      const diff = s.empty ? '' : await this.deeds.trimmed(dir, ready.staged ? ['--cached'] : ['HEAD'], ready.files), fresh = ready.files.filter((f) => s.fresh.includes(f)), one = ready.files.length === 1 ? path.posix.basename(ready.files[0]) : '';
      const plainly = s.empty ? 'First version' : fresh.length === ready.files.length && fresh.length < 3 ? `Add ${list(fresh.map((f) => path.posix.basename(f)))}` : '';
      if (plainly && !diff.trim() && !think) message = plainly;
      else if (s.empty) message = plainly;
      else {
        let bits = '';
        for (const f of fresh.slice(0, 3)) bits += `\n# ${f} (new)\n${await place(dir, f).then((at) => open(at.file)).then((o) => hide(o.text).slice(0, 700), () => '')}`;
        message = think ? talk.cleaned(await think(talk.message(diff + bits, { earlier: await this.deeds.commits(dir, ['-5']), fresh }), { first: true, stuck: 0 })) : '';
        message ||= plainly || `Change ${one || `${number(ready.files.length)} files`}`;
      }
    }
    return this.deeds.commit(dir, message, { ...how, ready, signal });
  }

  async merge({ name, into }, how) {
    const { branch } = await this.deeds.state(how.dir);
    if (!into || into.toLowerCase() === branch.toLowerCase()) return this.deeds.merge(how.dir, name, how);
    const went = await this.deeds.switch(how.dir, into, how);
    if (!went) return null;
    const got = await this.deeds.merge(how.dir, name, how);
    return got && { ...got, said: `${got.said} You’re on ${into} now.` };
  }

  async conflicts({ dir }) {
    const { state: s, files, names } = await this.deeds.clashes(dir);
    if (!s.clash.length) return { said: s.doing ? `No conflict is left. Say “finish the ${s.doing}”.` : 'There’s no conflict there.' };
    const f = files.find((x) => x.n), h = f && conflict.hunks(f.doc)[0], all = files.reduce((n, x) => n + x.n, 0), bare = files.filter((x) => !x.n);
    return { said: `${upper(names.ours)} and ${names.theirs} changed the same lines, in ${many(all, 'place')} of ${list(files.map((x) => path.posix.basename(x.file)))}.${h ? ` In ${path.posix.basename(f.file)}, ${conflict.tell(h, names)}.` : ''}${bare.length ? ` ${path.posix.basename(bare[0].file)} was changed on one side and deleted on the other.` : ''} Say “solve the conflicts” and I’ll go through them with you.`, detail: files.filter((x) => x.n).map((x) => `**${x.file}**\n${conflict.hunks(x.doc).slice(0, 8).map((k) => `- line ${k.line}: ${conflict.tell(k, names)}`).join('\n')}`).join('\n\n'), known: files.filter((x) => x.n).map((x) => conflict.brief(x.file, x.doc, names)).join('\n\n').slice(0, 9000) };
  }

  /** What stood there before both sides changed it, taken from git, so that a change of only one side is seen as that. */
  async before(dir, file, doc) {
    const top = await fs.promises.mkdtemp(path.join(require('os').tmpdir(), 'bob-merge-')), at = (n) => path.join(top, `${n}`);
    try {
      for (const n of [1, 2, 3]) await fs.promises.writeFile(at(n), (await this.git.read(dir, ['show', '--no-textconv', '--no-ext-diff', `:${n}:${file}`], { whole: true })).out.replace(/\r\n/g, '\n'));
      const { out } = await this.git.read(dir, ['merge-file', '-p', '--diff3', at(2), at(1), at(3)], { whole: true, fine: [...Array(128).keys()] }), other = conflict.hunks(conflict.read(out));
      const mine = conflict.hunks(doc);
      if (other.length === mine.length) mine.forEach((h, i) => { if (!h.base && h.ours.join('\n') === other[i].ours.join('\n') && h.theirs.join('\n') === other[i].theirs.join('\n')) h.before = other[i].base; });
    } catch {} finally { await fs.promises.rm(top, { recursive: true, force: true }).catch(() => {}); }
  }

  /** One version of a file for all its places. */
  async take({ side, file }, how) {
    const { dir, ask } = how, { files, names } = await this.deeds.clashes(dir), low = file.toLowerCase(), f = files.find((x) => x.file.toLowerCase() === low || x.file.toLowerCase().endsWith(`/${low}`));
    if (!f?.n) throw said(`there is no conflict in ${file}`);
    if (!(await ask(`Take ${names[side]} for ${f.n === 1 ? 'the one place' : `all ${number(f.n)} places`} in ${path.posix.basename(f.file)}? What ${names[side === 'ours' ? 'theirs' : 'ours']} has there goes.`))) return null;
    return this.put([{ f, choices: Array(f.n).fill(side) }], how, names);
  }

  /** Goes through the conflicts: the plain ones by themselves, the others as the model proposes, each with a question. */
  async settle({ wish = '' }, how) {
    const { dir, ask, think, step = () => {}, show = () => {} } = how, { state: s, files, names } = await this.deeds.clashes(dir), todo = files.filter((f) => f.n);
    if (!s.clash.length) return { said: s.doing ? `No conflict is left. Say “finish the ${s.doing}”.` : 'There’s no conflict there.' };
    if (!todo.length) return { said: `${list(s.clash.map((f) => path.posix.basename(f)))} was changed on one side and deleted on the other. Keep it or delete it, that’s your choice.` };
    step('Reading the conflicts');
    const jobs = [];
    for (const f of todo) { await this.before(dir, f.file, f.doc); jobs.push({ f, choices: conflict.hunks(f.doc).map((h) => conflict.plain(h) || null) }); }
    const open_ = jobs.filter((j) => j.choices.includes(null)), alone = jobs.reduce((n, j) => n + j.choices.filter(Boolean).length, 0);
    let skipped = 0;
    for (const j of open_) {
      const hs = conflict.hunks(j.f.doc), name = path.posix.basename(j.f.file);
      step(`Weighing ${name}`);
      const got = conflict.answers(await think(talk.settle(conflict.brief(j.f.file, j.f.doc, names), wish), { first: true, stuck: 0 }), hs.length);
      for (const [i, h] of hs.entries()) {
        if (j.choices[i]) continue;
        const a = got[i];
        if (!a || (a.how.text !== undefined && /^(?:<{7}|={7}$|>{7})/m.test(a.how.text))) { skipped++; continue; }
        const lines = conflict.settled(h, a.how).join('\n');
        show(`**${j.f.file}**, line ${h.line}. ${upper(conflict.tell(h, names))}. I’d write:\n\n\`\`\`\n${hide(lines).slice(0, 1500) || '(nothing)'}\n\`\`\``);
        const plan = a.how === 'ours' ? `keep ${names.ours}’s` : a.how === 'theirs' ? `take ${names.theirs}’s` : a.how === 'both' ? 'keep both' : `write it so: “${hide(lines.trim().split('\n')[0] || 'nothing').trim().slice(0, 70)}”`;
        if (await ask(`In ${name}, line ${h.line}: ${conflict.tell(h, names)}. I’d ${plan}${a.why ? `, ${a.why.replace(/^because /i, 'because ').replace(/[.\s]*$/, '')}` : ''}. Okay?`)) j.choices[i] = a.how; else skipped++;
      }
    }
    if (!jobs.some((j) => j.choices.some(Boolean))) return { said: 'Okay, I left all of them as they are.' };
    const got = await this.put(jobs, how, names, alone);
    return got && { ...got, said: `${alone ? `${upper(many(alone, 'place'))} ${alone === 1 ? 'was' : 'were'} clear by itself. `.replace('were clear by itself', 'were clear by themselves') : ''}${got.said}${skipped ? ` ${upper(many(skipped, 'place'))} ${skipped === 1 ? 'is' : 'are'} still yours to settle.` : ''}` };
  }

  async put(jobs, { dir, book }, names) {
    const look = await this.looks(), parts = [];
    for (const { f, choices } of jobs) {
      if (!choices.some(Boolean)) continue;
      const at = await place(dir, f.file), was = await open(at.file), text = conflict.join(f.doc, choices);
      if (conflict.hunks(conflict.read(was.text)).length !== f.n || conflict.join(conflict.read(was.text), []) !== conflict.join(f.doc, [])) throw said(`${f.file} has been changed in the meantime, so I changed nothing`);
      if (choices.every(Boolean)) { const wrong = await patch.syntax(at.name, text, look); if (wrong) throw said(`put together like that ${at.name} would be broken (${wrong}), so I left it as it is`); }
      parts.push({ ...at, fresh: false, was, text, data: bytes(text, was) });
    }
    const done = await patch.write({ parts }, { dir, book });
    const left = await this.deeds.state(dir);
    return { said: left.clash.length ? `${list(done.map((f) => path.posix.basename(f)))} ${done.length === 1 ? 'is' : 'are'} written. ${list(left.clash.map((f) => path.posix.basename(f)))} still ${left.clash.length === 1 ? 'has' : 'have'} a conflict.` : `All conflicts are settled. Look it over, then say “finish the ${left.doing || 'merge'}”.`, changed: done };
  }

  async hunt({ good = '' }, how) {
    const { dir, signal, step } = how, files = await this.files(dir), cmd = await this.command(dir, 'test', files);
    const from = good ? (await this.deeds.ref(dir, good).then((r) => this.git.read(dir, ['rev-parse', `${r}^{commit}`]))) : '';
    if (!(await this.allowed(dir, cmd, { ...how, more: ' I’d do that with up to about twenty earlier versions, in a folder of its own, so your files stay as they are.' }))) return null;
    const r = await hunt({ git: this.git, commands: this.commands, dir, cmd, files, good: from, signal, step });
    const changed = (await this.git.read(dir, ['show', '--no-ext-diff', '--no-textconv', '--format=', '--name-only', r.commit.id])).split('\n').filter(Boolean);
    return { said: `It began with “${r.commit.what}”, by ${r.commit.who}, ${r.commit.when}.${changed.length ? ` That changed ${list(changed.map((f) => path.posix.basename(f)), 3)}.` : ''}${r.near ? ' It may also be one right beside it, as some versions couldn’t be tried.' : ''}`, detail: `\`${r.commit.id}\`, found with ${r.runs} test runs.\n\n\`\`\`diff\n${(await this.deeds.trimmed(dir, [`${r.commit.id}^`, r.commit.id], [], 3000)).slice(0, 3000)}\n\`\`\``, known: `${r.commit.id} ${r.commit.what}`, commit: r.commit, runs: r.runs };
  }
}

module.exports = { Engineer };
