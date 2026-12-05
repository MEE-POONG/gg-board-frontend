import type { MatchRecord } from './types';

export const VARIANT_LABELS: Record<string, string> = {
  easy: 'ง่าย (4×3)',
  normal: 'ปกติ (4×4)',
  hard: 'ยาก (6×4)',
  '3x3': 'ง่าย (3×3)',
  '4x4': 'ปกติ (4×4)',
  '5x5': 'ยาก (5×5)',
};

export const STATUS: Record<string, string> = {
  playing: 'กำลังแข่งขัน',
  completed: 'จบแล้ว',
  abandoned: 'ออกก่อนจบ',
  interrupted: 'ถูกขัดจังหวะ',
};

export type ResultKind = 'win' | 'loss' | 'draw' | 'solo' | 'unfinished';
export const RESULT_LABEL: Record<ResultKind, string> = { win: 'ชนะ', loss: 'แพ้', draw: 'เสมอ', solo: 'ทำคะแนน', unfinished: 'ไม่จบ' };
export type HistoryTab = 'all' | ResultKind;

/** The viewer's result in a match (or, without a viewer, whether it finished). */
export function resultOf(match: MatchRecord, memberId?: string | null): ResultKind {
  if (match.status !== 'completed') return 'unfinished';
  const won = !!memberId && match.winnerIds.includes(memberId);
  if (match.record?.resultKind === 'score') return 'solo';
  if (match.record?.resultKind === 'defeat') return 'loss';
  if (match.mode === 'singleplayer') return won ? 'win' : 'solo';
  if (!match.winnerIds.length) return 'draw';
  return won ? 'win' : 'loss';
}

export function scoreUnitFor(match: MatchRecord) {
  return match.scoreUnit;
}
