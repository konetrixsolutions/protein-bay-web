"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { temp } = require("./helpers.cjs");
const { node } = require("./helpers.cjs");

const ids = [
  "secret_scan",
  "dependency_scan",
  "sast",
  "workflow_audit",
  "lint",
  "typecheck",
  "build",
  "tests",
];

const good = () => Object.fromEntries(ids.map((id) => [id, { result: "success", outputs: {} }]));
function status(value) {
  return node("security/scripts/gate.cjs", [], {
    PROTEINBAY_VALIDATION_NEEDS: typeof value === "string" ? value : JSON.stringify(value),
  }).status;
}

test("all mandatory explicit successes pass", () => assert.equal(status(good()), 0));

for (const result of ["failure", "cancelled", "skipped", "neutral", "", null, true]) {
  test(`reject non-success result ${JSON.stringify(result)}`, () => {
    const value = good();
    value.sast.result = result;
    assert.equal(status(value), 1);
  });
}

test("missing job fails", () => {
  const value = good();
  delete value.sast;
  assert.equal(status(value), 1);
});

test("unexpected job fails", () => {
  const value = good();
  value.extra = { result: "success" };
  assert.equal(status(value), 1);
});

test("missing result fails", () => {
  const value = good();
  value.sast = {};
  assert.equal(status(value), 1);
});

function inlineGate() {
  const workflow = fs.readFileSync(path.resolve(".github/workflows/pr-validation.yml"), "utf8");
  const lines = workflow.split(/\r?\n/);
  const start = lines.findIndex((line) => line.includes("node <<'GATE'"));
  assert.notEqual(start, -1, "workflow inline gate heredoc exists");
  const body = [];
  let end = -1;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].trim() === "GATE") {
      end = i;
      break;
    }
    body.push(lines[i].replace(/^          /, ""));
  }
  assert.notEqual(end, -1, "workflow inline gate heredoc closes");
  const script = path.join(temp(), "inline-gate.cjs");
  fs.writeFileSync(script, body.join("\n"));
  return script;
}

function inlineStatus(value) {
  const env =
    value === undefined
      ? {}
      : {
          PROTEINBAY_VALIDATION_NEEDS: typeof value === "string" ? value : JSON.stringify(value),
        };
  return node(inlineGate(), [], env);
}

test("actual inline workflow evaluator accepts all mandatory successes", () => {
  assert.equal(inlineStatus(good()).status, 0);
});

test("actual inline workflow evaluator rejects missing variable and malformed JSON", () => {
  const missing = inlineStatus(undefined);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /missing gate environment variable/);
  const malformed = inlineStatus("{");
  assert.equal(malformed.status, 1);
  assert.match(malformed.stderr, /invalid gate JSON/);
});

test("actual inline workflow evaluator rejects missing and unexpected jobs", () => {
  const missing = good();
  delete missing.tests;
  assert.equal(inlineStatus(missing).status, 1);
  const unexpected = good();
  unexpected.extra = { result: "success" };
  assert.equal(inlineStatus(unexpected).status, 1);
});

test("actual inline workflow evaluator rejects missing result fields", () => {
  const value = good();
  value.sast = {};
  assert.equal(inlineStatus(value).status, 1);
});

for (const result of ["failure", "cancelled", "skipped"]) {
  test(`actual inline workflow evaluator rejects ${result}`, () => {
    const value = good();
    value.dependency_scan.result = result;
    assert.equal(inlineStatus(value).status, 1);
  });
}

for (const value of ["{", "null", "[]", "true", '"success"']) {
  test(`malformed result payload ${value}`, () => assert.equal(status(value), 1));
}
