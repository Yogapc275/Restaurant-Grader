export type ScanStatus = 'pending' | 'running' | 'completed' | 'failed' | 'partial';

export type AnalyzerName = 'gbp' | 'reviews' | 'competitors' | 'website' | 'seo' | 'ordering';

export type AnalyzerStatus = 'pending' | 'running' | 'completed' | 'failed' | 'timeout';

export interface PlaceCandidate {
  placeId: string;
  displayName: string;
  formattedAddress: string;
  rating?: number;
  userRatingCount?: number;
  photoName?: string;
}

export interface AnalyzerRunDto {
  id: string;
  analyzer: AnalyzerName;
  status: AnalyzerStatus;
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
  costUsdCents?: number;
}

export interface ScanFindingDto {
  id?: string;
  severity: 'critical' | 'warning' | 'info';
  category: 'gbp' | 'reviews' | 'seo' | 'ordering';
  code: string;
  title: string;
  recommendation: string;
  estimatedImpactUsdMonthly?: number;
}

export interface ScanDto {
  id: string;
  placeId: string;
  status: ScanStatus;
  scoreVersion: string;
  overallScore?: number;
  gbpScore?: number;
  reviewsScore?: number;
  seoScore?: number;
  orderingScore?: number;
  shareSlug?: string;
  startedAt?: string;
  completedAt?: string;
  narrativeMd?: string;
  createdAt: string;
  analyzerRuns?: AnalyzerRunDto[];
  findings?: ScanFindingDto[];
}

export type ScanProgressEventType =
  | 'analyzer_started'
  | 'analyzer_completed'
  | 'analyzer_failed'
  | 'scan_completed'
  | 'scan_failed';

export interface ScanProgressEvent {
  type: ScanProgressEventType;
  analyzer?: AnalyzerName;
  scanId: string;
  timestamp: string;
  data?: Record<string, unknown>;
}
