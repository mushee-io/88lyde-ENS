export const YEAR = 365 * 24 * 60 * 60;
export const GRACE = 30 * 24 * 60 * 60;
export const LOCAL_RPC = "http://127.0.0.1:8545";
export const LOCAL_CHAIN = 31337n;
export const ZERO = "0x0000000000000000000000000000000000000000";
export const DEFAULT_RESERVED = ["admin","support","lidde","very"];

export function parseLabel(input) {
  const value = String(input).trim();
  const label = value.endsWith(".very") ? value.slice(0,-5) : value;
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(label)) throw Error("Use 3–63 lowercase letters, numbers or interior hyphens.");
  return label;
}
export function durationFor(years) {
  const n = Number(years);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw Error("Choose 1–5 years.");
  return n * YEAR;
}
export function previewQuote(label, years) {
  const n = parseLabel(label).length;
  return BigInt(n === 3 ? 5 : n === 4 ? 2 : 1) * BigInt(durationFor(years)) * 10n**18n / BigInt(YEAR);
}
export function leaseStatus({available,reserved,active,expires,registrant,now}) {
  if (!active) return "Namespace inactive";
  if (reserved) return "Reserved";
  if (available) return "Available";
  if (registrant !== ZERO && now < expires) return "Registered";
  if (registrant !== ZERO && now < expires + GRACE) return "Renewal grace";
  return "Unavailable";
}
export function commitWindow(now, timestamp, exists) {
  if (!exists) return {state:"missing",remaining:0};
  const age = now - timestamp;
  if (age < 60) return {state:"waiting",remaining:60-age};
  if (age >= 86400) return {state:"expired",remaining:0};
  return {state:"ready",remaining:86400-age};
}
export function isLocalOrigin(origin) {
  try { const u = new URL(origin); return u.protocol === "http:" && ["127.0.0.1","localhost"].includes(u.hostname); } catch { return false; }
}
export function textKey(key) {
  if (!/^[a-z0-9._-]{1,64}$/.test(key)) throw Error("Use a 1–64 character lowercase record key.");
  return key;
}
export function validateText(value) {
  if (new TextEncoder().encode(value).length > 1024) throw Error("Record exceeds 1024 UTF-8 bytes.");
  return value;
}
export function validateContent(value) {
  if (!/^0x(?:[a-fA-F0-9]{2}){0,128}$/.test(value)) throw Error("Enter 0x-prefixed hex, up to 128 bytes (0x clears).");
  return value;
}
export function pendingKey(registrar,account,label) {
  return ["lidde-local-v1",LOCAL_CHAIN.toString(),registrar.toLowerCase(),account.toLowerCase(),parseLabel(label)].join(":");
}
