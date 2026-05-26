'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { getScan, getScanStreamUrl } from '../../../../lib/api';
import type { ScanProgressEvent, AnalyzerName } from '@restaurant-grader/shared';

interface AnalyzerState {
  status: 'pending' | 'running' | 'completed' | 'failed';
  score?: number;
}

const ANALYZER_LABELS: Record<AnalyzerName, string> = {
  gbp: 'Google Business Profile',
  reviews: 'Reviews & Ratings',
  competitors: 'Competitor Analysis',
  website: 'Website Audit',
  seo: 'SEO & Search Rankings',
  ordering: 'Online Ordering',
};

const MVP_ANALYZERS: AnalyzerName[] = ['gbp'];

export default function LivePage() {
  const params = useParams();
  const router = useRouter();
  const scanId = params.id as string;

  const [analyzers, setAnalyzers] = useState<Record<string, AnalyzerState>>(() => {
    const init: Record<string, AnalyzerState> = {};
    for (const a of MVP_ANALYZERS) init[a] = { status: 'pending' };
    return init;
  });
  const [overallScore, setOverallScore] = useState<number | null>(null);
  const [reportReady, setReportReady] = useState(false);
  const [scanFailed, setScanFailed] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    let redirectTimeout: ReturnType<typeof setTimeout>;

    async function checkAndStream() {
      try {
        const scan = await getScan(scanId);
        if (scan.status === 'completed' || scan.status === 'partial') {
          router.push(`/r/${scan.shareSlug}`);
          return;
        }
        if (scan.status === 'failed') {
          setScanFailed(true);
          return;
        }

        if (scan.analyzerRuns) {
          for (const run of scan.analyzerRuns) {
            setAnalyzers((prev) => ({
              ...prev,
              [run.analyzer]: {
                status: run.status === 'timeout' ? 'failed' : run.status,
              },
            }));
          }
        }
      } catch {
        // Ignore fetch error, proceed to SSE
      }

      const es = new EventSource(getScanStreamUrl(scanId));
      esRef.current = es;

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as ScanProgressEvent;

          if (data.type === 'analyzer_started' && data.analyzer) {
            setAnalyzers((prev) => ({
              ...prev,
              [data.analyzer!]: { status: 'running' },
            }));
          }

          if (data.type === 'analyzer_completed' && data.analyzer) {
            setAnalyzers((prev) => ({
              ...prev,
              [data.analyzer!]: {
                status: 'completed',
                score: (data.data?.score as number) ?? undefined,
              },
            }));
          }

          if (data.type === 'analyzer_failed' && data.analyzer) {
            setAnalyzers((prev) => ({
              ...prev,
              [data.analyzer!]: { status: 'failed' },
            }));
          }

          if (data.type === 'scan_completed') {
            const score = data.data?.overallScore as number | undefined;
            if (score !== undefined) setOverallScore(score);
            setReportReady(true);
            es.close();

            redirectTimeout = setTimeout(() => {
              const slug = data.data?.slug as string;
              if (slug) router.push(`/r/${slug}`);
            }, 1500);
          }

          if (data.type === 'scan_failed') {
            setScanFailed(true);
            es.close();
          }
        } catch {
          // Ignore parse errors
        }
      };

      es.onerror = () => {
        es.close();
      };
    }

    checkAndStream().catch(console.error);

    return () => {
      esRef.current?.close();
      clearTimeout(redirectTimeout);
    };
  }, [scanId, router]);

  if (scanFailed) {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-600 text-5xl mb-4">✕</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Analysis failed</h1>
          <p className="text-gray-600 mb-6">We couldn&apos;t complete the analysis. Please try again.</p>
          <button
            onClick={() => router.push('/')}
            className="bg-brand-600 hover:bg-brand-700 text-white font-semibold py-2 px-6 rounded-lg"
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2 text-center">
            {reportReady ? '🎉 Report ready!' : 'Analyzing your restaurant…'}
          </h1>
          <p className="text-gray-500 text-center mb-8 text-sm">
            {reportReady
              ? `Overall score: ${overallScore}/100 — redirecting to your report…`
              : 'This usually takes 15–30 seconds.'}
          </p>

          <div className="space-y-3">
            {MVP_ANALYZERS.map((analyzer) => {
              const state = analyzers[analyzer] ?? { status: 'pending' };
              return (
                <div
                  key={analyzer}
                  className="flex items-center gap-4 p-4 rounded-lg border border-gray-100 bg-gray-50"
                >
                  <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center">
                    {state.status === 'pending' && (
                      <div className="w-4 h-4 rounded-full bg-gray-200" />
                    )}
                    {state.status === 'running' && (
                      <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    )}
                    {state.status === 'completed' && (
                      <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center text-white text-xs font-bold">
                        ✓
                      </div>
                    )}
                    {state.status === 'failed' && (
                      <div className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center text-white text-xs font-bold">
                        ✕
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-gray-800">{ANALYZER_LABELS[analyzer]}</div>
                    {state.status === 'running' && (
                      <div className="text-xs text-brand-600">Analyzing…</div>
                    )}
                    {state.status === 'completed' && state.score !== undefined && (
                      <div className="text-xs text-green-600">Score: {state.score}/100</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
