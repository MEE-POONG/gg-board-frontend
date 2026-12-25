import { useEffect, useState } from 'react';
import { Check, Trophy } from 'lucide-react';
import GamePickerButton from './GamePickerButton';
import { api, num } from './lib';
import type { Game } from './types';
import { Coin, Empty } from './ui';

type GameAchievement = {
  id: string;
  gameId: string;
  gameName: string;
  name: string;
  description: string;
  metric: string;
  unit: string;
  target: number;
  progress: number;
  coins: number;
  active: boolean;
  claimed: boolean;
};

type Props = {
  games?: Game[];
  coinEnabled: boolean;
  busy: boolean;
  refreshKey: unknown;
  action: (task: () => Promise<unknown>, message: string) => Promise<void>;
};

function formatProgress(value: number, item: GameAchievement) {
  if (item.metric !== 'active_time') return num(value);
  const minutes = Math.floor(value / 60_000);
  return `${num(Math.floor(minutes / 60))}:${String(minutes % 60).padStart(2, '0')}`;
}

export default function PlayerAchievements({ games, coinEnabled, busy, refreshKey, action }: Props) {
  const [achievements, setAchievements] = useState<GameAchievement[] | null>(null);
  const [game, setGame] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    void api<{ achievements: GameAchievement[] }>('/player/game-achievements').then(result => {
      if (!live) return;
      setAchievements(result.achievements);
      setError('');
    }).catch(error => {
      if (live) setError(error.message);
    });
    return () => { live = false; };
  }, [refreshKey, retry]);

  const achievementGames = new Map<string, { name: string; rows: GameAchievement[] }>();
  for (const item of achievements ?? []) {
    const group = achievementGames.get(item.gameId);
    if (group) group.rows.push(item);
    else achievementGames.set(item.gameId, { name: item.gameName, rows: [item] });
  }
  const groups = Array.from(achievementGames).sort(([, a], [, b]) => a.name.localeCompare(b.name, 'th'));
  const selectedGame = achievementGames.has(game) ? game : '';
  const visible = selectedGame ? groups.filter(([id]) => id === selectedGame) : groups;
  const catalog = new Map(games?.map(item => [item.id, item]));
  const pickerGames: Game[] = groups.map(([id, group]) => {
    const existing = catalog.get(id);
    if (existing) return existing;
    return {
      id,
      name: group.name,
      description: '',
      engine: 'HTML5',
      minPlayers: 1,
      maxPlayers: 1,
      active: true,
      entryUrl: '/play',
      color: 'mint',
      genre: 'strategy',
      category: 'board',
      mode: 'singleplayer',
      runtime: 'external',
      dimensions: ['2D'],
      releaseStatus: 'available',
      license: '',
      sourceUrl: '',
      licenseUrl: '',
    };
  });
  const pickerNotes = Object.fromEntries(
    groups.map(([id, group]) => {
      const completed = group.rows.filter(r => r.progress >= r.target).length;
      return [id, `สำเร็จ ${completed}/${group.rows.length} รายการ`];
    }),
  );
  return (
    <section className="player-missions game-achievements" aria-labelledby="game-achievements-heading">
      <div className="game-achievement-header">
        <h2 id="game-achievements-heading"><Trophy size={20} aria-hidden="true"/> Achievement</h2>
        {pickerGames.length > 0 && (
          <GamePickerButton
            label="เลือกเกม"
            title="เลือกเกมดู Achievement"
            description="เลือกเกมจากหน้าปกด้านล่างเพื่อกรองรายการ Achievement"
            games={pickerGames}
            value={selectedGame}
            onChange={setGame}
            allOption={{ id: '', label: 'ทุกเกม', description: `ดู Achievement ทั้งหมด (${groups.length} เกม)` }}
            notes={pickerNotes}
          />
        )}
      </div>
      {error && <p className="notice" role="alert">{error} <button type="button" className="text-button" onClick={() => setRetry(value => value + 1)}>ลองอีกครั้ง</button></p>}
      {!achievements && !error && <p className="muted" role="status">กำลังโหลด Achievement…</p>}
      {achievements?.length === 0 && <Empty title="ยังไม่มี Achievement ที่พร้อมให้เล่น"/>}
      {visible.map(([id, group]) => <div className="game-achievement-group" key={id}>
        <h3>{group.name}</h3>
        {group.rows.map(item => {
          const completed = item.progress >= item.target;
          return <article className="panel mission-row" key={item.id}>
            <span className="mission-symbol"><Trophy size={21} aria-hidden="true"/></span>
            <div className="player-mission-details">
              <h4>{item.name}</h4>
              {item.description && <p className="player-mission-condition">{item.description}</p>}
              <div className="player-mission-progress">
                <progress aria-label={`ความคืบหน้า ${item.name} · ${group.name}`} value={item.progress} max={item.target}/>
                <small>{formatProgress(item.progress, item)} / {formatProgress(item.target, item)} {item.unit}</small>
              </div>
            </div>
            <Coin value={item.coins}/>
            <div className="player-mission-actions">
              <button type="button" className={`button ${item.claimed ? 'secondary' : 'primary'}`}
                aria-label={`${item.claimed ? 'รับแล้ว' : 'รับ G&G Coin'} · ${item.name} · ${group.name}`}
                disabled={!coinEnabled || busy || !completed || !item.active || item.claimed}
                onClick={() => void action(
                  () => api(`/player/game-achievements/${encodeURIComponent(item.id)}/claim`, {}),
                  'รับ G&G Coin จากความสำเร็จแล้ว',
                )}>
                {item.claimed ? <><Check size={16}/>รับแล้ว</> : item.active ? 'รับ G&G Coin' : 'พักชั่วคราว'}
              </button>
            </div>
          </article>;
        })}
      </div>)}
    </section>
  );
}
