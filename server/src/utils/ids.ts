import { randomBytes } from "node:crypto";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alike characters

/** URL-safe random id, e.g. "k7m2-xq9d-pw4t". ~60 bits of entropy. */
export function generateRoomId(): string {
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/** Invite capability token: 192 bits of entropy. */
export function generateInviteCode(): string {
  return randomBytes(24).toString("hex");
}
