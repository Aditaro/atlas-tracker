"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAct } from "@/components/ui/use-act";
import { newId } from "@/lib/ids";

export type ProjectFormInitial = { id: string; name: string; description: string | null; dueOn: string | null };

export function useProjectForm(initial?: ProjectFormInitial) {
  const router = useRouter();
  const { act, error, pending } = useAct();
  const [id] = useState(() => initial?.id ?? newId());
  const [values, setValues] = useState({ name: initial?.name ?? "", description: initial?.description ?? "", dueOn: initial?.dueOn ?? "" });
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = { name: values.name, description: values.description || null, dueOn: values.dueOn || null };
    void act(initial ? `/api/projects/${id}` : "/api/projects", initial ? "PATCH" : "POST", initial ? body : { id, ...body }, () => router.replace(`/projects/${id}`));
  }
  return { values, set: (key: keyof typeof values, value: string) => setValues((v) => ({ ...v, [key]: value })), error, pending, submit };
}

/** Type a task and it is in the project. Anything more, like a day, is on the task's own page. */
export function useNewTask(projectId: string) {
  const { act, error, pending } = useAct();
  const [title, setTitle] = useState("");
  const [id, setId] = useState(newId); // kept until it saves, so a double tap adds one
  function submit(event: React.FormEvent) {
    event.preventDefault();
    void act("/api/tasks", "POST", { id, title, projectId }, () => { setTitle(""); setId(newId()); });
  }
  return { title, setTitle, error, pending, submit };
}

export function useAddExisting(projectId: string, kind: "task" | "goal") {
  const { act, error, pending } = useAct();
  return { add: (id: string) => void act(`/api/projects/${projectId}/items`, "PUT", { kind, id, on: true }), error, pending };
}
