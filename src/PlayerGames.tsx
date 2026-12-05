import { useEffect,useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Play,Plus,Search,ShieldCheck,Star,Trophy,Users } from 'lucide-react';
import type { Game,Room } from './types';
import { Empty,GameArt } from './ui';
import RoomLobby from './RoomLobby';
import GameClientFrame from './GameClientFrame';

const modeLabel=(mode:string)=>mode==='singleplayer'?'เล่นคนเดียว':'แข่งขันหลายคน';

type Props={view:'games'|'rooms';watching?:Room|null;onWatch:(room:Room,password?:string)=>Promise<boolean>;onStopWatching:()=>void;socket?:Socket|null;gameClientUrl:string;games:Game[];categories:Record<string,string>;genres:Record<string,string>;room:Room|null;rooms:Room[];memberId:string|null;send:(event:string,payload?:object)=>Promise<boolean>;busy:boolean;connected:boolean;launch:string;favoriteGameIds:string[];savingFavorites:boolean;onFavoriteChange:(gameId:string,pinned:boolean)=>void;onSelectGame?:(gameId:string)=>void;onLeft:()=>void;onResults:(gameId:string,variant?:string)=>void};

export default function PlayerGames({view,watching,onWatch,onStopWatching,socket,gameClientUrl,games,categories,genres,room,rooms,memberId,send,busy,connected,launch,favoriteGameIds,savingFavorites,onFavoriteChange,onSelectGame,onLeft,onResults}:Props){
  const [query,setQuery]=useState('');const [category,setCategory]=useState('all');const [mode,setMode]=useState('all');
  const favorites=new Set(favoriteGameIds);
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const [roomCreation,setRoomCreation]=useState<{gameId?:string}|null>(null);
  const activeRoom=room||watching;
  useEffect(()=>{if(activeRoom?.id)document.getElementById('player-room')?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})},[activeRoom?.id]);
  useEffect(()=>{if(activeRoom?.id)setRoomCreation(null);},[activeRoom?.id]);
  const search=query.toLowerCase();
  const selected=games.filter(game=>
    (!favoritesOnly||favorites.has(game.id))&&game.name.toLowerCase().includes(search)&&
    (category==='all'||game.category===category)&&
    (mode==='all'||game.mode===mode||(mode==='singleplayer'&&game.minPlayers===1))
  ).sort((a,b)=>Number(favorites.has(b.id))-Number(favorites.has(a.id)));
  if(activeRoom)return <div id="player-room">
    <GameClientFrame key={activeRoom.id} url={gameClientUrl}
      state={{kind:'room',room:activeRoom,spectating:!room,memberId,games,busy,connected,launch}}
      socket={socket} send={send} onLeft={room?onLeft:onStopWatching} onResults={onResults}/>
  </div>;
  return <>
    {view==='rooms'?<RoomLobby games={games} rooms={rooms} memberId={memberId} busy={busy} connected={connected} send={send} onWatch={onWatch} onCreate={()=>setRoomCreation({})}/>:<>
    <div className="library-filters player-game-filters"><label className="search-box"><Search size={17}/><input aria-label="ค้นหาเกมสำหรับเล่น" value={query} onChange={e=>setQuery(e.target.value)} placeholder="วันนี้อยากเล่นเกมไหน…"/></label><label className="filter-select"><select aria-label="หมวดหมู่เกมสำหรับเล่น" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">ทุกหมวดหมู่</option>{Object.entries(categories).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label className="filter-select"><select aria-label="โหมดการเล่น" value={mode} onChange={e=>setMode(e.target.value)}><option value="all">ทุกประเภทการเล่น</option><option value="singleplayer">เล่นคนเดียว</option><option value="multiplayer">แข่งขันหลายคน</option></select></label>
      <button type="button" className="button secondary favorite-games-filter" aria-pressed={favoritesOnly} onClick={()=>setFavoritesOnly(value=>!value)}>
        <Star size={17} aria-hidden="true"/>เกมที่ชอบ
      </button>
    </div>
    <div className="player-game-grid">{selected.map(game=>{const canSoloInMulti=game.mode==='multiplayer'&&game.minPlayers===1;const favorite=favorites.has(game.id);return <article className="game-card" key={game.id}>
      <button type="button" className="game-favorite-button" aria-label={`ปักหมุด ${game.name}`} aria-pressed={favorite} title={favorite?'เลิกปักหมุดเกม':'ปักหมุดเกมที่ชอบ'} disabled={savingFavorites} onClick={()=>onFavoriteChange(game.id,!favorite)}>
        <Star size={20} aria-hidden="true"/>
      </button>
      <GameArt gameId={game.id} name={game.name} color={game.color} coverUrl={game.coverUrl} large/><div className="game-card-content"><h2 title={game.name}>{game.name}</h2><p title={game.description}>{game.description}</p><div className="game-classification"><span>{categories[game.category]}</span><span>{genres[game.genre]}</span><span>{canSoloInMulti?'เล่นคนเดียว / แข่งขันหลายคน':modeLabel(game.mode)}</span></div><div className="game-meta"><span className="game-meta-players"><Users size={15}/>{game.minPlayers===game.maxPlayers?game.minPlayers:`${game.minPlayers}–${game.maxPlayers}`} คน</span></div>{canSoloInMulti?<div className="game-card-dual-actions"><button className="button primary" disabled={busy||!connected} onClick={()=>{onSelectGame?.(game.id);void send('room:create',{gameId:game.id,maxEntryFee:0,solo:true});}}><Play size={16}/> เล่นคนเดียว</button><button className="button secondary" aria-haspopup="dialog" disabled={busy||!connected} onClick={()=>{onSelectGame?.(game.id);setRoomCreation({gameId:game.id});}}><Plus size={16}/> สร้างห้อง</button></div>:<button className="button primary full-width" aria-haspopup={game.mode==='multiplayer'?'dialog':undefined} disabled={busy||!connected} onClick={()=>{onSelectGame?.(game.id);if(game.mode==='singleplayer')void send('room:create',{gameId:game.id,maxEntryFee:0});else setRoomCreation({gameId:game.id});}}>{game.mode==='singleplayer'?<Play size={17}/>:<Plus size={17}/>} {game.mode==='singleplayer'?'เล่นทำคะแนน':'สร้างห้องเล่น'}</button>}<button className="text-button game-rank-link" onClick={()=>onResults(game.id)}><Trophy size={14}/>อันดับและประวัติ</button></div></article>;})}</div>{!selected.length&&(favoritesOnly?(games.some(game=>favorites.has(game.id))
      ?<Empty title="ไม่พบเกมที่ชอบตามตัวกรอง"/>
      :<Empty title="ยังไม่มีเกมที่ชอบ" description="กดดาวที่มุมการ์ดเกมเพื่อปักหมุดไว้ในรายการ"><button type="button" className="button secondary" onClick={()=>setFavoritesOnly(false)}>ดูเกมทั้งหมด</button></Empty>)
      :<Empty title="ยังไม่มีเกมในหมวดนี้" description="ลองเลือกหมวดอื่น หรือรอเกมใหม่จากคลัง"/>)}
    </>}
    {roomCreation&&<GameClientFrame url={gameClientUrl} state={{kind:'create',games,fixedGameId:roomCreation.gameId,busy}}
      send={(event,payload)=>send(event,{...payload,maxEntryFee:0})} onLeft={()=>setRoomCreation(null)}/>}
    <p className="under-note"><ShieldCheck size={15}/>ผลและคะแนนจริงตรวจสอบบนเซิร์ฟเวอร์ โหมดทดลองแอดมินแยกจากอันดับผู้เล่น</p>
  </>;
}
