import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth, type AuthSession } from "@/lib/auth";

export async function getServerSession(): Promise<AuthSession | null> {
  return auth.api.getSession({
    headers: await headers(),
  });
}

export async function requireSessionOrRedirect(
  callbackUrl?: string
): Promise<AuthSession> {
  const session = await getServerSession();
  if (!session) {
    if (callbackUrl) {
      redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
    }
    redirect("/login");
  }
  return session;
}

export type RequireAuthResult =
  | { session: AuthSession; response: null }
  | { session: null; response: NextResponse };

export async function requireAuth(): Promise<RequireAuthResult> {
  const session = await getServerSession();
  if (!session) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { session, response: null };
}
