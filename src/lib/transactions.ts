import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/constants";

export const TRANSACTION_TYPES = ["EXPENSE", "INCOME"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const positiveAmountSchema = z
  .union([z.string(), z.number()])
  .transform((val) => (typeof val === "number" ? val.toString() : val.trim()))
  .refine((val) => /^\d+(\.\d{1,6})?$/.test(val), {
    message: "Amount must be a positive number with up to 6 decimal places.",
  })
  .refine((val) => Number(val) > 0, {
    message: "Amount must be greater than zero.",
  });

export const createTransactionSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  originalAmount: positiveAmountSchema,
  originalCurrency: z.enum(SUPPORTED_CURRENCIES),
  transactionDate: z
    .string()
    .trim()
    .regex(DATE_REGEX, "Date must be in YYYY-MM-DD format."),
  category: z
    .string()
    .trim()
    .min(1, "Category is required.")
    .max(60, "Category must be 60 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(1, "Description is required.")
    .max(200, "Description must be 200 characters or fewer."),
});

export const updateTransactionSchema = createTransactionSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided for update." }
);

export interface SerializedTransaction {
  id: string;
  type: TransactionType;
  originalAmount: string;
  originalCurrency: string;
  transactionDate: string;
  category: string;
  description: string;
  defaultCurrencyAmount: string;
  appliedFxRate: string;
  fxRateDate: string;
  createdAt: string;
  updatedAt: string;
}

export function serializeTransaction(record: {
  id: string;
  type: string;
  originalAmount: { toString(): string };
  originalCurrency: string;
  transactionDate: string;
  category: string;
  description: string;
  defaultCurrencyAmount: { toString(): string };
  appliedFxRate: { toString(): string };
  fxRateDate: string;
  createdAt: Date;
  updatedAt: Date;
}): SerializedTransaction {
  return {
    id: record.id,
    type: record.type === "INCOME" ? "INCOME" : "EXPENSE",
    originalAmount: record.originalAmount.toString(),
    originalCurrency: record.originalCurrency,
    transactionDate: record.transactionDate,
    category: record.category,
    description: record.description,
    defaultCurrencyAmount: record.defaultCurrencyAmount.toString(),
    appliedFxRate: record.appliedFxRate.toString(),
    fxRateDate: record.fxRateDate,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
