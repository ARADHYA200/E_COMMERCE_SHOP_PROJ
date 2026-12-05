import { useState } from "react";
import API from "../services/api";

export default function OnlineComparisonModal({ productId, ourPrice }) {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const handleCompare = async () => {
    setIsOpen(true);
    if (data) return; // Already loaded

    setLoading(true);
    setError("");
    try {
      const res = await API.get(`/compare/${productId}`);
      setData(res.data.data);
    } catch {
      setError("Online comparison load nahi ho paya. Thodi der baad try karein.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={handleCompare}
        className="flex-1 h-12 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-base transition shadow-sm flex items-center justify-center whitespace-nowrap"
      >
        Compare Online (AI Verdict)
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-xl border border-slate-200 dark:border-slate-700">
            <div className="flex justify-between items-center border-b pb-3 mb-4 dark:border-slate-700">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                AI Market Comparison & Value Analyzer
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-white text-xl font-bold"
              >
                ×
              </button>
            </div>

            {loading && (
              <div className="py-10 text-center text-slate-600 dark:text-slate-300">
                Online prices & reviews analyze ho rahe hain...
              </div>
            )}

            {error && (
              <div className="p-4 rounded-lg bg-red-50 text-red-600 text-sm">
                {error}
              </div>
            )}

            {data && !loading && (
              <div className="space-y-4">
                {/* Top KPIs */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-slate-800">
                    <p className="text-xs text-slate-500">Our Price</p>
                    <p className="text-lg font-bold text-blue-700 dark:text-blue-400">
                      ₹{ourPrice}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <p className="text-xs text-slate-500">Market Avg</p>
                    <p className="text-lg font-bold text-slate-800 dark:text-white">
                      ₹{Math.round(data.aiAnalysis.marketAvgPrice)}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-emerald-50 dark:bg-slate-800">
                    <p className="text-xs text-slate-500">AI Value Score</p>
                    <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {data.aiAnalysis.valueScore} / 10
                    </p>
                  </div>
                </div>

                {/* AI Verdict */}
                <div className="p-4 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-300">
                      AI Verdict
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                      Online Sentiment: {data.aiAnalysis.onlineSentiment}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {data.aiAnalysis.verdict}
                  </p>
                </div>

                {/* Strengths vs Market Gaps */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border dark:border-slate-700">
                    <h4 className="text-xs font-bold uppercase text-emerald-600 mb-2">
                      Why Our Product Stands Out
                    </h4>
                    <ul className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300 list-disc pl-4">
                      {data.aiAnalysis.ourStrengths?.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3 rounded-lg border dark:border-slate-700">
                    <h4 className="text-xs font-bold uppercase text-amber-600 mb-2">
                      Online Market Observations
                    </h4>
                    <ul className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300 list-disc pl-4">
                      {data.aiAnalysis.marketGaps?.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Online Sources Table */}
                {data.onlineListings?.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">
                      Fetched Online Listings
                    </h4>
                    <div className="border rounded-lg overflow-hidden dark:border-slate-700">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          <tr>
                            <th className="p-2">Store</th>
                            <th className="p-2">Price</th>
                            <th className="p-2">Rating</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y dark:divide-slate-700">
                          {data.onlineListings.map((item, idx) => (
                            <tr key={idx}>
                              <td className="p-2 font-medium">{item.source}</td>
                              <td className="p-2">₹{item.price || "N/A"}</td>
                              <td className="p-2">
                                {item.rating ? `${item.rating} ★ (${item.reviewsCount})` : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}