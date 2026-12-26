'use strict';
module.exports = {
  title: 'From DNA to protein', subject: 'Living things', hue: 'violet',
  words: 'dna, gene, genes, protein, proteins, cell, cells, the cell, mutation, mutations, genetics, rna, mrna, ribosome, transcription, translation, sickle cell, how genes work, how dna works, genetic code',
  idea: 'Three letters stand for one building block. Change a letter, and see what comes of it.',
  vars: [
    { id: 'kind', name: 'The gene is', options: ['unchanged', 'swapped', 'one short'], start: 0, say: 'Swap one letter for another, or leave one out.', words: 'gene, change, mutation, kind' },
    { id: 'at', name: 'At letter', unit: '', min: 1, max: 42, step: 1, start: 20, digits: 0, say: 'The first 42 letters of the gene for a part of haemoglobin, the red of the blood.', words: 'letter, position, place, at letter' },
    { id: 'to', name: 'New letter', options: ['A', 'C', 'G', 'T'], start: 3, say: 'Counts only when a letter is swapped.', words: 'new letter, to' },
  ],
  out: {
    joined: { name: 'Building blocks joined', digits: 0 }, copied: { name: 'Letters copied', digits: 0 }, wrong: { name: 'Blocks that differ', digits: 0 }, stop: { name: 'Ends at block', digits: 0 }, sickle: { name: 'Sickle cells', digits: 0 }, silent: { name: 'Changed, but no harm', digits: 0 }, frame: { name: 'All shifted', digits: 0 },
  },
  time: { span: 100, unit: '%', name: 'How far it has come', rate: 7, digits: 0, marks: [[0, 'Copied in the nucleus'], [45, 'Read by the ribosome']] },
  layers: [{ id: 'letters', name: 'Letters', on: true, words: 'letters, bases' }],
  places: [
    { id: 'cell', name: 'A cell', size: 1.6e-5, frame: [800, 450, 1600, 900], parts: [
      { id: 'nucleus', name: 'Nucleus', at: [610, 470], label: [380, 200], r: 180, lens: 110, inside: 'copy', out: 'copied', what: 'Here lies the DNA: two metres of thread, wound up in a ball a hundredth of a millimetre wide.', does: 'It never leaves this room. Only copies do.' },
      { id: 'ribo', name: 'Ribosomes', at: [1010, 520], label: [1010, 790], r: 60, lens: 118, glass: [1360, 610], inside: 'ribo', out: 'joined', what: 'Millions of tiny machines, two of a kind each.', does: 'They read the copy and build the protein.' },
      { id: 'mito', name: 'Mitochondria', at: [1080, 250], label: [1250, 130], r: 70, what: 'The power stations of the cell.', does: 'They burn sugar with oxygen. They too were once free bacteria.' },
      { id: 'skin', name: 'Cell membrane', at: [360, 690], label: [200, 830], r: 60, what: 'A film of fat, two molecules thick.', does: 'It decides what comes in and what goes out.' },
      { id: 'red', name: 'What comes of it', at: [1370, 210], label: [1420, 60], r: 100, what: 'A red blood cell, full of the finished protein.', does: 'With one wrong block the protein clumps, and the cell bends like a sickle.' },
    ] },
    { id: 'copy', name: 'In the nucleus: copying', size: 1.6e-8, parts: [
      { id: 'dna', name: 'DNA', at: [330, 380], label: [260, 150], r: 100, what: 'Two strands, joined by pairs of letters: A always with T, and C always with G.', does: 'So each strand tells what the other one says.' },
      { id: 'pol', name: 'Copying machine', at: [800, 420], label: [800, 90], r: 170, out: 'copied', what: 'RNA polymerase.', does: 'It opens the strands and builds a copy of one side, some 40 letters a second.' },
      { id: 'rna', name: 'The copy', at: [560, 720], label: [420, 850], r: 90, what: 'A single strand, called messenger RNA. It says U where DNA says T.', does: 'It goes out through a pore, to the ribosomes.' },
    ] },
    { id: 'ribo', name: 'At the ribosome: building', size: 4e-8, parts: [
      { id: 'mrna', name: 'The copy', at: [240, 620], label: [200, 800], r: 90, what: 'It is drawn through, three letters at a time.', does: 'Four letters in threes give 64 words, enough for 20 building blocks and a stop.' },
      { id: 'trna', name: 'Carrier', at: [1010, 420], label: [1220, 300], r: 80, what: 'A small RNA. Below it has three letters, on top the building block that belongs to them.', does: 'Only one that fits below can dock.' },
      { id: 'chain', name: 'The protein', at: [500, 180], label: [260, 90], r: 120, out: 'joined', what: 'A chain of amino acids.', does: 'It folds by itself. Some blocks shun water and hide inside. That gives the shape, and the shape does the work.' },
    ] },
  ],
  charts: [{ name: 'Which blocks shun water', of: 'own', id: 'shun', x: { name: 'Block', digits: 0 }, y: { digits: 0 } }, { name: 'How it goes on', of: 'time', lines: [['copied', 'violet'], ['joined', 'gold']], y: { digits: 0 }, n: 100 }],
  tries: [
    { do: 'Make sickle cells: swap the one letter that causes them.', hint: 'It is letter 20, in the word GAG. Which new letter makes GTG of it?', when: 'sickle = 1', so: 'One letter among three billion. A block that shuns water now sits on the outside, so the proteins stick together, and the red cells bend and clog the vessels. Where there is malaria, one such gene helps to survive it. That is why it has stayed.' },
    { do: 'Swap a letter without anything changing in the protein.', hint: 'Several words mean the same. The third letter of a word is often the one that does not matter.', when: 'silent = 1', so: 'There are 64 words for 20 blocks, so many have a twin. The code forgives a good deal. Many changes in our genes go unnoticed for this reason.' },
    { do: 'Now leave one letter out, near the beginning.', hint: 'The gene is “one short”. What happens to all the words after it?', when: '(frame = 1) * (wrong >= 6)', so: 'All the words after it are shifted, like a sentence with a letter missing and the gaps left where they were. As a rule nothing useful comes of it. Leaving out three letters in a row does far less harm.' },
  ],
  notice: [{ ask: 'All your cells have the same DNA. Why is a nerve cell not a muscle cell?', answer: 'Each cell copies only some of its genes. Which ones, is decided by other proteins that sit on the DNA like bookmarks.' }, { ask: 'The virus vaccine of 2020 was made of messenger RNA. What did it do in the cell?', answer: 'The same as this copy here: ribosomes read it and built one protein of the virus, so that the body could learn it. It never got to the DNA, and was broken up after some days.' }],
  tour: [
    { say: 'One of your cells. In the middle the nucleus, with the plans for all of you.', part: 'nucleus' },
    { say: 'Here the thread is opened, and one gene is copied, letter by letter.', in: 'copy', t: 12, play: true },
    { say: 'The copy leaves the nucleus and comes to a ribosome. It reads three letters at a time, and for each three one building block is added.', in: 'ribo', t: 58, play: true },
    { say: 'This is how the red of your blood is made. Now change a single letter, and see what comes of it.', home: true, set: { kind: 1 }, t: 100, part: 'red' },
  ],
  near: [['heart', 'Drives the blood that this protein makes red'], ['leaf', 'Plants read the very same code'], ['neural', 'Another thing that learns, in a different way'], ['Evolution', 'What many small changes lead to'], ['How vaccines work', 'They let your cells build a warning'], ['Gene scissors', 'Changing a letter on purpose']],
  simple: 'Only the first 14 words of the real gene. In the cell pieces are cut out of the copy first, and the first block is taken off at the end.',
};
