import type { Game, Room } from './types';

export const gameClientChannel = 'gg-board/game-client/v1';
export const frameEvents = ['tank:frame', 'rt:frame', 'pool:aim'] as const;
export type FrameEvent = (typeof frameEvents)[number];
export type InputEvent = 'tank:input' | 'rt:input' | 'pool:aim';

export type PlayerPreferences = {
  sound?: {
    muted?: boolean;
    volume?: number;
    bgm?: number;
    sfx?: number;
  };
  skins?: {
    tetris?: string;
    tycoonDice?: string;
    gemburst?: string;
  };
};

export type GameClientState =
  | { kind: 'room'; room: Room; spectating: boolean; games: Game[]; memberId: string | null; busy: boolean; connected: boolean; launch: string }
  | { kind: 'create'; games: Game[]; fixedGameId?: string; busy: boolean }
  | {
      kind: 'standalone';
      gameId: string;
      game: Game;
      room: Room | null;
      spectating: boolean;
      rooms: Room[];
      memberId: string | null;
      memberName: string;
      balance?: number;
      preferences?: PlayerPreferences;
      theme?: 'light' | 'dark';
      busy: boolean;
      connected: boolean;
    };

export type ChatChannel = 'global' | 'room' | 'whisper';
export type ChatMessageItem = {
  id: string;
  channel?: ChatChannel;
  roomId?: string;
  memberId: string;
  name: string;
  toMemberId?: string;
  toName?: string;
  text: string;
  createdAt: string;
};
export type ChatOnlinePlayer = { id: string; name: string; inRoom?: boolean };
export type ChatSyncSnapshot = {
  connected: boolean;
  memberId: string | null;
  activeRoomId: string | null;
  activeRoomCode?: string | null;
  globalHidden: boolean;
  global: ChatMessageItem[];
  room: ChatMessageItem[];
  whisper: ChatMessageItem[];
  onlinePlayers: ChatOnlinePlayer[];
  unread: Record<ChatChannel, number>;
  latestToast?: ChatMessageItem | null;
};

export type HostMessage =
  | { type: 'state'; state: GameClientState }
  | { type: 'theme'; theme: 'light' | 'dark' }
  | { type: 'frame'; event: FrameEvent; payload: unknown }
  | { type: 'result'; id: number; ok: boolean; error?: string }
  | { type: 'request-back' }
  | { type: 'chat:sync'; chat: ChatSyncSnapshot }
  | { type: 'chat:send-result'; reqId: number; ok: boolean; error?: string; message?: ChatMessageItem };

export type GameMessage =
  | { type: 'ready' }
  | { type: 'resize'; height: number }
  | { type: 'action'; id: number; event: string; payload: object }
  | { type: 'input'; event: InputEvent; payload: unknown }
  | { type: 'preferences'; patch: PlayerPreferences }
  | { type: 'chat:send'; reqId: number; payload: { channel?: ChatChannel; text: string; toMemberId?: string; toName?: string } }
  | { type: 'chat:refresh-players' }
  | { type: 'chat:mark-read'; channel: ChatChannel }
  | { type: 'chat:toggle-global-hidden' }
  | { type: 'leave' }
  | { type: 'results'; gameId: string; variant?: string };
