import { ActButton } from "@/components/ui/act-button";

/** Closing keeps an account's history. Deleting is only for one with no entries; the server says so otherwise. */
export function ArchiveAccount({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const url = `/api/finance/accounts/${id}`;
  return (
    <div className="mt-6 space-y-2">
      <ActButton url={`${url}${archived ? "?restore=1" : ""}`} method="DELETE" goTo="/finance/accounts">{archived ? "Reopen this account" : "Close this account"}</ActButton>
      <p className="text-xs text-text-muted">{archived ? "It will count towards net worth again." : "Its history stays. It drops out of net worth and the pickers."}</p>
      <ActButton url={`${url}?forever=1`} method="DELETE" ask={`Delete ${name} and its regular payments?`} goTo="/finance/accounts" aria-label={`Delete ${name}`}>Delete for good</ActButton>
    </div>
  );
}
