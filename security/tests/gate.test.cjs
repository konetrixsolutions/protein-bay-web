'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { node } = require('./helpers.cjs');

const ids = [
  'secret_scan',
  'dependency_scan',
  'sast',
  'workflow_audit',
  'lint',
  'typecheck',
  'build',
  'tests',
];

const good = () => Object.fromEntries(ids.map(id => [id, { result: 'success', outputs: {} }]));
function status(value) {
  return node('security/scripts/gate.cjs', [], {
    PROTEINBAY_VALIDATION_NEEDS: typeof value === 'string' ? value : JSON.stringify(value),
  }).status;
}

test('all mandatory explicit successes pass', () => assert.equal(status(good()), 0));

for (const result of ['failure', 'cancelled', 'skipped', 'neutral', '', null, true]) {
  test(`reject non-success result ${JSON.stringify(result)}`, () => {
    const value = good();
    value.sast.result = result;
    assert.equal(status(value), 1);
  });
}

test('missing job fails', () => {
  const value = good();
  delete value.sast;
  assert.equal(status(value), 1);
});

test('unexpected job fails', () => {
  const value = good();
  value.extra = { result: 'success' };
  assert.equal(status(value), 1);
});

test('missing result fails', () => {
  const value = good();
  value.sast = {};
  assert.equal(status(value), 1);
});

for (const value of ['{', 'null', '[]', 'true', '"success"']) {
  test(`malformed result payload ${value}`, () => assert.equal(status(value), 1));
}
