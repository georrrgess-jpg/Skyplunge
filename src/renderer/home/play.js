// Play: Bob out on the desktop, with a button for each thing he does there, and his help when one is stuck in a game.
import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';
import { ease } from '../ease.js';
import { games } from './sidekick.js';

/** Each of them is also the sentence to say. Pressed while he is in his bar, he comes out for it. */
const MOVES = [
  ['Do a backflip', 'undo', 'Then say “higher” or “again”'],
  ['Play hide and seek', 'eye', 'Find me with your pointer'],
  ['Chase my mouse', 'bolt', 'I jump after it and never move it'],
  ['Dance for me', 'sound', 'Or “spin” and “roll”'],
  ['Sit on the taskbar', 'window', 'Or “sit on this window”'],
  ['Wave at me', 'hand', 'Or “take a bow”'],
];

export async function mount(el, { call, on, ui, ask, go }) {
  const { h, head, icon, notes, section, fold, tool, tools, button, busy, toast } = ui;
  const status = h('strong', { class: 'play-status', role: 'status', 'aria-live': 'polite' });
  const title = h('h2', {}), hint = h('p', { class: 'play-hint' });
  const press = (b, ...what) => busy(b, () => call(...what)).then(draw, (e) => toast(e.message));
  const out = button('Come out', () => press(out, 'out'), 'main'), back = button('Go home', () => press(back, 'home'), 'main');
  const picture = h('canvas');
  const preview = h('div', { class: 'play-preview', 'aria-hidden': 'true' },
    h('div', { class: 'play-app' }, h('i'), h('i'), h('i'), picture),
    h('span', { class: 'play-pointer' }, icon('M4 2.5 20.5 14l-7 .5 3.1 6-3.7 1.6L10 16l-4.7 5Z')),
    h('div', { class: 'play-shelf' }, h('i'), h('i'), h('i')));
  let sample;
  function draw(state) {
    const { active, visible, reason, notice, less, accent } = state;
    status.textContent = !active ? 'In my bar' : visible ? 'Out on your desktop' : reason ? 'Hidden for now' : 'On my way';
    title.textContent = active ? 'Say “go home” when you’ve had enough' : 'Say “come out and play”';
    hint.textContent = notice ? notice : reason ? `I’m hidden because ${reason}. I’ll come back when that has ended.` :
      less || ease().motion === 'less' ? 'You chose less motion in my settings, so out there I’ll stay completely still.' :
        ui.calm() ? 'Windows has its animations turned off, so I’ll keep my jumps small.' :
          active ? 'Pet me, poke me, or pick me up and throw me. Your clicks still go to your windows.' : 'I leap onto your screen, bounce around, and sit on your windows while you work.';
    const had = document.activeElement === (active ? out : back);
    out.hidden = active;
    back.hidden = !active;
    if (had) (active ? back : out).focus(); // the keyboard goes with what has taken its place
    // A single illustration, with no animation loop or connection to the desktop.
    sample ||= new Bob(picture, { accent, size: 82, body: 0.67, still: true });
    sample.accent = accent;
    sample.draw(0);
  }
  const moves = MOVES.map(([text, sign, why]) => {
    const it = tool({ sign: ICONS[sign], title: text, text: why, open: () => press(it.querySelector('button'), 'say', text) });
    return it;
  });
  const help = await games({ ask, ui, go }).catch(() => null); // he can come out all the same
  el.append(h('div', { class: 'play-home' },
    head('Play', 'I keep you company on your desktop, and help when a game has you stuck.'),
    h('section', { class: 'card play-intro' }, h('div', { class: 'play-copy' }, status, title, hint, out, back), preview),
    section('What shall I do?', { text: 'Press one, or say it to me at any time.' }, tools(...moves)),
    help?.el,
    fold('How it works',
      notes('On your desktop', [
        [icon(...ICONS.window), 'You keep working', 'I stay off the words you’re typing. When you give me a task, I go where I’m working. Say “calm down” and I sit still.'],
        [icon(...ICONS.shield), 'When I stay in my bar', 'While a program shares your screen, always. For a game or film in full screen I ask first. “Come out anyway” brings me out over those, never while you’re sharing.'],
        [icon(...ICONS.lock), 'What I look at', 'Where your windows and your pointer are, and whether your screen is being shared. I take no pictures of your screen for this, and keep nothing.'],
      ]), help?.about)));
  draw(await call('view'));
  on((data) => (data?.games ? help?.refresh() : draw(data)));
  return help?.leave;
}
