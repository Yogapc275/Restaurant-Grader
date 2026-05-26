export default function DemoCta() {
  return (
    <div className="bg-brand-900 rounded-2xl p-8 text-center">
      <h2 className="text-2xl font-bold text-white mb-3">
        Ready to fix these issues?
      </h2>
      <p className="text-brand-100 mb-6 max-w-lg mx-auto">
        Our team helps restaurants improve their online presence — more visibility, more
        customers, more revenue. Book a free 30-minute strategy call.
      </p>
      <a
        href="mailto:hello@restaurantgrader.com?subject=I want to improve my restaurant's online presence"
        className="inline-block bg-white hover:bg-brand-50 text-brand-900 font-semibold py-3 px-8 rounded-xl transition-colors"
      >
        Book a free strategy call
      </a>
    </div>
  );
}
