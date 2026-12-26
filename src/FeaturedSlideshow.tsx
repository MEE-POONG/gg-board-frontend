import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, Pause, Play, Sparkles, Users } from 'lucide-react';
import type { Game, SlideshowConfig, SlideshowItem, SlideshowPageTarget } from './types';
import { GameArt } from './ui';
import { ClubArtTilt, useClubMotion } from './ClubPromo';

type Props = {
  config?: SlideshowConfig | null;
  games: Game[];
  disabled?: boolean;
  onSelectGame: (game: Game) => void;
  onNavigatePage: (page: SlideshowPageTarget) => void;
  onExternalLink?: (title: string, url: string) => void;
  onStaticClick?: (title: string) => void;
};

const PAGE_CTA_LABELS: Record<SlideshowPageTarget, string> = {
  missions: 'ภารกิจและความสำเร็จ',
  shop: 'เปิดร้านค้า',
  wallet: 'เปิดกระเป๋าเหรียญ',
  bag: 'เปิดคลังไอเท็ม',
  results: 'ดูอันดับ & สถิติ',
  history: 'ดูประวัติการเล่น',
  profile: 'ไปหน้าโปรไฟล์',
};

type ResolvedSlide = {
  item: SlideshowItem;
  sourceGame: Game | null;
  targetGame: Game | null;
  displayTitle: string;
  badgeText: string;
  subtitleText: string;
  backdropUrl?: string;
  ctaLabel: string | null;
  isExternalUrl: boolean;
  isInteractive: boolean;
};

export default function FeaturedSlideshow({
  config,
  games,
  disabled = false,
  onSelectGame,
  onNavigatePage,
  onExternalLink,
  onStaticClick,
}: Props) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [autoPaused, setAutoPaused] = useState(false);
  const motion = useClubMotion();

  const slides = useMemo<ResolvedSlide[]>(() => {
    if (!config?.enabled) return [];
    const byId = new Map(games.map(g => [g.id, g]));
    const resolved: ResolvedSlide[] = [];

    for (let idx = 0; idx < (config.items ?? []).length; idx++) {
      const raw = config.items[idx];
      if (!raw) continue;
      const imageType = raw.imageType || (raw.imageUrl && !raw.gameId ? 'upload' : 'game');
      const sourceGame = raw.gameId ? byId.get(raw.gameId) ?? null : null;

      if (imageType === 'game' && !sourceGame) continue;
      if (imageType === 'upload' && !raw.imageUrl) continue;

      const linkType = raw.linkType || (sourceGame ? 'game' : 'none');
      let targetGame: Game | null = null;
      let ctaLabel: string | null = null;
      let isExternalUrl = false;
      let isInteractive = false;

      if (linkType === 'game') {
        const candidateId = raw.linkGameId || raw.gameId;
        targetGame = candidateId ? byId.get(candidateId) ?? null : null;
        if (targetGame) {
          ctaLabel = 'เล่นเลย';
          isInteractive = true;
        }
      } else if (linkType === 'page' && raw.linkPage && raw.linkPage in PAGE_CTA_LABELS) {
        ctaLabel = PAGE_CTA_LABELS[raw.linkPage];
        isInteractive = true;
      } else if (linkType === 'url' && raw.linkUrl && /^https?:\/\//i.test(raw.linkUrl)) {
        ctaLabel = 'ดูรายละเอียด';
        isExternalUrl = true;
        isInteractive = true;
      }

      const displayTitle = (raw.title || '').trim() || sourceGame?.name || 'ไฮไลต์ประจำวัน';
      const badgeText = (raw.badge || '').trim() || (imageType === 'game' ? 'เกมแนะนำ' : 'ไฮไลต์');
      const subtitleText = (raw.subtitle || '').trim();
      const backdropUrl = imageType === 'upload' ? raw.imageUrl : sourceGame?.coverUrl;

      resolved.push({
        item: {
          ...raw,
          id: raw.id || (raw.gameId ? `slide-${raw.gameId}` : `slide-${idx + 1}`),
          imageType,
          linkType,
        },
        sourceGame,
        targetGame,
        displayTitle,
        badgeText,
        subtitleText,
        backdropUrl,
        ctaLabel,
        isExternalUrl,
        isInteractive,
      });
    }
    return resolved;
  }, [config, games]);

  const count = slides.length;
  const safeIndex = count > 0 ? index % count : 0;

  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  useEffect(() => {
    if (count <= 1 || paused || autoPaused || !motion) return;
    const ms = Math.max(3, Math.min(15, config?.autoPlaySec || 5)) * 1000;
    const id = window.setInterval(() => {
      setIndex(prev => (prev + 1) % count);
    }, ms);
    return () => window.clearInterval(id);
  }, [count, paused, autoPaused, motion, config?.autoPlaySec]);

  if (!count) return null;

  const prev = () => setIndex(curr => (curr - 1 + count) % count);
  const next = () => setIndex(curr => (curr + 1) % count);

  function activateSlide(slide: ResolvedSlide) {
    if (!slide.isInteractive) return;
    if (slide.item.linkType === 'game' && slide.targetGame) {
      if (disabled) return;
      onSelectGame(slide.targetGame);
      return;
    }
    if (slide.item.linkType === 'page' && slide.item.linkPage) {
      onNavigatePage(slide.item.linkPage);
    }
  }

  return (
    <section
      className="gg-slideshow"
      aria-roledescription="carousel"
      aria-label="สไลด์โชว์ไฮไลต์และเกมแนะนำ"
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
          const { item, sourceGame, targetGame, displayTitle, badgeText, subtitleText, backdropUrl, ctaLabel, isExternalUrl, isInteractive } = slide;
          const playerBadgeGame = targetGame || sourceGame;
          const playersLabel = playerBadgeGame
            ? playerBadgeGame.minPlayers === playerBadgeGame.maxPlayers
              ? `${playerBadgeGame.maxPlayers} คน`
              : `${playerBadgeGame.minPlayers}–${playerBadgeGame.maxPlayers} คน`
            : null;
          const isCurrent = idx === safeIndex;

          const inner = (
            <>
              {backdropUrl && (
                <img className="gg-slideshow-backdrop" src={backdropUrl} alt="" aria-hidden="true" />
              )}
              <div className="gg-slideshow-scrim" aria-hidden="true" />

              <div className="gg-slideshow-inner">
                <ClubArtTilt className="gg-slideshow-media" enabled={isCurrent}>
                  {item.imageType === 'upload' && item.imageUrl ? (
                    <img className="gg-slideshow-media-img" src={item.imageUrl} alt={displayTitle} />
                  ) : sourceGame ? (
                    <GameArt
                      gameId={sourceGame.id}
                      name={sourceGame.name}
                      color={sourceGame.color}
                      coverUrl={sourceGame.coverUrl}
                      large
                    />
                  ) : null}
                </ClubArtTilt>

                <div className="gg-slideshow-content">
                  <div className="gg-slideshow-badges">
                    <span className="gg-slideshow-badge">
                      <Sparkles size={12} aria-hidden="true" />
                      {badgeText}
                    </span>
                    {playersLabel && (
                      <span className="gg-slideshow-players">
                        <Users size={12} aria-hidden="true" />
                        {playersLabel}
                      </span>
                    )}
                  </div>

                  <h2 className="gg-slideshow-heading">{displayTitle}</h2>

                  {subtitleText && <p className="gg-slideshow-subtitle">{subtitleText}</p>}

                  {ctaLabel && (
                    <span className="gg-slideshow-cta">
                      <span>{ctaLabel}</span>
                      {isExternalUrl ? (
                        <ExternalLink size={16} aria-hidden="true" />
                      ) : (
                        <ArrowRight size={16} aria-hidden="true" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            </>
          );

          if (isExternalUrl && item.linkUrl) {
            if (onExternalLink) {
              return (
                <button
                  key={item.id}
                  type="button"
                  className="gg-slideshow-slide is-interactive"
                  tabIndex={isCurrent ? 0 : -1}
                  aria-label={`${ctaLabel || 'ดูรายละเอียด'}: ${displayTitle}`}
                  onClick={() => onExternalLink(displayTitle, item.linkUrl!)}
                >
                  {inner}
                </button>
              );
            }
            return (
              <a
                key={item.id}
                href={item.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="gg-slideshow-slide is-interactive"
                tabIndex={isCurrent ? 0 : -1}
                aria-label={`${displayTitle} (เปิดลิงก์ในแท็บใหม่)`}
              >
                {inner}
              </a>
            );
          }

          if (isInteractive) {
            const slideDisabled = item.linkType === 'game' && disabled;
            return (
              <button
                key={item.id}
                type="button"
                className="gg-slideshow-slide is-interactive"
                disabled={slideDisabled}
                tabIndex={isCurrent ? 0 : -1}
                aria-label={`${ctaLabel || 'เปิด'}: ${displayTitle}`}
                onClick={() => activateSlide(slide)}
              >
                {inner}
              </button>
            );
          }

          if (onStaticClick) {
            return (
              <button
                key={item.id}
                type="button"
                className="gg-slideshow-slide is-interactive"
                tabIndex={isCurrent ? 0 : -1}
                aria-label={displayTitle}
                onClick={() => onStaticClick(displayTitle)}
              >
                {inner}
              </button>
            );
          }

          return (
            <div key={item.id} className="gg-slideshow-slide is-static">
              {inner}
            </div>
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
            <ChevronLeft size={20} />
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
            <ChevronRight size={20} />
          </button>
          <div className="gg-slideshow-dots" role="tablist" aria-label="เลือกสไลด์">
            {slides.map((s, idx) => (
              <button
                key={s.item.id}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                aria-label={`สไลด์ ${idx + 1}: ${s.displayTitle}`}
                className={`gg-slideshow-dot ${idx === safeIndex ? 'is-active' : ''}`}
                onClick={e => {
                  e.stopPropagation();
                  setIndex(idx);
                }}
              />
            ))}
          </div>
          {motion&&<button type="button" className="club-slideshow-pause"
            aria-label={autoPaused?'เล่นสไลด์อัตโนมัติ':'หยุดสไลด์อัตโนมัติ'}
            onClick={()=>setAutoPaused(value=>!value)}>{autoPaused?<Play size={15}/>:<Pause size={15}/>}</button>}
        </>
      )}
    </section>
  );
}
