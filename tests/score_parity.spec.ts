import { describe, expect, it } from '@jest/globals';
import { calculateFinalScore } from '../src/scoring/scoring';

// Expected values come from the legacy (v1) engine
describe('Score parity with the legacy engine', () => {
  const elements = { a: 2, aImgAltNo: 1, linkAName: 2 } as any;

  it('weighs "decr" rules by the digits of dis and "true" rules by their positions', () => {
    const results: any = { a_03: '', a_10: '' };

    expect(calculateFinalScore(results, elements)).toBe('5.6');
    expect(results).toEqual({ a_03: '3@9.00', a_10: '10@18.00' });
  });
});
