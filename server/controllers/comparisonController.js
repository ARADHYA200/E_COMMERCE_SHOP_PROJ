import axios from "axios";
import Product from "../models/Product.js";
import MarketComparison from "../models/MarketComparison.js";

// Reusable Groq AI helper (Fast, Free, No 503 spikes)
const callGroqJSON = async (prompt) => {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY missing");
  }
  const res = await axios.post(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: "You are an e-commerce analyst. Always reply with valid JSON only." },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      timeout: 15000,
    }
  );
  return JSON.parse(res.data.choices[0].message.content);
};

// Crash-proof local fallback if external AI API is ever unavailable
const buildFallbackOnlineAnalysis = (product, onlineListings) => {
  const validPrices = onlineListings.map((i) => i.price).filter((p) => p > 0);
  const marketAvgPrice = validPrices.length
    ? Math.round(validPrices.reduce((a, b) => a + b, 0) / validPrices.length)
    : product.price;

  const diffPercent = marketAvgPrice
    ? Math.round(((marketAvgPrice - product.price) / marketAvgPrice) * 100)
    : 0;

  const ratings = onlineListings.map((i) => i.rating).filter((r) => r != null);
  const avgOnlineRating = ratings.length
    ? ratings.reduce((a, b) => a + b, 0) / ratings.length
    : 4.2;

  const isCheaper = product.price <= marketAvgPrice;

  return {
    marketAvgPrice,
    priceDifferencePercent: diffPercent,
    onlineSentiment: avgOnlineRating >= 4.0 ? "Positive" : avgOnlineRating >= 3.0 ? "Mixed" : "Negative",
    valueScore: isCheaper ? 8.5 : 7.5,
    ourStrengths: [
      isCheaper
        ? `Priced competitively at ₹${product.price} compared to market average of ₹${marketAvgPrice}`
        : `Direct store warranty and verified stock availability (${product.stock} units)`,
      `Clean catalog specifications in the ${product.category || "General"} category`,
    ],
    marketGaps: [
      "Online marketplaces have a larger volume of historical customer reviews",
      "Prices across third-party sellers fluctuate frequently",
    ],
    verdict: isCheaper
      ? `At ₹${product.price}, ${product.name} offers strong value for money compared to the online market average of ₹${marketAvgPrice}. It is a reliable pick with transparent pricing and immediate availability.`
      : `${product.name} is priced at ₹${product.price} against an online average of ₹${marketAvgPrice}. It stands out for direct store support and verified inventory availability.`,
  };
};

// 1. ONLINE MARKET COMPARISON (SerpApi + Groq AI + Fallback)
export const compareProductOnline = async (req, res) => {
  try {
    const { productId } = req.params;

    const cached = await MarketComparison.findOne({ productId });
    const isFresh =
      cached && Date.now() - new Date(cached.updatedAt).getTime() < 24 * 60 * 60 * 1000;
    if (isFresh) {
      return res.status(200).json({ success: true, cached: true, data: cached });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    // Fetch live online listings via SerpApi
    let onlineListings = [];
    try {
      const serpRes = await axios.get("https://serpapi.com/search.json", {
        params: {
          engine: "google_shopping",
          q: product.name,
          gl: "in",
          hl: "en",
          api_key: process.env.SERPAPI_KEY,
        },
        timeout: 10000,
      });
      const rawResults = serpRes.data.shopping_results || [];
      onlineListings = rawResults.slice(0, 5).map((item) => ({
        source: item.source || "Online Store",
        title: item.title,
        price: item.extracted_price || 0,
        rating: item.rating || null,
        reviewsCount: item.reviews || 0,
      }));
    } catch (serpErr) {
      console.warn("SerpApi warning:", serpErr.message);
    }

    const prompt = `
Compare our store's product with online market listings in India (INR).
Our Product:
- Name: ${product.name}
- Category: ${product.category || "General"}
- Price: ₹${product.price}
- Description: ${product.description || "N/A"}
- Our Store Rating: ${product.rating || "No ratings yet"}

Online Market Listings:
${JSON.stringify(onlineListings)}

Return ONLY valid JSON:
{
  "marketAvgPrice": number,
  "priceDifferencePercent": number,
  "onlineSentiment": "Positive" | "Mixed" | "Negative",
  "valueScore": number,
  "ourStrengths": ["string", "string"],
  "marketGaps": ["string", "string"],
  "verdict": "2-3 sentence honest comparison explaining value for money and where our product stands out."
}`;

    let aiAnalysis;
    try {
      aiAnalysis = await callGroqJSON(prompt);
    } catch (aiErr) {
      console.warn("AI API fallback triggered:", aiErr.message);
      aiAnalysis = buildFallbackOnlineAnalysis(product, onlineListings);
    }

    const saved = await MarketComparison.findOneAndUpdate(
      { productId },
      { productId, onlineListings, aiAnalysis, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    return res.status(200).json({ success: true, cached: false, data: saved });
  } catch (error) {
    console.error("Comparison Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Could not generate online comparison right now.",
    });
  }
};

// 2. INTERNAL PRODUCTS COMPARISON (Groq AI + Fallback)
export const compareInternalProducts = async (req, res) => {
  try {
    const { productIds } = req.body;
    if (!productIds || productIds.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Please select at least 2 products to compare.",
      });
    }

    const products = await Product.find({ _id: { $in: productIds } });
    if (products.length < 2) {
      return res.status(404).json({
        success: false,
        message: "Selected products not found.",
      });
    }

    const productSummary = products.map((p) => ({
      name: p.name,
      category: p.category || "General",
      price: p.price,
      rating: p.rating || 0,
      stock: p.stock,
      description: p.description || "N/A",
    }));

    const prompt = `
Compare these internal store products in India (INR):
${JSON.stringify(productSummary)}

Return ONLY valid JSON:
{
  "bestOverall": "Exact product name",
  "bestValue": "Exact product name",
  "summary": "2-3 sentence clear comparison explaining key differences and which user should buy which product.",
  "breakdown": [
    {
      "productName": "Exact product name",
      "bestFor": "Short 4-6 word use case",
      "pros": ["string", "string"],
      "cons": ["string"]
    }
  ]
}`;

    let aiComparison;
    try {
      aiComparison = await callGroqJSON(prompt);
    } catch (aiErr) {
      console.warn("Internal AI fallback triggered:", aiErr.message);
      const cheapest = [...products].sort((a, b) => a.price - b.price)[0];
      const topRated = [...products].sort((a, b) => (b.rating || 0) - (a.rating || 0))[0];
      aiComparison = {
        bestOverall: topRated.name,
        bestValue: cheapest.name,
        summary: `${cheapest.name} (₹${cheapest.price}) is the most budget-friendly choice, while ${topRated.name} leads on overall product specs and rating.`,
        breakdown: products.map((p) => ({
          productName: p.name,
          bestFor: p._id.equals(cheapest._id) ? "Budget-conscious buyers" : "Feature-focused buyers",
          pros: [`Priced at ₹${p.price}`, `${p.stock} units in stock`],
          cons: [p.rating ? `Rated ${p.rating}/5` : "Limited customer reviews so far"],
        })),
      };
    }

    return res.status(200).json({ success: true, data: aiComparison });
  } catch (error) {
    console.error("Internal Compare Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "AI comparison generate nahi ho paya.",
    });
  }
};