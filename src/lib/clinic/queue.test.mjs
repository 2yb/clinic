import assert from "node:assert/strict";
import test from "node:test";
import { changePriority, checkInPatient, insertPatient, nextPatient, reorderQueue, skipPatient } from "./queue.ts";

const patient = (id, priority, checkedIn = true) => ({ id, priority, checkedIn });

test("inserts new patients by priority without undoing a manual order", () => {
  const queue = [patient("normal", "normal"), patient("priority", "priority"), patient("last", "normal")];
  assert.deepEqual(insertPatient(queue, patient("emergency", "emergency")).map((p) => p.id),
    ["emergency", "normal", "priority", "last"]);
  assert.deepEqual(insertPatient(queue, patient("p2", "priority")).map((p) => p.id),
    ["normal", "priority", "p2", "last"]);
  assert.deepEqual(insertPatient(queue, patient("n2", "normal")).map((p) => p.id),
    ["normal", "priority", "last", "n2"]);
  assert.throws(() => insertPatient(queue, queue[0]));
});

test("reorder requires a complete permutation and next skips unchecked bookings", () => {
  const queue = [patient("a", "normal", false), patient("b", "normal"), patient("c", "normal")];
  assert.equal(nextPatient(queue).id, "b");
  assert.equal(nextPatient([queue[0]]), null);
  assert.deepEqual(reorderQueue(queue, ["c", "a", "b"]).map((p) => p.id), ["c", "a", "b"]);
  assert.throws(() => reorderQueue(queue, ["a", "a", "c"]));
  assert.throws(() => reorderQueue(queue, ["a", "b", "missing"]));
  assert.throws(() => reorderQueue(queue, ["a", "b"]));
});

test("skip and rejoin use priority; check-in and priority changes preserve other patients' order", () => {
  const queue = [patient("a", "normal"), patient("b", "normal", false), patient("c", "normal")];
  const { queue: remaining, skipped } = skipPatient(queue, "a");
  assert.deepEqual(insertPatient(remaining, skipped).map((p) => p.id), ["b", "c", "a"]);
  assert.throws(() => changePriority(queue, "b", "emergency"));
  const checkedIn = checkInPatient(queue, "b");
  assert.equal(queue[1].checkedIn, false);
  assert.deepEqual(changePriority(checkedIn, "b", "priority").map((p) => p.id), ["b", "a", "c"]);
  assert.deepEqual(changePriority(checkedIn, "a", "normal").map((p) => p.id), ["a", "b", "c"]);
  assert.throws(() => skipPatient(queue, "missing"));
  assert.throws(() => checkInPatient(queue, "missing"));
});
