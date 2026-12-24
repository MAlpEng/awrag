/**
 * Anzeige-Helfer fuer Plan-Preise.
 *
 * Preise und Waehrung kommen aus `subscription_plans` (price_monthly, currency).
 * Der Helfer setzt nur das Zeichen davor, damit im UI kein hartes "$"/"€" steht.
 */

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  GBP: "£",
  CHF: "CHF ",
};

/** "5" aus 5 / "5.5" aus 5.5 / "0" aus 0 -- keine ueberfluessigen Nullen. */
export function formatAmount(amount: number | string | null | undefined): string {
  const parsed = typeof amount === "string" ? Number.parseFloat(amount) : amount;
  const value = typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
  return Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2);
}

/** Zeichen + Betrag, z. B. "€5". Unbekannte Waehrung: "SEK 5". */
export function formatPlanPrice(
  amount: number | string | null | undefined,
  currency?: string | null
): string {
  const code = (currency || "EUR").toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
  return `${symbol}${formatAmount(amount)}`;
}
