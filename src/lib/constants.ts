export const DEFAULT_CURRENCY = "MYR";

export const SUPPORTED_CURRENCIES = [
  "MYR",
  "SGD",
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "AUD",
  "CNY",
  "HKD",
  "THB",
  "IDR",
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const DEFAULT_CATEGORIES = [
  "Salary",
  "Freelance",
  "Investment",
  "Food & Dining",
  "Groceries",
  "Transport",
  "Housing & Utilities",
  "Shopping",
  "Healthcare",
  "Entertainment",
  "Travel",
  "Subscriptions",
  "Education",
  "Other",
] as const;
