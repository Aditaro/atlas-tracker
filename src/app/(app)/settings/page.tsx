import { SettingsForm } from "@/components/settings/settings-form";
import { requireUser } from "@/lib/auth";
import { getUserPreferences } from "@/lib/queries/settings";
import { getTwoFactorStatus } from "@/lib/queries/security";
import { TwoFactorCard } from "@/components/security/two-factor-card";
import { UpdatesCard } from "@/components/settings/updates-card";
import { ResetCard } from "@/components/settings/reset-card";
import { DeviceBackupCard } from "@/components/settings/device-backup-card";
import { DeviceAccessCard } from "@/components/settings/device-access-card";
import { OfflineSyncCard } from "@/components/settings/offline-sync-card";
import Link from "next/link";
import { ArrowLeft, Bell, Bug, Compass, MessageSquare, Settings } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const onPhone = process.env.ATLAS_DEVICE === "phone";
  const user = await requireUser();
  const [preferences, twoFactor] = await Promise.all([getUserPreferences(user.id), getTwoFactorStatus(user.id)]);

  return (
    <div>
      <header className="pt-2 pb-1">
        <Link
          href="/more"
          className="mb-2 inline-flex items-center gap-1 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" />
          Review
        </Link>
        <div className="flex items-center gap-2">
          <Settings className="size-5 text-text-secondary" aria-hidden />
          <h1 className="font-display text-3xl font-bold">Settings</h1>
        </div>
      </header>
      <SettingsForm initial={{ ...user, ...preferences }} />
      {onPhone ? <><DeviceBackupCard /><UpdatesCard /></> : (
        <>
          <div className="mt-4"><TwoFactorCard initial={twoFactor} /></div>
          <DeviceAccessCard />
          <OfflineSyncCard userId={user.id} />
        </>
      )}
      <Card className="mt-4 space-y-3">
        <CardHeader title="Setup guide" icon={Compass} />
        <p className="text-sm text-text-secondary">What to set up first, and how the main things work.</p>
        <Link href="/guide" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Open the guide</Link>
      </Card>
      <Card className="mt-4 space-y-3">
        <CardHeader title="Reminders" icon={Bell} />
        <p className="text-sm text-text-secondary">Daily nudges and per-habit or per-task times.</p>
        <Link href="/settings/reminders" className="inline-block text-sm text-accent hover:underline">Manage reminders</Link>
      </Card>
      <Card className="mt-4 space-y-3">
        <CardHeader title="Diagnostics" icon={Bug} />
        <p className="text-sm text-text-secondary">
          Review recent app errors. They stay in this local database.
        </p>
        <Link href="/settings/diagnostics" className="inline-block text-sm text-accent hover:underline">
          View error log
        </Link>
      </Card>
      {onPhone ? (
        <Card className="mt-4 space-y-3">
          <CardHeader title="Feedback" icon={MessageSquare} />
          <p className="text-sm text-text-secondary">Something broken or awkward? Send a message in any app you like. None of your Atlas data goes with it.</p>
          <a href="atlas://feedback" className="inline-flex min-h-11 items-center text-sm text-accent hover:underline">Send feedback</a>
        </Card>
      ) : null}
      {onPhone ? <ResetCard /> : null}
      <p className="mt-6 text-center text-xs text-text-muted">For your own records. Not medical, nutrition, financial or investment advice.</p>
      <nav aria-label="Legal" className="flex flex-wrap justify-center text-xs text-text-muted">{[["/privacy", "Privacy"], ["/terms", "Terms of use"], ["/licenses.txt", "Licences"]].map(([href, label]) => <a key={href} href={href} className="inline-flex min-h-11 items-center px-3 underline">{label}</a>)}</nav>
    </div>
  );
}
