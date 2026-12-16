import assert from "node:assert/strict";
import test from "node:test";
import { createPatientCode, createStatusSecret, hashStatusSecret } from "./secrets.ts";

test("creates a 256-bit secret compatible with the database hash and a three-character code", () => {
  const secret = createStatusSecret();
  assert.match(secret, /^[0-9a-f]{64}$/);
  assert.equal(hashStatusSecret("a".repeat(64)), "ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb");
  assert.match(createPatientCode(), /^[A-Z0-9]{3}$/);
  assert.throws(() => hashStatusSecret("short"));
});
