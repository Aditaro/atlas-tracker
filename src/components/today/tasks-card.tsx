import Link from "next/link";
import { CheckSquare } from "lucide-react";
import { CardHeader } from "@/components/ui/card";
import { Row, Rows } from "@/components/ui/rows";
import type { TodayTask } from "@/lib/queries/today-extras";

export function TodayTasksCard({ tasks, today }: { tasks: TodayTask[]; today: string }) {
  return (
    <section aria-label="Tasks">
      <CardHeader title="Tasks" icon={CheckSquare} accent="tasks" action={<Link href="/tasks" className="tap text-[0.8125rem] text-accent hover:underline">Open</Link>} />
      <Rows>{tasks.map((task) => <Row key={task.id} href={`/tasks/${task.id}`} title={task.title} end={<span className={`text-[0.8125rem] font-normal ${task.scheduledFor < today ? "text-warn" : "text-text-muted"}`}>{task.scheduledFor < today ? "Late" : "Today"}</span>} />)}</Rows>
    </section>
  );
}
