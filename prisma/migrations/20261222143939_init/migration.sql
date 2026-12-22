-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "originalAmount" DECIMAL NOT NULL,
    "originalCurrency" TEXT NOT NULL,
    "transactionDate" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "defaultCurrencyAmount" DECIMAL NOT NULL,
    "appliedFxRate" DECIMAL NOT NULL,
    "fxRateDate" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "FxRateCache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestedDate" TEXT NOT NULL,
    "baseCurrency" TEXT NOT NULL,
    "targetCurrency" TEXT NOT NULL,
    "rate" DECIMAL NOT NULL,
    "effectiveDate" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "Transaction_transactionDate_idx" ON "Transaction"("transactionDate");

-- CreateIndex
CREATE INDEX "Transaction_type_idx" ON "Transaction"("type");

-- CreateIndex
CREATE INDEX "Transaction_category_idx" ON "Transaction"("category");

-- CreateIndex
CREATE INDEX "Transaction_originalCurrency_idx" ON "Transaction"("originalCurrency");

-- CreateIndex
CREATE INDEX "FxRateCache_baseCurrency_targetCurrency_effectiveDate_idx" ON "FxRateCache"("baseCurrency", "targetCurrency", "effectiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "FxRateCache_requestedDate_baseCurrency_targetCurrency_key" ON "FxRateCache"("requestedDate", "baseCurrency", "targetCurrency");
