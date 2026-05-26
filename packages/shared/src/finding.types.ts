export type FindingSeverity = 'critical' | 'warning' | 'info';

export type FindingCategory = 'gbp' | 'reviews' | 'seo' | 'ordering';

export interface FindingDto {
  id?: string;
  severity: FindingSeverity;
  category: FindingCategory;
  code: string;
  title: string;
  recommendation: string;
  estimatedImpactUsdMonthly?: number;
}
