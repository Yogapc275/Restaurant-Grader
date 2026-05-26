import SearchForm from './components/SearchForm';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-brand-900 to-brand-700">
      <div className="max-w-3xl mx-auto px-4 py-16 sm:py-24">
        <div className="text-center mb-12">
          <h1 className="text-4xl sm:text-5xl font-bold text-white mb-4">
            Restaurant Grader
          </h1>
          <p className="text-xl text-brand-100">
            Free audit of your restaurant&apos;s online presence — Google profile, reviews,
            website, and ordering.
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <h2 className="text-2xl font-semibold text-gray-800 mb-6 text-center">
            Grade your restaurant for free
          </h2>
          <SearchForm />
        </div>

        <div className="mt-8 text-center text-brand-200 text-sm">
          Used by 1,000+ restaurant owners to improve their online presence.
          Results in under 60 seconds.
        </div>
      </div>
    </main>
  );
}
