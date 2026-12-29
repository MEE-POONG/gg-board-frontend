import type { GameState } from './games/types';
export type Game = {id:string;coinWagerAvailable?:boolean;leaderboardVariants?:{id:string;label:string}[];name:string;buildName?:string;canTest?:boolean;coverUrl?:string;embedUrl?:string|null;playCount?:number;description:string;engine:string;minPlayers:number;maxPlayers:number;active:boolean;entryUrl:string;color:string;genre:string;category:string;mode:'singleplayer'|'multiplayer';runtime:string;dimensions:('2D'|'3D')[];releaseStatus:'available'|'planned'|'review';license:string;sourceUrl:string;licenseUrl:string};
export type GamePlan = {id:string;name:string;category:string;genre:string;mode:'singleplayer'|'multiplayer';priority:number;status:'research'|'queued'|'next'|'building'|'done';sourceUrl:string;license:string;notes:string};
export type MatchRecord = {id:string;game_id:string;game_name:string;mode:string;status:string;participants:{id:string;name:string;botLevel?:string;avatarUrl?:string|null}[];winnerIds:string[];started:string;finished:string|null;reason:string;record:Partial<GameState> & {practice?:boolean};scoreUnit?:string;scores:{member_id:string;score:number;won:number;game_score?:number|null}[]};
export type Leaderboard = {rankedPlayers?:number;gameId:string;gameName:string;mode:string;metric:string;variant?:string;variants?:{id:string;label:string}[];scoreUnit?:string|null;scoreRule?:string|null;rows:{memberId:string;name:string;avatarUrl?:string|null;played:number;wins:number;draws:number;losses:number;bestScore:number;totalPoints:number;bestGameScore:number|null;rank:number;value:number}[]};
export type GameStat = {gameId:string;gameName:string;mode:string;played:number;wins:number;draws:number;losses:number;bestScore:number;totalPoints:number;bestGameScore:number|null;scoreUnit:string|null;rank:number|null;rankedPlayers:number;lastPlayed:string|null};
export type Member = {id:string;name:string;email:string;avatarUrl?:string|null;status:'active'|'suspended';balance:number;played:number;wins:number;created:string};
export type Asset = {id:string;name:string;type:string;description:string;fileUrl:string;color:string};
export type Achievement = {id:string;name:string;description:string;metric:string;target:number;coins:number;assetId:string;active:boolean;unlocked?:boolean};
export type Mission = {id:string;name:string;description:string;cadence:'daily'|'weekly';metric:'played'|'wins'|'distinct_games'|'multiplayer'|'active_minutes'|'best_score'|'total_score'|'active_days';target:number;coins:number;active:boolean;gameIds?:string[];gameNames?:string[];soloGameIds?:string[];period?:string;progress?:number;claimed?:boolean;canReroll?:boolean};
export type Reward = {id:string;name:string;description:string;assetId:string;cost:number;stock:number;active:boolean;color:string};
export type Ledger = {id:string;member_id:string;member_name:string;amount:number;reason:string;created:string;idempotency_key?:string};
export type Topup = {id:string;member_id:string;member_name:string;amount:number;reference:string;status:string;created:string};
export type Audit = {ip?:string;method?:string;path?:string;status?:number;id:string;actor:string;action:string;detail:string;created:string};
export type Inventory = {id:string;member_id:string;asset_id:string;source:string;created:string;asset?:Asset};
export type OrderDrawCard = {picked:boolean;isDealer?:boolean;memberId?:string;name?:string;rank?:number;auto?:boolean};
export type OrderDrawState = {phase:'picking'|'revealing';dealerMode?:boolean;cardCount:number;deadline:number;durationMs:number;revealUntil:number|null;serverNow?:number;cards:OrderDrawCard[]};
export type PresenceStatus = 'online'|'dnd'|'offline';
export type RoomRuleOption = {value:string|number|boolean;label:string;unavailable?:string|null};
export type RoomRuleField = {
  key:string;
  type:'boolean'|'select';
  label:string;
  description?:string;
  value:string|number|boolean;
  reason?:string|null;
  note?:string|null;
  options:RoomRuleOption[];
};
export type RoomRuleMeta = {
  fields:RoomRuleField[];
  activeTags:string[];
  startReason:string|null;
  coinWagerAvailable:boolean;
  coinWagerError:string|null;
};
export type Room = {
  hubMode?:boolean;botAvailable?:boolean;
  ruleMeta?:RoomRuleMeta|null;
  cosmetics?: Record<string,string>[];
  coinWager?:{minimum:number;amounts:Record<string,number>;version:number;error?:string};allowFriendJoin?:boolean;allowSpectators?:boolean;paused?:boolean;resumeUntil?:number|null;spectatorCount?:number;hostInSpectators?:boolean;selfSpectating?:boolean;spectators?:{id:string;name:string;online?:boolean;joinedAt?:number}[];entryFee:number;id:string;code:string;name:string;createdAt:string;serverNow?:number;gameId:string;gameName:string;minPlayers:number;maxPlayers:number;mode:'singleplayer'|'multiplayer';runtime:string;requireReady?:boolean;hasPassword?:boolean;boardConfig?:unknown;turnSeconds?:number|null;rules?:Record<string,string|number|boolean>;orderDraw?:OrderDrawState|null;hostId:string;status:string;players:{id:string;name:string;botLevel?:string;avatarUrl?:string|null;online:boolean;joinedAt?:number;volleyDragon?:number}[];ready:string[];matchId:string|null;matchPlayerIds?:string[];matchPlayerNames?:string[];board:(string|null)[];turn:number;winner:string|null;winnerIds:string[];state:GameState|null};
export type SlideshowLinkType = 'game'|'page'|'url'|'none';
export type SlideshowPageTarget = 'missions'|'shop'|'wallet'|'bag'|'results'|'history'|'profile';
export type SlideshowItem = {
  id:string;
  imageType:'game'|'upload';
  gameId?:string;
  imageUrl?:string;
  title:string;
  badge?:string;
  subtitle?:string;
  linkType:SlideshowLinkType;
  linkGameId?:string;
  linkPage?:SlideshowPageTarget;
  linkUrl?:string;
};
export type SlideshowConfig = {enabled:boolean;autoPlaySec:number;items:SlideshowItem[]};
export type State = {games:Game[];members:Member[];assets:Asset[];missions:Mission[];achievements:Achievement[];rewards:Reward[];ledger:Ledger[];topups:Topup[];audit:Audit[];inventory:Inventory[];rooms:Room[];coinHistory:{day:string;balance:number}[];settings:{siteName:string;supportEmail:string};slideshow?:SlideshowConfig;integration:{status:string;credentialsConfigured:boolean;message:string};sampleData:boolean;gamePlans:GamePlan[];matches:MatchRecord[];categories:Record<string,string>;genres:Record<string,string>};
export type Role = 'player'|'staff'|'dev'|'admin'|'superadmin';
export type Account = {id:string;email:string;name?:string;avatarUrl?:string|null;role:Role;member_id:string|null;isAdmin?:boolean;isDemo?:boolean};
export type ManagedAccount = Account & {name?:string;verified:boolean;owner:boolean;pending:boolean};
export type EconomySettings = {entryFee:number;adReward:number;adCooldownMs?:number;referralReward:number;adsReady:boolean};
export type TestWalletTx = {id:string;game_id:string|null;game_name:string;session_id:string|null;actor:string;kind:'seed'|'topup'|'reset'|'debit'|'credit'|'settle'|'entry';amount:number;balance_after:number;reason:string;idempotency_key:string|null;created:string};
export type TestWalletGameSummary = {gameId:string;gameName:string;txCount:number;debits:number;credits:number;net:number};
export type AdminTestWallet = {id:string;balance:number;defaultBalance:number;updated:string;stats:{txCount:number;totalDebits:number;totalCredits:number;totalEntries:number;netFlow:number};byGame:TestWalletGameSummary[];ledger:TestWalletTx[]};
export type MemberEconomy = EconomySettings & {coinEnabled?:boolean;adAvailableAt?:number|null;referralCode:string;referralsRewarded:number;topups:Pick<Topup,'id'|'amount'|'reference'|'status'|'created'>[]};
export type Section = 'overview'|'games'|'results'|'members'|'wallet'|'topups'|'achievements'|'missions'|'rewards'|'settings'|'audit'|'accounts'|'economy';
export type SocialUser = {
  id:string;name:string;avatarUrl?:string|null;played:number;wins:number;
  online:boolean;presenceStatus?:PresenceStatus;inGame:boolean;roomId:string|null;roomCode:string|null;roomStatus:string|null;
  gameId:string|null;gameName:string|null;canSpectate:boolean;
};
export type FriendItem = SocialUser & {followMode?: "play"|"spectate"|null;hasPassword?: boolean;friendshipId:string;since:string};
export type FriendRequestItem = SocialUser & {requestId:string;createdAt:string};
export type BlockedUserItem = {id:string;name:string;avatarUrl?:string|null;blockedAt:string};
export type SocialState = {
  friends:FriendItem[];
  incomingRequests:FriendRequestItem[];
  outgoingRequests:FriendRequestItem[];
  blocked:BlockedUserItem[];
  blockedIds:string[];
};
export type PlayerSearchResult = SocialUser & {
  relationship:'friend'|'pending_out'|'pending_in'|'none';
  requestId:string|null;
  blockedByMe:boolean;
  blockedMe:boolean;
};
export type PublicPlayerProfile = {
  member:{id:string;name:string;avatarUrl?:string|null;created:string;played:number;wins:number;winRate:number};
  presence:{online:boolean;presenceStatus?:PresenceStatus;inGame:boolean;roomId:string|null;roomCode:string|null;roomStatus:string|null;gameId:string|null;gameName:string|null;canSpectate:boolean};
  relationship:'self'|'friend'|'pending_out'|'pending_in'|'none';
  requestId:string|null;
  blockedByMe:boolean;
  blockedMe:boolean;
};
export type GameInvite = {
  id:string;roomId:string;roomCode:string;roomName:string;gameId:string;gameName:string;
  fromMemberId:string;fromName:string;fromAvatarUrl?:string|null;toMemberId:string;
  fromChat?:boolean;
  mode:'play'|'spectate';createdAt:number;expiresAt:number;
};
export type FeedbackStatus = 'open'|'in_progress'|'resolved'|'closed';
export type PlayerFeedbackItem = {
  id:string;
  memberId:string|null;
  authorName:string;
  title:string;
  message:string;
  status:FeedbackStatus;
  adminReply:string;
  repliedBy:string;
  repliedAt:string|null;
  created:string;
  updated:string;
};
export type PlayerNotification = {
  id:string;
  memberId:string;
  kind:'system'|'feedback'|'topup'|'referral'|string;
  title:string;
  body:string;
  meta:Record<string,unknown>;
  readAt:string|null;
  createdAt:string;
};
export type ReportCategory = 'harassment'|'spam'|'hate_speech'|'inappropriate_name'|'cheating'|'other';
export type ReportDraft = {
  targetMemberId:string;
  targetName:string;
  targetType:'player'|'message';
  messageId?:string;
  channel?:'global'|'room'|'whisper';
  roomId?:string;
  messageText?:string;
  messageCreatedAt?:string;
};
export type PublicHighlights = {
  stats: {
    totalGames: number;
    totalMembers: number;
    totalMatches: number;
    onlinePlayers: number;
    activeRooms: number;
    playingRooms: number;
  };
  topPlayers: Array<{ rank: number; name: string; wins: number; matches: number }>;
  popularGames: Array<{ id: string; name: string; playCount: number; activeRooms: number }>;
};
export type MaintenanceState = {
  enabled: boolean;
  message: string;
  enabledAt: string | null;
};
