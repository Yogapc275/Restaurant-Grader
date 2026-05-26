import { computeOverallScore, SCORE_WEIGHTS_V1 } from '../modules/scoring/scoring.weights';
import { scoreToGrade } from '@restaurant-grader/shared';

describe('computeOverallScore', () => {
  it('returns gbp score when only gbp present (normalized)', () => {
    expect(computeOverallScore({ gbp: 80 })).toBe(80);
  });

  it('returns 0 when no scores provided', () => {
    expect(computeOverallScore({})).toBe(0);
  });

  it('computes weighted average with all scores', () => {
    const result = computeOverallScore(
      { gbp: 100, reviews: 80, seo: 60, ordering: 40 },
      SCORE_WEIGHTS_V1,
    );
    // 100*0.4 + 80*0.3 + 60*0.2 + 40*0.1 = 40+24+12+4 = 80
    expect(result).toBe(80);
  });

  it('normalizes partial scores correctly', () => {
    const result = computeOverallScore({ gbp: 50, reviews: 100 });
    // 50*0.4 + 100*0.3 = 20+30 = 50 / (0.4+0.3) = 50/0.7 ≈ 71
    expect(result).toBe(71);
  });
});

describe('scoreToGrade', () => {
  it('returns A for 90-100', () => {
    expect(scoreToGrade(100)).toBe('A');
    expect(scoreToGrade(90)).toBe('A');
  });

  it('returns B for 80-89', () => {
    expect(scoreToGrade(89)).toBe('B');
    expect(scoreToGrade(80)).toBe('B');
  });

  it('returns C for 70-79', () => {
    expect(scoreToGrade(79)).toBe('C');
    expect(scoreToGrade(70)).toBe('C');
  });

  it('returns D for 60-69', () => {
    expect(scoreToGrade(69)).toBe('D');
    expect(scoreToGrade(60)).toBe('D');
  });

  it('returns F for below 60', () => {
    expect(scoreToGrade(59)).toBe('F');
    expect(scoreToGrade(0)).toBe('F');
  });
});
