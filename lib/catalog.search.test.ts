import test from "node:test";
import assert from "node:assert/strict";
import { matchesSearchText } from "./catalog.ts";

const equivalentCases = [
  ["Dark Chocolate Cookies - Sea Salt", "cookie", "cookies"],
  ["Idli and Dosa Batter - Classic", "batter", "batters"],
  ["Ragi Protein Mix - Classic", "mix", "mixes"],
  ["Protein Laddus - Classic", "laddu", "laddus"],
] as const;

for (const [product, singular, plural] of equivalentCases) {
  test(`${singular} and ${plural} match the same product`, () => {
    assert.equal(matchesSearchText([product], singular), true);
    assert.equal(matchesSearchText([product], plural), true);
  });
}

test("matching remains case and whitespace insensitive", () => {
  assert.equal(matchesSearchText(["Dark Chocolate Cookies - Sea Salt"], "  COOKIES  "), true);
});

test("unrelated product names do not become false positives", () => {
  assert.equal(matchesSearchText(["Idli and Dosa Batter"], "cookie"), false);
  assert.equal(matchesSearchText(["Ragi Protein Mix"], "laddu"), false);
});
