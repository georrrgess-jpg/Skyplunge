'use strict';
// Their browser and nobody else's, in the real app: "in Chrome" opens Chrome, what comes after it
// too, "use Chrome" holds for good, and the memory is written without a window or a click.
const { execFileSync } = require('child_process');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if (await ok()) return true;
  return false;
};

module.exports = async ({ app, agent, talk, input, settings, socket, parts, wake, home, windows }) => {
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 170000);
  const { browsers } = agent, captions = [], asked = [];
  talk.on('caption', (c) => c.text && captions.push(c.text));
  const list = (exe) => input.listWindows().filter((w) => w.exe === exe);
  const all = () => input.listWindows().map((w) => `${w.exe}: ${w.title.slice(0, 40)}`).join(' | ');
  try {
    settings.set({ onboarded: true });
    await wake({ quiet: true });
    await browsers.load();
    const there = browsers.installed();
    console.log(`note  installed: ${there.join(', ')}; Windows uses ${browsers.preferred || 'something else'}`);
    check('knows which browsers there are', there.includes('chrome') && there.includes('edge'), there.join(', '));
    const edges = list('msedge').length;
    browsers.preferred = 'edge'; // as on the PC of somebody who never chose

    await talk.submit('open example.com in Chrome');
    check('“in Chrome” opens it in Chrome', await until(() => list('chrome').some((w) => /example/i.test(w.title)), 20000), all());
    await talk.submit('open example.org');
    check('and so does the next one, without a word about it', await until(() => /example/i.test(input.listWindows().find((w) => w.front)?.title || '') && input.listWindows().find((w) => w.front)?.exe === 'chrome', 15000), all());

    let t = Date.now();
    await talk.submit('Always use Chrome, not Edge');
    check('“always use Chrome” is kept at once', settings.get('browser') === 'chrome' && Date.now() - t < 1000, captions.at(-1));

    // A model that reaches for Edge and Bing by itself.
    socket.ready = async () => {};
    socket.create = async (body, { onDelta } = {}) => {
      asked.push(JSON.stringify(body.input));
      const text = 'open https://www.bing.com/search?q=desk+lamps in edge\noffer save the best one to a note\ndone Here are some lamps.\n';
      onDelta?.('tool', text);
      return { id: `r${asked.length}`, usage: { input_tokens: 900, output_tokens: 30 }, output: [{ type: 'custom_tool_call', call_id: `c${asked.length}`, name: 'do', input: text }] };
    };
    const launched = [], launch = browsers.launch.bind(browsers);
    browsers.launch = async (name, url) => { const b = await launch(name, url); launched.push(b?.key); return b; };
    talk.submit('look around for some really nice desk lamps that would suit my little study');
    await until(() => asked.length && !agent.running, 25000);
    check('the model is told which browser is theirs', /Their browser is Chrome/.test(asked[0] || ''));
    check('and cannot pick another one by itself', launched.length === 1 && launched[0] === 'chrome', launched.join());
    check('nothing opened in Edge', list('msedge').length <= edges, all());
    check('he offers the next step', /Should I save the best one to a note\?/.test(captions.at(-1)), captions.at(-1));

    const before = String(input.foreground()), pointer = JSON.stringify(input.cursor?.() ?? null);
    t = Date.now();
    await talk.submit('Add to your memory that my sister is called Anna');
    const facts = parts.memory.memory.items.map((f) => f.text).join(' | ');
    check('the memory is written on the spot', /Anna/.test(facts) && Date.now() - t < 1000, `${facts}; ${captions.at(-1)}`);
    check('without a window or the mouse', String(input.foreground()) === before && JSON.stringify(input.cursor?.() ?? null) === pointer);

    await home.open('settings');
    const page = windows().home.webContents;
    check('the settings show it', await until(() => page.executeJavaScript(`document.getElementById('browser')?.value`).then((v) => v === 'chrome', () => false), 8000));
  } catch (e) {
    check('no errors', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  if (process.platform === 'win32') for (const exe of ['chrome.exe', 'msedge.exe']) try { execFileSync('taskkill', ['/F', '/IM', exe], { stdio: 'ignore' }); } catch {} // opened above, on a machine for tests only
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
