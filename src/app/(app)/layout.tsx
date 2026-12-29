import { AppShell } from "@/components/shell/app-shell";
import { Providers } from "@/components/providers";
import { requireUser } from "@/lib/auth";
import { getUnusedParts } from "@/lib/queries/home";
import { settle } from "@/lib/settle";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Authoritative check. proxy.ts already redirected signed-out visitors, but
  // that pass is optimistic — this is the one that decides.
  const user = await requireUser();
  const unused = (await settle("menu", getUnusedParts(user.id))) ?? [];

  return (
    <Providers userId={user.id}>
      <AppShell
        appName={process.env.APP_NAME || "Atlas"}
        userLabel={user.name || user.email}
        unused={unused}
        userId={user.id}
        timezone={user.timezone}
      >
        {children}
      </AppShell>
    </Providers>
  );
}
