import { scoreToGrade } from '@restaurant-grader/shared';

const GRADE_COLORS: Record<string, string> = {
  A: 'bg-grade-A text-white',
  B: 'bg-grade-B text-white',
  C: 'bg-grade-C text-white',
  D: 'bg-grade-D text-white',
  F: 'bg-grade-F text-white',
};

interface Props {
  overallScore?: number;
  shareSlug?: string;
  completedAt?: string;
}

export default function HeroGrade({ overallScore, shareSlug, completedAt }: Props) {
  const grade = overallScore !== undefined ? scoreToGrade(overallScore) : '?';
  const colorClass = GRADE_COLORS[grade] ?? 'bg-gray-500 text-white';

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <div className="flex items-center gap-6 flex-wrap">
        <div
          className={`${colorClass} w-24 h-24 rounded-2xl flex items-center justify-center text-5xl font-bold flex-shrink-0`}
        >
          {grade}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-3xl font-bold text-gray-900">
            {overallScore !== undefined ? `${overallScore}/100` : 'Analyzing…'}
          </div>
          <div className="text-gray-500 mt-1">Overall online presence score</div>
          {completedAt && (
            <div className="text-sm text-gray-400 mt-2">
              Analyzed {new Date(completedAt).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </div>
          )}
        </div>
        {shareSlug && (
          <div className="flex-shrink-0">
            <div className="text-xs text-gray-400 mb-1">Share this report</div>
            <div className="text-sm font-mono bg-gray-100 px-3 py-2 rounded text-gray-700 break-all">
              /r/{shareSlug}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
