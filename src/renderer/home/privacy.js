// What stays on this PC, what goes to OpenAI and when, and who else hears of something. First as it is set just now,
// each with the way to change it. The facts are those of the README; what is added to him belongs here as well.
import { ICONS } from '../icons.js';

const EAR = {
  on: ['On, I’m awake', 'What is said near this PC goes to OpenAI to be written down, also when it was not meant for me. Muted or resting, I send nothing.'],
  muted: ['Off, I’m muted', 'Nothing from it is sent or kept until you unmute me.'],
  name: ['Only for my name', 'This PC listens for “Hey Bob” by itself. No sound leaves it until I think I heard my name.'],
  off: ['Off, I’m resting', 'It comes on when you wake me.'],
};
const HERE = [
  ['changes', 'Compare files', 'I align both documents locally. Leaving the page clears the working comparison. Copies you saved stay where you put them.'],
  ['manuscript', 'Long documents', 'I map your file here and keep encrypted checkpoints for paused jobs. Remove a job to forget the checkpoint. Your original and any exported copies stay intact.'],
  ['programs', 'Program guides', 'I can learn visible controls during a job in an unfamiliar program. Turn off automatic reading or delete a guide in Program guides. Opening controls for a tour needs a separate choice.'],
  ['browserlink', 'Browser link', 'The extension checks each site. I keep daily read counts by site and values you explicitly ask me to remember. Use Browser link to clear them or reset access.'],
  ['paperwork', 'My details', 'I encrypt the entries you save with your Windows account. You can review, remove or clear them in Paperwork. On a web form the site can see values as soon as they are filled in.'],
  ['guard', 'Scam guard', 'Off until you turn it on. Automatic checks run on this PC. Missing a warning does not rule out a scam.'],
  ['sidekick', 'Game notes', 'Your progress, build and earlier clues stay together by game on this PC. You can clear notes in Game sidekick.'],
  ['desktopPlay', 'Desktop play', 'Only on request. I use the positions of windows and your pointer to find a place to sit. Say “go home” to stop.'],
  ['evidence', 'Evidence tables', 'I keep file paths, chosen columns, results, short quotes and your review marks in your local profile. Remove a table to clear its saved data. Originals and exported copies stay put.'],
  ['key', 'Your OpenAI key', 'Encrypted with your Windows account. Not even this window gets to see it.'],
  ['memory', 'What I know about you', 'Memory, what I learned from your corrections, and your skills.'],
  ['folder', 'Your documents', 'I keep a list of the words in them on this PC. Searching it sends nothing.'],
  ['history', 'What I did, and what you had open', 'My history with its copies for undoing, and Rewind, if you switch it on.'],
  ['tasks', 'Tasks, widgets, cards and rules', 'With everything in them, and the ways through a program that I found.'],
  ['clapper', 'Tutorials', 'A picture for each step you filmed. Boxes for passwords are painted over before it is saved.'],
  ['lock', 'Passwords and sign-ins', 'Encrypted with your Windows account. Those of my own browser stay apart from yours.'],
];
const OUT = [
  ['changes', 'Explain changes', 'Review excerpts from up to ten changes before sending them for an explanation. The comparison and email draft work locally.'],
  ['manuscript', 'Document editing', 'After approval I send relevant passages, a compact map and nearby context to OpenAI. Review the cost and scope first.'],
  ['programs', 'Program guidance', 'When a guide is enabled, relevant controls can go with the task. Include your own terms or notes only if you want them shared.'],
  ['browserlink', 'Browser help', 'Local searches and summaries use this PC. A combined online summary sends short excerpts and titles. A normal AI task can include the page text and control names it reads.'],
  ['paperwork', 'Unclear form labels', 'Only when you ask for help matching them. Paperwork sends eligible labels alone. It leaves your answers and your details card on this PC.'],
  ['guard', 'A closer look at a warning', 'Review what would go to OpenAI before you send it. This step is optional.'],
  ['translation', 'Window translation', 'I send the words to translate. Pictures stay here. Keep going follows changes in one window and reuses cached translations.'],
  ['sidekick', 'Game clues', 'When you ask for visual help I can send one picture of your game and relevant notes to OpenAI, and search for guidance on the web.'],
  ['evidence', 'Help with missing values', 'Only if you choose Send excerpts. I send the displayed columns and text to OpenAI for one document at a time.'],
  ['camera', 'One camera photo', 'Only when you press Send. I share the still photo you reviewed and your question. Leaving Camera clears my local preview.'],
  ['review', 'A request you want to preview', 'For a complex plan I may send the words of the request to OpenAI. I keep the checklist on this PC.'],
  ['eye', 'Pictures of your screen', 'While I work on something you asked for. Never while I rest.'],
  ['page', 'Text I read for you', 'The page, mail, document or sheet a request is about, and the names of your open windows and tabs.'],
  ['mic', 'Your voice', 'While I’m awake, not muted and not dozing, also what others say nearby. In a natural conversation, what is said goes there as you speak.'],
  ['memory', 'A few lines that fit', 'Of what I remember, your files or Rewind, only the few that fit your question.'],
  ['brush', 'What you ask me to draw', 'The words, and the picture I am to change. One you copied goes only after your yes.'],
  ['sound', 'What I say aloud', 'Only with my natural voice. The Windows voice works on this PC.'],
];
const OTHERS = [
  ['guard', 'Domain registration', 'To look up a registration date I show you the domain and the registry that would receive it. I wait for your permission.'],
  ['sun', 'Open-Meteo', 'The name of a town, for the weather.'],
  ['chart', 'ESPN and the BBC', 'Which team or league, or which kind of headlines.'],
  ['page', 'Wikipedia', 'The main words of a question an encyclopedia can answer, never one about you.'],
  ['layout', 'Wikimedia Commons and Openverse', 'What you want to see pictures of, and the name of a thing when an explanation shows a photo of it. They don’t learn who asks.'],
  ['plug', 'What you connect', 'Your mail, calendar and apps, to do there what you ask.'],
  ['globe', 'Websites', 'Those I open for you, in your browser or in mine.'],
  ['gift', 'GitHub', 'Once a day the question which version of me is the newest.'],
];

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, row, button, group, notes } = ui, sign = (name) => icon(...ICONS[name]);
  const change = (page, part, text = 'Change') => button(text, () => go(page, part), 'quiet');
  const tag = (text, good) => h('span', { class: `tag${good ? ' good' : ''}` }, text);

  const now = group('Right now');
  function draw(v) {
    const [ear, about] = EAR[v.ear], held = [];
    const keeps = (x, icon_, title, sub, state, act) => x && held.push(row({ mark: sign(icon_), title, sub, acts: [state, act] }));
    keeps(v.memory, 'memory', 'Memory', v.memory.on ? (v.memory.count ? `${v.memory.count === 1 ? 'One thing' : `${v.memory.count} things`} I know about you, on this PC.` : 'I keep what you ask me to remember, on this PC.') : 'I keep nothing new and use none of it.', tag(v.memory.on ? 'On' : 'Off', v.memory.on), change('memory', '', 'View'));
    keeps(v.files, 'folder', 'Search in your files', v.files.on ? 'The words in your documents are listed on this PC.' : 'I read none of your documents ahead of time.', tag(v.files.on ? 'On' : 'Off', v.files.on), change('files', '', 'View'));
    keeps(v.rewind, 'rewind', 'Rewind', v.rewind.on ? `What you had open, kept for ${v.rewind.days} days, encrypted, on this PC.` : 'I don’t note what you have open.', tag(v.rewind.on ? 'On' : 'Off', v.rewind.on), change('rewind', '', 'View'));
    keeps(v.history, 'history', 'History', v.history.days ? `What I did, kept for ${v.history.days === 1 ? 'a day' : `${v.history.days} days`} on this PC.` : 'Nothing is written down.', tag(v.history.days ? 'On' : 'Off', !!v.history.days), change('history', '', 'View'));
    keeps(v.connections, 'plug', 'Connected accounts', v.connections.count ? 'I read or write there only for something you asked.' : 'I have no way into your mail, calendar or apps.', tag(String(v.connections.count || 'None'), v.connections.count > 0), change('connections', '', 'View'));
    now.lastChild.replaceChildren(
      row({ mark: sign('mic'), title: `Microphone: ${ear.toLowerCase().replace('i’m', 'I’m')}`, sub: about, acts: [change('settings', 's-wake')] }),
      row({ mark: sign('eye'), title: v.working ? 'Screen: I see it, for your job' : 'Screen: I don’t see it', sub: 'I take pictures of it when you ask for something, and stop when it is done.' }),
      row({ mark: sign('shield'), title: v.approval === 'never' ? 'I don’t ask before I act' : v.approval === 'always' ? 'I ask before every step' : 'I ask before I send, buy or delete', sub: v.approval === 'never' ? 'You switched that off. I would send or delete without checking with you.' : 'A second check on this PC looks at the button I am about to press.', acts: [change('settings', 'approval')] }),
      ...held);
  }

  const list = (title, sub, area, all) => {
    const g = h('section', { class: 'group ledger' }, h('h2', {}, title), h('p', { class: 'note' }, sub), h('div', { class: 'card' }, ...all.map(([name, what, text]) => row({ mark: sign(name), title: what, sub: text }))));
    g.dataset.area = area;
    return g;
  };
  el.append(
    ui.head('Privacy', 'What stays on this PC, what goes to OpenAI and when, and what you can switch off.'),
    now,
    h('div', { class: 'columns' },
      list('Stays on this PC', 'For your Windows account. I have no server of my own.', 'privacy', HERE),
      list('Goes to OpenAI', 'With your own key, for what you ask of me.', 'crew', OUT)),
    group('Who else hears of something', ...OTHERS.map(([name, title, text]) => row({ mark: sign(name), title, sub: text }))),
    notes('Good to know', [
      [sign('shield'), 'What I never do', 'Type into boxes that Windows marks as passwords, or control programs that run as administrator.'],
      [sign('eye'), 'What to watch for', 'InPrivate and private windows are left out of what I name. Chrome does not mark its incognito windows, so I can’t tell those apart. Mute me or let me rest when it matters.'],
      [sign('check'), 'Nobody is perfect', 'Asking first is my rule, and this PC checks on it, but neither is perfect. Look over what I do around anything important.'],
    ]),
    h('p', { class: 'note' }, 'What OpenAI does with what it gets is up to its own rules for the API. ', h('button', { class: 'link', onclick: () => call('openai') }, 'Read them')));
  draw(await call('view'));
  on(async () => {
    const v = await call('view').catch(() => null);
    if (v) draw(v);
  });
}
