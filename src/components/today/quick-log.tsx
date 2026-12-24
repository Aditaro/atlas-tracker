import Link from "next/link";
import { Apple, Camera, CheckSquare, Dumbbell, Film, Mic, NotebookPen, Wallet } from "lucide-react";

/** The things people open the app to log, one tap from the top. Everything else is behind the plus. */
export function QuickLog({ today }: { today: string }) {
  const items = [
    { href: "/finance/new", label: "Money", icon: Wallet, tone: "money" },
    { href: `/notes/new?kind=journal&date=${today}`, label: "Journal", icon: NotebookPen, tone: "mind" },
    { href: "/fitness/new", label: "Workout", icon: Dumbbell, tone: "body" },
    { href: "/food/log", label: "Food", icon: Apple, tone: "body" },
    { href: "/tasks/new", label: "Task", icon: CheckSquare, tone: "tasks" },
    { href: "/photos", label: "Photo", icon: Camera, tone: "life" },
    { href: "/voice", label: "Voice", icon: Mic, tone: "mind" },
    { href: "/media", label: "Media", icon: Film, tone: "life" },
  ];
  return (
    <nav aria-label="Log something">
      <ul className="grid grid-cols-4 gap-2">
        {items.map(({ href, label, icon: Icon, tone }) => (
          <li key={label}>
            <Link href={href} className="press flex h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-card bg-surface text-xs text-text-secondary">
              <Icon className="size-5" style={{ color: `var(--f-${tone})` }} aria-hidden />{label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
