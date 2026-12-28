'use strict';
// Lets the model put up a wall of the user's own photos when their words are too free for ../photos/voice.js. It is told
// how the search went, never what is on the photos or what they are called.
const pack = (module.exports = {
  photos: null, // { on(), find(words), line() }, from ../parts/photos
  order: 62,
  when: { test: (text) => !!pack.photos?.on() && /\b(?:my|our|i|we)\b/i.test(text) && /\b(?:photos?|pictures?|pics|snapshots?|selfies?)\b/i.test(text) && !/\bfrom the (?:web|internet)\b/i.test(text) },
  section: 'photos WORDS          a wall of the user\'s own photos that fit, on their PC: what is on them, a place, a time, "without people". photos my daughter on a swing last summer. You do not see them. End the call there',
  ops: {
    photos: {
      quiet: true,
      words: true,
      parse: (rest) => {
        const said = rest.trim().replace(/^["“](.*)["”]$/, '$1');
        if (!said) throw new Error('photos needs words: what is on them, a place or a time');
        return { said };
      },
      describe: () => 'Looking through your photos',
      run: async (agent, cmd, { batch }) => {
        const { photos } = pack;
        if (!photos?.on()) throw new Error('photo search is switched off or not set up. They can do that in Bob’s window under “Your photos”');
        const got = await photos.find(cmd.said);
        batch.opened = true;
        batch.notes.push(`The wall is up in Bob’s window. ${got?.answer || photos.line()}`);
      },
    },
  },
});
