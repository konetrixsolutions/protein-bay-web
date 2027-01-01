'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const severities = ['info', 'low', 'moderate', 'high', 'critical'];

function safePackageName(name) {
  return typeof name === 'string' && /^(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]{1,214}$/.test(name)
    ? name
    : '[invalid-package-name]';
}

function evaluate(report, exitCode, expectedDependencies) {
  if (![0, 1].includes(exitCode) || !report || typeof report !== 'object' || Object.hasOwn(report, 'error') || report.auditReportVersion !== 2) {
    throw new Error('Audit execution or response failed');
  }
  const counts = report.metadata?.vulnerabilities;
  if (!counts || typeof report.vulnerabilities !== 'object' || !report.vulnerabilities || Array.isArray(report.vulnerabilities)) throw new Error('Invalid audit schema');
  if (Object.keys(counts).some(key => ![...severities, 'total'].includes(key))) throw new Error('Unknown severity counter');
  const dependencies = report.metadata?.dependencies;
  if (!dependencies || !Number.isSafeInteger(dependencies.total) || dependencies.total < 1 || (expectedDependencies !== undefined && dependencies.total !== expectedDependencies)) throw new Error('Audit scope mismatch');
  for (const level of [...severities, 'total']) {
    if (!Number.isSafeInteger(counts[level]) || counts[level] < 0) throw new Error('Invalid severity counts');
  }
  const actual = Object.fromEntries(severities.map(level => [level, 0]));
  for (const [name, vulnerability] of Object.entries(report.vulnerabilities)) {
    if (!name || !vulnerability || !severities.includes(vulnerability.severity) || !Array.isArray(vulnerability.via) || !vulnerability.via.length) throw new Error('Invalid vulnerability record');
    for (const advisory of vulnerability.via) {
      if (typeof advisory === 'string') {
        const dependency = report.vulnerabilities[advisory];
        if (!dependency || !severities.includes(dependency.severity)) {
          throw new Error(`Unresolved transitive vulnerability reference: ${safePackageName(name)} -> ${safePackageName(advisory)}`);
        }
        // npm serializes metavulnerability `via` entries as dependency names.
        // The referenced dependency's aggregate severity is not an advisory
        // severity for this package and must not be compared with this record.
        continue;
      }
      if (!advisory || typeof advisory !== 'object' || Array.isArray(advisory) || !severities.includes(advisory.severity) || typeof advisory.title !== 'string' || typeof advisory.url !== 'string') {
        throw new Error(`Invalid advisory for ${safePackageName(name)}`);
      }
      if (severities.indexOf(advisory.severity) > severities.indexOf(vulnerability.severity)) {
        throw new Error(`Aggregate severity mismatch for ${safePackageName(name)}: aggregate ${vulnerability.severity}, advisory ${advisory.severity}`);
      }
    }
    actual[vulnerability.severity]++;
  }
  if (severities.some(level => actual[level] !== counts[level]) || severities.reduce((sum, level) => sum + counts[level], 0) !== counts.total) throw new Error('Inconsistent audit counts');
  const block = counts.high > 0 || counts.critical > 0;
  // --audit-level=high must agree with the independently validated payload.
  if ((exitCode === 1) !== block) throw new Error('Audit exit status contradicts response');
  return { block, counts };
}

function prepareAudit(projectDir = process.cwd(), inherited = process.env) {
  const pkg = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(projectDir, 'package-lock.json'), 'utf8'));
  if (pkg.workspaces !== undefined || lock.packages?.['']?.workspaces !== undefined) throw new Error('Workspaces require a separately reviewed audit scope');
  if (lock.lockfileVersion !== 3 || !lock.packages || !lock.packages[''] || Object.keys(lock.packages).length < 2) throw new Error('Missing/unsupported/incomplete dependency lock');
  const declarations = ['dependencies', 'devDependencies', 'optionalDependencies'];
  function normalized(value) {
    if (value === undefined) return '{}';
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.values(value).some(v => typeof v !== 'string')) throw new Error('Invalid manifest declarations');
    return JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))));
  }
  for (const kind of declarations) if (normalized(pkg[kind]) !== normalized(lock.packages[''][kind])) throw new Error('Manifest and lock declarations differ');
  function resolveDependency(from, name) {
    if (!/^(?:@[\w.-]+\/)?[\w.-]+$/.test(name)) throw new Error('Invalid dependency name');
    let parent = from;
    while (true) {
      const key = (parent ? parent + '/' : '') + 'node_modules/' + name;
      if (Object.hasOwn(lock.packages, key)) return;
      if (!parent) throw new Error('Dependency missing from lock');
      const next = path.posix.dirname(parent);
      parent = next === '.' ? '' : next;
    }
  }
  for (const [key, value] of Object.entries(lock.packages)) {
    if (key) {
      if (!key.startsWith('node_modules/') || key.split('/').some(part => ['..', '.'].includes(part)) || value.link || typeof value.version !== 'string' || typeof value.integrity !== 'string' || !/^sha(?:256|384|512)-[A-Za-z0-9+/=]+$/.test(value.integrity)) throw new Error('Unsupported linked or incomplete lock entry');
      const resolved = new URL(value.resolved);
      if (resolved.protocol !== 'https:' || resolved.hostname !== 'registry.npmjs.org' || resolved.username || resolved.password || resolved.search || resolved.hash) throw new Error('Only complete public npm-registry locks are approved');
    }
    for (const kind of ['dependencies', 'optionalDependencies']) for (const name of Object.keys(value[kind] || {})) resolveDependency(key, name);
    if (!key) for (const kind of ['devDependencies', 'optionalDependencies']) for (const name of Object.keys(value[kind] || {})) resolveDependency('', name);
  }
  const nodeDir = path.dirname(process.execPath);
  const npmCli = process.platform === 'win32' ? path.join(nodeDir, 'node_modules/npm/bin/npm-cli.js') : path.resolve(nodeDir, '../lib/node_modules/npm/bin/npm-cli.js');
  if (!fs.existsSync(npmCli)) throw new Error('Cannot locate pinned distribution npm CLI');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'protein-bay-isolated-audit-'));
  const cwd = path.join(root, 'project');
  fs.mkdirSync(cwd);
  const manifest = { name: pkg.name, version: pkg.version };
  for (const kind of declarations) if (pkg[kind]) manifest[kind] = pkg[kind];
  fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify(manifest));
  fs.copyFileSync(path.join(projectDir, 'package-lock.json'), path.join(cwd, 'package-lock.json'));
  const userConfig = path.join(root, 'user.npmrc');
  const globalConfig = path.join(root, 'global.npmrc');
  fs.writeFileSync(userConfig, ''); fs.writeFileSync(globalConfig, '');
  // Do not forward npm configuration, proxy/auth/TLS overrides, preload code or user config.
  const env = {};
  for (const key of Object.keys(inherited)) if (/^(?:PATH|SystemRoot|WINDIR|COMSPEC|PATHEXT)$/i.test(key)) env[key] = inherited[key];
  Object.assign(env, { HOME: root, USERPROFILE: root, TMP: root, TEMP: root, TMPDIR: root, CI: 'true', NO_COLOR: '1', NPM_CONFIG_CACHE: path.join(root, 'cache'), NPM_CONFIG_USERCONFIG: userConfig, NPM_CONFIG_GLOBALCONFIG: globalConfig, NPM_CONFIG_UPDATE_NOTIFIER: 'false' });
  const args = ['audit', '--json', '--audit-level=high', '--include=prod', '--include=dev', '--include=optional', '--audit=true', '--workspaces=false', '--package-lock-only', '--ignore-scripts', '--strict-ssl=true', '--registry=https://registry.npmjs.org'];
  return { npmCli, args, env, cwd, root, expectedDependencies: Object.keys(lock.packages).length - 1 };
}

function print(report, result) {
  console.log('Dependency policy counts: ' + JSON.stringify(result.counts));
  for (const [name, item] of Object.entries(report.vulnerabilities)) {
    console.log(JSON.stringify({ package: name, severity: item.severity, range: item.range, advisories: item.via.filter(v => typeof v === 'object').map(v => ({ title: v.title, url: v.url })) }));
  }
  console.log(result.block ? 'FAILED: High/Critical dependency vulnerabilities.' : 'PASS: no High/Critical vulnerabilities; all lower-severity findings remain reported.');
}

function main() {
  let report, status, expectedDependencies;
  let plan;
  if (process.argv[2] === '--fixture') {
    try {
      report = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
      status = Number(process.argv[4]);
    } catch {
      throw new Error('Invalid fixture JSON');
    }
  } else {
    plan = prepareAudit();
    try {
      expectedDependencies = plan.expectedDependencies;
      const version = spawnSync(process.execPath, [plan.npmCli, '--version'], { cwd: plan.cwd, env: plan.env, encoding: 'utf8' });
      if (version.error) throw new Error(version.error.code === 'ENOENT' ? 'npm executable not found' : 'npm version probe failed');
      if (version.status !== 0) throw new Error('npm version probe failed');
      if (version.stdout.trim() !== require('../tools.json').npm) throw new Error('Unsupported npm version');
      const run = spawnSync(process.execPath, [plan.npmCli, ...plan.args], {
        encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 180000,
        cwd: plan.cwd, env: plan.env,
      });
      if (run.error) throw new Error(run.error.code === 'ENOENT' ? 'npm executable not found' : run.error.code === 'ETIMEDOUT' ? 'npm audit timed out' : 'npm audit execution failed');
      if (run.signal) throw new Error('npm audit terminated unexpectedly');
      status = run.status;
      try { report = JSON.parse(run.stdout); }
      catch { throw new Error(run.status === 1 && !run.stdout ? 'npm registry request failed or returned no audit JSON' : 'Invalid npm audit JSON'); }
      if (report && typeof report === 'object' && Object.hasOwn(report, 'error')) {
        throw new Error('npm registry audit request failed');
      }
    } finally {
      fs.rmSync(plan.root, { recursive: true, force: true });
    }
  }
  const result = evaluate(report, status, expectedDependencies);
  print(report, result);
  process.exitCode = result.block ? 1 : 0;
}

if (require.main === module) {
  try { main(); } catch (error) {
    const known = new Set([
      'npm executable not found', 'npm version probe failed', 'Unsupported npm version',
      'npm audit timed out', 'npm audit execution failed', 'npm audit terminated unexpectedly',
      'npm registry request failed or returned no audit JSON', 'npm registry audit request failed', 'Invalid npm audit JSON',
      'Audit execution or response failed', 'Invalid audit schema', 'Audit scope mismatch',
      'Unknown severity counter', 'Invalid severity counts', 'Invalid vulnerability record',
      'Invalid advisory', 'Inconsistent audit counts',
      'Audit exit status contradicts response', 'Invalid fixture JSON',
    ]);
    const detailed = /^(?:Aggregate severity mismatch for (?:\[[^\]]+\]|(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]{1,214}): aggregate (?:info|low|moderate|high|critical), advisory (?:info|low|moderate|high|critical)|Unresolved transitive vulnerability reference: (?:\[[^\]]+\]|(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]{1,214}) -> (?:\[[^\]]+\]|(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]{1,214})|Invalid advisory for (?:\[[^\]]+\]|(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]{1,214}))$/.test(error?.message || '');
    const message = known.has(error?.message) || detailed ? error.message : 'Lockfile validation or audit response validation failed';
    console.error(`FAILED: ${message}; no clean result inferred.`);
    process.exitCode = 2;
  }
}
module.exports = { evaluate, prepareAudit };
