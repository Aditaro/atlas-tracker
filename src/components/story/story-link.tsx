import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { ActButton } from "@/components/ui/act-button";

/** Home's way into the story, only when there is something new to open. */
export function StoryLink({ title, detail, dismiss }: { title: string; detail: string; dismiss?: boolean }) {
  return (
    <div className="flex items-center gap-1 rounded-card bg-surface pr-2">
      <Link href="/story" className="press flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-card px-4 py-3 hover:bg-surface-2">
        <BookOpen className="size-5 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-text-muted">{detail}</span></span>
        {dismiss ? null : <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />}
      </Link>
      {dismiss ? <ActButton url="/api/story" method="POST" body={{ action: "choose", story: "off" }} said="You can start one from Review">Not now</ActButton> : null}
    </div>
  );
}
