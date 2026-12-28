'use strict';
// What the page "Privacy" says about this moment: what of him listens, looks and keeps something, as it is set just now.
// The words about what goes where stand in renderer/home/privacy.js and follow the README.
const OPENAI = 'https://platform.openai.com/docs/guides/your-data';

module.exports = (ctx) => {
  const { home, settings, talk, shell, onSettings } = ctx;
  const get = (k) => settings.get(k);
  const count = async (page, name, of) => {
    const list = of(await home.ask(page, name).catch(() => null));
    return Array.isArray(list) ? list.length : null;
  };

  /** What the microphone is for just now. */
  function ear() {
    if (talk.active && talk.muted) return 'muted';
    if (talk.active) return talk.dozing ? 'name' : 'on';
    return get('wakeWord') ? 'name' : 'off';
  }

  home.page('privacy', {
    async view() {
      const there = home.pages(), has = (page) => there.includes(page);
      return {
        ear: ear(), working: !!ctx.agent?.running, live: get('conversation') === 'natural', approval: get('approval'), updates: get('updates') !== false,
        memory: has('memory') && { on: get('memory') !== false, count: await count('memory', 'list', (v) => v?.items) },
        files: has('files') && { on: get('fileSearch') !== false },
        writing: has('writing') && { on: get('suggest') === true, cloud: ctx.parts?.writing?.options?.().cloud !== false },
        photos: has('photos') && { on: get('photoSearch') === true, faces: get('photoFaces') === true },
        proof: has('proof') && { on: get('proof') === true, cloud: get('proofCloud') === true },
        templates: has('templates') && ctx.parts?.templates?.looks?.(),
        rewind: has('rewind') && { on: get('rewind') === true, days: get('rewindDays') },
        history: has('history') && { days: get('keepUndo') },
        connections: has('connections') && { count: await count('connections', 'state', (v) => v && [...(v.mail || []), ...(v.calendar || []), ...(v.apps || [])]) },
      };
    },
    openai: () => void shell.openExternal(OPENAI),
  });
  talk.on('state', () => home.tell('privacy', {}));
  onSettings?.(() => home.tell('privacy', {}));
  return {};
};
