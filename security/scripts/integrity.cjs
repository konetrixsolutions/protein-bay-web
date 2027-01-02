"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function verify(root, contract) {
  if (contract.version !== 1 || !contract.files || !Object.keys(contract.files).length) {
    throw new Error("Invalid reviewed inventory");
  }
  const expected = new Set([
    ".github/workflows/pr-validation.yml",
    ".gitleaks.toml",
    "security/tools.json",
    "security/semgrep-requirements.in",
    "security/semgrep-requirements.txt",
    "security/semgrep/security.yml",
  ]);
  function collect(dir) {
    if (!fs.existsSync(path.join(root, dir))) return;
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = dir + "/" + entry.name;
      if (entry.isDirectory()) collect(file);
      else if (/\.(cjs|py)$/.test(entry.name)) expected.add(file);
    }
  }
  collect("security/scripts");
  collect("security/tests");
  const failures = [...expected].filter((file) => !Object.hasOwn(contract.files, file));
  for (const [file, digest] of Object.entries(contract.files)) {
    const full = path.resolve(root, file);
    if (!full.startsWith(path.resolve(root) + path.sep) || !/^[a-f0-9]{64}$/.test(digest?.sha256)) {
      throw new Error("Invalid inventory entry");
    }
    if (
      !fs.existsSync(full) ||
      !fs.lstatSync(full).isFile() ||
      fs.lstatSync(full).isSymbolicLink()
    ) {
      failures.push(file);
      continue;
    }
    const text = fs.readFileSync(full, "utf8").replaceAll("\r\n", "\n");
    if (crypto.createHash("sha256").update(text).digest("hex") !== digest.sha256)
      failures.push(file);
  }
  return [...new Set(failures)];
}

if (require.main === module) {
  try {
    const contract = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, "../foundation-integrity.json"), "utf8"),
    );
    const failures = verify(process.cwd(), contract);
    if (failures.length) {
      console.error(
        "FAILED: reviewed frontend security inventory changed: " + JSON.stringify(failures),
      );
      process.exitCode = 1;
    } else {
      console.log(
        "Reviewed frontend security inventory verified. The PR-editable inventory is not an independent trust anchor.",
      );
    }
  } catch {
    console.error("FAILED: frontend security inventory invalid or unavailable.");
    process.exitCode = 2;
  }
}
module.exports = { verify };
