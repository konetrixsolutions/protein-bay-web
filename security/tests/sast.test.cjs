"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { temp, node } = require("./helpers.cjs");
const { discoverTargets, validateReport, scannerArgs } = require("../scripts/sast.cjs");

function scan(code, args = []) {
  const dir = temp();
  fs.writeFileSync(path.join(dir, "fixture.tsx"), code);
  return node("security/scripts/sast.cjs", ["--fixture", dir, ...args]);
}

test("safe React fixture passes", () => {
  const code = [
    "const apiUrl = process.env.NEXT_PUBLIC_API_URL;",
    "const element = <div>Safe & secure {apiUrl}</div>;",
    'console.log("event");',
    "router.push(safeInternalUrl(destination, origin));",
    'window.open(safeExternalUrl(destination, "https://wa.me"), "_blank");',
  ].join("\n");
  assert.equal(scan(code).status, 0);
});

const unsafeCases = [
  ["frontend-literal-credential", 'const apiSecret = "synthetic-value";'],
  ["frontend-public-secret-environment", "const apiSecret = process.env.NEXT_PUBLIC_API_SECRET;"],
  [
    "frontend-dangerously-set-inner-html",
    "const view = <div dangerouslySetInnerHTML={{ __html: content }} />;",
  ],
  ["frontend-unsanitized-html-sink", "element.innerHTML = untrustedContent;"],
  ["frontend-unsafe-dynamic-url", "window.location.href = destination;"],
  ["frontend-unsafe-dynamic-url", "router.push(destination);"],
  ["frontend-javascript-protocol", 'const link = "javascript:alert(1)";'],
  ["frontend-sensitive-browser-storage", 'localStorage.setItem("authToken", token);'],
  ["frontend-sensitive-log", 'console.log("credential", request.authorization);'],
  ["frontend-dynamic-code", "eval(untrustedCode);"],
  ["frontend-weak-cryptography", 'crypto.createHash("md5");'],
  ["frontend-disabled-tls-validation", "new https.Agent({rejectUnauthorized: false});"],
];

for (const [id, code] of unsafeCases) {
  test(`unsafe frontend fixture: ${id}`, () => {
    const result = scan(code);
    assert.equal(result.status, 1);
    assert.match(result.stdout, new RegExp(id));
  });
}

test("invalid Semgrep rule fails", () => {
  const config = path.join(temp(), "invalid.yml");
  fs.writeFileSync(config, "rules: [invalid");
  assert.equal(scan("const value = 1;", ["--config-fixture", config]).status, 2);
});

test("Semgrep execution error fails closed", () => {
  const dir = temp();
  fs.writeFileSync(path.join(dir, "fixture.tsx"), "const value = 1;");
  const result = node("security/scripts/sast.cjs", ["--fixture", dir], {
    SEMGREP_BIN: path.join(temp(), "not-installed"),
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Semgrep executable not found/);
});

test("source discovery includes application directories and excludes build output", () => {
  const dir = temp();
  const files = [
    "app/page.tsx",
    "lib/api.ts",
    "components/ui/Button.tsx",
    ".next/types.d.ts",
    "node_modules/pkg/index.js",
  ];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), "const value = 1;");
  }
  assert.deepEqual(discoverTargets(dir, files), [
    "app/page.tsx",
    "components/ui/Button.tsx",
    "lib/api.ts",
  ]);
});

test("Semgrep arguments request skipped-path coverage metadata and preserve strict rules", () => {
  const args = scannerArgs("/repo/security.yml", ["app/page.tsx", "lib/api.js"]);
  assert(args.includes("--verbose"));
  assert(args.includes("--strict"));
  assert(args.includes("--error"));
  assert(args.includes("--disable-nosem"));
  assert(args.includes("--no-git-ignore"));
  assert.deepEqual(args.slice(-2), ["./app/page.tsx", "./lib/api.js"]);
});

function report(scanned, options = {}) {
  return {
    results: [],
    errors: [],
    paths: { scanned, ...(options.skipped === undefined ? {} : { skipped: options.skipped }) },
  };
}

test("Semgrep accepts Linux relative and absolute scanned paths", () => {
  const root = path.resolve(temp());
  const targets = ["app/page.tsx", "lib/api.js"];
  const checked = validateReport(
    report(["./app/page.tsx", path.join(root, "lib", "api.js")]),
    targets,
    root,
  );
  assert.deepEqual(checked.coverage.missingSourceFiles, []);
  assert.deepEqual(checked.coverage.unexpectedScannedPaths, []);
  assert.equal(checked.coverage.actualScannedSourceFiles, 2);
  assert.deepEqual(checked.fatalErrors, []);
});

test("Semgrep reports exact missing and unexpected coverage paths", () => {
  const checked = validateReport(
    report(["app/page.tsx", "extra.js"]),
    ["app/page.tsx", "lib/api.ts"],
    temp(),
  );
  assert.deepEqual(checked.coverage.missingSourceFiles, ["lib/api.ts"]);
  assert.deepEqual(checked.coverage.unexpectedScannedPaths, ["extra.js"]);
});

test("Semgrep preserves skipped-file reasons for coverage diagnostics", () => {
  const checked = validateReport(
    report(["lib/api.ts"], {
      skipped: [
        { path: "app/page.tsx", reason: "unsupported-extension", rule_id: "frontend-rule" },
      ],
    }),
    ["app/page.tsx", "lib/api.ts"],
    temp(),
  );
  assert.equal(checked.coverage.expectedSourceFiles, 2);
  assert.equal(checked.coverage.actualScannedSourceFiles, 1);
  assert.deepEqual(checked.coverage.missingSourceFiles, ["app/page.tsx"]);
  assert.deepEqual(checked.coverage.skippedFiles, [
    { path: "app/page.tsx", reason: "unsupported-extension", rule: "frontend-rule" },
  ]);
});

test("Semgrep separates non-blocking warnings from scan-affecting parse errors", () => {
  const root = path.resolve(temp());
  const checked = validateReport(
    {
      ...report(["app/page.tsx"]),
      errors: [
        {
          type: "Informational warning",
          severity: "warning",
          path: "app/page.tsx",
          message: "not emitted",
        },
        {
          type: "Parse error",
          severity: "warning",
          path: "app/page.tsx",
          start: { line: 17 },
          message: "private source must not be emitted",
        },
      ],
    },
    ["app/page.tsx"],
    root,
  );
  assert.deepEqual(
    checked.warnings.map((item) => item.category),
    ["Informational warning"],
  );
  assert.deepEqual(checked.fatalErrors, [
    {
      category: "Parse error",
      severity: "warning",
      path: "app/page.tsx",
      line: 17,
      fatal: true,
    },
  ]);
  assert.equal(JSON.stringify(checked).includes("private source"), false);
});

test("Semgrep treats timeout and scan errors as fatal even when marked warning", () => {
  const checked = validateReport(
    {
      ...report(["app/page.tsx"]),
      errors: [
        { type: "Scan timeout", severity: "warning", path: "app/page.tsx", message: "timed out" },
      ],
    },
    ["app/page.tsx"],
    temp(),
  );
  assert.equal(checked.fatalErrors.length, 1);
  assert.equal(checked.fatalErrors[0].category, "Scan timeout");
});

test("Semgrep tagged partial-parsing errors expose sanitized ranges and remain fatal", () => {
  const root = path.resolve(temp());
  const checked = validateReport(
    {
      ...report(["app/page.tsx"]),
      errors: [
        {
          type: [
            "PartialParsing",
            [
              {
                path: "app/page.tsx",
                start: { line: 23, col: 18, offset: 500 },
                end: { line: 23, col: 19, offset: 501 },
                content: "private source excerpt must not be logged",
              },
            ],
          ],
          level: "warn",
          code: 42,
          message:
            "safe generic scanner diagnostic; sensitive source excerpt must not appear in diagnostics",
          path: "app/page.tsx",
        },
      ],
    },
    ["app/page.tsx"],
    root,
  );
  assert.deepEqual(checked.fatalErrors, [
    {
      category: "PartialParsing",
      code: 42,
      severity: "warning",
      path: "app/page.tsx",
      line: undefined,
      locations: [
        {
          path: "app/page.tsx",
          start: { line: 23, column: 18 },
          end: { line: 23, column: 19 },
        },
      ],
      fatal: true,
    },
  ]);
  assert.equal(JSON.stringify(checked).includes("private source excerpt"), false);
  assert.equal(JSON.stringify(checked).includes("sensitive source excerpt"), false);
});

test("Semgrep string and object tagged error types retain safe labels and codes", () => {
  const checked = validateReport(
    {
      ...report(["app/page.tsx"]),
      errors: [
        { type: "SemgrepWarning", severity: "warn", code: 7, message: "general warning" },
        {
          type: { "Syntax error": ["private excerpt"] },
          severity: "warn",
          code: "E_PARSE",
          message: "parse diagnostic",
        },
      ],
    },
    ["app/page.tsx"],
    temp(),
  );
  assert.deepEqual(checked.warnings, [
    {
      category: "SemgrepWarning",
      code: 7,
      severity: "warning",
      path: "[unknown]",
      line: undefined,
      fatal: false,
    },
  ]);
  assert.deepEqual(checked.fatalErrors, [
    {
      category: "Syntax error",
      code: "E_PARSE",
      severity: "warning",
      path: "[unknown]",
      line: undefined,
      fatal: true,
    },
  ]);
  assert.equal(JSON.stringify(checked).includes("private excerpt"), false);
});

test("unknown scan-affecting errors remain fatal with sanitized metadata", () => {
  const checked = validateReport(
    {
      ...report(["app/page.tsx"]),
      errors: [
        {
          type: "OpaqueScannerFailure",
          level: "warn",
          code: 93,
          message: "scanner initialization failed; sensitive detail must not be emitted",
          path: "app/page.tsx",
        },
      ],
    },
    ["app/page.tsx"],
    temp(),
  );
  assert.deepEqual(checked.fatalErrors, [
    {
      category: "OpaqueScannerFailure",
      code: 93,
      severity: "warning",
      path: "app/page.tsx",
      line: undefined,
      fatal: true,
    },
  ]);
  assert.equal(JSON.stringify(checked).includes("sensitive detail"), false);
});

test("Semgrep rejects malformed JSON report structure", () => {
  assert.throws(
    () => validateReport({ results: [], paths: { scanned: [] } }, [], temp()),
    /Invalid Semgrep JSON schema/,
  );
});

test("inline nosem cannot silence a blocking rule", () => {
  assert.equal(scan("eval(untrustedCode); // nosemgrep").status, 1);
});
