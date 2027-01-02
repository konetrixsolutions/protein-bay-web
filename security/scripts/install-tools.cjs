"use strict";
// Only standalone security tools are installed; application dependencies are untouched.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const pins = require("../tools.json");

async function main() {
  if (process.arch !== "x64" || !["linux", "win32"].includes(process.platform)) {
    throw new Error("Only Linux x64 and Windows x64 have reviewed integrity pins");
  }
  const names = process.argv.slice(2);
  if (!names.length || names.some((name) => !Object.hasOwn(pins.binaries, name))) {
    throw new Error("Specify reviewed tool names from security/tools.json");
  }
  const root = path.resolve(
    process.env.SECURITY_TOOLS_DIR || path.join(os.tmpdir(), "protein-bay-security-tools"),
  );
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin, { recursive: true });
  for (const name of names) {
    const tool = pins.binaries[name];
    const asset = tool[process.platform];
    const url = `https://github.com/${tool.repository}/releases/download/${tool.tag}/${asset.asset}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`Download failed for ${name}: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (crypto.createHash("sha256").update(bytes).digest("hex") !== asset.sha256) {
      throw new Error(`Official asset checksum mismatch: ${name}`);
    }
    const destination = fs.mkdtempSync(path.join(root, `${name}-`));
    const archive = path.join(destination, asset.asset);
    fs.writeFileSync(archive, bytes);
    const extract = spawnSync("tar", ["-xf", archive, "-C", destination], { encoding: "utf8" });
    if (extract.error || extract.status !== 0)
      throw new Error(`Archive extraction failed: ${name}`);
    const executable = path.join(bin, name + (process.platform === "win32" ? ".exe" : ""));
    fs.copyFileSync(path.join(destination, asset.executable), executable);
    fs.chmodSync(executable, 0o755);
    console.log(`Verified ${name} ${tool.version} SHA256 ${asset.sha256}`);
  }
  if (process.env.GITHUB_PATH) fs.appendFileSync(process.env.GITHUB_PATH, bin + os.EOL);
  console.log(`Security tools: ${bin}`);
}

main().catch(() => {
  console.error("Security tool installation failed; do not bypass integrity verification.");
  process.exitCode = 2;
});
