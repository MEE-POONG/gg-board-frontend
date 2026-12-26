'use client';

import { useMemo, useState, type ComponentType } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  ChevronDown,
  ChevronLeft,
  Crown,
  DoorOpen,
  Flag,
  Gamepad2,
  History,
  LayoutGrid,
  Menu,
  MessageSquareText,
  MonitorSmartphone,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Trophy,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import ClubPromo from './ClubPromo';
import FeaturedSlideshow from './FeaturedSlideshow';
import ThemeToggle from './ThemeToggle';
import { num } from './lib';
import { getGameMobileBadge, isMobileReadyGame } from './mobileSupport';
import type { SiteThemePayload } from './theme';
import type { Game, MaintenanceState, PublicHighlights, SlideshowConfig, SlideshowPageTarget } from './types';
import { GameArt, Logo } from './ui';
import './club-surface.css';
import './hero-landing.css';

export type HeroLandingCatalog = {
  games: Game[];
  site?: { siteName?: string; coinEnabled?: boolean; theme?: string; themeUpdatedAt?: string | null };
  slideshow?: SlideshowConfig;
  theme?: SiteThemePayload;
  maintenance?: MaintenanceState | null;
  categories?: Record<string, string>;
  genres?: Record<string, string>;
};

type HeroLandingProps = {
  catalog: HeroLandingCatalog | null;
  highlights?: PublicHighlights | null;
  hasPlayerSession?: boolean;
  onEnterClub?: () => void;
  onOpenAuth: (mode: 'login' | 'register', gateNotice?: string) => void;
  onSelectGame: (game: { id: string; name: string }) => void;
};

type GuestNavItem = {
  id: string;
  label: string;
  shortLabel?: string;
  Icon: ComponentType<{ size?: number }>;
};

const GUEST_NAV: GuestNavItem[] = [
  { id: 'games', label: 'เลือกเกม', Icon: Gamepad2 },
  { id: 'rooms', label: 'ห้อง', Icon: DoorOpen },
  { id: 'friends', label: 'เพื่อน', Icon: Users },
  { id: 'wallet', label: 'กระเป๋าเหรียญ', Icon: Wallet },
  { id: 'notifications', label: 'แจ้งเตือน', Icon: Bell },
  { id: 'missions', label: 'ภารกิจและความสำเร็จ', shortLabel: 'ภารกิจ', Icon: Flag },
  { id: 'shop', label: 'ร้านค้า', Icon: ShoppingBag },
  { id: 'bag', label: 'คลังไอเท็ม', Icon: Package },
  { id: 'results', label: 'อันดับ & สถิติ', Icon: Trophy },
  { id: 'history', label: 'ประวัติการเล่น', Icon: History },
  { id: 'feedback', label: 'Feedback', Icon: MessageSquareText },
  { id: 'profile', label: 'โปรไฟล์', Icon: UserRound },
];

const SLIDESHOW_PAGE_LABELS: Record<SlideshowPageTarget, string> = {
  missions: 'ภารกิจและความสำเร็จ',
  shop: 'ร้านค้า',
  wallet: 'กระเป๋าเหรียญ',
  bag: 'คลังไอเท็ม',
  results: 'อันดับ & สถิติ',
  history: 'ประวัติการเล่น',
  profile: 'โปรไฟล์',
};

const FALLBACK_GAMES: Game[] = [
  {
    id: 'g-tycoon',
    name: 'เศรษฐีรอบโลก · World Tycoon',
    description: 'เกมเศรษฐีกระดาน 32 ช่อง เลือกได้ 9 แผนที่ สร้างแลนด์มาร์ก ชวนเพื่อนดวลเดือดหรือเล่นทีม 2v2',
    category: 'board',
    genre: 'strategy',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 4,
    color: 'yellow',
    coverUrl: '/images/games/tycoon.webp?v=2',
    engine: 'tycoon',
    runtime: 'tycoon',
    dimensions: ['2D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-colorone',
    name: 'คัลเลอร์วัน · Color One',
    description: 'เกมไพ่จับคู่สีและเลขสุดมันส์ รองรับ 2–8 คน พร้อมกติกาลงแทรก โหมด Flip และต่อการ์ดบวก',
    category: 'card',
    genre: 'party',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 8,
    color: 'coral',
    coverUrl: '/images/games/colorone.webp',
    engine: 'colorone',
    runtime: 'colorone',
    dimensions: ['2D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-poker',
    name: 'โป๊กเกอร์ · Texas Hold’em',
    description: 'เท็กซัสโฮลเอ็ม โนลิมิต 2–8 คน แจกไพ่ส่วนตัวฝั่งเซิร์ฟเวอร์ รองรับเช็ค ตาม เกทับ และ All-In',
    category: 'card',
    genre: 'strategy',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 8,
    color: 'mint',
    coverUrl: '/images/games/poker.webp',
    engine: 'poker',
    runtime: 'poker',
    dimensions: ['2D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-chess',
    name: 'หมากรุกไทย · Makruk',
    description: 'ขุน เรือ ม้า โคน เม็ด และเบี้ย กติกาหมากรุกไทยครบถ้วน ดวลกลยุทธ์แบบตัวต่อตัว',
    category: 'board',
    genre: 'strategy',
    mode: 'multiplayer',
    minPlayers: 2,
    maxPlayers: 2,
    color: 'sand',
    coverUrl: '/images/games/makruk.webp',
    engine: 'makruk',
    runtime: 'makruk',
    dimensions: ['2D', '3D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-tetris',
    name: 'บล็อกดรอป · Block Drop',
    description: 'เรียงบล็อกสุดคลาสสิก เล่นเดี่ยวฝึกฝีมือ หรือแข่งพร้อมกันหลายจอด้วยชุดบล็อกเดียวกัน',
    category: 'puzzle',
    genre: 'arcade',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 6,
    color: 'blue',
    coverUrl: '/images/games/tetris.webp',
    engine: 'tetris',
    runtime: 'tetris',
    dimensions: ['2D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-pool',
    name: 'พูล · 8-Ball Pool',
    description: 'โต๊ะพูล 2D ฟิสิกส์สมจริง เล่นฝึกเดี่ยว ดวล 1v1 จับคู่ 2v2 หรือแข่งทำแต้ม เลือก 8-Ball / 9-Ball',
    category: 'action',
    genre: 'sports',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 4,
    color: 'mint',
    coverUrl: '/images/games/pool.webp',
    engine: 'pool',
    runtime: 'pool',
    dimensions: ['2D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-forest',
    name: 'Forest Survival — The Last Ember',
    description: 'สำรวจป่า 3D เก็บเสบียง สร้างแคมป์ และรักษากองไฟให้ผ่าน 100 คืน เล่นเดี่ยวหรือร่วมมือกับเพื่อน',
    category: 'adventure',
    genre: 'survival',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 4,
    color: 'orange',
    coverUrl: '/images/games/forest.webp',
    engine: 'forest',
    runtime: 'forest',
    dimensions: ['3D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
  {
    id: 'g-racing',
    name: 'ซิ่งทะลุสนาม · Turbo GP',
    description: 'แข่งรถมุมสูงแบบเรียลไทม์ 1–4 คน เลือกได้ 6 สนาม พร้อมระบบดริฟต์ชาร์จเทอร์โบและแถบเร่งความเร็ว',
    category: 'action',
    genre: 'racing',
    mode: 'multiplayer',
    minPlayers: 1,
    maxPlayers: 4,
    color: 'coral',
    coverUrl: '/images/games/racing.webp',
    engine: 'racing',
    runtime: 'racing',
    dimensions: ['2D'],
    active: true,
    entryUrl: '',
    releaseStatus: 'available',
    license: '',
    sourceUrl: '',
    licenseUrl: '',
    playCount: 0,
  },
];

export default function HeroLanding({
  catalog,
  highlights = null,
  hasPlayerSession = false,
  onEnterClub,
  onOpenAuth,
  onSelectGame,
}: HeroLandingProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  const siteName = catalog?.site?.siteName?.trim() || 'G&G BOARD';
  const showReturningCta = Boolean(hasPlayerSession);

  const gamesList = useMemo<Game[]>(
    () => (catalog?.games?.length ? catalog.games : FALLBACK_GAMES),
    [catalog?.games],
  );

  const mobileReadyCount = useMemo(
    () => gamesList.filter(game => isMobileReadyGame(game.runtime)).length,
    [gamesList],
  );

  const showSlideshow = useMemo(() => {
    if (!catalog?.slideshow?.enabled || !catalog.slideshow.items?.length) return false;
    const byId = new Map(gamesList.map(g => [g.id, g]));
    return catalog.slideshow.items.some(raw => {
      if (!raw) return false;
      const imageType = raw.imageType || (raw.imageUrl && !raw.gameId ? 'upload' : 'game');
      if (imageType === 'game') return Boolean(raw.gameId && byId.has(raw.gameId));
      return Boolean(raw.imageUrl);
    });
  }, [catalog?.slideshow, gamesList]);

  const topPlayers = useMemo(
    () => (highlights?.topPlayers ?? []).slice(0, 5),
    [highlights?.topPlayers],
  );

  const requireAuth = (notice?: string, mode: 'login' | 'register' = 'register') => {
    setMobileMenu(false);
    if (showReturningCta && onEnterClub) {
      onEnterClub();
      return;
    }
    onOpenAuth(mode, notice);
  };

  const navButton = ({ id, label, shortLabel, Icon }: GuestNavItem) => {
    const isActive = id === 'games';
    return (
      <button
        key={id}
        type="button"
        className={`player-nav-item ${isActive ? 'active' : ''}`}
        aria-label={label}
        title={label}
        data-nav={id}
        aria-current={isActive ? 'page' : undefined}
        onClick={() =>
          requireAuth(`กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อเข้าใช้งานเมนู "${label}"`)
        }
      >
        <Icon size={19} />
        <span>{shortLabel ?? label}</span>
      </button>
    );
  };

  return (
    <div
      className={`player-app club-player club-guest-lobby${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}
    >
      <header className="player-header">
        <div className="club-brand">
          <Logo
            href="/play"
            onClick={() =>
              showReturningCta && onEnterClub ? onEnterClub() : onOpenAuth('login')
            }
          />
          <span aria-hidden="true">{siteName}</span>
        </div>

        <div className="player-account">
          <ThemeToggle />
          {showReturningCta ? (
            <a
              href="/play"
              className="button primary club-guest-auth-btn"
              onClick={event => {
                if (onEnterClub) {
                  event.preventDefault();
                  onEnterClub();
                }
              }}
            >
              <span>เข้าสู่คลับเลย</span>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          ) : (
            <>
              <button
                type="button"
                className="button secondary club-guest-auth-btn is-login"
                onClick={() => onOpenAuth('login')}
              >
                เข้าสู่ระบบ
              </button>
              <button
                type="button"
                className="button primary club-guest-auth-btn is-register"
                onClick={() => onOpenAuth('register')}
              >
                สมัครสมาชิก
              </button>
            </>
          )}
        </div>
      </header>

      {catalog?.maintenance?.enabled && (
        <div className="maintenance-banner" role="status" aria-live="polite">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>
            <strong>ระบบกำลังเตรียมปิดปรับปรุงชั่วคราว</strong>
            {catalog.maintenance.message ? ` — ${catalog.maintenance.message}` : ''}
            {' '}(ห้องที่กำลังเล่นอยู่สามารถเล่นต่อจนจบได้ แต่จะงดสร้างห้องใหม่ชั่วคราว)
          </span>
        </div>
      )}

      <div className="player-shell">
        <aside className="player-sidebar" data-mobile-open={mobileMenu}>
          <button
            type="button"
            className="sidebar-toggle"
            aria-controls="player-nav"
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'}
            title={sidebarCollapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'}
            onClick={() => setSidebarCollapsed(value => !value)}
          >
            <ChevronLeft size={19} aria-hidden="true" />
          </button>

          <nav id="player-nav" className="player-nav" aria-label="เมนูผู้เล่น">
            {GUEST_NAV.slice(0, 4).map(navButton)}
            <button
              type="button"
              className="club-mobile-menu"
              aria-expanded={mobileMenu}
              aria-controls="player-nav-more"
              onClick={() => setMobileMenu(value => !value)}
            >
              {mobileMenu ? <X size={20} /> : <Menu size={20} />}
              <span>เมนู</span>
            </button>
            <div id="player-nav-more" className="club-nav-more">
              {GUEST_NAV.slice(4).map(navButton)}
            </div>
          </nav>
        </aside>

        <main className="player-main">
          <div className="player-title club-page-title">
            <div>
              <h1>เล่นบอร์ดเกม</h1>
              <p>
                {showReturningCta
                  ? `ยินดีต้อนรับกลับสู่คลับ ${siteName} — กดเข้าสู่คลับหรือเลือกเกมเพื่อเริ่มเล่นได้ทันที`
                  : `ยินดีต้อนรับสู่คลับ ${siteName} — สมัครสมาชิกหรือเข้าสู่ระบบเพื่อเริ่มเล่นเกมและชวนเพื่อน`}
              </p>
            </div>
            <div
              className="club-online-pill"
              role="status"
              aria-live="polite"
              title={
                highlights ? 'จำนวนผู้เล่นที่ออนไลน์อยู่ขณะนี้' : 'จำนวนเกมพร้อมเล่นในคลับ'
              }
            >
              <span className="club-online-dot" aria-hidden="true" />
              {highlights ? (
                <>
                  <strong>{highlights.stats.onlinePlayers.toLocaleString('th-TH')}</strong>
                  <span>คนออนไลน์อยู่ตอนนี้</span>
                </>
              ) : (
                <>
                  <strong>{gamesList.length.toLocaleString('th-TH')}</strong>
                  <span>เกมพร้อมเล่นในคลับ</span>
                </>
              )}
            </div>
          </div>

          {showSlideshow && catalog?.slideshow ? (
            <FeaturedSlideshow
              config={catalog.slideshow}
              games={gamesList}
              onSelectGame={game => onSelectGame({ id: game.id, name: game.name })}
              onNavigatePage={page =>
                requireAuth(
                  `กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อเข้าใช้งานเมนู "${SLIDESHOW_PAGE_LABELS[page] || page}"`,
                )
              }
              onExternalLink={title =>
                requireAuth(`กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อดูรายละเอียด "${title}"`)
              }
              onStaticClick={title =>
                requireAuth(`กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อเข้าใช้งาน "${title}"`)
              }
            />
          ) : (
            <ClubPromo className="club-lobby-hero">
              <h2>
                เกมที่อยากเล่น
                <br />
                เพื่อนที่อยากชวน
              </h2>
              <button
                type="button"
                className="club-lobby-action"
                onClick={() =>
                  requireAuth('สมัครสมาชิกหรือเข้าสู่ระบบเพื่อเริ่มเล่นเกมและชวนเพื่อน')
                }
              >
                {showReturningCta ? 'เข้าสู่คลับเลย' : 'สมัครสมาชิกเพื่อเริ่มเล่น'}{' '}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </ClubPromo>
          )}

          <div className="club-library-heading">
            <h2 id="club-game-list" className="club-game-list-title" tabIndex={-1}>
              เกมทั้งหมด
            </h2>
            <span>{gamesList.length.toLocaleString('th-TH')} เกม</span>
          </div>

          <div className="gg-filter-bar" role="search" aria-label="ค้นหาและกรองเกม">
            <div
              className="gg-search-field club-guest-search-field"
              onClick={() => requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อค้นหาเกมในคลับ')}
            >
              <Search size={17} className="gg-search-icon" aria-hidden="true" />
              <input
                type="text"
                readOnly
                aria-label="ค้นหาเกมสำหรับเล่น"
                placeholder="ค้นหาชื่อเกมที่อยากเล่น…"
                onFocus={event => {
                  event.currentTarget.blur();
                  requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อค้นหาเกมในคลับ');
                }}
              />
            </div>

            <div className="gg-dropdown">
              <button
                type="button"
                className="gg-dropdown-trigger"
                aria-label="หมวดหมู่"
                onClick={() => requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อกรองหมวดหมู่เกม')}
              >
                <span className="gg-dropdown-icon" aria-hidden="true">
                  <LayoutGrid size={16} />
                </span>
                <span className="gg-dropdown-text">
                  <small>หมวดหมู่</small>
                  <strong>ทุกหมวดหมู่</strong>
                </span>
                <ChevronDown size={16} className="gg-dropdown-chevron" aria-hidden="true" />
              </button>
            </div>

            <div className="gg-dropdown">
              <button
                type="button"
                className="gg-dropdown-trigger"
                aria-label="ประเภทการเล่น"
                onClick={() => requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อกรองประเภทการเล่น')}
              >
                <span className="gg-dropdown-icon" aria-hidden="true">
                  <Users size={16} />
                </span>
                <span className="gg-dropdown-text">
                  <small>ประเภทการเล่น</small>
                  <strong>ทุกประเภท</strong>
                </span>
                <ChevronDown size={16} className="gg-dropdown-chevron" aria-hidden="true" />
              </button>
            </div>

            <div className="gg-dropdown">
              <button
                type="button"
                className="gg-dropdown-trigger"
                aria-label="มุมมองเกม"
                onClick={() => requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อกรองมุมมองเกม')}
              >
                <span className="gg-dropdown-icon" aria-hidden="true">
                  <Box size={16} />
                </span>
                <span className="gg-dropdown-text">
                  <small>มุมมองเกม</small>
                  <strong>2D &amp; 3D</strong>
                </span>
                <ChevronDown size={16} className="gg-dropdown-chevron" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              className="gg-mobile-toggle"
              aria-pressed={false}
              title="แสดงเฉพาะเกมที่เหมาะกับการเล่นบนมือถือ"
              onClick={() =>
                requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อกรองเกมที่เหมาะกับมือถือ')
              }
            >
              <Smartphone size={16} aria-hidden="true" />
              <span>เหมาะกับมือถือ</span>
              {mobileReadyCount > 0 && <em>{mobileReadyCount}</em>}
            </button>

            <button
              type="button"
              className="gg-fav-toggle"
              aria-pressed={false}
              onClick={() => requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อดูรายการเกมที่ชอบ')}
            >
              <Star size={16} aria-hidden="true" />
              <span>เกมที่ชอบ</span>
            </button>
          </div>

          <div className="player-game-grid">
            {gamesList.map(game => {
              const mobileBadge = getGameMobileBadge(game.runtime);
              const playersLabel =
                game.minPlayers === game.maxPlayers
                  ? `${game.maxPlayers} คน`
                  : `${game.minPlayers}–${game.maxPlayers} คน`;
              return (
                <article className="game-card is-poster-card" key={game.id}>
                  <span
                    className={`game-poster-mobile-badge is-${mobileBadge.tier}`}
                    title={mobileBadge.title}
                  >
                    {mobileBadge.tier === 'desktop' ? (
                      <MonitorSmartphone size={12} aria-hidden="true" />
                    ) : (
                      <Smartphone size={12} aria-hidden="true" />
                    )}
                    <span className="is-full">{mobileBadge.label}</span>
                    <span className="is-short">{mobileBadge.compactLabel}</span>
                  </span>
                  <button
                    type="button"
                    className="game-favorite-button"
                    aria-label={`ปักหมุด ${game.name}`}
                    aria-pressed={false}
                    title="สมัครสมาชิกหรือเข้าสู่ระบบเพื่อปักหมุดเกมที่ชอบ"
                    onClick={event => {
                      event.stopPropagation();
                      requireAuth(
                        `กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อปักหมุดเกมโปรด "${game.name}"`,
                      );
                    }}
                  >
                    <Star size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="game-poster-trigger"
                    aria-label={`เล่น ${game.name} (${playersLabel})`}
                    onClick={() => onSelectGame({ id: game.id, name: game.name })}
                  >
                    <GameArt
                      gameId={game.id}
                      name={game.name}
                      color={game.color}
                      coverUrl={game.coverUrl}
                      large
                    />
                    <div className="game-poster-overlay">
                      <h2 title={game.name}>{game.name}</h2>
                      <div className="game-poster-meta-row">
                        <span className="game-poster-players">
                          <Users size={13} aria-hidden="true" />
                          {playersLabel}
                        </span>
                        <span
                          className="game-poster-plays"
                          title="จำนวนครั้งที่ผู้เล่นเล่นจบเกมนี้ทั้งหมด"
                        >
                          <Gamepad2 size={13} aria-hidden="true" />
                          เล่นแล้ว {num(game.playCount ?? 0)} ครั้ง
                        </span>
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>

          <p className="under-note">
            <ShieldCheck size={15} aria-hidden="true" />
            ผลและคะแนนตรวจสอบบนเซิร์ฟเวอร์
          </p>

          {topPlayers.length > 0 && (
            <section
              className="panel club-guest-leaderboard"
              aria-labelledby="club-guest-leaderboard-title"
            >
              <div className="panel-heading">
                <div>
                  <h2 id="club-guest-leaderboard-title">
                    <Trophy size={18} aria-hidden="true" />
                    อันดับผู้เล่นยอดนิยม
                  </h2>
                  <p>สถิติชัยชนะรวมทุกเกมในคลับ</p>
                </div>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() =>
                    requireAuth('กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อดูอันดับ & สถิติทั้งหมด')
                  }
                >
                  <span>ดูอันดับทั้งหมด</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
              <ol className="club-guest-rank-list">
                {topPlayers.map(player => {
                  const rankTone =
                    player.rank === 1
                      ? 'is-gold'
                      : player.rank === 2
                        ? 'is-silver'
                        : player.rank === 3
                          ? 'is-bronze'
                          : '';
                  const winRate =
                    player.matches > 0 ? Math.round((player.wins / player.matches) * 100) : 0;
                  return (
                    <li key={`${player.rank}-${player.name}`}>
                      <button
                        type="button"
                        className={`club-guest-rank-row ${rankTone}`}
                        onClick={() =>
                          requireAuth(
                            'กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อดูอันดับ & สถิติผู้เล่น',
                          )
                        }
                      >
                        <span
                          className={`club-guest-rank-badge ${rankTone}`}
                          aria-label={`อันดับที่ ${player.rank}`}
                        >
                          {player.rank === 1 ? (
                            <Crown size={14} aria-hidden="true" />
                          ) : (
                            `#${player.rank}`
                          )}
                        </span>
                        <span className="club-guest-rank-player">
                          <strong>{player.name}</strong>
                          <small>
                            เล่น {player.matches.toLocaleString('th-TH')} แมตช์
                            {player.matches > 0 ? ` · อัตราชนะ ${winRate}%` : ''}
                          </small>
                        </span>
                        <span className="club-guest-rank-wins">
                          <strong>{player.wins.toLocaleString('th-TH')}</strong>
                          <small>ชนะ</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          <footer className="page-footer">
            <span>G&amp;G BOARD · Every move brings us together.</span>
            <span>Let’s play fair. Let’s play together.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
