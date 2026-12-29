import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { DEFAULT_CURRENCY } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "USER",
        input: false,
      },
      isDemo: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await prisma.userSetting.upsert({
            where: { userId: user.id },
            update: {},
            create: {
              userId: user.id,
              defaultCurrency: DEFAULT_CURRENCY,
            },
          });
        },
      },
    },
  },
  plugins: [
    // Keep nextCookies() last so cookies from Server Actions/handlers are applied properly.
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
