import Link from "next/link";
import { Plus } from "lucide-react";
import { FoodList } from "@/components/food/food-list";
import { ModuleHeader } from "@/components/module-scaffold";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getFoods } from "@/lib/queries/nutrition";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "My foods" };

export default async function FoodsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const showArchived = (await searchParams).archived === "1";
  const user = await requireUser();
  const today = userToday(user.timezone);
  const foods = await getFoods(user.id, { includeArchived: showArchived });

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <ModuleHeader
          module="food"
          title="My foods"
          back={{ href: "/food/log", label: "Track food" }}
        />
        <Link
          href="/food/new"
          className={buttonVariants({ variant: "primary", size: "sm" }) + " mt-3"}
        >
          <Plus className="size-4" />
          New
        </Link>
      </div>

      {/* Tapping a food here logs it — this doubles as the "log something"
          screen, which is why it is the destination from /food. */}
      <FoodList foods={foods} date={today} logging />

      {/* Without this, archiving a food removes it from the only list that
          could bring it back. */}
      <p className="mt-6 text-center text-xs text-text-muted">
        <Link
          href={showArchived ? "/food/foods" : "/food/foods?archived=1"}
          className="underline"
        >
          {showArchived ? "Hide archived foods" : "Show archived foods"}
        </Link>
      </p>
    </div>
  );
}
