type RecordedMove = {
  direction?: 'up' | 'down' | 'left' | 'right';
  gained?: number;
  san?: string;
  from?: string;
  to?: string;
  index?: number;
};

// The frontend relays the full game state as received. These are the fields used by the club.
export type GameState = {
  serverNow?: number;
  paused?: boolean;
  turnDeadline?: number | null;
  startCountdownUntil?: number | null;
  previewStartAt?: number | null;
  previewUntil?: number | null;
  runtime?: string;
  resultKind?: string;
  variant?: string;
  notation?: string;
  fen?: string;
  moves?: RecordedMove[];
};
