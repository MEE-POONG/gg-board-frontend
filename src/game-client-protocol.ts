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

export type HostMessage =
  | { type: 'state'; state: GameClientState }
  | { type: 'theme'; theme: 'light' | 'dark'; siteTheme?: string; siteThemeVersion?: string }
  | { type: 'frame'; event: FrameEvent; payload: unknown }
  | { type: 'result'; id: number; ok: boolean; error?: string }
  | { type: 'request-back' }
  | { type: 'fullscreen'; active: boolean };

export type GameMessage =
  | { type: 'ready' }
  | { type: 'resize'; height: number }
  | { type: 'action'; id: number; event: string; payload: object }
  | { type: 'input'; event: InputEvent; payload: unknown }
  | { type: 'preferences'; patch: PlayerPreferences }
  | { type: 'fullscreen'; active: boolean }
  | { type: 'leave' }
  | { type: 'results'; gameId: string; variant?: string };
