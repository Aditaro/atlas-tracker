import { BankImportForm } from "@/components/finance/bank-import-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getAccounts } from "@/lib/queries/finance";

export const metadata = { title: "Import statement" };

export default async function ImportStatementPage() {
  const user = await requireUser();
  const accounts = await getAccounts(user.id);
  return (
    <div>
      <ModuleHeader module="finance" title="Import statement" back={{ href: "/finance", label: "Money" }} />
      <p className="mt-1 text-sm text-text-muted">
        Export a CSV from your bank or UPI app and pick it here. You&apos;ll see what will be added first;
        importing the same file twice adds nothing new. Dates like 03/04/2026 are read day first.
      </p>
      <BankImportForm accounts={accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))} />
    </div>
  );
}
