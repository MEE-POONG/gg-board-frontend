import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';
import '@fontsource/ibm-plex-sans-thai/400.css';
import '@fontsource/ibm-plex-sans-thai/500.css';
import '@fontsource/ibm-plex-sans-thai/600.css';
import '@fontsource/ibm-plex-sans-thai/700.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/manrope/800.css';
import '../styles.css';
import '../theme.css';
import '../games.css';
import '../lobby.css';
import '../color-modes.css';
import '../animations.css';
import '../account.css';
import '../logo.css';

function resolveMetadataBase(): URL {
  const candidate = process.env.NEXT_PUBLIC_SITE_URL || process.env.GG_PUBLIC_ORIGIN || 'http://127.0.0.1:20003';
  try {
    return new URL(candidate);
  } catch {
    return new URL('http://127.0.0.1:20003');
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: 'G&G BOARD Club · คลับบอร์ดเกมและมินิเกมออนไลน์',
    template: '%s · G&G BOARD',
  },
  description: 'G&G BOARD คลับบอร์ดเกม เกมไพ่ ปาร์ตี้ พัซเซิล และมินิเกมออนไลน์ เล่นฟรีบนเบราว์เซอร์ เปิดห้องชวนเพื่อน ชมเพื่อนเล่นสด และไต่อันดับได้ทันที',
  keywords: [
    'G&G BOARD',
    'บอร์ดเกมออนไลน์',
    'เกมกระดานออนไลน์',
    'เกมไพ่ออนไลน์',
    'เล่นเกมกับเพื่อน',
    'มินิเกมบนเบราว์เซอร์',
    'หมากรุกไทยออนไลน์',
    'เกมเศรษฐีออนไลน์',
  ],
  openGraph: {
    type: 'website',
    locale: 'th_TH',
    siteName: 'G&G BOARD',
    title: 'G&G BOARD Club · คลับบอร์ดเกมและมินิเกมออนไลน์',
    description: 'รวมบอร์ดเกม เกมไพ่ ปาร์ตี้ และมินิเกมออนไลน์ เล่นฟรีบนเบราว์เซอร์ ชวนเพื่อนเปิดห้องและชมสดได้ทุกที่',
    images: [{ url: '/images/club-lobby-hero.webp', width: 1200, height: 630, alt: 'G&G BOARD คลับบอร์ดเกมออนไลน์' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'G&G BOARD Club · คลับบอร์ดเกมและมินิเกมออนไลน์',
    description: 'รวมบอร์ดเกม เกมไพ่ ปาร์ตี้ และมินิเกมออนไลน์ เล่นฟรีบนเบราว์เซอร์ ชวนเพื่อนเปิดห้องได้ทันที',
    images: ['/images/club-lobby-hero.webp'],
  },
  icons: { icon: '/images/gg-board-logo.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#3f51e5',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th" suppressHydrationWarning>
    <head><link id="gg-site-theme-css" rel="stylesheet" href="/api/public/theme.css"/></head>
    <body><Script src="/theme-init.js" strategy="beforeInteractive"/><div id="root">{children}</div></body>
  </html>;
}
