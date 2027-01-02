"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function discoverTargets(root, listedFiles) {
  const targets = [];
  const base = path.resolve(root);
  for (const file of [...new Set(listedFiles)]) {
    const normalized = file.replaceAll("\\", "/");
    if (!/\.[cm]?[jt]sx?$/.test(normalized)) continue;
    if (/^(?:\.next|node_modules|dist|out|build|coverage|security)\//.test(normalized)) continue;
    const absolute = path.resolve(base, file);
    if (
      !absolute.startsWith(base + path.sep) ||
      !fs.lstatSync(absolute).isFile() ||
      fs.lstatSync(absolute).isSymbolicLink()
    ) {
      throw new Error("Unsafe source path");
    }
    targets.push(normalized);
  }
  if (!targets.length) throw new Error("No intended frontend source files");
  return targets.sort();
}

function relativeReportPath(root, value) {
  if (typeof value !== "string" || !value) return null;
  const normalized = value.replaceAll("\\", "/");
  const absolute = path.isAbsolute(value) ? path.resolve(value) : path.resolve(root, normalized);
  const relative = path.relative(path.resolve(root), absolute).replaceAll("\\", "/");
  if (!relative || relative === ".." || relative.startsWith("../") || path.isAbsolute(relative))
    return null;
  return relative;
}

function safeLabel(value, fallback = "unspecified") {
  if (typeof value !== "string" || !value) return fallback;
  const label = value
    .replace(/[^A-Za-z0-9_. -]/g, "_")
    .slice(0, 100)
    .trim();
  return label || fallback;
}

function errorTypeLabel(value) {
  if (typeof value === "string") return safeLabel(value, "scanner-error");
  // Semgrep CLI encodes parameterized variants as ["Variant", payload].
  // Keep only the tagged constructor; payloads may contain source excerpts.
  if (Array.isArray(value) && typeof value[0] === "string")
    return safeLabel(value[0], "scanner-error");
  // Accept object-tagged variants from compatible JSON encoders without
  // serializing their values into diagnostics.
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1) return safeLabel(keys[0], "scanner-error");
  }
  return "scanner-error";
}

function partialParsingLocations(root, typeValue, fallbackPath) {
  let locations;
  if (Array.isArray(typeValue) && typeValue[0] === "PartialParsing") {
    locations = typeValue[1];
  } else if (
    typeValue &&
    typeof typeValue === "object" &&
    !Array.isArray(typeValue) &&
    Object.hasOwn(typeValue, "PartialParsing")
  ) {
    locations = typeValue.PartialParsing;
  }
  if (!Array.isArray(locations)) return [];
  const position = (value) =>
    value &&
    Number.isSafeInteger(value.line) &&
    value.line > 0 &&
    Number.isSafeInteger(value.col) &&
    value.col > 0
      ? { line: value.line, column: value.col }
      : null;
  return locations.flatMap((location) => {
    if (!location || typeof location !== "object" || Array.isArray(location)) return [];
    const start = position(location.start);
    const end = position(location.end);
    if (!start || !end) return [];
    const pathValue = location.path || fallbackPath;
    return [
      {
        path:
          relativeReportPath(root, pathValue) || (pathValue ? "[outside-worktree]" : "[unknown]"),
        start,
        end,
      },
    ];
  });
}

function scannerErrorInfo(root, error) {
  if (!error || typeof error !== "object" || Array.isArray(error)) {
    return {
      category: "invalid-error-record",
      severity: "unknown",
      path: "[unknown]",
      line: undefined,
      fatal: true,
    };
  }
  const location = error.location && typeof error.location === "object" ? error.location : {};
  const start = error.start || location.start || {};
  const normalizedType = errorTypeLabel(error.error_type ?? error.type);
  const category =
    normalizedType !== "scanner-error" ? normalizedType : safeLabel(error.code, "scanner-error");
  const severityValue = String(error.severity || error.level || "").toLowerCase();
  const severity =
    { warn: "warning", error: "error", info: "info" }[severityValue] || severityValue;
  const pathValue = error.path || location.path;
  const line = Number.isSafeInteger(start.line) && start.line > 0 ? start.line : undefined;
  const parseLocations =
    normalizedType === "PartialParsing"
      ? partialParsingLocations(root, error.error_type ?? error.type, pathValue)
      : [];
  const scanAffecting =
    /parse|parsing|syntax|lexical|error|fail|timeout|timed out|out of memory|permission|unreadable|could not scan|unable to scan/i.test(
      category,
    ) ||
    (typeof error.message === "string" &&
      /parse|syntax|lexical|error|fail|timeout|timed out|out of memory|permission|unreadable|could not scan|unable to scan/i.test(
        error.message,
      ));
  const fatal = scanAffecting || !["warning", "info"].includes(severity);
  return {
    category,
    ...(Number.isSafeInteger(error.code) ||
    (typeof error.code === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(error.code))
      ? { code: error.code }
      : {}),
    severity: ["error", "warning", "info"].includes(severity) ? severity : "unknown",
    path: relativeReportPath(root, pathValue) || (pathValue ? "[outside-worktree]" : "[unknown]"),
    line,
    ...(parseLocations.length ? { locations: parseLocations } : {}),
    fatal,
  };
}

function skippedInfo(root, skipped) {
  if (typeof skipped === "string") {
    return {
      path: relativeReportPath(root, skipped) || "[outside-worktree]",
      reason: "unspecified",
      rule: undefined,
    };
  }
  if (
    !skipped ||
    typeof skipped !== "object" ||
    Array.isArray(skipped) ||
    typeof skipped.path !== "string"
  ) {
    throw new Error("Invalid Semgrep skipped-path record");
  }
  return {
    path: relativeReportPath(root, skipped.path) || "[outside-worktree]",
    reason: safeLabel(skipped.reason, "unspecified"),
    rule: skipped.rule_id === undefined ? undefined : safeLabel(skipped.rule_id),
  };
}

function validateReport(report, targets, root) {
  if (
    !report ||
    typeof report !== "object" ||
    Array.isArray(report) ||
    !Array.isArray(report.results) ||
    !Array.isArray(report.errors) ||
    !report.paths ||
    typeof report.paths !== "object" ||
    Array.isArray(report.paths) ||
    !Array.isArray(report.paths.scanned) ||
    (report.paths.skipped !== undefined && !Array.isArray(report.paths.skipped))
  ) {
    throw new Error("Invalid Semgrep JSON schema");
  }

  const expected = new Set(targets);
  const scanned = [];
  const invalidScanned = [];
  for (const value of report.paths.scanned) {
    const relative = relativeReportPath(root, value);
    if (relative === null) invalidScanned.push("[outside-worktree-or-invalid-path]");
    else scanned.push(relative);
  }
  const actual = new Set(scanned);
  const missing = [...expected].filter((file) => !actual.has(file)).sort();
  const unexpected = [...actual].filter((file) => !expected.has(file)).sort();
  unexpected.push(...invalidScanned);
  const skipped = (report.paths.skipped || []).map((item) => skippedInfo(root, item));
  const errors = report.errors.map((item) => scannerErrorInfo(root, item));
  const coverage = {
    expectedSourceFiles: expected.size,
    actualScannedSourceFiles: report.paths.scanned.length,
    uniqueScannedSourceFiles: actual.size,
    missingSourceFiles: missing,
    unexpectedScannedPaths: unexpected,
    skippedFiles: skipped,
  };
  const fatalErrors = errors.filter((item) => item.fatal);
  const warnings = errors.filter((item) => !item.fatal);
  return { coverage, fatalErrors, warnings };
}

function emitValidation(result) {
  if (result.warnings.length) {
    for (const warning of result.warnings)
      console.log(
        JSON.stringify({ scanner: "semgrep", diagnostic: "non-blocking-warning", ...warning }),
      );
  }
  console.log(JSON.stringify({ scanner: "semgrep", diagnostic: "coverage", ...result.coverage }));
  if (result.fatalErrors.length) {
    console.error(
      JSON.stringify({
        scanner: "semgrep",
        failure: "parsing-or-scanner-errors",
        errors: result.fatalErrors,
      }),
    );
    throw new Error("Semgrep reported scan-affecting errors");
  }
  if (
    result.coverage.missingSourceFiles.length ||
    result.coverage.unexpectedScannedPaths.length ||
    result.coverage.skippedFiles.length ||
    result.coverage.uniqueScannedSourceFiles !== result.coverage.actualScannedSourceFiles
  ) {
    throw new Error("Semgrep source coverage mismatch");
  }
}

function scannerArgs(config, targets) {
  return [
    "scan",
    "--config",
    config,
    "--json",
    "--strict",
    "--error",
    "--metrics=off",
    "--disable-version-check",
    "--disable-nosem",
    "--no-git-ignore",
    "--verbose",
    ...targets.map((file) => "./" + file),
  ];
}

function main() {
  const fixture = process.argv[2] === "--fixture";
  const root = fixture ? path.resolve(process.argv[3]) : process.cwd();
  let listed;
  if (fixture) {
    listed = [];
    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else listed.push(path.relative(root, full));
      }
    }
    walk(root);
  } else {
    const git = spawnSync(
      "git",
      [
        "-c",
        `safe.directory=${root.replaceAll("\\", "/")}`,
        "ls-files",
        "--cached",
        "--others",
        "--exclude-standard",
        "-z",
      ],
      {
        cwd: root,
        encoding: "utf8",
      },
    );
    if (git.error)
      throw new Error(
        git.error.code === "ENOENT" ? "Git executable not found" : "Git source enumeration failed",
      );
    if (git.status !== 0) throw new Error("Git source enumeration failed");
    listed = git.stdout.split("\0").filter(Boolean);
  }
  const targets = discoverTargets(root, listed);
  const configIndex = process.argv.indexOf("--config-fixture");
  const config =
    fixture && configIndex >= 0
      ? path.resolve(process.argv[configIndex + 1])
      : path.resolve("security/semgrep/security.yml");
  const result = spawnSync(process.env.SEMGREP_BIN || "semgrep", scannerArgs(config, targets), {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    timeout: 180000,
    env: {
      ...process.env,
      SEMGREP_SEND_METRICS: "off",
      SEMGREP_ENABLE_VERSION_CHECK: "0",
    },
  });
  if (result.error)
    throw new Error(
      result.error.code === "ENOENT"
        ? "Semgrep executable not found"
        : result.error.code === "ETIMEDOUT"
          ? "Semgrep execution timed out"
          : "Semgrep execution failed",
    );
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    throw new Error("Invalid Semgrep JSON output");
  }
  const validation = validateReport(report, targets, root);
  emitValidation(validation);
  if (![0, 1].includes(result.status))
    throw new Error(`Semgrep exited with unexpected status ${result.status}`);
  for (const finding of report.results) {
    console.log(
      JSON.stringify({
        scanner: "semgrep",
        rule: finding.check_id,
        file: finding.path,
        line: finding.start?.line,
        severity: finding.extra?.severity,
      }),
    );
  }
  if ((result.status === 1) !== report.results.length > 0)
    throw new Error("Inconsistent Semgrep status");
  console.log(`Semgrep: ${report.results.length} blocking findings.`);
  return report.results.length ? 1 : 0;
}

if (require.main === module) {
  try {
    process.exitCode = main();
  } catch (error) {
    const known = new Set([
      "Unsafe source path",
      "No intended frontend source files",
      "Git executable not found",
      "Git source enumeration failed",
      "Semgrep executable not found",
      "Semgrep execution timed out",
      "Semgrep execution failed",
      "Invalid Semgrep JSON output",
      "Invalid Semgrep JSON schema",
      "Invalid Semgrep skipped-path record",
      "Semgrep reported scan-affecting errors",
      "Semgrep source coverage mismatch",
    ]);
    const message = known.has(error?.message)
      ? error.message
      : error?.message?.startsWith("Semgrep exited with unexpected status ")
        ? error.message
        : "Semgrep report validation failed";
    console.error(`FAILED: ${message}; no clean result inferred.`);
    process.exitCode = 2;
  }
}
module.exports = { discoverTargets, validateReport, scannerArgs };
