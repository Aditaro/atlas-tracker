"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { LIABILITY_TYPES, type AccountType } from "@/lib/finance/shared";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, parseMoney, parseMoneyOrNull } from "@/lib/money";

export type AccountFormValues = {
  id?: string;
  name: string;
  type: AccountType;
  /** What the user typed. Sign is derived from the type — see below. */
  opening: string;
  /** What the user typed; blank = no minimum to keep. */
  minimum?: string;
};

/** What the account form holds, and saving it. */
export function useAccountForm({ currency, initial }: { currency: string; initial?: AccountFormValues }) {
  const router = useRouter();
  const editing = Boolean(initial?.id);
  const decimals = decimalsForCurrency(currency);

  const [values, setValues] = useState<AccountFormValues>(
    initial ?? { name: "", type: "checking", opening: "" },
  );
  const [id] = useState(() => initial?.id ?? newId());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isLiability = LIABILITY_TYPES.has(values.type);

  /*
   * A card you owe ₹18,742 on is stored as −1874200, so that summing every
   * balance gives net worth without a rule about which types to subtract. The
   * form asks "what do you owe" and flips the sign here, so nobody has to type
   * a minus to describe a debt.
   */
  const openingMinor = useMemo(() => {
    if (values.opening.trim() === "") return 0;
    const parsed = parseMoney(values.opening, { decimals });
    if (!parsed.ok) return null;
    return isLiability ? -parsed.minor : parsed.minor;
  }, [values.opening, decimals, isLiability]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (openingMinor === null) {
      setError("That isn't an amount");
      return;
    }
    const minimumMinor = values.minimum?.trim() && !isLiability ? parseMoneyOrNull(values.minimum, { decimals }) : null;
    if (values.minimum?.trim() && !isLiability && (minimumMinor === null || minimumMinor <= 0)) {
      setError("The minimum to keep isn't an amount");
      return;
    }

    setPending(true);
    setError(null);

    const response = await jsonRequest(
      editing ? `/api/finance/accounts/${id}` : "/api/finance/accounts",
      editing ? "PATCH" : "POST",
      {
        id,
        name: values.name,
        type: values.type,
        openingBalanceMinor: openingMinor,
        keepMinimumMinor: minimumMinor,
      },
    );

    if (response.ok) {
      router.push("/finance/accounts");
      router.refresh();
      return;
    }

    setError(response.body?.error ?? "That didn't save. Check your connection.");
    setPending(false);
  }

  return { editing, values, setValues, isLiability, openingMinor, error, pending, onSubmit };
}
