'use strict';
// What people say to have something carried over, and what only sounds like it. Written before phrases.js was, and without a look
// at its rules; what the first run made of them stands in carry-phrases.test.js.
//   YES: [sentence, act, source, target, want]   source: kind or paper ('mail' 'invoice'…), target: kind; '' where it does not matter
//   NO: must stay what it is, so understand() gives null
exports.YES = [
  ['uh can you stick this receipt into my expenses sheet please', 'carry', 'receipt', 'excel', 'one'],
  ['Bob, enter the electricity bill I have open into the household spreadsheet', 'carry', 'invoice', 'excel', 'one'],
  ['log this invoice in the supplier table', 'carry', 'invoice', 'excel', 'one'],
  ['I need this receipt in my travel costs spreadsheet', 'carry', 'receipt', 'excel', 'one'],
  ['take the invoice from Harbour Print and put it in my bookkeeping sheet', 'carry', 'invoice', 'excel', 'one'],
  ['could you copy the total and the invoice number from this PDF into my expenses table', 'carry', 'file', 'excel', 'one'],
  ['type the numbers from this scan into the open Excel file', 'carry', 'scan', 'excel', 'one'],
  ['add this bill to my expense tracker', 'carry', 'invoice', 'excel', 'one'],
  ['put the figures in this letter into Excel', 'carry', 'letter', 'excel', 'one'],
  ['move the details of this order into the orders sheet', 'carry', '', 'excel', 'one'],
  ['please transfer the data from the last mail to my customers table', 'carry', 'mail', 'excel', 'one'],
  ['update my expenses sheet with this invoice', 'carry', 'invoice', 'excel', 'one'],
  ['put this receipt in my budget spreadsheet, same as last time', 'carry', 'receipt', 'excel', 'one'],
  ['fill in this form from that PDF', 'carry', 'file', 'form', 'one'],
  ['fill this out with the details from the letter', 'carry', 'letter', 'form', 'one'],
  ['use the attached PDF to fill out the registration form', 'carry', 'file', 'form', 'one'],
  ['can you complete the application form using my CV', 'carry', '', 'form', 'one'],
  ['fill the web form in with what’s in this email', 'carry', 'mail', 'form', 'one'],
  ['copy the name and address from this letter into the form', 'carry', 'letter', 'form', 'one'],
  ['fill in the contract template with the details from Dana’s mail', 'carry', 'mail', 'document', 'one'],
  ['take the dates from this letter into my calendar', 'carry', 'letter', 'calendar', 'dates'],
  ['put all the deadlines from this PDF in my calendar', 'carry', 'file', 'calendar', 'dates'],
  ['add the appointments in this email to my calendar please', 'carry', 'mail', 'calendar', 'dates'],
  ['get the exam dates off this page and into my calendar', 'carry', 'page', 'calendar', 'dates'],
  ['add the people in this mail to the guest list', 'carry', 'mail', 'list', 'people'],
  ['put everyone from this email on the list of participants', 'carry', 'mail', 'list', 'people'],
  ['add the names in this scan to my members list', 'carry', 'scan', 'list', 'people'],
  ['put the line items of this invoice into my stock sheet', 'carry', 'invoice', 'excel', 'rows'],
  ['copy the rows of the table in this PDF into my Orders sheet', 'carry', 'file', 'excel', 'rows'],
  ['the numbers on that receipt belong in my table', 'carry', 'receipt', 'excel', 'one'],
  ['into my expenses sheet put this invoice', 'carry', 'invoice', 'excel', 'one'],
  ['enter what I just copied into my contacts sheet', 'carry', 'clipboard', 'excel', 'one'],
  ['Put this invoice into Expenses.xlsx', 'carry', 'invoice', 'sheet-file', 'one'],
  ['enter this receipt on the March tab of my expenses workbook', 'carry', 'receipt', 'excel', 'one'],
  ['put all the receipts from the folder March into my expenses sheet', 'many', 'receipt', 'excel', 'one'],
  ['enter every invoice in my downloads into the invoices spreadsheet', 'many', 'invoice', 'excel', 'one'],
  ['take the bills on my desktop and put them all in my household sheet', 'many', 'invoice', 'excel', 'one'],
  ['log the last five mails from Dana in the requests table', 'many', 'mail', 'excel', 'one'],
  ['forget how you fill in my expenses', 'forget', '', '', ''],
  ['open carry over', 'open', '', '', ''],
].map((s) => s);
/** Only right after a card was confirmed. */
exports.FRESH = [
  ['do that for all the receipts in the folder', 'many'], ['same for the rest of them', 'many'], ['now do the other invoices too', 'many'], ['and the rest please', 'many'],
  ['do the same with all the bills in my downloads folder', 'many'], ['great, now all the others in that folder', 'many'],
  ['this one too', 'carry'], ['now this invoice', 'carry'], ['add this receipt as well', 'carry'], ['same again for this one', 'carry'], ['put this one in the same sheet', 'carry'],
];
exports.WAITING = [['carry on with the receipts', 'go'], ['continue with the invoices', 'go'], ['stop the receipts', 'stop'], ['which ones need a look', 'open'], ['show me the receipts that are waiting', 'open'], ['put in the ones that are ready', 'go']];
exports.NO = [
  'copy this', 'paste it there', 'save this', 'put this in my calendar', 'add milk to the list', 'add these to my shopping list', 'fill in this form', 'fill in this form with my details',
  'put these files into a table', 'make a table from these files', 'put each of these addresses into the form', 'copy the file into the folder', 'put the letter into the folder',
  'move this mail to the archive', 'translate this letter into German', 'carry on', 'as last time', 'do that for all the receipts in the folder',
  // and forty more, as people say them
  'put this into Excel', 'save this invoice as a PDF', 'print the invoice from Harbour Print', 'attach this receipt to the mail', 'open my expenses sheet', 'move the receipts into the March folder',
  'how do I put an invoice into a spreadsheet', 'did you put this invoice into my expenses sheet', 'what’s the total on this receipt', 'add a row to my expenses sheet', 'add the photo to my presentation',
  'put this picture into the document', 'copy the table from this picture', 'make a spreadsheet out of this page', 'turn this PDF into an Excel file', 'convert the invoice to Word',
  'remind me to put the receipts into my expenses sheet on Friday', 'write an invoice for Harbour Print', 'send this invoice to my accountant', 'reply to this mail', 'add Dana to the guest list',
  'put lunch with Dana in my calendar on Friday', 'add this mail to my to-do list', 'take a note from this page', 'sort the invoices in my downloads by date', 'compare my invoices in a table',
  'put the chart from this sheet into my slides', 'move the total column in my sheet to the left', 'fill in the rest of this column', 'fill the form out with my address', 'copy this paragraph into Word',
  'type my email address into the form', 'add bread and eggs to my shopping list', 'put this list into Excel', 'summarise this letter in a table', 'delete the last invoice from my sheet',
  'sum up the invoices in this folder', 'put the window with the form on the left', 'scan this letter and save it in my documents', 'find the invoice in my mail', 'put on the music from the last party',
  'don’t put this invoice into my expenses sheet', 'show me how to put this invoice into my expenses sheet', 'every Friday put the invoices into my expenses sheet',
];
