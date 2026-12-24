import { TransactionForm } from "@/components/finance/transaction-form";
import { ModuleHeader } from "@/components/module-scaffold";
import { requireUser } from "@/lib/auth";
import { getAccounts, getCategoriesByUse, getMoneyTags } from "@/lib/queries/finance";
import { decimalsForCurrency, toDecimalString } from "@/lib/money";
import { addMonths } from "@/lib/dates";
import { getMoneySnapshot } from "@/lib/queries/today-extras";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Record money" };

export default async function NewTransactionPage({ searchParams }: { searchParams: Promise<{ pay?: string }> }) {
  const user = await requireUser();
  const today = userToday(user.timezone);
  const [accounts, categories, tagIdeas] = await Promise.all([
    getAccounts(user.id),
    // Ranked by what you have used in the last three months, so the chips you
    // want are the ones you can see without scrolling.
    getCategoriesByUse(user.id, addMonths(today, -3)),
    getMoneyTags(user.id),
  ]);

  const { pay } = await searchParams;
  const card = pay ? (await getMoneySnapshot(user.id, today, user.currency)).accounts.find((a) => a.id === pay && a.type === "credit_card") : undefined;
  const bank = ["checking", "savings", "cash"].map((type) => accounts.find((a) => a.type === type && !a.archived)).find(Boolean);
  // Paying a card moves money; it was already counted as spending when you used the card.
  const initial = card && bank ? { kind: "transfer" as const, accountId: bank.id, toAccountId: card.id, amount: card.balanceMinor < 0 ? toDecimalString(-card.balanceMinor, decimalsForCurrency(user.currency)) : "", note: `${card.name} bill` } : undefined;
  return (
    <div>
      <ModuleHeader
        module="finance"
        title={card ? "Pay card" : "Record money"}
        back={{ href: "/finance", label: "Money" }}
      />
      <TransactionForm
        accounts={accounts}
        categories={categories}
        today={today}
        currency={user.currency}
        initial={initial}
        tagIdeas={tagIdeas}
      />
    </div>
  );
}
