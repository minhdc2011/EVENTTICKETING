export function normalizeArtistName(value: unknown): string;
export function buildWikiSearchUrl(lang: string, name: string): string;
export function pickBestWikiImage(json: unknown, name: string): {imageUrl: string; title: string} | null;
export function findArtistImage(
  name: string,
  options?: {fetchImpl?: typeof fetch; langs?: string[]; timeoutMs?: number},
): Promise<{imageUrl: string; title: string; source: string} | null>;
