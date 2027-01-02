"use strict";
const required = [
  "secret_scan",
  "dependency_scan",
  "sast",
  "workflow_audit",
  "lint",
  "typecheck",
  "build",
  "tests",
];

try {
  const results = JSON.parse(process.env.PROTEINBAY_VALIDATION_NEEDS || "");
  if (!results || typeof results !== "object" || Array.isArray(results)) {
    throw new Error("payload is not an object");
  }
  const ids = Object.keys(results).sort();
  if (JSON.stringify(ids) !== JSON.stringify([...required].sort())) {
    throw new Error("unexpected job keys: " + JSON.stringify(ids));
  }
  for (const id of required) {
    if (
      !results[id] ||
      typeof results[id] !== "object" ||
      Array.isArray(results[id]) ||
      results[id].result !== "success"
    ) {
      throw new Error("unsuccessful result: " + id);
    }
  }
  console.log("ProteinBay frontend validation gate: all mandatory jobs succeeded.");
} catch (error) {
  console.error(
    "ProteinBay frontend validation gate FAILED: " + (error.message || "invalid dependency result"),
  );
  process.exitCode = 1;
}
