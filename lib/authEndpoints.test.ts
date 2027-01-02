import assert from "node:assert/strict";
import test from "node:test";
import { isAuthenticationEndpoint, isProtectedEndpoint } from "./authEndpoints.ts";

test("authenticated customer endpoints participate in refresh handling", () => {
  for (const path of [
    "/coupons",
    "/coupons/validate",
    "/delivery-slots/eligible",
    "/orders/123/cancellation-request",
  ]) {
    assert.equal(isProtectedEndpoint(`https://api.example.test${path}`), true, path);
  }
});

test("public and refresh endpoints are not retried as protected requests", () => {
  assert.equal(isProtectedEndpoint("https://api.example.test/products"), false);
  assert.equal(isAuthenticationEndpoint("https://api.example.test/auth/refresh"), true);
  assert.equal(isProtectedEndpoint("https://api.example.test/auth/refresh"), false);
});
