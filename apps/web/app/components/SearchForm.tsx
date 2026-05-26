'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { resolvePlaces, createScan } from '../../lib/api';
import type { PlaceCandidate } from '@restaurant-grader/shared';

export default function SearchForm() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [candidates, setCandidates] = useState<PlaceCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || !city.trim()) return;

    setLoading(true);
    setError(null);
    setCandidates(null);

    try {
      const results = await resolvePlaces(query.trim(), city.trim());
      if (results.length === 0) {
        setError('No restaurants found. Try a different name or city.');
      } else {
        setCandidates(results);
      }
    } catch (err) {
      setError((err as Error).message ?? 'Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSelect(candidate: PlaceCandidate) {
    setCreating(true);
    setError(null);

    try {
      const { scanId } = await createScan(candidate.placeId);
      router.push(`/scans/${scanId}/live`);
    } catch (err) {
      setError((err as Error).message ?? 'Failed to start scan. Please try again.');
      setCreating(false);
    }
  }

  return (
    <div>
      <form onSubmit={handleSearch} className="space-y-4">
        <div>
          <label htmlFor="query" className="block text-sm font-medium text-gray-700 mb-1">
            Restaurant name
          </label>
          <input
            id="query"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Sushi Addicts"
            className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-gray-900"
            required
            disabled={loading || creating}
          />
        </div>

        <div>
          <label htmlFor="city" className="block text-sm font-medium text-gray-700 mb-1">
            City
          </label>
          <input
            id="city"
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g. Coimbatore"
            className="w-full px-4 py-3 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent text-gray-900"
            required
            disabled={loading || creating}
          />
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading || creating || !query.trim() || !city.trim()}
          className="w-full bg-brand-600 hover:bg-brand-700 disabled:bg-gray-300 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
        >
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>

      {candidates && (
        <div className="mt-6">
          <p className="text-sm text-gray-600 mb-3">
            Select your restaurant from the results:
          </p>
          <div className="space-y-2">
            {candidates.map((c) => (
              <button
                key={c.placeId}
                onClick={() => handleSelect(c)}
                disabled={creating}
                className="w-full text-left px-4 py-4 bg-gray-50 hover:bg-brand-50 border border-gray-200 hover:border-brand-300 rounded-lg transition-colors disabled:opacity-50"
              >
                <div className="font-medium text-gray-900">{c.displayName}</div>
                <div className="text-sm text-gray-500 mt-0.5">{c.formattedAddress}</div>
                {c.rating && (
                  <div className="text-sm text-yellow-600 mt-0.5">
                    ★ {c.rating} ({c.userRatingCount?.toLocaleString()} reviews)
                  </div>
                )}
              </button>
            ))}
          </div>
          {creating && (
            <p className="text-sm text-brand-600 text-center mt-4">Starting analysis…</p>
          )}
        </div>
      )}
    </div>
  );
}
