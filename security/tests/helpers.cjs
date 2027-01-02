"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
function temp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "protein-bay-security-test-"));
}
function node(script, args = [], env = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    env: { ...process.env, ...env },
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    timeout: 180000,
  });
  if (result.error) throw result.error;
  return result;
}
module.exports = { temp, node };
