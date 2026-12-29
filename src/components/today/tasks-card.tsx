import Link from "next/link";
import { CheckSquare } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { TodayTask } from "@/lib/queries/today-extras";

export function TodayTasksCard({ tasks, today }: { tasks: TodayTask[]; today: string }) {
  return <Card><CardHeader title="Tasks" icon={CheckSquare} accent="tasks" action={<Link href="/tasks" className="tap text-xs text-accent hover:underline">Open</Link>} />
    {tasks.length ? <ul className="divide-y divide-border">{tasks.map((task) => <li key={task.id}><Link href={`/tasks/${task.id}`} className="flex items-center gap-3 py-2.5 hover:text-text"><span className="size-2 shrink-0 rounded-full bg-tasks" aria-hidden /><span className="min-w-0 flex-1 truncate text-sm">{task.title}</span><span className="shrink-0 text-xs text-text-muted">{task.scheduledFor < today ? "Late" : "Today"}</span></Link></li>)}</ul> : <div className="flex items-center justify-between gap-3"><p className="text-sm text-text-secondary">Nothing scheduled for today.</p><Link href="/tasks/new" className={buttonVariants({ variant: "surface", size: "sm" })}>Add task</Link></div>}
  </Card>;
}
