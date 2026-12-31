// What stays on this PC, what goes to OpenAI and when, and who else hears of something. First as it is set just now,
// each with the way to change it, then one list at a time. The facts are those of the README; what is added to him belongs
// here as well.
import { ICONS } from '../icons.js';

const EAR = {
  on: ['On, I’m awake', 'What is said near this PC goes to OpenAI to be written down, also when it was not meant for me. Muted or resting, I send nothing.'],
  muted: ['Off, I’m muted', 'Nothing from it is sent or kept until you unmute me.'],
  name: ['Only for my name', 'This PC listens for “Hey Bob” by itself. No sound leaves it until I think I heard my name.'],
  off: ['Off, I’m resting', 'It comes on when you wake me.'],
};
/** What everybody has to do with stands first, and what only comes with a single tool stands below it. */
const HERE = [
  ['key', 'Your OpenAI key', 'Encrypted with your Windows account. Even this window never sees it.'],
  ['memory', 'What I know about you', 'What you asked me to remember, what I learned from your corrections, and your skills.'],
  ['folder', 'Your documents', 'I keep a list of the words in them. Searching it sends nothing.'],
  ['history', 'What I did, and what you had open', 'My history with its copies for undoing, and Rewind if you turn it on.'],
  ['tasks', 'Tasks, widgets, cards and rules', 'With everything in them.'],
  ['calendar', 'Your calendar here', 'The events you give me, encrypted. A connected calendar never gets them.'],
  ['writing', 'Your phrases and your style', 'Encrypted with your Windows account, like the sentences I learn while you write.'],
  ['proof', 'What the proofreader reads', 'The paragraph you are in, only while you are in it. I keep the words you taught me, encrypted, and never the text.'],
  ['templates', 'Your templates', 'Plain files in Documents, Bob, Templates. The letters you type are compared with your marks in memory and forgotten at once.'],
  ['templates', 'Texts you write again and again', 'To notice them I read the field when you pause. I keep numbers made from its words, never the words, for 30 days.'],
  ['lock', 'Passwords and sign-ins', 'Encrypted with your Windows account. My own browser keeps its sign-ins apart from yours.'],
];
const HERE_TOOLS = [
  ['changes', 'Compare two versions', 'I compare them here and forget the comparison when you leave the page. Copies you saved stay.'],
  ['manuscript', 'Review a long text', 'I map your file here. A paused job is kept encrypted until you remove it. Your file stays as it is.'],
  ['comments', 'Work through comments', 'I read the document here and keep nothing of it. Your file stays as it is.'],
  ['doctor', 'Check a spreadsheet', 'I read the workbook here and keep nothing of it. Your file stays as it is.'],
  ['pdf', 'Work on a PDF', 'I work on a copy in memory and forget it when you leave the page. Your signature is encrypted, and I ask before I use it.'],
  ['programs', 'Programs I know', 'Where a program keeps its buttons, once you said that I may look around. You can forget each one.'],
  ['keys', 'Quicker ways', 'If you turn it on: which buttons you press in some programs, and how often. Never what you write or which file.'],
  ['browserlink', 'Browser link', 'How often I read on each site today, and values you asked me to remember. You can clear both.'],
  ['paperwork', 'My details for forms', 'Encrypted with your Windows account. Once I fill in a web form, the site can see what is in it.'],
  ['carry', 'Ways to carry over', 'Which field goes where, and the category you use for a sender. Encrypted, without the values of your papers. You can delete each one.'],
  ['guard', 'Check a link', 'I check links and pages here. I can miss a scam, so stay careful.'],
  ['evidence', 'Table from files', 'Results, short quotes and your marks. Remove a table and they are gone. Your files stay.'],
  ['sidekick', 'Game notes', 'Your progress, your character and earlier clues, game by game. You can forget each of them.'],
  ['video', 'Videos', 'The captions of a video stay in memory until you close its tab. I never save the video. What I learned from a tutorial is a skill you can delete.'],
  ['marks', 'Mark what matters', 'Which sentences I marked, by number, encrypted, so that coming back is free. The text itself is not kept. You can forget each one.'],
  ['pc-doctor', 'PC Doctor', 'Crash notices and the result of a trial stay encrypted on this PC. Forget them in PC Doctor.'],
  ['trips', 'Trip Keeper', 'Your saved itineraries are encrypted on this PC. Removing a trip stops its alerts.'],
  ['detective', 'Number Detective', 'Saved questions stay encrypted on this PC. Source files and answers are not saved here.'],
  ['compare-tabs', 'Compare tabs', 'Saved comparisons and optional price alerts. You can remove them on the comparison page.'],
  ['webtable', 'Table from a website', 'Your saved lists with their last rows, so that I can say what is new. You can delete each one.'],
  ['goals', 'Goals', 'What you want to get done, its steps and what I found for it, encrypted with your Windows account. You can forget each goal. One from a private session is never saved.'],
  ['aides', 'AI projects', 'The steps, what you decided and the answers you brought back. You can delete each project. One from a private session is never saved.'],
  ['studio', 'Things I made', 'How I made each of them, with copies of what you gave me for it, so that I can change it later. You can delete each one in the Studio. The things themselves stay yours.'],
  ['check', 'My verdicts and your taste', 'What I thought of something, small pictures of it, and what you said you like. Encrypted with your Windows account. You can delete all of it.'],
  ['prompt', 'Your code projects', 'Which folders I worked in, and what I may start there without asking. None of your code.'],
  ['clapper', 'Tutorials', 'A picture for each step you filmed. I paint over password boxes before I save it.'],
  ['ear', 'Whether you mean me', 'While somebody speaks I look at which programs make sound or use a microphone, by name and loudness, to tell whether you talk to me. From “I wasn’t talking to you” and “yes, you” I keep a dozen numbers, no words and no voice. “Forget what you learned about when I talk to you” deletes them.'],
  ['ring', 'Ring at your mouse', 'I look at what is under your pointer only when you open it, and I count which places you use. Settings has a button that deletes the counts.'],
  ['desktopPlay', 'Play', 'When you call me out, I look where your windows and your pointer are to find a place to sit.'],
];
const OUT = [
  ['mic', 'Your voice', 'While I’m awake and not muted, also what others say nearby.'],
  ['sound', 'What I say aloud', 'Only with my natural voice. The Windows voice works on this PC.'],
  ['eye', 'Pictures of your screen', 'While I work on something you asked for. Never while I rest.'],
  ['page', 'Text I read for you', 'The page, mail or document your request is about, and the names of your open windows and tabs.'],
  ['calendar', 'Names and times of events', 'When you ask about your day or an event and I need OpenAI for it. The rest of your calendar stays here.'],
  ['writing', 'The paragraph you are writing', 'Only if you turn on suggestions while you write. Never from password or payment boxes.'],
  ['templates', 'The names of your templates and their gaps', 'Only when a request of yours that goes to OpenAI anyway is about one. Never the texts.'],
  ['proof', 'A finished paragraph to proofread', 'Only with “A second look by OpenAI”. Each one once, without its receiver, and none about passwords or money cards.'],
  ['memory', 'A few lines that fit', 'Of what I remember, your files or Rewind, only what fits your question.'],
  ['brush', 'What you ask me to draw', 'The words, and the picture I am to change. One you copied goes only after your yes.'],
];
const OUT_TOOLS = [
  ['changes', 'Explain changes', 'You see the excerpts first, up to ten changes. The comparison itself stays here.'],
  ['manuscript', 'Review a long text', 'You see the cost first. Then I send the passages that matter and what stands around them.'],
  ['comments', 'Work through comments', 'When you let me sort them: the comments, the replies, and the sentences they belong to.'],
  ['doctor', 'Check a spreadsheet', 'Only if you ask for plain words: headings and the cells around each finding.'],
  ['programs', 'Names of buttons', 'From programs I know, when you ask for something there. For anything else I ask first.'],
  ['browserlink', 'Browser link', 'A summary of several tabs sends short excerpts and titles. For a job I also send the text of the page.'],
  ['video', 'Questions about a video', 'Its captions, and one picture of it when a number or a name has to be checked. For a tutorial up to 40 pictures. If you say yes to listening, its sound.'],
  ['paperwork', 'Labels I can’t match', 'Only when you ask for help with a form. Your answers stay here.'],
  ['carry', 'Carry over', 'Only the lines whose label I don’t know, when a field would stay empty. Never the whole paper. You can see which.'],
  ['guard', 'A closer look at a warning', 'Only if you want it, and you see first what I would send.'],
  ['translation', 'Translate a window', 'The words in it. Pictures of your windows stay on this PC and are not kept.'],
  ['sidekick', 'Clues for a game', 'When you say you’re stuck, one picture of your game and your notes. I may look for a guide on the web.'],
  ['evidence', 'Missing values', 'Only when you press Send excerpts, for one document at a time.'],
  ['ring', 'Places of the ring with a price', 'The words, page, table or picture you pointed at, once you choose such a place. The others send nothing to OpenAI.'],
  ['tag', '“Ask Bob” on files', 'To name a file or sum it up, a part of its words, or a small copy of the picture. The price comes first where it is more than a few cents.'],
  ['marks', 'Mark what matters', 'The text you want marked goes once, with your question. Lines with passwords stay here.'],
  ['map', 'Maps', 'Only if you ask for group names and approve the keywords shown. Grouping happens on this PC.'],
  ['drive', 'Google Drive', 'Writing help sends the selected draft and your style only after you agree. Searching Drive sends your query to Google.'],
  ['pc-doctor', 'PC Doctor', 'With your approval I can ask about a rare code, module name and version. Dumps stay on your PC.'],
  ['trips', 'Trip Keeper', 'With permission I check your connected booking mail and the airline’s public flight status.'],
  ['detective', 'Number Detective', 'After you approve the preview I send a masked question, headings, kinds and made-up examples.'],
  ['compare-tabs', 'Compare tabs', 'When you choose to use AI, excerpts from the items you selected go together for comparison.'],
  ['webtable', 'Table from a website', 'Once for each new list: the names of the columns with a few examples from the page. The rows stay here.'],
  ['goals', 'Goals', 'Your wish and what I should know for it, when I plan, and what a step of mine needs. From your calendar only how full a day is, never what is in it.'],
  ['aides', 'AI projects', 'What you want to make, when I plan the steps, and what a step of mine needs.'],
  ['studio', 'Things I make for you', 'Your request, the words of files you named, or the columns of a table with a few examples. To check the result, pictures of it. The sound of a recording only after your yes.'],
  ['check', 'An honest opinion', 'The text, file, picture or window you want judged. Keys and passwords I recognise in a text stay here.'],
  ['prompt', 'Your code projects', 'The pieces of code that a question or a repair needs. Files that hold keys never go.'],
  ['camera', 'One camera photo', 'Only when you press Send, with your question.'],
  ['review', 'A plan you want to see first', 'The words of your request. The checklist stays here.'],
];
const OTHERS = [
  ['globe', 'Websites', 'Those I open for you, in your browser or in mine.'],
  ['plug', 'What you connect', 'Your mail, calendar and apps, to do there what you ask.'],
  ['drive', 'Google Slides', 'A presentation I made, put into your own Drive, when you want it there. I ask you first.'],
  ['aides', 'Other AIs, such as Claude or ChatGPT', 'The prompt for a step. In their apps you read it and send it yourself. A command-line program starts only after your yes, and it reads the files in the project’s folder.'],
  ['sun', 'Open-Meteo', 'The name of a town, for the weather.'],
  ['page', 'Wikipedia', 'The main words of a question an encyclopedia can answer, never one about you.'],
  ['book', 'Catalogues of papers and books', 'The words, title or number you look for go to Crossref, OpenAlex, arXiv, PubMed, Semantic Scholar, Open Library or doi.org.'],
  ['place', 'Google', 'The words you look up or the address you want on a map, when you choose that in the ring. They open in your browser.'],
  ['chart', 'ESPN and the BBC', 'Which team or league, or which kind of headlines.'],
  ['layout', 'Wikimedia Commons and Openverse', 'What you want to see pictures of, and the name of a thing when I explain it with a photo. They don’t learn who asks.'],
  ['guard', 'Domain registries', 'The name of a site, to see how old it is. I ask you first.'],
  ['gift', 'GitHub', 'Once a day the question which version of me is the newest. The downloads for photo search come from there too.'],
];

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, row, button, group, notes, section, tabs } = ui, sign = (name) => icon(...ICONS[name]);
  const change = (page, part, text = 'Change') => button(text, () => go(page, part), 'quiet');
  const tag = (text, good) => h('span', { class: `tag${good ? ' good' : ''}` }, text);

  const now = group('Right now');
  function draw(v) {
    const [ear, about] = EAR[v.ear], held = [];
    const keeps = (x, icon_, title, sub, state, act) => x && held.push(row({ mark: sign(icon_), title, sub, acts: [state, act] }));
    keeps(v.memory, 'memory', 'Memory', v.memory.on ? (v.memory.count ? `${v.memory.count === 1 ? 'One thing' : `${v.memory.count} things`} I know about you, on this PC.` : 'I keep what you ask me to remember, on this PC.') : 'I keep nothing new and use none of it.', tag(v.memory.on ? 'On' : 'Off', v.memory.on), change('memory', '', 'View'));
    keeps(v.files, 'folder', 'Search in your files', v.files.on ? 'The words in your documents are listed on this PC.' : 'I read none of your documents ahead of time.', tag(v.files.on ? 'On' : 'Off', v.files.on), change('files', '', 'View'));
    keeps(v.writing, 'writing', 'Words while you write', !v.writing.on ? 'I don’t look at what you type.' : v.writing.cloud ? 'When you pause, I send the paragraph to OpenAI and suggest a few words.' : 'I offer your own phrases. Nothing leaves this PC.', tag(v.writing.on ? 'On' : 'Off', v.writing.on), change('writing', '', 'View'));
    keeps(v.photos, 'photos', 'Photo search', !v.photos.on ? 'I don’t look at your photos.' : v.photos.faces ? 'Previews, dates and places of your photos, and faces with the names you gave them, encrypted. All on this PC.' : 'Previews, dates and places of your photos, on this PC. No faces.', tag(v.photos.on ? 'On' : 'Off', v.photos.on), change('photos', '', 'View'));
    keeps(v.proof, 'proof', 'Proofreader', !v.proof?.on ? 'I don’t check what you write.' : v.proof?.cloud ? 'I check your paragraph here, and send it to OpenAI once it is finished.' : 'I check your paragraph on this PC. Nothing leaves it.', tag(v.proof?.on ? 'On' : 'Off', v.proof?.on), change('proof', '', 'View'));
    keeps(v.templates, 'templates', 'Marks of your templates', v.templates?.on ? `I look out for ${v.templates.count === 1 ? 'one mark' : `${v.templates.count} marks`} while you type. The letters are never kept.` : 'I don’t look out for any mark.', tag(v.templates?.on ? 'On' : 'Off', v.templates?.on), change('templates', '', 'View'));
    keeps(v.rewind, 'rewind', 'Rewind', v.rewind.on ? `What you had open, kept for ${v.rewind.days} days, encrypted, on this PC.` : 'I don’t note what you have open.', tag(v.rewind.on ? 'On' : 'Off', v.rewind.on), change('rewind', '', 'View'));
    keeps(v.history, 'history', 'History', v.history.days ? `What I did, kept for ${v.history.days === 1 ? 'a day' : `${v.history.days} days`} on this PC.` : 'Nothing is written down.', tag(v.history.days ? 'On' : 'Off', !!v.history.days), change('history', '', 'View'));
    keeps(v.connections, 'plug', 'Connected accounts', v.connections.count ? 'I read or write there only for something you asked.' : 'I have no way into your mail, calendar or apps.', tag(String(v.connections.count || 'None'), v.connections.count > 0), change('connections', '', 'View'));
    now.lastChild.replaceChildren(
      row({ mark: sign('mic'), title: `Microphone: ${ear.toLowerCase().replace('i’m', 'I’m')}`, sub: about, acts: [change('settings', 's-wake')] }),
      row({ mark: sign('eye'), title: v.working ? 'Screen: I see it, for your job' : 'Screen: I don’t see it', sub: 'I take pictures of it when you ask for something, and stop when it is done.' }),
      row({ mark: sign('shield'), title: v.approval === 'never' ? 'I don’t ask before I act' : v.approval === 'always' ? 'I ask before every step' : 'I ask before I send, buy or delete', sub: v.approval === 'never' ? 'You turned that off. I would send or delete without checking with you.' : 'A second check on this PC looks at the button I am about to press.', acts: [change('settings', 'approval')] }),
      ...held);
  }

  const read = (title, all) => notes(title, all.map(([name, what, text]) => [sign(name), what, text]));
  const PARTS = [
    ['here', 'On this PC', 'All of this belongs to your Windows account here. I have no server of my own.', [read('', HERE), read('With single tools', HERE_TOOLS)]],
    ['out', 'To OpenAI', 'With your own key, and only for what you ask of me.', [read('', OUT), read('With single tools', OUT_TOOLS)]],
    ['others', 'To others', 'Each of them gets only what stands here.', [read('', OTHERS)]],
  ];
  const text = h('p', { class: 'note' }), part = h('div', { class: 'pv-part' });
  const turn = (id) => {
    const [, , words, lists] = PARTS.find(([x]) => x === id);
    text.textContent = words;
    part.replaceChildren(...lists);
  };
  turn('here');
  el.append(
    ui.head('Privacy', 'What I hear and see right now, what stays on this PC, and what goes out.'),
    now,
    section('Where your things go', {}, tabs('Where your things go', PARTS.map(([id, title]) => [id, title]), 'here', turn), text, part),
    notes('Good to know', [
      [sign('shield'), 'What I never do', 'Type into boxes that Windows marks as password boxes, or control programs that run as administrator.'],
      [sign('eye'), 'Private windows', 'I leave them out where the browser marks them. Chrome doesn’t mark incognito windows, so mute me or let me rest there.'],
      [sign('check'), 'Look it over', 'I ask first, and this PC checks that I do. Still, look over what I do when it matters.'],
    ]),
    h('p', { class: 'note' }, 'What OpenAI does with what it gets is up to its own rules for the API. ', h('button', { class: 'link', onclick: () => call('openai') }, 'Read them')));
  draw(await call('view'));
  on(async () => {
    const v = await call('view').catch(() => null);
    if (v) draw(v);
  });
}
