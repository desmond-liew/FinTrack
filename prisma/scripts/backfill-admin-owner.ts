import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";

// Minimal .env loader so the script works standalone without dotenv.
function loadDotEnv(): void {
  try {
    const envPath = resolve(process.cwd(), ".env");
    const content = readFileSync(envPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // Allow running when environment variables are already injected (e.g. CI/CD).
  }
}

loadDotEnv();

const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;
const adminName = process.env.ADMIN_NAME?.trim() || "Admin";
const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

if (!dbUrl) {
  console.error("ERROR: DATABASE_URL or DIRECT_URL must be configured.");
  process.exit(1);
}

if (!adminEmail || !adminPassword) {
  console.error(
    "ERROR: ADMIN_EMAIL and ADMIN_PASSWORD must be configured before running backfill."
  );
  process.exit(1);
}

const resolvedAdminEmail: string = adminEmail;
const resolvedAdminPassword: string = adminPassword;

const prisma = new PrismaClient({
  datasources: { db: { url: dbUrl } },
});

async function main(): Promise<void> {
  // 1. Create or locate the designated Admin user (never assign legacy data to a random user).
  let admin = await prisma.user.findUnique({ where: { email: resolvedAdminEmail } });

  if (!admin) {
    admin = await prisma.user.create({
      data: {
        name: adminName,
        email: resolvedAdminEmail,
        emailVerified: true,
        role: "ADMIN",
        isDemo: false,
      },
    });
    console.log("Created admin user:", admin.id);
  } else {
    if (admin.role !== "ADMIN" || admin.isDemo) {
      admin = await prisma.user.update({
        where: { id: admin.id },
        data: { role: "ADMIN", isDemo: false },
      });
    }
    console.log("Found existing admin user:", admin.id);
  }

  // 2. Ensure Better Auth credential account exists using official hashPassword().
  const existingAccount = await prisma.account.findFirst({
    where: {
      userId: admin.id,
      providerId: "credential",
    },
  });

  if (!existingAccount) {
    const passwordHash = await hashPassword(resolvedAdminPassword);
    await prisma.account.create({
      data: {
        accountId: admin.id,
        providerId: "credential",
        userId: admin.id,
        password: passwordHash,
      },
    });
    console.log("Created Better Auth credential account for admin.");
  } else {
    console.log("Admin credential account already exists (left unchanged).");
  }

  // 3. Migrate legacy AppSetting defaultCurrency into admin UserSetting (default: MYR).
  const legacyCurrency = await prisma.appSetting.findUnique({
    where: { key: "defaultCurrency" },
  });
  const defaultCurrency = legacyCurrency?.value || "MYR";

  await prisma.userSetting.upsert({
    where: { userId: admin.id },
    update: {},
    create: {
      userId: admin.id,
      defaultCurrency,
    },
  });
  console.log("Ensured admin UserSetting with defaultCurrency:", defaultCurrency);

  // 4. Backfill all orphaned legacy transactions (userId IS NULL) using parameterized raw SQL
  // so this script stays compatible with the final NOT NULL Prisma schema while supporting
  // the 1 -> backfill -> 2 migration sequence on fresh databases.
  const backfilledCount = await prisma.$executeRaw`
    UPDATE "Transaction" SET "userId" = ${admin.id} WHERE "userId" IS NULL
  `;
  console.log("Backfilled legacy transactions count:", backfilledCount);

  const remainingRows = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count FROM "Transaction" WHERE "userId" IS NULL
  `;
  const remainingNull = Number(remainingRows[0]?.count ?? 0);
  console.log("Remaining transactions with userId IS NULL:", remainingNull);

  if (remainingNull !== 0) {
    throw new Error(
      `Backfill incomplete: ${remainingNull} transaction(s) still have NULL userId.`
    );
  }
}

main()
  .catch((err) => {
    console.error("Backfill failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
