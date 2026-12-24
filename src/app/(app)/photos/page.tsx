import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { PhotoTile, Timelapse, UploadPhoto } from "@/components/media-files/photo-forms";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { db } from "@/db";
import { dailyPhotos } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { dayStreak } from "@/lib/day-streak";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Daily photo" };

export default async function PhotosPage({ searchParams }: { searchParams: Promise<{ series?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const { series } = await searchParams;
  const all = await db.select({ id: dailyPhotos.id, fileId: dailyPhotos.fileId, date: dailyPhotos.date, series: dailyPhotos.series, caption: dailyPhotos.caption }).from(dailyPhotos).where(eq(dailyPhotos.userId, user.id)).orderBy(desc(dailyPhotos.date));
  const names = [...new Set(all.map((p) => p.series).filter((s): s is string => !!s))].sort();
  const shown = series ? all.filter((p) => p.series === series) : all;
  const run = dayStreak(all.map((p) => p.date), today);
  return (
    <div>
      <ModuleHeader module="photos" />
      <p className="mt-1 text-sm text-text-muted">One photo a day, optionally in a series. Played back oldest to newest it becomes a timelapse.</p>
      {all.length ? <p className="mt-2 text-sm font-medium text-spark">{run.current > 1 ? `${run.current} days in a row${run.best > run.current ? ` · best ${run.best}` : " · your best yet"}` : "A photo today and tomorrow starts a run"}</p> : null}
      <Card className="mt-4"><UploadPhoto today={today} series={names} hasToday={all.some((p) => p.date === today)} last={all[0]?.series ?? null} /></Card>
      {names.length ? (
        <nav className="mt-4 flex flex-wrap gap-2 text-sm" aria-label="Series">
          <Link href="/photos" className={`rounded-full border inline-flex min-h-11 items-center px-3.5 ${!series ? "border-accent text-accent" : "border-border"}`}>All</Link>
          {names.map((n) => <Link key={n} href={`/photos?series=${encodeURIComponent(n)}`} className={`rounded-full border inline-flex min-h-11 items-center px-3.5 ${series === n ? "border-accent text-accent" : "border-border"}`}>{n}</Link>)}
        </nav>
      ) : null}
      {shown.length ? (
        <>
          <Card className="mt-4"><Timelapse key={series ?? "all"} frames={[...shown].reverse().map((p) => ({ fileId: p.fileId, date: p.date }))} /></Card>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{shown.map((p) => <PhotoTile key={p.id} {...p} />)}</div>
        </>
      ) : <p className="py-8 text-center text-sm text-text-muted">No photos yet.</p>}
    </div>
  );
}
