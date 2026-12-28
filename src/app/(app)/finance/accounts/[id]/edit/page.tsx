import { notFound } from "next/navigation";
import { AccountForm } from "@/components/finance/account-form";
import { ArchiveAccount } from "@/components/finance/archive-account";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { LIABILITY_TYPES } from "@/lib/finance/shared";
import { getAccounts } from "@/lib/queries/finance";
import { decimalsForCurrency, toDecimalString } from "@/lib/money";

export const metadata = { title: "Edit account" };

export default async function EditAccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;

  const accounts = await getAccounts(user.id, { includeArchived: true });
  const account = accounts.find((a) => a.id === id);
  if (!account) notFound();

  // The form asks "what do you owe" on a liability and flips the sign, so the
  // stored negative has to be flipped back to fill the field.
  const opening = LIABILITY_TYPES.has(account.type)
    ? -account.openingBalanceMinor
    : account.openingBalanceMinor;

  return (
    <div>
      <ModuleHeader
        module="finance"
        title={account.name}
        back={{ href: "/finance/accounts", label: "Accounts" }}
        actions={<ArchiveAccount id={account.id} name={account.name} archived={account.archived} />}
      />
      <AccountForm
        currency={account.currency}
        initial={{
          id: account.id,
          name: account.name,
          type: account.type,
          opening: opening === 0 ? "" : toDecimalString(opening, decimalsForCurrency(account.currency)),
          minimum: account.keepMinimumMinor ? toDecimalString(account.keepMinimumMinor, decimalsForCurrency(account.currency)) : "",
        }}
      />
      <p className="mt-4 text-xs text-text-muted">{account.archived ? "This account is closed. Reopening it counts it towards net worth again." : "Closing an account keeps its history, and takes it out of net worth and the pickers."}</p>
    </div>
  );
}
