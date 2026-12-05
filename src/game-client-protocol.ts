import type { Game, Room } from './types';

export const gameClientChannel = 'gg-board/game-client/v1';
export const frameEvents = ['tank:frame', 'rt:frame', 'pool:aim'] as const;
export type FrameEvent = (typeof frameEvents)[number];
export type InputEvent = 'tank:input' | 'rt:input' | 'pool:aim';

export type GameClientState =
  | { kind: 'room'; room: Room; spectating: boolean; games: Game[]; memberId: string | null; busy: boolean; connected: boolean; launch: string }
  | { kind: 'create'; games: Game[]; fixedGameId?: string; busy: boolean };

export type HostMessage =
  | { type: 'state'; state: GameClientState }
  | { type: 'frame'; event: FrameEvent; payload: unknown }
  | { type: 'result'; id: number; ok: boolean };

export type GameMessage =
  | { type: 'ready' }
  | { type: 'resize'; height: number }
  | { type: 'action'; id: number; event: string; payload: object }
  | { type: 'input'; event: InputEvent; payload: unknown }
  | { type: 'leave' }
  | { type: 'results'; gameId: string; variant?: string };
