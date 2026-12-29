/** The number in some text, such as the 2,43,936 in "₹2,43,936". */
const NUMBER = /\d+(?:[.,]\d+)*/;
/** Digits after the point. A last group of exactly three is thousands, as in 1,250. */
const decimalsIn = (number: string) => { const last = number.match(/[.,](\d+)$/)?.[1].length ?? 0; return last === 3 ? 0 : last; };

/** Its digits as one whole number: 8,492.5 is 84925. */
const wholeOf = (number: string) => Number(number.replace(/\D/g, ""));

/** What `text` reads `part` of the way (0 to 1) from the number in `before`, or from nothing. The signs, commas and words around it stay as they are. */
export function countFrame(text: string, before: string | null, part: number): string {
  const number = text.match(NUMBER)?.[0];
  if (!number || part >= 1) return text;
  const decimals = decimalsIn(number), old = before?.match(NUMBER)?.[0];
  const from = old && decimalsIn(old) === decimals ? wholeOf(old) : 0;
  const digits = [...String(Math.round(from + (wholeOf(number) - from) * part)).padStart(decimals + 1, "0")];
  let shown = "";
  for (const mark of [...number].reverse()) {
    if (!digits.length) break;
    shown = (/\d/.test(mark) ? digits.pop() : mark) + shown;
  }
  return text.replace(NUMBER, () => digits.join("") + shown.replace(/^[.,]/, ""));
}
