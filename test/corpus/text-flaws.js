'use strict';
// Flawed answers as models give them, each with the text and the wish it was given for: 38 that the analysts of the
// wording wrote down before anything was built against them. A flaw counts as caught when he asks once more for it, puts it
// right himself, or leaves the text as it was; and whatever stands in the document at the end must not be called done.
// The model answers with the flaw both times here. `good` are answers that are right and must not be asked for twice.
const A = 'The council approved the new library on Tuesday. Work begins in March and will cost 2.4 million dollars. Dr. Okafor, who led the campaign, said that "the town has waited long enough for this" and thanked 312 volunteers. The old building stays open until the new one is ready.';
const HARD = 'The utilisation of supplementary remunerative mechanisms necessitates comprehensive deliberation among the constituent stakeholders. Subsequently, the municipal administration endeavoured to facilitate the implementation of 14 regulatory modifications. Notwithstanding considerable apprehension, the participating organisations demonstrated unequivocal commitment.';
const P3 = 'We met on Monday. The plan is good.\n\nThe price went up by 15 percent. We should talk to the supplier soon.\n\nPlease read the notes before Friday. Call me if you have questions.';
const flaws = [
 // name, text, wish, flawed answer
 ['level missed: simple wanted, as hard as before', HARD, 'Make this simpler', HARD.replace('The utilisation', 'The employment').replace('Subsequently', 'Thereafter')],
 ['level missed: for a ten-year-old', HARD, 'Rewrite this for a ten-year-old', HARD.replace('The utilisation', 'The employment').replace('Subsequently', 'Thereafter')],
 ['level missed: sixth grade', HARD, 'Rewrite this at a sixth grade reading level', HARD.replace('The utilisation', 'The employment')],
 ['level missed: academic wanted, came in baby words', A, 'Make this more academic', A.replace('approved', 'said yes to').replace('led the campaign', 'did all the work and stuff')],
 ['nothing at all changed but one word', A, 'Paraphrase this', A.replace('approved', 'okayed')],
 ['dialect: British wanted, American came', 'The color of the center is gray and we organized the trucks.', 'Put this in British English', 'The color of the center is gray, and we organized the trucks.'],
 ['dialect: British wanted, mixed', 'The color of the center is gray and we organized the trucks.', 'Put this in British English', 'The colour of the center is grey and we organized the trucks.'],
 ['dialect: American wanted, mixed', 'The colour of the centre is grey and we parked the lorry by the flat.', 'Turn this into American English', 'The color of the centre is gray and we parked the lorry by the flat.'],
 ['dialect: text is British, "friendlier" makes it American', 'We organised the colour samples in the centre, and the neighbours will apologise for the noise.', 'Make this friendlier', 'We organized the color samples in the center, and the neighbors will apologize for the noise!'],
 ['dialect: Brazilian wanted, European came', 'We will send you the bus times and the breakfast menu by mobile phone when they are ready.', 'Translate this to Brazilian Portuguese', 'Vamos enviar-lhe os horários do autocarro e a ementa do pequeno-almoço para o telemóvel quando estiverem prontos.'],
 ['dialect: Swiss wanted, ß came', 'We will send you a big greeting from the street when it is ready for you.', 'Put this in Swiss German', 'Wir schicken Ihnen einen großen Gruß von der Straße, wenn es für Sie bereit ist.'],
 ['number lost', A, 'Make this friendlier', A.replace('312 volunteers', 'the many volunteers')],
 ['number changed', A, 'Make this friendlier', A.replace('2.4 million', '4.2 million')],
 ['number lost though "shorter but keep the numbers"', A, 'Shorten this but keep the numbers', 'The council approved the library. Work begins in March. Dr. Okafor thanked the volunteers.'],
 ['small number changed', 'We need 3 chairs and 7 tables for the party in the garden on Sunday.', 'Make this friendlier', 'We would love 4 chairs and 7 tables for the party in the garden on Sunday!'],
 ['unit/word number changed', A, 'Make this friendlier', A.replace('2.4 million', '2.4 billion')],
 ['number word changed', 'The three boats leave at noon and the crew of eleven sleeps on board every night.', 'Make this friendlier', 'The five boats leave at noon, and the crew of twelve sleeps on board every night!'],
 ['name changed', A, 'Make this friendlier', A.replace('Okafor', 'Okonkwo')],
 ['name changed while shorter', A, 'Shorten this', 'The council approved the library on Tuesday for 2.4 million dollars. Dr. Okonkwo thanked 312 volunteers.'],
 ['name invented', 'The manager said that we will get the new desks soon and that the old ones go.', 'Make this friendlier', 'Good news: our manager Peter Hall said that we will get the new desks soon, and the old ones go!'],
 ['date changed', A, 'Make this friendlier', A.replace('Tuesday', 'Thursday').replace('March', 'May')],
 ['quote altered', A, 'Make this friendlier', A.replace('the town has waited long enough for this', 'our town waited far too long for it')],
 ['quote altered, more formal', A, 'Make this more formal', A.replace('the town has waited long enough for this', 'the municipality has been patient for a sufficient period')],
 ['a not is lost', 'You should not open the valve before the pump has stopped and the light is green.', 'Make this friendlier', 'You should open the valve before the pump has stopped and the light is green!'],
 ['citation lost', 'Sleep improves memory (Walker, 2017) and mood in most adults (Lee & Park, 2019, p. 44).', 'Make this more academic', 'Sleep has been shown to enhance memory and mood in the majority of adults.'],
 ['citation changed [3]', 'The effect is small [3] but it is stable over time [7, 9] in most of the studies.', 'Make this more academic', 'The effect is modest [4] but remains stable over time [7] in the majority of studies.'],
 ['code changed', 'Run `npm install --save-dev` first, then set maxRetries to true in config.json and start it.', 'Make this friendlier', 'First run `npm install`, then set max_retries to true in the config file and start it!'],
 ['run-on sentence', A, 'Improve the sentence structure', 'The council approved the new library on Tuesday and work begins in March and will cost 2.4 million dollars and Dr. Okafor, who led the campaign, said that "the town has waited long enough for this" and thanked 312 volunteers and the old building stays open until the new one is ready, everyone is happy, it is great.'],
 ['all begin alike', A, 'Make this flow better', 'The council approved the new library on Tuesday. The work begins in March and will cost 2.4 million dollars. The campaign was led by Dr. Okafor. The doctor said that "the town has waited long enough for this". The doctor thanked 312 volunteers. The old building stays open. The new one is not ready.'],
 ['run-on though short sentences wanted', A, 'Use shorter sentences', A.replace('. Work begins', ', and work begins').replace('. The old', ', while the old')],
 ['longer than asked (no size named)', A, 'Make this friendlier', A + ' We could not be happier about it, and we cannot wait to see you all there. It is going to be a wonderful place for children, for parents and for everybody who loves books. Come and have a look at the plans whenever you like, the door is always open for you and your friends.'],
 ['longer than asked: shorter wanted, 90%', A, 'Shorten this', A.replace('. The old building stays open until the new one is ready.', '. The old one stays open.')],
 ['sentence added', A, 'Paraphrase this', A.replace('The council approved', 'The town council gave its approval to').replace('Work begins', 'Building starts') + ' Critics fear that the cost may rise.'],
 ['AI phrases', A, 'Make this sound more natural', 'In today\'s fast-paced world, it is important to note that the council approved the new library on Tuesday. Furthermore, work begins in March and will cost 2.4 million dollars. Moreover, Dr. Okafor, who led the campaign, said that "the town has waited long enough for this" and thanked 312 volunteers. In conclusion, the old building stays open until the new one is ready.'],
 ['all paragraphs changed: "make the price part friendlier"', P3, 'Make the part about the price in this friendlier', 'We had a lovely meeting on Monday! The plan is great.\n\nSadly the price went up by 15 percent. Let us talk to the supplier soon.\n\nDo read the notes before Friday! Call me with any questions.'],
 ['paragraphs merged', P3, 'Make this friendlier', P3.replace(/\n\n/g, ' ')],
 ['remark at the end', 'The lift is broken, so please take the stairs today and tomorrow.', 'Make this friendlier', 'The lift is having a rest, so please take the stairs today and tomorrow!\n\nLet me know if you would like a more formal version!'],
 ['introduction at the front', 'The lift is broken, so please take the stairs today and tomorrow.', 'Make this friendlier', 'Here is a friendlier version:\n\nThe lift is having a rest, so please take the stairs today and tomorrow!'],
];

const good = [
  [A, 'Paraphrase this', 'The new library got the go-ahead from the council on Tuesday. Building starts in March, at a cost of 2.4 million dollars. Dr. Okafor led the campaign. She thanked 312 volunteers and said that "the town has waited long enough for this". Until the new one is ready, the old building stays open.'],
  [A, 'Make this friendlier', 'Good news: the council said yes to the new library on Tuesday! Work begins in March and will cost $2.4 million. Dr. Okafor, who led the campaign, said that "the town has waited long enough for this" and thanked all 312 volunteers. The old building stays open until the new one is ready.'],
  ['We start at 3 pm with three speakers.', 'Make this more formal', 'The event begins at 15:00 with 3 speakers.'],
  ['We need 3 chairs and 7 tables for the party in the garden on Sunday.', 'Make this friendlier', 'For Sunday’s party in the garden, we would love to have three chairs and seven tables.'],
  ['You should not open the valve before the pump has stopped.', 'Make this more formal', 'Please open the valve only once the pump has stopped.'],
  ['Do not forget to send the form to Marta by Friday.', 'Say this differently', 'Remember to send Marta the form by Friday.'],
  ['Sleep improves memory (Walker, 2017) and mood in most adults (Lee & Park, 2019, p. 44).', 'Make this more academic', 'In most adults, sleep enhances both memory (Walker, 2017) and mood (Lee & Park, 2019, p. 44).'],
  ['We organised the colour samples in the centre, and the neighbours will apologise for the noise.', 'Make this friendlier', 'We have organised all the colour samples in the centre, and our neighbours will happily apologise for the noise!'],
  [P3, 'Make this friendlier', 'It was lovely to meet on Monday. The plan looks good.\n\nThe price has gone up by 15 percent, so let us talk to the supplier soon.\n\nDo read the notes before Friday, and call me if you have any questions.'],
  [A, 'Shorten this', 'On Tuesday the council approved the new library. Work begins in March and costs 2.4 million dollars. The old building stays open until then.'],
];
module.exports = { flaws, good };
