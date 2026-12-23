import { useRef,useState,type ReactNode } from 'react';
import { Check,DoorOpen,Eye,EyeOff,Gamepad2,KeyRound,Loader2,Lock,Plus,Search,Shuffle,Users } from 'lucide-react';
import type { Game,Room } from './types';
import { Badge,Dialog,Empty,GameArt } from './ui';
import CustomSelect from './CustomSelect';
import PasswordInput from './PasswordInput';

type GamePickerProps={
  title?:string;
  description?:string;
  games:Game[];
  selectedId?:string;
  controls?:ReactNode;
  currentPlayers?:number;
  allowOverflow?:boolean;
  busy?:boolean;
  /** Extra first card, e.g. "ทุกเกม" on the history page. */
  allOption?:{id:string;label:string;description?:string};
  /** Small note per game id, e.g. "เล่นแล้ว 12 ครั้ง". */
  notes?:Record<string,string>;
  onSelect:(gameId:string)=>void;
  onClose:()=>void;
};

export function GamePickerModal({title='เลือกเกม',description='เลือกเกมจากหน้าปกด้านล่างเพื่อเปลี่ยนเกมทันที',games,selectedId,controls,currentPlayers=0,allowOverflow=false,busy=false,allOption,notes,onSelect,onClose}:GamePickerProps){
  const [search,setSearch]=useState('');
  const searchInput=useRef<HTMLInputElement>(null);
  const q=search.trim().toLowerCase();
  const list=games.filter(g=>!q||g.name.toLowerCase().includes(q)||g.description.toLowerCase().includes(q));
  return <Dialog centered wide title={title} description={description} initialFocus={searchInput} onClose={()=>{if(!busy)onClose();}}>
    <div className="game-picker-modal">
      <label className="search-box game-picker-search">
        <Search size={17}/>
        <input ref={searchInput} aria-label="ค้นหาเกม" placeholder="ค้นหาชื่อเกม…" value={search} onChange={e=>setSearch(e.target.value)}/>
        <span className="game-picker-count" aria-live="polite">{list.length} เกม</span>
      </label>
      {controls}
      {list.length||(allOption&&!q) ? <div className="game-picker-grid" role="listbox" aria-label="รายการเกม">
        {allOption&&!q&&<button type="button" role="option" aria-selected={selectedId===allOption.id} className={`game-picker-card game-picker-all ${selectedId===allOption.id?'is-selected':''}`} disabled={busy} onClick={()=>onSelect(allOption.id)}>
          <div className="game-picker-thumb game-picker-all-thumb"><Gamepad2 size={44} strokeWidth={1.5}/>{selectedId===allOption.id&&<span className="game-picker-badge is-selected"><Check size={12}/>กำลังเลือก</span>}</div>
          <div className="game-picker-info"><strong>{allOption.label}</strong>{allOption.description&&<span>{allOption.description}</span>}</div>
        </button>}
        {list.map(g=>{
          const selected=g.id===selectedId;
          const tooMany=currentPlayers>g.maxPlayers;
          const blocked=tooMany&&!allowOverflow;
          const cap=g.minPlayers===g.maxPlayers?`${g.maxPlayers} คน`:`${g.minPlayers}–${g.maxPlayers} คน`;
          return <button
            key={g.id}
            type="button"
            role="option"
            aria-selected={selected}
            className={`game-picker-card ${selected?'is-selected':''} ${blocked?'is-disabled':''} ${tooMany&&allowOverflow?'is-overflow':''}`}
            disabled={busy||blocked}
            onClick={()=>onSelect(g.id)}
          >
            <div className="game-picker-thumb">
              <GameArt gameId={g.id} name={g.name} color={g.color} coverUrl={g.coverUrl} large/>
              {selected&&<span className="game-picker-badge is-selected"><Check size={12}/>กำลังเลือก</span>}
              {tooMany&&!allowOverflow&&<span className="game-picker-badge is-full">คนเกิน ({currentPlayers}/{g.maxPlayers})</span>}
              {tooMany&&allowOverflow&&<span className="game-picker-badge is-overflow">เกิน ({currentPlayers}/{g.maxPlayers}) · ย้ายเป็นผู้ชมได้</span>}
            </div>
            <div className="game-picker-info">
              <strong title={g.name}>{g.name}</strong>
              <span><Users size={12}/>{cap}</span>
              {notes?.[g.id]&&<span className="game-picker-note">{notes[g.id]}</span>}
            </div>
          </button>;
        })}
      </div> : <Empty title="ไม่พบเกมที่ค้นหา" description="ลองใช้คำค้นอื่นเพื่อดูรายชื่อเกมทั้งหมด"/>}
    </div>
  </Dialog>;
}

type Send=(event:string,payload?:object)=>Promise<boolean>;
type LobbyProps={games:Game[];rooms:Room[];memberId?:string|null;busy:boolean;connected:boolean;send:Send;onWatch?:(room:Room,password?:string)=>Promise<boolean>;onCreate:()=>void};
const LIVE_STATUS:Record<string,string>={order_draw:'กำลังจับลำดับ',playing:'กำลังแข่งขัน',finished:'จบเกมแล้ว'};

export default function RoomLobby({games,rooms,memberId,busy,connected,send,onWatch,onCreate}:LobbyProps){
  const [query,setQuery]=useState('');
  const [gameId,setGameId]=useState('');
  const [code,setCode]=useState('');
  const [availableOnly,setAvailableOnly]=useState(true);
  const [joining,setJoining]=useState('');
  const [passwordPrompt,setPasswordPrompt]=useState<Room|null>(null);
  const [promptMode,setPromptMode]=useState<'join'|'watch'>('join');
  // Rooms anyone can watch live: games in progress (and the result screen) that allow spectators and the viewer is not playing in.
  const live=rooms.filter(room=>room.status!=='waiting'&&room.allowSpectators!==false&&!room.players.some(player=>player.id===memberId)&&(!gameId||room.gameId===gameId));
  const [joinPassword,setJoinPassword]=useState('');
  const passwordInput=useRef<HTMLInputElement>(null);
  const multiplayer=games.filter(game=>game.mode==='multiplayer');
  const waiting=rooms.filter(room=>room.status==='waiting'&&room.mode==='multiplayer');
  const available=waiting.filter(room=>room.players.length<room.maxPlayers);
  const quickFees=available.filter(room=>!room.coinWager&&!room.hasPassword&&(!gameId||room.gameId===gameId)).map(room=>room.entryFee);
  const maxQuickFee=quickFees.length?Math.max(...quickFees):null;
  const codedRoom=code.length===6?rooms.find(room=>room.code===code):undefined;
  const codedCanJoin=Boolean(codedRoom&&codedRoom.status==='waiting'&&codedRoom.mode==='multiplayer'&&codedRoom.players.length<codedRoom.maxPlayers);
  const codedCanWatch=Boolean(codedRoom&&onWatch&&codedRoom.allowSpectators!==false&&!codedRoom.players.some(player=>player.id===memberId));
  const filtered=waiting.filter(room=>(!gameId||room.gameId===gameId)&&(!availableOnly||room.players.length<room.maxPlayers)&&`${room.name} ${room.gameName} ${room.code} ${room.players.map(player=>player.name).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()));
  async function join(kind:string,event:string,payload:object){setJoining(kind);try{return await send(event,payload)}finally{setJoining('')}}
  function requestWatch(target:Room){
    if(!onWatch||target.allowSpectators===false)return;
    if(target.hasPassword){setPromptMode('watch');setJoinPassword('');setPasswordPrompt(target);return;}
    setJoining(`watch:${target.id}`);void onWatch(target).finally(()=>setJoining(''));
  }
  function requestJoinRoom(target:Room){
    if(target.hasPassword){setPromptMode('join');setJoinPassword('');setPasswordPrompt(target);return;}
    void join(target.id,'room:join',{roomId:target.id,maxEntryFee:target.entryFee});
  }
  return <section className="room-lobby">
    <div className="lobby-welcome"><div><h2>หาบอร์ดที่ใช่ แล้วไปเล่นกัน</h2><p>เลือกห้องของเพื่อน เข้าด้วยรหัส หรือสุ่มเข้าห้องที่ยังว่าง</p></div><button className="button primary" aria-haspopup="dialog" disabled={busy||!connected||!multiplayer.length} onClick={onCreate}><Plus size={18}/>สร้างห้องรอ</button></div>
    <div className="lobby-join-options">
      <div className="quick-join"><span className="lobby-action-icon"><Shuffle size={26}/></span><div><h3>สุ่มเข้าห้อง</h3><p>{maxQuickFee==null?'ยังไม่มีห้องว่างที่เปิดสาธารณะสำหรับเกมที่เลือก':maxQuickFee?`เมื่อเริ่มเกม ใช้สูงสุด ${maxQuickFee} G&G Coin ต่อคน`:'สุ่มเข้าห้องสาธารณะที่ยังว่างอยู่'}</p></div><button className="button primary" disabled={busy||!connected||maxQuickFee==null} onClick={()=>void join('quick','room:quick-join',{gameId:gameId||undefined,maxEntryFee:maxQuickFee})}>{joining==='quick'?<Loader2 className="spin" size={17}/>:<Shuffle size={17}/>}สุ่มเข้าห้อง</button></div>
      <form className="join-by-code" onSubmit={event=>{event.preventDefault();if(!codedRoom)return;if(codedCanJoin){if(codedRoom.hasPassword){setPromptMode('join');setJoinPassword('');setPasswordPrompt(codedRoom);return;}void join('code','room:join',{code,maxEntryFee:codedRoom.entryFee});return;}if(codedCanWatch)requestWatch(codedRoom);}}><div><KeyRound size={19}/><label htmlFor="join-room-code">มีรหัสจากเพื่อน?</label></div><div className="join-code-controls"><input id="join-room-code" name="roomCode" autoComplete="off" placeholder="ABC123" aria-label="รหัสห้อง 6 ตัว" value={code} onChange={event=>setCode(event.target.value.toUpperCase().replace(/[^A-F0-9]/g,''))} minLength={6} maxLength={6} pattern="[A-F0-9]{6}" required/>{codedCanWatch&&!codedCanJoin?<button type="button" className="button secondary" disabled={busy||!connected} onClick={()=>codedRoom&&requestWatch(codedRoom)}>{joining===`watch:${codedRoom?.id}`?<Loader2 className="spin" size={17}/>:<Eye size={17}/>}เข้าชม</button>:<button className="button secondary" disabled={busy||!connected||!codedCanJoin}>{joining==='code'?<Loader2 className="spin" size={17}/>:<DoorOpen size={17}/>}เข้าห้อง</button>}{codedCanJoin&&codedCanWatch&&<button type="button" className="icon-button watch-room-button" title="เข้าชมห้องนี้ด้วยรหัส" aria-label="เข้าชมห้องนี้" disabled={busy||!connected} onClick={()=>codedRoom&&requestWatch(codedRoom)}><Eye size={17}/></button>}</div>{code.length===6&&<small role="status">{codedRoom?`${codedRoom.gameName}${codedRoom.hasPassword?' · ล็อกรหัสผ่าน':''}${codedRoom.allowSpectators===false?' · ปิดผู้ชม':''}${codedRoom.status!=='waiting'?` · ${LIVE_STATUS[codedRoom.status]||codedRoom.status}`:''}`:'ไม่พบห้องที่ใช้รหัสนี้'}</small>}</form>
    </div>
    <section className="panel lobby-room-list"><div className="lobby-list-heading"><div><h2>ห้องที่รอผู้เล่น <Badge>{available.length} ห้องว่าง</Badge></h2><p>รายชื่อห้องอัปเดตอัตโนมัติเมื่อมีคนสร้างหรือเข้าร่วม</p></div><span className={`lobby-live ${connected?'online':''}`}><i/>{connected?'อัปเดตสด':'กำลังเชื่อมต่อ'}</span></div>
      <div className="room-search-controls"><label className="search-box"><Search size={18}/><input aria-label="ค้นหาห้อง" placeholder="ชื่อห้อง รหัส เกม หรือชื่อเพื่อน…" value={query} onChange={event=>setQuery(event.target.value)}/></label><CustomSelect variant="rich" label="เกม" ariaLabel="เกมสำหรับหาห้องและสุ่มเข้าห้อง" value={gameId} filterActiveValue="" icon={<Gamepad2 size={16}/>} onChange={setGameId} options={[{value:'',label:'ทุกเกมหลายคน',count:multiplayer.length},...multiplayer.map(game=>({value:game.id,label:game.name}))]} /><label className="room-available-filter"><input type="checkbox" checked={availableOnly} onChange={event=>setAvailableOnly(event.target.checked)}/>เฉพาะห้องว่าง</label></div>
      {filtered.length?<div className="lobby-room-rows">{filtered.map(room=>{const host=room.players.find(player=>player.id===room.hostId)||room.spectators?.find(s=>s.id===room.hostId);const full=room.players.length>=room.maxPlayers;const roomGame=games.find(g=>g.id===room.gameId);const allowWatch=room.allowSpectators!==false;const watcherCount=room.spectators?.length||0;return <article className="lobby-room-row" key={room.id}><div className="room-game-cover"><GameArt gameId={room.gameId} name={roomGame?.name||room.gameName} color={roomGame?.color} coverUrl={roomGame?.coverUrl}/></div><div className="room-row-description"><h3>{room.name||room.gameName}{room.hasPassword&&<span className="room-lock-badge"><Lock size={11}/>ล็อกรหัส</span>}{!allowWatch&&<span className="room-nospec-badge"><EyeOff size={11}/>ปิดผู้ชม</span>}</h3><p>{room.gameName} <span>·</span> เจ้าของ: {host?.name||'ไม่ระบุ'}</p><small>รหัส {room.code}{watcherCount>0?` · ผู้ชม ${watcherCount} คน`:''}{room.coinWager?` · เดิมพันขั้นต่ำ ${room.coinWager.minimum.toLocaleString()} G&G Coin`:room.entryFee?` · ${room.entryFee} G&G Coin ต่อรอบ`:''}</small></div><div className="room-occupancy"><Users size={17}/><strong>{room.players.length}/{room.maxPlayers}</strong><small>{full?'ห้องเต็ม':'รอผู้เล่น'}</small></div>{onWatch&&allowWatch&&!room.players.some(player=>player.id===memberId)&&<button className="icon-button watch-room-button" title={room.hasPassword?'กรอกรหัสผ่านเพื่อเข้าชมห้องนี้':'เข้าชมห้องนี้'} aria-label={`เข้าชมห้อง ${room.name||room.gameName} ${room.code}`} disabled={busy||!connected} onClick={()=>requestWatch(room)}>{joining===`watch:${room.id}`?<Loader2 className="spin" size={16}/>:<Eye size={17}/>}</button>}<button className="button secondary" aria-label={`เข้าร่วมห้อง ${room.name||room.gameName} ${room.code}`} disabled={busy||!connected||full} onClick={()=>requestJoinRoom(room)}>{joining===room.id?<Loader2 className="spin" size={16}/>:room.hasPassword?<Lock size={15}/>:<DoorOpen size={16}/>}เข้าร่วม</button></article>})}</div>:<Empty title={waiting.length?'ไม่พบห้องที่ตรงกับการค้นหา':'ยังไม่มีห้องรอผู้เล่น'} description={waiting.length?'ลองเปลี่ยนเกม คำค้น หรือปิดตัวกรองเฉพาะห้องว่าง':'สร้างห้องรอห้องแรก แล้วส่งรหัสให้เพื่อนมาเล่นด้วยกัน'}/>}
    </section>
    {onWatch&&<section className="panel lobby-room-list live-room-list"><div className="lobby-list-heading"><div><h2><Eye size={20}/>เข้าชมเกมที่กำลังเล่น <Badge>{live.length} ห้อง</Badge></h2><p>ดูผู้เล่นคนอื่นแข่งกันแบบสด ไม่เห็นไพ่ในมือของใคร และไม่กระทบเกม (ห้องที่ล็อกรหัสผ่านต้องกรอกรหัสก่อนเข้าชม)</p></div></div>
      {live.length?<div className="lobby-room-rows">{live.map(room=>{const roomGame=games.find(g=>g.id===room.gameId);const watchers=room.spectators?.length||0;return <article className="lobby-room-row" key={room.id}><div className="room-game-cover"><GameArt gameId={room.gameId} name={roomGame?.name||room.gameName} color={roomGame?.color} coverUrl={roomGame?.coverUrl}/></div><div className="room-row-description"><h3>{room.name||room.gameName}{room.hasPassword&&<span className="room-lock-badge"><Lock size={11}/>ล็อกรหัส</span>}</h3><p>{room.players.map(player=>player.name).join(' vs ')}</p><small><span className={`live-dot ${room.status==='playing'?'is-live':''}`}/>{LIVE_STATUS[room.status]||room.status} · {room.gameName}</small></div><div className="room-occupancy"><Eye size={17}/><strong>{watchers}</strong><small>ผู้ชม</small></div><button className="button primary" aria-label={`เข้าชมห้อง ${room.name||room.gameName} ${room.code}`} disabled={busy||!connected} onClick={()=>requestWatch(room)}>{joining===`watch:${room.id}`?<Loader2 className="spin" size={16}/>:room.hasPassword?<Lock size={15}/>:<Eye size={16}/>}เข้าชม</button></article>})}</div>:<Empty title="ยังไม่มีเกมที่กำลังเล่น" description="เมื่อมีผู้เล่นเริ่มเกมในห้องที่เปิดรับผู้ชม ห้องจะขึ้นที่นี่ให้กดเข้าชมได้ทันที"/>}
    </section>}
    {passwordPrompt&&<Dialog centered title={promptMode==='watch'?'กรอกรหัสผ่านเพื่อเข้าชมห้อง':'กรอกรหัสผ่านห้อง'} description={`ห้อง ${passwordPrompt.name||passwordPrompt.gameName} (${passwordPrompt.code})`} initialFocus={passwordInput} onClose={()=>{if(!busy)setPasswordPrompt(null)}}>
      <form className="editor-form" onSubmit={async event=>{
        event.preventDefault();
        if(!joinPassword.trim()||busy)return;
        const ok=promptMode==='watch'&&onWatch
          ? await (setJoining(`watch:${passwordPrompt.id}`),onWatch(passwordPrompt,joinPassword.trim()).finally(()=>setJoining('')))
          : await join(passwordPrompt.id,'room:join',{roomId:passwordPrompt.id,maxEntryFee:passwordPrompt.entryFee,password:joinPassword.trim()});
        if(ok){setPasswordPrompt(null);setJoinPassword('');}
      }}>
        <PasswordInput label="รหัสผ่านห้อง" ref={passwordInput} value={joinPassword} onChange={e=>setJoinPassword(e.target.value)} maxLength={24} placeholder="กรอกรหัสผ่านที่เจ้าของห้องตั้งไว้" required/>
        <div className="form-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={()=>setPasswordPrompt(null)}>ยกเลิก</button>
          <button type="submit" className="button primary" disabled={busy||!joinPassword.trim()}>{promptMode==='watch'?<><Eye size={16}/>ยืนยันเข้าชม</>:<><DoorOpen size={16}/>ยืนยันเข้าห้อง</>}</button>
        </div>
      </form>
    </Dialog>}
  </section>;
}
