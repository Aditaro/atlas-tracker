"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { newId } from "@/lib/ids";

export function useSpecialDayForm() {
  const router = useRouter();
  const [kind, setKind] = useState("birthday");
  const [name, setName] = useState("");
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);
  const [year, setYear] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await jsonRequest("/api/special-days", "POST", { id: newId(), kind, name, month, day, year: year ? Number(year) : null });
    if (res.ok) { setName(""); setYear(""); setError(null); router.refresh(); }
    else setError(res.status === 409 ? "You already have one with that name." : "Check the date and try again.");
  }

  return { kind, setKind, name, setName, month, setMonth, day, setDay, year, setYear, error, submit };
}
