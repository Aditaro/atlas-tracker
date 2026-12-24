import { ActButton } from "@/components/ui/act-button";

/** Archiving hides a food and keeps the days you ate it. Deleting takes it off those days too, so it asks first. */
export function ArchiveFoodButton({ foodId, name, archived }: { foodId: string; name: string; archived: boolean }) {
  const url = `/api/food/foods/${foodId}`;
  return (
    <>
      <ActButton url={`${url}${archived ? "?restore=1" : ""}`} method="DELETE" goTo="/food/foods">{archived ? "Restore" : "Archive"}</ActButton>
      <ActButton url={`${url}?forever=1`} method="DELETE" ask="Delete it, and from the days you ate it?" goTo="/food/foods" aria-label={`Delete ${name}`}>Delete for good</ActButton>
    </>
  );
}
