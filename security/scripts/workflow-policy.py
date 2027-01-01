"""Explicit frontend workflow prohibitions complement actionlint and zizmor."""
import json
import re
import sys
from pathlib import Path
from ruamel.yaml import YAML

GATE_NAME = "protein-bay-web-validation-gate"
MANDATORY_JOBS = {
    "secret_scan",
    "dependency_scan",
    "sast",
    "workflow_audit",
    "lint",
    "typecheck",
    "build",
    "tests",
}


def evaluate(text, foundation=False):
    data = YAML(typ="safe").load(text)
    if not isinstance(data, dict) or not isinstance(data.get("jobs"), dict):
        raise ValueError("Invalid workflow structure")
    errors = []
    events = data.get("on", {})
    event_names = set(events) if isinstance(events, (dict, list)) else {events}
    if event_names & {"pull_request_target", "workflow_run"}:
        errors.append("Privileged/untrusted workflow trigger prohibited")
    if re.search(r"\$\{\{\s*secrets(?:\.|\[)", text):
        errors.append("Secret credentials prohibited in frontend workflow")

    def permissions(value):
        if value == "write-all" or (
            isinstance(value, dict) and any(v == "write" for v in value.values())
        ):
            errors.append("Write permissions prohibited")

    permissions(data.get("permissions"))
    for job in data["jobs"].values():
        if not isinstance(job, dict):
            raise ValueError("Invalid job")
        permissions(job.get("permissions"))
        if "${{" in str(job.get("name", "")):
            errors.append("Dynamic job/check names require separate review")
        if job.get("uses"):
            errors.append("Reusable jobs require a separately reviewed trust policy")
        if job.get("continue-on-error"):
            errors.append("Job failure suppression prohibited")
        for step in job.get("steps", []):
            if step.get("continue-on-error"):
                errors.append("Step failure suppression prohibited")
            use = step.get("uses")
            if use:
                if not isinstance(use, str) or not re.fullmatch(
                    r"[\w.-]+/[\w./-]+@[0-9a-f]{40}", use
                ):
                    errors.append("Actions require full immutable commit SHA")
                if use.startswith("actions/checkout@"):
                    options = step.get("with", {})
                    if options.get("persist-credentials") is not False:
                        errors.append("Checkout credential persistence prohibited")
                    if "ref" in options:
                        errors.append("Custom checkout refs prohibited")
                if "download-artifact" in use:
                    errors.append("Executable upstream artifact trust prohibited")
            script = step.get("run", "")
            if re.search(r"\$\{\{\s*(?:github\.event\.|inputs\.)", script):
                errors.append("Untrusted expression interpolation in run scripts prohibited")
    if foundation:
        pins = json.loads(
            Path(__file__).parents[1].joinpath("tools.json").read_text(encoding="utf-8")
        )
        if data.get("name") != "ProteinBay Frontend Security and Quality":
            errors.append("Unexpected frontend workflow name")
        if data.get("permissions") != {"contents": "read"}:
            errors.append("Unexpected workflow permissions")
        pr = events.get("pull_request", {}) if isinstance(events, dict) else {}
        if set(pr.get("branches", [])) != {"develop", "main"}:
            errors.append("PR targets incomplete")
        if set(pr) != {"branches", "types"}:
            errors.append("Unexpected PR filters")
        if set(data["jobs"]) != MANDATORY_JOBS | {"pr_validation_gate"}:
            errors.append("Unexpected frontend mandatory job contract")
        gate = data["jobs"].get("pr_validation_gate", {})
        if set(gate.get("needs", [])) != MANDATORY_JOBS:
            errors.append("Gate dependencies incomplete")
        if gate.get("if") != "${{ always() }}" or gate.get("permissions") != {}:
            errors.append("Gate condition or permissions invalid")
        if gate.get("name") != GATE_NAME:
            errors.append("Unexpected frontend validation gate name")
        for job_id in MANDATORY_JOBS:
            job = data["jobs"].get(job_id, {})
            if "if" in job or any("if" in step for step in job.get("steps", [])):
                errors.append("Mandatory jobs cannot be conditionally skipped: " + job_id)
            if job.get("runs-on") != "ubuntu-24.04":
                errors.append("Unexpected frontend runner: " + job_id)
    return errors


def main():
    foundation = "--foundation" in sys.argv
    files = [Path(arg) for arg in sys.argv[1:] if arg != "--foundation"]
    if not files:
        raise ValueError("No workflows supplied")
    failures = []
    for file in files:
        for message in evaluate(file.read_text(encoding="utf-8"), foundation):
            failures.append({"file": str(file), "policy": message})
    print(json.dumps({"workflow_policy_findings": failures}))
    return 1 if failures else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (ValueError, OSError, TypeError, KeyError) as error:
        print("FAILED: workflow policy could not parse/evaluate input", file=sys.stderr)
        sys.exit(2)
