export type MobileSupport = 'portrait' | 'landscape' | 'desktop';

export type MobileBadgeMeta = {
  tier: MobileSupport;
  label: string;
  compactLabel: string;
  title: string;
  mobileReady: boolean;
};

const LANDSCAPE_RUNTIMES = new Set(['dragonvolley', 'forest', 'duckhunt', 'airhockey']);
const DESKTOP_RUNTIMES = new Set(['racing', 'starfighter', 'skysiege', 'tank', 'bomber']);

export const MOBILE_BADGE_META: Record<MobileSupport, MobileBadgeMeta> = {
  portrait: {
    tier: 'portrait',
    label: 'เหมาะกับมือถือ',
    compactLabel: 'มือถือ',
    title: 'เหมาะกับมือถือ — เล่นด้วยนิ้วสัมผัสได้เต็มที่ทั้งแนวตั้งและแนวนอน',
    mobileReady: true,
  },
  landscape: {
    tier: 'landscape',
    label: 'แนะนำจอนอน',
    compactLabel: 'จอนอน',
    title: 'เล่นด้วยนิ้วสัมผัสได้ดีมากบนมือถือ — แนะนำหมุนจอแนวนอน',
    mobileReady: true,
  },
  desktop: {
    tier: 'desktop',
    label: 'แนะนำจอนอน / PC',
    compactLabel: 'PC / จอนอน',
    title: 'เกม Action หลายปุ่ม — เล่นบนมือถือแนวนอนหรือคอมพิวเตอร์',
    mobileReady: false,
  },
};

export function getGameMobileSupport(runtime?: string | null): MobileSupport {
  if (!runtime) return 'portrait';
  if (DESKTOP_RUNTIMES.has(runtime)) return 'desktop';
  if (LANDSCAPE_RUNTIMES.has(runtime)) return 'landscape';
  return 'portrait';
}

export function getGameMobileBadge(runtime?: string | null): MobileBadgeMeta {
  return MOBILE_BADGE_META[getGameMobileSupport(runtime)];
}

export function isMobileReadyGame(runtime?: string | null): boolean {
  return getGameMobileBadge(runtime).mobileReady;
}
