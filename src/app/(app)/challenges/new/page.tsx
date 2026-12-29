import { ModuleHeader } from "@/components/module-scaffold";
import { ChallengeForm } from "@/components/challenges/challenge-form";

export const metadata = { title: "New challenge" };

export default async function NewChallengePage({
  searchParams,
}: {
  searchParams: Promise<{ example?: string | string[] }>;
}) {
  const { example } = await searchParams;
  return <div>
    <ModuleHeader title="New challenge" back={{ href: "/challenges", label: "Challenges" }} />
    <ChallengeForm example={typeof example === "string" ? example : undefined} />
  </div>;
}
