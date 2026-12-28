'use strict';
// The signs by which he knows that they have done it. Each is about one thing: the sign-in page is gone, the box is closed, the
// drive is there. `look` says true when it is certain, 'perhaps' when only a look by the model or a question can tell.
// `armed` says that the thing was there when the wait began; without that its absence means nothing.
const { isBrowser } = require('../apps');
const { complaint } = require('../aftermath');
const { HIDDEN } = require('./eyes');
const W = require('./words');

const EDIT = 50004, LISTED = new Set([50007, 50024, 50029]);
const UNTITLED = /^(?:|untitled|about:blank|loading\W*|new tab)$|^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:[/?#:]\S*)?$/i;
const ROBOT = /\bnot a robot\b|\b(?:you are|you're) (?:a )?human\b/i;
const FILES = /^(?:explorer|pcmanfm|nautilus|nemo|thunar|dolphin)$/i;
const DONE_INSTALLING = /\b(?:completed?|finished|successful(?:ly)?|has been installed|is (?:now )?installed)\b/i;
const NOT_YET_MS = 6000; // beside a surer sign, a change alone has to stand this long before the model is asked about it

/** How a window shows that somebody has to sign in there: 'title', 'field', 'box', 'address', '' when it does not, or null when that can't be told. */
async function asksForThem(eyes, id) {
  const title = eyes.title(id);
  if (title === HIDDEN) return null;
  const page = W.about(title);
  if (W.SIGN_TITLE.test(page) || W.CHECK_TITLE.test(page)) return 'title';
  if (eyes.boxes(id).some((b) => W.SIGN_TITLE.test(W.about(eyes.title(b))))) return 'box';
  const list = await eyes.inside(id), items = (list?.items || []).filter((r) => !r.frame);
  if (items.some((r) => r.password || (r.type === EDIT && W.CODE_FIELD.test(r.name || '')))) return 'field';
  if (items.some((r) => ROBOT.test(r.name || '') && r.on !== true) || (list?.notes || []).some((n) => W.CHECK_TITLE.test(n.name || ''))) return 'field';
  if ((list?.headings || []).some((h) => W.SIGN_TITLE.test(h.name || '')) && items.some((r) => r.type === EDIT)) return 'field';
  if (W.signAddress(await eyes.address(id))) return 'address';
  return list ? '' : null;
}

/** A sign-in, a code, a passkey or an "I'm not a robot": over once nothing in that window asks for it any more. */
async function signedIn(eyes, check = false, first = eyes.now()) {
  let { id, title } = eyes.now(), how = id ? await asksForThem(eyes, id) : null;
  // They were quick: it stood there when he looked, and by now it is gone.
  if (!how && [W.SIGN_TITLE, W.CHECK_TITLE].some((re) => re.test(W.about(first.title)))) ({ id, title } = first), (how = 'title');
  const page = W.about(title);
  const door = how && eyes.title(id) === title ? await eyes.address(id) : '';
  let still = how, last = null;
  /** The page is gone. Did they get in, or did they only leave? */
  const inside = async () => {
    if (!W.sameSite(door, await eyes.address(id))) return false;
    const list = await eyes.inside(id);
    return check || !(list?.items || []).some((r) => W.SIGN_LINK.test((r.name || '').trim()));
  };
  return {
    kind: check ? 'check' : 'signin', armed: !!how, holds: 320, ask: check ? 'Did the check work?' : 'Are you signed in now?',
    get strong() { return !!still && still !== 'address'; },
    said: check ? 'You’re through the check.' : 'I see you’re signed in.', note: check ? 'the check is passed' : 'they are signed in: the page or box that asked for it is gone',
    async look(now, { mouse, idle, at }) {
      if (!how) return false;
      if (!eyes.there(id)) return 'perhaps'; // it closes by itself when they are in, and just as well when they give up
      const name = eyes.title(id);
      if (name === HIDDEN) return false;
      // While they type, only now and then: a look into the page costs its program some work.
      if (last && name === last.name && at - last.at < (idle < 300 && !mouse ? 700 : 200)) return last.yes;
      still = await asksForThem(eyes, id);
      let yes = still === '' || (still === null && how === 'title' && W.about(name) !== page);
      if (yes && UNTITLED.test(W.about(name))) yes = false; // the next page is on its way
      // They went to another tab, for the code in a mail perhaps, and that page is still there.
      if (yes && name !== title && (await eyes.tabs(id)).some((t) => W.about(t) === page)) yes = false;
      if (yes && !(await inside())) yes = 'perhaps';
      last = { at, name, yes };
      return yes;
    },
  };
}

/** A payment: from the page where it is made to one that says it went through. */
async function paid(eyes) {
  const { id, title } = eyes.now(), names = (list) => [...(list?.headings || []), ...(list?.notes || []).slice(0, 20)].map((n) => n.name || '').filter((n) => n.length < 160);
  const shows = async () => W.PAID.test(W.about(eyes.title(id))) || names(await eyes.inside(id)).some((n) => W.PAID.test(n));
  const list = id ? await eyes.inside(id) : null, door = id ? await eyes.address(id) : '';
  const till = [W.about(title), ...names(list), ...(list?.items || []).map((r) => r.name || ''), door].some((n) => W.CHECKOUT.test(n)) && !(await shows());
  return {
    kind: 'paid', armed: till, strong: false, holds: 250, said: 'The payment went through.', note: 'the page confirms the payment or order, so nothing of it is to be done again',
    look: async (_now, { acted, moved }) => till && (acted > 0 || moved) && (await shows()),
  };
}

/** A box or window that is there now has to go: a file picker, a dialog, an installer. `find` may also come upon it later. */
function gone(eyes, find, first, { kind, said, note, over = null }) {
  let id = '', owner = '';
  const looks = (now) => (id = find(now)) && (owner = id === now.id ? '' : now.id);
  looks(first) || looks(eyes.now());
  return {
    kind, armed: !!id, strong: !!id, holds: 260, said, note,
    async look(now, { moved, acted }) {
      if (!id) {
        looks(now);
        this.armed = this.strong = !!id;
        return false;
      }
      if (!eyes.there(id, owner)) return !!now.id;
      return !!over && (moved || !!acted) && over(id);
    },
  };
}
const picker = (eyes, isBox, first) => gone(eyes, (now) => now.boxes[0] || (isBox?.(now.id) ? now.id : ''), first, { kind: 'picker', said: 'The box is closed.', note: 'the box is closed. Look whether what was wanted is there now' });
/** While Windows asks on its dark screen nothing is in front for a while, and that screen tells nobody what was pressed. */
function installed(eyes) {
  const sign = installer(eyes), { look } = sign;
  let dark = 0, passed = false;
  return Object.assign(sign, {
    async look(now, state) {
      if (!now.id) dark ||= state.at;
      else if (dark) (passed ||= state.at - dark > 600), (dark = 0);
      return (await look.call(sign, now, state)) || (passed && !!now.id && 'perhaps'); // yes or no, that nobody tells
    },
  });
}
const installer = (eyes) => gone(eyes, (now) => [now.id, ...now.boxes].find((id) => id && W.INSTALLER.test(eyes.title(id)) && !isBrowser(eyes.window(id) || { title: '' })) || '', eyes.now(), {
  kind: 'install', said: 'The installer is done.', note: 'the installer has finished or its window is gone. Look whether it worked', ask: 'Did that work?',
  over: async (id) => {
    const list = await eyes.inside(id);
    return !!list && (list.items || []).some((r) => /^(?:&?finish|close|done|launch)$/i.test(r.name || '')) && [...(list.headings || []), ...(list.notes || [])].some((n) => DONE_INSTALLING.test(n.name || ''));
  },
});

/** "Close Excel first": the window that he means is gone. */
function closed(eyes, wanted) {
  const words = wanted.text.toLowerCase(), all = eyes.input.listWindows().filter((w) => !eyes.private(w));
  const it = all.find((w) => W.namedIn(wanted.text, w.title)) || all.find((w) => w.exe && w.exe.length > 2 && new RegExp(`\\b${w.exe.replace(/[^\w]/g, '')}\\b`, 'i').test(words));
  return gone(eyes, () => (it ? String(it.id) : ''), eyes.now(), { kind: 'closed', said: 'That’s closed.', note: 'the window is closed' });
}

/** Something that they are to plug in. @param counts () => { drives, screens, power } */
function plugged(counts) {
  const before = counts();
  let what = '';
  return {
    kind: 'plug', armed: true, strong: true, holds: 700,
    get said() { return what === 'drives' ? 'I see the drive.' : what === 'screens' ? 'I see the other screen.' : 'It has power now.'; },
    get note() { return what === 'drives' ? 'a new drive is there' : what === 'screens' ? 'another screen is there' : 'the PC is on mains power'; },
    async look() {
      const now = counts();
      what = Object.keys(before).find((k) => (typeof now[k] === 'boolean' ? now[k] && !before[k] : now[k] > before[k])) || '';
      return !!what;
    },
  };
}

/** Words that the model has given for it: they come up, or were there and come up anew. */
async function shows(eyes, names) {
  const inTitle = (now) => names.some((n) => now.title.toLowerCase().includes(n.toLowerCase()));
  const first = eyes.now();
  let old = inTitle(first) || (!!first.id && (await eyes.sees(first.id, names)));
  return {
    kind: 'words', armed: true, strong: false, holds: 0, said: 'I see it’s done.', note: `“${names.join('” or “')}” is there now`,
    async look(now, { acted, moved, idle, at }) {
      const yes = inTitle(now) || ((moved || acted || at - (this.at || 0) > 2000) && ((this.at = at), await eyes.sees(now.id, names)));
      if (old && !yes) old = false;
      if (old && acted && idle > 1500 && (now.id !== first.id || now.title !== first.title)) return 'perhaps';
      return yes && !old;
    },
  };
}

/** What they have opened or picked out when he asked "Which one?": certain when his question names it, else worth one short question. */
function chosen(eyes, wanted, first = eyes.now(), early = false) {
  let it = '';
  const page = !wanted.which || /^(?:one|of|window|tab|page|app|program|video|song|mail|email|message|chat)/.test(wanted.which);
  return {
    kind: 'chosen', armed: false, strong: false, holds: 350, get label() { return it; },
    said: '', note: '',
    async look(now, { acted, idle, moved }) {
      if ((!acted && !early) || !now.id || now.title === HIDDEN || idle < 350) return false;
      const w = eyes.window(now.id);
      if (w && FILES.test(w.exe || '')) {
        const list = await eyes.inside(now.id), picked = (list?.items || []).filter((r) => r.on === true && LISTED.has(r.type) && r.name);
        if (picked.length !== 1) return false;
        it = picked[0].name;
      } else {
        if (now.id === first.id && now.title === first.title) return false;
        it = W.about(now.title);
      }
      if (!it || UNTITLED.test(it)) return false;
      if (W.namedIn(wanted.text, it)) return true;
      return !moved && idle > 1100 && !!wanted.which && (page || W.ENDING.test(it) || FILES.test(w?.exe || '')) ? 'perhaps' : false;
    },
  };
}

/** Something is different after what they did. What it is, only a look can tell, so it counts once for each real change. */
function change(eyes, { picture, differs, others = [], first = eyes.now() }) {
  const before = picture ? Promise.resolve(picture()).catch(() => null) : null;
  let seen = 0, moved = 0;
  return {
    kind: 'change', armed: false, holds: 0, said: '', note: '',
    async look(now, { acted, mouse, idle, moved: stirred, at }) {
      const other = now.id !== first.id || now.title !== first.title || String(now.boxes) !== String(first.boxes);
      if (stirred) moved = at;
      if (!acted && !other) return false;
      if (idle < (acted ? (mouse ? 800 : 1500) : 0) || (other && at - moved < 450)) return false;
      if (others.some((s) => s.strong)) return false;
      if (others.some((s) => s.armed) && (!other || Math.min(idle, at - moved) < NOT_YET_MS)) return false;
      if (!other) {
        if (acted === seen) return false;
        seen = acted;
        const [a, b] = [await before, picture && (await Promise.resolve(picture()).catch(() => null))];
        if (a && b && !differs(a, b)) return false; // they only clicked somewhere, or typed nothing that stayed
      }
      return !(await eyes.inPassword()) && 'perhaps';
    },
  };
}

/**
 * The signs for what he has said to them.
 * @param saw what he saw when he decided that they are to do it, if he has done nothing since: they may be done already;
 *   `early`: they have pressed something since then
 * @param names words by which it is to be seen; `strict`: by nothing else  @param asked he has asked and his turn is over, so a mere change is no answer
 */
async function signsFor(eyes, text, { saw = null, early = false, names = [], asked = false, strict = false, isBox, counts, press, picture, differs } = {}) {
  const wanted = W.wanted(text), is = (k) => wanted.kinds.includes(k), signs = [];
  const now = eyes.now(), first = saw || now, theirs = saw && early ? saw : now;
  if (names.length) signs.push(await shows(eyes, names));
  if (press) signs.push(press);
  if (is('signin') || is('check')) signs.push(await signedIn(eyes, !is('signin'), first));
  if (is('paid')) signs.push(await paid(eyes));
  if (is('picker') || (is('open') && first.boxes.length)) signs.push(picker(eyes, isBox, first));
  if (is('install')) signs.push(installed(eyes));
  if (is('plug') && counts) signs.push(plugged(counts));
  if (is('close')) signs.push(closed(eyes, wanted));
  if (wanted.which || is('open') || (asked && wanted.names.length > 1)) signs.push(chosen(eyes, wanted, theirs, early));
  if (!asked && !(strict && names.length)) signs.push(change(eyes, { picture, differs, others: [...signs], first: theirs }));
  return signs;
}

/** The lines in which a window says that something did not work. @param own what he has typed there himself */
async function troubles(eyes, id, own = '') {
  const list = await eyes.inside(id);
  return [...(list?.headings || []), ...(list?.notes || [])].map((n) => complaint(n.name, own)).filter(Boolean);
}

module.exports = { signsFor, asksForThem, troubles, signedIn, change, chosen, UNTITLED };
