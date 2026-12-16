import { createHash, randomBytes, randomInt } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function createPatientCode(): string {
  return Array.from({ length: 3 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

export function createStatusSecret(): string {
  return randomBytes(32).toString("hex");
}

export function hashStatusSecret(secret: string): string {
  if (!/^[0-9a-f]{64}$/.test(secret)) throw new Error("Invalid status secret.");
  return createHash("sha256").update(secret, "utf8").digest("hex");
}
