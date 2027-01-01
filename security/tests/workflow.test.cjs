'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { temp, node } = require('./helpers.cjs');

const good = `name: Fixture
on: [pull_request]
permissions:
  contents: read
jobs:
  validate:
    runs-on: ubuntu-24.04
    steps:
      - run: echo safe
`;

function scan(text) {
  const file = path.join(temp(), 'fixture.yml');
  fs.writeFileSync(file, text);
  return node('security/scripts/workflow-audit.cjs', ['--fixture', file]);
}

test('valid workflow fixture passes workflow audit', () => {
  assert.equal(scan(good).status, 0);
});

test('invalid workflow fails', () => {
  assert.notEqual(scan('jobs: [invalid').status, 0);
});

test('privileged trigger fails', () => {
  assert.notEqual(scan(good.replace('[pull_request]', '[pull_request_target]')).status, 0);
});

test('write permissions fail', () => {
  assert.notEqual(scan(good.replace('contents: read', 'contents: write')).status, 0);
});

test('mutable action reference fails', () => {
  assert.notEqual(scan(good.replace('- run: echo safe', '- uses: actions/checkout@v4')).status, 0);
});

test('persistent checkout credentials fail', () => {
  const text = good.replace(
    '- run: echo safe',
    '- uses: actions/checkout@34e114876b0b11c390a56381ad16ebd13914f8d5\n        with:\n          persist-credentials: true',
  );
  assert.notEqual(scan(text).status, 0);
});
