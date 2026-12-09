import type { GameState } from './types';
import type { OrderDrawState, Room } from '../types';

/**
 * Rebase all server-originated epoch deadlines onto the browser's local clock
 * using the server's `serverNow` timestamp included in the same payload.
 *
 * This completely eliminates clock-skew bugs where a client PC whose clock is
 * ahead/behind the server PC sees "0 วิ" or "1 วิ" on a fresh 20-second turn.
 * Because `serverNow` is updated to `receivedAt`, rebasing is idempotent.
 */
export function rebaseStateClock<T extends GameState>(state: T, receivedAt = Date.now()): T {
  if (!state || typeof state.serverNow !== 'number' || !Number.isFinite(state.serverNow)) {
    return state;
  }
  const shift = receivedAt - state.serverNow;
  if (shift === 0) return state;

  const next: GameState = {
    ...state,
    serverNow: receivedAt,
  };
  if (typeof state.turnDeadline === 'number' && Number.isFinite(state.turnDeadline)) {
    next.turnDeadline = Math.round(state.turnDeadline + shift);
  }
  if (typeof state.startCountdownUntil === 'number' && Number.isFinite(state.startCountdownUntil)) {
    next.startCountdownUntil = Math.round(state.startCountdownUntil + shift);
  }
  if (typeof state.previewStartAt === 'number' && Number.isFinite(state.previewStartAt)) {
    next.previewStartAt = Math.round(state.previewStartAt + shift);
  }
  if (typeof state.previewUntil === 'number' && Number.isFinite(state.previewUntil)) {
    next.previewUntil = Math.round(state.previewUntil + shift);
  }
  return next as T;
}

export function rebaseOrderDrawClock(draw: OrderDrawState | null | undefined, fallbackServerNow?: number, receivedAt = Date.now()): OrderDrawState | null | undefined {
  if (!draw) return draw;
  const refNow = typeof draw.serverNow === 'number' ? draw.serverNow : fallbackServerNow;
  if (typeof refNow !== 'number' || !Number.isFinite(refNow)) return draw;
  const shift = receivedAt - refNow;
  if (shift === 0) return draw;

  return {
    ...draw,
    serverNow: receivedAt,
    deadline: Math.round(draw.deadline + shift),
    revealUntil: typeof draw.revealUntil === 'number' ? Math.round(draw.revealUntil + shift) : draw.revealUntil,
  };
}

export function rebaseRoomClock(room: Room, receivedAt = Date.now()): Room {
  if (!room) return room;
  const nextState = room.state ? rebaseStateClock(room.state, receivedAt) : room.state;
  const nextDraw = rebaseOrderDrawClock(room.orderDraw, room.serverNow, receivedAt);
  let nextResumeUntil = room.resumeUntil;
  if (typeof room.resumeUntil === 'number' && Number.isFinite(room.resumeUntil) && typeof room.serverNow === 'number' && Number.isFinite(room.serverNow)) {
    const shift = receivedAt - room.serverNow;
    if (shift !== 0) nextResumeUntil = Math.round(room.resumeUntil + shift);
  }
  if (nextState === room.state && nextDraw === room.orderDraw && nextResumeUntil === room.resumeUntil) return room;
  return {
    ...room,
    serverNow: receivedAt,
    state: nextState,
    orderDraw: nextDraw,
    resumeUntil: nextResumeUntil,
  };
}
