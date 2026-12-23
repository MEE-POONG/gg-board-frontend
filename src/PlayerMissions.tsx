import { useRef, useState } from 'react';
import { CalendarDays, Check, Flag, Shuffle } from 'lucide-react';
import { api, num } from './lib';
import type { Mission } from './types';
import { Coin, Dialog, Empty } from './ui';
import './player-missions.css';

type Props = {
  missions?: Mission[];
  rerollCost?: number;
  balance: number;
  coinEnabled: boolean;
  busy: boolean;
  action: (task: () => Promise<unknown>, message: string) => Promise<void>;
};

const conditions: Record<Mission['metric'], {label:string;unit:string}> = {
  played: {label:'เล่นเกมจบ',unit:'ครั้ง'},
  wins: {label:'ชนะเกม',unit:'ครั้ง'},
  distinct_games: {label:'เล่นเกมจบแบบไม่ซ้ำเกม',unit:'เกม'},
  multiplayer: {label:'เล่นจบพร้อมผู้เล่นคนอื่น',unit:'ครั้ง'},
  active_minutes: {label:'เวลาเล่นจริงสะสม',unit:'นาที'},
  best_score: {label:'คะแนนสูงสุดในรอบเดียว',unit:'คะแนน'},
  total_score: {label:'คะแนนสะสมจากหลายรอบ',unit:'คะแนน'},
  active_days: {label:'เล่นจบในวันที่ต่างกัน',unit:'วัน'},
};

function playClock(minutes:number) {
  const seconds=Math.round(minutes*60);
  return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
}

export default function PlayerMissions({ missions, rerollCost, balance, coinEnabled, busy, action }: Props) {
  const [selection, setSelection] = useState<{ id: string; period: string } | null>(null);
  const [rerollError, setRerollError] = useState('');
  const cancelButton = useRef<HTMLButtonElement>(null);
  const selected = missions?.find(mission=>mission.id===selection?.id && mission.period===selection?.period);
  const weeklyUnclaimed = missions?.filter(mission=>mission.cadence==='weekly' && !mission.claimed)??[];
  const anyReplacement = weeklyUnclaimed.some(mission=>mission.canReroll);
  const canAfford = rerollCost!==undefined && balance>=rerollCost;

  return <>
    <div className="notice"><CalendarDays size={17}/><span>
      ภารกิจรายวันเริ่มใหม่ 00:00 น. รายสัปดาห์เริ่มวันจันทร์ 00:00 น. ตามเวลาไทย
      {missions?.some(mission=>mission.soloGameIds)&&<><br/>ความคืบหน้าจะอัปเดตเมื่อจบรอบเล่นเดี่ยวที่ผ่านเงื่อนไข</>}
    </span></div>
    {!coinEnabled&&<p className="notice" role="status">พักการรับรางวัลและการสุ่มภารกิจใหม่ชั่วคราว</p>}
    {(['daily','weekly'] as const).map(cadence=>{
      const rows = missions?.filter(mission=>mission.cadence===cadence);
      return <section className="player-missions" key={cadence} aria-labelledby={`missions-${cadence}`}>
        <h2 id={`missions-${cadence}`}>{cadence==='daily'?'Daily Mission':'Weekly Mission'}</h2>
        {cadence==='weekly'&&coinEnabled&&rerollCost!==undefined&&weeklyUnclaimed.length>0&&
          (!anyReplacement||!canAfford)&&<p className="mission-reroll-status" role="status">
            {!anyReplacement?'ไม่มีภารกิจให้สุ่มเพิ่มในสัปดาห์นี้':`ต้องมีอย่างน้อย ${num(rerollCost)} G&G Coin เพื่อสุ่มภารกิจใหม่`}
          </p>}
        {rows?.map(mission=>{
          const progress = Math.min(mission.progress??0,mission.target);
          const { id, period } = mission;
          const names = mission.gameNames??mission.gameIds;
          const anySupportedGame = mission.soloGameIds && !mission.gameIds?.length && names?.length;
          const condition = conditions[mission.metric];
          const formatProgress = mission.metric==='active_minutes'?playClock:num;
          return <article className="panel mission-row" key={`${period??cadence}:${id}`}>
            <span className="mission-symbol"><Flag size={25}/></span>
            <div className="player-mission-details">
              <h3>{mission.name}</h3>
              {mission.description&&<p>{mission.description}</p>}
              {anySupportedGame? <details className="player-mission-condition player-mission-games">
                <summary>{condition.label} · เกมและโหมดที่นับ</summary>
                <ul>{names?.map(name=><li key={name}>{name}</li>)}</ul>
              </details>: <p className="player-mission-condition">{condition.label} · {names?.length?names.join(' · '):'ทุกเกม'}</p>}
              <div className="player-mission-progress">
                <progress aria-label={`ความคืบหน้า ${mission.name}`} value={progress} max={mission.target}/>
                <small>{formatProgress(progress)}/{formatProgress(mission.target)} {condition.unit}</small>
              </div>
            </div>
            <Coin value={mission.coins}/>
            <div className="player-mission-actions">
              <button type="button" className={`button ${mission.claimed?'secondary':'primary'}`}
                disabled={!coinEnabled||busy||mission.claimed||progress<mission.target}
                onClick={()=>void action(()=>api(`/player/missions/${encodeURIComponent(id)}/claim`,{period}),'รับ G&G Coin จากภารกิจแล้ว')}>
                {mission.claimed?<><Check size={16}/>รับแล้ว</>:'รับรางวัล'}
              </button>
              {cadence==='weekly'&&period&&!mission.claimed&&rerollCost!==undefined&&
                <button type="button" className="button secondary" disabled={!coinEnabled||busy||!mission.canReroll||!canAfford}
                  aria-label={`สุ่มใหม่ ${mission.name} · ${num(rerollCost)} G&G Coin`}
                  onClick={()=>{setRerollError('');setSelection({id,period});}}><Shuffle size={16}/>สุ่มใหม่ · {num(rerollCost)} G&amp;G Coin</button>}
            </div>
          </article>;
        })}
        {rows?.length===0&&<Empty title="ยังไม่มีภารกิจในรอบนี้" description="ภารกิจจะแสดงเมื่อมีรายการที่พร้อมให้เล่น"/>}
      </section>;
    })}
    {selected&&rerollCost!==undefined&&<Dialog title="สุ่มภารกิจรายสัปดาห์ใหม่"
      description={`“${selected.name}” จะถูกแทนที่ด้วยภารกิจที่เริ่มนับจาก 0`}
      initialFocus={cancelButton} onClose={()=>{if(!busy)setSelection(null);}}>
      {rerollError&&<p className="form-error" role="alert">{rerollError}</p>}
      <div className="form-actions">
        <button type="button" ref={cancelButton} className="button secondary" disabled={busy} onClick={()=>setSelection(null)}>ยกเลิก</button>
        <button type="button" className="button primary" disabled={!coinEnabled||busy||!selected.canReroll||!canAfford}
          onClick={()=>void action(async()=>{
            setRerollError('');
            try {
              await api(`/player/missions/${encodeURIComponent(selected.id)}/reroll`,{period:selected.period});
            } catch (error) {
              setRerollError((error as Error).message);
              throw error;
            }
            setSelection(null);
          },`สุ่มภารกิจใหม่แล้ว · ใช้ ${num(rerollCost)} G&G Coin`)}>
          {busy?'กำลังสุ่ม…':`ยืนยันใช้ ${num(rerollCost)} G&G Coin`}
        </button>
      </div>
    </Dialog>}
  </>;
}
