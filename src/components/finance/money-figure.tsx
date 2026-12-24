import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";

/**
 * An amount, coloured only by which way it points.
 *
 * Money out is not a failure, so it is not red — red is reserved for errors
 * and for a balance that has gone negative when it shouldn't have. Spending is
 * ordinary; it wears ordinary ink.
 */
export function Money({
  minor,
  currency,
  className,
  tone = "auto",
  signDisplay,
}: {
  minor: number;
  currency: string;
  className?: string;
  /** "auto" tints income green; "plain" leaves everything in body ink. */
  tone?: "auto" | "plain" | "debt";
  signDisplay?: "auto" | "always" | "never";
}) {
  /*
   * On a liability, a positive balance means the card is in credit — pleasant,
   * but not income, and painting it the same green as a salary makes an
   * overpaid card look like money arriving.
   */
  const colour =
    tone === "plain"
      ? undefined
      : tone === "debt"
        ? minor < 0
          ? "text-warn"
          : undefined
        : minor > 0
          ? "text-good"
          : undefined;

  return (
    <span data-numeric className={cn(colour, className)}>
      {formatMoney(minor, { currency, signDisplay })}
    </span>
  );
}
