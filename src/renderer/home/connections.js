// The page for what Bob is connected to: mail, calendars and other apps. Passwords typed here go
// straight to the main process and never come back.
import { ICONS as SIGNS } from '../icons.js';

const ICONS = {
  mail: ['M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4.5 7.5l7.5 5.5 7.5-5.5'],
  calendar: SIGNS.calendar,
  cloud: SIGNS.cloud, shield: SIGNS.shield, key: SIGNS.key, globe: SIGNS.globe, prompt: SIGNS.prompt, plus: SIGNS.plus,
  app: ['M9 3v5', 'M15 3v5', 'M6 8h12v3a6 6 0 0 1-12 0z', 'M12 17v4'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4.5 20a7.5 7.5 0 0 1 15 0'],
  lock: SIGNS.lock,
};

export async function mount(el, { call, on, ui }) {
  const { h, icon, head, group, notes, row, button, toggle, toast } = ui;
  let state = await call('state');
  const unfolded = new Set(); // accounts whose access or tools are shown
  const cards = { accounts: h('div'), mail: h('div'), calendar: h('div'), apps: h('div') };
  const forms = {}, busy = {}; // a button, or the steps for one more
  let notice = null;

  // --- pieces ---------------------------------------------------------------
  /** Where it says what went wrong, once something did. */
  const trouble = () => {
    const el = h('div', { role: 'alert' });
    return { el, say: (text) => el.replaceChildren(...(text ? [h('div', { class: 'row' }, h('span', { class: 'tag bad' }, 'Not yet'), h('p', { class: 'note grow' }, text))] : [])) };
  };
  /** A row with a small tag in the middle of its height. */
  const tagged = (tag, about) => {
    const r = row(about);
    r.lastElementChild.before(tag);
    return r;
  };
  const field = (label, props = {}) => {
    const input = h('input', { class: 'input', type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': label, ...props });
    return { input, el: ui.labelled(label, input) };
  };
  const step = (n, text, acts = []) => row({ mark: String(n), title: text, acts });
  /** A button that is busy while its work goes on, and puts what went wrong into words below. */
  const worker = (label, busy, note, fn) => {
    const b = button(label, async () => {
      if (b.disabled) return;
      b.setAttribute('aria-busy', 'true');
      b.disabled = true;
      b.textContent = busy;
      note.say('');
      try {
        await fn();
      } catch (e) {
        note.say(e.message);
      } finally {
        b.disabled = false;
        b.removeAttribute('aria-busy');
        b.textContent = label;
      }
    }, 'main');
    return b;
  };
  const onEnter = (inputs, b) => inputs.forEach((i) => i.addEventListener('keydown', (e) => e.key === 'Enter' && b.click()));
  const ago = (ms) => {
    const m = Math.round((Date.now() - ms) / 60e3);
    return m < 1 ? 'just now' : m < 60 ? `${m} minute${m > 1 ? 's' : ''} ago` : m < 1440 ? `${Math.round(m / 60)} hour${m >= 90 ? 's' : ''} ago` : 'more than a day ago';
  };
  const settle = (next, message) => {
    state = next;
    for (const k of Object.keys(busy)) clearForm(k);
    render();
    toast(message);
  };

  // --- what is connected ------------------------------------------------------
  const openPage = async (key) => {
    try {
      await call('open', key);
    } catch {
      toast('I couldn’t open your browser. Check your default browser and try again.');
    }
  };

  const disconnect = (a, ask, { label = 'Disconnect', yes = label, kind = 'quiet', ...options } = {}) => ui.sure(label, ask, yes, async () => {
    try {
      const { view, left, providerPage } = await call('disconnect', { id: a.id, ...options });
      state = view;
      unfolded.delete(a.id);
      notice = providerPage && row({ mark: icon(...ICONS.shield), title: left, acts: [
        button('Open permissions', () => openPage(providerPage)),
        button('Dismiss', () => { notice = null; draw('accounts'); }, 'quiet'),
      ] });
      if (notice) ui.tell(left);
      else toast(left || `${a.name} is disconnected.`);
    } catch (e) {
      toast(e.message);
    }
    render();
  }, { kind });

  function desktop(a) {
    const shown = unfolded.has(a.id), google = a.kind !== 'microsoft';
    const access = button(shown ? 'Hide access' : 'Access', () => {
      ui.hush();
      if (shown) unfolded.delete(a.id);
      else unfolded.add(a.id);
      draw('accounts');
      document.getElementById(access.id)?.focus();
    });
    access.id = 'permissions-' + a.id;
    access.setAttribute('aria-expanded', String(shown));
    const again = button('Sign in again', () => signIn(a.kind, a.id));
    const test = button('Test', () => check(a, test), 'quiet');
    const sub = a.waiting ? 'Finish signing in in your browser.' : a.trouble || [a.name, a.temporary && 'Sign in again when this session ends', a.checked && `Checked ${ago(a.checked)}`].filter(Boolean).join(' · ');
    const status = h('span', { class: `tag ${a.trouble ? 'bad' : 'good'}` }, a.trouble ? 'Needs attention' : 'Connected');
    const header = tagged(status, { mark: ui.letter(a.name), title: a.address, sub, acts: a.waiting ? (busy.accounts ? [] : [button('Cancel', () => call('cancel'))]) : [a.trouble ? again : test, access] });
    if (!shown || a.waiting) return [header];
    const off = disconnect(a, `Forget the sign-in for ${a.address} on this PC and keep the permissions at ${a.name}?`, { localOnly: true });
    const revoke = (work = false) => disconnect(a, google
      ? `Revoke all access for ${a.address} in this Google project, including both sign-ins if they share the project?`
      : `Disconnect ${a.address} here and open Microsoft to finish removing this app?`, { label: work ? 'Work or school' : 'Revoke access', yes: google ? 'Revoke' : 'Disconnect and open', kind: 'danger', work });
    return [
      header,
      row({ mark: icon(...ICONS.shield), title: 'What I can do', sub: a.access.length ? a.access.join(' · ') : 'No task permissions confirmed. Sign in again to check.' }),
      row({ title: 'On this PC', sub: 'Disconnecting removes the saved sign-in for this account.', acts: [a.trouble ? test : again, off] }),
      row({ title: `At ${a.name}`, sub: google ? 'Revoking affects every device and both Google sign-ins if they share this project.' : 'Finish on Microsoft’s page. Choose Work or school for a managed account.', acts: [!google && revoke(true), revoke()] }),
    ];
  }

  async function check(a, test) {
    test.disabled = true;
    test.textContent = 'Testing…';
    try {
      state = await call('test', { id: a.id });
      toast(`${a.name} works.`);
    } catch (e) {
      toast(e.message);
      state = await call('state');
    }
    render();
  }

  function account(a, mark, extra = []) {
    const status = h('span', { class: `tag ${a.trouble ? 'bad' : 'good'}` }, a.trouble ? 'Needs attention' : 'Connected');
    const test = button('Test', () => check(a, test), 'quiet');
    const off = disconnect(a, 'I lose the way in and forget the sign-in.');
    const facts = [a.name !== a.address && a.address, a.readOnly && 'I can read it, not change it', a.checked && !a.trouble && `Worked ${ago(a.checked)}`].filter(Boolean).join(' · ');
    return tagged(status, { mark: mark === 'app' ? ui.letter(a.name) : icon(...ICONS[mark]), title: a.name, sub: a.trouble || facts, acts: [...extra, test, off] });
  }

  function tools(a) {
    const asking = a.tools.filter((t) => t.asks), reading = a.tools.length - asking.length;
    return [
      h('div', { class: 'row' }, h('p', { class: 'note' }, `${reading ? `${reading} of its tools only read, and run without asking. ` : ''}${asking.length ? 'I ask before each of these, unless you switch it on here. If the app changes what one does, I ask again.' : ''}` || 'There is nothing in it that I can use.')),
      ...asking.map((t) => tagged(h('span', { class: 'note' }, 'Always allow'), { title: t.title, sub: t.about, acts: [toggle(t.always, `Always allow ${t.title}`, async (yes) => (state = await call('always', { id: a.id, tool: t.name, on: yes })))] })),
    ];
  }

  function draw(kind) {
    const rows = kind === 'accounts' ? [notice, ...(state.accounts || []).flatMap(desktop)].filter(Boolean) : kind === 'apps' ? state.apps.flatMap((a) => {
      const shown = unfolded.has(a.id);
      const more = button(shown ? 'Hide tools' : `${a.tools.length} tool${a.tools.length === 1 ? '' : 's'}`, () => (shown ? unfolded.delete(a.id) : unfolded.add(a.id), draw('apps')));
      return [account(a, 'app', [more]), ...(shown ? tools(a) : [])];
    }) : state[kind].filter((a) => !state.signIn[a.kind]).map((a) => account(a, kind));
    const typing = document.activeElement;
    cards[kind].replaceChildren(...rows, ...(busy[kind] ? forms[kind] : kind === 'accounts' ? signInRows() : [invite[kind]()]));
    if (typing?.isConnected && typing !== document.activeElement) typing.focus();
  }
  const render = () => Object.keys(cards).forEach(draw);

  // --- choosing what to add ------------------------------------------------------
  const show = (kind, ...children) => {
    busy[kind] = true;
    forms[kind] = children.filter(Boolean);
    draw(kind);
  };
  function clearForm(kind) {
    busy[kind] = false;
    delete forms[kind]; // release detached password and client fields
  }
  const back = (kind) => button('Back', () => { clearForm(kind); draw(kind); }, 'quiet');
  const choices = (all, title, sub) => [row({ title, sub }), h('div', { class: 'choices' }, ...all)];
  const invite = {
    mail: () => row({ mark: icon(...ICONS.mail), title: 'Connect with an app password', sub: 'Gmail, iCloud, Yahoo, Fastmail and other mail providers', acts: [button('Connect', () => pickMail())] }),
    calendar: () => row({ mark: icon(...ICONS.calendar), title: 'Subscribe with a private calendar address', sub: 'Read events from Google, Outlook, iCloud and other calendars', acts: [button('Connect', () => pickCalendar())] }),
    apps: () => row({ mark: icon(...ICONS[state.apps.length ? 'plus' : 'app']), title: 'Add an app', sub: 'Notion, Linear, Jira and many others', acts: [button('Connect', () => pickApp())] }),
  };

  const signInRows = () => Object.entries(state.signIn).map(([who, s]) => {
    const first = who === 'drive' ? 'Use a separate sign-in for files you choose or create on the Drive page.' :
      `I start with read-only calendar access and ask before using ${who === 'google' ? 'Gmail' : 'Outlook mail'} or changing events.`;
    const start = button(s.ready ? `Sign in with ${s.title}` : `Set up ${s.title}`, s.ready ? () => signIn(who) : () => advanced(who));
    const change = s.ready && button('Registration', () => advanced(who), 'quiet');
    return row({ mark: ui.letter(s.title), title: s.title, sub: first, acts: [change, start] });
  });

  async function signIn(who, id) {
    const { title } = state.signIn[who];
    const stop = button('Cancel', () => call('cancel'));
    notice = null;
    show('accounts', row({ mark: icon(...ICONS.person), title: 'Continue in your browser', sub: `Choose your ${title} account and check the permissions there. I’ll show the result here.`, acts: [stop] }));
    try {
      settle(await call('connectAccount', { who, id }), `${title} is connected.`);
    } catch (e) {
      clearForm('accounts');
      const note = trouble();
      note.say(e.message);
      notice = note.el;
      draw('accounts');
    }
  }

  function advanced(who) {
    ui.hush();
    notice = null;
    const { title, own, picker } = state.signIn[who], google = who !== 'microsoft', note = trouble();
    const id = field('Client ID', { placeholder: google ? '1234-abc.apps.googleusercontent.com' : '1a2b3c4d-1111-2222-3333-1a2b3c4d5e6f', maxlength: 300 });
    const secret = google && field('Client secret (if supplied)', { type: 'password', maxlength: 300 });
    const pickKey = who === 'drive' && field('Picker API key', { type: 'password', maxlength: 300 });
    const project = who === 'drive' && field('Project number', { inputmode: 'numeric', maxlength: 24 });
    const inputs = [id, secret, pickKey, project].filter(Boolean).map((f) => f.input);
    const again = () => {
      inputs.forEach((input) => { input.value = ''; });
      clearForm('accounts');
      draw('accounts');
    };
    const save = worker('Save', 'Saving…', note, async () => {
      if (!id.input.value.trim()) throw new Error('Enter the client ID.');
      state = await call('setClient', { who, id: id.input.value, ...(google && { secret: secret.input.value }), ...(pickKey && { pickKey: pickKey.input.value, projectNumber: project.input.value }) });
      again();
      toast(`${title} registration saved on this PC.`);
    });
    const remove = own && ui.sure('Remove registration', `Remove the local ${title} registration?`, 'Remove', async () => {
      try {
        state = await call('setClient', { who });
        again();
      } catch (e) {
        note.say(e.message);
      }
    });
    onEnter(inputs, save);
    show('accounts',
      row({ mark: icon(...ICONS.key), title: `${title} desktop registration`, sub: own ? 'A registration is saved on this PC. Saving again replaces all fields. Disconnect accounts before changing the ID.' : 'Use your own desktop app registration. Windows encrypts these settings on this PC. Never enter your account password.' }),
      step(1, google ? `Choose a Google Cloud project and enable the ${who === 'drive' ? 'Drive' : 'Calendar'} API. Add yourself as a test user if the project is in testing.` : 'Register an app for accounts in any organization and personal Microsoft accounts.', [button('Open page', () => openPage(`client:${who}`))]),
      step(2, google ? `Create a “Desktop app” client. ${who === 'google' ? 'Select “Use this client for an AI-powered agent” for assistant tasks.' : 'Use a separate client for the Drive page and leave the AI agent box clear.'}` : 'In Authentication, add “Mobile and desktop applications” with http://localhost as the redirect URI. Copy the Application (client) ID below.'),
      id.el, secret && secret.el,
      pickKey && row({ title: 'Choose files with Google Picker (optional)', sub: `${picker ? 'Currently configured. ' : ''}Enable the Google Picker API in the same project. Enter both fields to use Picker, or leave both blank to keep it off.` }),
      pickKey && pickKey.el, project && project.el, note.el,
      h('div', { class: 'row' }, ui.acts({ away: button('Back', again, 'quiet'), other: remove, main: save })));
    id.input.focus();
  }

  function pickMail() {
    show('mail', ...choices([...state.providers.mail.map((p) => button(p.title, () => mailForm(p))), back('mail')], 'Where is your mail?', 'Use an app password you can take back at any time. For Outlook, sign in with Microsoft above.'));
  }

  function mailForm(p) {
    const note = trouble(), other = p.key === 'other';
    const address = field('Your mail address', { type: 'email', placeholder: 'dana@example.com' }), pass = field('App password', { type: 'password' });
    const imap = other && field('IMAP server', { placeholder: 'imap.example.com' }), smtp = other && field('SMTP server', { placeholder: 'smtp.example.com' });
    const sender = field('Your name, as others see it (optional)', {});
    const go = worker('Connect', 'Connecting…', note, async () => settle(await call('connectMail', { provider: p.key, address: address.input.value, pass: pass.input.value, sender: sender.input.value, ...(other ? { imap: imap.input.value, smtp: smtp.input.value } : {}) }), 'Your mail is connected.'));
    onEnter([address, pass, sender, imap, smtp].filter(Boolean).map((f) => f.input), go);
    show('mail', ...p.steps.map((s, i) => step(i + 1, s, !i && p.page ? [button('Open page', () => call('open', `mail:${p.key}`))] : [])), address.el, imap && imap.el, smtp && smtp.el, pass.el, sender.el, note.el, h('div', { class: 'row' }, ui.acts({ away: button('Back', () => pickMail(), 'quiet'), main: go })));
    address.input.focus();
  }

  function pickCalendar() {
    show('calendar', ...choices([...state.providers.calendar.map((p) => button(p.title, () => calendarForm(p))), back('calendar')], 'Where is your calendar?', 'A private calendar address gives me read-only access.'));
  }

  function calendarForm(p) {
    const note = trouble(), url = field('Address of the calendar', { type: 'password', placeholder: 'https://…' });
    const go = worker('Connect', 'Connecting…', note, async () => settle(await call('connectCalendar', { url: url.input.value }), 'Your calendar is connected.'));
    onEnter([url.input], go);
    show('calendar', ...p.steps.map((s, i) => step(i + 1, s, !i && p.page ? [button('Open page', () => call('open', `calendar:${p.key}`))] : [])), url.el, note.el, h('div', { class: 'row' }, ui.acts({ away: button('Back', () => pickCalendar(), 'quiet'), main: go })));
    url.input.focus();
  }

  const joinApp = async (data) => {
    const stop = button('Cancel', () => call('cancel'));
    show('apps', row({ mark: icon(...ICONS.app), title: 'Connecting…', sub: 'If a page opens in your browser, sign in there and come back.', acts: [stop] }));
    settle(await call('connectApp', data), 'The app is connected.');
  };

  function pickApp(problem = '') {
    const note = trouble();
    note.say(problem);
    const listed = state.suggested.map((s) => tagged(h('span', { class: `tag ${s.checked ? 'good' : ''}` }, s.checked ? 'Address from its maker' : 'Not verified'), {
      mark: s.name[0],
      title: s.name, sub: `${s.about}. ${s.where}`,
      acts: [button('Connect', () => joinApp({ known: s.name }).catch((e) => pickApp(e.message)))],
    }));
    show('apps', note.el, ...listed,
      row({ mark: icon(...ICONS.globe), title: 'Another one on the web', sub: 'The address of its MCP server', acts: [button('Enter address', () => appForm(false))] }),
      row({ mark: icon(...ICONS.prompt), title: 'A program on this PC', sub: 'The command that starts its MCP server', acts: [button('Enter command', () => appForm(true))] }),
      h('div', { class: 'row' }, h('p', { class: 'note grow' }, 'Only connect apps whose makers you trust. What you ask me to do there goes to them.'), back('apps')));
  }

  function appForm(local) {
    const note = trouble(), name = field('Name', { placeholder: 'What you call it' });
    const what = local ? field('Command', { placeholder: 'npx -y some-mcp-server' }) : field('Address', { placeholder: 'https://example.com/mcp' });
    const token = !local && field('Access token (optional)', { type: 'password' }), client = !local && field('Client ID (optional)');
    const extra = !local && h('div', { hidden: true }, token.el, client.el);
    const fields = [name, what, token, client].filter(Boolean);
    const go = button('Connect', async () => {
      const data = { name: name.input.value, ...(local ? { command: what.input.value } : { url: what.input.value, token: token.input.value, client: client.input.value }) };
      try {
        await joinApp(data);
      } catch (e) {
        show('apps', ...all); // with what they had typed
        note.say(e.message);
      }
    }, 'main');
    onEnter(fields.map((f) => f.input), go);
    const all = [
      local && h('div', { class: 'row' }, h('p', { class: 'note' }, 'I start this program whenever it is needed. It can do on this PC what you can, so only enter a command that you trust.')),
      what.el, name.el, extra, note.el,
      h('div', { class: 'row' }, ui.acts({ away: button('Back', () => pickApp(), 'quiet'), quiet: !local && button('Advanced', () => (extra.hidden = !extra.hidden), 'quiet'), main: go })),
    ].filter(Boolean);
    show('apps', ...all);
    what.input.focus();
  }

  // --- the page ---------------------------------------------------------------------
  render();
  el.replaceChildren(
    head('Connections', 'Sign in through your browser and choose what I can do for each account. I ask before requesting more access.'),
    group('Google and Microsoft', cards.accounts),
    group('Mail', cards.mail),
    group('Calendar', cards.calendar),
    group('More apps', cards.apps),
    notes('Good to know', [
      [icon(...ICONS.lock), 'Kept on this PC', 'Windows encrypts app passwords, sign-ins, registrations and private calendar addresses for your user account.'],
      [icon(...ICONS.cloud), 'What goes to OpenAI', 'A request can include mail, events or documents it needs and words I read aloud in my natural voice. Sign-in credentials stay out of those requests.'],
      [icon(...ICONS.shield), 'I ask first', 'Before I send a mail, invite somebody, delete an event, or let an app change something. I name the recipient and the subject.']]),
  );
  on((next) => {
    state = next;
    render();
  });
}
