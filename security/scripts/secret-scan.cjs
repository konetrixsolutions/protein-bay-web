"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function scan(mode, target, config) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "protein-bay-gitleaks-"));
  const report = path.join(temp, "redacted.json");
  const args = [
    mode,
    "--config",
    config,
    "--redact=100",
    "--exit-code",
    "1",
    "--report-format",
    "json",
    "--report-path",
    report,
    "--no-banner",
  ];
  if (mode === "git") args.push("--log-opts=--all");
  args.push(target);
  const result = spawnSync(process.env.GITLEAKS_BIN || "gitleaks", args, {
    encoding: "utf8",
    timeout: 180000,
    maxBuffer: 32 * 1024 * 1024,
    // Exact process-local exception for sandbox ownership; no persistent git config.
    env: {
      ...process.env,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "safe.directory",
      GIT_CONFIG_VALUE_0: path.resolve(target).replaceAll("\\", "/"),
    },
  });
  if (result.error || ![0, 1].includes(result.status) || !fs.existsSync(report))
    throw new Error("Gitleaks execution failed");
  const findings = JSON.parse(fs.readFileSync(report, "utf8"));
  if (!Array.isArray(findings) || (result.status === 1) !== findings.length > 0)
    throw new Error("Invalid Gitleaks result");
  for (const finding of findings) {
    // Never render Match, Secret, commit message, author or scanner diagnostics.
    console.log(
      JSON.stringify({
        scanner: "gitleaks",
        category: finding.RuleID,
        file: finding.File,
        line: finding.StartLine,
        commit: finding.Commit ? finding.Commit.slice(0, 12) : undefined,
      }),
    );
  }
  return findings.length;
}

function main() {
  const config = path.resolve(".gitleaks.toml");
  if (process.argv[2] === "--fixture") {
    return scan("dir", path.resolve(process.argv[3]), config);
  }
  let count = scan("git", process.cwd(), config);
  const tree = fs.mkdtempSync(path.join(os.tmpdir(), "protein-bay-tracked-tree-"));
  const list = spawnSync(
    "git",
    [
      "-c",
      `safe.directory=${process.cwd().replaceAll("\\", "/")}`,
      "ls-files",
      "--cached",
      "--others",
      "--exclude-standard",
      "-z",
    ],
    { encoding: "utf8" },
  );
  if (list.error || list.status !== 0) throw new Error("Cannot enumerate proposed tracked tree");
  const files = [...new Set(list.stdout.split("\0").filter(Boolean))];
  if (!files.length) throw new Error("Empty proposed tree");
  for (const file of files) {
    const source = path.resolve(file);
    const dest = path.resolve(tree, file);
    if (!dest.startsWith(tree + path.sep) || fs.lstatSync(source).isSymbolicLink())
      throw new Error("Unsafe tracked-tree entry");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(source, dest);
  }
  count += scan("dir", tree, config);
  console.log(
    `Secret scan: history and ${files.length} proposed tree files evaluated; ${count} findings.`,
  );
  return count;
}

try {
  process.exitCode = main() > 0 ? 1 : 0;
} catch {
  console.error(
    "FAILED: secret scan execution, configuration or result validation; no clean result inferred.",
  );
  process.exitCode = 2;
}
