import { useCallback,useEffect,useMemo,useRef,useState,type ComponentType } from 'react';
import { io,type Socket } from 'socket.io-client';
import { AlertTriangle,ArrowLeft,ArrowRight,Bell,CheckCheck,ChevronDown,ChevronLeft,ChevronRight,DoorOpen,Eye,History,Flag,Gamepad2,LogOut,Menu,MessageSquareText,Package,ShoppingBag,ShieldCheck,Trophy,UserRound,Users,Wallet,X } from 'lucide-react';
import { api,ApiError } from './lib';
import type { Account,FriendItem,Game,GameInvite,GameStat,Ledger,MaintenanceState,Member,Mission,PlayerNotification,PresenceStatus,PublicHighlights,ReportDraft,Room,MatchRecord,MemberEconomy,SlideshowConfig,SocialState } from './types';
import { Avatar,Coin,Dialog,Logo,Toast } from './ui';
import PlayerGames from './PlayerGames';
import FeaturedSlideshow from './FeaturedSlideshow';
import ClubPromo from './ClubPromo';
import Results from './Results';
import MatchHistory from './MatchHistory';
import FriendsPage from './FriendsPage';
import NotificationsPage from './NotificationsPage';
import FeedbackPage from './FeedbackPage';
import PlayerProfileModal from './PlayerProfileModal';
import InviteModal from './InviteModal';
import ReportModal from './ReportModal';
import ThemeToggle from './ThemeToggle';
import { useDeviceContext } from './device';
import { applySiteTheme, type SiteThemePayload } from './theme';
import { LogoSource, BrandImage } from './BrandImage';
import { FestivalContext, useFestival } from './Festival';
import GlobalChat from './GlobalChat';
import AuthPanel from './AuthPanel';
import HeroLanding from './HeroLanding';
import PlayerWalletOverview, { type WalletSource } from './PlayerWalletOverview';
import { meCoinPaymentReference } from './PlayerMeCoinPayment';
import PlayerShop from './PlayerShop';
import PlayerMissions from './PlayerMissions';
import PlayerAchievements from './PlayerAchievements';
import ProfilePage from './ProfilePage';
import PasswordInput from './PasswordInput';
import { rebaseRoomClock } from './games/serverClock';
import type { PlayerPreferences } from './game-client-protocol';
import './social.css';
import './club-surface.css';
type NavHistoryState = { ggNav: true; tab: string; gameId: string | null };
type PlayerState={economy:MemberEconomy;member:Member;walletSource?:WalletSource;ledger?:Ledger[];missions:Mission[];weeklyMissionRerollCost?:number;missionResetAt?:string;matches:MatchRecord[];gameStats?:GameStat[];favoriteGameIds:string[];blockedIds?:string[];preferences?:PlayerPreferences;presenceStatus?:PresenceStatus;unreadNotificationsCount?:number;claimableRewardsCount?:number;claimableRewardsCoins?:number};
type Catalog={gameClientUrl:string;games:Game[];site:{siteName:string;coinEnabled?:boolean;theme?:string;themeUpdatedAt?:string|null};slideshow?:SlideshowConfig;theme?:SiteThemePayload;maintenance?:MaintenanceState|null;categories:Record<string,string>;genres:Record<string,string>};
type NavItem={id:string;label:string;Icon:ComponentType<{size?:number}>};
const EMPTY_SOCIAL:SocialState={friends:[],incomingRequests:[],outgoingRequests:[],blocked:[],blockedIds:[]};
const isDemoAccount=(account:Account)=>account.isDemo===true || account.id.startsWith('local-demo-');
const PRESENCE_OPTIONS:{value:PresenceStatus;label:string;hint:string}[]=[
  {value:'online',label:'Online',hint:'แสดงสถานะออนไลน์และรับคำเชิญตามปกติ'},
  {value:'dnd',label:'ห้ามรบกวน',hint:'ปิดคำเชิญเข้าห้องและซ่อน Pop-up แชทเด้ง'},
  {value:'offline',label:'Offline',hint:'ซ่อนสถานะจากเพื่อนและไม่นับในยอดออนไลน์'},
];
const mainNav:NavItem[]=[
  {id:'games',label:'เลือกเกม',Icon:Gamepad2},
  {id:'rooms',label:'ห้อง',Icon:DoorOpen},
  {id:'friends',label:'เพื่อน',Icon:Users},
  {id:'wallet',label:'กระเป๋าเหรียญ',Icon:Wallet},
  {id:'notifications',label:'แจ้งเตือน',Icon:Bell},
  {id:'missions',label:'ภารกิจและความสำเร็จ',Icon:Flag},
  {id:'shop',label:'ร้านค้า',Icon:ShoppingBag},
  {id:'bag',label:'คลังไอเท็ม',Icon:Package},
  {id:'results',label:'อันดับ & สถิติ',Icon:Trophy},
  {id:'history',label:'ประวัติการเล่น',Icon:History},
  {id:'feedback',label:'Feedback',Icon:MessageSquareText},
  {id:'profile',label:'โปรไฟล์',Icon:UserRound},
];
function rememberRoom(memberId:string|null|undefined,id:string|null){if(!memberId)return;try{const storageKey=`gg-room-v1:${memberId}`;if(id)sessionStorage.setItem(storageKey,id);else sessionStorage.removeItem(storageKey)}catch{}}
function legacyFavorites(key:string){
  try{
    const saved:unknown=JSON.parse(localStorage.getItem(key)??'[]');
    return Array.isArray(saved)?saved.filter((id):id is string=>typeof id==='string'&&id.trim()!=='').slice(0,200):[];
  }catch{return [];}
}
const PENDING_GAME_KEY='gg-pending-game-v1';
const PENDING_ROOM_KEY='gg-pending-room-v1';
type PendingRoomIntent={action:'join'|'watch';roomId:string};
function readPendingGameFromStorage():string|null{
  try{
    const raw=sessionStorage.getItem(PENDING_GAME_KEY)?.trim()||'';
    return raw||null;
  }catch{return null;}
}
function savePendingGameToStorage(gameId:string|null){
  try{
    if(gameId)sessionStorage.setItem(PENDING_GAME_KEY,gameId);
    else sessionStorage.removeItem(PENDING_GAME_KEY);
  }catch{}
}
function readPendingRoomFromStorage():PendingRoomIntent|null{
  try{
    const raw=sessionStorage.getItem(PENDING_ROOM_KEY);
    if(!raw)return null;
    const parsed=JSON.parse(raw) as Partial<PendingRoomIntent>|null;
    if(parsed&&(parsed.action==='join'||parsed.action==='watch')&&typeof parsed.roomId==='string'&&parsed.roomId.trim()){
      return {action:parsed.action,roomId:parsed.roomId.trim()};
    }
    return null;
  }catch{return null;}
}
function savePendingRoomToStorage(intent:PendingRoomIntent|null){
  try{
    if(intent)sessionStorage.setItem(PENDING_ROOM_KEY,JSON.stringify(intent));
    else sessionStorage.removeItem(PENDING_ROOM_KEY);
  }catch{}
}
function cleanPlayUrlParams(keys:string[]){
  try{
    const url=new URL(location.href);
    let changed=false;
    for(const key of keys){
      if(url.searchParams.has(key)){
        url.searchParams.delete(key);
        changed=true;
      }
    }
    if(changed)history.replaceState(history.state,'',url);
  }catch{}
}
function initialPlayIntents():{
  view:'hero'|'auth';
  mode:'login'|'register';
  notice:string;
  pendingGameId:string|null;
  pendingRoom:PendingRoomIntent|null;
}{
  const params=new URLSearchParams(location.search);
  const joinId=params.get('join')?.trim()||'';
  const watchId=params.get('watch')?.trim()||'';
  const nextGame=params.get('nextGame')?.trim()||'';
  const nextGameName=params.get('nextGameName')?.trim()||'';
  const authParam=params.get('auth');
  const noticeParam=params.get('notice')?.trim().slice(0,220)||'';

  let pendingRoom:PendingRoomIntent|null=null;
  if(joinId){
    pendingRoom={action:'join',roomId:joinId};
    savePendingRoomToStorage(pendingRoom);
  }else if(watchId){
    pendingRoom={action:'watch',roomId:watchId};
    savePendingRoomToStorage(pendingRoom);
  }else{
    pendingRoom=readPendingRoomFromStorage();
  }

  let pendingGameId:string|null=null;
  if(nextGame){
    pendingGameId=nextGame;
    savePendingGameToStorage(nextGame);
  }else{
    pendingGameId=readPendingGameFromStorage();
  }

  if(params.has('google'))return {view:'auth',mode:'login',notice:'',pendingGameId,pendingRoom};
  if(joinId)return {view:'auth',mode:'register',notice:'กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อเข้าร่วมห้องเกม',pendingGameId,pendingRoom};
  if(watchId)return {view:'auth',mode:'register',notice:'กรุณาสมัครสมาชิกหรือเข้าสู่ระบบเพื่อเข้าชมเพื่อนเล่นสด',pendingGameId,pendingRoom};
  if(nextGame){
    const notice=nextGameName
      ? `ต้องสมัครสมาชิกหรือเข้าสู่ระบบก่อนเริ่มเล่นเกม "${nextGameName}"`
      : 'ต้องสมัครสมาชิกหรือเข้าสู่ระบบก่อนเริ่มเล่นเกมที่เลือก';
    return {view:'auth',mode:authParam==='login'?'login':'register',notice,pendingGameId,pendingRoom};
  }
  if(authParam==='register')return {view:'auth',mode:'register',notice:noticeParam,pendingGameId,pendingRoom};
  if(authParam==='login')return {view:'auth',mode:'login',notice:noticeParam,pendingGameId,pendingRoom};
  if(params.get('ref'))return {view:'auth',mode:'register',notice:'',pendingGameId,pendingRoom};
  return {view:'hero',mode:'login',notice:'',pendingGameId,pendingRoom};
}
export default function Player(){
  const device=useDeviceContext();
  const deviceRef=useRef(device);
  deviceRef.current=device;
  const sandbox=process.env.NEXT_PUBLIC_GG_LOCAL_PAYMENT_SANDBOX==='1' && ['127.0.0.1','localhost'].includes(location.hostname);
  const [walletRequested]=useState(()=>{
    const params=new URLSearchParams(location.search);
    const wallet=params.get('wallet');
    return wallet==='gg-coin'||wallet==='me-coin'||Boolean(meCoinPaymentReference(params.get('mecoinGameTopup')));
  });
  const [initialIntents]=useState(()=>initialPlayIntents());
  const [walletDataError,setWalletDataError]=useState('');
  const [catalog,setCatalog]=useState<Catalog|null>(null);const [highlights,setHighlights]=useState<PublicHighlights|null>(null);const [maintenance,setMaintenance]=useState<MaintenanceState|null>(null);const [account,setAccount]=useState<Account|null>(null);const [checkingSession,setCheckingSession]=useState(true);const [data,setData]=useState<PlayerState|null>(null);const [rooms,setRooms]=useState<Room[]>([]);const [roomsLoaded,setRoomsLoaded]=useState(false);const [roomResumeDone,setRoomResumeDone]=useState(false);const [room,setRoom]=useState<Room|null>(null);const [tab,setTab]=useState(walletRequested?'wallet':'games');const [openGameId,setOpenGameId]=useState<string|null>(null);const [toast,setToast]=useState<{message:string;error?:boolean}|null>(null);const [launch,setLaunch]=useState('');const [connected,setConnected]=useState(false);const [busy,setBusy]=useState(false);
  const [socket,setSocket]=useState<Socket|null>(null);
  const playPage=useRef<string|null>(null);
  const [gameControl,setGameControl]=useState<{roomId:string;controlling:boolean}|null>(null);
  const [hasAdminSession,setHasAdminSession]=useState(false);
  const [sessionUnavailable,setSessionUnavailable]=useState(false);
  const [demoMembers,setDemoMembers]=useState<{id:string;name:string}[]>([]);
  const [guestView,setGuestView]=useState<'hero'|'auth'>(initialIntents.view);
  const [authMode,setAuthMode]=useState<'login'|'register'>(initialIntents.mode);
  const [authGateNotice,setAuthGateNotice]=useState(initialIntents.notice);
  const [pendingGameId,setPendingGameId]=useState<string|null>(initialIntents.pendingGameId);
  const [pendingRoom,setPendingRoom]=useState<PendingRoomIntent|null>(initialIntents.pendingRoom);
  const [deepLinkPrompt,setDeepLinkPrompt]=useState<{room:Room;action:'join'|'watch';note?:string}|null>(null);
  const [deepLinkPassword,setDeepLinkPassword]=useState('');
  const [deepLinkError,setDeepLinkError]=useState('');
  const deepLinkBusyRef=useRef(false);
  const currentRoom=useRef<string|null>(null);
  // Spectator mode: the room being watched (never one we sit in).
  const [watching,setWatching]=useState<Room|null>(null);
  const watchingRoom=useRef<string|null>(null);
  const watchingPassword=useRef<string|undefined>(undefined);
  const backHandlerRef=useRef<(()=>void)|null>(null);
  const [appEl,setAppEl]=useState<HTMLDivElement|null>(null);
  const [sidebarCollapsed,setSidebarCollapsed]=useState(false);
  const [mobileMenu,setMobileMenu]=useState(false);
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
  const [social,setSocial]=useState<SocialState>(EMPTY_SOCIAL);
  const [entry,setEntry]=useState<{friend?:FriendItem;invite?:GameInvite;from:string|null}|null>(null);
  const [entryError,setEntryError]=useState('');
  const entryPending=useRef(false);
  const socialVersion=useRef(0);
  const [allInvites,setInvites]=useState<GameInvite[]>([]);
  const [dismissedInvitePopups,setDismissedInvitePopups]=useState<Set<string>>(()=>new Set());
  const [respondingInviteIds,setRespondingInviteIds]=useState<Set<string>>(()=>new Set());
  const [sentInviteKeys,setSentInviteKeys]=useState<Set<string>>(()=>new Set());
  const [onlineCount,setOnlineCount]=useState<number>(0);
  const [presenceStatus,setPresenceStatus]=useState<PresenceStatus>('online');
  const [savingPresence,setSavingPresence]=useState(false);
  const [profileMenuOpen,setProfileMenuOpen]=useState(false);
  const profileMenuRef=useRef<HTMLDivElement>(null);
  const [notifications,setNotifications]=useState<PlayerNotification[]>([]);
  const [unreadNotificationsCount,setUnreadNotificationsCount]=useState<number>(0);
  const [notificationsLoading,setNotificationsLoading]=useState(false);
  const activeRoom=room||watching;
  const invites=allInvites.filter(i=>i.roomId!==activeRoom?.id);
  const visiblePopupInvites=invites.filter(i=>!dismissedInvitePopups.has(i.id));
  const invitedIdsForRoom=useMemo(()=>{
    const out=new Set<string>();
    const rid=activeRoom?.id;
    if(!rid)return out;
    const prefix=`${rid}:`;
    for(const key of sentInviteKeys){
      if(key.startsWith(prefix))out.add(key.slice(prefix.length));
    }
    return out;
  },[sentInviteKeys,activeRoom?.id]);
  const isInRoom=(id:string)=>Boolean(activeRoom&&(activeRoom.players.some(p=>p.id===id)||activeRoom.spectators?.some(p=>p.id===id)||social.friends.some(f=>f.id===id&&f.roomId===activeRoom.id)));
  const [profileMemberId,setProfileMemberId]=useState<string|null>(null);
  const [inviteModal,setInviteModal]=useState<{open:boolean;targetFriend?:FriendItem|null}>({open:false});
  const [reportDraft,setReportDraft]=useState<ReportDraft|null>(null);
  const [whisperRequest,setWhisperRequest]=useState<{id:string;name:string;token:number}|null>(null);
  const [resultGameId,setResultGameId]=useState(()=>{try{return sessionStorage.getItem('gg-last-game-v1')||'';}catch{return '';}});
  const [resultVariant,setResultVariant]=useState('all');
  const rememberGame=useCallback((id:string|null|undefined,variant?:string)=>{
    if(!id)return;
    setResultGameId(id);
    setResultVariant(variant||'all');
    try{sessionStorage.setItem('gg-last-game-v1',id);}catch{}
  },[]);
  const refreshSocial=useCallback(async()=>{
    try {
      const version=++socialVersion.current;
      const next=await api<SocialState>('/player/social');
      if(version===socialVersion.current)setSocial(next);
    }catch{}
  },[]);
  const refreshNotifications=useCallback(async()=>{
    setNotificationsLoading(true);
    try {
      const res=await api<{notifications:PlayerNotification[];unreadCount:number}>('/player/notifications');
      setNotifications(res.notifications||[]);
      setUnreadNotificationsCount(Number(res.unreadCount||0));
    }catch{}finally{
      setNotificationsLoading(false);
    }
  },[]);
  const refresh=useCallback(async()=>{
    const version=++refreshVersion.current;
    const favoritesAtRequest=favoriteVersion.current;
    setWalletDataError('');
    try {
      const [playerData,publicCatalog]=await Promise.all([api<PlayerState>('/player/state'),api<Catalog>('/public/catalog')]);
      if(playerData.walletSource==='me-coin'&&!Number.isSafeInteger(playerData.member.balance))throw new Error('ตรวจสอบยอด G&G Coin ไม่สำเร็จ');
      if(version===refreshVersion.current){
        setData(current=>current?.member.id===playerData.member.id&&favoritesAtRequest!==favoriteVersion.current
          ? {...playerData,favoriteGameIds:current.favoriteGameIds}
          : playerData);
        if(playerData.presenceStatus)setPresenceStatus(playerData.presenceStatus);
        if(typeof playerData.unreadNotificationsCount==='number')setUnreadNotificationsCount(playerData.unreadNotificationsCount);
        setCatalog(publicCatalog);
        if(publicCatalog.maintenance)setMaintenance(publicCatalog.maintenance);
        if(publicCatalog.theme)applySiteTheme(publicCatalog.theme);
        else if(publicCatalog.site?.theme)applySiteTheme(publicCatalog.site.theme,publicCatalog.site.themeUpdatedAt);
      }
      void refreshSocial();
    }catch(e){
      if(version!==refreshVersion.current)return;
      if(e instanceof ApiError && (e.status===401||e.status===403)){setAccount(null);setData(null);setRoom(null);setLaunch('');setSocial(EMPTY_SOCIAL);setInvites([]);setNotifications([]);setUnreadNotificationsCount(0);currentRoom.current=null;}
      setWalletDataError((e as Error).message);
      setToast({message:(e as Error).message,error:true});
    }
  },[refreshSocial]);
  const unifiedWallet = data?.walletSource === 'me-coin';
  useEffect(()=>{
    if(!account || !unifiedWallet)return;
    const refreshOnFocus=()=>void refresh();
    window.addEventListener('focus',refreshOnFocus);
    return ()=>window.removeEventListener('focus',refreshOnFocus);
  },[account,refresh,unifiedWallet]);
  useEffect(()=>{
    let live=true;
    api<{account:Account|null;isAdmin?:boolean;localDemo:boolean;demoMembers?:{id:string;name:string}[];maintenance?:MaintenanceState|null}>('/player/session').then(session=>{
      if(!live)return;
      if(session?.localDemo!==sandbox){setSessionUnavailable(true);return;}
      if(sandbox)setDemoMembers(session.demoMembers??[]);
      if(session.maintenance)setMaintenance(session.maintenance);
      if(!sandbox&&session.account&&isDemoAccount(session.account)){
        setToast({message:'กรุณาเข้าสู่ระบบด้วยบัญชีสมาชิก',error:true});
        return;
      }
      setAccount(session.account);
      setHasAdminSession(Boolean(session.isAdmin||session.account?.isAdmin));
    }).catch(()=>{if(live)setSessionUnavailable(true)}).finally(()=>{if(live)setCheckingSession(false)});
    return ()=>{live=false};
  },[sandbox]);
  useEffect(()=>{
    if(account)return;
    let live=true;
    if(!catalog){
      api<Catalog>('/public/catalog').then(publicCatalog=>{
        if(!live)return;
        setCatalog(publicCatalog);
        if(publicCatalog.maintenance)setMaintenance(publicCatalog.maintenance);
        if(publicCatalog.theme)applySiteTheme(publicCatalog.theme);
        else if(publicCatalog.site?.theme)applySiteTheme(publicCatalog.site.theme,publicCatalog.site.themeUpdatedAt);
      }).catch(()=>{});
    }
    if(!highlights){
      api<PublicHighlights>('/public/highlights').then(publicHighlights=>{
        if(live)setHighlights(publicHighlights);
      }).catch(()=>{});
    }
    return ()=>{live=false};
  },[account,catalog,highlights]);
  const openGuestAuth=useCallback((mode:'login'|'register',gateNotice='')=>{
    setAuthMode(mode);
    setAuthGateNotice(gateNotice);
    setGuestView('auth');
    window.scrollTo({top:0,behavior:'auto'});
  },[]);
  const returnToHero=useCallback(()=>{
    setGuestView('hero');
    setAuthGateNotice('');
    setPendingGameId(null);
    setPendingRoom(null);
    savePendingGameToStorage(null);
    savePendingRoomToStorage(null);
    cleanPlayUrlParams(['auth','notice','nextGame','nextGameName','join','watch']);
    setToast(current=>current?.error?null:current);
    window.scrollTo({top:0,behavior:'auto'});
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
    playPage.current??=globalThis.crypto?.randomUUID?.()??`page-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const connection=io({withCredentials:true,addTrailingSlash:false,auth:{playPage:playPage.current}});setSocket(connection);
    let connectedOnce=false;
    connection.on('connect',()=>{
      setConnected(true);
      if(connectedOnce)void refresh();
      else void refreshSocial();
      const takeControl=!connectedOnce;
      connectedOnce=true;
      connection.emit('room:resume',{takeControl},(r:{ok:boolean;resumed?:boolean})=>{
        if(!live)return;
        if(r?.resumed){setRoomResumeDone(true);return;}
        let previous=currentRoom.current;
        try{previous=previous||sessionStorage.getItem(`gg-room-v1:${account.member_id}`)}catch{}
        if(previous)connection.emit('room:join',{roomId:previous},(result:{ok:boolean})=>{
          if(!result.ok){setRoom(null);currentRoom.current=null;rememberRoom(account.member_id,null);}
          if(live)setRoomResumeDone(true);
        });
        else if(watchingRoom.current)connection.emit('room:spectate',{roomId:watchingRoom.current,password:watchingPassword.current},(result:{ok:boolean})=>{
          if(!result.ok){watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);}
          if(live)setRoomResumeDone(true);
        });
        else setRoomResumeDone(true);
      });
      connection.emit('game:invites',{},(r:{ok:boolean;invites?:GameInvite[]})=>{if(live&&r?.ok&&Array.isArray(r.invites))setInvites(r.invites);});});
    connection.on('disconnect',()=>setConnected(false));
    connection.on('connect_error',e=>{setConnected(false);setToast({message:e.message,error:true})});
    connection.on('rooms:list',(list:Room[])=>{setRooms(list);setRoomsLoaded(true);});
    connection.on('system:maintenance',(payload:MaintenanceState)=>{
      if(payload&&typeof payload.enabled==='boolean')setMaintenance(payload);
    });
    connection.on('presence:count',(payload:{count?:number})=>{
      if(typeof payload?.count==='number')setOnlineCount(payload.count);
    });
    connection.on('presence:self',(payload:{status?:PresenceStatus})=>{
      if(payload?.status)setPresenceStatus(payload.status);
    });
    connection.on('notifications:update',(payload:{notification?:PlayerNotification|null;unreadCount?:number})=>{
      if(typeof payload?.unreadCount==='number')setUnreadNotificationsCount(payload.unreadCount);
      if(payload?.notification){
        setNotifications(prev=>[payload.notification!,...prev.filter(n=>n.id!==payload.notification!.id)]);
      } else if(tabRef.current==='notifications'){
        void refreshNotifications();
      }
    });
    connection.on('theme:update',(payload:SiteThemePayload)=>applySiteTheme(payload));
    connection.on('slideshow:update',(payload:SlideshowConfig)=>setCatalog(curr=>curr?{...curr,slideshow:payload}:curr));
    connection.on('social:update',()=>{void refreshSocial();});
    connection.on('game:invite-received',(invite:GameInvite)=>{
      if(invite.roomId===currentRoom.current||invite.roomId===watchingRoom.current)return;
      setInvites(prev=>[invite,...prev.filter(item=>item.id!==invite.id)]);
    });
    connection.on('game:invite-expired',(payload:{inviteId?:string;roomId?:string})=>{
      setInvites(prev=>prev.filter(item=>payload.inviteId?item.id!==payload.inviteId:item.roomId!==payload.roomId));
      if(payload.inviteId){
        setDismissedInvitePopups(prev=>{if(!prev.has(payload.inviteId!))return prev;const next=new Set(prev);next.delete(payload.inviteId!);return next;});
      }
      setEntry(prev=>prev?.invite&&prev.invite.id===payload.inviteId?null:prev);
    });
    connection.on('game:invite-declined',(payload:{byName?:string;gameName?:string})=>{
      if(payload?.byName)setToast({message:`${payload.byName} ปฏิเสธคำเชิญเล่น ${payload.gameName||'เกม'}`});
    });
    connection.on('room:update',(r:Room)=>{
      const synced=rebaseRoomClock(r);
      const isPlayer=synced.players.some(p=>p.id===account.member_id);
      const isWatcher=Boolean(synced.selfSpectating)||(synced.spectators||[]).some(s=>s.id===account.member_id);
      if(isPlayer||isWatcher){
        setInvites(prev=>prev.length?prev.filter(i=>i.roomId!==synced.id):prev);
        setEntry(prev=>(prev?.invite?.roomId||prev?.friend?.roomId)===synced.id?null:prev);
        const prevRoom=roomRef.current||watchingRef.current;
        const wasWaiting=prevRoom?.id===synced.id&&prevRoom.status==='waiting';
        const nowStarted=synced.status==='playing'||synced.status==='order_draw';
        const reopenedToHub=Boolean(synced.hubMode&&synced.status==='waiting'&&prevRoom?.id===synced.id&&prevRoom.status!=='waiting');
        if(wasWaiting&&nowStarted&&synced.gameId){
          setOpenGameId(synced.gameId);
          setTab('games');
        }else if(reopenedToHub){
          setOpenGameId(null);
          setTab('rooms');
        }
      }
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
    connection.on('game:control',(control:{roomId:string;controlling:boolean})=>{
      setGameControl(control);
      if(!control.controlling)setLaunch('');
    });
    connection.on('game:resume',({room:active}:{room:Room})=>{
      const synced=rebaseRoomClock(active);
      currentRoom.current=synced.id;
      rememberRoom(account.member_id,synced.id);
      setRoom(synced);
      setEntry(null);
      setOpenGameId(synced.gameId);
      setTab('games');
    });
    connection.on('player:refresh',()=>void refresh());
    return()=>{
      live=false;
      ++socialVersion.current;
      setEntry(null);
      favoriteRequest.current=null;
      setSavingFavorites(false);
      connection.disconnect();
      setGameControl(null);
      setRoomsLoaded(false);
      setRoomResumeDone(false);
      setSocket(current=>current===connection?null:current);
    };
  },[account?.id,account?.member_id,refresh,refreshSocial,refreshNotifications]);
  const controllingRoom=gameControl?.roomId===room?.id&&gameControl?.controlling===true;
  const activeMatchId=room?.status==='playing'&&!room.paused?room.matchId:null;
  useEffect(()=>{
    if(!socket||!activeMatchId||!controllingRoom||tab!=='games')return;
    const publishFocus=()=>socket.volatile.emit('game:focus',{
      matchId:activeMatchId,visible:document.visibilityState==='visible'&&document.hasFocus(),
    });
    publishFocus();
    const timer=window.setInterval(publishFocus,4000);
    document.addEventListener('visibilitychange',publishFocus);
    window.addEventListener('focus',publishFocus);
    window.addEventListener('blur',publishFocus);
    return ()=>{
      clearInterval(timer);
      socket.volatile.emit('game:focus',{matchId:activeMatchId,visible:false});
      document.removeEventListener('visibilitychange',publishFocus);
      window.removeEventListener('focus',publishFocus);
      window.removeEventListener('blur',publishFocus);
    };
  },[socket,activeMatchId,controllingRoom,tab]);
  useEffect(()=>{
    if(!account)return;
    if(tab==='friends'||inviteModal.open)void refreshSocial();
    if(tab==='notifications')void refreshNotifications();
  },[account,tab,inviteModal.open,refreshSocial,refreshNotifications]);
  useEffect(()=>{
    if(!profileMenuOpen)return;
    const onPointerDown=(event:MouseEvent)=>{
      if(profileMenuRef.current&&!profileMenuRef.current.contains(event.target as Node))setProfileMenuOpen(false);
    };
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key==='Escape')setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown',onPointerDown);
    document.addEventListener('keydown',onKeyDown);
    return()=>{
      document.removeEventListener('mousedown',onPointerDown);
      document.removeEventListener('keydown',onKeyDown);
    };
  },[profileMenuOpen]);
  const missionResetAt=data?.missionResetAt;
  const accountId=account?.id;
  useEffect(()=>{
    if(accountId&&tab==='missions')void refresh();
  },[accountId,tab,refresh]);
  useEffect(()=>{
    if(!accountId||tab!=='missions'||!missionResetAt)return;
    const delay=Math.max(1000,Date.parse(missionResetAt)-Date.now()+250);
    const timer=window.setTimeout(()=>void refresh(),delay);
    return ()=>window.clearTimeout(timer);
  },[accountId,tab,missionResetAt,refresh]);
  useEffect(()=>{
    if(!invites.length)return;
    const t=window.setInterval(()=>{
      const nowAt=Date.now();
      setInvites(prev=>prev.filter(inv=>inv.expiresAt>nowAt));
    },5000);
    return()=>window.clearInterval(t);
  },[invites.length]);
  const openPlayerProfile=useCallback((targetId:string)=>{
    if(!targetId)return;
    setProfileMemberId(targetId);
  },[]);
  const openWhisper=useCallback((target:{id:string;name:string})=>{
    setWhisperRequest({id:target.id,name:target.name,token:Date.now()});
  },[]);
  const blockUserDirect=useCallback(async(targetId:string,name:string)=>{
    try{
      await api('/player/blocks',{targetMemberId:targetId});
      setToast({message:`บล็อก ${name} เรียบร้อยแล้ว`});
      await refreshSocial();
    }catch(err){setToast({message:(err as Error).message,error:true});}
  },[refreshSocial]);
  const unblockUserDirect=useCallback(async(targetId:string,name:string)=>{
    try{
      await api(`/player/blocks/${encodeURIComponent(targetId)}`,undefined,'DELETE');
      setToast({message:`ปลดบล็อก ${name} แล้ว`});
      await refreshSocial();
    }catch(err){setToast({message:(err as Error).message,error:true});}
  },[refreshSocial]);
  const sendInviteToRoom=useCallback((friendId:string,mode:'play'|'spectate',options?:{fromChat?:boolean}):Promise<boolean>=>{
    const targetRoom=roomRef.current||watchingRef.current;
    if(targetRoom&&(targetRoom.players.some(p=>p.id===friendId)||targetRoom.spectators?.some(p=>p.id===friendId)||social.friends.some(f=>f.id===friendId&&f.roomId===targetRoom.id)))return Promise.resolve(false);
    if(!socket?.connected||!targetRoom){
      setToast({message:'กรุณาเข้าห้องเกมก่อนเชิญผู้เล่น',error:true});
      return Promise.resolve(false);
    }
    const key=`${targetRoom.id}:${friendId}`;
    return new Promise(resolve=>{
      socket.timeout(5000).emit('game:invite',{toMemberId:friendId,roomId:targetRoom.id,mode,...(options?.fromChat?{fromChat:true}:{})},(err:Error|null,res:{ok:boolean;error?:string})=>{
        if(err||!res?.ok){
          setToast({message:res?.error||'ส่งคำเชิญไม่สำเร็จ',error:true});
          resolve(false);
          return;
        }
        setSentInviteKeys(prev=>new Set([...prev,key]));
        window.setTimeout(()=>{
          setSentInviteKeys(prev=>{if(!prev.has(key))return prev;const next=new Set(prev);next.delete(key);return next;});
        },120_000);
        setToast({message:mode==='spectate'?'ส่งคำเชิญเข้าชมแล้ว':'ส่งคำเชิญเข้าห้องแล้ว'});
        resolve(true);
      });
    });
  },[socket,social.friends]);
  const inviteFromChat=useCallback(async(target:{id:string;name:string}):Promise<boolean>=>{
    const current=roomRef.current||watchingRef.current;
    if(!current)return false;
    const mode=current.mode!=='singleplayer'&&current.status==='waiting'&&current.players.length<current.maxPlayers?'play':'spectate';
    return sendInviteToRoom(target.id,mode,{fromChat:true});
  },[sendInviteToRoom]);
  const changePresenceStatus=useCallback(async(nextStatus:PresenceStatus)=>{
    if(savingPresence||nextStatus===presenceStatus)return;
    const previous=presenceStatus;
    setPresenceStatus(nextStatus);
    setSavingPresence(true);
    try{
      await api('/player/presence',{status:nextStatus},'PUT');
      const label=PRESENCE_OPTIONS.find(o=>o.value===nextStatus)?.label||nextStatus;
      setToast({message:`เปลี่ยนสถานะเป็น ${label} แล้ว`});
    }catch(err){
      setPresenceStatus(previous);
      setToast({message:(err as Error).message,error:true});
    }finally{
      setSavingPresence(false);
    }
  },[presenceStatus,savingPresence]);
  const createAndInviteFriend=useCallback(async(game:Game,friend:FriendItem,allowFriendJoin?:boolean,coinWagerMin?:number)=>{
    if(!socket?.connected){setToast({message:'กำลังเชื่อมต่อ กรุณาลองใหม่',error:true});return;}
    setBusy(true);
    socket.timeout(5000).emit('room:create',{gameId:game.id,maxEntryFee:0,allowFriendJoin,coinWagerMin},(err:Error|null,res:{ok:boolean;error?:string;room?:Room})=>{
      setBusy(false);
      if(err||!res?.ok||!res.room){
        setToast({message:res?.error||'สร้างห้องไม่สำเร็จ',error:true});
        return;
      }
      const created=rebaseRoomClock(res.room);
      watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);
      setRoom(created);currentRoom.current=created.id;rememberRoom(account?.member_id,created.id);
      setInviteModal({open:false});
      setTab('games');
      if(game.embedUrl)setOpenGameId(game.id);
      socket.timeout(5000).emit('game:invite',{toMemberId:friend.id,roomId:created.id,mode:'play'},(iErr:Error|null,iRes:{ok:boolean;error?:string})=>{
        if(iErr||!iRes?.ok)setToast({message:iRes?.error||'สร้างห้องแล้ว แต่ส่งคำเชิญไม่สำเร็จ',error:true});
        else setToast({message:`สร้างห้อง ${game.name} และส่งคำเชิญให้ ${friend.name} แล้ว`});
      });
    });
  },[socket,account?.member_id]);
  const handleInviteFriendTrigger=useCallback((friend:{id:string;name:string;avatarUrl?:string|null;online:boolean;inGame:boolean})=>{
    const current=roomRef.current||watchingRef.current;
    if(current&&(current.mode!=='singleplayer'||current.allowSpectators!==false)){
      const mode=current.mode!=='singleplayer'&&current.status==='waiting'&&current.players.length<current.maxPlayers?'play':'spectate';
      void sendInviteToRoom(friend.id,mode);
      return;
    }
    const fullFriend:FriendItem=social.friends.find(f=>f.id===friend.id)||{
      ...friend,played:0,wins:0,roomId:null,roomCode:null,roomStatus:null,gameId:null,gameName:null,canSpectate:false,friendshipId:'',since:'',
    };
    setInviteModal({open:true,targetFriend:fullFriend});
  },[sendInviteToRoom,social.friends]);
  async function enterRoom(target: {friend?:FriendItem;invite?:GameInvite;from:string|null},password?:string) {
    const {friend,invite,from}=target;
    const roomId=friend?.roomId||invite?.roomId;
    if(!socket?.connected||busy||entryPending.current||!roomId)return;
    if(roomId===currentRoom.current||roomId===watchingRoom.current||from!==(currentRoom.current||watchingRoom.current)){
      setEntry(null);
      return;
    }
    const event=friend?'room:follow-friend':'game:invite-respond';
    const payload=friend?{roomId,friendId:friend.id,mode:friend.followMode,password,leaveRoomId:from}
      :{inviteId:invite?.id,accept:true,leaveRoomId:from};
    entryPending.current=true;
    setBusy(true);
    setEntryError('');
    socket.timeout(5000).emit(event,payload,(err:Error|null,res:{ok:boolean;error?:string;watchAvailable?:boolean;room?:Room})=>{
      entryPending.current=false;
      setBusy(false);
      if(res?.watchAvailable){
        setEntry(null);
        setToast({message:'ห้องเต็มหรือเริ่มแล้ว เลือกเข้าชมจากคำเชิญใหม่ได้'});
        return;
      }
      if(err||!res?.ok||!res.room){
        const message=res?.error||'เข้าห้องไม่สำเร็จ กรุณาลองใหม่';
        if(friend?.hasPassword&&message.includes('รหัสผ่าน'))setEntryError(message);
        else {setEntry(null);setToast({message,error:true});}
        void refreshSocial();
        return;
      }
      setEntry(null);
      const synced=rebaseRoomClock(res.room);
      const isPlayer=synced.players.some(p=>p.id===account?.member_id);
      currentRoom.current=isPlayer?synced.id:null;
      watchingRoom.current=isPlayer?null:synced.id;
      watchingPassword.current=isPlayer?undefined:password;
      rememberRoom(account?.member_id,currentRoom.current);
      setRoom(isPlayer?synced:null);
      setWatching(isPlayer?null:synced);
      if(synced.hubMode&&synced.status==='waiting'){
        setTab('rooms');
        setOpenGameId(null);
        pushNav('rooms',null);
      }else{
        setTab('games');
        setOpenGameId(synced.gameId||null);
        pushNav('games',synced.gameId||null);
      }
      setToast({message:(isPlayer?'เข้าร่วมห้อง ':'กำลังรับชม ')+(synced.gameName||synced.name||'ห้องเกม')});
    });
  }
  function requestEntry(target:{friend?:FriendItem;invite?:GameInvite}){
    const from=currentRoom.current||watchingRoom.current;
    if(from&&from===(target.friend?.roomId||target.invite?.roomId))return;
    setEntryError('');
    if(from||target.friend?.hasPassword)setEntry({...target,from});
    else void enterRoom({...target,from});
  }
  async function respondInvite(inviteId:string,accept:boolean){
    const invite=invites.find(i=>i.id===inviteId);
    if(!invite||busy||!socket?.connected||respondingInviteIds.has(inviteId))return;
    setRespondingInviteIds(prev=>new Set([...prev,inviteId]));
    try{
      if(accept)requestEntry({invite});
      else {
        setInvites(prev=>prev.filter(i=>i.id!==inviteId));
        socket.emit('game:invite-respond',{inviteId,accept:false},()=>{});
      }
    }finally{
      setRespondingInviteIds(prev=>{const next=new Set(prev);next.delete(inviteId);return next;});
    }
  }
  function dismissInvitePopup(inviteId:string){
    setDismissedInvitePopups(prev=>new Set([...prev,inviteId]));
  }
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
    return new Promise(resolve=>{if(!socket?.connected){setToast({message:'กำลังเชื่อมต่อ กรุณาลองใหม่',error:true});resolve(false);return;}setBusy(true);const previousWatch=watchingRoom.current;const previousPw=watchingPassword.current;watchingRoom.current=target.id;watchingPassword.current=password;socket.timeout(5000).emit('room:spectate',{roomId:target.id,password},(err:Error|null,result:{ok:boolean;error?:string;room?:Room})=>{setBusy(false);if(err||!result?.ok||!result.room){watchingRoom.current=previousWatch;watchingPassword.current=previousPw;setToast({message:result?.error||'เข้าชมห้องนี้ไม่ได้ กรุณาลองใหม่',error:true});resolve(false);return;}const synced=rebaseRoomClock(result.room);watchingRoom.current=synced.id;watchingPassword.current=password;setWatching(synced);if(synced.hubMode&&synced.status==='waiting'){setTab('rooms');setOpenGameId(null);}else{setTab('games');setOpenGameId(synced.gameId||null);}resolve(true);});});
  }
  function stopWatching(){socket?.emit('room:unspectate',{},()=>{});watchingRoom.current=null;watchingPassword.current=undefined;setWatching(null);}
  const sendRef=useRef(send); sendRef.current=send;
  const watchRef=useRef(watch); watchRef.current=watch;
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
    if(nextTab==='results')void refresh();
    const destination=nextTab==='collection'?'bag':nextTab==='rewards'?'shop':nextTab;
    setTab(destination);
    pushNav(destination,gameId);
  },[pushNav,refresh]);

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
  const forestOpen=tab==='games' && (room?.gameId??watching?.gameId??openGameId)==='g-forest';
  const lockLandscapeOnPhone=useCallback(()=>{
    if(deviceRef.current.formFactor!=='phone')return;
    const setMode=(mode:'pending'|'native'|'css')=>{
      document.documentElement.dataset.fsRotate=mode;
    };
    try {
      const orient=window.screen?.orientation as (ScreenOrientation & { lock?: (mode:string)=>Promise<void> }) | undefined;
      if(typeof orient?.lock==='function'){
        setMode('pending');
        void orient.lock('landscape').then(()=>{
          setMode('native');
        }).catch(()=>{
          setMode('css');
        });
        return;
      }
    }catch{}
    setMode('css');
  },[]);
  const unlockPhoneOrientation=useCallback(()=>{
    delete document.documentElement.dataset.fsRotate;
    try {
      const orient=window.screen?.orientation as (ScreenOrientation & { unlock?: ()=>void }) | undefined;
      if(typeof orient?.unlock==='function')orient.unlock();
    }catch{}
  },[]);
  const handleGameFullscreenChange=useCallback((active:boolean)=>{
    if(!active){
      setGameFullscreen(false);
      unlockPhoneOrientation();
      if(appEl && document.fullscreenElement===appEl)void document.exitFullscreen().catch(()=>{});
      return;
    }
    // Forest waits for native fullscreen confirmation before changing the layout.
    if(!forestOpen)setGameFullscreen(true);
    const failed=()=>{
      if(forestOpen)setToast({message:'เปิดเต็มหน้าจอไม่ได้ กรุณาตรวจสิทธิ์เต็มหน้าจอของเบราว์เซอร์',error:true});
    };
    if(!appEl || !appEl.requestFullscreen || !document.fullscreenEnabled){
      if(deviceRef.current.formFactor==='phone')document.documentElement.dataset.fsRotate='css';
      failed();
      return;
    }
    if(document.fullscreenElement===appEl){
      lockLandscapeOnPhone();
      return;
    }
    if(deviceRef.current.formFactor==='phone')document.documentElement.dataset.fsRotate='pending';
    void appEl.requestFullscreen({navigationUI:'hide'}).then(()=>{
      lockLandscapeOnPhone();
    }).catch(()=>{
      if(deviceRef.current.formFactor==='phone')document.documentElement.dataset.fsRotate='css';
      failed();
    });
  },[appEl,forestOpen,lockLandscapeOnPhone,unlockPhoneOrientation]);

  useEffect(()=>{
    const onFsChange=()=>{
      if(!document.fullscreenElement){
        setGameFullscreen(false);
        unlockPhoneOrientation();
      }else if(document.fullscreenElement===appEl){
        lockLandscapeOnPhone();
        if(forestOpen)setGameFullscreen(true);
      }
    };
    const onKeyDown=(event:KeyboardEvent)=>{
      if(!forestOpen&&event.key==='Escape'&&gameFullscreen&&!document.fullscreenElement&&!document.querySelector('dialog[open]')){
        setGameFullscreen(false);
        unlockPhoneOrientation();
      }
    };
    document.addEventListener('fullscreenchange',onFsChange);
    window.addEventListener('keydown',onKeyDown);
    return()=>{
      document.removeEventListener('fullscreenchange',onFsChange);
      window.removeEventListener('keydown',onKeyDown);
    };
  },[gameFullscreen,forestOpen,appEl,lockLandscapeOnPhone,unlockPhoneOrientation]);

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
        ...prev,
        sound:{...(prev.sound||{}),...(patch.sound||{})},
        skins:{...(prev.skins||{}),...(patch.skins||{})},
        chat:{...(prev.chat||{}),...(patch.chat||{})},
        spectators:{...(prev.spectators||{}),...(patch.spectators||{})},
      };
      return {...current,preferences:merged};
    });
    void api<{preferences:PlayerPreferences}>('/player/preferences',patch,'PUT').then(res=>{
      setData(current=>current?.member.id===memberId?{...current,preferences:res.preferences}:current);
    }).catch(()=>{});
  },[account?.member_id]);

  // Execute pending invite/spectate deep links (/play?join=<id> or /play?watch=<id>) once logged in and rooms list has arrived.
  useEffect(()=>{
    if(!account||!connected||!roomsLoaded||!roomResumeDone||!pendingRoom||busy||deepLinkBusyRef.current)return;
    const intent=pendingRoom;
    setPendingRoom(null);
    savePendingRoomToStorage(null);
    cleanPlayUrlParams(['join','watch','auth']);

    const lookup=intent.roomId.toUpperCase();
    const currentActive=roomRef.current||watchingRef.current;
    if(currentActive&&(currentActive.id===intent.roomId||currentActive.code.toUpperCase()===lookup)){
      if(currentActive.hubMode&&currentActive.status==='waiting'){
        setTab('rooms');
        setOpenGameId(null);
        pushNav('rooms',null);
      }else{
        setTab('games');
        setOpenGameId(currentActive.gameId||null);
        pushNav('games',currentActive.gameId||null);
      }
      return;
    }

    const target=rooms.find(r=>r.id===intent.roomId||r.code.toUpperCase()===lookup);
    if(!target){
      setToast({message:'ไม่พบห้องนี้แล้ว หรือห้องจบเกมไปแล้ว',error:true});
      return;
    }

    const navigateToRoom=(joined:Room)=>{
      if(joined.hubMode&&joined.status==='waiting'){
        setTab('rooms');
        setOpenGameId(null);
        pushNav('rooms',null);
      }else{
        setTab('games');
        setOpenGameId(joined.gameId||null);
        pushNav('games',joined.gameId||null);
      }
    };

    if(intent.action==='watch'){
      if(target.allowSpectators===false){
        setToast({message:'ห้องนี้ไม่ได้เปิดให้ผู้ชมเข้าดู',error:true});
        return;
      }
      if(target.players.some(p=>p.id===account.member_id)){
        navigateToRoom(target);
        return;
      }
      if(target.hasPassword){
        setDeepLinkPassword('');
        setDeepLinkError('');
        setDeepLinkPrompt({room:target,action:'watch'});
        return;
      }
      void watchRef.current(target);
      return;
    }

    if(target.players.some(p=>p.id===account.member_id)){
      navigateToRoom(target);
      return;
    }

    const isSoloRoom=Boolean(target.gameId&&target.mode==='singleplayer');
    const canJoinAsPlayer=target.status==='waiting'&&!isSoloRoom&&target.players.length<target.maxPlayers;
    if(!canJoinAsPlayer){
      if(target.allowSpectators!==false){
        const reason=target.status!=='waiting'
          ? 'ห้องนี้เริ่มเกมแล้ว'
          : isSoloRoom
            ? 'ห้องนี้เป็นโหมดเล่นคนเดียว'
            : 'ห้องนี้ผู้เล่นเต็มแล้ว';
        if(target.hasPassword){
          setDeepLinkPassword('');
          setDeepLinkError('');
          setDeepLinkPrompt({room:target,action:'watch',note:`${reason} กรอกรหัสผ่านเพื่อเข้าชมสดแทน`});
        }else{
          setToast({message:`${reason} กำลังพาเข้าชมสดแทน…`});
          void watchRef.current(target);
        }
      }else{
        setToast({
          message:target.status!=='waiting'?'ห้องนี้เริ่มเกมไปแล้วและไม่ได้เปิดรับผู้ชม':'ห้องนี้ผู้เล่นเต็มแล้วและไม่ได้เปิดรับผู้ชม',
          error:true,
        });
      }
      return;
    }

    if(target.hasPassword){
      setDeepLinkPassword('');
      setDeepLinkError('');
      setDeepLinkPrompt({room:target,action:'join'});
      return;
    }

    deepLinkBusyRef.current=true;
    void sendRef.current('room:join',{roomId:target.id,maxEntryFee:target.entryFee}).then(ok=>{
      deepLinkBusyRef.current=false;
      if(ok)navigateToRoom(target);
    });
  },[account,connected,roomsLoaded,roomResumeDone,pendingRoom,rooms,busy,pushNav]);

  // Auto-open the game the visitor clicked on HeroLanding once logged in, catalog loaded, and socket connected.
  useEffect(()=>{
    if(!account||!catalog?.games.length||!connected||!roomResumeDone||!pendingGameId||pendingRoom||room||watching||busy)return;
    const targetGame=catalog.games.find(g=>g.id===pendingGameId);
    setPendingGameId(null);
    savePendingGameToStorage(null);
    cleanPlayUrlParams(['nextGame','nextGameName','auth']);
    if(!targetGame)return;
    setTab('games');
    rememberGame(targetGame.id);
    if(targetGame.embedUrl){
      handleOpenGameIdChange(targetGame.id);
      return;
    }
    if(targetGame.mode==='singleplayer'){
      void sendRef.current('room:create',{gameId:targetGame.id,maxEntryFee:0});
      return;
    }
    handleOpenGameIdChange(targetGame.id);
  },[account,catalog,connected,roomResumeDone,pendingGameId,pendingRoom,room,watching,busy,rememberGame,handleOpenGameIdChange]);

  // Seed root history state once logged in, and keep active room/game synced with browser history.
  useEffect(()=>{
    if(!account||navInitializedRef.current)return;
    navInitializedRef.current=true;
    try {
      const root:NavHistoryState={ggNav:true,tab:walletRequested?'wallet':'games',gameId:null};
      if(walletRequested)setTab('wallet');
      window.history.replaceState(root,'');
      navStackRef.current=[root];
    }catch{}
  },[account,walletRequested]);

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
      setAccount(null);setHasAdminSession(false);setData(null);setRoom(null);setOpenGameId(null);setLaunch('');setRooms([]);setRoomsLoaded(false);setRoomResumeDone(false);setDeepLinkPrompt(null);setSocial(EMPTY_SOCIAL);setInvites([]);setDismissedInvitePopups(new Set());setSentInviteKeys(new Set());setNotifications([]);setUnreadNotificationsCount(0);setProfileMenuOpen(false);setProfileMemberId(null);setInviteModal({open:false});setReportDraft(null);setTab('games');setToast(null);setGuestView('hero');setAuthGateNotice('');
    }catch(err){setToast({message:(err as Error).message,error:true})}
  }
  const {active:festival,effects,logo}=useFestival(socket,gameFullscreen||Boolean(tab==='games'&&(openGameId||watching||room?.status==='playing'||room?.status==='order_draw')));
  if(checkingSession)return <main className="loading-screen club-loading-screen"><LogoSource value={logo}><BrandImage /></LogoSource>
    <p role="status">กำลังตรวจสอบบัญชี…</p><div className="wallet-skeleton wallet-skeleton-balance" aria-hidden="true"/></main>;
  if(sessionUnavailable)return <main className="loading-screen">
    <LogoSource value={logo}><BrandImage /></LogoSource>
    <p role="alert">ระบบบัญชีผู้เล่นยังไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง</p>
    <button type="button" className="button secondary" onClick={()=>location.reload()}>ลองใหม่</button>
  </main>;
  if(!account){
    const showAuth=guestView==='auth'||Boolean(toast?.error);
    if(!showAuth){
      return <LogoSource value={logo}>{effects}<HeroLanding
        catalog={catalog}
        highlights={highlights}
        onOpenAuth={(mode,notice)=>openGuestAuth(mode,notice||'')}
        onSelectGame={game=>{
          savePendingGameToStorage(game.id);
          setPendingGameId(game.id);
          openGuestAuth('register',`ต้องสมัครสมาชิกหรือเข้าสู่ระบบก่อนเริ่มเล่นเกม "${game.name}"`);
        }}
      /></LogoSource>;
    }
    return <LogoSource value={logo}>{effects}<AuthPanel
      player
      initialMode={authMode}
      gateNotice={authGateNotice}
      onBack={returnToHero}
      demoMembers={demoMembers}
      onSuccess={a=>{
        if(!sandbox&&isDemoAccount(a)){setToast({message:'กรุณาเข้าสู่ระบบด้วยบัญชีสมาชิก',error:true});return;}
        setToast(null);setAuthGateNotice('');setAccount(a);if(a.isAdmin)setHasAdminSession(true);
      }}
      failure={toast?.error?toast.message:''}
    /></LogoSource>;
  }
  const playing=tab==='games';
  const coinEnabled=data?.economy.coinEnabled??catalog?.site.coinEnabled??true;
  const gameShowsEmoji=Boolean(playing && activeRoom && catalog?.games.some(g=>g.id===activeRoom.gameId && g.embedUrl)
    && (activeRoom.mode!=='singleplayer' || watching || activeRoom.spectatorCount));
  const canSeeBackoffice=Boolean(account.isAdmin||hasAdminSession);
  const displayName=data?.member.name||account.name||account.email.split('@')[0];
  const roomStatus=room?.status==='playing'?'กำลังเล่นอยู่':room?.status==='finished'?'จบเกมแล้ว':room?.status==='order_draw'?'กำลังจับลำดับ':'รอผู้เล่นในห้อง';
  const blockedIds=social.blockedIds.length?social.blockedIds:(data?.blockedIds||[]);
  const friendsBadgeCount=social.incomingRequests.length;
  const notificationsBadgeCount=unreadNotificationsCount+invites.length;
  const claimableRewardsCount=coinEnabled?(data?.claimableRewardsCount??0):0;
  const claimableRewardsCoins=coinEnabled?(data?.claimableRewardsCoins??0):0;
  async function claimAllRewards(){
    if(busy||!coinEnabled||claimableRewardsCount<=0)return;
    setBusy(true);
    try{
      const res=await api<{claimedCount:number;totalCoins:number}>('/player/missions/claim-all',{});
      await refresh();
      setToast({message:res.claimedCount>0?`รับรางวัลทั้งหมด ${res.claimedCount} รายการแล้ว (+${res.totalCoins.toLocaleString('th-TH')} G&G Coin)`:'ไม่มีรางวัลที่พร้อมรับแล้ว'});
    }catch(e){
      setToast({message:(e as Error).message,error:true});
    }finally{
      setBusy(false);
    }
  }
  const isHubWaitingActive=Boolean(activeRoom&&activeRoom.hubMode&&activeRoom.status==='waiting');
  const activeRoomTargetTab=isHubWaitingActive?'rooms':'games';
  const navButton=({id,label,Icon}:NavItem)=><button key={id} type="button" className={`player-nav-item ${tab===id?'active':''}`} aria-label={label} title={label} data-nav={id} aria-current={tab===id?'page':undefined} onClick={()=>{setMobileMenu(false);navigateTab(id);}}><Icon size={19}/><span>{id==='missions'?'ภารกิจ':label}</span>{id==='friends'&&friendsBadgeCount>0&&<span className="player-nav-count">{friendsBadgeCount}</span>}{id==='notifications'&&notificationsBadgeCount>0&&<span className="player-nav-count is-blue">{notificationsBadgeCount}</span>}{id==='missions'&&claimableRewardsCount>0&&<span className="player-nav-count is-orange" title={`${claimableRewardsCount} รางวัลพร้อมกดรับ`}>{claimableRewardsCount}</span>}</button>;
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
  const inGameView=playing&&Boolean(openGameId||(!isHubWaitingActive&&(room||watching)));
  const showSlideshow=playing&&!room&&!watching&&!openGameId&&Boolean(catalog?.slideshow?.enabled&&catalog.slideshow.items.length);
  function openGgWallet() {
    navigateTab('wallet');
  }
  const walletLabel = unifiedWallet ? 'ยอด G&G Coin' : 'ยอดเกมเดิม';
  const statusDotClass = presenceStatus==='dnd'?'is-dnd':presenceStatus==='offline'?'is-offline':'is-online';
  return <FestivalContext.Provider value={festival}><div ref={setAppEl} className={`player-app club-player${sidebarCollapsed?' sidebar-collapsed':''}${forestOpen&&room?.status==='playing'?' is-forest-playing':''}${inGameView?' is-in-game':''}${gameFullscreen?' is-game-fullscreen':''}`}>{!gameFullscreen&&effects}<header className="player-header"><div className="club-brand"><LogoSource value={logo}><Logo href="/play" onClick={()=>navigateTab('games')}/></LogoSource><span aria-hidden="true">G&amp;G BOARD</span></div>{canSeeBackoffice&&<a href="/admin" className="text-button"><ArrowLeft size={16}/>ระบบหลังบ้าน</a>}<div className="player-account"><ThemeToggle/>{coinEnabled&&data&&<button type="button" className="player-wallet-balance-shortcut" title={walletLabel} aria-label={`ดู${walletLabel} ${data.member.balance.toLocaleString('th-TH')}`} onClick={openGgWallet}><Coin value={data.member.balance}/></button>}<div className="player-profile-menu-wrap" ref={profileMenuRef}><button type="button" className={`player-profile-trigger ${tab==='profile'||profileMenuOpen?'active':''}`} aria-label="เมนูโปรไฟล์และสถานะ" aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={()=>setProfileMenuOpen(v=>!v)}><span className="player-profile-avatar-wrap"><Avatar name={displayName} avatarUrl={account.avatarUrl}/><span className={`player-status-dot ${statusDotClass}`} aria-hidden="true"/></span><span>{displayName}</span>{canSeeBackoffice&&<span className="profile-admin-badge compact"><ShieldCheck size={12}/>Admin</span>}<ChevronDown size={14} className="player-profile-caret"/></button>{profileMenuOpen&&<div className="player-profile-dropdown" role="menu" aria-label="เมนูบัญชีผู้ใช้"><div className="player-profile-dropdown-head"><strong>{displayName}</strong><small>{account.email}</small></div><div className="player-profile-status-group" role="group" aria-label="เปลี่ยนสถานะผู้ใช้"><span className="player-profile-section-label">สถานะผู้ใช้</span>{PRESENCE_OPTIONS.map(opt=><button key={opt.value} type="button" role="menuitemradio" aria-checked={presenceStatus===opt.value} disabled={savingPresence} className={`player-status-option ${presenceStatus===opt.value?'is-active':''}`} onClick={()=>void changePresenceStatus(opt.value)}><span className={`player-status-dot is-${opt.value}`} aria-hidden="true"/><span className="player-status-option-text"><strong>{opt.label}</strong><small>{opt.hint}</small></span></button>)}</div><div className="player-profile-dropdown-divider"/><button type="button" role="menuitem" className="player-dropdown-action" onClick={()=>{setProfileMenuOpen(false);navigateTab('profile');}}><UserRound size={16}/><span>ตั้งค่าโปรไฟล์</span></button><button type="button" role="menuitem" className="player-dropdown-action is-danger" onClick={()=>{setProfileMenuOpen(false);void logout();}}><LogOut size={16}/><span>ออกจากระบบ</span></button></div>}</div></div></header>
    {maintenance?.enabled&&!gameFullscreen&&(
      <div className="maintenance-banner" role="status" aria-live="polite">
        <AlertTriangle size={17} aria-hidden="true"/>
        <span>
          <strong>ระบบกำลังเตรียมปิดปรับปรุงชั่วคราว</strong>
          {maintenance.message?` — ${maintenance.message}`:''}
          {' '}(ห้องที่กำลังเล่นอยู่สามารถเล่นต่อจนจบได้ แต่จะงดสร้างห้องใหม่ชั่วคราว)
        </span>
      </div>
    )}
    <div className="player-shell">
    <aside className="player-sidebar" data-mobile-open={mobileMenu}>
      <button type="button" className="sidebar-toggle" aria-controls="player-nav" aria-expanded={!sidebarCollapsed}
        aria-label={sidebarCollapsed?'ขยายแถบเมนู':'ย่อแถบเมนู'} title={sidebarCollapsed?'ขยายแถบเมนู':'ย่อแถบเมนู'}
        onClick={()=>setSidebarCollapsed(value=>!value)}>
        <ChevronLeft size={19} aria-hidden="true"/>
      </button>
      <nav id="player-nav" className="player-nav" aria-label="เมนูผู้เล่น">
        {room?<button type="button" aria-label={room.name||room.gameName||'ห้องรอเล่นเกม'} title={room.name||room.gameName||'ห้องรอเล่นเกม'} className={`player-room-link ${tab===activeRoomTargetTab?'active':''}`} aria-current={tab===activeRoomTargetTab?'page':undefined} onClick={()=>{setMobileMenu(false);navigateTab(activeRoomTargetTab);}}><span className="player-room-icon"><Gamepad2 size={18}/><i className={room.status==='playing'?'live':''}/></span><span className="player-room-text"><small>{roomStatus}</small><strong>{room.name||room.gameName||'ห้องรอเล่นเกม'}</strong><em>{room.mode==='singleplayer'&&!room.hubMode?'เล่นคนเดียว':`ห้อง ${room.code}`}</em></span><ChevronRight size={16}/></button>:watching?<button type="button" aria-label={watching.name||watching.gameName||'ห้องรอเล่นเกม'} title={watching.name||watching.gameName||'ห้องรอเล่นเกม'} className={`player-room-link is-watching ${tab===activeRoomTargetTab?'active':''}`} aria-current={tab===activeRoomTargetTab?'page':undefined} onClick={()=>{setMobileMenu(false);navigateTab(activeRoomTargetTab);}}><span className="player-room-icon"><Eye size={18}/><i className={watching.status==='playing'?'live':''}/></span><span className="player-room-text"><small>กำลังรับชม</small><strong>{watching.name||watching.gameName||'ห้องรอเล่นเกม'}</strong><em>{watching.mode==='singleplayer'&&!watching.hubMode?'เล่นคนเดียว':`ห้อง ${watching.code}`}</em></span><ChevronRight size={16}/></button>:null}
        {mainNav.slice(0,4).filter(item=>item.id!==activeRoomTargetTab||!(room||watching)).map(navButton)}
        <button type="button" className="club-mobile-menu" aria-expanded={mobileMenu} aria-controls="player-nav-more"
          onClick={()=>setMobileMenu(value=>!value)}>{mobileMenu?<X size={20}/>:<Menu size={20}/>}<span>เมนู</span></button>
        <div id="player-nav-more" className="club-nav-more">{mainNav.slice(4).map(navButton)}</div>
      </nav>
    </aside>
    <main className="player-main">
        {!inGameView&&tab!=='wallet'&&<div className="player-title club-page-title">
          <div>
            <h1>{playing?'เล่นบอร์ดเกม':tab==='profile'?'โปรไฟล์ของฉัน':tab==='rooms'?'ห้องเล่นเกม':tab==='notifications'?'การแจ้งเตือน':tab==='feedback'?'ข้อเสนอแนะ (Feedback)':mainNav.find(item=>item.id===tab)?.label??'G&G BOARD'}</h1>
            {playing&&<p>สวัสดี {displayName.split(' ')[0]} เลือกเกมแล้วชวนเพื่อนมาเล่นกัน</p>}
          </div>
          {playing&&<div className="club-online-pill" role="status" aria-live="polite" title="จำนวนผู้เล่นที่ออนไลน์อยู่ขณะนี้">
            <span className="club-online-dot" aria-hidden="true"/>
            <strong>{onlineCount.toLocaleString('th-TH')}</strong>
            <span>คนออนไลน์อยู่ตอนนี้</span>
          </div>}
        </div>}
        {!inGameView&&playing&&!catalog&&!walletDataError&&<div className="club-hero-placeholder wallet-skeleton" aria-hidden="true"/>}
        {!inGameView&&playing&&catalog&&!showSlideshow&&<ClubPromo className="club-lobby-hero">
          <h2>เกมที่อยากเล่น<br/>เพื่อนที่อยากชวน</h2>
          <button type="button" className="club-lobby-action" onClick={()=>{
            const games=document.getElementById('club-game-list');
            games?.focus({preventScroll:true});games?.scrollIntoView({block:'start'});
          }}>ดูเกมทั้งหมด <ArrowRight size={18}/></button>
        </ClubPromo>}
        {showSlideshow&&catalog&&<FeaturedSlideshow config={catalog.slideshow} games={catalog.games} disabled={busy||!connected} onSelectGame={openFeaturedGame} onNavigatePage={navigateTab}/>}
        {tab==='friends'&&<FriendsPage joining={busy||!connected} invitedIds={invitedIdsForRoom} onFollow={friend=>requestEntry({friend})} isInRoom={isInRoom} social={social} invites={invites} hasActiveRoom={Boolean((room||watching)&&((room||watching)?.mode!=='singleplayer'||(room||watching)?.allowSpectators!==false))} onRefreshSocial={refreshSocial} onOpenProfile={openPlayerProfile} onWhisper={openWhisper} onInviteFriend={handleInviteFriendTrigger} onRespondInvite={respondInvite} onReport={setReportDraft} onNotify={(message,error)=>setToast({message,error})}/>}
        {tab==='notifications'&&<NotificationsPage
          invites={invites}
          notifications={notifications}
          loading={notificationsLoading}
          busy={busy}
          onRefresh={refreshNotifications}
          onRespondInvite={respondInvite}
          onMarkRead={async id=>{
            try{
              const res=await api<{notification:PlayerNotification;unreadCount:number}>(`/player/notifications/${encodeURIComponent(id)}/read`,{});
              setNotifications(prev=>prev.map(n=>n.id===id?res.notification:n));
              setUnreadNotificationsCount(res.unreadCount);
            }catch(err){setToast({message:(err as Error).message,error:true});}
          }}
          onMarkAllRead={async()=>{
            try{
              await api('/player/notifications/read-all',{});
              const readIso=new Date().toISOString();
              setNotifications(prev=>prev.map(n=>n.readAt?n:{...n,readAt:readIso}));
              setUnreadNotificationsCount(0);
              setToast({message:'อ่านการแจ้งเตือนทั้งหมดแล้ว'});
            }catch(err){setToast({message:(err as Error).message,error:true});}
          }}
          onDelete={async id=>{
            try{
              const res=await api<{unreadCount:number}>(`/player/notifications/${encodeURIComponent(id)}`,undefined,'DELETE');
              setNotifications(prev=>prev.filter(n=>n.id!==id));
              setUnreadNotificationsCount(res.unreadCount);
            }catch(err){setToast({message:(err as Error).message,error:true});}
          }}
          onClear={async readOnly=>{
            try{
              const res=await api<{unreadCount:number}>(`/player/notifications${readOnly?'?readOnly=1':''}`,undefined,'DELETE');
              setNotifications(prev=>readOnly?prev.filter(n=>!n.readAt):[]);
              setUnreadNotificationsCount(res.unreadCount);
              setToast({message:readOnly?'ลบรายการที่อ่านแล้วเรียบร้อย':'ล้างการแจ้งเตือนทั้งหมดแล้ว'});
            }catch(err){setToast({message:(err as Error).message,error:true});}
          }}
          onOpenProfile={openPlayerProfile}
          onNavigateTab={navigateTab}
        />}
        {tab==='feedback'&&<FeedbackPage onNotify={(message,error)=>setToast({message,error})}/>}
        {tab==='rooms'&&catalog&&data&&<PlayerGames key={`${account.member_id}:rooms`} view="rooms" watching={watching} onWatch={watch} onStopWatching={stopWatching} socket={socket} gameClientUrl={catalog.gameClientUrl} games={catalog.games} categories={catalog.categories} genres={catalog.genres} room={room} controlsRoom={controllingRoom||gameControl?.roomId!==room?.id} rooms={rooms} memberId={account.member_id} memberName={data.member.name} balance={coinEnabled?data.member.balance:undefined} coinEnabled={coinEnabled} preferences={data.preferences} openGameId={null} onOpenGameIdChange={handleOpenGameIdChange} onPreferencesChange={savePreferences} registerBackHandler={registerBackHandler} gameFullscreen={gameFullscreen} onGameFullscreenChange={handleGameFullscreenChange} send={send} busy={busy} connected={connected} launch={launch} favoriteGameIds={data.favoriteGameIds} savingFavorites={savingFavorites} onFavoriteChange={changeFavorite} onSelectGame={id=>rememberGame(id)} onLeft={()=>{setRoom(null);currentRoom.current=null;rememberRoom(account.member_id,null);setLaunch('')}} onResults={(id,variant)=>{rememberGame(id,variant||'all');navigateTab('results')}} blockedIds={blockedIds} onOpenProfile={openPlayerProfile} onOpenInvite={()=>setInviteModal({open:true,targetFriend:null})} onNotify={(message,error)=>setToast({message,error})}/>}
        {tab==='profile'&&<ProfilePage account={{...account,name:displayName,isAdmin:canSeeBackoffice}} player onAccountUpdated={next=>{setAccount(prev=>({...prev,...next,isAdmin:Boolean(next.isAdmin||canSeeBackoffice)}));setData(curr=>curr&&next.name?{...curr,member:{...curr.member,name:next.name}}:curr);void refresh();}} onLogout={logout} onNotify={(message,error)=>setToast({message,error})}/>}
        {tab==='wallet'&&<PlayerWalletOverview key={account.id} memberId={account.id}
          data={data?.economy?{economy:data.economy,balance:data.member.balance,ledger:data.ledger,walletSource:data.walletSource}:null}
          loadError={walletDataError} refresh={refresh}/>}
        {playing&&!inGameView&&<div className="club-library-heading">
          <h2 id="club-game-list" className="club-game-list-title" tabIndex={-1}>เกมทั้งหมด</h2>
          {catalog&&<span>{catalog.games.length.toLocaleString('th-TH')} เกม</span>}
        </div>}
        {playing&&!inGameView&&(!catalog||!data)&&(walletDataError?<section className="panel settings-content wallet-load-error">
          <p role="alert">โหลดรายการเกมไม่สำเร็จ</p>
          <button type="button" className="button secondary small" onClick={()=>void refresh()}>โหลดใหม่</button>
        </section>:<div className="club-game-loading">
          <p role="status">กำลังโหลดรายการเกม…</p>
          <div className="club-game-placeholder" aria-hidden="true">{Array.from({length:3},(_,i)=><span key={i} className="wallet-skeleton"/>)}</div>
        </div>)}
        {playing&&room?.status==='playing'&&gameControl?.roomId===room.id&&!controllingRoom&&<div className="notice" role="status">
          การควบคุมเกมอยู่ที่หน้าอื่น <button className="text-button" type="button" disabled={!connected||busy} onClick={()=>void send('room:resume',{takeControl:true})}>เล่นต่อที่นี่</button>
        </div>}
        {playing&&catalog&&data&&<PlayerGames key={account.member_id} view="games" watching={watching} onWatch={watch} onStopWatching={stopWatching} socket={socket} gameClientUrl={catalog.gameClientUrl} games={catalog.games} categories={catalog.categories} genres={catalog.genres} room={room} controlsRoom={controllingRoom||gameControl?.roomId!==room?.id} rooms={rooms} memberId={account.member_id} memberName={data.member.name} balance={coinEnabled?data.member.balance:undefined} coinEnabled={coinEnabled} preferences={data.preferences} openGameId={openGameId} onOpenGameIdChange={handleOpenGameIdChange} onPreferencesChange={savePreferences} registerBackHandler={registerBackHandler} gameFullscreen={gameFullscreen} onGameFullscreenChange={handleGameFullscreenChange} send={send} busy={busy} connected={connected} launch={launch} favoriteGameIds={data.favoriteGameIds} savingFavorites={savingFavorites} onFavoriteChange={changeFavorite} onSelectGame={id=>rememberGame(id)} onLeft={()=>{setRoom(null);currentRoom.current=null;rememberRoom(account.member_id,null);setLaunch('')}} onResults={(id,variant)=>{rememberGame(id,variant||'all');navigateTab('results')}} blockedIds={blockedIds} onOpenProfile={openPlayerProfile} onOpenInvite={()=>setInviteModal({open:true,targetFriend:null})} onNotify={(message,error)=>setToast({message,error})}/>}
        {tab==='results'&&catalog&&<Results socket={socket} refreshPlayer={refresh} games={catalog.games} matches={data?.matches||[]} gameStats={data?.gameStats||[]} memberId={account.member_id} memberName={displayName} memberAvatarUrl={account.avatarUrl??data?.member.avatarUrl??null} initialGameId={room?.gameId||resultGameId} initialVariant={resultVariant} onOpenProfile={openPlayerProfile}/>}
        {tab==='history'&&catalog&&<MatchHistory games={catalog.games} matches={data?.matches||[]} memberId={account.member_id} initialGameId={resultGameId||undefined} onOpenProfile={openPlayerProfile}/>}
        {tab==='missions'&&<>
          {coinEnabled&&<div className="panel missions-claim-all-bar">
            <div className="missions-claim-all-info">
              <strong>{claimableRewardsCount>0?`มี ${claimableRewardsCount.toLocaleString('th-TH')} รางวัลที่ทำสำเร็จแล้ว`:'ยังไม่มีรางวัลที่พร้อมรับในขณะนี้'}</strong>
              <small>{claimableRewardsCount>0?`กดปุ่มด้านขวาเพื่อรับทั้ง Daily/Weekly Mission และ Achievement รวม +${claimableRewardsCoins.toLocaleString('th-TH')} G&G Coin ในครั้งเดียว`:'ทำภารกิจรายวัน รายสัปดาห์ หรือ Achievement ของเกมให้ครบเพื่อปลดล็อกรางวัล'}</small>
            </div>
            <button type="button" className="button primary" disabled={busy||claimableRewardsCount<=0} onClick={()=>void claimAllRewards()}>
              <CheckCheck size={17}/>
              {claimableRewardsCount>0?`รับรางวัลทั้งหมด (${claimableRewardsCount})`:'รับรางวัลทั้งหมด'}
            </button>
          </div>}
          <PlayerMissions missions={data?.missions} rerollCost={data?.weeklyMissionRerollCost}
            balance={data?.member.balance??0} coinEnabled={coinEnabled} busy={busy} action={action}/>
          <PlayerAchievements games={catalog?.games} coinEnabled={coinEnabled} busy={busy} refreshKey={data} action={action}/>
        </>}
        {(tab==='shop'||tab==='bag')&&catalog&&<PlayerShop key={tab} view={tab} games={catalog.games} balance={data?.member.balance} coinEnabled={coinEnabled} unifiedWallet={unifiedWallet} refreshPlayer={refresh} onOpenWallet={openGgWallet}/>}
      <footer className="page-footer"><span>G&G BOARD · Every move brings us together.</span><span>Let’s play fair. Let’s play together.</span></footer>
    </main>
    </div>
    {account&&<GlobalChat key={account.id} gameShowsEmoji={gameShowsEmoji} suppressFloating={presenceStatus==='dnd'} socket={socket} connected={connected} memberId={account.member_id} activeRoom={room||watching} portalTarget={appEl} blockedIds={blockedIds} invitedIds={invitedIdsForRoom} isInActiveRoom={isInRoom} whisperRequest={whisperRequest} onOpenProfile={openPlayerProfile} onInviteFromChat={inviteFromChat} onReport={setReportDraft} onBlockUser={(id,name)=>void blockUserDirect(id,name)} onUnblockUser={(id,name)=>void unblockUserDirect(id,name)}/>}
    {entry&&<Dialog centered title={(entry.friend?.followMode||entry.invite?.mode)==='spectate'?'เข้าชมเกม':'เข้าร่วมห้อง'}
      description={entry.friend?.gameName||entry.invite?.gameName||''} onClose={()=>{if(!busy)setEntry(null)}}>
      <form className="editor-form" autoComplete="off" onSubmit={e=>{
        e.preventDefault();
        const password=String(new FormData(e.currentTarget).get('password')||'').trim();
        void enterRoom(entry,password||undefined);
      }}>
        {entry.from&&<p>ยืนยันออกจากห้องเดิมเพื่อเข้าห้องนี้หรือไม่{room?.status==='playing'?' การออกระหว่างเล่นอาจทำให้แพ้ในรอบนี้':''}</p>}
        {entry.friend?.hasPassword&&<PasswordInput label="รหัสผ่านห้อง" name="password" preventAutofill maxLength={24} required autoFocus autoComplete="off"/>}
        {entryError&&<p role="alert" className="form-error">{entryError}</p>}
        <div className="form-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={()=>setEntry(null)}>ยกเลิก</button>
          <button type="submit" className="button primary" disabled={busy||!connected}>ยืนยัน</button>
        </div>
      </form>
    </Dialog>}
    {deepLinkPrompt&&<Dialog
      centered
      title={deepLinkPrompt.action==='watch'?'กรอกรหัสผ่านเพื่อเข้าชมห้อง':'กรอกรหัสผ่านเพื่อเข้าร่วมห้อง'}
      description={`ห้อง ${deepLinkPrompt.room.name||deepLinkPrompt.room.gameName||'รอเลือกเกม'} (${deepLinkPrompt.room.code})`}
      onClose={()=>{if(!busy)setDeepLinkPrompt(null);}}
    >
      <form className="editor-form" autoComplete="off" onSubmit={async e=>{
        e.preventDefault();
        const password=deepLinkPassword.trim();
        if(!password||busy)return;
        setDeepLinkError('');
        const target=deepLinkPrompt.room;
        if(deepLinkPrompt.action==='watch'){
          const ok=await watch(target,password);
          if(ok){setDeepLinkPrompt(null);setDeepLinkPassword('');}
          else setDeepLinkError('รหัสผ่านไม่ถูกต้องหรือไม่สามารถเข้าชมห้องนี้ได้');
          return;
        }
        const ok=await send('room:join',{roomId:target.id,maxEntryFee:target.entryFee,password},msg=>setDeepLinkError(msg));
        if(ok){
          setDeepLinkPrompt(null);
          setDeepLinkPassword('');
          if(target.hubMode&&target.status==='waiting'){
            setTab('rooms');
            setOpenGameId(null);
            pushNav('rooms',null);
          }else{
            setTab('games');
            setOpenGameId(target.gameId||null);
            pushNav('games',target.gameId||null);
          }
        }
      }}>
        {deepLinkPrompt.note&&<p>{deepLinkPrompt.note}</p>}
        <PasswordInput
          label="รหัสผ่านห้อง"
          name="deeplink-room-password-no-autofill"
          preventAutofill
          value={deepLinkPassword}
          onChange={e=>setDeepLinkPassword(e.target.value)}
          maxLength={24}
          placeholder="กรอกรหัสผ่านที่เจ้าของห้องตั้งไว้"
          required
          autoFocus
        />
        {deepLinkError&&<p role="alert" className="form-error">{deepLinkError}</p>}
        <div className="form-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={()=>setDeepLinkPrompt(null)}>ยกเลิก</button>
          <button type="submit" className="button primary" disabled={busy||!connected||!deepLinkPassword.trim()}>
            {deepLinkPrompt.action==='watch'?'ยืนยันเข้าชม':'ยืนยันเข้าห้อง'}
          </button>
        </div>
      </form>
    </Dialog>}
    {visiblePopupInvites.length>0&&!gameFullscreen&&presenceStatus!=='dnd'&&(
      <div className="invite-toast-stack" role="region" aria-label="คำเชิญเข้าเกม">
        {visiblePopupInvites.slice(0,2).map(inv=>{
          const locked=busy||respondingInviteIds.has(inv.id);
          return (
          <article className="invite-toast-card" key={inv.id}>
            <div className="invite-toast-top">
              <Avatar name={inv.fromName} avatarUrl={inv.fromAvatarUrl} onOpen={()=>openPlayerProfile(inv.fromMemberId)}/>
              <div className="invite-toast-body">
                <strong><button type="button" className="player-inline-link" onClick={()=>openPlayerProfile(inv.fromMemberId)}>{inv.fromName}</button> ชวนคุณ{inv.mode==='spectate'?'เข้าชม':'เล่น'} {inv.gameName||'ห้องรอเล่นเกม'}</strong>
                <p>ห้อง {inv.roomCode} · {inv.roomName}</p>
              </div>
              <button type="button" className="icon-button" title="ซ่อนชั่วคราว (ยังดูได้ในเมนูแจ้งเตือน)" aria-label="ซ่อน Pop-up คำเชิญ" onClick={()=>dismissInvitePopup(inv.id)}><X size={15}/></button>
            </div>
            <div className="invite-toast-actions">
              <button type="button" className="button primary small" disabled={locked} onClick={()=>void respondInvite(inv.id,true)}>{inv.mode==='spectate'?'เข้าชมห้อง':'เข้าร่วมเล่น'}</button>
              <button type="button" className="button secondary small" disabled={locked} onClick={()=>void respondInvite(inv.id,false)}>ปฏิเสธ</button>
            </div>
          </article>
          );
        })}
      </div>
    )}
    {profileMemberId&&account.member_id&&(
      <PlayerProfileModal
        sameRoom={isInRoom(profileMemberId)}
        memberId={profileMemberId}
        viewerId={account.member_id}
        hasActiveRoom={Boolean((room||watching)&&(room||watching)?.mode!=='singleplayer')}
        onClose={()=>setProfileMemberId(null)}
        onOpenProfile={openPlayerProfile}
        onSocialChanged={()=>void refreshSocial()}
        onWhisper={openWhisper}
        onInviteFriend={handleInviteFriendTrigger}
        onReport={setReportDraft}
        onNotify={(message,error)=>setToast({message,error})}
      />
    )}
    {inviteModal.open&&catalog&&(
      <InviteModal
        onOpenProfile={openPlayerProfile}
        room={room||watching}
        targetFriend={inviteModal.targetFriend||null}
        friends={social.friends}
        games={catalog.games}
        busy={busy}
        invitedIds={invitedIdsForRoom}
        onClose={()=>setInviteModal({open:false})}
        onInviteToRoom={sendInviteToRoom}
        onCreateAndInvite={createAndInviteFriend}
        onNotify={(message,error)=>setToast({message,error})}
      />
    )}
    {reportDraft&&(
      <ReportModal
        draft={reportDraft}
        alreadyBlocked={blockedIds.includes(reportDraft.targetMemberId)}
        onClose={()=>setReportDraft(null)}
        onSubmitted={({blocked})=>{
          setToast({message:blocked?'ส่งรายงานและบล็อกผู้เล่นเรียบร้อยแล้ว':'ส่งรายงานถึงทีมงานเรียบร้อยแล้ว'});
          if(blocked)void refreshSocial();
        }}
        onError={msg=>setToast({message:msg,error:true})}
      />
    )}
    {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}
  </div></FestivalContext.Provider>;
}
