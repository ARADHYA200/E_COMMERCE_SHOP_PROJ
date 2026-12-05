import mongoose from "mongoose";

const marketComparisonSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true,
    unique: true,
  },
  onlineListings: [
    {
      source: String,
      title: String,
      price: Number,
      rating: Number,
      reviewsCount: Number,
    },
  ],
  aiAnalysis: {
    marketAvgPrice: Number,
    priceDifferencePercent: Number,
    onlineSentiment: String, // "Positive" | "Mixed" | "Negative"
    valueScore: Number,      // Out of 10
    ourStrengths: [String],
    marketGaps: [String],
    verdict: String,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.model("MarketComparison", marketComparisonSchema);