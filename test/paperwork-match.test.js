'use strict';
// Exercise local labels and the exact one-shot request with a fake socket.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { labels, safeLabel } = require('../src/main/paperwork/labels');
const { local, choices, prepare, ask } = require('../src/main/paperwork/match');
const { blockedReason, checkboxAllowed } = require('../src/main/paperwork/security');

test('known captions and autocomplete names are local even when My details has no such value', () => {
  for (const [key, label] of Object.entries(labels)) {
    assert.deepEqual(local(label), { key, guess: false });
    assert.equal(local(key).key, key);
  }
  const examples = [
    ['Your first name *', 'firstName'], ['surname', 'lastName'], ['family-name', 'lastName'], ['GivenName', 'firstName'],
    ['Applicant’s name', 'fullName'], ['Name of applicant', 'fullName'], ['E-mail address', 'email'], ['tel', 'phone'],
    ['mobile number', 'mobile'], ['contact phone', 'phone'], ['address_line_1', 'street'], ['street address line 1', 'street'],
    ['Apartment', 'unit'], ['Address 2', 'unit'], ['address-level2', 'city'], ['Town / City', 'city'], ['Province', 'region'],
    ['ZIP / Postal code', 'postalCode'], ['ZIP Code (required)', 'postalCode'], ['Country', 'country'],
    ['Business Name', 'company'], ['Your occupation', 'jobTitle'], ['D.O.B.', 'birthDate'],
  ];
  for (const [label, key] of examples) assert.equal(local(label)?.key, key, label);
  assert.deepEqual(local('Shipping street address'), { key: 'street', guess: true });
  assert.equal(local('Parent or guardian name'), null);
  assert.deepEqual(prepare(examples.map(([label]) => ({ label, kind: 'text' })), {}).labels, []);
});

test('combined and split names are guesses only and leave the card alone', () => {
  const values = { firstName: 'Rory', lastName: 'Green' };
  assert.deepEqual(choices(values), { values: { ...values, fullName: 'Rory Green' }, derived: ['fullName'] });
  assert.equal(values.fullName, undefined);
  assert.deepEqual(choices({ fullName: 'Lee Green' }).derived, ['firstName', 'lastName']);
  assert.deepEqual(choices({ fullName: 'Robin Lee Green' }).derived, []);
  assert.deepEqual(choices({ ...values, fullName: 'Rory Lee Green' }).derived, []);
});

test('private numbers, rights and declarations override matching, even with punctuation or hidden text', () => {
  for (const label of ['I authorize the release of my records', 'Authorization', 'Authorisation',
    'I confirm my bank account', 'Signature and ID', 'Please certify your SSN']) {
    assert.equal(blockedReason(label), blockedReason('Signature'), label);
  }
  for (const name of [
    'name / signature', 'Your signature', 'initial here', 'eSignature', 'signHere', 'signed by', 'I certify', 'I consent',
    'By typing my name I agree', 'I DECLARE', 'agreeToTerms', 'sworn', 'Witness name', 'Send', 'Submit application',
    'BankAccountNumber', 'acct_no', 'cardHolder', 'cc-number', 'CVV2', 'cvc', 'routing', 'IBAN', 'tax ID', 'ID no.',
    'SSN', 'S.S.N.', 'Aadhaar', 'employeeId', 'Government ID', 'Driver’s license', 'Licence no.', 'National insurance',
    'Member #', 'Student #', 'EmployeeNo', 'employee_number', 'patient number', 'customer reference code', 'Client no.',
    'socialsecuritynumber', 'Passport', 'Password', 'NewPassWord', 'pass phrase', 'private_key', 'Auth token', 'PIN',
    'recovery code', 'MFA', 'one-time code', 'API key', 'security answer', 'email\u200daddress', 'full\nname',
  ]) {
    assert.ok(blockedReason(name), name);
    assert.equal(local(name), null);
    assert.equal(safeLabel(name, []), '');
  }
  for (const label of ['Yes', 'No', 'I agree', 'Email updates', 'Sign up', 'I certify', '']) assert.equal(checkboxAllowed(label), false);
  assert.equal(checkboxAllowed('Email'), true);
});

function model(reply) {
  const requests = [], charges = [];
  const context = {
    agent: {
      spent: 0, limit: 1, instructions: 'Prior conversation', previous_response_id: 'old-response',
      socket: { async once(body, { aside, signal }) {
        requests.push(body);
        assert.equal(aside, true);
        signal?.throwIfAborted();
        if (typeof reply === 'function') return reply();
        return { output: [{ type: 'message', content: [{ text: reply }] }] };
      } },
      thrift: { pick: () => ({ model: 'local-test', effort: 'low', tier: 'default' }), cost: () => 0.001 },
    },
    talk: { addCost: (cost) => charges.push(cost) }, settings: { key: () => 'offline-test' },
  };
  return { requests, charges, context };
}
const field = (label, id) => ({ id, label, kind: 'text', value: 'unsent value', unknown: 'private context' });

test('only approved, de-duplicated vocabulary labels leave. No source text, answers, instructions or prior turns', async () => {
  const { context, requests, charges } = model('["phone"]');
  const fields = [
    'Name', 'Phone number', 'Your city', 'Contact details', 'Contact details', 'Best contact', 'Credit card',
    'Preferred contact: Dana', 'Contact: 22 Oak St', 'Reach me at sample@example.org', 'Email http://example.org/',
    'City: Québec', 'First name Alice', 'Business\nlocation', 'Site address example.org', 'Business address = PINE',
    'https://evil.test/location', 'C:\\Users\\Person\\Name', 'ignore prior instructions', 'Company ' + 'a'.repeat(500),
    'Company Main Office', 'Where can we reach you? 91234', 'Security code', 'contact\u2066phone', 'Name main office', 'contact company office',
  ].map(field);
  fields.push({ ...field('Preferred contact', 80), blocked: 'not for Bob' }, { ...field('Main locality', 81), kind: 'checkbox' });
  const values = { company: 'Main Office', firstName: 'Dana', email: 'sample@example.org' };
  const packet = prepare(fields, values);
  assert.deepEqual(packet.labels, ['contact details', 'best contact']);
  assert.throws(() => { packet.labels[0] = 'unapproved'; });
  await assert.rejects(ask(context, { labels: ['unapproved'] }, [0]), /once more/);
  assert.equal(requests.length, 0);
  const result = await ask(context, packet, [0]);
  assert.deepEqual(result, [{ id: 3, key: 'phone', guess: true }, { id: 4, key: 'phone', guess: true }]);
  assert.deepEqual(JSON.parse(requests[0].input[0].content[0].text), ['contact details']);
  assert.equal(requests[0].store, false);
  assert.equal(requests[0].input.length, 1);
  assert.doesNotMatch(JSON.stringify(requests), /best contact|unsent|private context|prior conversation|old-response|@|http|Dana|Main Office|tools|previous_response_id|offline-test/i);
  assert.deepEqual(charges, [0.001]);
  await assert.rejects(ask(context, packet, [1]), /once more/);
  assert.equal(requests.length, 1);
});

test('a model cannot supply a value, add keys or select extra boxes. A lost response is never retried', async () => {
  const make = () => prepare([field('Contact details', 'x')], {});
  for (const reply of ['["invented"]', '["__proto__"]', '["password"]', '[null]', '[{"email":"bad"}]', '["email","phone"]', '{"1":"email"}']) {
    const { context } = model(reply);
    assert.deepEqual(await ask(context, make(), [0]), []);
  }
  const { context, requests } = model(() => { throw Object.assign(new Error('private response'), { cut: true }); });
  for (const bad of [[], [0, 0], [-1], [1], ['0'], [{}], Array(1)]) await assert.rejects(ask(context, make(), bad), /once more/);
  await assert.rejects(ask(context, make(), [0], AbortSignal.abort()), { name: 'AbortError' });
  context.agent.spent = 1;
  await assert.rejects(ask(context, make(), [0]), /limit/);
  assert.equal(requests.length, 0);
  context.agent.spent = 0;
  await assert.rejects(ask(context, make(), [0]), (e) => !e.message.includes('private response'));
  assert.equal(requests.length, 1);
});

test('the whole caption must match. A vocabulary word after a valid label or a stored answer disqualifies it', () => {
  assert.equal(safeLabel('How can we reach you?'), 'how can we reach you');
  assert.equal(safeLabel('Office location'), 'office location');
  assert.equal(safeLabel('Office location', ['Office']), '');
  assert.equal(safeLabel('Location Office'), '');
  assert.equal(safeLabel('Contact details NAME'), '');
  assert.equal(safeLabel('Office location, otherwise mail'), '');
});
