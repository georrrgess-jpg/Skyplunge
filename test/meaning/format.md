# What people say, and what they mean by it

`meaning-known-a.js`, `meaning-known-b.js` (looked at while Bob is made better) and `meaning-held.js` (**not** looked at: only its numbers count) each export an array of requests as people really speak them. `test/meaning-bench.js` runs them.

```js
{ area: 'music', kinds: ['several', 'limit'],
  windows: ['Beat 3 - FL Studio', 'Inbox - Google Chrome'],
  before: ['open Spotify'],
  say: "export the beat as a wav, but not the vocals, um, and then mail it to Jonas, no wait, to Mira",
  parts: [{ what: 'export the beat as wav, without vocals', words: ['export', 'beat', 'wav'] },
          { what: 'mail it to Mira', words: ['mail|send', 'mira'], after: 1 }],
  keep: ['not the vocals|without the vocals'],
  off: ['jonas'] }
```

- `say`: exactly as a transcriber would write it down. Everyday spoken English: fillers, half sentences, corrections, hints. Not tidy written lists.
- `parts`: each thing that has to be done, in order, as few as there really are. `words`: pieces that must be found in that part, lower case, taken **from the sentence itself** (or from what a pronoun or "the other one" stands for), `|` between those that are as good. `after: n`: it has to wait for part n (counted from 1), only where the words say so or it needs its result.
- `keep`: conditions, limits, exceptions, manner that must not get lost ("only if", "at most", "except", "until", "before you", "without", "like last time"), as pieces of the sentence, lower case, `|` for others as good.
- `off`: what was taken back, corrected or forbidden, so must **not** be done: a piece of what would be done wrongly ("jonas"). For "don't send it": `'send'` only if nothing else is sent.
- `windows`: titles of what is open, the front one first ("Title - Program"). Without it: `Letter - Word` in front and `Inbox - Google Chrome` behind.
- `before`: what was said to him just before, if this sentence goes back to it.
- `means`: `{ 'the other one': 'budget.xlsx' }`: what a pointing word stands for, when windows or `before` make it plain. Lower case.
- `ask: 'why'`: only if a good assistant must ask back first, since two readings have really different outcomes and the wrong one costs something. Rare (about 6 in 100).
- `here: true`: small things that a PC assistant can do at once without any AI (open a program, volume, timer, reminder, close a window, switch a tab), if **all** parts are such.
- `kinds`, any of: `several`, `order`, `condition`, `limit`, `exception`, `negation`, `correction`, `reference`, `hint` (only hinted at), `quantity`, `style`, `last-time`, `wrong-name` (program named wrongly), `long`, `simple` (short, one thing; there have to be some so that nothing gets worse), `question`.
