"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { temp, node } = require("./helpers.cjs");
const { evaluate, prepareAudit } = require("../scripts/audit-policy.cjs");
const { spawnSync } = require("node:child_process");
const levels = ["info", "low", "moderate", "high", "critical"];
function payload(level) {
  const counts = Object.fromEntries([...levels, "total"].map((k) => [k, 0]));
  const vulnerabilities = {};
  if (level) {
    counts[level] = 1;
    counts.total = 1;
    vulnerabilities["synthetic-package"] = {
      severity: level,
      via: [
        { severity: level, title: "Synthetic advisory", url: "https://example.invalid/advisory" },
      ],
      range: "*",
    };
  }
  return {
    auditReportVersion: 2,
    vulnerabilities,
    metadata: { vulnerabilities: counts, dependencies: { total: 1 } },
  };
}
function run(data, exit) {
  const file = path.join(temp(), "audit.json");
  fs.writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data));
  return node("security/scripts/audit-policy.cjs", ["--fixture", file, String(exit)]);
}
test("no vulnerabilities passes", () => assert.equal(run(payload(), 0).status, 0));
for (const level of levels)
  test(`dependency policy for ${level}`, () => {
    const block = ["high", "critical"].includes(level);
    const result = run(payload(level), block ? 1 : 0);
    assert.equal(result.status, block ? 1 : 0);
    assert.match(result.stdout, new RegExp(level));
    assert.match(result.stdout, /synthetic-package/);
  });
test("registry error is not clean", () =>
  assert.equal(run({ error: { code: "EAI_AGAIN" } }, 1).status, 2));
test("even empty error field fails", () =>
  assert.equal(run({ ...payload(), error: null }, 0).status, 2));
test("execution failure is not clean", () => assert.equal(run(payload(), 2).status, 2));
test("invalid JSON fails with safe diagnostic", () => {
  const result = run("{", 0);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Invalid fixture JSON/);
});
test("missing counts fails", () =>
  assert.equal(run({ auditReportVersion: 2, vulnerabilities: {} }, 0).status, 2));
test("negative counts fail", () => {
  const p = payload();
  p.metadata.vulnerabilities.low = -1;
  assert.equal(run(p, 0).status, 2);
});
test("metadata cannot hide High record", () => {
  const p = payload("high");
  p.metadata.vulnerabilities.high = 0;
  p.metadata.vulnerabilities.total = 0;
  assert.equal(run(p, 0).status, 2);
});
test("exit/result contradiction fails", () => assert.equal(run(payload("high"), 0).status, 2));
test("unknown severity fails", () => {
  const p = payload("low");
  p.vulnerabilities["synthetic-package"].severity = "unknown";
  assert.equal(run(p, 0).status, 2);
});
test("missing dependency scope fails", () => {
  const p = payload();
  delete p.metadata.dependencies;
  assert.equal(run(p, 0).status, 2);
});
test("unexpected dependency total fails", () => assert.throws(() => evaluate(payload(), 0, 205)));
test("unknown severity counter fails", () => {
  const p = payload();
  p.metadata.vulnerabilities.hidden = 1;
  assert.equal(run(p, 0).status, 2);
});
test("null advisory fails", () => {
  const p = payload("high");
  p.vulnerabilities["synthetic-package"].via = [null];
  assert.equal(run(p, 1).status, 2);
});
test("advisory cannot exceed package aggregate severity and reports both safely", () => {
  const p = payload("low");
  p.vulnerabilities["synthetic-package"].via[0].severity = "critical";
  const result = run(p, 0);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /synthetic-package: aggregate low, advisory critical/);
});
test("unresolved transitive reference fails with safe package names", () => {
  const p = payload("high");
  p.vulnerabilities["synthetic-package"].via = ["absent"];
  const result = run(p, 1);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /synthetic-package -> absent/);
});

test("multiple direct advisories with mixed severity use the package aggregate", () => {
  const p = payload("high");
  p.vulnerabilities["synthetic-package"].via = [
    { severity: "moderate", title: "Moderate advisory", url: "https://example.invalid/moderate" },
    { severity: "high", title: "High advisory", url: "https://example.invalid/high" },
  ];
  assert.equal(evaluate(p, 1, 1).block, true);
});

test("transitive references resolve without comparing dependency aggregate severity", () => {
  const p = payload("moderate");
  p.vulnerabilities["synthetic-package"].via = ["transitive-dependency"];
  p.vulnerabilities["transitive-dependency"] = {
    severity: "critical",
    via: [
      {
        severity: "critical",
        title: "Critical dependency advisory",
        url: "https://example.invalid/critical",
      },
    ],
    range: "*",
  };
  p.metadata.vulnerabilities.critical = 1;
  p.metadata.vulnerabilities.total = 2;
  p.metadata.dependencies.total = 2;
  assert.equal(evaluate(p, 1, 2).block, true);
});

function project() {
  const dir = temp();
  const pkg = {
    name: "synthetic-audit-project",
    version: "1.0.0",
    dependencies: { prod: "1.0.0" },
    devDependencies: { dev: "1.0.0" },
  };
  const entry = (name) => ({
    version: "1.0.0",
    resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
    integrity: "sha512-" + Buffer.from("synthetic-integrity").toString("base64"),
  });
  const lock = {
    lockfileVersion: 3,
    packages: {
      "": structuredClone(pkg),
      "node_modules/prod": entry("prod"),
      "node_modules/dev": entry("dev"),
    },
  };
  const write = () => {
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify(pkg));
    fs.writeFileSync(path.join(dir, "package-lock.json"), JSON.stringify(lock));
  };
  write();
  return { dir, pkg, lock, write };
}
test("audit stages byte-identical complete lock outside repository without scripts", () => {
  const p = project();
  p.pkg.scripts = { preaudit: "must not run" };
  p.write();
  const plan = prepareAudit(p.dir);
  assert.notEqual(plan.cwd, p.dir);
  assert.equal(
    fs.readFileSync(path.join(plan.cwd, "package-lock.json"), "utf8"),
    fs.readFileSync(path.join(p.dir, "package-lock.json"), "utf8"),
  );
  assert.equal(JSON.parse(fs.readFileSync(path.join(plan.cwd, "package.json"))).scripts, undefined);
  assert.equal(plan.expectedDependencies, 2);
});
function addBundledTree(p) {
  const container = p.lock.packages["node_modules/prod"];
  container.dependencies = { bundled: "1.0.0" };
  container.bundleDependencies = ["bundled"];
  p.lock.packages["node_modules/prod/node_modules/bundled"] = {
    version: "1.2.3-beta.1+build.5",
    inBundle: true,
    dependencies: { "nested-bundled": "2.0.0" },
    bundleDependencies: true,
  };
  p.lock.packages["node_modules/prod/node_modules/bundled/node_modules/nested-bundled"] = {
    version: "2.0.0",
    inBundle: true,
  };
  p.write();
}
test("declared nested and transitive bundled dependencies pass and remain in audit scope", () => {
  const p = project();
  addBundledTree(p);
  const plan = prepareAudit(p.dir);
  try {
    assert.equal(plan.expectedDependencies, 4);
    const staged = JSON.parse(fs.readFileSync(path.join(plan.cwd, "package-lock.json"), "utf8"));
    assert.equal(Object.keys(staged.packages).filter((key) => key).length, 4);
    assert.equal(staged.packages["node_modules/prod/node_modules/bundled"].inBundle, true);
    assert.equal(
      staged.packages["node_modules/prod/node_modules/bundled/node_modules/nested-bundled"]
        .inBundle,
      true,
    );
    assert(plan.args.includes("--package-lock-only"));
  } finally {
    fs.rmSync(plan.root, { recursive: true, force: true });
  }
});
test("transitive nested dependency inherits its verified bundle container", () => {
  const p = project();
  addBundledTree(p);
  delete p.lock.packages["node_modules/prod/node_modules/bundled"].bundleDependencies;
  p.write();
  const plan = prepareAudit(p.dir);
  try {
    assert.equal(plan.expectedDependencies, 4);
  } finally {
    fs.rmSync(plan.root, { recursive: true, force: true });
  }
});
test("bundle relationship failure names the sanitized affected package path", () => {
  const p = project();
  addBundledTree(p);
  p.lock.packages["node_modules/prod"].bundleDependencies = [];
  p.write();
  assert.throws(
    () => prepareAudit(p.dir),
    /Lockfile bundle relationship invalid: node_modules\/prod\/node_modules\/bundled/,
  );
  const script = path.resolve(__dirname, "../scripts/audit-policy.cjs");
  const result = spawnSync(process.execPath, [script], { cwd: p.dir, encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.match(
    result.stderr,
    /FAILED: Lockfile bundle relationship invalid: node_modules\/prod\/node_modules\/bundled; no clean result inferred\./,
  );
});
test("orphan bundled dependency is rejected", () => {
  const p = project();
  p.lock.packages["node_modules/orphan"] = { version: "1.0.0", inBundle: true };
  p.write();
  assert.throws(
    () => prepareAudit(p.dir),
    /Lockfile bundle container unverifiable: node_modules\/orphan/,
  );
});
test("bundled dependency requires a valid semantic version", () => {
  const p = project();
  addBundledTree(p);
  p.lock.packages["node_modules/prod/node_modules/bundled"].version = "1.02.3";
  p.write();
  assert.throws(
    () => prepareAudit(p.dir),
    /Lockfile bundled package metadata invalid: node_modules\/prod\/node_modules\/bundled/,
  );
});
test("bundle container must retain public registry and integrity metadata", () => {
  const p = project();
  addBundledTree(p);
  delete p.lock.packages["node_modules/prod"].integrity;
  p.write();
  assert.throws(() => prepareAudit(p.dir), /Lockfile package metadata invalid: node_modules\/prod/);
});
test("malformed bundled package path is rejected without echoing unsafe path text", () => {
  const p = project();
  p.lock.packages["node_modules/prod/node_modules/../sensitive-value"] = {
    version: "1.0.0",
    inBundle: true,
  };
  p.write();
  const script = path.resolve(__dirname, "../scripts/audit-policy.cjs");
  const result = spawnSync(process.execPath, [script], { cwd: p.dir, encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Lockfile package path invalid: \[invalid-package-path\]/);
  assert.doesNotMatch(result.stderr, /sensitive-value/);
});
const hostile = {
  NPM_CONFIG_REGISTRY: "https://example.invalid",
  npm_config_omit: "dev",
  NPM_CONFIG_AUDIT: "false",
  NPM_CONFIG_WORKSPACE: "subset",
  NPM_CONFIG_STRICT_SSL: "false",
  NPM_CONFIG_PROXY: "http://example.invalid",
  NPM_CONFIG_USERCONFIG: "/hostile",
  NPM_CONFIG_GLOBALCONFIG: "/hostile",
  HTTP_PROXY: "http://example.invalid",
  HTTPS_PROXY: "http://example.invalid",
  ALL_PROXY: "http://example.invalid",
  NO_PROXY: "*",
  NODE_OPTIONS: "--require ./hostile.cjs",
  NODE_TLS_REJECT_UNAUTHORIZED: "0",
  NODE_EXTRA_CA_CERTS: "/hostile",
  SSL_CERT_FILE: "/hostile",
  NPM_TOKEN: "synthetic-token",
  NODE_AUTH_TOKEN: "synthetic-token",
  GITHUB_TOKEN: "synthetic-token",
};
const staged = prepareAudit(project().dir, { ...process.env, ...hostile });
for (const key of Object.keys(hostile))
  test(`audit isolates inherited ${key}`, () => {
    assert.notEqual(staged.env[key], hostile[key]);
    if (!["NPM_CONFIG_USERCONFIG", "NPM_CONFIG_GLOBALCONFIG"].includes(key))
      assert.equal(staged.env[key], undefined);
  });
test("repository .npmrc cannot change real npm effective config (offline)", () => {
  const p = project();
  fs.writeFileSync(
    path.join(p.dir, ".npmrc"),
    "registry=https://example.invalid\naudit=false\nomit=dev\nstrict-ssl=false\nproxy=http://example.invalid\n",
  );
  const plan = prepareAudit(p.dir, { ...process.env, ...hostile });
  assert(!fs.existsSync(path.join(plan.cwd, ".npmrc")));
  const result = spawnSync(
    process.execPath,
    [plan.npmCli, "config", "list", ...plan.args.slice(1)],
    { cwd: plan.cwd, env: plan.env, encoding: "utf8" },
  );
  assert.equal(result.status, 0);
  const config = JSON.parse(result.stdout);
  assert.equal(new URL(config.registry).origin, "https://registry.npmjs.org");
  assert.equal(config.audit, true);
  assert.equal(config["strict-ssl"], true);
  assert.equal(config.proxy, null);
  assert(
    config.include.includes("dev") &&
      config.include.includes("prod") &&
      config.include.includes("optional"),
  );
});
for (const [name, mutate] of [
  [
    "unsupported workspaces",
    (p) => {
      p.pkg.workspaces = ["packages/*"];
    },
  ],
  [
    "missing development declaration",
    (p) => {
      delete p.lock.packages[""].devDependencies;
    },
  ],
  [
    "missing development record",
    (p) => {
      delete p.lock.packages["node_modules/dev"];
    },
  ],
  [
    "missing transitive record",
    (p) => {
      p.lock.packages["node_modules/prod"].dependencies = { absent: "1.0.0" };
    },
  ],
  [
    "missing optional transitive record",
    (p) => {
      p.lock.packages["node_modules/prod"].optionalDependencies = { absent: "1.0.0" };
    },
  ],
  [
    "linked package",
    (p) => {
      p.lock.packages["node_modules/dev"].link = true;
    },
  ],
  [
    "unverified artifact integrity",
    (p) => {
      delete p.lock.packages["node_modules/dev"].integrity;
    },
  ],
  [
    "insecure registry artifact",
    (p) => {
      p.lock.packages["node_modules/dev"].resolved = "http://registry.npmjs.org/dev.tgz";
    },
  ],
  [
    "alternate registry artifact",
    (p) => {
      p.lock.packages["node_modules/dev"].resolved = "https://example.invalid/dev.tgz";
    },
  ],
])
  test(`audit rejects ${name}`, () => {
    const p = project();
    mutate(p);
    p.write();
    assert.throws(() => prepareAudit(p.dir));
  });
