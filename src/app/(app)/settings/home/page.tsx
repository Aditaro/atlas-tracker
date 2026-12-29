import { ModuleHeader } from "@/components/module-scaffold";
import { HomePartsForm } from "@/components/today/home-parts-form";
import { requireUser } from "@/lib/auth";
import { getHomeParts } from "@/lib/queries/home";

export const metadata = { title: "What's on Home" };

export default async function HomePartsPage() {
  const user = await requireUser();
  return (
    <div>
      <ModuleHeader title="What's on Home" back={{ href: "/", label: "Home" }} />
      <p className="mt-1 mb-3 max-w-[38rem] text-[0.9375rem] text-pretty text-text-secondary">Taking something off only hides it here. It carries on everywhere else, and you can add it again any time.</p>
      <HomePartsForm saved={await getHomeParts(user.id)} />
    </div>
  );
}
