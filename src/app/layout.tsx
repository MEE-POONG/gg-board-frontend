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

export const metadata: Metadata = {
  title: 'G&G BOARD Club · เล่นเกมกับเพื่อน',
  description: 'G&G BOARD Club · เลือกเกมและเล่นกับเพื่อน',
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
