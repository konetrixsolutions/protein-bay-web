import assert from "node:assert/strict";
import test from "node:test";
import {
  navigateInternal,
  safeExternalUrl,
  safeInternalUrl,
  safeReturnPath,
} from "./safeNavigation.ts";

test("internal navigation preserves a same-origin path, query and fragment", () => {
  assert.equal(
    safeInternalUrl("/orders?page=2#recent", "https://shop.example"),
    "/orders?page=2#recent",
  );
});

test("same-origin absolute URLs are normalized to an app-relative path", () => {
  assert.equal(safeInternalUrl("https://shop.example/orders", "https://shop.example"), "/orders");
});

test("internal navigation rejects script, protocol-relative and foreign-origin URLs", () => {
  for (const destination of [
    "java" + "script:alert(1)",
    "//attacker.example/path",
    "https://attacker.example/path",
    "\\\\attacker.example/path",
    "/\\attacker.example/path",
  ]) {
    assert.throws(() => safeInternalUrl(destination, "https://shop.example"));
  }
});

test("internal navigation rejects malformed origins and control characters", () => {
  assert.throws(() => safeInternalUrl("/orders", "not-an-origin"));
  assert.throws(() => safeInternalUrl(`/orders${String.fromCharCode(1)}`, "https://shop.example"));
});

test("navigation wrapper never pushes a rejected destination", () => {
  const pushed: string[] = [];
  const router = { push: (href: string) => pushed.push(href) };
  assert.equal(navigateInternal(router, "/orders", "https://shop.example"), true);
  assert.equal(navigateInternal(router, "//attacker.example", "https://shop.example"), false);
  assert.deepEqual(pushed, ["/orders"]);
});

test("return paths reject unsafe origins and authentication loops", () => {
  assert.equal(safeReturnPath("/orders?tab=active", "https://shop.example"), "/orders?tab=active");
  assert.equal(safeReturnPath("//attacker.example", "https://shop.example"), "/home");
  assert.equal(safeReturnPath("/auth/login", "https://shop.example"), "/home");
  assert.equal(safeReturnPath("/auth/signup?next=/cart", "https://shop.example"), "/home");
});

test("external navigation permits only HTTPS URLs on the explicitly trusted origin", () => {
  assert.equal(
    safeExternalUrl("https://wa.me/?text=hello", "https://wa.me"),
    "https://wa.me/?text=hello",
  );
  for (const destination of [
    "http://wa.me/?text=hello",
    "https://attacker.example/",
    "java" + "script:alert(1)",
    "https://user@wa.me/",
  ]) {
    assert.throws(() => safeExternalUrl(destination, "https://wa.me"));
  }
});
