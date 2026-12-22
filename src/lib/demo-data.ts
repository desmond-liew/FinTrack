import type { TransactionType } from "@/lib/transactions";
import type { SupportedCurrency } from "@/lib/constants";

export interface DemoTransactionTemplate {
  type: TransactionType;
  originalAmount: string;
  originalCurrency: SupportedCurrency;
  transactionDate: string;
  category: string;
  description: string;
}

/**
 * Curated multi-currency sample transactions spanning multiple historical dates
 * (including weekends to demonstrate prior-business-day FX fallback).
 * All dates are set in early 2025 to guarantee reliable historical FX coverage.
 */
export const DEMO_TRANSACTIONS: DemoTransactionTemplate[] = [
  {
    type: "INCOME",
    originalAmount: "11500.00",
    originalCurrency: "MYR",
    transactionDate: "2025-01-28",
    category: "Salary",
    description: "Monthly software engineering salary",
  },
  {
    type: "INCOME",
    originalAmount: "1450.00",
    originalCurrency: "USD",
    transactionDate: "2025-02-14",
    category: "Freelance",
    description: "Frontend consulting sprint (US client)",
  },
  {
    type: "INCOME",
    originalAmount: "12000.00",
    originalCurrency: "MYR",
    transactionDate: "2025-02-28",
    category: "Salary",
    description: "Monthly software engineering salary",
  },
  {
    type: "INCOME",
    originalAmount: "650.00",
    originalCurrency: "SGD",
    transactionDate: "2025-03-10",
    category: "Investment",
    description: "Quarterly ETF dividend payout",
  },
  {
    type: "EXPENSE",
    originalAmount: "2200.00",
    originalCurrency: "MYR",
    transactionDate: "2025-01-05", // Sunday (weekend fallback demo)
    category: "Housing & Utilities",
    description: "Apartment rent & electricity bill",
  },
  {
    type: "EXPENSE",
    originalAmount: "189.40",
    originalCurrency: "MYR",
    transactionDate: "2025-01-12", // Sunday (weekend fallback demo)
    category: "Groceries",
    description: "Weekly supermarket groceries",
  },
  {
    type: "EXPENSE",
    originalAmount: "20.00",
    originalCurrency: "USD",
    transactionDate: "2025-01-18", // Saturday (weekend fallback demo)
    category: "Subscriptions",
    description: "Cloud AI & developer tools subscription",
  },
  {
    type: "EXPENSE",
    originalAmount: "14800.00",
    originalCurrency: "JPY",
    transactionDate: "2025-02-02", // Sunday (weekend fallback demo)
    category: "Food & Dining",
    description: "Ramen & izakaya dinner in Tokyo",
  },
  {
    type: "EXPENSE",
    originalAmount: "36500.00",
    originalCurrency: "JPY",
    transactionDate: "2025-02-04",
    category: "Travel",
    description: "Shinkansen round-trip rail tickets",
  },
  {
    type: "EXPENSE",
    originalAmount: "128.50",
    originalCurrency: "SGD",
    transactionDate: "2025-02-21",
    category: "Shopping",
    description: "Changi Airport duty-free gift",
  },
  {
    type: "EXPENSE",
    originalAmount: "46.80",
    originalCurrency: "EUR",
    transactionDate: "2025-03-03",
    category: "Education",
    description: "Technical architecture e-book bundle",
  },
  {
    type: "EXPENSE",
    originalAmount: "95.00",
    originalCurrency: "MYR",
    transactionDate: "2025-03-08", // Saturday
    category: "Transport",
    description: "Highway tolls & fuel refill",
  },
  {
    type: "EXPENSE",
    originalAmount: "240.00",
    originalCurrency: "MYR",
    transactionDate: "2025-03-16", // Sunday
    category: "Healthcare",
    description: "Dental checkup & pharmacy",
  },
  {
    type: "EXPENSE",
    originalAmount: "88.00",
    originalCurrency: "SGD",
    transactionDate: "2025-03-22", // Saturday
    category: "Entertainment",
    description: "Weekend concert & cinema tickets",
  },
];
