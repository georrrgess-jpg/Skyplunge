// The diagrams are drawn from a handful of numbers. Text from decks goes
// through h() as plain text and never becomes a drawing or a voice command.
const mint = '#73ebbf', ice = '#84ceff', sun = '#ffcf72', paper = '#eff7ff', plum = '#cbb2ff';
function shape(name, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
const path = (d, fill, stroke = 'none', width = 2, cls = '') => shape('path', { d, fill, stroke, 'stroke-width': width, class: cls });
const line = (d, ink, width, cls) => path(d, 'none', ink, width, cls);
const dot = (cx, cy, r, fill, cls = '') => shape('circle', { cx, cy, r, fill, class: cls });
const rect = (x, y, width, height, fill, rx = 4) => shape('rect', { x, y, width, height, fill, rx });
const label = (x, y, words, fill = paper, size = 17) => shape('text', { x, y, fill, 'font-size': size, 'text-anchor': 'middle', 'font-weight': 600 }, words);
const flow = (d, arrow, color) => shape('g', {}, line(d, color, 3, 'ls-flow'), path(arrow, color));
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const sunlight = (x, y) => shape('g', { transform: 'translate(' + x + ',' + y + ')' },
  dot(0, 0, 34, '#ffcd6820'), dot(0, 0, 20, sun),
  ...many(12, (i) => shape('path', { transform: 'rotate(' + (30 * i) + ')', d: 'M0 26v6', stroke: sun, 'stroke-width': 3 })));

function leaf(board, i) {
  board.append(sunlight(58, 50), path('M0 220Q103 202 195 215T420 220V260H0Z', '#504338'),
    line('M195 199V241M195 224l-37 12M195 229l28 15M179 229l-8 16', '#d0ad82', 4),
    line('M195 212Q189 149 224 112', '#56af89', 9),
    path('M198 149Q175 52 315 35Q309 153 198 149', '#249973'),
    path('M198 149Q175 52 315 35Z', '#49c891'),
    line('M198 149L290 59M237 111l-2-30M253 95l27-1M220 129l36-2', '#b4ffbf', 3),
    path('M192 180Q124 188 110 120Q183 125 192 180', '#2ba980'),
    line('M192 180l-61-44M158 155l1-15M174 166l-26-1', mint, 3));
  if (i === 0) {
    board.append(label(57, 107, 'Light', sun), flow('M97 57L179 91', 'M187 94l-14-13-6 14Z', sun),
      flow('M105 37L203 70', 'M214 73l-14-13-6 14Z', sun),
      dot(245, 115, 8, '#cbff80', 'ls-pulse'), line('M255 118l39 42h81', paper, 1.5), label(332, 182, 'Chlorophyll'));
  } else if (i === 1) {
    board.append(label(77, 243, 'Water', ice), flow('M124 237Q188 228 182 177', 'M182 166l-9 16h17Z', ice),
      flow('M352 129L306 105', 'M297 101l12 15 6-14Z', paper), label(348, 156, 'Carbon'), label(348, 177, 'dioxide'));
  } else if (i === 2) {
    board.append(flow('M280 123Q346 123 351 76', 'M352 65l-11 16 16 2Z', ice), label(361, 45, 'Oxygen', ice),
      label(266, 193, 'Sugar', sun), path('M251 158l15-8 15 8v16l-15 8-15-8Z', '#bd8b21', sun, 2, 'ls-pulse'));
  } else {
    board.append(rect(38, 29, 344, 202, '#122639ef', 18), label(138, 72, '6 CO₂', ice), label(290, 72, '6 carbons', mint),
      ...many(6, (j) => dot(116 + j % 2 * 42, 104 + Math.floor(j / 2) * 31, 9, ice)),
      flow('M166 136h61', 'M234 136l-17-9v18Z', paper),
      ...many(6, (j) => dot(289 + Math.cos(j * Math.PI / 3) * 38, 136 + Math.sin(j * Math.PI / 3) * 38, 10, mint, 'ls-pulse')),
      label(210, 211, 'Carbon atoms in glucose'));
  }
}

function water(board, i) {
  board.append(sunlight(55, 46), path('M158 217L326 53L420 155V260H158Z', '#476886'),
    path('M282 96L326 53L369 100L339 86L317 102L312 85Z', '#cee8ff'),
    path('M112 224Q219 160 279 177T420 148V260H112Z', '#226c67'),
    path('M275 162Q342 165 283 185T185 224H146Q173 208 253 188T275 162', '#519fcf'),
    path('M0 195Q86 209 161 213T285 260H0Z', '#3179a8'), line('M21 213h45m25 15h43m-97 11h21', ice, 3),
    shape('g', { class: i === 1 ? 'ls-pulse' : '' }, dot(159, 63, 25, '#c8e4ff'), dot(197, 48, 38, paper), dot(238, 53, 29, '#deefff'),
      rect(157, 56, 118, 32, '#c8e4ff', 16)));
  if (i === 0 || i === 3) {
    for (const x of [63, 94, 125]) board.append(flow('M' + x + ' 182q-13-22 0-39t2-36', 'M' + (x + 1) + ' 96l-8 18h16Z', sun));
    if (!i) board.append(label(83, 222, 'Evaporation'));
  }
  if (i === 1 || i === 3) {
    board.append(flow('M99 125Q95 65 129 62', 'M139 61l-18-7 2 17Z', ice));
    if (i === 1) board.append(label(198, 65, 'Condense', '#143853'), ...many(7, (j) => dot(144 + 16 * j, 110 + j % 2 * 17, 5, ice, 'ls-pulse')));
  }
  if (i >= 2) {
    board.append(...many(6, (j) => line('M' + (170 + 19 * j) + ' 101l-16 57', ice, 4, 'ls-flow')),
      flow('M325 182Q306 210 222 215', 'M210 215l18-10-1 18Z', mint), label(354, 223, 'Runoff', mint));
    if (i === 2) board.append(label(198, 63, 'Rain', '#143853'));
  }
}

function fractions(board, i, value) {
  const n = i === 3 ? 8 : 4, k = value ?? (i === 0 ? 0 : n / 2);
  const bar = (y, count, shaded) => {
    const w = 344 / count;
    board.append(...many(count, (j) => rect(38 + w * j, y, w - 3, 42, j < shaded ? mint : '#435d77', 5)));
  };
  board.append(label(210, 44, i === 0 ? '4 equal parts' : k + ' of ' + n + ' parts', paper, 21));
  bar(68, n, k);
  if (i < 2) {
    board.append(...many(n, (j) => label(38 + (j + 0.5) * 344 / n, 96, '¼', j < k ? '#153343' : paper, 22)));
    if (i === 0) board.append(line('M38 129v11h341v-11', ice, 2), label(210, 177, '1 whole', ice, 21));
    else board.append(label(210, 166, k, mint, 28), line('M185 179h50', paper, 2), label(210, 212, n, ice, 28),
      label(111, 164, 'Numerator', mint), label(108, 211, 'Denominator', ice));
  } else {
    bar(148, 2, 1);
    board.append(line('M209 54v152', sun, 2, 'ls-flow'), label(210, 232, k + '/' + n + (k === n / 2 ? '  =  ' : k > n / 2 ? '  >  ' : '  <  ') + '1/2', paper, 25));
  }
}

function slope(board, i, value) {
  const start = i === 3 ? 3 : 1, end = value ?? (i === 3 ? 1 : 3);
  const y = (n) => 214 - n * 40;
  for (let n = 0; n <= 6; n++) {
    board.append(line('M' + (82 + n * 40) + ' 14v200', '#476079', 1), label(82 + n * 40, 237, n, paper, 14));
    if (n <= 5) board.append(line('M82 ' + y(n) + 'h240', '#476079', 1), label(66, y(n) + 5, n, paper, 14));
  }
  board.append(line('M82 14v200h240', paper, 2), line('M122 ' + y(start) + 'L282 ' + y(end), mint, 4),
    line('M122 ' + y(start) + 'H282', sun, 3, 'ls-flow'), label(202, y(start) + (end >= start ? 24 : -10), 'Run 4', sun));
  if (i > 0) board.append(line('M282 ' + y(start) + 'V' + y(end), ice, 3, 'ls-flow'), label(356, (y(start) + y(end)) / 2 + 5, 'Rise ' + (end - start), ice));
  board.append(dot(122, y(start), 6, paper), dot(282, y(end), 6, paper));
  if (i > 1) board.append(rect(93, 20, 171, 31, '#122639'), label(179, 42, 'Slope = ' + ((end - start) / 4), mint));
}

function matter(board, i) {
  function box(x, w, phase) {
    board.append(rect(x, 47, w, 154, '#2d485e', 14), rect(x + 3, 50, w - 6, 148, '#13263a', 12));
    const gap = Math.min(30, (w - 32) / 3);
    for (let j = 0; j < 12; j++) {
      const col = j % 4, row = Math.floor(j / 4), gas = phase === 2, liquid = phase === 1;
      const cx = gas ? x + 27 + col * (w - 56) / 3 : x + w / 2 + (col - 1.5) * gap + (liquid && row === 1 ? 5 : 0);
      const cy = gas ? 78 + row * 46 + (col % 2) * 6 : 176 - row * (liquid ? 24 : 30);
      const ball = dot(cx, cy, gas ? 8 : 10, [plum, ice, mint][phase], 'ls-particle ls-phase-' + phase);
      ball.style.animationDelay = (-0.37 * j) + 's';
      board.append(ball);
    }
    board.append(label(x + w / 2, 229, ['Solid', 'Liquid', 'Gas'][phase]));
  }
  if (i < 3) box(56, 308, i);
  else {
    box(19, 154, 2);
    box(247, 154, 1);
    board.append(flow('M182 120h47', 'M239 120l-17-9v18Z', sun), label(210, 29, 'Cooling', sun));
  }
}
const pictures = { photosynthesis: leaf, water, fractions, slope, matter };
function picture(id, index, value, alt) {
  const svg = shape('svg', { viewBox: '0 0 420 260', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    ...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': 'true' }) });
  pictures[id](svg, index, value);
  return svg;
}

export async function mount(el, { call, on, ui, go }) {
  const { h, button } = ui, state = await call('here'), session = state.session;
  const stage = h('div', { class: 'lesson-studio' });
  const report = h('div', { class: 'ls-report', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  let ended = false, waiting = false, paused = false, revision = -1;
  el.append(ui.head('Visual lessons', 'Try a diagram, work through an example, then check what stuck.'), stage, report);
  const text = (words) => h('p', {}, words);
  const heading = (words) => h('h2', { tabindex: '-1' }, words);
  const short = (words) => h('span', { class: 'ls-short' }, words);
  const row = (...children) => h('div', { class: 'ls-row' }, ...children);
  async function request(method, args, origin) {
    if (waiting || ended) return;
    waiting = true;
    try {
      const value = await call(method, args);
      if (ended) return;
      if (method === 'read') {
        if (!value) ui.toast('Bob is busy or muted. Try Read aloud again when he’s ready.');
      } else if (value?.session === session) draw(value, origin);
    } catch (e) {
      if (!ended) ui.toast(e.message);
    } finally { waiting = false; }
  }
  const action = (key, words, style = '') => {
    const b = button(words, () => ['quiet', 'read'].includes(key) ? request(key, session) : request('act', { session, action: key }, key), style);
    b.dataset.act = key;
    return b;
  };
  function library({ topics, decks }) {
    const choices = topics.map(({ id, title, subject, goal }) =>
      h('button', { class: 'ls-topic', 'data-lesson': id, onclick: () => request('select', { session, id }, 'select') },
        h('span', { class: 'ls-picture' }, picture(id, id === 'water' ? 3 : 2)),
        h('span', { class: 'ls-copy' }, short(subject), h('strong', {}, title), h('span', {}, goal))));
    const more = h('button', { class: 'ls-topic ls-more', onclick: () => go('lab') },
      h('span', { class: 'ls-copy' }, short('More topics'), h('strong', {}, 'Open Discover →'), h('span', {}, 'Explore other models and simulations.')));
    const cards = h('section', { class: 'card ls-decks' }, h('div', {}, h('h3', {}, 'Practice with your cards'),
      text(decks.length ? 'Say “Practice deck one” or choose a deck. Your review dates stay the same.' : 'Make a deck in Study and come back to practice it here.')));
    if (decks.length) {
      const select = h('select', { class: 'input', 'aria-label': 'Study deck' }, ...decks.map((d, i) => h('option', { value: d.id }, (i+1) + '. ' + d.name + ' (' + d.count + ')')));
      cards.append(row(select, button('Practice', () => request('select', { session, deck: select.value }, 'select'))));
    } else cards.append(button('Open Study', () => go('study')));
    return [h('div', { class: 'ls-list-head' }, heading('Choose a topic'), text('Say “Teach me photosynthesis visually”')),
      h('div', { class: 'ls-grid' }, choices, more), cards];
  }
  function diagram(v) {
    const board = h('div', { class: 'ls-picture' }, picture(v.id, v.index, null, v.heading + '. ' + v.text));
    const figure = h('div', { class: 'ls-figure' }, board);
    if (v.index >= 2 && (v.id === 'slope' || v.id === 'fractions')) {
      const bar = v.id === 'fractions', n = bar ? (v.index === 3 ? 8 : 4) : 5;
      const initial = bar ? n / 2 : v.index === 3 ? 1 : 3;
      const input = h('input', { type: 'range', min: '0', max: String(n), value: String(initial) });
      const result = h('output', { 'aria-live': 'polite' });
      function update() {
        const num = Number(input.value);
        const words = bar ? num + '/' + n + (num === n / 2 ? ' is half' : num > n / 2 ? ' is more than half' : ' is less than half')
          : 'Slope = ' + ((num - (v.index === 3 ? 3 : 1)) / 4);
        input.setAttribute('aria-valuetext', bar ? words : 'Height ' + num + ', ' + words);
        board.replaceChildren(picture(v.id, v.index, num, words));
        result.textContent = words;
      }
      update();
      input.oninput = update;
      figure.append(h('label', { class: 'ls-slider' }, bar ? 'Try shading pieces' : 'Move the end point', input),
        row(result, button('Reset', () => { input.value = String(initial); update(); }, 'quiet')));
    }
    return figure;
  }
  function sessionView(v) {
    const n = v.index - v.offset + 1, example = v.index === v.offset - 1;
    const top = h('div', { class: 'ls-bar' }, action('topics', '‹ Topics', 'quiet'), h('strong', {}, v.title),
      !v.done && row(action('read', 'Read aloud'), action('quiet', 'Stop reading', 'quiet')));
    const bar = h('progress', { value: v.done ? 1 : (v.index + 1) / (v.offset + v.count), max: 1, 'aria-label': 'Lesson progress' });
    const board = h('section', { class: 'lesson-board card' }, bar);
    const previous = action('previous', 'Previous'), next = action('next', 'Next step', 'main');
    previous.disabled = v.index === 0;
    const tools = row(previous);
    if (v.done) {
      board.append(h('div', { class: 'ls-end' }, short(v.deck ? 'Deck complete' : 'Lesson complete'),
        heading(v.deck ? 'You reviewed ' + v.count + (v.count === 1 ? ' card' : ' cards') : 'You solved ' + v.correct + ' of ' + v.count + ' questions'),
        text(v.deck ? 'Your Study schedule is unchanged.' : v.correct === v.count ? 'Try explaining the idea in your own words.' : 'Revisit the worked example, then try the questions again.'),
        row(action('restart', 'Start over'), !v.deck && action('quiz', 'Retry quiz'), action('topics', 'Choose another', 'main'))));
    } else if (v.question) {
      const card = h('div', { class: 'ls-question' }, short((v.deck ? 'Card ' : 'Question ') + n + ' of ' + v.count), heading(v.question));
      if (v.choices) {
        const answers = v.choices.map((choice, i) => {
          const b = action('answer-' + i, choice, 'ls-option');
          b.prepend(h('b', {}, 'ABC'[i]));
          b.disabled = !!v.solved;
          if (i === v.wrong && !v.solved) b.classList.add('ls-incorrect');
          return b;
        });
        card.append(h('div', { class: 'ls-options' }, answers));
      } else if (!v.solved) {
        card.append(text('Recall the answer before turning the card.'));
        if (v.lengths) card.append(h('div', { class: 'ls-mask', role: 'img', 'aria-label': 'Characters in each word, in order. ' + v.lengths.join(', ') },
          v.lengths.map((length) => h('span', {}, many(length, () => h('i'))))));
      }
      if (v.help && !v.solved) card.append(h('p', { class: 'ls-help' }, v.help));
      if (v.feedback) card.append(h('div', { class: 'lesson-feedback', tabindex: '-1' },
        v.solved && h('strong', {}, v.solved === 'correct' ? 'Correct' : 'Answer'), text(v.feedback)));
      if (v.solved) {
        next.textContent = n === v.count ? 'Finish' : v.deck ? 'Next card' : 'Next question';
        tools.append(next);
      } else tools.append(action('hint', 'Hint'), action('reveal', 'Reveal', v.deck ? 'main' : ''));
      board.append(card, tools);
    } else {
      const copy = h('div', { class: 'ls-explain' }, short(example ? 'Worked example' : 'Step ' + (v.index + 1) + ' of ' + (v.offset - 1)), heading(v.heading),
        text(v.text), v.help ? h('p', { class: 'ls-help' }, v.help) : action('help', 'Help more'));
      board.append(h('div', { class: 'ls-stage' }, diagram(v), copy));
      if (!example && v.index < v.offset - 2) tools.append(action('example', 'Give an example', 'quiet'));
      if (!example) {
        tools.append(action('quiz', 'Quiz me'));
        if (v.index === v.offset - 2) next.textContent = 'Worked example';
        tools.append(next);
      } else tools.append(action('quiz', 'Quiz me', 'main'));
      board.append(tools);
    }
    const tip = text(v.done ? '' : v.solved ? (v.deck ? 'Say “next card”.' : 'Say “next question”.') : v.deck ? 'Say “hint” or “reveal”.' : v.question ? 'Say “option B”, “hint” or “reveal”.' : 'Say “next step”, “help more” or “quiz me”.');
    if (!v.question && !v.done) {
      const toggle = button(paused ? 'Resume motion' : 'Pause motion', () => {
        paused = !paused;
        stage.classList.toggle('ls-paused', paused);
        toggle.textContent = paused ? 'Resume motion' : 'Pause motion';
      }, 'quiet ls-toggle');
      return [top, board, row(tip, toggle)];
    }
    return [top, board, tip];
  }
  function draw(value, origin) {
    if (value.expired) {
      ended = true;
      report.textContent = '';
      stage.replaceChildren(text('Your account changed. Reopen Visual lessons to start a new session.'), button('Reopen Visual lessons', () => go('lessons')));
      return;
    }
    if (value.revision < revision) return;
    revision = value.revision;
    const v = value.lesson;
    stage.replaceChildren(...(v ? sessionView(v) : library(value)));
    if (!origin) return;
    const feedback = stage.querySelector('.lesson-feedback'), focus = feedback || stage.querySelector('h2');
    if (origin !== 'voice' || el.contains(document.activeElement) || document.activeElement === document.body) focus?.focus();
    report.textContent = v?.help || (v?.solved ? v.feedback : '');
  }
  on((value) => { if (!ended && value?.session === session) draw(value, 'voice'); });
  draw(state);
  return () => {
    ended = true;
    call('leave', session).catch(() => {});
  };
}
