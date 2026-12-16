import assert from "node:assert/strict";
import test from "node:test";
import { averageConsultationMs, calculateEstimates, formatClinicTime, reachBy } from "./time.ts";

const minute = 60_000;
const at = (value) => Date.parse(value);
const now = at("2026-12-16T04:30:00Z");
const patient = (id, checkedIn = true, previousEstimate = null) => ({ id, checkedIn, previousEstimate });

test("uses today's latest five consultations in Kolkata, otherwise ten minutes", () => {
  const consultations = [2, 4, 6, 8, 10, 12].map((duration, index) => ({
    completedAt: now - index * minute,
    activeDurationMs: duration * minute,
  }));
  consultations.push({ completedAt: at("2026-12-15T18:29:00Z"), activeDurationMs: 99 * minute });
  consultations.push({ completedAt: now + minute, activeDurationMs: 99 * minute });
  assert.equal(averageConsultationMs(now, consultations), 6 * minute);
  assert.equal(averageConsultationMs(now, []), 10 * minute);
  assert.throws(() => averageConsultationMs(now, [{ completedAt: now, activeDurationMs: 0 }]));
});

test("includes current time left, ongoing break and all waiting patients", () => {
  const estimates = calculateEstimates({
    now,
    consultations: [],
    current: { startedAt: now - 7 * minute, pausedMs: 0 },
    doctorBreak: { startedAt: now - 2 * minute, expectedEndAt: now + 8 * minute },
    queue: [patient("online", false), patient("checked")],
  });
  assert.equal(estimates.get("online"), now + 15 * minute);
  assert.equal(estimates.get("checked"), now + 30 * minute);
  assert.equal(reachBy(estimates.get("checked")), now + 15 * minute);
  assert.match(formatClinicTime(now + 15 * minute), /10:15/);
});

test("only moves an estimate by at least 15 minutes and never earlier before check-in", () => {
  const queue = [
    patient("small", true, now + 5 * minute),
    patient("online", false, now + 45 * minute),
    patient("checked", true, now + 45 * minute),
    patient("later", true, now + 15 * minute),
  ];
  const estimates = calculateEstimates({ now, consultations: [], current: null, doctorBreak: null, queue });
  assert.equal(estimates.get("small"), now + 5 * minute);
  assert.equal(estimates.get("online"), now + 45 * minute);
  assert.equal(estimates.get("checked"), now + 15 * minute);
  assert.equal(estimates.get("later"), now + 30 * minute);
});

test("suppresses estimates for an overdue break and rejects invalid timing data", () => {
  const input = {
    now, consultations: [], current: null,
    doctorBreak: { startedAt: now - 10 * minute, expectedEndAt: now },
    queue: [patient("a")],
  };
  assert.equal(calculateEstimates(input).get("a"), null);
  assert.throws(() => calculateEstimates({ ...input, doctorBreak: null, queue: [patient("a"), patient("a")] }));
  assert.throws(() => calculateEstimates({ ...input, current: { startedAt: now + 1, pausedMs: 0 } }));
});
