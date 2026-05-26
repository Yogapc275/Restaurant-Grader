import { ScoreWeights } from '@restaurant-grader/shared';

export const SCORE_WEIGHTS_V1: ScoreWeights = {
  version: 'v1.0',
  gbp: 0.4,
  reviews: 0.3,
  seo: 0.2,
  ordering: 0.1,
};

export const GBP_SCORE_DEDUCTIONS: Record<string, number> = {
  GBP_NO_PHOTOS: 25,
  GBP_FEW_PHOTOS: 10,
  GBP_NO_HOURS: 25,
  GBP_NO_WEBSITE: 20,
  GBP_NO_PHONE: 10,
  GBP_NO_DESCRIPTION: 5,
  GBP_ATTRIBUTES_INCOMPLETE: 5,
};

export function computeGbpScore(findingCodes: string[]): number {
  const deduction = findingCodes.reduce(
    (acc, code) => acc + (GBP_SCORE_DEDUCTIONS[code] ?? 0),
    0,
  );
  return Math.max(0, 100 - deduction);
}

export function computeOverallScore(
  scores: Partial<Record<keyof Omit<ScoreWeights, 'version'>, number>>,
  weights: ScoreWeights = SCORE_WEIGHTS_V1,
): number {
  let totalWeight = 0;
  let weightedSum = 0;

  const keys: Array<keyof Omit<ScoreWeights, 'version'>> = [
    'gbp',
    'reviews',
    'seo',
    'ordering',
  ];

  for (const key of keys) {
    const score = scores[key];
    if (score !== undefined && score !== null) {
      const weight = weights[key];
      weightedSum += score * weight;
      totalWeight += weight;
    }
  }

  if (totalWeight === 0) return 0;
  return Math.round(weightedSum / totalWeight);
}
