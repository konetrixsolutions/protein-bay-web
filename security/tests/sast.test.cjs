'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { temp, node } = require('./helpers.cjs');
const { discoverTargets } = require('../scripts/sast.cjs');

function scan(code, args = []) {
  const dir = temp();
  fs.writeFileSync(path.join(dir, 'fixture.tsx'), code);
  return node('security/scripts/sast.cjs', ['--fixture', dir, ...args]);
}

test('safe React fixture passes', () => {
  const code = [
    'const apiUrl = process.env.NEXT_PUBLIC_API_URL;',
    'const element = <div>{apiUrl}</div>; ',
    'console.log("event");',
  ].join('\n');
  assert.equal(scan(code).status, 0);
});

const unsafeCases = [
  ['frontend-literal-credential', 'const apiSecret = "synthetic-value";'],
  ['frontend-dangerously-set-inner-html', 'const view = <div dangerouslySetInnerHTML={{ __html: content }} />;'],
  ['frontend-unsanitized-html-sink', 'element.innerHTML = untrustedContent;'],
  ['frontend-unsafe-dynamic-url', 'window.location.href = destination;'],
  ['frontend-javascript-protocol', 'const link = "javascript:alert(1)";'],
  ['frontend-sensitive-browser-storage', 'localStorage.setItem("authToken", token);'],
  ['frontend-sensitive-log', 'console.log("credential", request.authorization);'],
  ['frontend-dynamic-code', 'eval(untrustedCode);'],
  ['frontend-weak-cryptography', 'crypto.createHash("md5");'],
  ['frontend-disabled-tls-validation', 'new https.Agent({rejectUnauthorized: false});'],
];

for (const [id, code] of unsafeCases) {
  test(`unsafe frontend fixture: ${id}`, () => {
    const result = scan(code);
    assert.equal(result.status, 1);
    assert.match(result.stdout, new RegExp(id));
  });
}

test('invalid Semgrep rule fails', () => {
  const config = path.join(temp(), 'invalid.yml');
  fs.writeFileSync(config, 'rules: [invalid');
  assert.equal(scan('const value = 1;', ['--config-fixture', config]).status, 2);
});

test('Semgrep execution error fails closed', () => {
  const dir = temp();
  fs.writeFileSync(path.join(dir, 'fixture.tsx'), 'const value = 1;');
  const result = node('security/scripts/sast.cjs', ['--fixture', dir], {
    SEMGREP_BIN: path.join(temp(), 'not-installed'),
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Semgrep executable not found/);
});

test('source discovery includes application directories and excludes build output', () => {
  const dir = temp();
  const files = ['app/page.tsx', 'lib/api.ts', 'components/ui/Button.tsx', '.next/types.d.ts', 'node_modules/pkg/index.js'];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), 'const value = 1;');
  }
  assert.deepEqual(discoverTargets(dir, files), [
    'app/page.tsx',
    'components/ui/Button.tsx',
    'lib/api.ts',
  ]);
});

test('inline nosem cannot silence a blocking rule', () => {
  assert.equal(scan('eval(untrustedCode); // nosemgrep').status, 1);
});
