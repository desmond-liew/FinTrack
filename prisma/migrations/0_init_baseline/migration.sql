-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "originalAmount" DECIMAL(65,30) NOT NULL,
    "originalCurrency" TEXT NOT NULL,
    "transactionDate" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "defaultCurrencyAmount" DECIMAL(65,30) NOT NULL,
    "appliedFxRate" DECIMAL(65,30) NOT NULL,
    "fxRateDate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FxRateCache" (
    "id" TEXT NOT NULL,
    "requestedDate" TEXT NOT NULL,
    "baseCurrency" TEXT NOT NULL,
    "targetCurrency" TEXT NOT NULL,
    "rate" DECIMAL(65,30) NOT NULL,
    "effectiveDate" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FxRateCache_pkey" PRIMARY KEY ("id")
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

