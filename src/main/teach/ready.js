'use strict';
// A few skills to start from. They only go where every PC can go, by address
// and keyboard, and stop short of sending anything. The user adds those they like.
const text = (key, label, value = '', ask = true) => ({ key, label, kind: 'text', value, ask });
const date = (key, label, format, value = 'today', ask = false) => ({ key, label, kind: 'date', format, value, ask });

const READY = [
  {
    name: 'Email draft', about: 'Opens a new message in Gmail with the address and subject in it. You write the rest and send it yourself.', wordings: ['email draft', 'draft email', 'new email draft'],
    lines: ['open https://mail.google.com/mail/?view=cm&fs=1&to={to}&su={subject}', 'expect New Message | Compose | {subject}'],
    params: [text('to', 'To'), text('subject', 'Subject')],
  },
  {
    name: 'Calendar entry', about: 'Opens a new entry in Google Calendar with its title and day. You look it over and save it.', wordings: ['new calendar entry'],
    lines: ['open https://calendar.google.com/calendar/render?action=TEMPLATE&text={title}&dates={day}/{day}', 'expect Google Calendar | {title}'],
    params: [text('title', 'Title'), date('day', 'Day', 'YYYYMMDD', 'today', true)],
  },
  {
    name: 'Way there', about: 'Shows the way to a place in Google Maps, from where you are.', wordings: ['route planner'],
    lines: ['open https://www.google.com/maps/dir/?api=1&destination={place}', 'expect Google Maps'],
    params: [text('place', 'Place')],
  },
  {
    name: 'Shop around', about: 'Looks for something in three shops at once, each in a tab of its own.', wordings: ['price comparison'],
    lines: ['open https://www.google.com/search?tbm=shop&q={thing}', 'expect {thing}', 'open https://www.ebay.com/sch/i.html?_nkw={thing}', 'expect eBay', 'open https://www.amazon.com/s?k={thing}', 'expect Amazon'],
    params: [text('thing', 'What to look for')],
  },
  {
    name: 'Meeting notes', about: 'Starts a page of notes in Notepad with the date, a heading and room for what was decided.', wordings: ['new meeting notes'],
    lines: ['open Notepad', 'expect Notepad | Untitled', 'key ctrl+n', 'write {topic}\\n{date}\\n\\nWho was there:\\n\\nWhat we talked about:\\n\\nWhat we decided:\\n\\nWho does what by when:\\n'],
    params: [text('topic', 'Topic'), date('date', 'Date', 'MMMM D, YYYY')],
  },
  {
    name: 'Expense sheet', about: 'Starts a new Google Sheet for the month, with columns and a total that adds itself up.', wordings: ['new expense sheet'],
    lines: ['open https://sheets.new', 'expect Untitled spreadsheet', 'fill A1 Expenses {month}\\n\\nDate\\tWhat\\tCategory\\tAmount', 'fill C1 Total\\t=SUM(D4:D500)'],
    params: [date('month', 'Month', 'MMMM YYYY', 'this month')],
  },
];

module.exports = { READY };
