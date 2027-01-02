'use strict';
// Typing like a person on a real Windows desktop: real keys into the real Notepad, told what to do meanwhile, and a
// text that stands there rewritten live, with a stop and an undo. The same in Word where there is one.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await ok()) return true;
  return false;
};
const FIRST = 'The bakery on our street opens at five, long before anybody else is up. From the window you can see them carry the trays, and the whole corner smells of bread and burnt sugar. My father went there every Sunday, and quite often he took one of us along.';
const SECOND = 'It’s smaller than you’d think: one counter, two ovens, 3 chairs. “Same as always?” she asks.\\nThen she laughs, because it is.';
const THIRD = 'Nobody in the village could say when the clock on the tower had last been right. It struck eleven at noon, and the children had learnt to add one.';
const US = 'My neighbor has a garden that is open to all of us. My favorite color is there in June. The center of it is a small pond.';
const OLD = 'The old house stands by the river. Most people never see it. Nobody has lived there for 40 years. The children call it the castle.';
const NEW = 'An old house stands beside the river. Few people ever see it. Nobody has lived there for 40 years. To the children it is the castle.';
const OTHER = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Other window'; $f.StartPosition = 'Manual'; $f.Left = 500; $f.Top = 60; $f.Width = 420; $f.Height = 260
$box = New-Object Windows.Forms.TextBox; $box.Multiline = $true; $box.Dock = 'Fill'
$f.Controls.Add($box); $f.Add_Shown({ $box.Focus() })
$box.Add_TextChanged({ $f.Text = 'Other window has ' + $box.Text })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, settings, input, uia, socket, agent, talk, wake, eyes, parts }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 330000);
  const script = [], captions = [], labels = [], errors = [], sent = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (body, { onDelta }) => {
    sent.push(JSON.stringify(body.input).replace(/data:image[^"]+/g, 'PICTURE'));
    onDelta('tool', script.length ? script.shift() : 'done ok\n');
    await sleep(20);
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  talk.on('caption', (c) => captions.push(c));
  agent.on('state', (s, label) => label && labels.push(label));
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, budget: 50, approval: 'risky' });
    await wake({ keyboard: true });
    const file = path.join(OUT, 'story.txt');
    fs.writeFileSync(file, '');
    const pad = spawn('notepad.exe', [file], { stdio: 'ignore' });
    const window = () => input.listWindows().find((w) => /story/i.test(w.title) && /notepad/i.test(`${w.title} ${w.exe}`));
    check('Notepad is open', await until(window, 20000));
    const id = window().id;
    input.focusWindow(id);
    await until(() => window()?.front);
    await sleep(600);
    const text = async () => String((await uia.text(id).catch(() => '')) || '').replace(/\r\n?/g, '\n').trim();
    const begin = async (line) => {
      const pen = require('../src/main/packs/live-typing').pen;
      script.push(line);
      talk.submit('type it out live in the document that is open');
      return until(() => pen.now, 8000);
    };
    const idle = (ms) => until(() => !agent.running, ms);
    const plain = (s) => s.replace(/\\n/g, '\n');

    /** Rewrites OLD live in such a program: all of it, back again, and once more with a stop in the middle. */
    const lives = async (at, read, put, name, app, rich) => {
      const { over } = parts['live-typing'], has = async (words) => (await read()).includes(words);
      const go = async (signal) => {
        input.focusWindow(at);
        await sleep(300);
        check(`${name}: the passage is selected`, await uia.again(OLD));
        await sleep(200);
        const w = input.listWindows().find((x) => x.id === at);
        return over({ win: { id: at, title: w.title, exe: app === 'word' ? 'winword' : 'notepad' }, app, rich, told: true, editable: true, seen: OLD, text: OLD, since: Date.now() }, { was: OLD, is: NEW }, { signal });
      };
      await put(OLD);
      let made = await go(new AbortController().signal);
      check(`${name}: rewritten live where it stands`, made?.whole && (await until(() => has(NEW), 4000)), made ? made.answer : 'he did not touch it');
      fs.writeFileSync(path.join(OUT, `typing-over-${app}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
      check(`${name}: one undo, and it is their own text`, made && (await made.undo()) && (await until(() => has(OLD), 4000)), (await read()).slice(0, 200));
      const stop = new AbortController(), half = go(stop.signal);
      await until(() => has(NEW.split('. ')[0]), 30000);
      await sleep(500);
      stop.abort();
      made = await half;
      await sleep(400);
      const words = await read(), is = (k) => words.includes(NEW.split(/(?<=\.) /)[k]) !== words.includes(OLD.split(/(?<=\.) /)[k]);
      check(`${name}: a stop leaves whole sentences`, made?.stopped && [0, 1, 3].every(is), words.slice(0, 300));
      check(`${name}: ...and he says how many are new`, /of 3 sentences|your own text again/.test(made?.answer || ''), made?.answer);
      check(`${name}: ...and one undo brings all of theirs back`, made && (await made.undo()) && (await until(() => has(OLD), 4000)), (await read()).slice(0, 200));
    };

    // --- the whole way, faster once told ---
    const pen = require('../src/main/packs/live-typing').pen;
    let backs = 0;
    const combo = input.combo.bind(input);
    input.combo = (k, s) => (k[0] === 'backspace' && backs++, combo(k, s));
    let t = Date.now();
    check('it begins', await begin(`live ${FIRST}\ndone All typed.\n`));
    await sleep(6000);
    const early = await text();
    check('at the speed of a person', early.length > 8 && early.length < 70, `${early.length} letters in ${Date.now() - t} ms`);
    check('the bar says how long it takes', labels.some((l) => /^Typing it live, .*left$/.test(l)), labels.at(-1));
    fs.writeFileSync(path.join(OUT, 'typing.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    talk.submit('type faster');
    check('told to go faster, it goes on and does', await until(() => pen.now?.pace > 1.4, 3000) && agent.running, pen.now?.pace);
    pen.steer('faster');
    pen.steer('faster');
    check('it ends', await idle(60000));
    const first = await text();
    check('every letter is right', first === FIRST, first === FIRST ? `${backs} times backspace` : first);
    check('with slips on the way', backs > 0);

    // --- paused, and put in at once ---
    await combo(['ctrl', 'end']);
    check('a second text', await begin(`live +fast \\n${SECOND}\ndone There.\n`));
    await sleep(1500);
    talk.submit('pause');
    check('it waits', await until(() => pen.now?.waits, 3000) && agent.running);
    const held = await text();
    await sleep(900);
    check('...and nothing is typed', (await text()) === held);
    talk.submit('put the rest in');
    check('the rest goes in at once', await idle(8000));
    check('...and is whole', (await text()) === `${FIRST}\n${plain(SECOND)}`, (await text()).slice(FIRST.length));

    // --- a key of theirs: he waits, and goes on by himself once their hands are off ---
    const before = await text();
    await combo(['ctrl', 'end']);
    await begin(`live +fast \\n${FIRST}\ndone There.\n`);
    await sleep(1800);
    const press = async (key, ms = 60) => (input.raw.keyEvent(key, true), await sleep(ms), input.raw.keyEvent(key, false));
    await press('shift', 320);
    check('a key of theirs halts it', await until(() => pen.now?.yields, 1500));
    const halted = await text();
    await sleep(600);
    check('...nothing is typed meanwhile', (await text()) === halted);
    check('...and it goes on by itself', await until(async () => (await text()).length > halted.length + 4, 8000));
    // --- they write there themselves: it is theirs ---
    const { givesUp } = pen.times;
    pen.times.givesUp = 3000;
    await press('x');
    check('their own letters end it', await until(() => !pen.now, 9000));
    pen.times.givesUp = givesUp;
    check('the model hears how far it came', await until(() => sent.some((s) => /Typed up to/.test(s)), 8000));
    await idle(8000);
    const part = (await text()).slice(before.length);
    check('...and nothing more came', part.length < 140 && /x/.test(part.slice(-4)), part.slice(-30));

    // --- the controls take no key away from the document, and another window in between costs no letter ---
    const { panel } = parts['live-typing'];
    pen.left = null;
    check('the controls do not open by themselves', !panel.shown);
    await combo(['ctrl', 'end']);
    const start = (await text()).length;
    await begin(`live +fast \\n${FIRST}\ndone There.\n`);
    await sleep(1200);
    talk.submit('open the typing controls');
    check('the controls open when asked for', await until(() => panel.shown && panel.win?.isVisible(), 6000));
    const opened = (await text()).length;
    await sleep(1500);
    check('...the document stays in front', Number(input.foreground()) === Number(id) && !panel.win.isFocused(), input.titleOf(input.foreground()));
    check('...and he types on', (await text()).length > opened + 3);
    fs.writeFileSync(path.join(OUT, 'typing-controls.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    // A window with a box that has the keyboard, and whose title tells what was typed into it. One that is started by a program
    // in the background stays behind on Windows, so it is brought to the front as they would do it.
    const shell = spawn('powershell.exe', ['-NoProfile', '-Command', OTHER], { stdio: 'ignore', windowsHide: false });
    const other = () => input.listWindows().find((w) => /^Other window/.test(w.title));
    const listed = await until(other, 25000);
    const told = () => `${other()?.title || 'no such window'}; in front: ${input.titleOf(input.foreground())}; ${pen.now ? pen.view().state : 'he types no longer'}`;
    if (listed) input.raw.focusWindow(other().id);
    check('another window comes in front', listed && (await until(() => other()?.front, 5000)), told());
    await sleep(400);
    const gone = await text();
    await sleep(1200);
    check('...he stops at once', !!pen.now && (await text()) === gone, told());
    check('...and not a letter goes into it', other()?.title === 'Other window', told());
    input.focusWindow(id);
    check('...and goes on when it is back', await until(async () => (await text()).length > gone.length + 4, 12000), told());
    pen.steer('rest');
    check('it is whole at the end', (await until(() => !pen.now, 20000)) && (await text()).slice(start).trim() === FIRST, (await text()).slice(start));
    panel.hide();
    check('the controls close', await until(() => !panel.shown && !panel.win?.isVisible(), 3000));
    shell.kill();
    await idle(8000);

    // --- the cursor jumps without a word, into the words of the document ---
    await combo(['ctrl', 'end']);
    const old = await text();
    await begin(`live +fast \\n${THIRD}\ndone There.\n`);
    await until(async () => (await text()).length > old.length + 60, 20000);
    await combo(['ctrl', 'home']); // his own key, so that nothing tells him that it was pressed
    await sleep(3500);
    pen.steer('rest');
    await until(() => !pen.now, 30000);
    const now = await text();
    check('what went astray is taken back, and no letter that stood there is lost', now === `${old}\n${THIRD}`, now === `${old}\n${THIRD}` ? 'all of it' : JSON.stringify([now.slice(0, 80), now.slice(-THIRD.length - 40)]));
    const near = await uia.behind(20, { after: 10 }), beside = await uia.beside('when the clock on the tower', 12);
    console.log(`note  before and behind the cursor: ${JSON.stringify(near)}; behind the words of the tower: ${JSON.stringify(beside)}`);
    await idle(8000);

    // --- stopped by a word ---
    pen.left = null;
    await combo(['ctrl', 'end']);
    const there = await text();
    await begin(`live +fast \\n${FIRST}\ndone There.\n`);
    await sleep(2500);
    talk.submit('stop');
    check('"stop" stops it', await until(() => !pen.now && !agent.running, 4000));
    await sleep(500);
    const rest = (await text()).slice(there.length).trim();
    check('...without a wrong letter left', FIRST.startsWith(rest), rest);

    // --- told how the rest should read: British at once, without the model ---
    pen.left = null;
    await combo(['ctrl', 'a']);
    await combo(['delete']);
    await begin(`live +fast ${US}\ndone There.\n`);
    await until(async () => (await text()).length > 30, 15000);
    const asked = sent.length;
    talk.submit('British spelling from here');
    check('British from here is understood', await until(() => pen.now?.choice?.dialect === 'en-GB', 4000));
    await until(() => !pen.now, 60000);
    check('...the rest is British, and every letter is right', (await text()) === US.replace('favorite color', 'favourite colour').replace('center', 'centre'), await text());
    check('...and it cost nothing', sent.length === asked || !sent.slice(asked).some((x) => /favorite color/.test(x) && /British/.test(x)));
    await idle(8000);

    // --- a text that stands there, rewritten where it stands ---
    await lives(id, text, async (words) => {
      await combo(['ctrl', 'a']);
      await combo(['delete']);
      await input.type(words);
      await until(async () => (await text()) === words, 20000);
    }, 'Notepad', 'notepad', false);
    pad.kill();

    // --- and in Word, which most machines that test this do not have ---
    const doc = path.join(OUT, 'letter.rtf');
    fs.writeFileSync(doc, `{\\rtf1\\ansi ${OLD}\\par}`);
    const isWord = (w) => /^winword/i.test(w.exe), theirs = input.listWindows().some(isWord); // one that is open already is somebody's own
    const word = theirs ? null : spawn('cmd.exe', ['/c', 'start', '', 'winword.exe', '/q', doc], { stdio: 'ignore', windowsHide: true });
    word?.on('error', () => {});
    const paper = () => input.listWindows().find((w) => isWord(w) && /letter/i.test(w.title));
    if (word && (await until(paper, 15000))) {
      const at = paper().id, inWord = async () => String((await uia.text(at).catch(() => '')) || '').replace(/\r\n?/g, '\n').trim();
      input.focusWindow(at);
      await until(async () => (await inWord()).includes(OLD), 15000);
      await lives(at, inWord, async () => {}, 'Word', 'word', true);
      spawn('taskkill.exe', ['/pid', String(input.programOf(at).pid), '/f'], { stdio: 'ignore' }); // this script has opened it
    } else console.log('note  there is no Word on this machine, or it is in use, so live rewriting in Word was not tried');
  } catch (e) {
    errors.push(e.stack);
  }
  check('no unexpected errors', !errors.length, errors.join('\n'));
  clearTimeout(watchdog);
  console.log(`${results.filter((x) => !x).length} of ${results.length} failed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
