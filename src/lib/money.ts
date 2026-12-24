/**
 * Money as integer minor units (pence, cents, …).
 *
 * Rule from the plan: *never floats, anywhere*. That applies to parsing too —
 * `Math.round(parseFloat("12.345") * 100)` is 1234, not 1235, because
 * 12.345 * 100 === 1234.4999999999998. So every conversion here is done on the
 * digit string with BigInt, and floating point is never involved in the
 * arithmetic. `number` is used for the *result* only, guarded by
 * MAX_SAFE_INTEGER, because minor units are exact integers there.
 */

/** An amount in minor units. Always an integer. */
export type Minor = number;

export type ParseMoneyOptions = {
  /** Minor-unit exponent: 2 for GBP/USD/EUR, 0 for JPY, 3 for KWD. */
  decimals?: number;
  /** Reject rather than round when there are extra fractional digits. */
  rejectExtraPrecision?: boolean;
};

export type ParseMoneyError =
  | "empty"
  | "not_a_string"
  | "malformed"
  | "too_precise"
  | "out_of_range";

export type ParseMoneyResult =
  | { ok: true; minor: Minor }
  | { ok: false; error: ParseMoneyError };

export type FormatMoneyOptions = {
  /** ISO 4217 code. Unknown codes are prefixed as `USD 1.00`. */
  currency?: string;
  decimals?: number;
  /** Thousands separators. Default true. */
  grouping?: boolean;
  /** Separator convention. Defaults to the currency's (INR uses lakh/crore). */
  groupingStyle?: GroupingStyle;
  /** Force a leading `+` on positive, non-zero amounts. */
  signDisplay?: "auto" | "always" | "never";
  /** Wrap negatives in parentheses instead of a leading `-` (ledger style). */
  accounting?: boolean;
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  GBP: "£",
  USD: "$",
  EUR: "€",
  JPY: "¥",
  INR: "₹",
  AUD: "A$",
  CAD: "C$",
  CHF: "CHF ",
  CNY: "¥",
  NZD: "NZ$",
};

/** Currencies whose minor unit is not 1/100. */
const CURRENCY_DECIMALS: Record<string, number> = {
  JPY: 0,
  KRW: 0,
  VND: 0,
  CLP: 0,
  ISK: 0,
  BHD: 3,
  KWD: 3,
  OMR: 3,
  TND: 3,
};

export function decimalsForCurrency(currency?: string): number {
  if (!currency) return 2;
  return CURRENCY_DECIMALS[currency.toUpperCase()] ?? 2;
}

const SYMBOL_CHARS = "£$€¥₹";

/**
 * Parse user input into minor units.
 *
 * Accepts: "12.34", "1,234.56", "-5", "+5", "£12", "(12.34)" (= -1234),
 * " 12.34 ", "12." and ".5". Rounds half away from zero, exactly, on the digit
 * string — "12.345" is 1235 and "-12.345" is -1235.
 */
export function parseMoney(input: string, options: ParseMoneyOptions = {}): ParseMoneyResult {
  const decimals = options.decimals ?? 2;
  if (typeof input !== "string") return { ok: false, error: "not_a_string" };

  let s = input.trim();
  if (s === "") return { ok: false, error: "empty" };

  let negative = false;

  // Accounting-style negatives: (12.34)
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  const stripSymbols = () => {
    while (s.length > 0 && SYMBOL_CHARS.includes(s[0])) s = s.slice(1).trim();
    while (s.length > 0 && SYMBOL_CHARS.includes(s[s.length - 1])) s = s.slice(0, -1).trim();
  };

  // The sign may sit on either side of the symbol ("-£5" and "£-5"), but only
  // one sign is ever accepted — "--5" stays malformed.
  stripSymbols();
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1).trim();
  } else if (s.startsWith("+")) {
    s = s.slice(1).trim();
  }
  stripSymbols();

  s = s.replace(/[\s  ]/g, "");
  if (s === "") return { ok: false, error: "empty" };

  const dot = s.indexOf(".");
  if (dot !== s.lastIndexOf(".")) return { ok: false, error: "malformed" };

  let intPart = dot === -1 ? s : s.slice(0, dot);
  const fracPart = dot === -1 ? "" : s.slice(dot + 1);

  if (intPart.includes(",")) {
    // Two grouping conventions are accepted, both strictly:
    //   western: 1,234 / 12,345,678
    //   Indian:  1,23,456 / 12,34,567 (lakh/crore — last group of 3, then 2s)
    // Neither admits ",123" or "1,23,4". They agree below six digits, so
    // accepting both is unambiguous rather than a guess.
    const western = /^\d{1,3}(,\d{3})+$/;
    const indian = /^\d{1,2}(,\d{2})+,\d{3}$/;
    if (!western.test(intPart) && !indian.test(intPart)) {
      return { ok: false, error: "malformed" };
    }
    intPart = intPart.replace(/,/g, "");
  }

  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(fracPart)) return { ok: false, error: "malformed" };
  if (intPart === "" && fracPart === "") return { ok: false, error: "malformed" };

  if (options.rejectExtraPrecision && fracPart.length > decimals) {
    return { ok: false, error: "too_precise" };
  }

  // Scale by moving the decimal point across the digit string, then round
  // half-away-from-zero using the first dropped digit. No floats.
  const kept = fracPart.slice(0, decimals).padEnd(decimals, "0");
  const dropped = fracPart.slice(decimals);
  let magnitude = BigInt((intPart === "" ? "0" : intPart) + kept);
  if (dropped.length > 0 && dropped.charCodeAt(0) >= 53 /* '5' */) {
    magnitude += 1n;
  }

  const signed = negative ? -magnitude : magnitude;
  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) {
    return { ok: false, error: "out_of_range" };
  }
  // `Number(-0n)` is 0, not -0, so negative zero can never escape here.
  return { ok: true, minor: Number(signed) };
}

/** Convenience wrapper: `null` on any parse failure. */
export function parseMoneyOrNull(input: string, options?: ParseMoneyOptions): Minor | null {
  const r = parseMoney(input, options);
  return r.ok ? r.minor : null;
}

/** Convenience wrapper: throws on any parse failure. */
export function parseMoneyOrThrow(input: string, options?: ParseMoneyOptions): Minor {
  const r = parseMoney(input, options);
  if (!r.ok) throw new RangeError(`Cannot parse ${JSON.stringify(input)} as money (${r.error})`);
  return r.minor;
}

export type GroupingStyle = "western" | "indian";

/**
 * Currencies conventionally written with lakh/crore grouping, where the first
 * separator falls after three digits and every one after that after two:
 * 1,23,456 rather than 123,456.
 */
const INDIAN_GROUPING_CURRENCIES = new Set(["INR"]);

export function groupingStyleForCurrency(currency?: string): GroupingStyle {
  return currency && INDIAN_GROUPING_CURRENCIES.has(currency.toUpperCase())
    ? "indian"
    : "western";
}

function groupDigits(digits: string, style: GroupingStyle = "western"): string {
  if (style === "indian" && digits.length > 3) {
    // Last three stay together; everything to the left groups in twos.
    const head = digits.slice(0, digits.length - 3);
    const tail = digits.slice(digits.length - 3);
    let grouped = "";
    for (let i = 0; i < head.length; i++) {
      if (i > 0 && (head.length - i) % 2 === 0) grouped += ",";
      grouped += head[i];
    }
    return `${grouped},${tail}`;
  }

  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ",";
    out += digits[i];
  }
  return out;
}

/**
 * Minor units to a display string.
 *
 * Built from the digits with BigInt rather than `minor / 100`, so large values
 * and the sign of zero are exact. `formatMoney(-0)` is "£0.00", never "-£0.00".
 */
export function formatMoney(minor: Minor, options: FormatMoneyOptions = {}): string {
  if (!Number.isFinite(minor)) throw new RangeError(`Not a finite amount: ${minor}`);
  if (!Number.isInteger(minor)) {
    throw new RangeError(`Minor units must be an integer, got ${minor}`);
  }

  const currency = options.currency;
  const decimals = options.decimals ?? decimalsForCurrency(currency);
  const grouping = options.grouping ?? true;
  const signDisplay = options.signDisplay ?? "auto";

  // `Math.abs(-0)` is 0, which is what we want: no negative zero in output.
  const abs = BigInt(Math.abs(minor));
  const digits = abs.toString().padStart(decimals + 1, "0");
  const intDigits = decimals === 0 ? digits : digits.slice(0, digits.length - decimals);
  const fracDigits = decimals === 0 ? "" : digits.slice(digits.length - decimals);

  const style = options.groupingStyle ?? groupingStyleForCurrency(currency);
  const body =
    (grouping ? groupDigits(intDigits, style) : intDigits) +
    (decimals > 0 ? `.${fracDigits}` : "");

  const symbol = currency
    ? (CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency.toUpperCase()} `)
    : "";

  const isNegative = minor < 0;
  if (isNegative && options.accounting) return `(${symbol}${body})`;

  let sign = "";
  if (signDisplay !== "never") {
    if (isNegative) sign = "-";
    else if (signDisplay === "always" && minor > 0) sign = "+";
  }
  return `${sign}${symbol}${body}`;
}

/** Minor units to a bare decimal string ("1234" -> "12.34"). No symbol, no grouping. */
export function toDecimalString(minor: Minor, decimals = 2): string {
  return formatMoney(minor, { decimals, grouping: false });
}

/** Exact integer sum. Throws if the total leaves the safe-integer range. */
export function sumMinor(amounts: readonly Minor[]): Minor {
  let total = 0n;
  for (const amount of amounts) {
    if (!Number.isInteger(amount)) {
      throw new RangeError(`Minor units must be integers, got ${amount}`);
    }
    total += BigInt(amount);
  }
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || total < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError("Sum exceeds the safe integer range");
  }
  return Number(total);
}

/**
 * Split an amount into `parts` shares that sum back to exactly the original.
 * The remainder is spread one minor unit at a time over the first shares.
 */
export function allocateMinor(amount: Minor, parts: number): Minor[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError(`parts must be a positive integer, got ${parts}`);
  }
  const sign = amount < 0 ? -1 : 1;
  const abs = Math.abs(amount);
  const base = Math.floor(abs / parts);
  const remainder = abs - base * parts;
  return Array.from({ length: parts }, (_, i) => sign * (base + (i < remainder ? 1 : 0)));
}

/** Percentage of an amount, rounded half away from zero. No floats in the rounding. */
export function percentOfMinor(amount: Minor, numerator: number, denominator: number): Minor {
  if (denominator === 0) throw new RangeError("denominator must be non-zero");
  const num = BigInt(amount) * BigInt(numerator);
  const den = BigInt(denominator);
  const negative = num < 0n !== den < 0n;
  const a = num < 0n ? -num : num;
  const d = den < 0n ? -den : den;
  let q = a / d;
  if ((a - q * d) * 2n >= d) q += 1n;
  return Number(negative ? -q : q);
}

export type BalanceEntry = { amountMinor: Minor };

export type NetBalance = {
  /** Sum of positive amounts. */
  inflowMinor: Minor;
  /** Sum of negative amounts, as a negative number. */
  outflowMinor: Minor;
  /** inflow + outflow. */
  netMinor: Minor;
  /** opening + net — the account balance. */
  balanceMinor: Minor;
  count: number;
};

/**
 * Net movement over a set of entries, plus the resulting balance.
 *
 * Transactions are signed (income positive, spend negative), so a transfer pair
 * sharing a `transfer_group_id` nets to zero across accounts automatically.
 */
export function netBalance(
  entries: readonly (BalanceEntry | Minor)[],
  openingBalanceMinor: Minor = 0,
): NetBalance {
  const amounts = entries.map((e) => (typeof e === "number" ? e : e.amountMinor));
  const inflowMinor = sumMinor(amounts.filter((a) => a > 0));
  const outflowMinor = sumMinor(amounts.filter((a) => a < 0));
  const netMinor = sumMinor(amounts);
  return {
    inflowMinor,
    outflowMinor,
    netMinor,
    balanceMinor: sumMinor([openingBalanceMinor, netMinor]),
    count: amounts.length,
  };
}

/** What someone typed as an amount above zero in this currency, or null. */
export function readAmount(text: string, currency: string): number | null {
  const minor = parseMoneyOrNull(text, { decimals: decimalsForCurrency(currency) });
  return minor !== null && minor > 0 ? minor : null;
}
