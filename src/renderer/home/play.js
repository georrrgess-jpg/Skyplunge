import { Bob } from '../bob.js';
import { ICONS } from '../icons.js';

// This page explains the invitation. Its only action can end a visit.
export async function mount(el, { call, on, ui }) {
  const { h, head, icon, notes, button, busy, toast } = ui;
  const status = h('strong', { class: 'play-status', role: 'status', 'aria-live': 'polite' });
  const hint = h('p', { class: 'play-hint' });
  const back = button('Go home', async () => {
    try { draw(await busy(back, () => call('home'))); }
    catch (e) { toast(e.message); }
  }, 'main');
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
    status.textContent = !active ? 'In the bar · Off' : visible ? 'On your desktop' : reason ? 'Hidden for now' : 'Checking the desktop';
    hint.textContent = notice ? notice : reason ? 'I’m hidden because ' + reason + '. I’ll come back when it clears.' :
      (less || ui.calm()) ? 'Reduced motion is on. I’ll stay completely still on your desktop.' :
        'I’ll sit on the taskbar, hop onto title bars and look at your pointer. Close the window under me to see how I land.';
    back.hidden = !active;
    // A single illustration, with no animation loop or connection to the desktop.
    sample ||= new Bob(picture, { accent, size: 82, body: 0.67, still: true });
    sample.accent = accent;
    sample.draw(0);
  }
  const content = h('div', { class: 'play-home' },
    head('Desktop play', 'Invite Bob out of the bar for one visit. Each time you start Bob, play is off.'),
    h('section', { class: 'card play-intro' },
      h('div', { class: 'play-copy' }, status,
        h('div', {}, h('p', {}, 'Say to Bob or type in the bar'), h('h2', {}, '“Come out and play”')),
        hint,
        h('p', {}, 'Say ', h('b', {}, '“Go home”'), ' to end the visit.'), back),
      preview),
    notes('Try these while I’m out', [
      [icon(...ICONS.window), '“Sit on the taskbar”', 'I’ll stay there between tasks. Say “Roam around” to let me explore again.'],
      [icon(...ICONS.ease), '“Do a backflip”', 'Try “Jump around the screen” or “Do a little dance”. Each move ends on its own.'],
    ]),
    notes('While I’m out', [
      [icon(...ICONS.window), 'Keep working', 'Click right through me. When you give me a task, I’ll go where I’m working.'],
      [icon(...ICONS.ease), 'Less motion', 'If you turn off animations in Windows or choose less motion in Bob, I stay still.'],
    ]),
    notes('When I step away', [
      [icon(...ICONS.shield), 'Games, calls and sharing', 'I hide for full screen, games, calls and screen sharing I can detect. Some meeting apps keep me hidden until you close them. For a private presentation, send me home first.'],
      [icon(...ICONS.lock), 'Checked on this PC', 'Play uses window titles and positions, the pointer and Windows capture indicators. It takes no screenshots and saves no activity.'],
    ]));
  draw(await call('view'));
  el.append(content);
  on(draw);
}
