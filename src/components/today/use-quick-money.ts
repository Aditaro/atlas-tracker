"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { jsonRequest } from "@/lib/api-client";
import { shortDate } from "@/lib/dates";
import { accountFor, readMoney, withoutSource } from "@/lib/finance/say";
import type { AccountType } from "@/lib/finance/shared";
import { newId } from "@/lib/ids";
import { decimalsForCurrency, formatMoney, parseMoneyOrNull } from "@/lib/money";
import type { MoneyChoices } from "@/lib/queries/investments";

export type QuickAccount = { id: string; name: string; type: AccountType };

/** Where it came from, the way you'd say it. Several banks answer to one name; the first is the one used. */
function sources(accounts: QuickAccount[], bankName: string) {
  const of = (...types: AccountType[]) => accounts.filter((a) => types.includes(a.type));
  const bank = of("checking", "savings")[0], cards = of("credit_card"), cash = of("cash")[0];
  const known = [
    ...(bank ? [{ id: bank.id, label: bankName }] : []),
    ...cards.map((c) => ({ id: c.id, label: cards.length > 1 ? c.name : "Card" })),
    ...(cash ? [{ id: cash.id, label: "Cash" }] : []),
  ];
  return known.length ? known : accounts.map((a) => ({ id: a.id, label: a.name }));
}
/** An account to start when you name a kind you haven't added. */
const START = { bank: { name: "Bank", type: "checking" }, card: { name: "Card", type: "credit_card" }, cash: { name: "Cash", type: "cash" } } as const;

export const MODES = { spent: "Spent", invested: "Invested", received: "Received" } as const;
export type Mode = keyof typeof MODES;

/** What you typed, what it was understood as, and saving it. */
export function useQuickMoney({ accounts, choices, today, currency, only }: { accounts: QuickAccount[]; choices: MoneyChoices; today: string; currency: string; only?: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(only ?? "spent");
  // Spending and money coming in are one line, said your way; investing is an amount and a name.
  const [line, setLine] = useState("");
  const [amount, setAmount] = useState("");
  const [fund, setFund] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [budget, setBudget] = useState<string | null>(null);
  const [into, setInto] = useState(choices.investments[0]?.id ?? "");
  const [accountId, setAccountId] = useState("");
  // Fixed until a save succeeds, so pressing twice or retrying can only ever record one entry.
  const [entryId, setEntryId] = useState(newId);
  // Kept for as long as this form is open, so two quick entries start one account between them.
  const [starts] = useState(() => ({ bank: newId(), card: newId(), cash: newId() }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState("");

  // Money comes in to a bank, and goes into investments from one. Only spending can be on a card.
  const from = mode === "spent" ? sources(accounts, "Salary") : sources(accounts.filter((a) => a.type !== "credit_card"), "Bank");
  const names = accounts.map((a) => a.name), said = readMoney(mode === "invested" ? "" : line, today, names);
  const meant = said.source && accountFor(said.source, accounts);
  // Said "card" without having one, or this is the first entry ever: it is started when you save.
  const starting = said.source ? (meant ? null : said.source.kind ?? "bank") : from.length ? null : "cash";
  const chosen = starting ? "" : meant?.id ?? from.find((f) => f.id === accountId)?.id ?? from[0].id;
  const naming = mode === "invested" && !choices.investments.some((i) => i.id === into);
  // Naming a budget in the line counts towards it, unless you pick another.
  const towards = mode === "spent" ? budget ?? [...choices.budgets].sort((a, b) => b.name.length - a.name.length).find((b) => ` ${said.what.toLowerCase()} `.includes(` ${b.name.toLowerCase()} `))?.id ?? "" : "";
  const allTags = [...new Set([...said.tags, ...tags])];
  const amountMinor = parseMoneyOrNull((mode === "invested" ? amount : said.amount) ?? "", { decimals: decimalsForCurrency(currency) });
  /** The line read back to you, so a wrong guess shows before you save. */
  const readBack = [
    amountMinor ? formatMoney(amountMinor, { currency }) : "How much?",
    said.what,
    starting && !said.source ? "" : `${mode === "spent" ? "from" : "into"} ${starting ? `${START[starting].name} (new)` : from.find((f) => f.id === chosen)?.label ?? meant?.name}`,
    said.date === today ? "" : shortDate(said.date, { relativeTo: today }),
    ...allTags.map((t) => `#${t}`),
  ].filter(Boolean).join(" · ");

  function pickMode(next: Mode) {
    setMode(next); setError(null); setSaved("");
  }
  /** Picking an account wins over the one named in the line. */
  function pickAccount(id: string) {
    setAccountId(id); setLine((l) => withoutSource(l, names));
  }
  const pickBudget = (id: string) => setBudget(id === towards ? "" : id);
  const toggleTag = (tag: string) => setTags(tags.includes(tag) ? tags.filter((x) => x !== tag) : [...tags, tag]);

  async function save() {
    if (!amountMinor || amountMinor <= 0) return setError(mode === "invested" ? "Enter an amount first" : `Add the amount, like "${mode === "spent" ? "groceries 975" : "salary 85000"}"`);
    const name = mode === "invested" ? fund.trim() : said.what;
    if (naming && !name) return setError("Say what you invested in");
    setBusy(true); setError(null); setSaved("");
    let account = chosen;
    if (starting) {
      const made = await jsonRequest("/api/finance/accounts", "POST", { id: starts[starting], ...START[starting], openingBalanceMinor: 0 }, false);
      if (!made.ok) { setBusy(false); return setError(made.body?.error ?? "That didn't save. Try again."); }
      account = starts[starting];
    }
    const entry = { id: entryId, date: said.date, amountMinor, accountId: account };
    const res = mode === "invested"
      ? await jsonRequest("/api/finance/invest", "POST", { ...entry, ...(naming ? { name } : { investmentId: into }) })
      : await jsonRequest("/api/finance/transactions", "POST", { ...entry, kind: mode === "spent" ? "expense" : "income", payee: name || null, categoryId: towards || null, tags: allTags.join(", ") });
    setBusy(false);
    if (!res.ok) return setError(res.body?.error ?? "That didn't save. Try again.");
    const what = mode === "invested" && !naming ? choices.investments.find((i) => i.id === into)?.name : name;
    setSaved(`${MODES[mode]} ${formatMoney(amountMinor, { currency })}${what ? ` · ${what}` : ""}`);
    navigator.vibrate?.(10);
    setLine(""); setAmount(""); setFund(""); setTags([]); setBudget(null); setEntryId(newId());
    router.refresh();
  }

  return {
    mode, pickMode, line, setLine, amount, setAmount, fund, setFund, into, setInto,
    from, chosen, pickAccount, naming, towards, pickBudget,
    allTags, saidTags: said.tags, toggleTag, readBack,
    save, busy, error, saved,
  };
}
