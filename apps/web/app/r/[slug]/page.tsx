import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getScanBySlug } from '../../../lib/api';
import { scoreToGrade } from '@restaurant-grader/shared';
import HeroGrade from '../../components/report/HeroGrade';
import GbpScoreCard from '../../components/report/GbpScoreCard';
import NarrativeSection from '../../components/report/NarrativeSection';
import DemoCta from '../../components/report/DemoCta';

interface Props {
  params: { slug: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const scan = await getScanBySlug(params.slug);
  if (!scan) return {};

  const displayName = extractRestaurantName(scan);
  const grade = scan.overallScore !== undefined ? scoreToGrade(scan.overallScore) : '?';

  return {
    title: `${displayName} — Grade ${grade} | Restaurant Grader`,
    description: scan.narrativeMd?.split('\n').find((l) => l && !l.startsWith('#'))?.slice(0, 160),
    openGraph: {
      title: `${displayName} scores Grade ${grade} on Restaurant Grader`,
      images: [{ url: `/api/og?slug=${params.slug}`, width: 1200, height: 630 }],
    },
  };
}

function extractRestaurantName(scan: Awaited<ReturnType<typeof getScanBySlug>>): string {
  if (!scan) return 'Restaurant';
  return 'Your Restaurant';
}

export default async function ReportPage({ params }: Props) {
  const scan = await getScanBySlug(params.slug);

  if (!scan) notFound();

  if (scan.status === 'pending' || scan.status === 'running') {
    redirect(`/scans/${scan.id}/live`);
  }

  const gbpFindings = (scan.findings ?? []).filter((f) => f.category === 'gbp');

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 space-y-6">
        <HeroGrade
          overallScore={scan.overallScore}
          shareSlug={scan.shareSlug}
          completedAt={scan.completedAt}
        />

        {scan.narrativeMd && <NarrativeSection markdown={scan.narrativeMd} />}

        <GbpScoreCard
          score={scan.gbpScore}
          findings={gbpFindings}
        />

        <DemoCta />

        <div className="text-center text-gray-400 text-xs pb-8">
          Scan ID: {scan.id} · Score version: {scan.scoreVersion} ·{' '}
          {scan.completedAt ? new Date(scan.completedAt).toLocaleDateString() : ''}
        </div>
      </div>
    </main>
  );
}
