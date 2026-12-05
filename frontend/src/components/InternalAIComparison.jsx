import { useState, useEffect } from "react";
import API from "../services/api";

export default function InternalAIComparison({ products }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  // Agar user products change kare toh purana AI result reset ho jaye
  useEffect(() => {
    setResult(null);
    setError("");
  }, [products]);

  const handleAICompare = async () => {
    setLoading(true);
    setError("");
    try {
      const productIds = products.map((p) => p._id);
      const res = await API.post("/compare/internal", { productIds });
      setResult(res.data.data);
    } catch {
      setError("AI comparison load nahi ho paya. Dobara try karein.");
    } finally {
      setLoading(false);
    }
  };

  if (!products || products.length < 2) return null;

  return (
    <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            AI Smart Product Comparison
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Get an instant AI verdict comparing features, pricing, and value across your selected products.
          </p>
        </div>

        <button
          onClick={handleAICompare}
          disabled={loading}
          className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold text-sm transition shadow-sm whitespace-nowrap"
        >
          {loading ? "Analyzing with AI..." : "Generate AI Comparison"}
        </button>
      </div>

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      {result && !loading && (
        <div className="mt-6 space-y-5">
          {/* Winner Badges */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
              <p className="text-xs font-bold uppercase text-indigo-600 dark:text-indigo-400">
                Best Overall Pick
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">
                {result.bestOverall}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
              <p className="text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400">
                Best Value for Money
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">
                {result.bestValue}
              </p>
            </div>
          </div>

          {/* AI Summary */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
              AI Verdict
            </p>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {result.summary}
            </p>
          </div>

          {/* Product-by-Product Breakdown */}
          <div className="grid sm:grid-cols-2 gap-4">
            {result.breakdown?.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40"
              >
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                  {item.productName}
                </h4>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mt-0.5 mb-3">
                  Best for: {item.bestFor}
                </p>

                <p className="text-xs font-bold text-emerald-600 uppercase mb-1">Pros</p>
                <ul className="text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 space-y-1 mb-3">
                  {item.pros?.map((pro, i) => (
                    <li key={i}>{pro}</li>
                  ))}
                </ul>

                <p className="text-xs font-bold text-amber-600 uppercase mb-1">Cons</p>
                <ul className="text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 space-y-1">
                  {item.cons?.map((con, i) => (
                    <li key={i}>{con}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}