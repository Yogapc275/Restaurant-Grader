const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 };
const SEVERITY_BADGE: Record<string, string> = {
  critical: 'bg-red-100 text-red-700',
  warning: 'bg-yellow-100 text-yellow-700',
  info: 'bg-blue-100 text-blue-700',
};

interface Finding {
  severity: string;
  category: string;
  code: string;
  title: string;
  recommendation: string;
}

interface Props {
  score?: number;
  findings: Finding[];
}

export default function GbpScoreCard({ score, findings }: Props) {
  const sorted = [...findings].sort(
    (a, b) =>
      (SEVERITY_ORDER[a.severity as keyof typeof SEVERITY_ORDER] ?? 3) -
      (SEVERITY_ORDER[b.severity as keyof typeof SEVERITY_ORDER] ?? 3),
  );

  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Google Business Profile</h2>
          <div className="text-sm text-gray-500 mt-0.5">
            {criticalCount > 0 && `${criticalCount} critical issue${criticalCount !== 1 ? 's' : ''}`}
            {criticalCount > 0 && warningCount > 0 && ' · '}
            {warningCount > 0 && `${warningCount} warning${warningCount !== 1 ? 's' : ''}`}
            {criticalCount === 0 && warningCount === 0 && 'No critical issues'}
          </div>
        </div>
        {score !== undefined && (
          <div className="text-right">
            <div className="text-3xl font-bold text-gray-900">{score}</div>
            <div className="text-sm text-gray-500">/100</div>
          </div>
        )}
      </div>

      {score !== undefined && (
        <div className="mb-6">
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                score >= 80
                  ? 'bg-green-500'
                  : score >= 60
                  ? 'bg-yellow-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${score}%` }}
            />
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="text-center text-gray-500 py-8">
          No issues found — your Google Business Profile is well optimized!
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((finding) => (
            <div
              key={finding.code}
              className="border border-gray-100 rounded-xl p-4"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`${SEVERITY_BADGE[finding.severity] ?? 'bg-gray-100 text-gray-600'} text-xs font-semibold px-2 py-1 rounded-full flex-shrink-0 mt-0.5`}
                >
                  {finding.severity}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-gray-900">{finding.title}</div>
                  <div className="text-sm text-gray-600 mt-1">{finding.recommendation}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
