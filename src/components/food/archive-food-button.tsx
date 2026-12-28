import { ActButton } from "@/components/ui/act-button";

/** Archiving hides a food and keeps the days you ate it. Deleting takes it off those days too, so it asks first. */
export function ArchiveFoodButton({ foodId, name, notes, archived }: { foodId: string; name: string; notes: string | null; archived: boolean }) {
  const url = `/api/food/foods/${foodId}`;
  return (
    <>
      <ActButton icon={archived ? "restore" : "archive"} url={`${url}${archived ? "?restore=1" : ""}`} method="DELETE" goTo="/food/foods" aria-label={`${archived ? "Restore" : "Archive"} ${name}`}>{archived ? "Restore" : "Archive"}</ActButton>
      <ActButton icon="delete" url={`${url}?forever=1`} method="DELETE" ask={`Delete “${name}”? It also goes from every day you logged it.`} preview={notes} goTo="/food/foods" aria-label={`Delete ${name}`}>Delete for good</ActButton>
    </>
  );
}
