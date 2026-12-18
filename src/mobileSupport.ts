export type MobileSupport = 'portrait' | 'landscape' | 'desktop';

export type MobileBadgeMeta = {
  tier: MobileSupport;
  label: string;
  compactLabel: string;
  title: string;
  mobileReady: boolean;
};

const LANDSCAPE_RUNTIMES = new Set(['duckhunt', 'airhockey', 'forest']);
const DESKTOP_RUNTIMES = new Set(['racing', 'starfighter', 'skysiege', 'tank', 'bomber']);

export const MOBILE_BADGE_META: Record<MobileSupport, MobileBadgeMeta> = {
  portrait: {
    tier: 'portrait',
    label: 'มือถือแนวนอน',
    compactLabel: 'มือถือ',
    title: 'หมุนมือถือเป็นแนวนอนเพื่อเล่นด้วยระบบสัมผัส',
    mobileReady: true,
  },
  landscape: {
    tier: 'landscape',
    label: 'มือถือแนวนอน',
    compactLabel: 'จอนอน',
    title: 'เล่นด้วยนิ้วสัมผัสได้ดีมากบนมือถือ — แนะนำหมุนจอแนวนอน',
    mobileReady: true,
  },
  desktop: {
    tier: 'desktop',
    label: 'แนะนำจอนอน / PC',
    compactLabel: 'PC / จอนอน',
    title: 'เกมหลายปุ่ม เล่นบนมือถือแนวนอนหรือคอมพิวเตอร์',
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
