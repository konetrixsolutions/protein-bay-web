# ProteinBay frontend security check policy

## Blocking matrix

| Check           | Blocking policy                                                                                 | Nonblocking / visibility                                                             |
| --------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Gitleaks        | Any detected secret candidate or scanner/error/output failure                                   | No allowlist, baseline, or historical exception                                      |
| npm audit       | High or Critical; execution, registry, JSON, graph, manifest, or lock inconsistency             | Moderate, Low, and Informational findings remain visible                             |
| Semgrep CE      | Every finding from the approved local blocking rules; parser, engine, coverage or result errors | Existing or legitimate framework patterns may require narrowly reviewed rule changes |
| actionlint      | Any workflow validation error or scanner failure                                                | Diagnostics are displayed                                                            |
| zizmor          | High severity or explicit workflow security policy violation                                    | Medium/Low do not block solely by severity                                           |
| Workflow policy | Any trigger, permission, action pin, skip, gate or command contract violation                   | No ignore comments or failure suppression                                            |
| Final gate      | Anything other than success from every mandatory job                                            | Missing, cancelled, skipped or neutral results fail                                  |

No security finding is automatically suppressed. Changes to security rules, scripts, workflow contracts or tool pins require independent review.

## Semgrep scope and limitations

The frontend Semgrep configuration is intentionally limited to JavaScript and TypeScript application source. It covers:

- Literal credentials and exposed secret environment variables.
- XSS sinks such as `dangerouslySetInnerHTML` and HTML DOM sinks.
- Unsafe dynamic navigation and `javascript:` URLs.
- Authentication credential use in browser storage.
- Sensitive logging.
- Dynamic code execution.
- Weak cryptography.
- Disabled TLS validation.

These rules do not prove authorization correctness, end-to-end session integrity, backend API security, CSP correctness, or absence of all XSS paths. Potential framework usage must be reviewed for data-flow context.

## Frontend Gitleaks scope

Gitleaks scans available Git history and a separately enumerated proposed tracked/nonignored tree. No baseline or allowlist is maintained. Reports are redacted and raw matched values are not printed or uploaded.

## Dependency audit

The frontend npm audit wrapper validates the manifest and lockfile, complete lock graph, audit payload, and dependency totals. It includes production, development, and optional dependencies. It does not execute `npm audit fix`, application scripts, or repository `.npmrc` inheritance.

## Workflow trust boundary

The repository-local integrity and workflow policy files detect accidental or routine weakening but cannot independently prevent a PR author from modifying both the control and its inventory. Changes to `/.github/**`, `/.gitleaks.toml`, and `/security/**` require independent trusted review and branch protection.
