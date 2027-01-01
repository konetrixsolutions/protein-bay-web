'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { temp } = require('./helpers.cjs');
const { verify } = require('../scripts/integrity.cjs');

test('inventory rejects changed frontend workflow content', () => {
  const root = temp();
  fs.mkdirSync(path.join(root, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(root, '.github', 'workflows', 'pr-validation.yml'), 'name: changed\n');
  const sha = crypto.createHash('sha256').update('name: original\n').digest('hex');
  const contract = {
    version: 1,
    files: {
      '.github/workflows/pr-validation.yml': { sha256: sha },
    },
  };
  assert(verify(root, contract).includes('.github/workflows/pr-validation.yml'));
});
