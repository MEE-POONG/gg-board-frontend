import { useEffect, useState } from 'react';
import { Crown, Download, History } from 'lucide-react';
import type { Game, MatchRecord } from './types';
import { date, num } from './lib';
import { Badge, Dialog, Empty } from './ui';
import GamePickerButton from './GamePickerButton';
import { RESULT_LABEL, STATUS, VARIANT_LABELS, resultOf, scoreUnitFor, type HistoryTab, type ResultKind } from './matchResults';

/** Play history page: every match, split by result (win / loss / draw / unfinished) and filtered by game. */
export default function MatchHistory({ games, matches, memberId, initialGameId, onOpenProfile }: { games: Game[]; matches: MatchRecord[]; memberId?: string | null; initialGameId?: string; onOpenProfile?: (memberId: string) => void }) {
  const [historyGame, setHistoryGame] = useState<string>(initialGameId || 'all');
  const [historyTab, setHistoryTab] = useState<HistoryTab|'practice'>('all');
  const [detail, setDetail] = useState<MatchRecord | null>(null);
  useEffect(() => { if (initialGameId) setHistoryGame(initialGameId); }, [initialGameId]);

  const gameMatches = matches.filter(m => {
    if (historyGame !== 'all' && m.game_id !== historyGame) return false;
    return true;
  });
  const counts = gameMatches.reduce<Record<string, number>>((acc, m) => {
    if(m.record?.practice){acc.practice=(acc.practice||0)+1;return acc;}
    const kind = resultOf(m, memberId);
    acc[kind] = (acc[kind] || 0) + 1;
    return acc;
  }, {});
  const tabs: (HistoryTab|'practice')[] = memberId
    ? (['all', 'win', 'loss', 'draw', 'solo', 'unfinished'] as HistoryTab[]).filter(tab => tab === 'all' || tab === 'win' || tab === 'loss' || counts[tab])
    : (['all', 'unfinished'] as HistoryTab[]);
  if(memberId)tabs.push('practice');
  const history = gameMatches.filter(m=>historyTab==='practice'?m.record?.practice:
    historyTab==='all'||(!m.record?.practice&&resultOf(m,memberId)===historyTab));
  const playedGames = games.filter(g => matches.some(m => m.game_id === g.id));

  function download(match: MatchRecord) {
    const blob = new Blob([match.record.notation || JSON.stringify(match.record, null, 2)], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${match.game_name}-${match.id}.${match.record.notation ? 'pgn' : 'json'}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="results-view history-view">
      <section className="panel match-history">
        <div className="panel-heading match-history-heading">
          <div>
            <h2>
              <History size={19} />
              {memberId ? 'ประวัติการแข่งขันของฉัน' : 'ประวัติการแข่งขันและคะแนน'}
            </h2>
            <p>แยกดูตามผลแพ้ชนะ และเลือกเกมจากรายการ</p>
          </div>
          <GamePickerButton
            label="เกมที่ดูประวัติ"
            title="เลือกเกมดูประวัติ"
            description="ดูประวัติของทุกเกม หรือเลือกเฉพาะเกมเดียว"
            games={playedGames.length ? playedGames : games}
            value={historyGame}
            onChange={id => { setHistoryGame(id); setHistoryTab('all'); }}
            allOption={{ id: 'all', label: 'ทุกเกม', description: `${matches.length} รายการ` }}
            notes={Object.fromEntries((playedGames.length ? playedGames : games).map(g => [g.id, `${matches.filter(m => m.game_id === g.id).length} รายการ`]))}
          />
        </div>
        <nav className="history-tabs" aria-label="กรองตามผลการแข่งขัน">
          {tabs.map(tab => {
            const count = tab === 'all' ? gameMatches.length : counts[tab] || 0;
            return (
              <button key={tab} type="button" className={`history-tab tab-${tab} ${historyTab === tab ? 'selected' : ''}`} aria-pressed={historyTab === tab} onClick={() => setHistoryTab(tab)}>
                {tab === 'all' ? 'ทั้งหมด' : tab==='practice'?'ฝึกกับบอท':RESULT_LABEL[tab]}
                <span>{count}</span>
              </button>
            );
          })}
        </nav>
        {historyTab==='practice' && <p className="practice-caption">รอบฝึกไม่นับคะแนนแข่งขัน อันดับ หรือรางวัล</p>}
        {history.length ? (
          <div className={historyTab==='practice'?'table-scroll practice-history':'table-scroll'}>
            <table>
              <thead>
                <tr>
                  <th>วันที่ / เกม</th>
                  <th>ผู้เล่น</th>
                  <th>ผล</th>
                  <th>คะแนน</th>
                  <th>บันทึก</th>
                </tr>
              </thead>
              <tbody>
                {history.map(match => {
                  const recVariant = (match.record as Record<string, unknown>)?.variant as string | undefined;
                  const kind = resultOf(match, memberId);
                  const mine = memberId ? match.scores.find(s => s.member_id === memberId) : match.scores[0];
                  const matchUnit = scoreUnitFor(match);
                  const winners = match.participants.filter(p => match.winnerIds.includes(p.id)).map(p => p.name);
                  return (
                    <tr key={match.id}>
                      <td>
                        <strong>
                          {match.game_name}
                          {recVariant && VARIANT_LABELS[recVariant] ? ` · ${VARIANT_LABELS[recVariant]}` : ''}
                        </strong>
                        <small>{date(match.started)}</small>
                        {match.record?.practice && historyTab!=='practice' && <Badge>ฝึกกับบอท</Badge>}
                      </td>
                      <td>
                        {match.participants.map((p, idx) => (
                          <span key={p.id}>
                            {idx > 0 ? ' vs ' : ''}
                            {onOpenProfile && !p.botLevel && p.id !== memberId ? (
                              <button type="button" className="player-inline-link" onClick={() => onOpenProfile(p.id)}>
                                {p.name}
                              </button>
                            ) : (
                              p.name
                            )}
                          </span>
                        ))}
                        {match.mode !== 'singleplayer' && winners.length > 0 && <small>ผู้ชนะ: {winners.join(' & ')}</small>}
                      </td>
                      <td>
                        {memberId || kind === 'unfinished' ? (
                          <span className={`result-pill result-${kind}`}>{kind === 'unfinished' ? STATUS[match.status] || 'ไม่จบ' : RESULT_LABEL[kind]}</span>
                        ) : (
                          <span className="result-pill result-solo">{winners.length ? `ชนะ: ${winners.join(' & ')}` : kind === 'draw' ? 'เสมอ' : RESULT_LABEL[kind]}</span>
                        )}
                      </td>
                      <td>
                        {match.status !== 'completed' || !mine ? (
                          '—'
                        ) : match.mode === 'singleplayer' ? (
                          <strong>{num(mine.score)} <small>คะแนน</small></strong>
                        ) : (
                          <span className="history-score">
                            {mine.game_score !== null && mine.game_score !== undefined && matchUnit && (
                              <strong>{num(mine.game_score)} <small>{matchUnit}</small></strong>
                            )}
                            <small>+{mine.score} คะแนนแข่งขัน</small>
                          </span>
                        )}
                      </td>
                      <td>
                        <button className="text-button" onClick={() => setDetail(match)}>
                          ดูบันทึก
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={historyTab==='practice'?'ยังไม่มีประวัติฝึกกับบอท':historyTab === 'all' ? 'ยังไม่มีประวัติ' : `ยังไม่มีเกมที่${RESULT_LABEL[historyTab as ResultKind]}`}
            description="เมื่อเล่นจริง ระบบจะบันทึกผู้เล่น ผล และคะแนนไว้ที่นี่"
          />
        )}
      </section>

      {detail && (
        <Dialog title={detail.game_name} description={date(detail.started)} onClose={() => setDetail(null)} wide>
          <div className="match-detail">
            <p>{detail.participants.map(p => p.name).join(' vs ')}</p>
            <Badge>{STATUS[detail.status]}</Badge>
            <p>{detail.reason || 'ยังไม่มีผลการแข่งขัน'}</p>
            {detail.status === 'completed' && detail.mode !== 'singleplayer' && detail.scores.some(s => s.game_score !== null && s.game_score !== undefined) && (
              <ul className="detail-scores">
                {[...detail.scores]
                  .sort((a, b) => (b.game_score ?? 0) - (a.game_score ?? 0))
                  .map(s => (
                    <li key={s.member_id} className={s.won ? 'is-winner' : ''}>
                      <span>{s.won ? <Crown size={14} /> : null}{detail.participants.find(p => p.id === s.member_id)?.name || 'ผู้เล่น'}</span>
                      <strong>{num(s.game_score ?? 0)} <small>{scoreUnitFor(detail)}</small></strong>
                    </li>
                  ))}
              </ul>
            )}
            {detail.record.fen && (
              <label>
                ตำแหน่งสุดท้าย (FEN)
                <textarea readOnly rows={3} value={detail.record.fen} />
              </label>
            )}
            <h3>บันทึกการเดิน / การเล่น ({detail.record.moves?.length || 0} ตา)</h3>
            <div className="move-history">
              {detail.record.moves?.length ? (
                detail.record.moves.map((m, i) => (
                  <span key={i}>
                    <b>{i + 1}.</b>{' '}
                    {(m.direction
                      ? { up: 'ขึ้น', down: 'ลง', left: 'ซ้าย', right: 'ขวา' }[m.direction] + ' · +' + (m.gained || 0)
                      : '') ||
                      m.san ||
                      `${m.from || ''}${m.to || ''}` ||
                      `${detail.record.runtime === 'tictactoe' ? 'ช่อง' : 'การ์ด'} ${Number(m.index) + 1}`}
                  </span>
                ))
              ) : (
                <p className="muted">ยังไม่มีการเดินหมาก</p>
              )}
            </div>
            <button className="button secondary" onClick={() => download(detail)}>
              <Download size={16} />
              ดาวน์โหลดบันทึก
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
