import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getExercises } from "@/lib/queries/fitness";

/**
 * Search the catalogue, for the mid-session exercise picker.
 *
 * Server-side because the catalogue is 1,300 rows — shipping a client-side
 * index to the phone would cost most of a megabyte for a list you scroll once.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const rows = await getExercises(user.id, {
    search: params.get("search") ?? undefined,
    equipment: params.get("equipment") ?? undefined,
    bodyPart: params.get("bodyPart") ?? undefined,
    limit: 30,
  });

  return NextResponse.json(rows);
}
