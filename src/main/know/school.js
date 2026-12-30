'use strict';
// Where students work: the learning platforms of schools and universities, and sites to learn with.
// What is graded has to be the student's own work, so every platform's guide says where Bob stops.
const OWN = 'Graded tests and timed quizzes are the student’s own: do not answer them, say so and offer to explain the subject.';
const CHECK = 'check file name, course, due date and time zone, then confirm';
const STUDENT = ['What’s due this week?', 'Show my grades', 'Explain this assignment'];

// What people say for the same few things on every platform.
const DUE = /\bdue\b|\bdeadline|\bto-?do\b|\bmissing\b|\boverdue|\bhomework (?:do|have|is)\b|\bwhat (?:do|have) i (?:have|got|need)|\bassignments? (?:do i|are|is|i have|left|this|next)|\bupcoming|\b(?:still|left) (?:open|to do)\b|\bcalendar\b/i;
const HAND_IN = /\b(?:hand|turn|send)(?:ing|ed)?\b.*\bin\b|\bsubmi(?:t|ssion)|\bupload|\battach|\bnew attempt|\bresubmit|\bdeliver|\bmark (?:it |this )?as done\b|\bput (?:my|this|the) .*\b(?:assignment|dropbox)\b/i;
const GRADES = /\bgrade[sd]?\b|\bmarked\b(?! as)|\bwhat did i get\b|\bmarks?\b|\bscores?\b|\bfeedback|\bgpa\b|\baverage\b|\bhow did i do\b/i;
const POST = /\bdiscussions?\b|\bforum|\bthread|\breply|\bpost\b|\bclassmates?\b/i;
const QUIZ = /\bquiz|\btests?\b|\bexams?\b/i;
const MESSAGE = /\binbox|\bmessages?\b|\b(?:write|email|mail|ask|tell|contact) (?:to )?(?:my |the )?(?:teacher|professor|prof|instructor|tutor|ta)\b/i;
const MATERIAL = /\bmodules?\b|\breadings?\b|\bslides?\b|\bfiles?\b|\blectures?\b|\bsyllabus|\bmaterials?\b|\bresources?\b|\bannouncements?\b/i;

const programs = [
  {
    // "Dashboard" alone is the title of too many sites; a canvas is also something to paint on.
    key: 'canvaslms', page: /^(?:Course Modules|Assignments|Discussions|Quizzes|Announcements): \S|^Grades for .+: |^Canvas LMS$/, said: /\bcanvas (?:courses?|essays?|homework|class(?:es)?|assignments?|quiz(?:zes)?|grades?|inbox|calendar|modules?|dashboard|lms|discussions?|announcements?)\b|(?<!\b(?:paint|draw|print|sketch|oil|acrylic|art)\w*\b.*)\b(?:on|in|from|to|open|check|into) canvas\b(?!.*\b(?:paint|draw|print|sketch|oil|acrylic|art|photo|wall|frame|html|javascript|figma|shoes?|bags?|tents?)|[- ](?:shoes?|bags?|tents?|size|element|tag|api)\b)/i, ideas: STUDENT,
    guide: `Canvas for courses. Addresses under the school’s own site: /courses, /courses/ID/assignments, /modules, /grades, /discussion_topics, /files, /calendar, /conversations (inbox). ${OWN}`,
    jobs: [
      [/\bwhat.?if\b|\bwhat (?:do|would|will) i (?:need|get)|\bneed (?:to get )?on the (?:final|exam)|\bif i (?:get|score|got)\b|\b(?:hurt|affect|change|do to) my (?:\w+ )?(?:grade|average)\b/i, 'What-if: /courses/ID/grades, click the score of an assignment, type a trial score, enter; only the student sees it. Press Revert to Actual Score afterwards.'],
      [HAND_IN, `Handing in: open the assignment, press Start Assignment (or New Attempt), pick File Upload, choose the file; ${CHECK} before Submit Assignment. Afterwards look that it says submitted.`],
      [POST, 'Discussions: /courses/ID/discussion_topics, open the topic, press Reply, `write`; confirm before posting, the class sees it.'],
      [MESSAGE, 'Messages: /conversations, press Compose a new message, pick course, then person; confirm before Send.'],
      [GRADES, 'Grades: /grades for all courses, /courses/ID/grades for one; `read`. Comments are behind the speech bubble beside a score.'],
      [DUE, 'What is due: `read` the dashboard with its To Do list, or /calendar with Agenda; one course: /courses/ID/assignments.'],
      [QUIZ, 'Before a quiz `read` its page: time limit, attempts, due date. Starting it needs a confirm, as the clock runs from then on.'],
      [MATERIAL, 'Material: /courses/ID/modules lists it week by week; /courses/ID/files if the teacher shows it.'],
    ],
  },
  {
    key: 'moodle', page: /^Course: .+ \| |^My courses \| |\| Moodle$|^Moodle$/i, said: /\bmoodle\b/i, ideas: STUDENT,
    guide: `Moodle. Dashboard has the Timeline of what is due, My courses the courses; addresses under the school’s own site: /my/, /my/courses.php, /calendar/view.php, /grade/report/overview/index.php. ${OWN}`,
    jobs: [
      [HAND_IN, `Handing in: open the assignment, press Add submission (or Edit submission), add the file, press Save changes. When Submit assignment shows, it is still a draft: ${CHECK}; no changes after that.`],
      [POST, 'Forum: open it, press Add discussion topic, or Reply under a post; confirm before Post to forum. It is also mailed to others.'],
      [GRADES, 'Grades: /grade/report/overview/index.php for all courses, the tab Grades in one course.'],
      [QUIZ, 'Before a quiz `read` its page: time limit, attempts, closing date. Attempt quiz starts the clock and Submit all and finish is final: confirm both.'],
      [DUE, 'What is due: the Timeline on /my/, or /calendar/view.php; `read` it.'],
    ],
  },
  {
    key: 'classroom', page: /[-–|] Google Classroom$|^Google Classroom$/i, said: /\bgoogle classroom\b|\b(?:on|from|open|check) classroom\b(?! (?:\w*\d|rules|management|door|wall))/i, ideas: STUDENT,
    guide: `Google Classroom. https://classroom.google.com shows the classes; To-do at the top or left has Assigned, Missing and Done. In a class: Stream, Classwork, People. ${OWN}`,
    jobs: [
      [/\bunsubmit|\btake (?:it )?back|\bchange (?:it|my) .*\b(?:after|submi|turn)|\bwrong file/i, 'Taking it back: open the assignment, press Unsubmit (confirm), change it, Turn in again; after the due date it counts as late.'],
      [HAND_IN, `Handing in: open the assignment, press Add or create under Your work, pick the file; ${CHECK} before Turn in. Without a file the button is Mark as done.`],
      [/\bcomment|\breply|\bpost\b|\bask (?:my |the )?teacher/i, 'A private comment goes to the teacher only, a class comment to everyone: say which, and confirm before posting.'],
      [GRADES, 'Grades: Classwork, View your work; returned work shows its grade and comments.'],
      [DUE, 'What is due: open https://classroom.google.com/a/not-turned-in/all, then `read`; Missing is the next tab.'],
    ],
  },
  {
    key: 'blackboard', page: /[-–|] Blackboard(?: Learn| Ultra)?$|^Blackboard(?: Learn| Ultra)?$/i, said: /\bblackboard (?:ultra|learn|courses?|assignments?|grades?|site|page|app|class)\b|\b(?:on|in|from|open|check|into) blackboard\b(?! (?:paint|chalk))/i, ideas: STUDENT,
    guide: `Blackboard. In Ultra the list on the left has Activity, Courses, Calendar, Messages and Grades; a course opens as a layer over it, its X closes it. ${OWN}`,
    jobs: [
      [HAND_IN, `Handing in: open the assignment under Course Content, start the attempt, add the file or text (it saves by itself); ${CHECK} before Submit. Often only one attempt.`],
      [POST, 'Discussions: in the course, the tab Discussions; confirm before posting, the class sees it.'],
      [GRADES, 'Grades: on the left for all courses, or the tab Gradebook or Grades in one; `read`.'],
      [DUE, 'What is due: Calendar on the left, or Activity; `read` it.'],
    ],
  },
  {
    key: 'brightspace', page: /[-–|] (?:Brightspace|D2L)$/i, said: /\bbrightspace\b|\bd2l\b/i, ideas: STUDENT,
    guide: `Brightspace. In a course the bar on top has Content, Assignments, Discussions, Quizzes and Grades, some under a menu. ${OWN}`,
    jobs: [
      [HAND_IN, `Handing in: Assignments, open the folder, press Add a File, pick it, press Add; ${CHECK} before Submit.`],
      [GRADES, 'Grades: the bar on top of the course, `read`; comments are beside the assignment.'],
    ],
  },
  {
    key: 'schoology', page: /\| Schoology$|^Schoology$/i, said: /\bschoology\b/i, ideas: STUDENT,
    guide: `Schoology. Courses, Groups and Resources are on top; the home page shows what is upcoming and overdue. ${OWN}`,
    jobs: [
      [HAND_IN, `Handing in: open the assignment, press Submit Assignment, choose Upload, Create or Resources; ${CHECK} before Submit. Later: Re-submit Assignment.`],
      [GRADES, 'Grades: Grade Report on top, or Grades on the left of a course.'],
    ],
  },
  {
    key: 'gradescope', page: /\| Gradescope$|^Gradescope$/i, said: /\bgradescope\b/i, ideas: ['Did my work go in?', 'Show my grades', 'What’s due this week?'],
    guide: 'Gradescope. Open the course, then the assignment; `read` shows points and comments for each question. Work there is graded, so it must be the student’s own.',
    jobs: [
      [HAND_IN, `Handing in: open the assignment, press Submit PDF, Select PDF, the file, Upload PDF; mark for each question the pages with its answer; ${CHECK} before Submit. Resubmit replaces it while it is open.`],
      [/\bregrade|\bunfair|\bwrong(?:ly)? (?:graded|grade|points)|\bcomplain/i, 'Regrade: open the question, press Request Regrade, write what is right by the rubric, politely; confirm before sending.'],
    ],
  },
  {
    key: 'turnitin', page: /[-–|] Turnitin$|^Turnitin(?=$| ?[|:])/i, said: /\bturn ?it ?in\.com\b|\bturnitin\b/i, ideas: ['Did my paper go in?', 'Explain the similarity score', 'Show the feedback'],
    guide: 'Turnitin. Press Upload Submission, title and file, look at the preview, confirm before the last Submit; save the digital receipt. Similarity is text found elsewhere, quotes included, no verdict: never help to hide copying, help to quote and cite properly.',
  },
  {
    key: 'khan', page: /\| Khan Academy$|^Khan Academy(?=$| ?[|:])/i, said: /\bkhan ?academy\b|\bon khan\b/i, ideas: ['Explain this exercise', 'What should I do next?', 'Find a video on this'],
    guide: 'Khan Academy. Search: https://www.khanacademy.org/search?page_search_query=WORDS. In an exercise explain the way and ask questions, let the student type the answer; hints and videos are right there. Assigned tests are the student’s own.',
  },
  {
    key: 'quizlet', page: /\| Quizlet$|^Quizlet(?=$| ?[|:])/i, said: /\bquizlet\b/i, ideas: ['Make flashcards of this', 'Quiz me on this set', 'Find a set on this'],
    guide: 'Quizlet. New cards: Create, Flashcard set, Import, then `paste` one card a line, tab between term and definition; press Import, check the preview, Create. Others can see a public set: ask who may. Cards by strangers have mistakes.',
  },
  {
    key: 'coursera', page: /\| Coursera$|^Coursera(?=$| ?[|:])/i, said: /\bcoursera\b/i, ideas: ['Find a course', 'Summarize this lecture', 'What’s due this week?'],
    guide: `Coursera. Search: https://www.coursera.org/search?query=WORDS. The free Preview opens only the first module of most courses; trials turn into paid plans, so confirm before enrolling and say the price and date. Under a lecture is its transcript: \`read\`. ${OWN}`,
  },
];

module.exports = { programs };
