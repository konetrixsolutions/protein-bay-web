"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const pins = require("../tools.json");
const root = path.resolve(
  process.env.SECURITY_TOOLS_DIR || path.join(os.tmpdir(), "protein-bay-security-tools"),
);
const uv = path.join(root, "bin", process.platform === "win32" ? "uv.exe" : "uv");
const env = {
  ...process.env,
  UV_CACHE_DIR: path.join(root, "uv-cache"),
  UV_PYTHON_INSTALL_DIR: path.join(root, "python"),
  UV_PYTHON_BIN_DIR: path.join(root, "python-bin"),
  UV_NO_CONFIG: "1",
};
function run(args) {
  const result = spawnSync(uv, args, { env, encoding: "utf8", timeout: 300000 });
  if (result.error || result.status !== 0)
    throw new Error("Pinned Python/Semgrep installation failed");
}
try {
  run(["python", "install", "--no-bin", "--no-registry", pins.python]);
  const find = spawnSync(uv, ["python", "find", "--managed-python", pins.python], {
    env,
    encoding: "utf8",
  });
  if (find.error || find.status !== 0) throw new Error("Managed Python unavailable");
  const venv = path.join(root, "semgrep-venv");
  run(["venv", "--allow-existing", "--python", find.stdout.trim(), venv]);
  const python = path.join(
    venv,
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
  );
  run([
    "pip",
    "sync",
    "--python",
    python,
    "--require-hashes",
    "--only-binary",
    ":all:",
    path.resolve(__dirname, "../semgrep-requirements.txt"),
  ]);
  const semgrep = path.join(
    venv,
    process.platform === "win32" ? "Scripts/semgrep.exe" : "bin/semgrep",
  );
  const version = spawnSync(semgrep, ["--version"], {
    env: { ...env, SEMGREP_SEND_METRICS: "off", SEMGREP_ENABLE_VERSION_CHECK: "0" },
    encoding: "utf8",
  });
  if (version.error || version.status !== 0 || version.stdout.trim() !== pins.semgrep)
    throw new Error("Semgrep version mismatch");
  if (process.env.GITHUB_ENV)
    fs.appendFileSync(
      process.env.GITHUB_ENV,
      `SECURITY_PYTHON=${python}${os.EOL}SEMGREP_BIN=${semgrep}${os.EOL}`,
    );
  console.log(
    `Verified Semgrep ${pins.semgrep}; hash-locked wheels; managed Python ${pins.python}`,
  );
  console.log(`SECURITY_PYTHON=${python}`);
  console.log(`SEMGREP_BIN=${semgrep}`);
} catch {
  console.error(
    "FAILED: security-tool environment could not be prepared; application packages were not changed.",
  );
  process.exitCode = 2;
}
