/**
 * Encode a single spreadsheet-safe CSV cell.
 *
 * Text beginning with a formula sigil must be escaped before an export is
 * opened in a spreadsheet. Numeric values deliberately remain numeric so
 * money and other measurements can still be calculated there.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";

  const text = String(value);
  const isNumeric =
    typeof value === "number" || /^-?\d+(?:\.\d+)?$/.test(text);
  const safeText = /^[=+@-]/.test(text) && !isNumeric ? `'${text}` : text;

  return /[",\n\r]/.test(safeText)
    ? `"${safeText.replaceAll('"', '""')}"`
    : safeText;
}
