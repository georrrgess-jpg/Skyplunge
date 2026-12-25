'use strict';
// How people ask for what changes by the hour. For each: who answers, and for money what it comes to, [amount, from, to].
module.exports = [
  // scores
  ['What’s the score of the Suns game?', 'scores'], ['Suns score', 'scores'], ['Did the Suns win last night?', 'scores'], ['How did the Suns do yesterday?', 'scores'], ['Who won the Suns game?', 'scores'],
  ['Are the Suns winning?', 'scores'], ['Is the Suns game over?', 'scores'], ['Is the Suns game over yet?', 'scores'], ['How much time is left in the Suns game?', 'scores'], ['Have the Suns won?', 'scores'],
  ['When is the next Suns game?', 'scores'], ['What time do the Suns play tonight?', 'scores'], ['Who do the Suns play next?', 'scores'], ['Do the Suns play today?', 'scores'], ['Where are the Suns in the standings?', 'scores'],
  ['What was the final score of the Suns game?', 'scores'], ['By how much did the Suns win?', 'scores'], ['How many points did the Suns score?', 'scores'], ['Suns Bucks score', 'scores'], ['Who’s winning Suns or Bucks?', 'scores'],
  ['Suns versus Bucks', 'scores'], ['Did the Suns beat the Bucks?', 'scores'], ['Give me an update on the Suns game', 'scores'], ['Any score in the Suns game?', 'scores'], ['How’s the Suns game going?', 'scores'],
  ['What are the NBA scores?', 'scores'], ['NBA scores from last night', 'scores'], ['What NBA games are on tonight?', 'scores'], ['Who’s playing in the NBA tonight?', 'scores'], ['Show me today’s NBA scores', 'scores'],
  // money
  ['How much is 50 euros in dollars?', 'money', [50, 'EUR', 'USD']], ['50 euros to dollars', 'money', [50, 'EUR', 'USD']], ['Convert 200 Swiss francs to euros', 'money', [200, 'CHF', 'EUR']], ['What’s 100 dollars in pounds?', 'money', [100, 'USD', 'GBP']],
  ['Euro to dollar', 'money', [1, 'EUR', 'USD']], ['What’s the euro worth in dollars?', 'money', [1, 'EUR', 'USD']], ['How much is a pound in dollars right now?', 'money', [1, 'GBP', 'USD']], ['What’s the dollar to euro rate?', 'money', [1, 'USD', 'EUR']],
  ['What’s the euro dollar exchange rate?', 'money', [1, 'EUR', 'USD']], ['How much is 50 euros?', 'money', [50, 'EUR', 'USD']], ['What is 3 and a half thousand yen in dollars?', 'money', [3500, 'JPY', 'USD']], ['How many dollars do I get for 80 euros?', 'money', [80, 'EUR', 'USD']],
  ['How many euros is 25 bucks?', 'money', [25, 'USD', 'EUR']], ['What’s fifty euros in dollars?', 'money', [50, 'EUR', 'USD']], ['How much is twenty five pounds in euros?', 'money', [25, 'GBP', 'EUR']], ['19.99 pounds in dollars', 'money', [19.99, 'GBP', 'USD']],
  ['What does 1,200 Danish kroner come to in dollars?', 'money', [1200, 'DKK', 'USD']], ['How much is €35 in US dollars?', 'money', [35, 'EUR', 'USD']], ['500 Egyptian pounds in dollars', 'money', [500, 'EGP', 'USD']], ['How much is 300 pesos in dollars?', 'money', [300, 'MXN', 'USD']],
  ['Change 40 dollars into Canadian dollars', 'money', [40, 'USD', 'CAD']], ['How much would 60 euros be in dollars?', 'money', [60, 'EUR', 'USD']], ['What’s the exchange rate for euros?', 'money', [1, 'EUR', 'USD']], ['2 million won in dollars', 'money', [2e6, 'KRW', 'USD']],
  // news
  ['What’s in the news?', 'news'], ['What’s the news today?', 'news'], ['Give me the headlines', 'news'], ['Read me the news', 'news'], ['Any big news today?', 'news'], ['What’s going on in the world?', 'news'],
  ['What’s new in the world?', 'news'], ['Latest tech news', 'news'], ['What’s the latest business news?', 'news'], ['What are today’s top stories?', 'news'], ['What’s happening in the world today?', 'news'], ['Catch me up on the news', 'news'],
  // the sun
  ['When does the sun set?', 'sun'], ['What time is sunset?', 'sun'], ['When’s sunset tonight?', 'sun'], ['Sunset time', 'sun'], ['What time does the sun come up tomorrow?', 'sun'], ['When will it get dark?', 'sun'],
  ['How long until sunset?', 'sun'], ['What time does it get dark today?', 'sun'], ['When is sunrise in Paris?', 'sun'], ['When does the sun go down in Lisbon tomorrow?', 'sun'], ['Is the sun still up?', 'sun'], ['How long is the day today?', 'sun'],
  // not theirs: about what is on the screen, something else to do, or a question for the model
  ['How much is that in euros?', null], ['Convert the table to euros', null], ['20 pounds in kilograms', null], ['How much is a ticket in euros?', null], ['How much is 50 pounds of flour?', null], ['Write 50 euros in the box', null], ['How many pounds are in a stone?', null],
  ['What’s the score in the document?', null], ['Any news from Sam?', null], ['What’s the news on this page?', null], ['Open the news', null], ['Why does the sun set?', null], ['Is the sun a star?', null], ['When is sunset in the photo?', null], ['Who won the Super Bowl?', null], ['How long is the day on Mars?', null],
  ['Buy tickets for the Suns game', null], ['Email the score to Ana', null], ['How much is it?', null], ['Is the game over?', null], ['How many dollars are in the budget?', null], ['Is 50 euros a lot?', null], ['What is a yen?', null], ['What should I know about today?', null], ['What are the stories in this folder?', null], ['What’s the latest on the Chicago office?', null], ['Is the meeting over yet?', null], ['How long is left?', null], ['Is the light on?', null],
];
