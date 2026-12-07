# ProteinBay frontend security foundation

This directory contains standalone security infrastructure for Pull Request validation. It does not modify application dependencies or application source.

## Workflow

The workflow in [`.github/workflows/pr-validation.yml`](../.github/workflows/pr-validation.yml) runs on PRs targeting `develop` and `main`, plus manual dispatch.

Mandatory independent jobs:

- Gitleaks secret scan
- Dependency vulnerability scan
- Semgrep SAST
- Workflow security audit
- ESLint
- TypeScript
- Next.js production build
- Existing automated tests

The `protein-bay-web-validation-gate` requires explicit success from all eight jobs.

## Standalone tools

Tool versions and provenance are recorded in `tools.json`. Gitleaks, uv, Actionlint, and Zizmor binaries are downloaded in GitHub Actions and verified by SHA256. Semgrep and Python dependencies are installed into a temporary standalone environment using hash-pinned requirements.

Application dependencies are handled separately by `npm ci` only in quality/build jobs.

## Local security-infrastructure commands

These commands validate security infrastructure; they do not run application lint, build, or application tests:

```sh
node security/scripts/install-tools.cjs gitleaks actionlint zizmor uv
node security/scripts/install-semgrep.cjs
node security/scripts/integrity.cjs
node --test security/tests/gate.test.cjs security/tests/audit-policy.test.cjs security/tests/secret-scan.test.cjs security/tests/sast.test.cjs security/tests/workflow.test.cjs security/tests/integrity.test.cjs
node security/scripts/secret-scan.cjs
node security/scripts/audit-policy.cjs
node security/scripts/sast.cjs
node security/scripts/workflow-audit.cjs
```

The real repository scans are intended to run in GitHub Actions on a PR. The local fixture tests use synthetic temporary data and must not be substituted for the real scans.
