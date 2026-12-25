'use strict';
// People rarely ask in the words of the paper. Each line holds words that stand for
// the same thing in everyday documents.
const { stem } = require('../memory/words');
const { later } = require('../later');

const LINES = `
landlord landlady lessor owner proprietor
tenant renter lessee occupant
lease tenancy rental contract agreement
rent rental lease
flat apartment condo unit premises home house property residence
deposit bond security retainer
return returned refund refunded reimburse reimbursed repay repaid give back
end ends ended expire expires expiry expiration terminate terminates termination finish over conclude
cancel cancelled cancellation terminate termination withdraw
notice advance warning
begin begins start starts started commence commences commencement effective
renew renewal extend extension prolong
cost costs price priced fee fees charge charges amount total rate expense
pay pays paid payment payable settle settled remit due owe owes owed owing
bill invoice statement
late overdue delay delayed penalty
salary wage wages pay compensation remuneration income earnings earn earns
raise increase increased rise
bonus commission incentive
vacation holiday holidays leave pto annual
sick illness ill
job position role employment work post
boss manager supervisor
employer company firm
fire fired dismiss dismissal terminate
quit resign resignation
buy bought purchase purchased order ordered acquire
sell sold sale
ship shipped shipping deliver delivered delivery dispatch dispatched send sent arrive arrives arrival
guarantee warranty warranted cover covered coverage
insurance policy insured insurer cover coverage
claim excess deductible
fix fixed repair repairs repaired mend maintenance service
broken damage damaged defect defective faulty fault
car vehicle automobile
phone telephone mobile cell
doctor physician gp clinic medical
medicine medication drug tablet pill prescription dose dosage
meeting appointment session call
talk talked discuss discussed discussion speak
decide decided decision agree agreed resolve resolved conclude
plan planned schedule scheduled timetable itinerary agenda
trip travel journey itinerary flight
hotel accommodation lodging stay
flight plane airline departure depart departs leave leaves
arrive arrives arrival landing land lands
address location located venue place
kids kid children child
school class course lesson
teacher instructor tutor
grade mark score result results
pet pets dog cat animal animals
allowed permitted permit permission allow forbidden prohibited
rule rules regulation policy requirement requirements must
responsible responsibility liable obligation duty duties
goal target objective aim
budget spending expenses forecast
profit margin earnings
revenue sales turnover income
growth grew increase increased
customer client buyer
supplier vendor provider
team staff employees personnel people
problem issue trouble difficulty risk
reason because cause why
idea proposal suggestion recommendation recommend recommended suggest suggested
important key crucial main
number quantity count amount
minutes notes protocol record
recipe ingredients
bake oven cook cooking
wifi wireless internet network router
password passcode
heating heater boiler radiator
trash garbage rubbish waste bin
parking garage car
neighbor neighbour neighbours
party guests guest celebration
gift present
birthday birth born
wedding marriage married
tax taxes vat
bank account
loan mortgage credit borrow borrowed
interest rate apr
lawyer attorney solicitor counsel
letter mail email message wrote
picture photo image
bike bicycle cycle
launch launched release released live rollout
washer washing laundry
fridge refrigerator
tv television
quote quotation estimate offer
deadline due latest until
weight weigh weighs heavy
hire hired recruit recruitment
electricity power energy utility utilities
membership subscription subscribe
exam test quiz assessment
degree diploma certificate qualification
vaccine vaccination vaccinated shot jab immunisation immunization
daycare nursery kindergarten childcare
petrol gas fuel
tyre tyres tire tires
license licence permit
contact phone hotline helpline support
email mail address
emergency urgent
summary overview abstract conclusion
author writer written
win won winner award
marketing advertising campaign promotion
move moved relocate relocation moving
steps instructions procedure process
size dimensions measurements
speed fast quick
hours opening open
mother mom mum mama
luggage baggage suitcase bag bags
musician musicians band music
decline declined fall fell collapse
schedule rota timetable plan programme program
appointment check visit checkup
exercise exercises training workout
jog jogging run running
meat vegan vegetarian
father dad papa
parents mother father mum mom dad
son daughter child kid
wife husband spouse partner
sister brother sibling
baby infant newborn
boat ship ferry vessel
train railway rail
bus coach
taxi cab
booking reservation booked reserve reserved confirmation
ticket pass fare
year yearly annual annually
month monthly
week weekly
day daily
fee dues contribution subscription
debt debts owe owing outstanding
discount reduction rebate reduced
free complimentary included
collect collection pick fetch
drop bring
garden yard allotment lawn
kitchen cooker stove
bathroom shower bath toilet
bedroom room
key keys keycard
door entrance gate
window windows glass pane
floor storey level
upstairs downstairs floor
noise loud quiet silent silence
clean cleaning cleaner cleaned
remove removal removed delete
replace replacement exchange swap
install installation fitted fitting mounted mount
switch change changed swap
stop halt end cease
wait waiting queue
lost lose missing
found find discover discovered
steal stolen theft burglary
accident crash collision
fire smoke
water drinking
drink drinks beverage
food meal meals lunch dinner menu
eat ate food
breakfast morning
intolerance allergy allergies allergic
symptom symptoms pain ache
hospital clinic ward
healthy health
heart cardiac
blood pressure
weight kilos kg pounds
tall height high taller
wide width
long length duration last lasts
short shortest quick brief
big large size
small little tiny
cheap cheaper cheapest inexpensive
expensive costly
probation probationary trial
overtime extra
side secondary second additional
hours shift working
remote home
interview candidate applicant application
experience skills background
skills abilities strengths
weakness weaknesses doubts concerns concern worry worried
opinion view think thought feedback favour
agree favour support
against oppose objection
approve approval approved consent permission
sign signed signature signing
confidential secret disclose privacy
partner shareholder
founder founded established
chairman president chair head director ceo
department division unit
office headquarters premises branch
warehouse storage depot store
stock inventory
product products item goods article
package packaging parcel box boxes
return returns
shop store retailer
website site page
user users customer
error fault bug code
update upgrade version
computer laptop pc
software program application app
file document
backup copy
search find
answer reply response respond
question query ask
complaint complain complained
apology apologise apologize sorry
invite invited invitation
attend attended attending present participants
absent away absence
chapter section part
page pages
book books novel
author writer
study studies research survey
result results outcome finding findings
conclusion conclusions summary
method approach methods
evidence proof
experiment trial test
percentage percent share rate
average mean typical
highest most maximum top peak
lowest least minimum
compare comparison versus
difference differ change
before previous prior earlier
after following next later
first initial
final last
every each
consumption usage use used
electric electrical electricity
money cash funds
credit refund balance
cheque check
currency euro dollar
savings save saved saving
invest investment investments shares
retire retirement pension
employee worker staff
union council
vote voted election
law legal statute
court judge trial hearing
police officer
crime offence
fine penalty ticket
border customs
passport visa id identity
country nation
city town
street road avenue
north south
beach sea coast
mountain hill
lake river
cabin hut cottage lodge
camp camping tent
swim swimming pool
run running race marathon
football soccer
player players squad
coach trainer
music band orchestra choir
play plays instrument
song track
film movie cinema
painting art
photograph photo picture pictures
colour color shade
paint painted
wall walls
roof ceiling
light lamp lighting
battery charge charging
engine motor
brake brakes
wheel wheels tyre
drive driving driver
mileage kilometres kilometers miles
tree trees plant plants
flower flowers
seed seeds sow
hedge fence boundary
mow mower mowing
weather rain storm
snow ice
cold freeze freezing
hot heat temperature degrees
sauce soup
flour sugar butter
chicken meat beef pork
vegetable vegetables
salt pepper
minute minutes
company business organisation organization
`;

const words = later(() => {
  const kin = new Map(), written = new Map(); // the index has its own way of shortening words, so it is asked for them as they are written
  for (const line of LINES.trim().split('\n')) {
    const said = line.trim().split(/\s+/), stems = said.map(stem);
    stems.forEach((s, i) => {
      written.has(s) || written.set(s, said[i]);
      kin.has(s) || kin.set(s, new Set());
      for (const x of stems) if (x !== s) kin.get(s).add(x);
    });
  }
  return { kin, written };
});

/** Stems of words that may stand for this one. */
const kinOf = (s) => [...(words().kin.get(s) || [])];
const asWritten = (s) => words().written.get(s) || s;

module.exports = { kinOf, asWritten };
