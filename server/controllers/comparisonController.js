import axios from "axios";
import Product from "../models/Product.js";
import MarketComparison from "../models/MarketComparison.js";

export const compareProductOnline = async (req, res) => {
  try {
    const { productId } = req.params;

    // 1. Check 24-hour MongoDB cache first
    const cached = await MarketComparison.findOne({ productId });
    const isFresh =
      cached && Date.now() - new Date(cached.updatedAt).getTime() < 24 * 60 * 60 * 1000;
    if (isFresh) {
      return res.status(200).json({ success: true, cached: true, data: cached });
    }

    // 2. Fetch our store's product from DB
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    // 3. Fetch live online listings via SerpApi (Google Shopping India)
    const serpRes = await axios.get("https://serpapi.com/search.json", {
      params: {
        engine: "google_shopping",
        q: product.name,
        gl: "in",
        hl: "en",
        api_key: process.env.SERPAPI_KEY,
      },
    });

    const rawResults = serpRes.data.shopping_results || [];
    const onlineListings = rawResults.slice(0, 5).map((item) => ({
      source: item.source || "Online Store",
      title: item.title,
      price: item.extracted_price || 0,
      rating: item.rating || null,
      reviewsCount: item.reviews || 0,
    }));

    // 4. Prepare prompt for Gemini AI
    const prompt = `
You are an objective e-commerce product analyst. Compare our store's product with online market listings in India (INR).
Our Product:
- Name: ${product.name}
- Category: ${product.category || "General"}
- Price: ₹${product.price}
- Description: ${product.description || "N/A"}
- Our Store Rating: ${product.rating || "No ratings yet"}

Online Market Listings:
${JSON.stringify(onlineListings)}

Return ONLY valid JSON matching this exact structure:
{
  "marketAvgPrice": number,
  "priceDifferencePercent": number,
  "onlineSentiment": "Positive" | "Mixed" | "Negative",
  "valueScore": number,
  "ourStrengths": ["string", "string"],
  "marketGaps": ["string", "string"],
  "verdict": "2-3 sentence honest comparison explaining value for money and where our product stands out."
}
`;

    // 5a. Auto-detect an available Flash model that supports generateContent
    // 5a. Auto-detect a standard text Flash model (exclude tts, audio, image, live)
    const modelsRes = await axios.get(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`
    );
    const availableModel = modelsRes.data.models.find(
      (m) =>
        m.name.includes("flash") &&
        !m.name.includes("tts") &&
        !m.name.includes("audio") &&
        !m.name.includes("image") &&
        !m.name.includes("live") &&
        m.supportedGenerationMethods?.includes("generateContent")
    );

    if (!availableModel) {
      throw new Error("No supported Gemini Flash model found for this API key.");
    }

    // 5b. Call Gemini using the detected model name
    const geminiRes = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/${availableModel.name}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }
    );

    const rawText = geminiRes.data.candidates[0].content.parts[0].text;
    const cleanJson = rawText.replace(/```json|```/g, "").trim();
    const aiAnalysis = JSON.parse(cleanJson);

    // 6. Save/Update cache in MongoDB
    const saved = await MarketComparison.findOneAndUpdate(
      { productId },
      { productId, onlineListings, aiAnalysis, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    return res.status(200).json({ success: true, cached: false, data: saved });
  } catch (error) {
    console.error("Comparison Error:", error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      message: "Could not generate online comparison right now.",
    });
  }
};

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
You are an objective e-commerce shopping assistant. Compare these internal store products in India (INR):
${JSON.stringify(productSummary)}

Return ONLY valid JSON matching this exact structure:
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
}
`;

    // Auto-detect standard text Flash model
    const modelsRes = await axios.get(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`
    );
    const availableModel = modelsRes.data.models.find(
      (m) =>
        m.name.includes("flash") &&
        !m.name.includes("tts") &&
        !m.name.includes("audio") &&
        !m.name.includes("image") &&
        !m.name.includes("live") &&
        m.supportedGenerationMethods?.includes("generateContent")
    );

    if (!availableModel) {
      throw new Error("No supported Gemini Flash model found.");
    }

    const geminiRes = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/${availableModel.name}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }
    );

    const rawText = geminiRes.data.candidates[0].content.parts[0].text;
    const cleanJson = rawText.replace(/```json|```/g, "").trim();
    const aiComparison = JSON.parse(cleanJson);

    return res.status(200).json({ success: true, data: aiComparison });
  } catch (error) {
    console.error("Internal Compare Error:", error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      message: "AI comparison generate nahi ho paya.",
    });
  }
};