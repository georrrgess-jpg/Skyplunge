'use strict';
// A reversible stand-in for Windows safeStorage. Only opaque handles reach disk.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Card } = require('../src/main/paperwork/card');
const { checked, labels } = require('../src/main/paperwork/labels');

function rig() {
  const dir = fs.mkdtempSync(path.join(home, 'details-')), file = path.join(dir, 'details.json');
  const secrets = [];
  const safe = {
    isEncryptionAvailable: () => true,
    encryptString: (text) => Buffer.from(String(secrets.push(text))),
    decryptString: (bytes) => secrets[Number(String(bytes)) - 1],
  };
  return { dir, file, safe, secrets, card: new Card({ file, safe }) };
}

test('all metadata and values are inside one vault item, and only deliberate edits survive reopen', () => {
  const { dir, file, card, safe, secrets } = rig();
  assert.deepEqual(card.read(), {});
  assert.deepEqual(fs.readdirSync(dir), []);
  card.change('firstName', '  Marin  ');
  const edited = card.change('city', 'Albany');
  edited.city = 'Altered';
  assert.deepEqual(new Card({ file, safe }).read(), { firstName: 'Marin', city: 'Albany' });
  assert.match(secrets.at(-1), /"city":"Albany"/);
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /firstName|Marin|city|Albany|Altered/i);
  fs.writeFileSync(file + '.bak', 'older');
  fs.writeFileSync(file + '.broken', 'broken');
  fs.writeFileSync(file + '.tmp', 'partial');
  card.change('firstName', 'Aster');
  assert.deepEqual(card.change('city', null), { firstName: 'Aster' });
  assert.deepEqual(fs.readdirSync(dir), ['details.json']);
  assert.throws(() => card.change('city', null));
  card.change('firstName', null);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(card.exists(), false);
});

test('encryption failure, unavailable or plaintext storage, a new user and corrupted cards never fall back to saving or overwriting', () => {
  const { file, card, safe, secrets } = rig();
  safe.getSelectedStorageBackend = () => 'basic_text';
  assert.throws(() => card.change('city', 'Atlanta'), /Encryption/);
  safe.getSelectedStorageBackend = () => 'dpapi';
  safe.isEncryptionAvailable = () => false;
  assert.throws(() => card.change('city', 'Atlanta'), /Encryption/);
  assert.equal(card.exists(), false);
  safe.isEncryptionAvailable = () => true;
  card.change('city', 'Atlanta');
  const before = fs.readFileSync(file);
  safe.encryptString = () => { throw new Error('Do not echo this answer'); };
  assert.throws(() => card.change('city', 'Miami'), (e) => /encrypt/.test(e.message) && !/echo/.test(e.message));
  assert.deepEqual(card.read(), { city: 'Atlanta' });
  secrets[0] = JSON.stringify({ version: 1, values: { ssn: 'should never open' } });
  assert.throws(() => card.read(), /unlock/);
  safe.decryptString = () => { throw new Error('Do not echo this answer'); };
  assert.throws(() => card.change('firstName', 'Aster'), /unlock/);
  assert.deepEqual(fs.readFileSync(file), before);
  safe.isEncryptionAvailable = () => false;
  assert.deepEqual(card.clear(), {});
  assert.equal(card.exists(), false);
});

test('supported details accept ordinary names, international characters, contact details and valid dates', () => {
  const examples = {
    fullName: 'Renée Martínez', firstName: '太郎', middleName: 'M.', lastName: 'O’Callaghan-Smith', preferredName: 'Ren',
    phone: '(202) 555-0148', mobile: '+44 20 7946 0012', email: 'sample+forms@example.org', street: '351 West 3rd St.',
    unit: 'Suite #13', city: 'São Paulo', region: 'New York', postalCode: 'M5V 3L9', country: 'Canada',
    company: 'Testing & Co.', jobTitle: 'Assistant', birthDate: '2000-02-29',
  };
  assert.deepEqual(Object.keys(labels).sort(), Object.keys(examples).sort());
  for (const [key, value] of Object.entries(examples)) assert.equal(checked(key, value), value);
  for (const code of ['12345', '02108-0123', 'K1A 0B1', 'SW1A 1AA']) assert.equal(checked('postalCode', code), code);
  for (const line of ['312 Pine Street', '8 Summit Way #14', '15 Government Road', '15 State St']) assert.equal(checked('street', line), line);
  for (const bad of ['2001-02-29', '2020-04-31', '2999-01-01']) assert.throws(() => checked('birthDate', bad));
});

test('record numbers inside street, company, job and unit details stay out of the card', () => {
  for (const key of ['street', 'company', 'jobTitle', 'unit']) {
    for (const entry of ['Member ID 4321', 'Student ID 1234', 'My acct 1234', 'My Acct#1234', 'My I.D. #123',
      'Staff number 4321', 'Foo employeeId123', 'Clinic member #12', 'Patient No. 125', '1212 customer id']) {
      assert.throws(() => checked(key, entry), undefined, key + ' allowed ' + entry);
    }
  }
  for (const entry of ['Taxpayer ID #123456', 'Member #123456']) assert.throws(() => checked('street', entry));
});

test('no alternate keys, free text, private numbers, invisible separators or credentials can be smuggled through another type', () => {
  const { card, secrets } = rig();
  for (const key of ['SSN', 'id', 'employeeNumber', 'privateKey', 'password', 'passport', 'notes', 'phone pin', '__proto__', 'toString', ['email'], null]) {
    assert.throws(() => card.change(key, 'Made Up'));
  }
  for (const value of [true, null, 123, {}, ' ', 'x'.repeat(121), 'Bad\nName', 'Name\u200bHere', 'A\u202eName',
    '123456789', '123-45-6789', '123 45 6789', '123.45.6789', '1234567890', 'AB 12 34 56 C', 'A12345678', 'Passport 1234',
    '４１１１ １１１１ １１１１ １１１１', '٤١١١١١١١١١١١١١١١', '4111111111111111', '5522-2222-2222-2222',
    'DE89 3704 0044 0532 0130 00', '987654321', 'Account 823', 'password is testing', 'secret key', 'PIN 4321',
    'AB12345', 'id 246', 'private key', 'seed phrase', 'backup code', 'Pass word', 'pwd123', 'fixture9',
    'sk-a_fake_example_only', 'eyJfakeheader.eyJfakepayload.placeholder', 'A-s3cr3t!', 'x@y.org?code=1', 'data:text/plain,x',
  ]) {
    for (const key of Object.keys(labels)) assert.throws(() => card.change(key, value), undefined, key + ' accepted ' + String(value));
  }
  assert.equal(card.exists(), false);
  assert.deepEqual(secrets, []);
});

test('labels that ask for numbers and passwords stay manual in many languages, and ordinary ones do not', () => {
  const { blockedReason } = require('../src/main/paperwork/security');
  const { own } = require('../src/main/paperwork/labels');
  const table = {
    English: ['SS No', 'SS#', 'Soc Sec', 'Social Sec. No.', 'RTN', 'BSB', 'IFSC Code', 'CLABE', 'Transit Number', 'Institution Number', 'Checking', 'Savings', 'Checking/Savings', 'Savings No.', 'CSC', 'CAV2', 'Passp.', 'Maiden Name', 'NRIC', 'PPSN'],
    codes: ['PESEL', 'CNPJ', 'CURP', 'RFC', 'DNI', 'D.N.I.', 'NIE'],
    German: ['Steuernummer', 'Steuer-Nr.', 'Steuer-ID', 'Personalausweis', 'Personalausweisnummer', 'Reisepass-Nr.', 'Kontonummer', 'BLZ', 'Kreditkarte', 'Kreditkartennummer', 'Passwort', 'Führerschein'],
    French: ['Numéro de passeport', 'N° de passeport', 'Sécurité sociale', 'Mot de passe', 'Carte bancaire', 'Permis de conduire'],
    Spanish: ['Pasaporte', 'Contraseña', 'Tarjeta de crédito', 'Número de cuenta', 'Seguridad social'],
    others: ['Codice fiscale', 'Carta di credito', 'Senha', 'Cartão de crédito', 'Wachtwoord', 'Personnummer', 'Hasło', 'Şifre', 'Пароль', 'Номер карты', '密码', '身份证', 'パスポート番号', '비밀번호', 'كلمة المرور'],
  };
  for (const [language, list] of Object.entries(table)) for (const label of list) {
    assert.match(blockedReason(label), /private numbers/, `${language}: ${label}`);
    assert.equal(own(label), '', `kept under ${label}`);
  }
  assert.match(blockedReason('Unterschrift'), /sign/);
  for (const label of ['Savings goal', 'Checking in date', 'Check-in time', 'Route', 'Bus route', 'Transit time', 'Institution name', 'School', 'Branch', 'Street address', 'City', 'Zip code', 'Company', 'Emergency contact',
    'Passenger name', 'Compass direction', 'Phone number', 'Date of birth', 'Dietary needs', 'Current employer', 'Vorname', 'Straße', 'Hausnummer', 'Ort', 'Postleitzahl', 'Geburtsdatum', 'Kontakt', 'Firma', 'Prénom', 'Nom', 'Adresse',
    'Ville', 'Code postal', 'Nombre', 'Apellidos', 'Ciudad', 'Teléfono', 'Cognome', 'Indirizzo', 'Achternaam', 'Woonplaats', 'Imię', 'Nazwisko', 'Имя', 'Город', '姓名', '住所', '이름']) assert.equal(blockedReason(label), '', label);
});

test('a detail kept under a name that is no longer allowed is let go, and the others still open', () => {
  const { card, secrets } = rig();
  card.change('city', 'Atlanta');
  secrets[secrets.length - 1] = JSON.stringify({ version: 1, values: { city: 'Atlanta', 'own:Contraseña': 'tulip', 'own:Emergency contact': 'Marta Vale' } });
  assert.deepEqual(card.read(), { city: 'Atlanta', 'own:Emergency contact': 'Marta Vale' });
  card.change('region', 'Georgia');
  assert.doesNotMatch(secrets.at(-1), /tulip/);
});
