import { notFound } from "next/navigation";
import { ActButton } from "@/components/ui/act-button";
import { TransactionForm } from "@/components/finance/transaction-form";
import { Money } from "@/components/finance/money-figure";
import { ModuleHeader } from "@/components/module-scaffold";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { addMonths, shortDate } from "@/lib/dates";
import { directionOf } from "@/lib/finance/shared";
import {
  getAccounts,
  getCategoriesByUse,
  getMoneyTags,
  getTransaction,
  getTransferLegs,
} from "@/lib/queries/finance";
import { decimalsForCurrency, toDecimalString } from "@/lib/money";
import { userToday } from "@/lib/queries/today";

export const metadata = { title: "Transaction" };

/**
 * A transaction is small enough that its detail view IS its edit form. There
 * is nothing to read about a ₹649 Netflix charge that the fields don't say.
 */
export default async function TransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  // A mistyped URL is a 404, not a 500 from a uuid cast.
  if (!isUuid(id)) notFound();
  const today = userToday(user.timezone);

  const transaction = await getTransaction(user.id, id);
  if (!transaction) notFound();

  const [accounts, categories, legs, tagIdeas] = await Promise.all([
    getAccounts(user.id, { includeArchived: true }),
    getCategoriesByUse(user.id, addMonths(today, -3)),
    transaction.transferGroupId
      ? getTransferLegs(user.id, transaction.transferGroupId)
      : Promise.resolve([]),
    getMoneyTags(user.id),
  ]);

  const isTransfer = Boolean(transaction.transferGroupId);
  const other = legs.find((leg) => leg.id !== transaction.id);
  /*
   * Which side is which is decided by the SIGN, not by which row you clicked.
   * Opening the +₹50,000 leg used to label its account "From" and the other
   * "To" — backwards, and contradicted by the card directly above it.
   */
  const fromLeg = legs.find((leg) => leg.amountMinor < 0);
  const toLeg = legs.find((leg) => leg.amountMinor > 0);
  const name = isTransfer
    ? `${fromLeg?.accountName ?? transaction.accountName} to ${toLeg?.accountName ?? other?.accountName ?? "another account"}`
    : transaction.payee ?? transaction.categoryName ?? `Transaction on ${transaction.date}`;

  return (
    <div>
      <ModuleHeader
        module="finance"
        title={isTransfer ? "Transfer" : "Transaction"}
        back={{ href: "/finance", label: "Money" }}
        actions={<ActButton icon="delete" url={`/api/finance/transactions/${transaction.id}`} method="DELETE" goTo="/finance" ask={isTransfer ? `Delete “${name}”? Both sides go, and both balances are restored.` : `Delete “${name}”? The balance is restored; any investment entry made with it goes too.`} preview={transaction.note} aria-label={`Delete ${name}`}>Delete</ActButton>}
      />

      {isTransfer ? (
        <Card className="mt-4">
          <p className="text-sm text-text-secondary">
            Both sides of this transfer move together. Changing the amount or
            the date here changes them on the other side too — a transfer that
            disagrees with itself would invent money out of nowhere.
          </p>
          {other ? (
            <p className="mt-2 text-sm">
              The other side:{" "}
              <span className="font-medium">{other.accountName}</span>{" "}
              <Money minor={other.amountMinor} currency={user.currency} />{" "}
              <span className="text-text-muted">
                on {shortDate(other.date, { relativeTo: today })}
              </span>
            </p>
          ) : null}
        </Card>
      ) : null}

      <TransactionForm
        accounts={accounts}
        categories={categories}
        today={today}
        currency={user.currency}
        /*
         * Every edit locks the kind, not just transfers. A transfer is a PAIR
         * of rows and the other two are one, so turning an expense into a
         * transfer is a delete and a re-entry. Offering the tab meant picking
         * "Moved" on a ₹649 charge, seeing the form become a transfer, saving,
         * getting a 200 — and the row staying exactly the expense it was.
         */
        lockedKind
        tagIdeas={tagIdeas}
        initial={{
          id: transaction.id,
          kind: isTransfer ? "transfer" : directionOf(transaction.amountMinor),
          date: transaction.date,
          amount: toDecimalString(Math.abs(transaction.amountMinor), decimalsForCurrency(user.currency)),
          accountId: isTransfer
            ? (fromLeg?.accountId ?? transaction.accountId)
            : transaction.accountId,
          toAccountId: toLeg?.accountId,
          payee: transaction.payee ?? "",
          categoryId: transaction.categoryId,
          note: transaction.note ?? "",
          tags: transaction.tags.join(", "),
        }}
      />
    </div>
  );
}
