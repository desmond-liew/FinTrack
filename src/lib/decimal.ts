import Decimal from "decimal.js";

// Configure high precision for intermediate FX calculations.
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalInput = string | number | Decimal | { toString(): string };

/**
 * Safely converts an input into a Decimal instance without float drift.
 * Always prefers string conversion for Prisma Decimal objects.
 */
export function toDecimal(value: DecimalInput): Decimal {
  if (value instanceof Decimal) return value;
  const normalized = typeof value === "string" ? value.trim() : value.toString();
  if (!normalized) {
    throw new Error("Empty monetary value");
  }
  const dec = new Decimal(normalized);
  if (!dec.isFinite()) {
    throw new Error(`Invalid monetary value: ${normalized}`);
  }
  return dec;
}

/**
 * Rounds a monetary amount to 2 decimal places (standard fiat precision).
 */
export function roundMoney(value: DecimalInput): Decimal {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Rounds an FX rate to 6 decimal places for accurate storage and display.
 */
export function roundFxRate(value: DecimalInput): Decimal {
  return toDecimal(value).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
}

/**
 * Multiplies originalAmount by fxRate using exact Decimal math
 * and returns a 2-decimal rounded fiat string.
 */
export function convertAmount(
  originalAmount: DecimalInput,
  fxRate: DecimalInput
): string {
  return roundMoney(toDecimal(originalAmount).times(toDecimal(fxRate))).toFixed(2);
}

/**
 * Sums a list of monetary values accurately using Decimal math.
 */
export function sumAmounts(values: DecimalInput[]): string {
  const total = values.reduce<Decimal>(
    (acc, val) => acc.plus(toDecimal(val)),
    new Decimal(0)
  );
  return roundMoney(total).toFixed(2);
}

/**
 * Subtracts expense from income accurately using Decimal math.
 */
export function computeNetBalance(
  totalIncome: DecimalInput,
  totalExpense: DecimalInput
): string {
  return roundMoney(toDecimal(totalIncome).minus(toDecimal(totalExpense))).toFixed(2);
}

/**
 * Formats a Decimal-compatible amount with thousands separators and 2 decimals.
 */
export function formatMoney(
  value: DecimalInput,
  currency?: string
): string {
  const rounded = roundMoney(value);
  const isNegative = rounded.isNegative();
  const [intPart, decPart] = rounded.abs().toFixed(2).split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const formatted = `${isNegative ? "-" : ""}${grouped}.${decPart}`;
  return currency ? `${currency} ${formatted}` : formatted;
}
