import { GoogleGenAI, GenerateContentResponse } from "@google/genai";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

export const getGeminiAI = () => {
  let key = GEMINI_API_KEY;
  if (typeof key === 'string') {
    key = key.trim().replace(/^["']|["']$/g, '');
  }
  
  if (!key || key === "MY_GEMINI_API_KEY" || key === "" || key === "undefined" || key === "null") {
    throw new Error("Gemini API key is not configured. Please add it to your secrets in the Settings menu (Settings > Secrets).");
  }
  return new GoogleGenAI({ apiKey: key });
};

export const getRecommendations = async (favorites: any[], allRooms: any[]) => {
  try {
    const ai = getGeminiAI();
    const prompt = `User's favorite rooms:
${JSON.stringify(favorites)}

Available rooms:
${JSON.stringify(allRooms)}

Based on the user's favorite rooms, recommend the top 3 best matching room IDs from the available rooms. 
Return ONLY a JSON array of integers representing the room IDs. Example: [1, 4, 7]`;

    const response: GenerateContentResponse = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });

    const text = response.text;
    if (!text) return [];
    
    try {
      return JSON.parse(text);
    } catch (e) {
      console.error("Failed to parse AI recommendations", e);
      return [];
    }
  } catch (error) {
    console.error("Gemini Recommendation Error:", error);
    throw error;
  }
};

export const analyzeFraud = async (roomData: any) => {
  try {
    const ai = getGeminiAI();
    const prompt = `Analyze this room rental listing for potential fraud or scam.
Title: ${roomData.title}
Description: ${roomData.description}
Price: ${roomData.price}
Location: ${roomData.location}
Type: ${roomData.type}
Phone: ${roomData.phone}

Respond with JSON format: { "isFraud": boolean, "reason": "string explanation if fraud, else empty" }
Only return valid JSON.`;

    const response: GenerateContentResponse = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });

    const text = response.text;
    if (!text) return { isFraud: false, reason: "" };

    try {
      return JSON.parse(text);
    } catch (e) {
      console.error("Failed to parse AI fraud detection", e);
      return { isFraud: false, reason: "" };
    }
  } catch (error) {
    console.error("Gemini Fraud Detection Error:", error);
    throw error;
  }
};
