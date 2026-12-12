import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, Users } from 'lucide-react';
import type { Game, SlideshowConfig } from './types';
import { GameArt } from './ui';

type Props = {
  config?: SlideshowConfig | null;
  games: Game[];
  disabled?: boolean;
  onSelectGame: (game: Game) => void;
};

export default function FeaturedSlideshow({ config, games, disabled = false, onSelectGame }: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = useMemo(() => {
    if (!config?.enabled) return [];
    const byId = new Map(games.map(g => [g.id, g]));
    return (config.items ?? [])
      .map(item => {
        const game = byId.get(item.gameId);
        return game ? { ...item, game } : null;
      })
      .filter((entry): entry is { gameId: string; badge?: string; subtitle?: string; game: Game } => entry !== null);
  }, [config, games]);

  const count = slides.length;
  const safeIndex = count > 0 ? index % count : 0;

  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  useEffect(() => {
    if (count <= 1 || paused) return;
    const ms = Math.max(3, Math.min(15, config?.autoPlaySec || 5)) * 1000;
    const id = window.setInterval(() => {
      setIndex(prev => (prev + 1) % count);
    }, ms);
    return () => window.clearInterval(id);
  }, [count, paused, config?.autoPlaySec]);

  if (!count) return null;

  const prev = () => setIndex(curr => (curr - 1 + count) % count);
  const next = () => setIndex(curr => (curr + 1) % count);

  return (
    <section
      className="gg-slideshow"
      aria-roledescription="carousel"
      aria-label="สไลด์โชว์เกมแนะนำ"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        className="gg-slideshow-track"
        style={{ transform: `translate3d(-${safeIndex * 100}%, 0, 0)` }}
      >
        {slides.map((slide, idx) => {
          const { game } = slide;
          const playersLabel =
            game.minPlayers === game.maxPlayers
              ? `${game.maxPlayers} คน`
              : `${game.minPlayers}–${game.maxPlayers} คน`;
          return (
            <button
              key={game.id}
              type="button"
              className="gg-slideshow-slide"
              disabled={disabled}
              tabIndex={idx === safeIndex ? 0 : -1}
              aria-label={`เปิดเกม ${game.name}`}
              onClick={() => onSelectGame(game)}
            >
              <GameArt
                gameId={game.id}
                name={game.name}
                color={game.color}
                coverUrl={game.coverUrl}
                large
              />
              <div className="gg-slideshow-scrim" aria-hidden="true" />
              <div className="gg-slideshow-caption">
                <div className="gg-slideshow-badges">
                  <span className="gg-slideshow-badge">
                    <Sparkles size={11} aria-hidden="true" />
                    {slide.badge || 'เกมแนะนำ'}
                  </span>
                  <span className="gg-slideshow-players">
                    <Users size={11} aria-hidden="true" />
                    {playersLabel}
                  </span>
                </div>
                <strong>{game.name}</strong>
                {slide.subtitle && <small>{slide.subtitle}</small>}
              </div>
            </button>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="gg-slideshow-nav is-prev"
            aria-label="สไลด์ก่อนหน้า"
            onClick={e => {
              e.stopPropagation();
              prev();
            }}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="gg-slideshow-nav is-next"
            aria-label="สไลด์ถัดไป"
            onClick={e => {
              e.stopPropagation();
              next();
            }}
          >
            <ChevronRight size={16} />
          </button>
          <div className="gg-slideshow-dots" role="tablist" aria-label="เลือกสไลด์">
            {slides.map((s, idx) => (
              <button
                key={s.gameId}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                aria-label={`สไลด์ ${idx + 1}: ${s.game.name}`}
                className={`gg-slideshow-dot ${idx === safeIndex ? 'is-active' : ''}`}
                onClick={e => {
                  e.stopPropagation();
                  setIndex(idx);
                }}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
