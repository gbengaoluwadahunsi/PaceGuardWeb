import { describe, expect, it } from 'vitest';
import {
  applyBounds,
  checkBounds,
  COMMITMENT_BOUNDS,
  COMMITMENT_FIELDS,
  renderCommitments,
  type ProposedCommitments,
} from './commitmentParser.js';

const none = Object.fromEntries(COMMITMENT_FIELDS.map((f) => [f, null])) as ProposedCommitments;

describe('commitment parser bounds (deterministic post-check)', () => {
  it('holds exactly at each upper limit and trips one step past it', () => {
    for (const field of COMMITMENT_FIELDS) {
      const { max, int } = COMMITMENT_BOUNDS[field];
      expect(checkBounds(field, max)).toBeNull();
      expect(checkBounds(field, max + (int ? 1 : 0.01))).not.toBeNull();
    }
  });

  it('holds exactly at each lower limit and trips one step below it', () => {
    expect(checkBounds('stakeRatio', 1)).toBeNull();
    expect(checkBounds('stakeRatio', 0.99)).not.toBeNull();
    expect(checkBounds('minReentrySeconds', 0)).toBeNull();
    expect(checkBounds('minReentrySeconds', -1)).not.toBeNull();
    expect(checkBounds('lossStreak', 1)).toBeNull();
    expect(checkBounds('lossStreak', 0)).not.toBeNull();
    expect(checkBounds('maxStake', 0.01)).toBeNull();
    expect(checkBounds('maxStake', 0)).not.toBeNull();
  });

  it('rejects fractions for whole-number commitments', () => {
    expect(checkBounds('maxTradesPerHour', 10.5)).not.toBeNull();
    expect(checkBounds('maxStake', 10.5)).toBeNull();
  });

  it('withholds out-of-range values instead of clamping them', () => {
    const { proposal, rejected } = applyBounds({ ...none, maxStake: 5, maxTradesPerHour: 5000 });
    expect(proposal.maxStake).toBe(5);
    expect(proposal.maxTradesPerHour).toBeNull();
    expect(rejected).toEqual([{ field: 'maxTradesPerHour', value: 5000, reason: 'must be at most 1000' }]);
  });

  it('renders only stated commitments, in a fixed order', () => {
    expect(renderCommitments(none)).toBe('');
    expect(renderCommitments({ ...none, lossStreak: 3, maxStake: 2 })).toBe(
      'My largest stake on any trade is 2. I pause after 3 losing trades in a row.'
    );
  });
});

