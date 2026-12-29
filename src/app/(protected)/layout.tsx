import { requireSessionOrRedirect } from "@/lib/auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireSessionOrRedirect();
  return children;
}
