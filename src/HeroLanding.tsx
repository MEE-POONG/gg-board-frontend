'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  Globe,
  Lock,
  LogIn,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { BrandImage } from './BrandImage';
import ThemeToggle from './ThemeToggle';
import { GameArt } from './ui';
import type { SiteThemePayload } from './theme';
import type { Game, PublicHighlights, SlideshowConfig } from './types';
import './hero-landing.css';

export type HeroLandingCatalog = {
  games: Game[];
  site?: { siteName?: string; coinEnabled?: boolean; theme?: string; themeUpdatedAt?: string | null };
  slideshow?: SlideshowConfig;
  theme?: SiteThemePayload;
  categories?: Record<string, string>;
  genres?: Record<string, string>;
};

type HeroLandingProps = {
  catalog: HeroLandingCatalog | null;
  highlights?: PublicHighlights | null;
  hasPlayerSession?: boolean;
  onEnterClub?: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onSelectGame: (game: { id: string; name: string }) => void;
};

type PreviewGame = {
  id: string;
  name: string;
  description: string;
  category: string;
  mode: 'singleplayer' | 'multiplayer';
  minPlayers: number;
  maxPlayers: number;
  color: string;
  coverUrl?: string;
  playCount?: number;
};

const FALLBACK_CATEGORIES: Record<string, string> = {
  board: 'เกมกระดาน',
  card: 'เกมไพ่',
  party: 'ปาร์ตี้',
  action: 'แอ็กชัน',
  puzzle: 'ปริศนาและฝึกสมอง',
  adventure: 'ผจญภัย',
};

const FALLBACK_GAMES: PreviewGame[] = [
  {
    id: 'g-tycoon',
    name: 'เศรษฐีรอบโลก · World Tycoon',
    description: 'เกมเศรษฐีกระดาน 32 ช่อง เลือกได้ 9 แผนที่ สร้างแลนด์มาร์ก ชวนเพื่อนดวลเดือดหรือเล่นทีม 2v2',
    category: 'board',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 4,
    color: 'yellow',
    coverUrl: '/images/games/tycoon.webp?v=2',
  },
  {
    id: 'g-colorone',
    name: 'คัลเลอร์วัน · Color One',
    description: 'เกมไพ่จับคู่สีและเลขสุดมันส์ รองรับ 2–8 คน พร้อมกติกาลงแทรก โหมด Flip และต่อการ์ดบวก',
    category: 'card',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 8,
    color: 'coral',
    coverUrl: '/images/games/colorone.webp',
  },
  {
    id: 'g-poker',
    name: 'โป๊กเกอร์ · Texas Hold’em',
    description: 'เท็กซัสโฮลเอ็ม โนลิมิต 2–8 คน แจกไพ่ส่วนตัวฝั่งเซิร์ฟเวอร์ รองรับเช็ค ตาม เกทับ และ All-In',
    category: 'card',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 8,
    color: 'mint',
    coverUrl: '/images/games/poker.webp',
  },
  {
    id: 'g-chess',
    name: 'หมากรุกไทย · Makruk',
    description: 'ขุน เรือ ม้า โคน เม็ด และเบี้ย กติกาหมากรุกไทยครบถ้วน ดวลกลยุทธ์แบบตัวต่อตัว',
    category: 'board',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 2,
    color: 'sand',
    coverUrl: '/images/games/makruk.webp',
  },
  {
    id: 'g-tetris',
    name: 'บล็อกดรอป · Block Drop',
    description: 'เรียงบล็อกสุดคลาสสิก เล่นเดี่ยวฝึกฝีมือ หรือแข่งพร้อมกันหลายจอด้วยชุดบล็อกเดียวกัน',
    category: 'puzzle',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 6,
    color: 'blue',
    coverUrl: '/images/games/tetris.webp',
  },
  {
    id: 'g-pool',
    name: 'พูล · 8-Ball Pool',
    description: 'โต๊ะพูล 2D ฟิสิกส์สมจริง เล่นฝึกเดี่ยว ดวล 1v1 จับคู่ 2v2 หรือแข่งทำแต้ม เลือก 8-Ball / 9-Ball',
    category: 'action',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 4,
    color: 'mint',
    coverUrl: '/images/games/pool.webp',
  },
  {
    id: 'g-forest',
    name: 'Forest Survival — The Last Ember',
    description: 'สำรวจป่า 3D เก็บเสบียง สร้างแคมป์ และรักษากองไฟให้ผ่าน 100 คืน เล่นเดี่ยวหรือร่วมมือกับเพื่อน',
    category: 'adventure',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 4,
    color: 'orange',
    coverUrl: '/images/games/forest.webp',
  },
  {
    id: 'g-racing',
    name: 'ซิ่งทะลุสนาม · Turbo GP',
    description: 'แข่งรถมุมสูงแบบเรียลไทม์ 1–4 คน เลือกได้ 6 สนาม พร้อมระบบดริฟต์ชาร์จเทอร์โบและแถบเร่งความเร็ว',
    category: 'action',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 4,
    color: 'coral',
    coverUrl: '/images/games/racing.webp',
  },
];

const CLUB_FEATURES = [
  {
    Icon: Users,
    tone: 'is-accent',
    title: 'เปิดห้องไว ชวนเพื่อนง่าย',
    description: 'สร้างห้องส่วนตัวพร้อมรหัสห้อง ตั้งกติกาเองได้ หรือชวนเพื่อนในคลับเข้าร่วมโต๊ะได้ทันทีในคลิกเดียว',
  },
  {
    Icon: Eye,
    tone: 'is-gold',
    title: 'ชมเพื่อนเล่นสดได้ทันที',
    description: 'รองรับ Spectator Mode เข้าชมเพื่อนแข่งขันแบบเรียลไทม์ พร้อมระบบแชทในห้องและแชทคลับ',
  },
  {
    Icon: Trophy,
    tone: 'is-mint',
    title: 'ภารกิจ อันดับ และของสะสม',
    description: 'เก็บสถิติการเล่น ไต่อันดับ Leaderboard ทำภารกิจรายวัน/รายสัปดาห์ และปลดล็อกไอเท็มตกแต่งเกม',
  },
  {
    Icon: Globe,
    tone: 'is-blue',
    title: 'เล่นลื่นบนเบราว์เซอร์ทุกเครื่อง',
    description: 'ไม่ต้องติดตั้งแอป รองรับทั้งคอมพิวเตอร์ แท็บเล็ต และมือถือ สลับธีมสว่าง/มืดได้ตามสไตล์คุณ',
  },
] as const;

const START_STEPS = [
  {
    step: '01',
    title: 'สมัครสมาชิกฟรี',
    description: 'สร้างบัญชีผู้เล่นด้วยอีเมลหรือเข้าสู่ระบบด้วย Google เพื่อเริ่มใช้งานคลับได้ทันทีโดยไม่มีค่าใช้จ่าย',
  },
  {
    step: '02',
    title: 'เลือกเกมที่ชอบ เล่นเดี่ยวหรือชวนเพื่อน',
    description: 'เลือกจากคลังบอร์ดเกม เกมไพ่ พัซเซิล และมินิเกมหลายสิบเกม จะเล่นคนเดียวหรือเปิดห้องชวนเพื่อนก็ได้',
  },
  {
    step: '03',
    title: 'สะสมสถิติ ภารกิจ และของรางวัล',
    description: 'บันทึกประวัติการแข่งขันทุกแมตช์ ทำภารกิจรับเหรียญ และปลดล็อกของตกแต่งพิเศษในร้านค้าของคลับ',
  },
] as const;

function formatPlayersLabel(minPlayers: number, maxPlayers: number, mode: 'singleplayer' | 'multiplayer'): string {
  if (mode === 'singleplayer' || (minPlayers === 1 && maxPlayers === 1)) {
    return 'เล่นคนเดียว';
  }
  if (minPlayers === maxPlayers) {
    return `${minPlayers} คน`;
  }
  return `${minPlayers}–${maxPlayers} คน`;
}

export default function HeroLanding({
  catalog,
  highlights = null,
  hasPlayerSession = false,
  onEnterClub,
  onOpenAuth,
  onSelectGame,
}: HeroLandingProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const siteName = catalog?.site?.siteName?.trim() || 'G&G BOARD';
  const showReturningCta = Boolean(hasPlayerSession && onEnterClub);
  const categoriesMap = useMemo(
    () => ({ ...FALLBACK_CATEGORIES, ...(catalog?.categories ?? {}) }),
    [catalog?.categories],
  );

  const orderedGames = useMemo<PreviewGame[]>(() => {
    const source: PreviewGame[] = catalog?.games?.length ? catalog.games : FALLBACK_GAMES;
    const featuredIds = new Map<string, number>();
    (catalog?.slideshow?.items ?? []).forEach((item, index) => {
      const id = item.linkGameId || item.gameId;
      if (id && !featuredIds.has(id)) featuredIds.set(id, index);
    });
    return [...source].sort((a, b) => {
      const aFeatured = featuredIds.get(a.id);
      const bFeatured = featuredIds.get(b.id);
      if (aFeatured !== undefined && bFeatured !== undefined) return aFeatured - bFeatured;
      if (aFeatured !== undefined) return -1;
      if (bFeatured !== undefined) return 1;
      const aPlays = a.playCount ?? 0;
      const bPlays = b.playCount ?? 0;
      if (bPlays !== aPlays) return bPlays - aPlays;
      return 0;
    });
  }, [catalog?.games, catalog?.slideshow?.items]);

  const availableCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; label: string }[] = [];
    for (const game of orderedGames) {
      if (game.category && !seen.has(game.category)) {
        seen.add(game.category);
        list.push({ id: game.category, label: categoriesMap[game.category] || game.category });
      }
    }
    return list;
  }, [orderedGames, categoriesMap]);

  const activeCategory = selectedCategory === 'all' || availableCategories.some(c => c.id === selectedCategory)
    ? selectedCategory
    : 'all';

  const visibleGames = useMemo(() => {
    const filtered = activeCategory === 'all'
      ? orderedGames
      : orderedGames.filter(g => g.category === activeCategory);
    return filtered.slice(0, 8);
  }, [orderedGames, activeCategory]);

  const totalCatalogCount = highlights?.stats?.totalGames || catalog?.games?.length || 35;
  const remainingCount = Math.max(0, (activeCategory === 'all' ? orderedGames.length : orderedGames.filter(g => g.category === activeCategory).length) - visibleGames.length);

  const spotlightGame = orderedGames[0] ?? FALLBACK_GAMES[0];
  const showcaseThumbs = orderedGames.slice(1, 4);

  const popularGamesList = useMemo(() => {
    if (highlights?.popularGames?.length) {
      return highlights.popularGames.slice(0, 5);
    }
    return orderedGames.slice(0, 4).map(game => ({
      id: game.id,
      name: game.name,
      playCount: game.playCount ?? 0,
      activeRooms: 0,
    }));
  }, [highlights?.popularGames, orderedGames]);

  const topPlayersList = useMemo(
    () => (highlights?.topPlayers ?? []).slice(0, 5),
    [highlights?.topPlayers],
  );

  const stats = [
    {
      value: `${totalCatalogCount.toLocaleString('th-TH')}+`,
      label: 'เกมพร้อมเล่น',
      detail: 'ครบทั้งกระดาน ไพ่ ปาร์ตี้',
    },
    {
      value: highlights ? highlights.stats.onlinePlayers.toLocaleString('th-TH') : '1–8 คน',
      label: highlights ? 'ผู้เล่นออนไลน์ตอนนี้' : 'เล่นเดี่ยว & มัลติเพลเยอร์',
      detail: highlights
        ? highlights.stats.activeRooms > 0
          ? `${highlights.stats.activeRooms.toLocaleString('th-TH')} ห้องกำลังเปิดอยู่`
          : 'พร้อมเปิดห้องชวนเพื่อนได้ทันที'
        : 'เปิดห้องหรือเล่นคนเดียวได้',
    },
    {
      value: 'Live',
      label: 'ชมเพื่อนเล่นสด',
      detail: 'Spectator และแชทห้อง',
    },
    {
      value: 'Web',
      label: 'เล่นบนเบราว์เซอร์ทันที',
      detail: 'ไม่ต้องโหลดแอปเพิ่ม',
    },
  ];

  return (
    <div id="hero-top" className="hero-landing">
      <header className="hero-nav">
        <div className="hero-container hero-nav-inner">
          <a href="#hero-top" className="hero-brand" aria-label={`${siteName} หน้าแรก`}>
            <BrandImage className="hero-brand-img" />
            <span className="hero-brand-text">
              <strong>{siteName}</strong>
              <small>Board Game Club</small>
            </span>
          </a>

          <nav className="hero-nav-links" aria-label="เมนูลัดหน้าแรก">
            <a href="#hero-games">เกมยอดนิยม</a>
            <a href="#hero-community">บรรยากาศคลับ</a>
            <a href="#hero-features">จุดเด่น</a>
            <a href="#hero-steps">วิธีเริ่มเล่น</a>
          </nav>

          <div className="hero-nav-actions">
            <ThemeToggle />
            {showReturningCta ? (
              <button
                type="button"
                className="button primary hero-btn-register"
                onClick={onEnterClub}
              >
                <span>เข้าสู่คลับเลย</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="button secondary hero-btn-login"
                  onClick={() => onOpenAuth('login')}
                >
                  เข้าสู่ระบบ
                </button>
                <button
                  type="button"
                  className="button primary hero-btn-register"
                  onClick={() => onOpenAuth('register')}
                >
                  <span>สมัครสมาชิกฟรี</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="hero-main">
        <section className="hero-stage" aria-labelledby="hero-headline">
          <div className="hero-stage-glow" aria-hidden="true" />
          <div className="hero-container hero-stage-grid">
            <div className="hero-copy">
              <div className="hero-eyebrow">
                <Sparkles size={14} aria-hidden="true" />
                <span>คลับบอร์ดเกมและมินิเกมออนไลน์ · เล่นฟรีบนเบราว์เซอร์</span>
              </div>

              <h1 id="hero-headline">
                รวมโต๊ะบอร์ดเกมและมินิเกม
                <span className="hero-headline-accent">ชวนเพื่อนมาสนุกได้ทุกที่</span>
              </h1>

              <p className="hero-lead">
                {siteName} คลับบอร์ดเกมและมินิเกมออนไลน์ที่รวบรวมทั้งหมากรุก เกมไพ่ ปาร์ตี้ พัซเซิล และแอ็กชัน
                เปิดห้องส่วนตัวชวนเพื่อน เล่นเดี่ยวทำสถิติ หรือเข้าชมเพื่อนเล่นสดได้ครบจบในเบราว์เซอร์เดียว
              </p>

              <div className="hero-cta-row">
                {showReturningCta ? (
                  <>
                    <button
                      type="button"
                      className="button primary hero-cta-primary"
                      onClick={onEnterClub}
                    >
                      <Play size={18} aria-hidden="true" />
                      <span>เข้าสู่คลับเลย</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                    <a href="#hero-games" className="button secondary hero-cta-secondary">
                      <Gamepad2 size={17} aria-hidden="true" />
                      <span>เลือกดูเกมยอดนิยม</span>
                    </a>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="button primary hero-cta-primary"
                      onClick={() => onOpenAuth('register')}
                    >
                      <UserPlus size={18} aria-hidden="true" />
                      <span>สมัครสมาชิกเพื่อเริ่มเล่น</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="button secondary hero-cta-secondary"
                      onClick={() => onOpenAuth('login')}
                    >
                      <LogIn size={17} aria-hidden="true" />
                      <span>เข้าสู่ระบบ</span>
                    </button>
                  </>
                )}
              </div>

              <p className="hero-gate-hint">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>
                  {showReturningCta
                    ? 'บัญชีของคุณพร้อมใช้งานแล้ว กดเข้าสู่คลับหรือเลือกเกมที่ต้องการเพื่อเริ่มเล่นได้ทันที'
                    : 'ต้องสมัครสมาชิกหรือเข้าสู่ระบบก่อนเริ่มเล่นเกม เพื่อบันทึกสถิติ ภารกิจ และเล่นร่วมกับเพื่อนในคลับ'}
                </span>
              </p>

              <div className="hero-stats" aria-label="จุดเด่นของคลับ">
                {stats.map(item => (
                  <div className="hero-stat-card" key={item.label}>
                    <strong>{item.value}</strong>
                    <span>{item.label}</span>
                    <small>{item.detail}</small>
                  </div>
                ))}
              </div>
            </div>

            <div className="hero-showcase" aria-label="ตัวอย่างเกมเด่นในคลับ">
              <div className="hero-showcase-frame">
                <button
                  type="button"
                  className="hero-spotlight-card"
                  onClick={() => onSelectGame({ id: spotlightGame.id, name: spotlightGame.name })}
                >
                  <div className="hero-spotlight-media">
                    <GameArt
                      color={spotlightGame.color}
                      name={spotlightGame.name}
                      coverUrl={spotlightGame.coverUrl}
                      large
                    />
                    <div className="hero-spotlight-pills">
                      <span className="hero-pill is-featured">
                        <Sparkles size={12} aria-hidden="true" />
                        เกมแนะนำ
                      </span>
                      <span className="hero-pill is-dark">
                        <Users size={12} aria-hidden="true" />
                        {formatPlayersLabel(spotlightGame.minPlayers, spotlightGame.maxPlayers, spotlightGame.mode)}
                      </span>
                    </div>
                  </div>
                  <div className="hero-spotlight-body">
                    <div>
                      <span className="hero-card-category">
                        {categoriesMap[spotlightGame.category] || 'เกมในคลับ'}
                      </span>
                      <h2>{spotlightGame.name}</h2>
                    </div>
                    <span className="hero-spotlight-cta">
                      {showReturningCta ? <Play size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
                      {showReturningCta ? 'เข้าเล่นในคลับ' : 'สมัครเพื่อเข้าเล่น'}
                    </span>
                  </div>
                </button>

                <div className="hero-thumb-grid">
                  {showcaseThumbs.map(game => (
                    <button
                      type="button"
                      key={game.id}
                      className="hero-thumb-card"
                      onClick={() => onSelectGame({ id: game.id, name: game.name })}
                    >
                      <div className="hero-thumb-media">
                        <GameArt color={game.color} name={game.name} coverUrl={game.coverUrl} large />
                      </div>
                      <div className="hero-thumb-info">
                        <strong>{game.name}</strong>
                        <small>{formatPlayersLabel(game.minPlayers, game.maxPlayers, game.mode)}</small>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="hero-showcase-foot">
                  <span>
                    <Gamepad2 size={15} aria-hidden="true" />
                    คลิกเกมที่สนใจเพื่อสมัครสมาชิกและเข้าสู่โต๊ะเกมทันที
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="hero-games" className="hero-section hero-games-section" aria-labelledby="hero-games-title">
          <div className="hero-container">
            <div className="hero-section-head">
              <div>
                <span className="hero-section-eyebrow">คลังเกมในคลับ</span>
                <h2 id="hero-games-title">เกมยอดนิยมพร้อมเล่น</h2>
                <p>เลือกดูตัวอย่างเกมในคลับได้เลย ทุกเกมพร้อมเปิดห้องและเก็บสถิติทันทีหลังสมัครสมาชิกหรือเข้าสู่ระบบ</p>
              </div>
              <div className="hero-category-tabs" role="tablist" aria-label="กรองตามหมวดเกม">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === 'all'}
                  className={`hero-category-pill ${activeCategory === 'all' ? 'is-active' : ''}`}
                  onClick={() => setSelectedCategory('all')}
                >
                  ทั้งหมด ({orderedGames.length})
                </button>
                {availableCategories.map(cat => (
                  <button
                    type="button"
                    role="tab"
                    key={cat.id}
                    aria-selected={activeCategory === cat.id}
                    className={`hero-category-pill ${activeCategory === cat.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hero-games-grid">
              {visibleGames.map(game => (
                <article className="hero-game-card" key={game.id}>
                  <button
                    type="button"
                    className="hero-game-card-trigger"
                    onClick={() => onSelectGame({ id: game.id, name: game.name })}
                    aria-label={`สมัครเพื่อเข้าเล่น ${game.name}`}
                  >
                    <div className="hero-game-media">
                      <GameArt color={game.color} name={game.name} coverUrl={game.coverUrl} large />
                      <div className="hero-game-badges">
                        <span className="hero-game-badge">
                          {categoriesMap[game.category] || 'บอร์ดเกม'}
                        </span>
                        <span className="hero-game-badge is-players">
                          <Users size={12} aria-hidden="true" />
                          {formatPlayersLabel(game.minPlayers, game.maxPlayers, game.mode)}
                        </span>
                      </div>
                    </div>

                    <div className="hero-game-body">
                      <h3>{game.name}</h3>
                      <p>{game.description}</p>
                      <div className="hero-game-foot">
                        <span className="hero-game-mode">
                          {game.mode === 'singleplayer' ? 'โหมดเล่นเดี่ยว' : 'รองรับเล่นกับเพื่อน'}
                        </span>
                        <span className="hero-game-play-cta">
                          {showReturningCta ? <Play size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
                          <span>{showReturningCta ? 'เข้าเล่นในคลับ' : 'สมัครเพื่อเข้าเล่น'}</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </button>
                </article>
              ))}
            </div>

            <div className="hero-games-more">
              <p>
                {remainingCount > 0
                  ? `และยังมีเกมอีก ${remainingCount.toLocaleString('th-TH')} เกมรอคุณอยู่ในคลับหลังเข้าสู่ระบบ`
                  : `พร้อมเล่นครบทุกเกมในคลับ (${totalCatalogCount.toLocaleString('th-TH')}+ เกม) ทันทีหลังสมัครสมาชิก`}
              </p>
              <button
                type="button"
                className="button primary"
                onClick={() => (showReturningCta && onEnterClub ? onEnterClub() : onOpenAuth('register'))}
              >
                <span>{showReturningCta ? 'เข้าสู่คลับเพื่อเล่นทุกเกม' : 'สมัครสมาชิกเพื่อเข้าเล่นทุกเกม'}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        <section id="hero-community" className="hero-section hero-community-section" aria-labelledby="hero-community-title">
          <div className="hero-container">
            <div className="hero-section-head">
              <div>
                <span className="hero-section-eyebrow">บรรยากาศคลับสด</span>
                <h2 id="hero-community-title">บรรยากาศคลับสด &amp; อันดับผู้เล่นยอดนิยม</h2>
                <p>ติดตามความคึกคักของโต๊ะเกมในคลับ เกมที่กำลังฮิต และทำเนียบผู้เล่นแถวหน้าแบบเรียลไทม์</p>
              </div>
              <span className={`hero-live-pill ${highlights ? 'is-live' : ''}`} role="status">
                <Radio size={14} aria-hidden="true" />
                <span>{highlights ? 'ข้อมูลสดจากคลับตอนนี้' : 'พร้อมต้อนรับผู้เล่นทุกคน'}</span>
              </span>
            </div>

            <div className="hero-community-grid">
              <div className="hero-live-panel">
                <div className="hero-community-panel-head">
                  <div className="hero-community-panel-title">
                    <Activity size={18} aria-hidden="true" />
                    <h3>ความเคลื่อนไหวในคลับ</h3>
                  </div>
                  {highlights && highlights.stats.playingRooms > 0 && (
                    <span className="hero-playing-badge">
                      <span className="hero-live-dot" aria-hidden="true" />
                      กำลังแข่ง {highlights.stats.playingRooms.toLocaleString('th-TH')} ห้อง
                    </span>
                  )}
                </div>

                <div className="hero-live-metrics">
                  <div className="hero-live-metric is-online">
                    <strong>{highlights ? highlights.stats.onlinePlayers.toLocaleString('th-TH') : '—'}</strong>
                    <span>ผู้เล่นออนไลน์ตอนนี้</span>
                    <small>อัปเดตสถานะแบบสด</small>
                  </div>
                  <div className="hero-live-metric">
                    <strong>{highlights ? highlights.stats.activeRooms.toLocaleString('th-TH') : '—'}</strong>
                    <span>ห้องที่เปิดอยู่</span>
                    <small>
                      {highlights && highlights.stats.playingRooms > 0
                        ? `กำลังแข่งขัน ${highlights.stats.playingRooms.toLocaleString('th-TH')} ห้อง`
                        : 'รอเพื่อนและเปิดรับผู้ชม'}
                    </small>
                  </div>
                  <div className="hero-live-metric">
                    <strong>{highlights ? highlights.stats.totalMatches.toLocaleString('th-TH') : '—'}</strong>
                    <span>แมตช์ที่เล่นจบแล้ว</span>
                    <small>บันทึกสถิติครบทุกโต๊ะ</small>
                  </div>
                  <div className="hero-live-metric">
                    <strong>{totalCatalogCount.toLocaleString('th-TH')}+</strong>
                    <span>เกมพร้อมเล่น</span>
                    <small>อัปเดตและเพิ่มเกมต่อเนื่อง</small>
                  </div>
                </div>

                <div className="hero-popular-block">
                  <div className="hero-popular-head">
                    <Flame size={15} aria-hidden="true" />
                    <h4>เกมยอดนิยมในคลับ</h4>
                  </div>
                  {popularGamesList.length > 0 ? (
                    <ul className="hero-popular-list">
                      {popularGamesList.map((item, idx) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="hero-popular-row"
                            onClick={() => onSelectGame({ id: item.id, name: item.name })}
                          >
                            <span className="hero-popular-rank">{idx + 1}</span>
                            <span className="hero-popular-name">{item.name}</span>
                            <span className="hero-popular-meta">
                              {item.activeRooms > 0 && (
                                <span className="hero-popular-rooms">
                                  {item.activeRooms.toLocaleString('th-TH')} ห้องสด
                                </span>
                              )}
                              {item.playCount > 0 && (
                                <span className="hero-popular-plays">
                                  {item.playCount.toLocaleString('th-TH')} รอบ
                                </span>
                              )}
                              <ArrowRight size={14} aria-hidden="true" />
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="hero-community-fallback">
                      เลือกดูเกมทั้งหมดในคลับด้านบนแล้วชวนเพื่อนมาเปิดห้องแรกได้เลย
                    </p>
                  )}
                </div>
              </div>

              <div className="hero-leaderboard-panel">
                <div className="hero-community-panel-head">
                  <div className="hero-community-panel-title">
                    <Trophy size={18} aria-hidden="true" />
                    <h3>อันดับผู้เล่นยอดนิยม (Top 5)</h3>
                  </div>
                  <span className="hero-leaderboard-caption">สถิติชนะรวมทุกเกม</span>
                </div>

                {topPlayersList.length > 0 ? (
                  <ol className="hero-leaderboard-list">
                    {topPlayersList.map(player => {
                      const rankTone =
                        player.rank === 1 ? 'is-gold' : player.rank === 2 ? 'is-silver' : player.rank === 3 ? 'is-bronze' : '';
                      const winRate = player.matches > 0 ? Math.round((player.wins / player.matches) * 100) : 0;
                      return (
                        <li className={`hero-leaderboard-row ${rankTone}`} key={`${player.rank}-${player.name}`}>
                          <span className={`hero-rank-badge ${rankTone}`} aria-label={`อันดับที่ ${player.rank}`}>
                            {player.rank === 1 ? <Crown size={14} aria-hidden="true" /> : `#${player.rank}`}
                          </span>
                          <div className="hero-leaderboard-player">
                            <strong>{player.name}</strong>
                            <small>
                              เล่น {player.matches.toLocaleString('th-TH')} แมตช์
                              {player.matches > 0 ? ` · อัตราชนะ ${winRate}%` : ''}
                            </small>
                          </div>
                          <div className="hero-leaderboard-wins">
                            <strong>{player.wins.toLocaleString('th-TH')}</strong>
                            <span>ชนะ</span>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="hero-leaderboard-empty">
                    <span className="hero-leaderboard-empty-icon" aria-hidden="true">
                      <Trophy size={26} />
                    </span>
                    <h4>ยังไม่มีอันดับผู้เล่นในขณะนี้</h4>
                    <p>
                      {highlights
                        ? 'เข้ามาเปิดโต๊ะแรกและเก็บชัยชนะเพื่อขึ้นทำเนียบ Top 5 ของคลับได้เลย!'
                        : 'เข้าสู่คลับเพื่อดูอันดับผู้เล่นล่าสุดของแต่ละเกมและเริ่มสะสมสถิติของคุณ'}
                    </p>
                    <button
                      type="button"
                      className="button primary small"
                      onClick={() => (showReturningCta && onEnterClub ? onEnterClub() : onOpenAuth('register'))}
                    >
                      <span>{showReturningCta ? 'เข้าสู่คลับเลย' : 'สมัครสมาชิกเพื่อลงสนาม'}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="hero-leaderboard-foot">
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span>แสดงเฉพาะชื่อผู้เล่นและสถิติการแข่งขัน ปลอดภัย ไม่เปิดเผยข้อมูลส่วนตัว</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="hero-features" className="hero-section hero-features-section" aria-labelledby="hero-features-title">
          <div className="hero-container">
            <div className="hero-section-head is-centered">
              <span className="hero-section-eyebrow">ทำไมต้อง {siteName}</span>
              <h2 id="hero-features-title">ออกแบบมาเพื่อบรรยากาศคลับบอร์ดเกมที่เล่นด้วยกันได้จริง</h2>
              <p>ครบทั้งห้องเล่นเกม ระบบเพื่อน ชมสด และภารกิจสะสมรางวัลในอินเทอร์เฟซที่สะอาดตาและใช้งานง่าย</p>
            </div>

            <div className="hero-features-grid">
              {CLUB_FEATURES.map(({ Icon, tone, title, description }) => (
                <article className="hero-feature-card" key={title}>
                  <div className={`hero-feature-icon ${tone}`} aria-hidden="true">
                    <Icon size={22} />
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="hero-steps" className="hero-section hero-steps-section" aria-labelledby="hero-steps-title">
          <div className="hero-container">
            <div className="hero-section-head is-centered">
              <span className="hero-section-eyebrow">เริ่มต้นง่ายใน 3 ขั้นตอน</span>
              <h2 id="hero-steps-title">วิธีเริ่มเล่นในคลับ {siteName}</h2>
              <p>สมัครฟรีครั้งเดียว เข้าถึงทุกโต๊ะเกม ระบบเพื่อน และความก้าวหน้าของคุณได้ทุกอุปกรณ์</p>
            </div>

            <ol className="hero-steps-grid">
              {START_STEPS.map(item => (
                <li className="hero-step-card" key={item.step}>
                  <span className="hero-step-num" aria-hidden="true">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </li>
              ))}
            </ol>

            <div className="hero-cta-banner">
              <div className="hero-cta-banner-art" aria-hidden="true" />
              <div className="hero-cta-banner-content">
                <span className="hero-banner-pill">
                  <Sparkles size={14} aria-hidden="true" />
                  พร้อมเปิดโต๊ะแรกของคุณแล้วหรือยัง?
                </span>
                <h2>สมัครสมาชิก {siteName} ฟรี แล้วชวนเพื่อนมาดวลกันเลย</h2>
                <p>
                  สร้างบัญชีผู้เล่นเพื่อเข้าถึงเกมกว่า {totalCatalogCount.toLocaleString('th-TH')}+ เกม
                  ระบบห้องเล่นส่วนตัว อันดับผู้เล่น และภารกิจประจำวันได้ทันที
                </p>
                <div className="hero-cta-banner-actions">
                  {showReturningCta ? (
                    <button
                      type="button"
                      className="button primary hero-banner-primary"
                      onClick={onEnterClub}
                    >
                      <Play size={18} aria-hidden="true" />
                      <span>เข้าสู่คลับเลย</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="button primary hero-banner-primary"
                        onClick={() => onOpenAuth('register')}
                      >
                        <UserPlus size={18} aria-hidden="true" />
                        <span>สมัครสมาชิกเพื่อเริ่มเล่น</span>
                        <ArrowRight size={17} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="hero-banner-secondary"
                        onClick={() => onOpenAuth('login')}
                      >
                        มีบัญชีอยู่แล้ว · เข้าสู่ระบบ
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="hero-footer">
        <div className="hero-container hero-footer-inner">
          <div className="hero-footer-brand">
            <BrandImage className="hero-footer-logo" />
            <div>
              <strong>{siteName}</strong>
              <p>Every move brings us together. · Let’s play fair. Let’s play together.</p>
            </div>
          </div>

          <div className="hero-footer-links">
            <a href="#hero-games">เกมยอดนิยม</a>
            <a href="#hero-community">บรรยากาศคลับ</a>
            <a href="#hero-features">จุดเด่น</a>
            <a href="#hero-steps">วิธีเริ่มเล่น</a>
            {showReturningCta ? (
              <button type="button" className="hero-footer-action is-accent" onClick={onEnterClub}>
                เข้าสู่คลับเลย
              </button>
            ) : (
              <>
                <button type="button" className="hero-footer-action" onClick={() => onOpenAuth('login')}>
                  เข้าสู่ระบบ
                </button>
                <button type="button" className="hero-footer-action is-accent" onClick={() => onOpenAuth('register')}>
                  สมัครสมาชิกฟรี
                </button>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
