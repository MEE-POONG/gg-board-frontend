import type { Game, Room } from './types';
import type { QuickEmojiPreset } from './quickEmojis';
import type { DeviceContext } from './device';

export type { DeviceContext, DeviceFormFactor, InputMode, ViewportOrientation } from './device';

export const gameClientChannel = 'gg-board/game-client/v1';
export const frameEvents = ['tank:frame', 'rt:frame', 'pool:aim', 'chat:message'] as const;
export type FrameEvent = (typeof frameEvents)[number];
export type InputEvent = 'tank:input' | 'rt:input' | 'pool:aim';

export type ChatSenderRole = 'player' | 'spectator';

export type ChatMessagePayload = {
  id: string;
  channel: 'global' | 'room' | 'whisper';
  memberId: string;
  name: string;
  text: string;
  createdAt: string;
  roomId?: string;
  toMemberId?: string;
  toName?: string;
  senderRole?: ChatSenderRole;
  quickEmoji?: QuickEmojiPreset;
};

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
  chat?: {
    quickEmojiMuted?: boolean;
  };
  spectators?: {
    allowSpectators?: boolean;
  };
  presenceStatus?: 'online' | 'dnd' | 'offline';
};

export type GameClientState =
  | { kind: 'room'; room: Room; spectating: boolean; games: Game[]; memberId: string | null; busy: boolean; connected: boolean; launch: string; canInvite?: boolean }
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
      canInvite?: boolean;
    };

export type HostMessage =
  | { type: 'state'; state: GameClientState }
  | { type: 'theme'; festival?: string | null; theme: 'light' | 'dark'; siteTheme?: string; siteThemeVersion?: string }
  | { type: 'frame'; event: FrameEvent; payload: unknown }
  | { type: 'result'; id: number; ok: boolean; error?: string }
  | { type: 'cosmetic-overlay'; open: boolean }
  | { type: 'request-back' }
  | { type: 'fullscreen'; active: boolean }
  | { type: 'master-volume'; volume: number | 'toggle' }
  | { type: 'viewport'; width: number; height: number; fixedStage?: boolean; responsiveStage?: boolean; device?: DeviceContext };

export type GameMessage =
  | { type: 'ready' }
  | { type: 'sound-state'; muted: boolean; volume: number }
  | { type: 'resize'; height: number }
  | { type: 'action'; id: number; event: string; payload: object }
  | { type: 'input'; event: InputEvent; payload: unknown }
  | { type: 'preferences'; patch: PlayerPreferences }
  | { type: 'fullscreen'; active: boolean }
  | { type: 'leave' }
  | { type: 'results'; gameId: string; variant?: string }
  | { type: 'open-profile'; memberId: string }
  | { type: 'invite'; mode?: 'play' | 'spectate' };
