import { AccountForm } from "@/components/finance/account-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "New account" };

export default async function NewAccountPage() {
  const user = await requireUser();
  return (
    <div>
      <ModuleHeader
        module="finance"
        title="New account"
        back={{ href: "/finance/accounts", label: "Accounts" }}
      />
      <AccountForm currency={user.currency} />
    </div>
  );
}
