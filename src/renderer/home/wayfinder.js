// Resolve a spoken hint against the live, visible controls on Bob's page.
// Never click a match, inspect a field value or return labels to the caller.
const tips = {
  start: 'Ask for a task here. Try “Teach me fractions visually” or “Open the dinner planner”.',
  study: 'Keep questions and answers together on cards. Say “Open visual lessons” to learn with diagrams.',
  lessons: 'Choose a picture, then say “Next step”, “Give me an example” or “Quiz me”.',
  guides: 'Organize notes into a guide. Say “Open my flashcards” to practice recalling ideas.',
  sheets: 'Use a worksheet to practice. Say “Open my study guides” to go back to your notes.',
  coach: 'Check where requests use your budget and compare the available savings.',
  play: 'Say “Jump out of your bar”, then “Do a backflip”. Say “Go home” to end the visit.',
  settings: 'Search for a setting or say “Open your appearance settings” for colors and animation.',
  changes: 'Choose the newer file first. Find the earlier one in your folders or a mail thread. Say “Accept all but the third” to review a marked copy.',
  manuscript: 'Open a document for a local map. Pick a job, review the estimate and approve it. Ask “Where else do we mention delivery?” to find passages.',
  programs: 'Say “Learn this program” while it’s in front. You can review a guide, show three jobs or turn off automatic learning here.',
  browserlink: 'Say “Connect to Chrome”. Bob asks once, then sets it up or shows you where to press. Site access lists your choices for each site.',
  calendar: 'Switch to Day to see open times. Try “Am I free tomorrow at 10:15 AM?” or “Show my calendar in week view”.',
  crew: 'See which jobs need attention. Review a job before making changes.',
  dinner: 'Say “Show my meal plan” for the week, or “Show my dinner shopping list” for groceries.',
  history: 'Review previous work and see which actions you can undo.',
  lab: 'Explore a model here. For guided examples, try “Teach me photosynthesis visually”.',
};
const synonyms = {
  search: ['find anything'], 'search bar': ['find anything'], shortcuts: ['keyboard shortcuts'],
  fullscreen: ['full screen', 'enter full screen', 'exit full screen'], 'full screen': ['fullscreen','enter full screen','exit full screen'],
  'new deck': ['new', 'new deck of cards'], 'new cards': ['new'], 'next step': ['next'],
  'previous step': ['previous','back'], 'show answer': ['reveal','reveal answer'], 'reveal answer': ['reveal','show answer'],
  example: ['give me an example', 'worked example'], hint: ['show hint', 'give me a hint'],
};
export function wayfinder({ ui, pageOf, root, go, editStyle, current, announce }) {
  const { h, button } = ui;
  let card, ring, timer, target, steps, index, observer, focusMode, frame;
  const visible = (el) => el?.isConnected && !el.closest('[hidden], [inert], [aria-hidden=true]') && el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length;
  const first = (selector) => [...document.querySelectorAll(selector)].find(visible);
  const clean = (s) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/…$/, '');
  function close() {
    if (!card) return;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    observer.disconnect();
    removeEventListener('scroll', reposition, true);
    removeEventListener('resize', reposition);
    document.removeEventListener('keydown', key, true);
    card.remove();
    ring.remove();
    card = target = steps = null;
    announce(false);
  }
  function key(e) {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      e.stopPropagation();
      e.preventDefault();
      close();
    }
  }
  function place() {
    if (!card) return;
    if (!visible(target) || document.querySelector('dialog[open]')) return close();
    const b = target.getBoundingClientRect(), cw = card.offsetWidth, ch = card.offsetHeight;
    const clamp = (x,max) => Math.max(10, Math.min(max-10,x));
    const x = (b.left + b.right - cw) / 2, y = (b.top + b.bottom - ch) / 2;
    const [left,top] = [[x,b.bottom+18],[x,b.top-ch-18],[b.right+18,y],[b.left-cw-18,y]]
      .map(([x,y]) => [clamp(x,innerWidth-cw),clamp(y,innerHeight-ch)])
      .find(([x,y]) => y >= b.bottom+10 || y+ch <= b.top-10 || x >= b.right+10 || x+cw <= b.left-10) || [10,innerHeight-ch-10];
    Object.assign(card.style, { left: left+'px', top: Math.max(10,top)+'px' });
    Object.assign(ring.style, { left: b.left-4+'px', top: b.top-4+'px', width: b.width+8+'px', height: b.height+8+'px' });
    ring.hidden = b.bottom < 0 || b.top > innerHeight;
  }
  function reposition() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  }
  function draw() {
    const [node, title, words, link] = steps[index];
    if (!visible(node)) return close();
    const active = card.contains(document.activeElement);
    target = node;
    node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const last = index === steps.length-1;
    const next = button(last ? 'Done' : 'Next', () => last ? close() : show({ tip:'next' }), 'primary');
    card.replaceChildren(h('div', { class:'way-top' }, h('b', {}, steps.length > 1 ? 'Window tour  ·  '+(index+1)+' / '+steps.length : 'Right here'),
      h('button', { 'aria-label': 'Close hint', onclick:close }, '×')),
      h('div', { role:'status' }, h('strong',{},title),h('p',{},words)),
      h('div', { class:'way-actions' }, link && button('Open', () => { close(); link(); }),
        index > 0 && button('Back', () => show({ tip:'back' })),
        !focusMode && button('Spotlight', () => show({ tip:'focus' })),next));
    ring.classList.toggle('way-focus',focusMode);
    observer.disconnect();
    observer.observe(card);
    observer.observe(node);
    place();
    if (active) next.focus({ preventScroll:true });
    if (!ui.calm()) ring.animate([{opacity:.3,transform:'scale(1.04)'},{opacity:1,transform:'none'}], {duration:250});
    clearTimeout(timer);
    timer = setTimeout(() => { if (!card?.contains(document.activeElement)) close(); },60000);
  }
  function find(label) {
    const names = [label, ...(synonyms[label] || [])].map(clean);
    const nodes = [...document.querySelectorAll('#page button,#strip button,#side button,#page [role=tab],#page label')].filter(visible);
    for (const name of names) {
      const results = nodes.filter((n) => [n.getAttribute('aria-label'),n.textContent,n.getAttribute('title')].some((s) => clean(s) === name));
      if (results.length === 1) return results[0];
    }
  }
  function show({ tip, control, page, style }) {
    if (tip === 'end') return close();
    if (document.querySelector('dialog[open]') || current() === 'welcome') return;
    if (['focus','next','back'].includes(tip)) {
      if (!card) return;
      focusMode = tip === 'focus';
      if (tip === 'next' && index === steps.length-1) return close();
      if (!focusMode) index = Math.max(0,index+(tip === 'next' ? 1 : -1));
      return draw();
    }
    close();
    const seek = first('#seek') || first('#names'), styleButton = first('#strip .customize');
    const name = current(), title = pageOf(name)?.title || 'Bob';
    if (tip === 'locate') {
      const item = pageOf(page);
      if (item) {
        const direct = find(item.title) || (item.of && find(item.leaf));
        const parent = item.of && find(pageOf(root(page)).title);
        steps = [[direct || parent || seek, item.title, direct ? 'Here’s the control. Say “Open your '+item.title+'” to go there.' :
          parent ? 'Open '+pageOf(root(page)).title+' and choose '+item.leaf+'.' : 'Press Ctrl K and type “'+item.title+'”.', () => go(page)]];
      } else if (style) steps = [[styleButton || seek, 'Personalize Bob', 'Choose the '+style+' tab. Your changes appear in the preview.', () => editStyle(style)]];
      else {
        const hit = find(control);
        if (!hit) return ui.toast('I can’t see a unique “'+control+'” control here. Try “Show me around”.');
        steps = [[hit, control[0].toUpperCase()+control.slice(1), 'I’ve outlined it. Say “Help more” to dim the rest of the window.']];
      }
    } else steps = [
      [first('#page h1') || first('#page h2'), title, tips[name] || 'You’re in '+title+'. Ask “Where is…” followed by the label on a button.'],
      [first('#page .leaves'), 'Related pages', 'Switch between these tabs by name. Try “Open visual lessons”.'],
      [seek, 'Find anything', 'Press Ctrl K to find a page or setting. You can also say “Take me to my study guides”.'],
      [styleButton, 'Make it yours', 'Choose Working to change the monitor ring and text highlights. Say “Open your working ring settings”.', () => editStyle('Working')],
      [first('#strip .screen-mode'), 'Full screen', 'Press F11 or say “Go full screen”. Say “Exit full screen” to return.'],
    ];
    steps = steps.filter(([el]) => visible(el));
    if (!steps.length) return ui.toast('Use Ctrl K to find a page or setting.');
    index = 0;
    focusMode = false;
    card = h('section', {class:'way-card', 'aria-label':'Window guide'});
    ring = h('div', {class:'way-ring', 'aria-hidden':'true'});
    document.body.append(ring,card);
    observer = new ResizeObserver(reposition);
    addEventListener('scroll',reposition,true);
    addEventListener('resize',reposition);
    document.addEventListener('keydown',key,true);
    announce(true);
    draw();
  }
  return { show, close };
}
