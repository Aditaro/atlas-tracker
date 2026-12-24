import { AppShell } from "@/components/shell/app-shell";
import { Providers } from "@/components/providers";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Authoritative check. proxy.ts already redirected signed-out visitors, but
  // that pass is optimistic — this is the one that decides.
  const user = await requireUser();

  return (
    <Providers userId={user.id}>
      <AppShell
        appName={process.env.APP_NAME || "Atlas"}
        userLabel={user.name || user.email}
      >
        {children}
      </AppShell>
    </Providers>
  );
}
