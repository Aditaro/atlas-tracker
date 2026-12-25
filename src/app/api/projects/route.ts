import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { newId } from "@/lib/ids";
import { projectInputSchema } from "@/lib/projects";
import { ownsProject } from "@/lib/queries/tasks";

/** Start a project. The client's id makes a retry land on the same one. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = projectInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the project", detail: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { name, description, dueOn } = parsed.data, id = parsed.data.id ?? newId();
  const [row] = await db.insert(projects).values({ id, userId: user.id, name, description: description || null, dueOn: dueOn || null }).onConflictDoNothing().returning({ id: projects.id });
  if (row) return NextResponse.json({ id }, { status: 201 });
  return (await ownsProject(user.id, id)) ? NextResponse.json({ id, replayed: true }) : NextResponse.json({ error: "Could not create project" }, { status: 409 });
}
