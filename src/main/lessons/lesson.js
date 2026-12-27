'use strict';
// Each visit has one position. Clicks and voice go through the same moves.
// Only a revealed answer leaves this module, even when using personal cards.
const { topics } = require('./topics');
const { tidy } = require('../language');

const aliases = { 'water cycle': 'water', 'states of matter': 'matter', 'slopes': 'slope', 'slope of a line': 'slope', 'equivalent fractions': 'fractions' };
function find(topic) {
  const key = String(topic).trim().toLowerCase().replace(/^the /, '');
  const t = topics.find((x) => x.id === (Object.hasOwn(aliases, key) ? aliases[key] : key));
  return t ? { id: t.id, title: t.title } : null;
}
function opening(words) {
  const s = tidy(words).toLowerCase();
  if (/^(?:(?:show|open|start|bring up)(?: me)? (?:the )?)?visual lessons?$/.test(s)) return { id: '' };
  const topic = /^(?:(?:give|show|open|start|make)(?: me)? (?:a |the )?)?visual lesson (?:on|about|for) (.+)$/.exec(s)
    || /^(?:teach me|show me|explain|walk me through) (?:about )?(.+?)(?:,)? (?:visually|step[ -]by[ -]step|with (?:pictures|visuals|animation|a diagram)|as a visual lesson)$/.exec(s)
    || /^(?:visually (?:explain|teach me)|teach me visually about) (.+)$/.exec(s);
  return topic ? find(topic[1].replace(/^how (.+) works?$/, '$1')) : null;
}

const commands = [
  ['next', /^(?:next(?: step| slide| question| card)?|go (?:on|forward)|continue)$/],
  ['previous', /^(?:previous(?: step| slide| question| card)?|go back(?: a step)?|back one step)$/],
  ['help', /^(?:help(?: me)? more|tell me more|explain (?:it |that )?(?:again|more|simply)|make it simpler|more help|i don't (?:get it|understand))$/],
  ['example', /^(?:(?:give|show)(?: me)? )?(?:(?:a|an) )?(?:worked )?example$/],
  ['quiz', /^(?:quiz me|test me|start (?:the )?quiz|quiz me on this)$/],
  ['hint', /^(?:(?:give|show) me )?(?:a )?(?:hint|clue)$/],
  ['reveal', /^(?:reveal|(?:reveal|show(?: me)?|tell me) (?:the )?answer)$/],
  ['read', /^(?:read (?:it|this|this step|the lesson)(?: aloud| to me)?|repeat(?: this step)?|say (?:it|that) again)$/],
  ['restart', /^(?:restart (?:the )?lesson|start (?:the )?lesson over)$/],
  ['topics', /^(?:end (?:the )?lesson|back to (?:the )?lessons|show lesson topics)$/],
];

function command(text, view) {
  if (!view) return null;
  const words = tidy(text).toLowerCase();
  if (view.choices && !view.solved) {
    const letter = /^(?:(?:option|answer|choice|i choose|it'?s) )?([abc])$/.exec(words);
    const i = letter ? 'abc'.indexOf(letter[1]) : view.choices.findIndex((x) => x.toLowerCase() === words);
    if (i >= 0) return 'answer-' + i;
  }
  const act = commands.find(([, re]) => re.test(words))?.[0];
  if (view.done && !['topics', 'restart', 'quiz'].includes(act)) return null;
  if (!act || (view.deck && ['quiz', 'example'].includes(act))) return null;
  if ((act === 'hint' || act === 'reveal') && (!view.question || view.solved)) return null;
  return act;
}

function start(id, deck = null) {
  const topic = topics.find((t) => t.id === id);
  if (!topic && !deck?.cards?.length) throw new Error('Choose an available lesson or deck.');
  const offset = deck ? 0 : topic.steps.length, count = deck ? deck.cards.length : topic.quiz.length;
  let index = 0, help = false, feedback = '', wrong = -1;
  const results = new Map();
  const move = (n) => {
    index = Math.max(0, Math.min(offset + count, n));
    help = false;
    wrong = -1;
    feedback = '';
  };
  function view() {
    const base = { id, index, title: deck ? deck.name : topic.title, deck: !!deck, offset, count };
    if (index < offset) {
      const step = topic.steps[index];
      return { ...base, heading: step.title, text: step.text, help: help && step.help };
    }
    const n = index - offset;
    if (n === count) return { ...base, done: true, correct: [...results.values()].filter((r) => r === 'correct').length };
    const q = deck ? deck.cards[n] : topic.quiz[n], solved = results.get(index);
    const answer = deck ? q.a : q.choices[q.correct];
    const hint = q.hint || (answer.length > 1 ? 'It starts with “' + [...answer][0] + '”.' : 'Think of the topic “' + q.topic + '”.');
    // A short answer can be recalled one word at a time. Never send the
    // words themselves with the cue, including punctuation and digits.
    const lengths = deck && !solved && answer.length <= 64 ? answer.split(/\s+/).map((word) => [...word].length) : null;
    return { ...base, question: deck ? q.q : q.question, choices: deck ? null : q.choices, wrong, solved,
      lengths, help: !solved && help && hint, feedback: solved ? (deck ? answer : answer + '. ' + q.why) : feedback };
  }
  function act(action) {
    const v = view();
    if (action === 'restart') { results.clear(); move(0); }
    else if (action === 'previous') move(index - 1);
    else if (action === 'next') {
      if (v.question && !v.solved) feedback = deck ? 'Reveal the answer first.' : 'Choose an answer or use Reveal.';
      else move(index + 1);
    } else if (action === 'quiz' && !deck) { results.clear(); move(offset); }
    else if (action === 'example' && !deck) move(offset - 1);
    else if (action === 'hint' || action === 'help') help = true;
    else if (v.question && !v.solved) {
      if (action === 'reveal') results.set(index, 'revealed');
      else if (!deck && /^answer-[012]$/.test(action)) {
        const i = Number(action.slice(-1));
        if (topic.quiz[index - offset].correct === i) results.set(index, 'correct');
        else { wrong = i; feedback = 'Try again. Check the hint and choose another answer.'; help = true; }
      }
    }
    return view();
  }
  return { view, act };
}

function narration(v) {
  if (v.done) return v.deck ? 'You reached the end of this deck.' : 'You solved ' + v.correct + ' of ' + v.count + ' questions.';
  if (!v.question) return [v.heading + '.', v.text, v.help || ''].join(' ').trim();
  if (v.solved) return (v.solved === 'correct' ? 'Correct. ' : 'Answer. ') + v.feedback;
  const options = v.choices?.map((x, i) => 'ABC'[i] + '. ' + x.replace('3/8', 'three eighths').replace('2/6', 'two sixths').replace('3/6', 'three sixths')).join('. ');
  return [v.question, options, v.feedback, v.help].filter(Boolean).join(' ');
}

module.exports = { topics, start, opening, find, command, narration };
