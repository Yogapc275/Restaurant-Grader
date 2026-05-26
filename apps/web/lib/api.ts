import type { PlaceCandidate, ScanDto } from '@restaurant-grader/shared';

function getApiBaseUrl(isServer: boolean): string {
  if (isServer) {
    return process.env.API_BASE_URL ?? 'http://localhost:3000';
  }
  return process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000';
}

export async function resolvePlaces(
  query: string,
  city: string,
): Promise<PlaceCandidate[]> {
  const res = await fetch(`${getApiBaseUrl(false)}/api/grader/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, city }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Unknown error' }));
    throw new Error((err as { message: string }).message ?? 'Failed to resolve places');
  }

  return res.json();
}

export async function createScan(
  placeId: string,
  email?: string,
): Promise<{ scanId: string }> {
  const res = await fetch(`${getApiBaseUrl(false)}/api/grader/scans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ placeId, email }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Unknown error' }));
    throw new Error((err as { message: string }).message ?? 'Failed to create scan');
  }

  return res.json();
}

export async function getScan(id: string): Promise<ScanDto> {
  const res = await fetch(`${getApiBaseUrl(true)}/api/grader/scans/${id}`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    if (res.status === 404) return null as unknown as ScanDto;
    throw new Error(`Failed to fetch scan: ${res.status}`);
  }

  return res.json();
}

export async function getScanBySlug(slug: string): Promise<ScanDto | null> {
  const res = await fetch(`${getApiBaseUrl(true)}/api/grader/scans/by-slug/${slug}`, {
    cache: 'no-store',
  });

  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to fetch scan: ${res.status}`);
  return res.json();
}

export function getScanStreamUrl(scanId: string): string {
  return `${getApiBaseUrl(false)}/api/grader/scans/${scanId}/stream`;
}
