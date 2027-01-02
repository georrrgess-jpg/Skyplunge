'use strict';
// "Highlight and ask" on a real desktop: Notepad, and a Chrome page with a text box, a text with
// formatting and a paragraph that can only be read. The real keyboard, clipboard and accessibility of Windows;
// the model is scripted. On Linux it runs without the accessibility, which helps while writing it.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { clipboard, desktopCapturer } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output');
const isWin = process.platform === 'win32';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

// F7, F8 and F9 select something in the page, as a mouse would. What stands in it is told in the title.
const PAGE = `<!doctype html><meta charset="utf-8"><title>Form</title><style>body{font:20px sans-serif;margin:30px}textarea,[contenteditable]{display:block;width:600px;height:140px;margin:16px 0;font:inherit;border:1px solid #999}</style>
<textarea id="box" aria-label="Message">Dear Sam,

Send me the numbers now. 

Ann</textarea>
<div id="rich" contenteditable aria-label="Letter"><p>Hello there.</p><p>Bring the <b>red</b> book to the meeting. Then we talk.</p></div>
<p id="only">The undersigned shall be liable jointly and severally for the whole amount.</p>
<input id="pw" type="password" value="hunter2" aria-label="Password">
<script>
const tell=()=>document.title='Form '+JSON.stringify({box:box.value.split('\\n')[2],rich:[...rich.children].slice(1).map((c)=>c.innerHTML).join(' ').replace(/ (?:style|class)="[^"]*"/g,'').replace(/<\\/?span>/g,''),lines:box.value.split('\\n').length});
const range=(n)=>{const r=document.createRange();r.selectNodeContents(n);const s=getSelection();s.removeAllRanges();s.addRange(r)};
addEventListener('keydown',(e)=>{
  if(e.key==='F7'){box.focus();const i=box.value.indexOf('\\n\\n')+2;box.setSelectionRange(i,box.value.indexOf('\\n',i))}
  else if(e.key==='F8'){rich.focus();const r=document.createRange(),p=rich.children[1];r.setStart(p,0);r.setEnd(p,2);r.setEnd(p.childNodes[2],21);const s=getSelection();s.removeAllRanges();s.addRange(r)}
  else if(e.key==='F9'){document.activeElement.blur();range(only)}
  else if(e.key==='F4'&&!e.altKey){pw.focus();pw.select()}
  else return;
  e.preventDefault();
});
addEventListener('input',()=>setTimeout(tell,20));tell();box.focus();
</script>`;

module.exports = async ({ app, input, uia, socket, agent, talk, wake, parts, browsers, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 260000);
  const replies = [], captions = [], spoken = [], asked = [], started = [];
  let big = 0; // calls of the model that sees the screen
  socket.ready = async () => {};
  socket.create = async (body, { onDelta, aside, signal }) => {
    if (!aside) {
      big++;
      onDelta('tool', 'done ok\n');
      return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    }
    asked.push(body.input[0].content[0].text);
    const text = replies.shift() ?? 'Nothing was scripted.';
    for (const part of text.match(/[^]{1,24}/g)) {
      await sleep(5);
      if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('text', part);
    }
    return { usage: { input_tokens: 300, output_tokens: 40 }, output: [{ type: 'message', content: [{ text }] }] };
  };
  talk.on('caption', (c) => ['done', 'ask', 'error'].includes(c.kind) && captions.push(c.text));
  if (!isWin) {
    // Under X a program lets go of its selection as soon as another one copies something, so it is made again.
    const combo = input.combo.bind(input);
    let last = null;
    input.combo = async (keys, ...rest) => {
      const k = keys.join('+');
      if (/^f\d$|^ctrl\+a$/.test(k)) last = keys;
      else if (!/^ctrl\+[cv]$/.test(k)) last = null;
      else if (last) await combo(last);
      if (k === 'ctrl+v') last = null;
      return combo(keys, ...rest);
    };
    // Nobody tells what is selected here, only whether it can be changed.
    uia.selection = async () => ({ text: '', known: false, readonly: last?.[0] === 'f9', name: '', type: 0, window: '' });
  }
  const { lane, card, reader } = parts.text.inside;
  const front = () => input.listWindows().find((w) => w.front);
  const until = async (ok, ms = 4000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(30)) if (await ok()) return true;
    return false;
  };
  const say = async (text, ...answers) => {
    replies.splice(0, Infinity, ...answers);
    const t = Date.now();
    await talk.submit(text, { spoken: true });
    const ms = Date.now() - t;
    await until(() => !agent.running, 5000);
    await sleep(150);
    return `${ms} ms, “${captions.at(-1)}”`;
  };
  /** The user's own keys: Bob only gets to know that something was pressed. */
  const theirs = async (...keys) => {
    input.emit('user', { x: 0, y: 0, pressed: true });
    await input.combo(keys);
  };
  const picture = async (name) => {
    const [s] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1600, height: 1000 } }).catch(() => []);
    if (s) fs.writeFileSync(path.join(OUT, `${name}.png`), s.thumbnail.toPNG());
  };

  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    wake({ quiet: true });
    await sleep(800);
    await browsers.load?.();

    // --- a page in Chrome ------------------------------------------------------------------------
    const file = path.join(OUT, 'form.html');
    fs.writeFileSync(file, PAGE);
    const chrome = browsers.find('chrome') || { file: 'google-chrome' };
    const tab = spawn(chrome.file, ['--no-first-run', '--no-default-browser-check', ...(isWin ? [] : ['--no-sandbox', `--user-data-dir=${path.join(app.getPath('userData'), 'chrome')}`]), `file:///${file.replace(/\\/g, '/').replace(/^\//, '')}`], { detached: true, stdio: 'ignore' });
    tab.unref();
    if (!isWin) started.push(tab);
    check('the page is up', await until(() => input.listWindows().some((w) => /^Form \{/.test(w.title)), 15000));
    const page = input.listWindows().find((w) => /^Form \{/.test(w.title));
    if (!page.front) await agent.bring(page.id);
    await sleep(1200);
    await picture('text-page');
    const now = () => {
      const t = input.listWindows().find((w) => w.id === page.id)?.title || '';
      try {
        return JSON.parse(/\{.*\}/.exec(t)[0]);
      } catch {
        return {};
      }
    };
    const pick = async (key) => {
      await theirs(key);
      await sleep(isWin ? 500 : 150);
    };
    if (!isWin) {
      await pick('f7'); // the first copy of a new Chrome gets lost under X
      await input.combo(['ctrl', 'c']);
      await sleep(1500);
    }
    await clipboard.writeText('what I had copied');

    if (isWin) {
      // A key that comes before the page has the keyboard goes to Chrome itself, which has a use of its own for this one.
      const inPage = async () => /^(?:Message|Letter)$/.test((await uia.focused())?.name || '');
      if (!(await until(inPage, 6000))) {
        const f = input.frame(page.id);
        await input.click(f.x + 200, f.y + Math.min(260, f.h / 2));
        console.log('note  the page did not have the keyboard and was clicked:', JSON.stringify(await uia.focused()));
        await until(inPage, 3000);
      }
    }
    await pick('f7');
    if (isWin) {
      // Chrome only starts to tell once it has been asked.
      let s = null;
      const t = Date.now();
      await until(async () => (s = await uia.selection(page.id))?.known);
      console.log(`note  Chrome tells after ${Date.now() - t} ms`);
      check('Windows tells what is selected in a text box of Chrome, and that it can be changed', s?.text.trim() === 'Send me the numbers now.' && s.readonly === false, JSON.stringify(s));
    }
    let said = await say('Make this friendlier', 'Could you send me the numbers when you have a moment?');
    await until(() => /Could/.test(now().box));
    check('a text box: the new words are in the place of the old, with the space around them', now().box === 'Could you send me the numbers when you have a moment? ' && now().lines === 5, `${said} ${JSON.stringify(now())}`);
    await sleep(900);
    check('the clipboard is back', (await clipboard.readText()) === 'what I had copied', await clipboard.readText());

    said = await say('Shorter', 'Numbers, please?');
    await until(() => /^Numbers/.test(now().box));
    check('"shorter" with nothing selected any more', now().box === 'Numbers, please? ', `${said} ${JSON.stringify(now())}`);
    said = await say('Go back to the original');
    await until(() => /^Send/.test(now().box));
    check('"go back to the original"', now().box === 'Send me the numbers now. ', `${said} ${JSON.stringify(now())}`);
    said = await say('Try again', 'The numbers, whenever it suits you.');
    await until(() => /^The numbers/.test(now().box));
    check('"try again" after that', now().box === 'The numbers, whenever it suits you. ', `${said} ${JSON.stringify(now())}`);
    await theirs('ctrl', 'z');
    await until(() => /^Send/.test(now().box));
    check('one ctrl+z is enough', now().box === 'Send me the numbers now. ', JSON.stringify(now()));

    // They click elsewhere in the same box while he writes, and then wait.
    if (isWin) {
      await pick('f7');
      let left = false;
      const create = socket.create;
      socket.create = async (...x) => {
        if (!left) (left = true), await theirs('ctrl', 'end'), await sleep(900);
        return create(...x);
      };
      said = await say('Make this friendlier', 'Do send me the numbers.');
      socket.create = create;
      await until(() => /^Do send/.test(now().box));
      check('clicked elsewhere meanwhile: it still goes where it was', now().box === 'Do send me the numbers. ' && now().lines === 5, `${said} ${JSON.stringify(now())}`);
      await theirs('ctrl', 'z');
      await until(() => /^Send/.test(now().box));
    }

    await pick('f8');
    said = await say('Fix the grammar', 'to the meeting => to our meeting');
    await until(() => /our meeting/.test(now().rich));
    check('a correction leaves everything else as it is, bold too', /<b>red<\/b> book to our meeting\./.test(now().rich || '') || /<(?:b|strong)\b[^>]*>red<\/(?:b|strong)>.* book to our meeting\./.test(now().rich || ''), `${said} ${(now().rich || '').slice(0, 300)}`);
    await theirs('ctrl', 'z');
    await sleep(300);

    await pick('f8');
    said = await say('Make this nicer', 'Please bring the **red** book along.');
    await until(() => /Please/.test(now().rich));
    const rich = now().rich || '';
    check('formatting is kept: bold stays bold', /Please bring the *(?:<\/span>)?<(?:b|strong)\b[^>]*>red<\/(?:b|strong)>/.test(rich) && /book along\./.test(rich) && /Then we talk/.test(rich), `${said} ${rich.slice(0, 300)}`);

    // Only to be read
    await pick('f9');
    const was = JSON.stringify(now()), before = big;
    said = await say('What does this mean?', 'Each of them can be made to pay all of it.');
    check('a question about a paragraph', /Each of them/.test(captions.at(-1)) && /<text \w+>\nThe undersigned shall/.test(asked.at(-1)) && big === before, said);
    said = await say('Translate this to Spanish', 'Los abajo firmantes responden solidariamente de la totalidad del importe.');
    check('what can only be read comes on a card and is not pasted', card.shown && /abajo firmantes/.test(card.now.text) && !card.now.replace && JSON.stringify(now()) === was, `${said} replace: ${card.now?.replace}`);
    await sleep(500);
    await picture('text-card');
    said = await say('Copy it');
    check('"copy it"', /abajo firmantes/.test(await clipboard.readText()), said);
    await say('Close it');
    check('"close it" closes the card and not the page', !card.shown && !!input.listWindows().find((w) => w.id === page.id));

    said = await say('Read this to me');
    check('it is read out without the model', reader.active && big === before, reader.all?.[0]);
    talk.stopEverything();
    check('and a stop ends it', !reader.active);

    if (isWin) {
      await pick('f4');
      const n = asked.length;
      said = await say('Make this friendlier', 'No.');
      check('a password is left alone', asked.length === n && /password/.test(captions.at(-1)), said);
    }

    // With nothing selected it is for the model that sees the screen, as ever.
    await theirs('f7');
    await theirs('right');
    await sleep(300);
    const n = asked.length;
    await say('Make this friendlier');
    check('nothing selected: the sentence goes where it always went', big > before && asked.length === n, `${big - before} calls`);

    // --- Notepad ------------------------------------------------------------------------------------
    const note = path.join(OUT, `letter-${Date.now().toString(36)}.txt`);
    fs.writeFileSync(note, 'send teh numbers now\r\nand be qick about it');
    const pad = spawn(isWin ? 'notepad.exe' : 'mousepad', [note], { detached: true, stdio: 'ignore' });
    started.push(pad);
    const isPad = (w) => w.title.includes(path.basename(note, '.txt'));
    check('Notepad is up', await until(() => input.listWindows().some(isPad), 15000));
    const w = input.listWindows().find(isPad);
    if (!w.front) await agent.bring(w.id);
    await sleep(1500);
    const all = async () => {
      if (isWin) return (await uia.text(w.id)).replace(/\r\n?/g, '\n');
      await sleep(900); // until the clipboard is given back
      await input.combo(['ctrl', 'a']);
      await input.combo(['ctrl', 'c']);
      await sleep(200);
      return clipboard.readText();
    };
    await theirs('ctrl', 'a');
    await sleep(300);
    console.log(`note  ${JSON.stringify(await uia.selection?.(w.id))}`);
    said = await say('Fix the spelling', 'Send the numbers now\nand be quick about it');
    let text = await all();
    check('Notepad: two lines with their mistakes fixed', /Send the numbers now\nand be quick about it/.test(text) && !/teh/.test(text), `${said} ${JSON.stringify(text.slice(0, 200))}`);
    if (isWin) {
      said = await say('Make it more formal', 'Kindly send the numbers\nat your earliest convenience');
      text = await all();
      check('...and the next wish, with nothing selected', /Kindly send/.test(text) && !/quick/.test(text), `${said} ${JSON.stringify(text.slice(0, 200))}`);
      said = await say('Go back to the original');
      text = await all();
      check('...and back', /send teh numbers now\nand be qick/.test(text), `${said} ${JSON.stringify(text.slice(0, 200))}`);
      // Told to undo everything, he goes by what the window says.
      await theirs('ctrl', 'a');
      await say('Put this in all caps');
      await sleep(600);
      said = await say('Undo everything you just did');
      text = await all();
      check('...also through his own history', /send teh numbers now/.test(text), `${said} ${JSON.stringify(text.slice(0, 200))}`);
    }
    if (isWin) {
      // A dialect that the PC knows by itself, versions to choose from, and one undo for whatever was chosen.
      const TOWN = 'The color of the town center is gray. We meet 14 people there on Friday.', FIRST = 'On Friday we meet 14 people there. Gray is the color of the town center.', SECOND = 'We have 14 people to meet there on Friday. The town center has a gray color.';
      await theirs('ctrl', 'a');
      await input.type(TOWN);
      await sleep(600);
      await theirs('ctrl', 'a');
      const calls = asked.length;
      said = await say('Put this in British English');
      text = await all();
      check('another dialect is put in without the model', /The colour of the town centre is grey\. We meet 14 people/.test(text) && asked.length === calls, `${said} ${JSON.stringify(text.slice(0, 200))}${asked.slice(calls).map((q) => `, asked: ${q.slice(0, 300)}`)}`);
      said = await say('Go back to the original');
      text = await all();
      check('...and back', text.includes(TOWN), `${said} ${JSON.stringify(text.slice(0, 200))}`);
      await theirs('ctrl', 'a');
      said = await say('Give me two versions of this', `=== 1\n${FIRST}\n=== 2\n${SECOND}`);
      text = await all();
      check('two versions stand on the card, and the document is as it was', card.shown && card.now.versions?.length === 2 && text.includes(TOWN), `${said} ${JSON.stringify(text.slice(0, 200))}`);
      await picture('text-versions');
      said = await say('The second one');
      text = await all();
      check('the second one is in', text.includes(SECOND) && !text.includes(TOWN), `${said} ${JSON.stringify(text.slice(0, 200))}`);
      said = await say('The first one');
      text = await all();
      check('...and the first one instead of it', text.includes(FIRST) && !text.includes(SECOND), `${said} ${JSON.stringify(text.slice(0, 200))}`);
      await theirs('ctrl', 'z');
      await sleep(400);
      text = await all();
      check('one ctrl+z brings their own text back', text.includes(TOWN), JSON.stringify(text.slice(0, 200)));
    }
    await picture('text-notepad');
  } catch (e) {
    check('no error', false, e.stack);
  } finally {
    clearTimeout(watchdog);
    for (const p of started) p.kill?.();
    lane.card.hide();
    console.log(`${results.filter(Boolean).length} of ${results.length}`);
    app.exit(results.every(Boolean) ? 0 : 1);
  }
};
