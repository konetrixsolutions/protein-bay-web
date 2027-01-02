import assert from "node:assert/strict";
import test from "node:test";
import {
  CANCELLATION_WINDOW_MS,
  getCancellationCutoff,
  isCancellationWindowOpen,
} from "./cancellationEligibility.ts";

test("cancellation eligibility closes exactly at the six-hour cutoff", () => {
  const createdAt = "2027-01-01T00:00:00.000Z";
  const cutoff = getCancellationCutoff(createdAt);
  assert.equal(cutoff, Date.parse(createdAt) + CANCELLATION_WINDOW_MS);
  assert.equal(isCancellationWindowOpen(createdAt, cutoff! - 1), true);
  assert.equal(isCancellationWindowOpen(createdAt, cutoff!), false);
});

test("invalid or missing order timestamps are never eligible", () => {
  assert.equal(isCancellationWindowOpen(), false);
  assert.equal(isCancellationWindowOpen("not-a-date", Date.now()), false);
});
