'use strict';
// Fictional dictation, written in pairs. The second string is the text a writer wanted
// to leave in the field, including whitespace and punctuation. No generated variations.
const samples = [];
const app = { plain: 'notepad', chat: 'slack', mail: 'gmail', document: 'word', comment: 'code', search: 'chrome' };
function sample(field, raw, target, style = '') {
  samples.push({ field, app: app[field], raw, target, style });
}

// 1–15. Short replies and conversational pauses.
sample('chat', 'um on my way', 'On my way');
sample('chat', 'uhh, did the bus leave yet', 'Did the bus leave yet?');
sample('chat', 'I can, um, meet you outside.', 'I can meet you outside.');
sample('chat', 'yeah, uh, that sounds great!', 'Yeah, that sounds great!');
sample('chat', 'Erm... where are the keys?', 'Where are the keys?');
sample('chat', 'I was, like, half asleep', 'I was half asleep');
sample('chat', 'You know, we could walk instead', 'We could walk instead');
sample('chat', 'No, um, I never got it.', 'No, I never got it.');
sample('chat', 'uh can you pick up rice on the way home', 'Can you pick up rice on the way home?');
sample('chat', 'hmm, I like the green one', 'I like the green one');
sample('chat', 'I think, you know, it might rain', 'I think it might rain');
sample('chat', 'oh wow, um, congratulations!', 'Oh wow, congratulations!');
sample('chat', 'is that, uh, your bike', 'Is that your bike?');
sample('chat', 'um, thanks for the ride 😊', 'Thanks for the ride 😊');
sample('chat', 'yeah um no worries', 'Yeah, no worries');

// 16–30. Mid-sentence interruptions and abandoned starts.
sample('plain', 'I I left the tickets upstairs', 'I left the tickets upstairs.');
sample('document', 'The the second draft is ready.', 'The second draft is ready.');
sample('mail', 'Could you could you resend the attachment', 'Could you resend the attachment?');
sample('chat', 'we we we should catch up soon', 'We should catch up soon');
sample('plain', 'I was going to, I was going to stop at the bank', 'I was going to stop at the bank.');
sample('document', 'The comp- comparison took an hour.', 'The comparison took an hour.');
sample('plain', 'Please s-send the invite.', 'Please send the invite.');
sample('mail', 'I wanted to— I wanted to check the delivery window.', 'I wanted to check the delivery window.');
sample('chat', 'We could, um, we could split a cab', 'We could split a cab');
sample('document', 'In the in the next chapter we examine tides.', 'In the next chapter we examine tides.');
sample('plain', 'Can we— can we move the lamp', 'Can we move the lamp?');
sample('mail', 'Please please keep the original receipt', 'Please keep the original receipt.');
sample('plain', 'I was thinking— could we leave after lunch?', 'Could we leave after lunch?');
sample('chat', 'I want to... I need to go', 'I need to go');
sample('document', 'It was it was a very very long night.', 'It was a very very long night.');

// 31–45. Corrections to people and places. Some lack ASR punctuation.
sample('mail', 'Send the draft to Nina, no, I mean Nora.', 'Send the draft to Nora.');
sample('chat', 'Tell Jules, sorry, Jo I’m late', 'Tell Jo I’m late');
sample('plain', 'I met Theo I mean Leo at the gate', 'I met Leo at the gate.');
sample('document', 'The author was Maya Patel, or rather, Mina Patel.', 'The author was Mina Patel.');
sample('plain', 'Call Asha, no wait, call Imran.', 'Call Imran.');
sample('mail', 'Please copy Eva, actually, Ava on the reply.', 'Please copy Ava on the reply.');
sample('chat', 'meet me in Leeds no York at noon', 'Meet me in York at noon');
sample('plain', 'Leave it with the concierge, I mean with the porter.', 'Leave it with the porter.');
sample('plain', 'The guest is Dr. Chen, I meant Dr. Chang.', 'The guest is Dr. Chang.');
sample('document', 'We drove to Austin, no, to Dallas, then home.', 'We drove to Dallas, then home.');
sample('mail', 'Please ask Dan, no, Daniel, about next week.', 'Please ask Daniel about next week.');
sample('chat', 'I meant to say I’m sorry, um, Kai.', 'I meant to say I’m sorry, Kai.');
sample('plain', 'Address it to Lee, scratch that, address it to Grace.', 'Address it to Grace.');
sample('plain', 'Book the blue room, no, the red room.', 'Book the red room.');
sample('chat', 'We’re at the west entrance, I mean the east entrance', 'We’re at the east entrance');

// 46–60. Quantities, dates, times and units.
sample('plain', 'Meet on Monday, no, Tuesday, at 3.', 'Meet on Tuesday at 3.');
sample('document', 'Sales rose by twelve, make that thirteen percent.', 'Sales rose by thirteen percent.');
sample('mail', 'The total is $24.90, sorry, $29.40.', 'The total is $29.40.');
sample('chat', 'be there at 6 no 7 tonight', 'Be there at 7 tonight');
sample('plain', 'The deadline is March 5th, I mean March 15th.', 'The deadline is March 15th.');
sample('plain', 'Pick up two, uh, no, three loaves of bread.', 'Pick up three loaves of bread.');
sample('mail', 'Can we meet at 2:30, actually 3:30 p.m. tomorrow?', 'Can we meet at 3:30 p.m. tomorrow?');
sample('document', 'The sample weighed 18 grams, correction, 80 grams.', 'The sample weighed 80 grams.');
sample('plain', 'Our room is 204 no wait 240', 'Our room is 240.');
sample('chat', 'make it Friday at 3, no, Saturday at 4', 'Make it Saturday at 4');
sample('plain', 'It takes ten minutes, no, fifteen.', 'It takes fifteen minutes.');
sample('mail', 'We can host six guests, make that eight guests, on Sunday.', 'We can host eight guests on Sunday.');
sample('plain', 'Send 12 boxes on Monday, no, Wednesday.', 'Send 12 boxes on Wednesday.');
sample('document', 'The loss was 1.2%, I mean 1.02%.', 'The loss was 1.02%.');
sample('plain', 'Reserve for Tuesday, no Wednesday, no, Thursday at 11.', 'Reserve for Thursday at 11.');

// 61–75. Entire thoughts change, sometimes including polarity.
sample('plain', 'I can do it, no, I can’t do it.', 'I can’t do it.');
sample('chat', 'I’ll walk, scratch that, I’ll take the train', 'I’ll take the train');
sample('mail', 'Do send it. No, I mean don’t send it.', 'Don’t send it.');
sample('document', 'The door was open. Scratch that. The door was locked.', 'The door was locked.');
sample('chat', 'forget lunch, no wait, let’s keep lunch', 'Let’s keep lunch');
sample('plain', 'The blue one, sorry, the green one is mine.', 'The green one is mine.');
sample('mail', 'Please cancel my order. Actually, please keep my order.', 'Please keep my order.');
sample('chat', 'I thought I could, uh, I mean I can’t make it', 'I can’t make it');
sample('plain', 'Bring the map. Turn left, scratch that, turn right.', 'Bring the map. Turn right.');
sample('document', 'There is a delay, correction, there is no delay.', 'There is no delay.');
sample('plain', 'We can’t, no, we can finish today.', 'We can finish today.');
sample('chat', 'it’s not ready, wait, it is ready', 'It is ready');
sample('mail', 'I need the invoice, sorry, I need the receipt.', 'I need the receipt.');
sample('plain', 'It is Tuesday, no, not Tuesday, Thursday.', 'It is Thursday.');
sample('document', 'Costs increased by five— sorry, decreased by five percent.', 'Costs decreased by five percent.');

// 76–90. Lists, including things often mistaken for list separators.
sample('plain', 'Shopping list: um milk, bread and eggs.', 'Shopping list:\n- Milk\n- Bread\n- Eggs');
sample('document', 'Packing list: socks, uh, shoes, a raincoat.', 'Packing list:\n- Socks\n- Shoes\n- A raincoat');
sample('plain', 'um bullet point call the vet bullet point book a taxi', '- Call the vet\n- Book a taxi');
sample('mail', 'Please bring, uh, plates, napkins and cups.', 'Please bring plates, napkins and cups.');
sample('chat', 'we need milk, eggs, and uh butter', 'We need milk, eggs, and butter');
sample('plain', 'First, um, check the oil. Second, inflate the tires.', 'First, check the oil. Second, inflate the tires.');
sample('document', 'The flags are red, uh, white, and blue.', 'The flags are red, white, and blue.');
sample('plain', 'To-do list: book the venue, uh, call the band, and send invitations.', 'To-do list:\n- Book the venue\n- Call the band\n- Send invitations');
sample('mail', 'I can do Monday, um, Wednesday or Friday.', 'I can do Monday, Wednesday or Friday.');
sample('document', 'There were 1,000, uh, 2,000 and 3,000 entries.', 'There were 1,000, 2,000 and 3,000 entries.');
sample('plain', 'Grocery list, um, apples, pears, and two lemons', 'Grocery list:\n- Apples\n- Pears\n- Two lemons');
sample('plain', 'uh take out the bins, then water the plants, then lock up', 'Take out the bins, then water the plants, then lock up.');
sample('chat', 'I packed, um, a hat and gloves', 'I packed a hat and gloves');
sample('document', 'First, trim the ends, uh, then fold the paper in half.', 'First, trim the ends, then fold the paper in half.');
sample('plain', 'Three things: uh one, call Dad, two, book flights, three, pack.', 'Three things:\n- Call Dad\n- Book flights\n- Pack');

// 91–105. Several sentences, paragraph breaks, questions and mail.
sample('mail', 'Hi Rina, um, can we meet tomorrow?', 'Hi Rina,\n\nCan we meet tomorrow?');
sample('mail', 'Dear team, the the schedule is attached.', 'Dear team,\n\nThe schedule is attached.');
sample('mail', 'hello Morgan, uh thanks for the quick reply', 'Hello Morgan,\n\nThanks for the quick reply.');
sample('mail', 'Hi Ana, I I got your note. I agree. Thanks, Ray.', 'Hi Ana,\n\nI got your note. I agree.\n\nThanks,\nRay');
sample('mail', 'Um, good morning, I’ve sent the file. Please check it.', 'Good morning,\n\nI’ve sent the file. Please check it.');
sample('document', 'uh the battery failed. we checked the cables. nothing was loose.', 'The battery failed. We checked the cables. Nothing was loose.');
sample('plain', 'Wait here. I’ll, um, grab my coat. Don’t start the car.', 'Wait here. I’ll grab my coat. Don’t start the car.');
sample('chat', 'Oh! Um, really? I didn’t know.', 'Oh! Really? I didn’t know.');
sample('document', 'Dr. Lane, uh, arrived at 4 p.m. The talk was short.', 'Dr. Lane arrived at 4 p.m. The talk was short.');
sample('document', 'uh, the value was 3.14. The limit was 4.0. It passed.', 'The value was 3.14. The limit was 4.0. It passed.');
sample('plain', 'I called. I I waited. Nobody answered. I left.', 'I called. I waited. Nobody answered. I left.');
sample('mail', 'um have you read the proposal? Can we talk? I’m free after 5.', 'Have you read the proposal? Can we talk? I’m free after 5.');
sample('document', 'The trial, um, ended early. New paragraph. We need more data.', 'The trial ended early.\n\nWe need more data.');
sample('chat', 'Where are you? Uh, I’m by the sign. It says exit 6.', 'Where are you? I’m by the sign. It says exit 6.');
sample('plain', 'um it’s cold out. take the scarf. and the gloves', 'It’s cold out. Take the scarf. And the gloves.');

// 106–120. Literal queries and code comments.
sample('search', 'um cheap flights to Oslo', 'cheap flights to Oslo');
sample('search', 'how do I uh clean a cast iron pan', 'how do I clean a cast iron pan');
sample('search', 'the the best small electric cars', 'the best small electric cars');
sample('search', 'um site:example.org "red fox" -jobs', 'site:example.org "red fox" -jobs');
sample('search', 'weather in Paris, no, Prague tomorrow', 'weather in Prague tomorrow');
sample('search', 'uh C++ vector erase example', 'C++ vector erase example');
sample('search', '2025, I mean 2026 lunar eclipse', '2026 lunar eclipse');
sample('search', 'um flights under $500 from SFO', 'flights under $500 from SFO');
sample('comment', 'uh skip empty rows', 'skip empty rows');
sample('comment', 'return the the cached value if present', 'return the cached value if present');
sample('comment', 'um do not call flushQueue twice', 'do not call flushQueue twice');
sample('comment', 'Retry, uh, after 250 ms.', 'Retry after 250 ms.');
sample('comment', 'use getUserById, um, only for signed-in users', 'use getUserById only for signed-in users');
sample('comment', 'um keep `user_id` unchanged', 'keep `user_id` unchanged');
sample('comment', 'TODO: uh handle HTTP 429 before retrying', 'TODO: handle HTTP 429 before retrying');

// 121–135. Meaningful repetitions, negatives, quotations and names.
sample('plain', 'I had had, um, enough by then.', 'I had had enough by then.');
sample('document', 'I know that that, uh, sounds odd.', 'I know that that sounds odd.');
sample('chat', 'no no no, um, don’t touch that!', 'No no no, don’t touch that!');
sample('plain', 'It’s, uh, really really good.', 'It’s really really good.');
sample('mail', 'I would like, uh, the list of attendees.', 'I would like the list of attendees.');
sample('chat', 'do you know, um, where she went', 'Do you know where she went?');
sample('document', 'He said “um” twice, uh, then sat down.', 'He said “um” twice, then sat down.');
sample('plain', 'um the word like can be a verb.', 'The word like can be a verb.');
sample('plain', 'We need no more than, um, two rooms.', 'We need no more than two rooms.');
sample('chat', 'I’m sorry, uh, I actually can’t come.', 'I’m sorry, I actually can’t come.');
sample('document', 'They left, uh, on Friday, April 3, 2026.', 'They left on Friday, April 3, 2026.');
sample('mail', 'Please email, uh, Zoë O’Neill at zoe@example.org.', 'Please email Zoë O’Neill at zoe@example.org.');
sample('plain', 'The code is seven seven, um, four zero.', 'The code is seven seven four zero.');
sample('chat', 'well, uh, I mean it this time', 'Well, I mean it this time');
sample('document', 'An an- analysis of New York, New York, was published.', 'An analysis of New York, New York, was published.');

// 136–150. Style requests and harder combinations of several phenomena.
sample('chat', 'uh thanks again.', 'thanks again', 'lowercase, no final periods');
sample('document', 'um please send your comments', 'Please send your comments.', 'formal');
sample('plain', 'uh running late', 'Running late', 'no final period');
sample('chat', 'we we made it', 'We made it.', 'full sentences');
sample('mail', 'Hi Max, um, could you take a look', 'Hi Max,\n\nCould you take a look?', 'professional');
sample('plain', 'The meeting is on Monday, er, I mean Tuesday at three, no, four.', 'The meeting is on Tuesday at four.');
sample('chat', 'I I texted Ari, no sorry, Aria. She’s, um, on her way!', 'I texted Aria. She’s on her way!');
sample('plain', 'um, leave in ten, make that twenty minutes. Don’t forget the bags.', 'Leave in twenty minutes. Don’t forget the bags.');
sample('document', 'On June 4, um, no, July 4, we had 42 visitors.', 'On July 4, we had 42 visitors.');
sample('mail', 'Hi Lee, um, please send the quote to Jules, no, Jo by Friday.', 'Hi Lee,\n\nPlease send the quote to Jo by Friday.');
sample('plain', 'let’s meet at uh quarter past five, actually half past six', 'Let’s meet at half past six.');
sample('document', 'We have to— well, the problem is that we have to start again.', 'The problem is that we have to start again.');
sample('chat', 'Can we, um, actually could we meet at the other café?', 'Could we meet at the other café?');
sample('plain', 'Um, the train, the one from York, uh, arrives at seven, no, eight.', 'The train, the one from York, arrives at eight.');
sample('mail', 'Hi, um, Jo. No wait, hi Jules. I was, I was wondering if you could call me back.', 'Hi Jules,\n\nI was wondering if you could call me back.');

module.exports = samples;
