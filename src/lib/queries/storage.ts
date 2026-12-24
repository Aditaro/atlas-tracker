import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import type { DateString } from "@/lib/dates";
import type { StorageKind } from "@/lib/storage";

export type StoredRow = {
  id: string;
  title: string;
  finishedOn: DateString;
  detail: string;
};

/** Storage is a read-time view. No finished flags or archive copies are written. */
function stored(userId: string, timezone: string, today: DateString) {
  return sql`
    with settings as (
      select coalesce((select storage_days from user_preferences where user_id = ${userId}), 30) as days
    ), finished as (
      select 'tasks' as kind, t.id, t.title,
        (t.completed_at at time zone ${timezone})::date as finished_on, 'Done' as detail
      from tasks t
      where t.user_id = ${userId} and t.status = 'done' and t.completed_at is not null
      union all
      select 'goals', g.id, g.title,
        (g.updated_at at time zone ${timezone})::date,
        case g.status when 'achieved' then 'Reached' else 'Stopped' end
      from goals g
      where g.user_id = ${userId} and g.status in ('achieved', 'abandoned')
      union all
      select 'challenges', c.id, c.name,
        coalesce(a.ended_on, (a.updated_at at time zone ${timezone})::date),
        case a.outcome when 'completed' then 'Completed' when 'failed' then 'Failed' else 'Stopped' end
      from challenges c
      join lateral (
        select ended_on, updated_at, outcome from challenge_attempts a
        where a.challenge_id = c.id order by a.attempt_no desc limit 1
      ) a on true
      where c.user_id = ${userId}
        and not exists (
          select 1 from challenge_attempts running
          where running.challenge_id = c.id and running.outcome = 'in_progress'
        )
      union all
      select 'ideas', i.id, i.title,
        (i.updated_at at time zone ${timezone})::date,
        case i.status when 'built' then 'Built' else 'Shelved' end
      from ideas i
      where i.user_id = ${userId} and i.status in ('shelved', 'built')
      union all
      select 'habits', h.id, h.name,
        (h.updated_at at time zone ${timezone})::date, 'Archived'
      from habits h
      where h.user_id = ${userId} and h.archived
    ), stored as (
      select f.* from finished f cross join settings s
      where f.kind = 'habits'
        or (s.days <> 0 and f.finished_on < ${today}::date - (s.days - 1))
    )
  `;
}

export async function getStorageCounts(
  userId: string,
  timezone: string,
  today: DateString,
): Promise<Record<StorageKind, number>> {
  const rows = await db.execute<{ kind: StorageKind; count: number }>(sql`
    ${stored(userId, timezone, today)}
    select kind, count(*)::int as count from stored group by kind
  `);
  const counts: Record<StorageKind, number> = { tasks: 0, goals: 0, challenges: 0, ideas: 0, habits: 0 };
  for (const row of rows) counts[row.kind] = Number(row.count);
  return counts;
}

export async function getStored(
  userId: string,
  timezone: string,
  today: DateString,
  kind: StorageKind,
  { q = "", limit }: { q?: string; limit?: number } = {},
): Promise<StoredRow[]> {
  const term = q.trim();
  const pattern = `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  return db.execute<StoredRow>(sql`
    ${stored(userId, timezone, today)}
    select id::text as id, title, finished_on::text as "finishedOn", detail
    from stored
    where kind = ${kind} and (${term.length === 0} or title ilike ${pattern})
    order by finished_on desc, id desc
    ${limit === undefined ? sql`` : sql`limit ${Math.max(0, Math.floor(limit))}`}
  `);
}
