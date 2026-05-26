import { ImageResponse } from '@vercel/og';
import { NextRequest } from 'next/server';
import { getScanBySlug } from '../../../lib/api';
import { scoreToGrade } from '@restaurant-grader/shared';

export const runtime = 'edge';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug');
  if (!slug) {
    return new Response('Missing slug', { status: 400 });
  }

  let title = 'Restaurant Report';
  let grade = '?';
  let score = '–';

  try {
    const scan = await getScanBySlug(slug);
    if (scan?.overallScore !== undefined) {
      grade = scoreToGrade(scan.overallScore);
      score = `${scan.overallScore}/100`;
    }
  } catch {
    // Use defaults on error
  }

  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: '100%',
          background: 'linear-gradient(135deg, #0c4a6e, #0369a1)',
          padding: '60px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '40px',
          }}
        >
          <div
            style={{
              width: '160px',
              height: '160px',
              borderRadius: '24px',
              background:
                grade === 'A'
                  ? '#16a34a'
                  : grade === 'B'
                  ? '#65a30d'
                  : grade === 'C'
                  ? '#ca8a04'
                  : grade === 'D'
                  ? '#ea580c'
                  : '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '96px',
              fontWeight: 'bold',
              color: 'white',
            }}
          >
            {grade}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: '28px', color: '#bae6fd', marginBottom: '8px' }}>
              Restaurant Grader Report
            </div>
            <div
              style={{
                fontSize: '64px',
                fontWeight: 'bold',
                color: 'white',
                lineHeight: 1.1,
              }}
            >
              {score}
            </div>
            <div style={{ fontSize: '24px', color: '#7dd3fc', marginTop: '12px' }}>
              restaurantgrader.com
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
