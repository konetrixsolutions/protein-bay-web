"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { temp, node } = require("./helpers.cjs");
test("safe secret fixture passes actual Gitleaks", () => {
  const dir = temp();
  fs.writeFileSync(
    path.join(dir, "safe.txt"),
    "Load credentials from injected environment configuration.\n",
  );
  assert.equal(node("security/scripts/secret-scan.cjs", ["--fixture", dir]).status, 0);
});
test("generated secret is detected without leaking its value", () => {
  const dir = temp();
  const secret = crypto.randomBytes(30).toString("hex");
  fs.writeFileSync(
    path.join(dir, "unsafe.txt"),
    ["JWT", "_SECRET"].join("") + '="' + secret + '"\n',
  );
  const result = node("security/scripts/secret-scan.cjs", ["--fixture", dir]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /protein-bay-signing-secret/);
  assert(!result.stdout.includes(secret));
  assert(!result.stderr.includes(secret));
});
test("secret scanner execution error fails closed", () => {
  assert.equal(
    node("security/scripts/secret-scan.cjs", ["--fixture", temp()], {
      GITLEAKS_BIN: path.join(temp(), "not-installed"),
    }).status,
    2,
  );
});
