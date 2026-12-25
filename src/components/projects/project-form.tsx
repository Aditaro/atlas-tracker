"use client";

import { useProjectForm, type ProjectFormInitial } from "@/components/projects/use-projects";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

export function ProjectForm({ initial }: { initial?: ProjectFormInitial }) {
  const { values, set, error, pending, submit } = useProjectForm(initial);
  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <Card className="space-y-4">
        <label className="block text-sm text-text-secondary">Project
          <input required autoFocus={!initial} maxLength={80} value={values.name} onChange={(e) => set("name", e.target.value)} placeholder="Build a standing desk" className={INPUT_CLASS} />
        </label>
        <label className="block text-sm text-text-secondary">What it&rsquo;s for (optional)
          <textarea rows={3} maxLength={2000} value={values.description} onChange={(e) => set("description", e.target.value)} className={`${INPUT_CLASS} h-auto py-2`} />
        </label>
        <label className="block text-sm text-text-secondary">Deadline (optional)
          <input type="date" value={values.dueOn} onChange={(e) => set("dueOn", e.target.value)} className={INPUT_CLASS} />
        </label>
      </Card>
      <FormError error={error} />
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending || !values.name.trim()}>{pending ? "Saving…" : initial ? "Save changes" : "Start project"}</Button>
    </form>
  );
}
