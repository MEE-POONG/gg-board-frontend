'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import HeroLanding, { type HeroLandingCatalog } from './HeroLanding';
import { applySiteTheme } from './theme';
import type { PublicHighlights } from './types';

const PENDING_GAME_KEY = 'gg-pending-game-v1';

type HomeLandingClientProps = {
  initialCatalog: HeroLandingCatalog | null;
  initialHighlights: PublicHighlights | null;
  hasPlayerSession: boolean;
};

export default function HomeLandingClient({
  initialCatalog,
  initialHighlights,
  hasPlayerSession,
}: HomeLandingClientProps) {
  const router = useRouter();

  useEffect(() => {
    if (initialCatalog?.theme) {
      applySiteTheme(initialCatalog.theme);
    } else if (initialCatalog?.site?.theme) {
      applySiteTheme(initialCatalog.site.theme, initialCatalog.site.themeUpdatedAt);
    }
  }, [initialCatalog]);

  const handleEnterClub = () => {
    router.push('/play');
  };

  const handleOpenAuth = (mode: 'login' | 'register', gateNotice?: string) => {
    const params = new URLSearchParams();
    params.set('auth', mode);
    if (gateNotice) {
      params.set('notice', gateNotice);
    }
    router.push(`/play?${params.toString()}`);
  };

  const handleSelectGame = (game: { id: string; name: string }) => {
    try {
      sessionStorage.setItem(PENDING_GAME_KEY, game.id);
    } catch {
      /* Storage may be unavailable. */
    }
    const params = new URLSearchParams();
    if (!hasPlayerSession) {
      params.set('auth', 'register');
    }
    params.set('nextGame', game.id);
    params.set('nextGameName', game.name);
    router.push(`/play?${params.toString()}`);
  };

  return (
    <HeroLanding
      catalog={initialCatalog}
      highlights={initialHighlights}
      hasPlayerSession={hasPlayerSession}
      onEnterClub={handleEnterClub}
      onOpenAuth={handleOpenAuth}
      onSelectGame={handleSelectGame}
    />
  );
}
