import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { ease } from '../ease.js';

// The page about Bob out on the desktop: it sends him out and home again, says what holds him back, and has a few of his
// moves to press. Each of them is also the sentence to say.
const MOVES = [
  ['Come out and jump around', 'desktopPlay', 'All over the screen and onto your windows'],
  ['Do a backflip', 'undo', 'Then say “higher”, “again” or “keep going”'],
  ['Play hide and seek', 'eye', 'Find me with the pointer'],
  ['Chase my mouse', 'hand', 'I jump after the pointer. I never move it'],
  ['Dance for me', 'ease', 'Or “spin”, “roll”, “wave” and “take a bow”'],
  ['Sit on the taskbar', 'window', 'Or “sit on this window”, “go to the other monitor”'],
];

export async function mount(el, { call, on, ui }) {
  const { h, head, icon, notes, button, busy, say, toast } = ui;
  const status = h('strong', { class: 'play-status', role: 'status', 'aria-live': 'polite' });
  const hint = h('p', { class: 'play-hint' });
  const press = (b, ...what) => busy(b, () => call(...what)).then(draw, (e) => toast(e.message));
  const out = button('Come out', () => press(out, 'out'), 'main'), back = button('Go home', () => press(back, 'home'), 'main');
  const picture = h('canvas'), arc = icon('M1 23 Q6 -4 23 8');
  arc.setAttribute('preserveAspectRatio', 'none');
  const preview = h('div', { class: 'play-preview', 'aria-hidden': 'true' },
    h('span', { class: 'play-arc' }, arc),
    h('div', { class: 'play-app' }, h('i'), h('i'), h('i'), picture),
    h('span', { class: 'play-pointer' }, icon('M4 2.5 20.5 14l-7 .5 3.1 6-3.7 1.6L10 16l-4.7 5Z')),
    h('div', { class: 'play-shelf' }, h('i'), h('i'), h('i')));
  let sample;
  function draw(state) {
    const { active, visible, reason, notice, less, accent } = state;
    status.textContent = !active ? 'In my bar' : visible ? 'Out on your desktop' : reason ? 'Hidden for now' : 'On my way';
    hint.textContent = notice ? notice : reason ? `I’m hidden because ${reason}. I’ll come back when that has ended.` :
      less || ease().motion === 'less' ? 'You chose less motion in my settings, so out there I’ll stay completely still.' :
        ui.calm() ? 'Windows has its animations turned off, so I’ll keep my jumps small.' :
          active ? 'Pet me, poke me, or pick me up and throw me. I go home when you say “go home”.' : 'I’ll leap onto your screen, bounce across it, and sit on your windows and the taskbar.';
    const had = document.activeElement === (active ? out : back);
    out.hidden = active;
    back.hidden = !active;
    if (had) (active ? back : out).focus(); // the keyboard goes with what has taken its place
    // A single illustration, with no animation loop or connection to the desktop.
    sample ||= new Bob(picture, { accent, size: 82, body: 0.67, still: true });
    sample.accent = accent;
    sample.draw(0);
  }
  const content = h('div', { class: 'play-home' },
    head('Desktop play', 'I come out of my bar and jump around on your screen. Each time you start me, I begin in the bar.'),
    h('section', { class: 'card play-intro' },
      h('div', { class: 'play-copy' }, status,
        h('div', {}, h('p', {}, 'Say it to me, or type it in the bar'), h('h2', {}, '“Come out of the taskbar”')),
        hint, out, back),
      preview),
    h('section', { class: 'group' }, h('h2', {}, 'Press one, or say it'),
      h('div', { class: 'says three' }, ...MOVES.map(([text, sign, why]) => say(icon(...ICONS[sign]), `“${text}”`, (e) => press(e.currentTarget, 'say', text), why)))),
    notes('While I’m out', [
      [icon(...ICONS.window), 'Keep working', 'Your clicks go through my window, except right on me. I stay off the words you’re typing. When you give me a task, I go where I’m working and answer in a bubble.'],
      [icon(...ICONS.ease), 'Quieter', 'Say “calm down” and I sit still, or “get out of the way”. Leave me alone for a few minutes and I nap.'],
    ]),
    notes('When I stay in my bar', [
      [icon(...ICONS.shield), 'Sharing, games and films', 'I stay in while a program I can detect shares your screen, and always tell you why. For a game or film in full screen I ask first, or take another monitor. “Come out anyway” brings me out over those, never over sharing. Before a private presentation, send me home.'],
      [icon(...ICONS.lock), 'Checked on this PC', 'I look at window titles and positions, the pointer, the place where you type, and what Windows says about sharing. I take no pictures of the screen and keep nothing.'],
    ]));
  draw(await call('view'));
  el.append(content);
  on(draw);
}
