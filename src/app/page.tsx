import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import HomeLandingClient from '../HomeLandingClient';
import type { HeroLandingCatalog } from '../HeroLanding';
import type { PublicHighlights } from '../types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'G&G BOARD · คลับบอร์ดเกมและมินิเกมออนไลน์ เล่นฟรีบนเบราว์เซอร์',
  description:
    'รวมบอร์ดเกม เกมไพ่ ปาร์ตี้ พัซเซิล และแอ็กชันกว่า 35+ เกม เล่นฟรีบนเบราว์เซอร์ เปิดห้องส่วนตัวชวนเพื่อน ชมเพื่อนเล่นสด ทำภารกิจ และไต่อันดับ Leaderboard ได้ทันที',
  keywords: [
    'G&G BOARD',
    'บอร์ดเกมออนไลน์',
    'เกมกระดาน',
    'เกมไพ่ออนไลน์',
    'เล่นเกมกับเพื่อนออนไลน์',
    'มินิเกมบนเบราว์เซอร์',
    'เกมเศรษฐีออนไลน์',
    'หมากรุกไทยออนไลน์',
    'โป๊กเกอร์ออนไลน์',
  ],
  openGraph: {
    type: 'website',
    locale: 'th_TH',
    siteName: 'G&G BOARD',
    title: 'G&G BOARD · คลับบอร์ดเกมและมินิเกมออนไลน์ เล่นฟรีบนเบราว์เซอร์',
    description:
      'เปิดห้องส่วนตัวชวนเพื่อน เล่นเดี่ยวทำสถิติ หรือเข้าชมเพื่อนเล่นสดได้ครบจบในเบราว์เซอร์เดียว สมัครสมาชิกฟรีและเริ่มเล่นได้ทันที',
    images: [
      {
        url: '/images/club-lobby-hero.webp',
        width: 1200,
        height: 630,
        alt: 'G&G BOARD คลับบอร์ดเกมออนไลน์',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'G&G BOARD · คลับบอร์ดเกมและมินิเกมออนไลน์',
    description:
      'รวมโต๊ะบอร์ดเกมและมินิเกมชวนเพื่อนมาสนุกได้ทุกที่ เล่นฟรีบนเบราว์เซอร์ พร้อมระบบห้องส่วนตัวและชมสด',
    images: ['/images/club-lobby-hero.webp'],
  },
};

function getBackendOrigin(): string {
  const raw = process.env.GG_BACKEND_URL?.trim();
  if (!raw) return 'http://127.0.0.1:3005';
  try {
    return new URL(raw).origin;
  } catch {
    return 'http://127.0.0.1:3005';
  }
}

async function fetchBackendJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const backend = getBackendOrigin();
  const [catalogResult, highlightsResult, cookieStore] = await Promise.all([
    fetchBackendJson<HeroLandingCatalog>(`${backend}/api/public/catalog`),
    fetchBackendJson<PublicHighlights>(`${backend}/api/public/highlights`),
    cookies(),
  ]);

  const hasPlayerSession = Boolean(cookieStore.get('gg_player')?.value);

  return (
    <HomeLandingClient
      initialCatalog={catalogResult}
      initialHighlights={highlightsResult}
      hasPlayerSession={hasPlayerSession}
    />
  );
}
