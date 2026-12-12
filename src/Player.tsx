import { useCallback,useEffect,useRef,useState,type ComponentType } from 'react';
import { io,type Socket } from 'socket.io-client';
import { ArrowLeft,Check,ChevronRight,Eye,History,Download,Flag,Gamepad2,Gift,LogOut,Medal,ShieldCheck,Trophy,UserRound,Wallet } from 'lucide-react';
import { api,ApiError,assetTypes,key,num } from './lib';
import type { Account,Achievement,Asset,Game,GameStat,Inventory,Member,Mission,Reward,Room,MatchRecord,MemberEconomy,SlideshowConfig } from './types';
import { AssetArt,Avatar,Badge,Coin,Empty,Logo,Toast } from './ui';
import PlayerGames from './PlayerGames';
import FeaturedSlideshow from './FeaturedSlideshow';
import Results from './Results';
import MatchHistory from './MatchHistory';
import ThemeToggle from './ThemeToggle';
import { applySiteTheme, type SiteThemePayload } from './theme';
import { LogoSource, BrandImage } from './BrandImage';
import { useFestival } from './Festival';
import GlobalChat from './GlobalChat';
import AuthPanel from './AuthPanel';
import PlayerWallet from './PlayerWallet';
import ProfilePage from './ProfilePage';
import { rebaseRoomClock } from './games/serverClock';
import type { PlayerPreferences } from './game-client-protocol';
type NavHistoryState = { ggNav: true; tab: string; gameId: string | null };
type PlayerState={economy:MemberEconomy;member:Member;inventory:Inventory[];missions:Mission[];achievements:Achievement[];matches:MatchRecord[];gameStats?:GameStat[];favoriteGameIds:string[];preferences?:PlayerPreferences};
type Catalog={gameClientUrl:string;games:Game[];rewards:Reward[];assets:Asset[];site:{siteName:string;theme?:string;themeUpdatedAt?:string|null};slideshow?:SlideshowConfig;theme?:SiteThemePayload;localDemo:boolean;categories:Record<string,string>;genres:Record<string,string>};
type NavItem={id:string;label:string;Icon:ComponentType<{size?:number}>};
const mainNav:NavItem[]=[
  {id:'games',label:'เลือกเกม',Icon:Gamepad2},
  {id:'wallet',label:'พอยต์ของฉัน',Icon:Wallet},
  {id:'missions',label:'ภารกิจ',Icon:Flag},
  {id:'collection',label:'ของสะสมของฉัน',Icon:Medal},
  {id:'rewards',label:'แลกรางวัล',Icon:Gift},
  {id:'results',label:'อันดับ & สถิติ',Icon:Trophy},
  {id:'history',label:'ประวัติการเล่น',Icon:History},
  {id:'profile',label:'โปรไฟล์',Icon:UserRound},
];
function rememberRoom(memberId:string|null|undefined,id:string|null){if(!memberId)return;try{const storageKey=`gg-room-v1:${memberId}`;if(id)sessionStorage.setItem(storageKey,id);else sessionStorage.removeItem(storageKey)}catch{}}
function legacyFavorites(key:string){
  try{
    const saved:unknown=JSON.parse(localStorage.getItem(key)??'[]');
    return Array.isArray(saved)?saved.filter((id):id is string=>typeof id==='string'&&id.trim()!=='').slice(0,200):[];
  }catch{return [];}
}
export default function Player(){
  const [catalog,setCatalog]=useState<Catalog|null>(null);const [account,setAccount]=useState<Account|null>(null);const [checkingSession,setCheckingSession]=useState(true);const [data,setData]=useState<PlayerState|null>(null);const [rooms,setRooms]=useState<Room[]>([]);const [room,setRoom]=useState<Room|null>(null);const [tab,setTab]=useState('games');const [openGameId,setOpenGameId]=useState<string|null>(null);const [toast,setToast]=useState<{message:string;error?:boolean}|null>(null);const [launch,setLaunch]=useState('');const [connected,setConnected]=useState(false);const [busy,setBusy]=useState(false);
  const [socket,setSocket]=useState<Socket|null>(null);
  const [hasAdminSession,setHasAdminSession]=useState(false);
  const [demoMembers,setDemoMembers]=useState<{id:string;name:string}[]>();
  const currentRoom=useRef<string|null>(null);
  // Spectator mode: the room being watched (never one we sit in).
  const [watching,setWatching]=useState<Room|null>(null);
  const watchingRoom=useRef<string|null>(null);
  const watchingPassword=useRef<string|undefined>(undefined);
  const backHandlerRef=useRef<(()=>void)|null>(null);
  const [appEl,setAppEl]=useState<HTMLDivElement|null>(null);
  const [gameFullscreen,setGameFullscreen]=useState(false);
  const navInitializedRef=useRef(false);
  const navStackRef=useRef<NavHistoryState[]>([]);
  const skipNextPopRef=useRef(false);
  const tabRef=useRef(tab); tabRef.current=tab;
  const openGameIdRef=useRef(openGameId); openGameIdRef.current=openGameId;
  const roomRef=useRef(room); roomRef.current=room;
  const watchingRef=useRef(watching); watchingRef.current=watching;
  const refreshVersion=useRef(0);
  const favoriteVersion=useRef(0);
  const favoriteRequest=useRef<symbol|null>(null);
  const [savingFavorites,setSavingFavorites]=useState(false);
  const [resultGameId,setResultGameId]=useState(()=>{try{return sessionStorage.getItem('gg-last-game-v1')||'';}catch{return '';}});
  const [resultVariant,setResultVariant]=useState('all');
  const rememberGame=useCallback((id:string|null|undefined,variant?:string)=>{
    if(!id)return;
    setResultGameId(id);
    if(variant)setResultVariant(variant);
    try{sessionStorage.setItem('gg-last-game-v1',id);}catch{}
  },[]);
  const refresh=useCallback(async()=>{
    const version=++refreshVersion.current;
    const favoritesAtRequest=favoriteVersion.current;
    try {
      const [playerData,publicCatalog]=await Promise.all([api<PlayerState>('/player/state'),api<Catalog>('/public/catalog')]);
      if(version===refreshVersion.current){
        setData(current=>current?.member.id===playerData.member.id&&favoritesAtRequest!==favoriteVersion.current
          ? {...playerData,favoriteGameIds:current.favoriteGameIds}
          : playerData);
        setCatalog(publicCatalog);
        if(publicCatalog.theme)applySiteTheme(publicCatalog.theme);
        else if(publicCatalog.site?.theme)applySiteTheme(publicCatalog.site.theme,publicCatalog.site.themeUpdatedAt);
      }
    }catch(e){
      if(version!==refreshVersion.current)return;
      if(e instanceof ApiError && (e.status===401||e.status===403)){setAccount(null);setData(null);setRoom(null);setLaunch('');currentRoom.current=null;}
      setToast({message:(e as Error).message,error:true});
    }
  },[]);
  useEffect(()=>{
    let live=true;
    api<{account:Account|null;isAdmin?:boolean;localDemo:boolean;demoMembers:{id:string;name:string}[]}>('/player/session').then(session=>{if(live){setAccount(session.account);setHasAdminSession(Boolean(session.isAdmin||session.account?.isAdmin));setDemoMembers(session.localDemo?session.demoMembers:undefined)}})
      .catch(e=>{if(live)setToast({message:e.message,error:true})}).finally(()=>{if(live)setCheckingSession(false)});
    return ()=>{live=false};
  },[]);
  useEffect(()=>{
    if(!account)return;
    let live=true;
    const legacyKey=`gg-favorite-games-v1:${account.member_id}`;
    const gameIds=legacyFavorites(legacyKey);
    if(gameIds.length){
      const request=Symbol();
      favoriteRequest.current=request;
      setSavingFavorites(true);
      void api('/player/favorites/import',{gameIds}).then(()=>{
        try{localStorage.removeItem(legacyKey);}catch{}
      }).catch(error=>{
        if(live)setToast({message:error.message,error:true});
      }).finally(()=>{
        if(!live)return;
        void refresh().finally(()=>{
          if(favoriteRequest.current!==request)return;
          favoriteRequest.current=null;
          setSavingFavorites(false);
        });
      });
    }else void refresh();
    const connection=io({withCredentials:true,addTrailingSlash:false});setSocket(connection);
    connection.on('connect',()=>{setConnected(true);let previous=currentRoom.current;try{previous=previous||sessionStorage.getItem(`gg-room-v1:${account.member_id}`)}catch{}if(previous)connection.emit('room:join',{roomId:previous},(r:{ok:boolean;error?:string})=>{if(!r.ok){setRoom(null);currentRoom.current=null;rememberRoom(account.member_id,null)}});
      else if(watchingRoom.current)connection.emit('room:spectate',{roomId:watchingRoom.current,password:watchingPassword.current},(r:{ok:boolean})=>{if(!r.ok){watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null)}});});
    connection.on('disconnect',()=>setConnected(false));
    connection.on('connect_error',e=>{setConnected(false);setToast({message:e.message,error:true})});
    connection.on('rooms:list',(list:Room[])=>setRooms(list));
    connection.on('theme:update',(payload:SiteThemePayload)=>applySiteTheme(payload));
    connection.on('slideshow:update',(payload:SlideshowConfig)=>setCatalog(curr=>curr?{...curr,slideshow:payload}:curr));
    connection.on('room:update',(r:Room)=>{
      const synced=rebaseRoomClock(r);
      const isPlayer=synced.players.some(p=>p.id===account.member_id);
      const isWatcher=Boolean(synced.selfSpectating)||(synced.spectators||[]).some(s=>s.id===account.member_id);
      if(isPlayer){
        watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);
        currentRoom.current=synced.id;rememberRoom(account.member_id,synced.id);
        const v=typeof synced.rules?.difficulty==='string'?synced.rules.difficulty:typeof synced.rules?.size==='string'?synced.rules.size:undefined;
        rememberGame(synced.gameId,v);setRoom(synced);
        return;
      }
      if(isWatcher){
        if(currentRoom.current===synced.id){currentRoom.current=null;rememberRoom(account.member_id,null);setRoom(null);}
        watchingRoom.current=synced.id;setWatching(synced);
        return;
      }
      if(synced.id===watchingRoom.current){setWatching(synced);}
    });
    connection.on('room:role-changed',(payload:{message?:string})=>{if(payload?.message)setToast({message:payload.message});});
    connection.on('room:kicked',(payload:{message?:string})=>{currentRoom.current=null;rememberRoom(account.member_id,null);setRoom(null);setLaunch('');setToast({message:payload?.message||'คุณถูกเจ้าของห้องเชิญออกจากห้อง',error:true})});
    connection.on('room:closed',(payload:{roomId:string;message:string})=>{
      if(payload.roomId!==currentRoom.current)return;
      currentRoom.current=null;
      rememberRoom(account.member_id,null);
      setRoom(null);
      setLaunch('');
      setToast({message:payload.message});
    });
    connection.on('spectate:ended',(payload:{roomId:string;message?:string})=>{if(payload?.roomId!==watchingRoom.current)return;watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);setToast({message:payload.message||'ห้องที่คุณรับชมปิดแล้ว'})});
    connection.on('game:launch',({url}:{url:string})=>setLaunch(url));
    connection.on('player:refresh',()=>void refresh());
    return()=>{
      live=false;
      favoriteRequest.current=null;
      setSavingFavorites(false);
      connection.disconnect();
      setSocket(current=>current===connection?null:current);
    };
  },[account?.id,account?.member_id,refresh]);
  async function changeFavorite(gameId:string,pinned:boolean){
    if(favoriteRequest.current||!account?.member_id)return;
    const memberId=account.member_id;
    const request=Symbol();
    favoriteRequest.current=request;
    setSavingFavorites(true);
    try {
      const {favoriteGameIds}=await api<{favoriteGameIds:string[]}>(`/player/favorites/${encodeURIComponent(gameId)}`,{pinned},'PUT');
      if(favoriteRequest.current!==request)return;
      favoriteVersion.current++;
      setData(current=>current?.member.id===memberId?{...current,favoriteGameIds}:current);
    } catch(error) {
      if(favoriteRequest.current===request)setToast({message:(error as Error).message,error:true});
    } finally {
      if(favoriteRequest.current===request){
        favoriteRequest.current=null;
        setSavingFavorites(false);
      }
    }
  }
  function send(event:string,payload:object={},onError?:(message:string)=>void):Promise<boolean>{
    if(event==='room:unspectate'){stopWatching();return Promise.resolve(true);}
    return new Promise(resolve=>{if(!socket?.connected){const msg='กำลังเชื่อมต่อ กรุณาลองใหม่';onError?.(msg);setToast({message:msg,error:true});resolve(false);return;}const trackBusy=event!=='chat:send';if(trackBusy)setBusy(true);socket.timeout(5000).emit(event,payload,(err:Error|null,result:{ok:boolean;error?:string;room?:Room})=>{if(trackBusy)setBusy(false);if(err||!result?.ok){if(event==='room:create')void refresh();const msg=result?.error||'เซิร์ฟเวอร์ยังไม่ตอบ กรุณาลองใหม่';onError?.(msg);setToast({message:msg,error:true});resolve(false)}else{if(event==='room:leave'){setRoom(null);currentRoom.current=null;rememberRoom(account?.member_id,null);setLaunch('');}if(result.room){const synced=rebaseRoomClock(result.room);const isPlayer=synced.players.some(p=>p.id===account?.member_id);const isWatcher=Boolean(synced.selfSpectating)||(synced.spectators||[]).some(s=>s.id===account?.member_id);if(isPlayer){watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);setRoom(synced);currentRoom.current=synced.id;rememberRoom(account?.member_id,synced.id);}else if(isWatcher){currentRoom.current=null;rememberRoom(account?.member_id,null);setRoom(null);watchingRoom.current=synced.id;if(event==='room:spectate')watchingPassword.current=(payload as {password?:string})?.password;setWatching(synced);}}resolve(true);}});});
  }
  function watch(target:Room,password?:string):Promise<boolean>{
    return new Promise(resolve=>{if(!socket?.connected){setToast({message:'กำลังเชื่อมต่อ กรุณาลองใหม่',error:true});resolve(false);return;}setBusy(true);const previousWatch=watchingRoom.current;const previousPw=watchingPassword.current;watchingRoom.current=target.id;watchingPassword.current=password;socket.timeout(5000).emit('room:spectate',{roomId:target.id,password},(err:Error|null,result:{ok:boolean;error?:string;room?:Room})=>{setBusy(false);if(err||!result?.ok||!result.room){watchingRoom.current=previousWatch;watchingPassword.current=previousPw;setToast({message:result?.error||'เข้าชมห้องนี้ไม่ได้ กรุณาลองใหม่',error:true});resolve(false);return;}watchingRoom.current=result.room.id;watchingPassword.current=password;setWatching(rebaseRoomClock(result.room));setTab('games');resolve(true);});});
  }
  function stopWatching(){socket?.emit('room:unspectate',{},()=>{});watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);}
  const sendRef=useRef(send); sendRef.current=send;
  const stopWatchingRef=useRef(stopWatching); stopWatchingRef.current=stopWatching;

  const pushNav=useCallback((nextTab:string,nextGameId:string|null)=>{
    try {
      const cur=window.history.state as NavHistoryState|null;
      if(cur?.ggNav&&cur.tab===nextTab&&(cur.gameId??null)===nextGameId)return;
      const entry:NavHistoryState={ggNav:true,tab:nextTab,gameId:nextGameId};
      window.history.pushState(entry,'');
      navStackRef.current.push(entry);
    }catch{}
  },[]);

  const navigateTab=useCallback((nextTab:string)=>{
    const gameId=nextTab==='games'?(roomRef.current?.gameId??watchingRef.current?.gameId??openGameIdRef.current):null;
    setTab(nextTab);
    pushNav(nextTab,gameId);
  },[pushNav]);

  const handleOpenGameIdChange=useCallback((nextId:string|null)=>{
    setOpenGameId(nextId);
    if(nextId){
      pushNav('games',nextId);
      return;
    }
    try {
      const cur=window.history.state as NavHistoryState|null;
      if(cur?.ggNav&&cur.gameId){
        const stack=navStackRef.current;
        const prev=stack.length>=2?stack[stack.length-2]:null;
        if(prev&&prev.tab==='games'&&prev.gameId===null){
          stack.pop();
          skipNextPopRef.current=true;
          window.history.back();
        }else{
          const entry:NavHistoryState={ggNav:true,tab:'games',gameId:null};
          window.history.replaceState(entry,'');
          if(stack.length)stack[stack.length-1]=entry;
          else stack.push(entry);
        }
      }
    }catch{}
  },[pushNav]);

  const registerBackHandler=useCallback((fn:(()=>void)|null)=>{
    backHandlerRef.current=fn;
  },[]);
  const handleGameFullscreenChange=useCallback((active:boolean)=>{
    setGameFullscreen(active);
    if(active){
      if(appEl&&typeof appEl.requestFullscreen==='function'&&document.fullscreenEnabled!==false&&document.fullscreenElement!==appEl){
        void appEl.requestFullscreen({navigationUI:'hide'}).catch(()=>{});
      }
    }else if(appEl&&document.fullscreenElement===appEl){
      void document.exitFullscreen().catch(()=>{});
    }
  },[appEl]);

  useEffect(()=>{
    const onFsChange=()=>{
      if(!document.fullscreenElement)setGameFullscreen(false);
    };
    document.addEventListener('fullscreenchange',onFsChange);
    return()=>document.removeEventListener('fullscreenchange',onFsChange);
  },[]);

  useEffect(()=>{
    if(gameFullscreen&&(tab!=='games'||(!openGameId&&!room&&!watching))){
      handleGameFullscreenChange(false);
    }
  },[gameFullscreen,tab,openGameId,room,watching,handleGameFullscreenChange]);

  const savePreferences=useCallback((patch:PlayerPreferences)=>{
    if(!account?.member_id)return;
    const memberId=account.member_id;
    setData(current=>{
      if(!current||current.member.id!==memberId)return current;
      const prev=current.preferences||{};
      const merged:PlayerPreferences={
        sound:{...(prev.sound||{}),...(patch.sound||{})},
        skins:{...(prev.skins||{}),...(patch.skins||{})},
        chat:{...(prev.chat||{}),...(patch.chat||{})},
      };
      return {...current,preferences:merged};
    });
    void api<{preferences:PlayerPreferences}>('/player/preferences',patch,'PUT').then(res=>{
      setData(current=>current?.member.id===memberId?{...current,preferences:res.preferences}:current);
    }).catch(()=>{});
  },[account?.member_id]);

  // Seed root history state once logged in, and keep active room/game synced with browser history.
  useEffect(()=>{
    if(!account||navInitializedRef.current)return;
    navInitializedRef.current=true;
    try {
      const root:NavHistoryState={ggNav:true,tab:'games',gameId:null};
      window.history.replaceState(root,'');
      navStackRef.current=[root];
    }catch{}
  },[account]);

  useEffect(()=>{
    if(!account)return;
    const activeId=room?.gameId??watching?.gameId??null;
    if(tab==='games'&&activeId){
      pushNav('games',activeId);
    }
  },[account,tab,room?.gameId,watching?.gameId,pushNav]);

  // Top-level Browser / Mouse Backward button handling:
  // Steps back cleanly across main tabs <-> games, and guards critical matches with an in-game confirm dialog.
  useEffect(()=>{
    if(!account)return;
    const onPopState=(event:PopStateEvent)=>{
      if(skipNextPopRef.current){
        skipNextPopRef.current=false;
        return;
      }
      if(navStackRef.current.length>1)navStackRef.current.pop();
      const next=event.state as NavHistoryState|null;
      const curRoom=roomRef.current;
      const curWatch=watchingRef.current;
      const curGameId=curRoom?.gameId??curWatch?.gameId??openGameIdRef.current??null;
      const showingGame=tabRef.current==='games'&&Boolean(curGameId);

      if(showingGame&&(!next?.ggNav||next.tab!=='games'||(next.gameId??null)!==curGameId)){
        const isCritical=Boolean(
          curRoom&&
          (curRoom.status==='playing'||
            curRoom.status==='order_draw'||
            (curRoom.status==='waiting'&&curRoom.players.length>=2)),
        );
        if(isCritical){
          try {
            const guard:NavHistoryState={ggNav:true,tab:'games',gameId:curGameId};
            window.history.pushState(guard,'');
            navStackRef.current.push(guard);
          }catch{}
          backHandlerRef.current?.();
          return;
        }
        if(curRoom)void sendRef.current('room:leave');
        if(curWatch)stopWatchingRef.current();
        if(next?.ggNav){
          setTab(next.tab||'games');
          setOpenGameId(next.gameId??null);
        }else{
          try {
            const root:NavHistoryState={ggNav:true,tab:'games',gameId:null};
            window.history.pushState(root,'');
            navStackRef.current.push(root);
          }catch{}
          setTab('games');
          setOpenGameId(null);
        }
        return;
      }

      if(next?.ggNav){
        setTab(next.tab||'games');
        setOpenGameId(next.gameId??null);
      }else if(tabRef.current!=='games'){
        try {
          const root:NavHistoryState={ggNav:true,tab:'games',gameId:null};
          window.history.replaceState(root,'');
          navStackRef.current=[root];
        }catch{}
        setTab('games');
        setOpenGameId(null);
      }
    };
    window.addEventListener('popstate',onPopState);
    return()=>window.removeEventListener('popstate',onPopState);
  },[account]);
  async function action(task:()=>Promise<unknown>,message:string){setBusy(true);try{await task();await refresh();setToast({message})}catch(e){setToast({message:(e as Error).message,error:true})}finally{setBusy(false)}}
  async function logout(){
    try{
      handleGameFullscreenChange(false);
      await api('/auth/logout',{player:true});refreshVersion.current++;
      rememberRoom(account?.member_id,null);currentRoom.current=null;navInitializedRef.current=false;navStackRef.current=[];
      setAccount(null);setHasAdminSession(false);setData(null);setRoom(null);setOpenGameId(null);setLaunch('');setRooms([]);setTab('games');setToast(null);
    }catch(err){setToast({message:(err as Error).message,error:true})}
  }
  const {effects,logo}=useFestival(socket,gameFullscreen||Boolean(tab==='games'&&(openGameId||watching||room?.status==='playing'||room?.status==='order_draw')));
  if(checkingSession)return <main className="loading-screen" role="status"><LogoSource value={logo}><BrandImage /></LogoSource><p>กำลังตรวจสอบบัญชี…</p></main>;
  if(!account)return <LogoSource value={logo}>{effects}<AuthPanel player demoMembers={demoMembers} onSuccess={a=>{setToast(null);setAccount(a);if(a.isAdmin)setHasAdminSession(true);}} failure={toast?.error?toast.message:''}/></LogoSource>;
  const playing=tab==='games';
  const canSeeBackoffice=Boolean(account.isAdmin||hasAdminSession);
  const displayName=data?.member.name||account.name||account.email.split('@')[0];
  const roomStatus=room?.status==='playing'?'กำลังเล่นอยู่':room?.status==='finished'?'จบเกมแล้ว':room?.status==='order_draw'?'กำลังจับลำดับ':'รอผู้เล่นในห้อง';
  const navButton=({id,label,Icon}:NavItem)=><button key={id} type="button" className={`player-nav-item ${tab===id?'active':''}`} data-nav={id} aria-current={tab===id?'page':undefined} onClick={()=>navigateTab(id)}><Icon size={19}/><span>{label}</span></button>;
  const openFeaturedGame=(game:Game)=>{
    if(busy||!connected)return;
    rememberGame(game.id);
    if(game.embedUrl){
      handleOpenGameIdChange(game.id);
      return;
    }
    if(game.mode==='singleplayer'){
      void send('room:create',{gameId:game.id,maxEntryFee:0});
      return;
    }
    handleOpenGameIdChange(game.id);
  };
  const showSlideshow=playing&&!room&&!watching&&!openGameId&&Boolean(catalog?.slideshow?.enabled&&catalog.slideshow.items.length);
  return <div ref={setAppEl} className={`player-app${gameFullscreen?' is-game-fullscreen':''}`}>{effects}<header className="player-header"><LogoSource value={logo}><Logo/></LogoSource>{canSeeBackoffice&&<a href="/admin" className="text-button"><ArrowLeft size={16}/>ระบบหลังบ้าน</a>}<div className="player-account"><ThemeToggle/>{data&&<Coin value={data.member.balance}/>}<button type="button" className={`player-profile-trigger ${tab==='profile'?'active':''}`} aria-label="เปิดหน้าโปรไฟล์" onClick={()=>navigateTab('profile')}><Avatar name={displayName} avatarUrl={account.avatarUrl}/><span>{displayName}</span>{canSeeBackoffice&&<span className="profile-admin-badge compact"><ShieldCheck size={12}/>Admin</span>}</button>{account&&<button className="icon-button" aria-label="ออกจากระบบสมาชิก" onClick={()=>void logout()}><LogOut size={18}/></button>}</div></header>
    <div className="player-shell">
    <aside className="player-sidebar">
      <nav className="player-nav" aria-label="เมนูผู้เล่น">
        {room?<button type="button" className={`player-room-link ${playing?'active':''}`} aria-current={playing?'page':undefined} onClick={()=>navigateTab('games')}><span className="player-room-icon"><Gamepad2 size={18}/><i className={room.status==='playing'?'live':''}/></span><span className="player-room-text"><small>{roomStatus}</small><strong>{room.name||room.gameName}</strong><em>{room.mode==='singleplayer'?'เล่นคนเดียว':`ห้อง ${room.code}`}</em></span><ChevronRight size={16}/></button>:watching?<button type="button" className={`player-room-link is-watching ${playing?'active':''}`} aria-current={playing?'page':undefined} onClick={()=>navigateTab('games')}><span className="player-room-icon"><Eye size={18}/><i className={watching.status==='playing'?'live':''}/></span><span className="player-room-text"><small>กำลังรับชม</small><strong>{watching.name||watching.gameName}</strong><em>{watching.mode==='singleplayer'?'เล่นคนเดียว':`ห้อง ${watching.code}`}</em></span><ChevronRight size={16}/></button>:null}
        {(room||watching?mainNav.filter(item=>item.id!=='games'):mainNav).map(navButton)}
      </nav>
    </aside>
    <main className="player-main">
        <div className="player-title">
          <div><h1>{tab==='profile'?'โปรไฟล์ของฉัน':`สวัสดี ${displayName.split(' ')[0]||'นักเล่น'}`}<span className="title-dot">.</span></h1></div>
        </div>
        {showSlideshow&&catalog&&<FeaturedSlideshow config={catalog.slideshow} games={catalog.games} disabled={busy||!connected} onSelectGame={openFeaturedGame} onNavigatePage={navigateTab}/>}
        {tab==='profile'&&<ProfilePage account={{...account,name:displayName,isAdmin:canSeeBackoffice}} player onAccountUpdated={next=>{setAccount(prev=>({...prev,...next,isAdmin:Boolean(next.isAdmin||canSeeBackoffice)}));setData(curr=>curr&&next.name?{...curr,member:{...curr.member,name:next.name}}:curr);void refresh();}} onLogout={logout} onNotify={(message,error)=>setToast({message,error})}/>}
        {tab==='wallet'&&data?.economy&&<PlayerWallet economy={data.economy} balance={data.member.balance} refresh={refresh}/>}
        {playing&&catalog&&data&&<PlayerGames key={account.member_id} view="games" watching={watching} onWatch={watch} onStopWatching={stopWatching} socket={socket} gameClientUrl={catalog.gameClientUrl} games={catalog.games} categories={catalog.categories} genres={catalog.genres} room={room} rooms={rooms} memberId={account.member_id} memberName={data.member.name} balance={data.member.balance} preferences={data.preferences} openGameId={openGameId} onOpenGameIdChange={handleOpenGameIdChange} onPreferencesChange={savePreferences} registerBackHandler={registerBackHandler} gameFullscreen={gameFullscreen} onGameFullscreenChange={handleGameFullscreenChange} send={send} busy={busy} connected={connected} launch={launch} favoriteGameIds={data.favoriteGameIds} savingFavorites={savingFavorites} onFavoriteChange={changeFavorite} onSelectGame={id=>rememberGame(id)} onLeft={()=>{setRoom(null);currentRoom.current=null;rememberRoom(account.member_id,null);setLaunch('')}} onResults={(id,variant)=>{rememberGame(id,variant||'all');navigateTab('results');void refresh()}}/>}
        {tab==='results'&&catalog&&<Results games={catalog.games} matches={data?.matches||[]} gameStats={data?.gameStats||[]} memberId={account.member_id} initialGameId={room?.gameId||resultGameId} initialVariant={resultVariant}/>}
        {tab==='history'&&catalog&&<MatchHistory games={catalog.games} matches={data?.matches||[]} memberId={account.member_id} initialGameId={resultGameId||undefined}/>}
        {tab==='missions'&&<><div className="notice"><CalendarIcon/>ภารกิจรายวันเริ่มใหม่ 00:00 น. รายสัปดาห์เริ่มวันจันทร์ ตามเวลาไทย</div>{(['daily','weekly'] as const).map(c=><section className="player-missions" key={c}><h2>{c==='daily'?'Daily Mission':'Weekly Mission'}</h2>{data?.missions.filter(m=>m.cadence===c).map(m=><article className="panel mission-row" key={m.id}><span className="mission-symbol"><Flag size={25}/></span><div><h3>{m.name}</h3><p>{m.description}</p><progress value={Math.min(m.progress||0,m.target)} max={m.target}/><small>{Math.min(m.progress||0,m.target)}/{m.target} ครั้ง</small></div><Coin value={m.coins}/><button className={`button ${m.claimed?'secondary':'primary'}`} disabled={busy||m.claimed||(m.progress||0)<m.target} onClick={()=>void action(()=>api(`/player/missions/${m.id}/claim`,{}),'รับ coin จากภารกิจแล้ว')}>{m.claimed?<><Check size={16}/>รับแล้ว</>:'รับรางวัล'}</button></article>)}</section>)}</>}
        {tab==='collection'&&<><h2 className="subheading">ความสำเร็จของคุณ</h2><div className="player-achievements">{data?.achievements.map(a=><div className={`panel achievement-row ${a.unlocked?'':'locked'}`} key={a.id}><span className="achievement-medal"><Trophy size={28}/></span><div><h3>{a.name}</h3><p>{a.description}</p></div><Badge active={!!a.unlocked}>{a.unlocked?'ปลดล็อกแล้ว':'ยังไม่ปลดล็อก'}</Badge></div>)}</div><h2 className="subheading">ของสะสมของฉัน <small>{data?.inventory.length||0} ชิ้น</small></h2><div className="asset-grid">{data?.inventory.map(i=><article className="asset-card" key={i.id}><AssetArt type={i.asset?.type||'image'} color={i.asset?.color}/><div><h3>{i.asset?.name}</h3><p>{i.asset?.description}</p><a className="button secondary full-width" href={`/api/player/inventory/${i.id}/download`}><Download size={16}/>ดาวน์โหลด {assetTypes[i.asset?.type||'image']}</a></div></article>)}</div>{!data?.inventory.length&&<Empty title="คอลเลกชันแรกกำลังรอคุณ" description="เล่นเกมจบครั้งแรกเพื่อรับภาพวาด Forest Daydream"/>}</>}
        {tab==='rewards'&&<><div className="rewards-intro"><h2>ของสะสมที่รอคุณอยู่</h2><Coin value={data?.member.balance||0}/></div><div className="reward-grid">{catalog?.rewards.map(r=>{const asset=catalog.assets.find(a=>a.id===r.assetId);const owned=data?.inventory.some(i=>i.asset_id===r.assetId);return <article className="reward-card" key={r.id}><AssetArt type={asset?.type||'image'} color={r.color}/><div className="reward-card-content"><h3>{r.name}</h3><p>{r.description}</p><div className="reward-card-price"><Coin value={r.cost}/><span>เหลือ {num(r.stock)} ชิ้น</span></div><button className="button primary full-width" disabled={busy||owned||r.stock<1||(data?.member.balance||0)<r.cost} onClick={()=>void action(()=>api('/player/redeem',{rewardId:r.id,key:key()}),'แลกรางวัลแล้ว ดาวน์โหลดได้ในของสะสมของฉัน')}>{owned?'มีในคอลเลกชันแล้ว':r.stock<1?'รางวัลหมด':'แลกรางวัล'}</button></div></article>})}</div></>}
      <footer className="page-footer"><span>G&G BOARD · Every move brings us together.</span><span>Let’s play fair. Let’s play together.</span></footer>
    </main>
    </div>
    {account&&<GlobalChat key={account.id} socket={socket} connected={connected} memberId={account.member_id} activeRoom={room||watching} portalTarget={appEl}/>}
    {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}
  </div>;
}
function CalendarIcon(){return <Flag size={17}/>}
