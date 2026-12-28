import { ActButton } from "@/components/ui/act-button";

/** Closing keeps an account's history. Deleting is only for one with no entries; the server says so otherwise. */
export function ArchiveAccount({ id, name, archived }: { id: string; name: string; archived: boolean }) {
  const url = `/api/finance/accounts/${id}`;
  return (
    <>
      <ActButton icon={archived ? "restore" : "archive"} url={`${url}${archived ? "?restore=1" : ""}`} method="DELETE" goTo="/finance/accounts" aria-label={`${archived ? "Reopen" : "Close"} ${name}`}>{archived ? "Reopen this account" : "Close this account"}</ActButton>
      <ActButton icon="delete" url={`${url}?forever=1`} method="DELETE" ask={`Delete “${name}”? Its regular payments go too.`} goTo="/finance/accounts" aria-label={`Delete ${name}`}>Delete for good</ActButton>
    </>
  );
}
