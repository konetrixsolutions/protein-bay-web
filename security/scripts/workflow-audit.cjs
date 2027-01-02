"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
try {
  const fixture = process.argv[2] === "--fixture";
  const files = fixture
    ? [path.resolve(process.argv[3])]
    : fs
        .readdirSync(".github/workflows")
        .filter((f) => /\.ya?ml$/.test(f))
        .map((f) => path.join(".github/workflows", f));
  if (!files.length) throw new Error("No workflows");
  if (!fixture && !fs.existsSync(".github/workflows/pr-validation.yml"))
    throw new Error("Mandatory frontend validation workflow missing");
  const commands = [
    [
      process.env.ACTIONLINT_BIN || "actionlint",
      ["-format", "{{range .}}{{.Filepath}}:{{.Line}}:{{.Column}} [{{.Kind}}]\n{{end}}", ...files],
    ],
    [
      process.env.ZIZMOR_BIN || "zizmor",
      [
        "--offline",
        "--no-config",
        "--no-ignores",
        "--strict-collection",
        "--no-progress",
        "--format",
        "json",
        "--min-severity",
        "high",
        ...files,
      ],
    ],
    [process.env.SECURITY_PYTHON || "python3", ["security/scripts/workflow-policy.py", ...files]],
  ];
  if (!fixture)
    commands.push([
      process.env.SECURITY_PYTHON || "python3",
      [
        "security/scripts/workflow-policy.py",
        "--foundation",
        ".github/workflows/pr-validation.yml",
      ],
    ]);
  let failed = false;
  for (const [exe, args] of commands) {
    const result = spawnSync(exe, args, {
      encoding: "utf8",
      timeout: 120000,
      maxBuffer: 8 * 1024 * 1024,
    });
    if (result.error || result.status !== 0) failed = true;
    // Avoid source snippets: workflow files could themselves accidentally contain a credential.
    const isZizmor = exe.toLowerCase().includes("zizmor");
    if (isZizmor && !result.error) {
      const findings = JSON.parse(result.stdout);
      if (!Array.isArray(findings)) throw new Error("Invalid zizmor result");
      for (const finding of findings) {
        if (
          typeof finding.ident !== "string" ||
          typeof finding.determinations?.severity !== "string"
        )
          throw new Error("Invalid zizmor finding");
        console.log(
          JSON.stringify({
            tool: "zizmor",
            rule: finding.ident,
            severity: finding.determinations.severity,
            confidence: finding.determinations.confidence,
          }),
        );
        if (finding.determinations.severity.toLowerCase() === "high") failed = true;
      }
    }
    const diagnostics = isZizmor ? undefined : result.stdout.slice(0, 24000);
    console.log(JSON.stringify({ tool: path.basename(exe), exit: result.status, diagnostics }));
  }
  process.exitCode = failed ? 1 : 0;
} catch {
  console.error("FAILED: workflow audit execution; no clean result inferred.");
  process.exitCode = 2;
}
