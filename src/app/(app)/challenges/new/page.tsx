import { ChallengeForm } from "@/components/challenges/challenge-form";
import Link from "next/link";
import { ArrowLeft, Flame } from "lucide-react";

export const metadata = { title: "New challenge" };

export default async function NewChallengePage({
  searchParams,
}: {
  searchParams: Promise<{ example?: string | string[] }>;
}) {
  const { example } = await searchParams;
  return <div>
    <Link href="/challenges" className="inline-flex h-10 items-center gap-1 text-sm text-text-muted hover:text-text"><ArrowLeft className="size-4" />Challenges</Link>
    <header className="flex items-center gap-2 pb-1"><Flame className="size-5 text-accent" aria-hidden /><h1 className="font-display text-3xl font-bold">New challenge</h1></header>
    <ChallengeForm example={typeof example === "string" ? example : undefined} />
  </div>;
}
