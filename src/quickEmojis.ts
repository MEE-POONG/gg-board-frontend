export type QuickEmojiKind = 'emoji' | 'phrase';

export type QuickEmojiPreset = Readonly<{
  id: string;
  kind: QuickEmojiKind;
  emoji: string;
  label: string;
  text: string;
}>;

export type QuickEmojiCatalogPayload = {
  cooldownMs: number;
  burstWindowMs: number;
  burstMax: number;
  items: readonly QuickEmojiPreset[];
  emojis: readonly QuickEmojiPreset[];
  phrases: readonly QuickEmojiPreset[];
};

export const DEFAULT_QUICK_EMOJI_COOLDOWN_MS = 1500;

let cachedCatalog: QuickEmojiCatalogPayload | null = null;
let inflightRequest: Promise<QuickEmojiCatalogPayload | null> | null = null;

function isQuickEmojiPreset(value: unknown): value is QuickEmojiPreset {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    (item.kind === 'emoji' || item.kind === 'phrase') &&
    typeof item.emoji === 'string' &&
    typeof item.label === 'string' &&
    typeof item.text === 'string'
  );
}

function normalizeCatalog(raw: unknown): QuickEmojiCatalogPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const rawItems = Array.isArray(data.items)
    ? data.items.filter(isQuickEmojiPreset)
    : [
        ...(Array.isArray(data.emojis) ? data.emojis.filter(isQuickEmojiPreset) : []),
        ...(Array.isArray(data.phrases) ? data.phrases.filter(isQuickEmojiPreset) : []),
      ];
  if (!rawItems.length) return null;

  const emojis = Array.isArray(data.emojis)
    ? data.emojis.filter(isQuickEmojiPreset)
    : rawItems.filter(item => item.kind === 'emoji');
  const phrases = Array.isArray(data.phrases)
    ? data.phrases.filter(isQuickEmojiPreset)
    : rawItems.filter(item => item.kind === 'phrase');

  const cooldownMs =
    typeof data.cooldownMs === 'number' && Number.isFinite(data.cooldownMs) && data.cooldownMs > 0
      ? data.cooldownMs
      : DEFAULT_QUICK_EMOJI_COOLDOWN_MS;
  const burstWindowMs =
    typeof data.burstWindowMs === 'number' && Number.isFinite(data.burstWindowMs) && data.burstWindowMs > 0
      ? data.burstWindowMs
      : 15_000;
  const burstMax =
    typeof data.burstMax === 'number' && Number.isFinite(data.burstMax) && data.burstMax > 0
      ? data.burstMax
      : 5;

  return {
    cooldownMs,
    burstWindowMs,
    burstMax,
    items: rawItems,
    emojis,
    phrases,
  };
}

export function getCachedQuickEmojiCatalog(): QuickEmojiCatalogPayload | null {
  return cachedCatalog;
}

export async function loadQuickEmojiCatalog(force = false): Promise<QuickEmojiCatalogPayload | null> {
  if (cachedCatalog && !force) return cachedCatalog;
  if (inflightRequest && !force) return inflightRequest;

  let request: Promise<QuickEmojiCatalogPayload | null> | null = null;
  request = (async () => {
    try {
      const response = await fetch('/api/public/quick-emojis', { cache: 'no-store' });
      if (!response.ok) return null;
      const normalized = normalizeCatalog(await response.json());
      if (normalized) cachedCatalog = normalized;
      return normalized;
    } catch {
      return null;
    } finally {
      if (inflightRequest === request) inflightRequest = null;
    }
  })();

  inflightRequest = request;
  return request;
}
