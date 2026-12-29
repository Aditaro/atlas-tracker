import { headers } from "next/headers";
import { ModuleHeader } from "@/components/module-scaffold";
import { ClearLogButton } from "@/components/settings/clear-log-button";
import { CopyButton } from "@/components/settings/copy-button";
import { Card, CardHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getAbout, getStartLog, version } from "@/lib/queries/about";
import { getRecentErrors } from "@/lib/queries/settings";

export const metadata = { title: "About" };

/** Which Atlas this is, and what went wrong lately. */
export default async function AboutPage() {
  const user = await requireUser(), agent = (await headers()).get("user-agent") ?? "";
  const [about, errors, starts] = await Promise.all([getAbout(agent), getRecentErrors(user.id), getStartLog()]);
  const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: user.timezone });
  const report = [
    `Atlas ${version}`, ...about.slice(1).map(([label, value]) => `${label}: ${value}`),
    "", "Errors", ...(errors.length ? errors.map((e) => `${e.createdAt.toISOString()} ${e.area}: ${e.message}${e.digest ? ` [${e.digest}]` : ""}`) : ["none"]),
    ...(starts.length ? ["", "Starts", ...starts] : []),
  ].join("\n");

  return (
    <div className="panels space-y-4">
      <ModuleHeader title="About" back={{ href: "/settings", label: "Settings" }} />
      <div><Card className="cut-card p-5">
        <p className="font-display leading-none font-bold"><span className="block pb-1 text-xl">Atlas</span> <span data-numeric className="text-5xl">{version}</span></p>
      </Card></div>
      <section aria-label="This copy of Atlas">
        <dl className="divide-y divide-border text-[0.9375rem]">
          {about.slice(1).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-3"><dt className="text-text-muted">{label}</dt><dd data-numeric className="text-right font-medium">{value}</dd></div>
          ))}
        </dl>
        <nav aria-label="More about Atlas" className="grid grid-cols-2 gap-x-4 border-t border-border pt-2 text-[0.9375rem]">
          {[["https://github.com/Aditaro/atlas-tracker/releases", "What changed"], ["/privacy", "Privacy"], ["/terms", "Terms of use"], ["/licenses.txt", "Licences"]].map(([href, label]) => <a key={href} href={href} className="inline-flex min-h-11 items-center text-accent hover:underline">{label}</a>)}
        </nav>
      </section>
      <section>
        <CardHeader title="Debug log" action={errors.length || starts.length ? <ClearLogButton /> : undefined} />
        <p className="mb-3 text-[0.9375rem] text-text-secondary">What went wrong lately, kept here for 30 days. It never leaves by itself. If something breaks, copy it into your bug report, and read it through first.</p>
        <CopyButton text={report}>Copy version and log</CopyButton>
        {errors.length ? (
          <ul className="mt-3 divide-y divide-border">
            {errors.map((e) => (
              <li key={e.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-medium">{e.area}</p><time dateTime={e.createdAt.toISOString()} className="text-xs text-text-muted">{when.format(e.createdAt)}</time></div>
                <p className="mt-1 break-words whitespace-pre-wrap text-text-secondary">{e.message}</p>
                {e.digest ? <p className="mt-1 text-xs break-all text-text-muted">Reference: {e.digest}</p> : null}
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-[0.9375rem] text-text-muted">No errors have been logged.</p>}
        {starts.length ? (
          <details className="mt-2 border-t border-border">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Starts and background work</summary>
            <ul className="space-y-1 pb-1 font-mono text-xs break-words text-text-muted">{starts.map((line, i) => <li key={i}>{line}</li>)}</ul>
          </details>
        ) : null}
      </section>
    </div>
  );
}
