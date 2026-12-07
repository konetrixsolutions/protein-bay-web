'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function discoverTargets(root, listedFiles) {
  const targets = [];
  const base = path.resolve(root);
  for (const file of [...new Set(listedFiles)]) {
    const normalized = file.replaceAll('\\', '/');
    if (!/\.[cm]?[jt]sx?$/.test(normalized)) continue;
    if (/^(?:\.next|node_modules|dist|out|build|coverage|security)\//.test(normalized)) continue;
    const absolute = path.resolve(base, file);
    if (!absolute.startsWith(base + path.sep) || !fs.lstatSync(absolute).isFile() || fs.lstatSync(absolute).isSymbolicLink()) {
      throw new Error('Unsafe source path');
    }
    targets.push(normalized);
  }
  if (!targets.length) throw new Error('No intended frontend source files');
  return targets.sort();
}

function main() {
  const fixture = process.argv[2] === '--fixture';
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
    const git = spawnSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
      cwd: root,
      encoding: 'utf8',
    });
    if (git.error || git.status !== 0) throw new Error('Source enumeration failed');
    listed = git.stdout.split('\0').filter(Boolean);
  }
  const targets = discoverTargets(root, listed);
  const configIndex = process.argv.indexOf('--config-fixture');
  const config = fixture && configIndex >= 0
    ? path.resolve(process.argv[configIndex + 1])
    : path.resolve('security/semgrep/security.yml');
  const result = spawnSync(process.env.SEMGREP_BIN || 'semgrep', [
    'scan',
    '--config', config,
    '--json',
    '--strict',
    '--error',
    '--metrics=off',
    '--disable-version-check',
    '--disable-nosem',
    '--no-git-ignore',
    ...targets.map(file => './' + file),
  ], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 180000,
    env: {
      ...process.env,
      SEMGREP_SEND_METRICS: 'off',
      SEMGREP_ENABLE_VERSION_CHECK: '0',
    },
  });
  if (result.error || ![0, 1].includes(result.status)) throw new Error('Scanner failed');
  const report = JSON.parse(result.stdout);
  if (!Array.isArray(report.results) || !Array.isArray(report.errors) || report.errors.length || !Array.isArray(report.paths?.scanned) || !report.paths.scanned.length) {
    throw new Error('Invalid Semgrep output');
  }
  const scanned = new Set(report.paths.scanned.map(file =>
    path.relative(root, path.resolve(root, file)).replaceAll('\\', '/')
  ));
  if (targets.some(file => !scanned.has(file))) throw new Error('Incomplete source coverage');
  for (const finding of report.results) {
    console.log(JSON.stringify({
      scanner: 'semgrep',
      rule: finding.check_id,
      file: finding.path,
      line: finding.start?.line,
      severity: finding.extra?.severity,
    }));
  }
  if ((result.status === 1) !== (report.results.length > 0)) throw new Error('Inconsistent Semgrep status');
  console.log(`Semgrep coverage: ${targets.length} frontend source files evaluated.`);
  console.log(`Semgrep: ${report.results.length} blocking findings.`);
  return report.results.length ? 1 : 0;
}

if (require.main === module) {
  try { process.exitCode = main(); }
  catch { console.error('FAILED: Semgrep execution, rules, source inventory or coverage; no clean result inferred.'); process.exitCode = 2; }
}
module.exports = { discoverTargets };
