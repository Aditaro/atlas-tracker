import { ModuleHeader } from "@/components/module-scaffold";
import { SettingsForm } from "@/components/settings/settings-form";
import { requireUser } from "@/lib/auth";
import { version } from "@/lib/queries/about";
import { listReminders } from "@/lib/queries/reminders";
import { getUserPreferences } from "@/lib/queries/settings";
import { getTwoFactorStatus } from "@/lib/queries/security";
import { TwoFactorCard } from "@/components/security/two-factor-card";
import { UpdatesCard } from "@/components/settings/updates-card";
import { ResetCard } from "@/components/settings/reset-card";
import { DeviceBackupCard } from "@/components/settings/device-backup-card";
import { DeviceAccessCard } from "@/components/settings/device-access-card";
import { OfflineSyncCard } from "@/components/settings/offline-sync-card";
import { Archive, Bell, BookOpen, ChevronRight, Compass, House, Info, MessageSquare } from "lucide-react";
import { CardHeader } from "@/components/ui/card";
import { Row, Rows, Tile } from "@/components/ui/rows";

export const metadata = { title: "Settings" };

/** What a page behind a row is set to, and that there is a page. */
const End = ({ children }: { children?: React.ReactNode }) => <span className="flex items-center gap-1 font-normal text-text-secondary">{children}<ChevronRight className="size-4 text-text-muted" aria-hidden /></span>;

export default async function SettingsPage() {
  const onPhone = process.env.ATLAS_DEVICE === "phone";
  const user = await requireUser();
  const [preferences, twoFactor, reminders] = await Promise.all([getUserPreferences(user.id), getTwoFactorStatus(user.id), listReminders(user.id)]);
  const on = reminders.filter((r) => r.enabled).length;

  return (
    <div>
      <ModuleHeader title="Settings" back={{ href: "/more", label: "Review" }} />
      <div className="panels mt-3 space-y-4">
        <SettingsForm initial={{ ...user, ...preferences }}>
          <Rows className="border-t border-border">
            <Row href="/settings/reminders" lead={<Tile icon={Bell} />} title="Reminders" detail="What Atlas nudges you about" end={<End>{on ? `${on} on` : "Off"}</End>} />
            <Row href="/settings/home" lead={<Tile icon={House} />} title="Home" detail="What shows there, and in what order" end={<End />} />
            <Row href="/story?change" lead={<Tile icon={BookOpen} />} title="Story" detail="Pick one of three, change it, or turn it off" end={<End />} />
            <Row href="/storage" lead={<Tile icon={Archive} />} title="Storage" detail="Finished things, out of the way" end={<End />} />
          </Rows>
        </SettingsForm>
        {onPhone ? <><div><DeviceBackupCard /></div><UpdatesCard /></> : (
          <>
            <TwoFactorCard initial={twoFactor} />
            <DeviceAccessCard />
            <OfflineSyncCard userId={user.id} />
          </>
        )}
        <section aria-label="Help">
          <CardHeader title="Help" />
          <Rows>
            <Row href="/guide" lead={<Tile icon={Compass} />} title="Setup guide" detail="What to set up first" end={<End />} />
            <Row href="/settings/about" lead={<Tile icon={Info} />} title="About" detail="Version and debug log" end={<End>{version}</End>} />
            {onPhone ? (
              <li>
                <a href="atlas://feedback" className="press flex min-h-14 items-center gap-3 py-2">
                  <Tile icon={MessageSquare} />
                  <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-medium">Send feedback</span><span className="block text-[0.8125rem] text-text-muted">Goes by any app you like, with none of your Atlas data.</span></span>
                </a>
              </li>
            ) : null}
          </Rows>
        </section>
        {onPhone ? <ResetCard /> : null}
        <div className="text-center text-xs text-text-muted">
          <p>For your own records. Not medical, nutrition, financial or investment advice.</p>
          <nav aria-label="Legal" className="mt-1 flex flex-wrap justify-center">{[["/privacy", "Privacy"], ["/terms", "Terms of use"], ["/licenses.txt", "Licences"]].map(([href, label]) => <a key={href} href={href} className="inline-flex min-h-11 items-center px-3 underline">{label}</a>)}</nav>
        </div>
      </div>
    </div>
  );
}
