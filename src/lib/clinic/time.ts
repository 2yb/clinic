const MINUTE = 60_000;
const QUARTER_HOUR = 15 * MINUTE;

export type Consultation = {
  completedAt: number;
  activeDurationMs: number;
};

export type EstimatePatient = {
  id: string;
  checkedIn: boolean;
  previousEstimate: number | null;
};

export type EstimateInput = {
  now: number;
  consultations: readonly Consultation[];
  current: { startedAt: number; pausedMs: number } | null;
  doctorBreak: { startedAt: number; expectedEndAt: number } | null;
  queue: readonly EstimatePatient[];
};

const clinicDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function averageConsultationMs(now: number, consultations: readonly Consultation[]): number {
  if (!Number.isFinite(now)) throw new Error("Invalid current time.");
  for (const consultation of consultations) {
    if (
      !Number.isFinite(consultation.completedAt) ||
      !Number.isFinite(consultation.activeDurationMs) ||
      consultation.activeDurationMs <= 0
    ) throw new Error("Invalid consultation.");
  }
  const today = clinicDay.format(now);
  const recent = consultations
    .filter((entry) => entry.completedAt <= now && clinicDay.format(entry.completedAt) === today)
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, 5);
  return recent.length === 0
    ? 10 * MINUTE
    : recent.reduce((sum, entry) => sum + entry.activeDurationMs, 0) / recent.length;
}

export function calculateEstimates(input: EstimateInput): Map<string, number | null> {
  const { now, current, doctorBreak, queue } = input;
  const average = averageConsultationMs(now, input.consultations);
  if (
    (current && (!Number.isFinite(current.startedAt) || current.startedAt > now ||
      !Number.isFinite(current.pausedMs) || current.pausedMs < 0 ||
      current.pausedMs > now - current.startedAt)) ||
    (doctorBreak && (!Number.isFinite(doctorBreak.startedAt) || doctorBreak.startedAt > now ||
      !Number.isFinite(doctorBreak.expectedEndAt) || doctorBreak.expectedEndAt <= doctorBreak.startedAt)) ||
    queue.some((patient) => patient.previousEstimate !== null && !Number.isFinite(patient.previousEstimate)) ||
    new Set(queue.map((patient) => patient.id)).size !== queue.length
  ) throw new Error("Invalid queue timing data.");

  // An overdue break has no reliable end until reception updates or resumes it.
  if (doctorBreak && doctorBreak.expectedEndAt <= now) {
    return new Map(queue.map((patient) => [patient.id, null]));
  }

  const ongoingPause = current && doctorBreak
    ? now - Math.max(current.startedAt, doctorBreak.startedAt)
    : 0;
  if (current && current.pausedMs + ongoingPause > now - current.startedAt) {
    throw new Error("Consultation pause exceeds its elapsed time.");
  }
  const elapsed = current ? Math.max(0, now - current.startedAt - current.pausedMs - ongoingPause) : 0;
  const remaining = current ? Math.max(0, average - elapsed) : 0;
  const breakRemaining = doctorBreak ? doctorBreak.expectedEndAt - now : 0;
  const result = new Map<string, number | null>();

  queue.forEach((patient, index) => {
    const raw = now + breakRemaining + remaining + index * average;
    const rounded = Math.round(raw / QUARTER_HOUR) * QUARTER_HOUR;
    const previous = patient.previousEstimate;
    const estimate = previous !== null &&
      (Math.abs(rounded - previous) < QUARTER_HOUR || (!patient.checkedIn && rounded < previous))
      ? previous
      : rounded;
    result.set(patient.id, estimate);
  });
  return result;
}

export function reachBy(estimate: number): number {
  if (!Number.isFinite(estimate)) throw new Error("Invalid estimate.");
  return estimate - QUARTER_HOUR;
}

export function formatClinicTime(time: number): string {
  if (!Number.isFinite(time)) throw new Error("Invalid time.");
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(time);
}
