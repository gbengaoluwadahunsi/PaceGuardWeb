import { describe, expect, it } from 'vitest';
import { DEFAULT_COMMITMENTS } from '../web/src/core/data/constitution';
import {
  commitmentsSchema,
  constitutionDraftSchema,
} from '../web/src/core/lib/validation';

describe('Constitution runtime validation', () => {
  it('accepts the default commitments', () => {
    expect(commitmentsSchema.safeParse(DEFAULT_COMMITMENTS).success).toBe(true);
  });

  it('rejects a non-positive maximum stake', () => {
    const result = commitmentsSchema.safeParse({
      ...DEFAULT_COMMITMENTS,
      maxStake: 0,
    });
    expect(result.success).toBe(false);
  });

  it('rejects a non-integer trade frequency', () => {
    const result = commitmentsSchema.safeParse({
      ...DEFAULT_COMMITMENTS,
      maxTradesPerHour: 10.5,
    });
    expect(result.success).toBe(false);
  });

  it('requires a non-empty Constitution name', () => {
    const result = constitutionDraftSchema.safeParse({
      name: '   ',
      intent: '',
      commitments: DEFAULT_COMMITMENTS,
    });
    expect(result.success).toBe(false);
  });

  it('accepts a valid draft and trims text fields', () => {
    const result = constitutionDraftSchema.safeParse({
      name: '  My Trading Constitution  ',
      intent: '  Trade deliberately.  ',
      commitments: DEFAULT_COMMITMENTS,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe('My Trading Constitution');
      expect(result.data.intent).toBe('Trade deliberately.');
    }
  });
});
