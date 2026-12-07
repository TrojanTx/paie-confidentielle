// Les montants ont 6 décimales : 3 000 € = 3 000 000 000
export const DECIMALS = 6;

export function toUnits(amount: string): bigint {
  const [whole, decimals = ""] = amount.replace(",", ".").split(".");
  return BigInt(whole || "0") * 10n ** 6n + BigInt(decimals.padEnd(DECIMALS, "0").slice(0, DECIMALS) || "0");
}

export function formatAmount(value: bigint | undefined, currency: string): string {
  if (value === undefined) return "—";
  const number = Number(value) / 10 ** DECIMALS;
  return `${number.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function formatDate(timestamp: bigint | number | undefined): string {
  if (!timestamp) return "—";
  return new Date(Number(timestamp) * 1000).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

export function formatDuration(seconds: bigint | undefined): string {
  if (seconds === undefined) return "—";
  const s = Number(seconds);
  if (s % 86400 === 0) return `${s / 86400} jour${s / 86400 > 1 ? "s" : ""}`;
  if (s % 3600 === 0) return `${s / 3600} h`;
  if (s % 60 === 0) return `${s / 60} min`;
  return `${s} s`;
}

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

export const isValidAmount = (amount: string) => /^\d+([.,]\d{1,6})?$/.test(amount.trim()) && toUnits(amount) > 0n;
