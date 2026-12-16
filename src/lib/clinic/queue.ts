export type Priority = "emergency" | "priority" | "normal";

export type WaitingPatient = {
  id: string;
  priority: Priority;
  checkedIn: boolean;
};

const rank: Record<Priority, number> = {
  emergency: 0,
  priority: 1,
  normal: 2,
};

/** Insert without changing the order of patients already in the queue. */
export function insertPatient<T extends WaitingPatient>(queue: readonly T[], patient: T): T[] {
  if (queue.some((entry) => entry.id === patient.id)) {
    throw new Error("Patient is already in the queue.");
  }
  if (patient.priority === "emergency") return [patient, ...queue];
  if (patient.priority === "normal") return [...queue, patient];

  let index = 0;
  queue.forEach((entry, position) => {
    if (rank[entry.priority] <= rank[patient.priority]) index = position + 1;
  });
  return [...queue.slice(0, index), patient, ...queue.slice(index)];
}

export function reorderQueue<T extends WaitingPatient>(
  queue: readonly T[],
  orderedIds: readonly string[],
): T[] {
  const entries = new Map(queue.map((patient) => [patient.id, patient]));
  if (
    entries.size !== queue.length ||
    orderedIds.length !== queue.length ||
    new Set(orderedIds).size !== orderedIds.length ||
    orderedIds.some((id) => !entries.has(id))
  ) {
    throw new Error("Reordering must include every waiting patient exactly once.");
  }
  return orderedIds.map((id) => entries.get(id)!);
}

export function nextPatient<T extends WaitingPatient>(queue: readonly T[]): T | null {
  return queue.find((patient) => patient.checkedIn) ?? null;
}

export function skipPatient<T extends WaitingPatient>(
  queue: readonly T[],
  id: string,
): { queue: T[]; skipped: T } {
  const index = queue.findIndex((patient) => patient.id === id);
  if (index < 0) throw new Error("Patient is not in the queue.");
  return { queue: [...queue.slice(0, index), ...queue.slice(index + 1)], skipped: queue[index] };
}

export function checkInPatient<T extends WaitingPatient>(queue: readonly T[], id: string): T[] {
  if (!queue.some((patient) => patient.id === id)) throw new Error("Patient is not in the queue.");
  return queue.map((patient) => patient.id === id ? { ...patient, checkedIn: true } : patient);
}

export function changePriority<T extends WaitingPatient>(
  queue: readonly T[],
  id: string,
  priority: Priority,
): T[] {
  const { queue: remaining, skipped: patient } = skipPatient(queue, id);
  if (!patient.checkedIn) throw new Error("Patient must be checked in before changing priority.");
  if (patient.priority === priority) return [...queue];
  return insertPatient(remaining, { ...patient, priority });
}
