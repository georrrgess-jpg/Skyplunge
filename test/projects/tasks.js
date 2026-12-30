'use strict';
// Ten everyday tasks of somebody who writes software, as they would be said, with what a good model answers, sometimes what
// a poor one does first, and how one sees that it is really done. Used by ../projects-tasks.test.js and ./bench.js.
//
// `before` is how Bob 8.3 gets there with the screen, counted by hand from his commands and guides (src/main/know/code.js):
// turns to the model, pictures among them, and letters of text that he reads or writes on the way. It is the good case:
// nothing goes wrong, several commands go into one turn, and what earlier turns said is not counted again.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BROKEN } = require('./builder');

const change = (file, ...pairs) => `file: ${file}\n\`\`\`change\n${pairs.map(([a, b]) => `<<<<\n${a}\n====\n${b}\n>>>>`).join('\n')}\n\`\`\``;
const subject = (b, ref = 'HEAD') => b.git(b.shop, 'log', '-1', '--format=%s', ref);
const passes = (b, dir = b.shop) => { const { NODE_TEST_CONTEXT, ...env } = process.env; require('node:child_process').execFileSync(process.execPath, ['--test'], { cwd: dir, env, stdio: 'pipe' }); };

const TASKS = [
  {
    name: 'Why does the test fail, and mend it', say: 'why does this test fail?', job: true,
    model: [`${change('src/cart/total.js', [`  ${BROKEN[1]}`, `  ${BROKEN[0]}`])}\ntell The coupon took off ten times too much, as it was divided by 10 instead of 100.`],
    check(b, said) { passes(b); assert.match(said, /All tests pass, 4 of them/); },
    // Terminal and command; read the output; open total.js and read it; go there and change it; save and run again; read; done.
    before: { turns: 7, pictures: 4, letters: 2600 + 700 + 350 + 900, how: 'terminal, run, read output, open file, read, change, save and run again, read' },
  },
  {
    name: 'What did I change', say: 'what did I change?', setup(b) { b.change(b.shop, 'src/lib/log.js', ['info', 'debug']); b.put('src/lib/dates.js', "'use strict';\nmodule.exports = {};\n"); },
    check(b, said) { assert.match(said, /log\.js/); assert.match(said, /dates\.js/); },
    before: { turns: 2, pictures: 1, letters: 900, how: 'git status and diff in the terminal, read' },
  },
  {
    name: 'Commit this, with good words', say: 'commit this', job: true, setup(b) { b.change(b.shop, 'src/lib/log.js', ['info', 'debug']); },
    model: ['Log for debugging only'], check(b) { assert.equal(subject(b), 'Log for debugging only'); assert.equal(b.git(b.shop, 'status', '--porcelain'), ''); },
    before: { turns: 3, pictures: 2, letters: 700 + 150, how: 'git diff, read, add and commit, look' },
  },
  {
    name: 'Where is the login handled', say: 'where is the login handled in my project?', check(b, said) { assert.match(said, /In login\.js|src\/auth\/login\.js/); },
    before: { turns: 3, pictures: 2, letters: 500, how: 'ctrl+shift+f, look at the results, open one, look' },
  },
  {
    name: 'Undo my last commit', say: 'undo my last commit', check(b) { assert.equal(subject(b), 'Log as information'); assert.match(b.read('src/cart/total.js'), /process\.env\.TAX/); },
    before: { turns: 2, pictures: 2, letters: 120, how: 'command by name in the palette, look' },
  },
  {
    name: 'I committed to the wrong branch', say: 'I committed to the wrong branch, it should be on login', check(b) { assert.equal(subject(b, 'login'), 'Take the tax from the settings'); assert.equal(subject(b, 'main'), 'Log as information'); },
    before: { turns: 4, pictures: 2, letters: 900, how: 'git log and status, read, reset, stash, switch, cherry-pick, read, look' },
  },
  {
    name: 'Settle a merge conflict', say: 'resolve the merge conflicts', job: true, setup(b) { try { b.git(b.shop, 'merge', 'summer'); } catch {} },
    model: ['place 1: new both want something: the setting, and the summer rate\n```\nconst TAX = Number(process.env.TAX || 0.19); // lower in summer\n```'],
    check(b) { assert.match(b.read('src/cart/total.js'), /process\.env\.TAX \|\| 0\.19/); assert.match(b.read('src/cart/total.js'), /item\.count > 0/); assert.doesNotMatch(b.read('src/cart/total.js'), /<<<<|>>>>/); assert.equal(b.git(b.shop, 'diff', '--name-only', '--diff-filter=U'), ''); },
    before: { turns: 5, pictures: 3, letters: 1100 + 300, how: 'Source Control, open the file, read, change it, save, stage, look' },
  },
  {
    name: 'A small feature in two files, first answer poor', say: 'add the tax as an own line to the receipt in my code', job: true,
    model: [ // first wants to see a file, then quotes lines that are not there, then does it right
      'read src/mail/receipt.js:1-20\nread src/cart/total.js:1-30\nread test/receipt.test.js:1-20',
      `${change('src/mail/receipt.js', ['  return `Thanks, ${order.name}!`;', '  return 1;'])}`,
      `${change('src/mail/receipt.js', ['  return `Thank you, ${order.name}. You paid ${money(order.total)}.`;', '  const tax = Math.round(order.total - order.total / 1.2);\n  return `Thank you, ${order.name}. You paid ${money(order.total)}.\\nTax in it: ${money(tax)}.`;'])}\n${change('test/receipt.test.js', ['  assert.match(receipt({ name: \'Ada\', total: 1250 }), /12\\.50/);', '  assert.match(receipt({ name: \'Ada\', total: 1200 }), /12\\.00\\.\\nTax in it: 2\\.00/);'])}\ntell The receipt now has a line with the tax in it.`],
    check(b) { assert.match(b.read('src/mail/receipt.js'), /Tax in it/); assert.match(b.git(b.shop, 'diff', '--name-only'), /receipt\.js\ntest\/receipt\.test\.js/); },
    before: { turns: 8, pictures: 4, letters: 1800 + 1200, how: 'search, open and read three files, change two, save, look twice' },
  },
  {
    name: 'Which commit broke the tests', say: 'which commit broke the tests?', job: true, check(b, said) { assert.match(said, /Tidy up the coupons/); assert.equal(b.git(b.shop, 'branch', '--show-current'), 'main'); },
    // git bisect run does the work, but the good end has to be found first, and everything put back afterwards.
    before: { turns: 6, pictures: 2, letters: 3500, how: 'git log, try an old commit, bisect start, bisect run, read, reset' },
  },
  {
    name: 'An error in a Python project', say: 'fix this error', job: true, python: true,
    terminal: (b) => `$ python -c "from weather.report import report; report([])"\nTraceback (most recent call last):\n  File "<string>", line 1, in <module>\n  File "${path.join(b.weather, 'weather/report.py')}", line 6, in report\n    return f"Average {average(temps):.1f}, hottest on {hottest(days)}"\n  File "${path.join(b.weather, 'weather/readings.py')}", line 5, in average\n    return sum(values) / len(values)\nZeroDivisionError: division by zero\n$ `,
    model: ['read weather/report.py:1-10', `${change('weather/report.py', ['    temps = [d["temp"] for d in days]', '    if not days:\n        return "No readings yet"\n    temps = [d["temp"] for d in days]'])}\ntell Without any readings it now says so instead of dividing by zero.`],
    check(b) { assert.match(fs.readFileSync(path.join(b.weather, 'weather/report.py'), 'utf8'), /if not days:/); },
    before: { turns: 5, pictures: 3, letters: 900 + 700 + 250, how: 'read the terminal, open the file, read, change, save and run again, look' },
  },
];

module.exports = { TASKS, passes };
