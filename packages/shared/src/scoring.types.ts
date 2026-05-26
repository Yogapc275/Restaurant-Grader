export interface ScoreWeights {
  version: string;
  gbp: number;
  reviews: number;
  seo: number;
  ordering: number;
}

export interface ScoredScan {
  overallScore: number;
  gbpScore?: number;
  reviewsScore?: number;
  seoScore?: number;
  orderingScore?: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  scoreVersion: string;
}

export function scoreToGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}
