import {
  ENEMIES_PER_STAGE,
  ENEMY_SCORE,
  PLAYER_LIVES,
  type Campaign,
  type Carry,
} from '../core/campaign';
import { STAGES } from '../maps/campaign';

export const PROGRESS_KEY = 'pocket-battlefield.campaign.v1';
export type Checkpoint = Carry & { stage: number };
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const maxFieldScore = ENEMIES_PER_STAGE * Math.max(...ENEMY_SCORE);
function validScore(value: unknown, fields: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= fields * maxFieldScore
  );
}

/** A checkpoint always describes a fresh field. Never serialize the mutable simulation. */
export class CampaignProgress {
  best = 0;
  checkpoint?: Checkpoint;
  sessionOnly = false;
  constructor(private storage: () => Store = () => localStorage) {
    try {
      const raw = JSON.parse(storage().getItem(PROGRESS_KEY) ?? 'null');
      if (validScore(raw?.best, STAGES.length)) this.best = raw.best;
      const cp = raw?.checkpoint;
      if (
        cp &&
        Number.isInteger(cp.stage) &&
        cp.stage > 0 &&
        cp.stage < STAGES.length &&
        Number.isInteger(cp.lives) &&
        cp.lives >= 1 &&
        cp.lives <= PLAYER_LIVES &&
        validScore(cp.score, cp.stage)
      ) {
        this.checkpoint = { stage: cp.stage, lives: cp.lives, score: cp.score };
        this.best = Math.max(this.best, cp.score);
      }
    } catch (error) {
      // Malformed saves can be replaced on the next score or clear.
      this.sessionOnly = !(error instanceof SyntaxError);
    }
  }
  restart() {
    if (!this.checkpoint) return;
    this.checkpoint = undefined;
    this.save();
  }
  record(campaign: Pick<Campaign, 'practice' | 'score' | 'lives' | 'stage' | 'status'>) {
    const { practice, score, lives, stage, status } = campaign;
    if (practice || (status === 'playing' && score <= this.best)) return;
    this.best = Math.max(this.best, score);
    if (status !== 'playing') {
      this.checkpoint =
        status === 'cleared' && stage + 1 < STAGES.length
          ? { stage: stage + 1, lives, score }
          : undefined;
    }
    this.save();
  }
  private save() {
    try {
      this.storage().setItem(
        PROGRESS_KEY,
        JSON.stringify({ best: this.best, checkpoint: this.checkpoint }),
      );
      this.sessionOnly = false;
    } catch {
      this.sessionOnly = true;
    }
  }
}
