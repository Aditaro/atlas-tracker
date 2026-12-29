"use client";

import { useGoalActions } from "@/components/goals/use-goal-actions";
import { Button } from "@/components/ui/button";
import { confirmFirst } from "@/components/ui/confirm";

const STATUSES = [["active", "Active"], ["paused", "Paused"], ["achieved", "Achieved"], ["abandoned", "Abandoned"]] as const;

/** Lifecycle controls. Changing status never touches the records the goal measures. */
export function GoalActions({ id, title, status }: { id: string; title: string; status: string }) {
  const { error, pending, setStatus, remove } = useGoalActions(id);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <select aria-label={`Status of ${title}`} value={status} disabled={pending} onChange={(e) => setStatus(e.target.value)} className="h-11 rounded-lg border border-border bg-surface-2 px-2 text-sm">
        {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
      <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={async () => { if (await confirmFirst(`Delete “${title}”? Its notes, check-ins and milestones go too; your records stay.`)) remove(); }}>Delete</Button>
      {error ? <span role="alert" className="text-xs text-critical">{error}</span> : null}
    </div>
  );
}
