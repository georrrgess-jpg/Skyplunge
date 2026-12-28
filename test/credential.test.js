'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('../src/main/guard/check');

test('ambiguous credential hosts give a quiet reason with the address, without secrets from the URL', () => {
  for (const prefix of ['portal.com', 'billing.acme.org', 'unlock-account-update', 'a5a8c6b01f49']) {
    const address = prefix + '.sample.example';
    const result = check({ url: 'https://' + address + '/?private=value', password: true });
    assert.equal(result.level, 1, prefix);
    assert.equal(result.address, address);
    assert.doesNotMatch(result.reason, /private=value|safe/i);
    assert.equal(check({ url: 'https://' + address }).level, 0);
  }
});

test('legitimate-looking names and a long sign-in path alone do not trigger alarms', () => {
  for (const host of ['login.example.org', 'sso.eu.example.org', 'portal2025.example.org',
    'client-north-8462.sample.example', // how many services call the pages of their customers
    'www.example.co.uk', 'auth.department.example.edu', 'münchen.example.org', 'secure.checkout.example.com']) {
    const url = 'https://' + host + '/login/21c83f19201fc4b8/other.example.com?redirect=verify-123456';
    assert.equal(check({ url, password: true, title: 'Account sign in' }).level, 0, host);
  }
});

test('a strong signal still takes precedence over the quiet check', () => {
  const result = check({ url: 'https://paypal.com.sample.example', card: true });
  assert.equal(result.level, 2);
  assert.match(result.reason, /paypal/i);
});
