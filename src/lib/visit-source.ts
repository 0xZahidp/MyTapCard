export type VisitSource = "qr" | "nfc" | "email";

const SOURCE_PARAM = "src";
const SOURCES: readonly string[] = ["qr", "nfc", "email"];

/** Marks a card URL so visits can be counted by where they came from. */
export function withSource(url: string, source: VisitSource): string {
  const next = new URL(url);
  next.searchParams.set(SOURCE_PARAM, source);
  return next.toString();
}

/** Removes the marker, so a saved or re-shared link isn't counted as a QR or NFC visit. */
export function withoutSource(url: string): string {
  const next = new URL(url);
  next.searchParams.delete(SOURCE_PARAM);
  return next.toString();
}

export function readSource(search: string): VisitSource | null {
  const value = new URLSearchParams(search).get(SOURCE_PARAM);
  return value && SOURCES.includes(value) ? (value as VisitSource) : null;
}
