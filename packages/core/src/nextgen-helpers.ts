import { sanitizeDonchianCandles, type DonchianBarInput, type DonchianSanitizedBar } from "./donchian-swing.js";

export function donchianSanitizeOrEmpty(symbol: string, raw: readonly DonchianBarInput[]): DonchianSanitizedBar[] {
  return sanitizeDonchianCandles(symbol, raw).bars;
}
