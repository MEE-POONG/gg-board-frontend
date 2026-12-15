import type { Socket } from 'socket.io-client';
import { useEffect, useState } from 'react';
import { BarChart3, Trophy } from 'lucide-react';
import type { Game, GameStat, Leaderboard, MatchRecord } from './types';
import { api, date, num } from './lib';
import { Avatar, Empty } from './ui';
import GamePickerButton from './GamePickerButton';
import { RESULT_LABEL, resultOf, scoreUnitFor } from './matchResults';


export default function Results({
  socket, refreshPlayer,
  games,
  matches,
  gameStats = [],
  memberId,
  memberName,
  memberAvatarUrl,
  initialGameId,
  initialVariant = 'all',
  onOpenProfile,
}: {
  socket: Socket | null;
  refreshPlayer: () => Promise<void>;
  games: Game[];
  matches: MatchRecord[];
  gameStats?: GameStat[];
  memberId?: string | null;
  memberName?: string | null;
  memberAvatarUrl?: string | null;
  initialGameId?: string;
  initialVariant?: string;
  onOpenProfile?: (memberId: string) => void;
}) {
  const available = (id?: string) => games.find(g => g.id === id);
  const defaultGame = available(initialGameId) || available(gameStats[0]?.gameId) || games[0];
  const [selection, select] = useState(() => ({
    gameId: defaultGame?.id || '',
    variant: defaultGame?.id === initialGameId && defaultGame?.leaderboardVariants?.some(v => v.id === initialVariant) ? initialVariant : 'all',
  }));
  const gameId = available(selection.gameId)?.id || defaultGame?.id || '';
  const variants = available(gameId)?.leaderboardVariants;
  const variant = variants?.some(v => v.id === selection.variant) ? selection.variant : 'all';
  const [metric, setMetric] = useState<'points' | 'game' | 'auto'>('auto');
  const [snapshot, setSnapshot] = useState<Leaderboard | null>(null);
  const [error, setError] = useState('');
  const board = snapshot?.gameId === gameId && snapshot.variant === variant ? snapshot : null;

  useEffect(() => {
    if (!gameId) return;
    let version = 0;
    let live = true;
    async function load() {
      const id = ++version;
      const query = new URLSearchParams({ variant, metric });
      try {
        const next = await api<Leaderboard>('/public/leaderboard/' + encodeURIComponent(gameId) + '?' + query);
        if (live && id === version) {
          setSnapshot(next);
          setError('');
        }
      } catch(e) {
        if (live && id === version) setError((e as Error).message);
      }
    }
    const update = (event: {gameId: string}) => {
      if (event.gameId === gameId) void load();
    };
    const resume = () => {
      if (!document.hidden) { void load(); void refreshPlayer(); }
    };
    setError('');
    void load();
    socket?.on('leaderboard:update', update);
    socket?.on('connect', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      live = false;
      socket?.off('leaderboard:update', update);
      socket?.off('connect', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [socket, gameId, variant, metric, refreshPlayer]);

  const solo = board?.mode === 'singleplayer';
  const unit = board?.scoreUnit || null;
  const byGameScore = board?.metric === 'bestGameScore';
  const rows = board?.rows.map(row => ({ ...row, shown: row.value })) ?? [];
  const valueLabel = byGameScore ? `${unit}สูงสุด` : solo ? 'คะแนนสูงสุด' : 'คะแนนแข่งขัน';
  const valueUnit = byGameScore ? unit! : 'คะแนน';
  const myRow = memberId ? rows.find(r => r.memberId === memberId) : undefined;
  const stat = gameStats.find(s => s.gameId === gameId);
  const resolvedMemberName = memberName || myRow?.name || '';
  const resolvedMemberAvatar = memberAvatarUrl !== undefined ? memberAvatarUrl : (myRow?.avatarUrl ?? null);



  return (
    <section className="results-view">
      <div className="results-heading" id="results-leaderboard">
        <div>
          <h2>
            <Trophy size={22} />
            อันดับผู้เล่น
          </h2>
          <p>
            {byGameScore
              ? `จัดอันดับด้วย${unit}สูงสุดที่เคยทำได้ใน 1 เกม · วิธีนับ: ${board?.scoreRule || unit}`
              : solo
                ? 'จัดอันดับด้วยคะแนนสูงสุดที่เซิร์ฟเวอร์ยืนยัน'
                : 'ชนะ 3 คะแนน · เสมอ 1 คะแนน · แพ้ 0 คะแนน'}{' '}
            · ไม่รวมการทดลองของแอดมิน
          </p>
        </div>
        <div className="results-filters">
          {!!variants?.length && (
            <div className="view-toggle" role="group" aria-label="กรองอันดับตามโหมดเกม">
              {variants.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className={variant === item.id ? 'selected' : ''}
                  aria-pressed={variant === item.id}
                  onClick={() => select({gameId, variant:item.id})}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {unit && (
            <div className="view-toggle" role="group" aria-label="เลือกวิธีจัดอันดับ">
              <button type="button" className={!byGameScore ? 'selected' : ''} aria-pressed={!byGameScore} onClick={() => setMetric('points')}>
                แพ้-ชนะ
              </button>
              <button type="button" className={byGameScore ? 'selected' : ''} aria-pressed={byGameScore} onClick={() => setMetric('game')}>
                {unit}สูงสุด
              </button>
            </div>
          )}
          <GamePickerButton
            label="เกมที่ดูอันดับ"
            title="เลือกเกมดูอันดับ"
            description="เลือกเกมเพื่อดูอันดับผู้เล่นและสถิติของคุณในเกมนั้น"
            games={[...games].sort((a, b) => Number(gameStats.some(s => s.gameId === b.id)) - Number(gameStats.some(s => s.gameId === a.id)))}
            value={gameId}
            onChange={id=>{select({gameId:id,variant:'all'});setMetric('auto');}}
            notes={Object.fromEntries(gameStats.map(s => [s.gameId, `เล่นแล้ว ${s.played} ครั้ง${s.rank ? ` · อันดับ #${s.rank}` : ''}`]))}
          />
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="podium" aria-label="ผู้เล่นสามอันดับแรก">
        {[1, 2, 3].map(rank => {
          const row = rows[rank - 1];
          return (
            <article className={`podium-place place-${rank}`} key={rank} aria-label={`อันดับ ${rank}`}>
              <div className="podium-player">
                {row ? (
                  <>
                    <Avatar onOpen={onOpenProfile && (()=>onOpenProfile(row.memberId))} name={row.name} index={rank - 1} avatarUrl={row.avatarUrl} />
                    <h3>
                      {onOpenProfile ? (
                        <button type="button" className="player-inline-link" onClick={() => onOpenProfile(row.memberId)}>
                          {row.name}
                        </button>
                      ) : (
                        row.name
                      )}
                    </h3>
                    <strong>
                      {num(row.shown)} <small>{valueUnit}</small>
                    </strong>
                    <p>
                      เล่น {row.played} ครั้ง · ชนะ {row.wins} ครั้ง
                    </p>
                  </>
                ) : (
                  <>
                    <Trophy className="empty-trophy" size={32} />
                    <h3>{board ? 'ยังไม่มีผู้เล่น' : error ? 'โหลดอันดับไม่ได้' : 'กำลังโหลด…'}</h3>
                    {board && <p>เล่นเกมจบเพื่อขึ้นอันดับ</p>}
                  </>
                )}
              </div>
              <div className="podium-step">
                <Trophy className={`rank-trophy rank-${rank}`} size={rank === 1 ? 21 : 17} aria-hidden="true" />
                <b>อันดับ {rank}</b>
              </div>
            </article>
          );
        })}
      </div>

      {!!rows.length && (
        <div className="panel leaderboard-table">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>อันดับ</th>
                  <th>ผู้เล่น</th>
                  <th>{valueLabel}</th>
                  <th>เล่น</th>
                  <th>{solo ? 'ชนะ' : 'ชนะ / เสมอ / แพ้'}</th>
                  {unit && !byGameScore && <th>{unit}สูงสุด</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.memberId} className={row.memberId === memberId ? 'is-me' : ''}>
                    <td>
                      <span className={`leaderboard-rank ${row.rank <= 3 ? `rank-${row.rank}` : ''}`}>
                        {row.rank <= 3 && <Trophy className={`rank-trophy rank-${row.rank}`} size={16} aria-hidden="true" />}
                        <strong>#{row.rank}</strong>
                      </span>
                    </td>
                    <td>
                      <span className="leaderboard-player">
                        <Avatar onOpen={onOpenProfile && (()=>onOpenProfile(row.memberId))} name={row.name} index={row.rank - 1} avatarUrl={row.avatarUrl} size="sm" />
                        <span className="leaderboard-player-name">
                          {onOpenProfile ? (
                            <button type="button" className="player-inline-link" onClick={() => onOpenProfile(row.memberId)}>
                              {row.name}
                            </button>
                          ) : (
                            row.name
                          )}
                          {row.memberId === memberId && <small className="me-tag"> (คุณ)</small>}
                        </span>
                      </span>
                    </td>
                    <td>
                      <strong className="board-value">{num(row.shown)} <small>{valueUnit}</small></strong>
                    </td>
                    <td>{row.played}</td>
                    <td>
                      {solo ? (
                        row.wins
                      ) : (
                        <span className="wdl">
                          <b className="stat-win">{row.wins}</b> / {row.draws} / <b className="stat-loss">{row.losses}</b>
                        </span>
                      )}
                    </td>
                    {unit && !byGameScore && <td>{row.bestGameScore !== null ? num(row.bestGameScore) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {memberId && (
        <MyGameStats onOpenProfile={onOpenProfile}
          stat={stat && board ? {...stat,rank:myRow?.rank??null,rankedPlayers:board.rankedPlayers??rows.length} : stat}
          gameName={board?.gameName || games.find(g => g.id === gameId)?.name || ''}
          matches={matches.filter(m => m.game_id === gameId)}
          memberId={memberId}
          memberName={resolvedMemberName}
          memberAvatarUrl={resolvedMemberAvatar}
        />
      )}

    </section>
  );
}

/** My statistics for one game: totals, win rate, best scores, streaks and recent form, from the server stats and my match history. */
function MyGameStats({
  onOpenProfile,
  stat,
  gameName,
  matches,
  memberId,
  memberName,
  memberAvatarUrl,
}: {
  onOpenProfile?: (id: string) => void;
  stat?: GameStat;
  gameName: string;
  matches: MatchRecord[];
  memberId: string;
  memberName?: string;
  memberAvatarUrl?: string | null;
}) {
  const finished = matches.filter(m => m.status === 'completed');
  const solo = stat ? stat.mode === 'singleplayer' : finished[0]?.mode === 'singleplayer';
  const kinds = finished.map(m => resultOf(m, memberId)); // newest first
  const form = kinds.slice(0, 10);
  let streak = 0;
  for (const kind of kinds) { if (kind === kinds[0]) streak++; else break; }
  let bestWinStreak = 0, run = 0;
  for (const kind of [...kinds].reverse()) { run = kind === 'win' ? run + 1 : 0; bestWinStreak = Math.max(bestWinStreak, run); }
  const mine = finished.map(m => m.scores.find(s => s.member_id === memberId)).filter((s): s is MatchRecord['scores'][number] => !!s);
  const unit = stat?.scoreUnit || finished.map(scoreUnitFor).find(Boolean);
  const gameScores = mine.map(s => s.game_score).filter((v): v is number => typeof v === 'number');
  const soloScores = solo ? mine.map(s => s.score) : [];
  const average = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);
  const winRate = stat && stat.played ? Math.round((stat.wins / stat.played) * 100) : null;
  const unfinished = matches.length - finished.length;

  if (!stat) {
    return (
      <section className="panel game-stats-panel">
        <div className="panel-heading">
          <div className="game-stats-head-player">
            {memberName && <Avatar onOpen={onOpenProfile && (()=>onOpenProfile(memberId))} name={memberName} avatarUrl={memberAvatarUrl} />}
            <div>
              <h2><BarChart3 size={20} />สถิติของฉัน · {gameName}</h2>
              <p>{memberName ? `${memberName} · ยังไม่เคยเล่นเกมนี้จนจบ` : 'ยังไม่เคยเล่นเกมนี้จนจบ'}</p>
            </div>
          </div>
        </div>
        <Empty title="ยังไม่มีสถิติในเกมนี้" description="เล่นให้จบสักรอบ แล้วคะแนน อัตราชนะ และสถิติจะขึ้นที่นี่" />
      </section>
    );
  }
  const rankTone = stat.rank === 1 ? 'gold' : stat.rank === 2 ? 'silver' : stat.rank === 3 ? 'bronze' : 'violet';
  const rankTrophyClass = stat.rank && stat.rank <= 3 ? `rank-trophy rank-${stat.rank}` : 'rank-trophy';
  const tiles: { label: string; value: string; hint?: string; tone?: string; trophy?: boolean }[] = solo
    ? [
      { label: 'เล่นจบ', value: num(stat.played), hint: unfinished ? `ออกก่อนจบ ${unfinished} ครั้ง` : undefined },
      { label: 'คะแนนสูงสุด', value: num(stat.bestScore), hint: 'คะแนน', tone: 'gold' },
      { label: 'คะแนนเฉลี่ย', value: average(soloScores) !== null ? num(average(soloScores)!) : '—', hint: 'จากรอบล่าสุด' },
      { label: 'รอบล่าสุด', value: soloScores.length ? num(soloScores[0]) : '—', hint: 'คะแนน' },
      { label: 'อันดับ', value: stat.rank ? `#${stat.rank}` : '—', hint: `จาก ${stat.rankedPlayers} คน`, tone: rankTone, trophy: true },
    ]
    : [
      { label: 'เล่นจบ', value: num(stat.played), hint: unfinished ? `ออกก่อนจบ ${unfinished} ครั้ง` : undefined },
      { label: 'อัตราชนะ', value: winRate !== null ? `${winRate}%` : '—', hint: `ชนะ ${stat.wins} · เสมอ ${stat.draws} · แพ้ ${stat.losses}`, tone: 'green' },
      { label: 'คะแนนแข่งขันรวม', value: num(stat.totalPoints), hint: 'ชนะ 3 · เสมอ 1 · แพ้ 0' },
      ...(unit ? [
        { label: `${unit}สูงสุด`, value: stat.bestGameScore !== null ? num(stat.bestGameScore) : '—', hint: 'ในหนึ่งเกม', tone: 'gold' },
        { label: `${unit}เฉลี่ย`, value: average(gameScores) !== null ? num(average(gameScores)!) : '—', hint: `จาก ${gameScores.length} เกม` },
      ] : []),
      { label: 'ชนะติดกันสูงสุด', value: num(bestWinStreak), hint: kinds[0] ? `ตอนนี้${RESULT_LABEL[kinds[0]]}ติดกัน ${streak} ครั้ง` : undefined },
      { label: 'อันดับ', value: stat.rank ? `#${stat.rank}` : '—', hint: `จาก ${stat.rankedPlayers} คน`, tone: rankTone, trophy: true },
    ];
  return (
    <section className="panel game-stats-panel" aria-labelledby="game-stats-title">
      <div className="panel-heading">
        <div className="game-stats-head-player">
          {memberName && <Avatar onOpen={onOpenProfile && (()=>onOpenProfile(memberId))} name={memberName} avatarUrl={memberAvatarUrl} />}
          <div>
            <h2 id="game-stats-title"><BarChart3 size={20} />สถิติของฉัน · {stat.gameName}</h2>
            <p>{memberName ? `${memberName} · ` : ''}{stat.lastPlayed ? `เล่นล่าสุด ${date(stat.lastPlayed)}` : 'สถิติจากเกมที่เล่นจบแล้ว'}</p>
          </div>
        </div>
      </div>
      <div className="game-stat-tiles">
        {tiles.map(tile => (
          <div key={tile.label} className={`game-stat-tile ${tile.tone ? `tone-${tile.tone}` : ''}`}>
            <span>{tile.label}</span>
            <strong className={tile.trophy ? 'game-stat-rank-value' : undefined}>
              {tile.trophy && <Trophy className={rankTrophyClass} size={20} aria-hidden="true" />}
              {tile.value}
            </strong>
            {tile.hint && <small>{tile.hint}</small>}
          </div>
        ))}
      </div>
      {!solo && stat.played > 0 && (
        <div className="game-stat-bar" aria-label={`ชนะ ${stat.wins} เสมอ ${stat.draws} แพ้ ${stat.losses}`}>
          <i className="win" style={{ flexGrow: stat.wins }} />
          <i className="draw" style={{ flexGrow: stat.draws }} />
          <i className="loss" style={{ flexGrow: stat.losses }} />
        </div>
      )}
      {form.length > 0 && (
        <div className="game-form">
          <span>ผลล่าสุด</span>
          <ol aria-label="ผล 10 เกมล่าสุด เรียงจากล่าสุด">
            {form.map((kind, i) => <li key={i} className={`form-${kind}`} title={RESULT_LABEL[kind]}>{kind === 'win' ? 'W' : kind === 'loss' ? 'L' : kind === 'draw' ? 'D' : '•'}</li>)}
          </ol>
        </div>
      )}
    </section>
  );
}
