import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const embeddingModel = genAI.getGenerativeModel({
  model: "gemini-embedding-2"
});

export const chatModel = genAI.getGenerativeModel({
  model: "gemini-3.5-flash-lite"
});

// Must match "numDimensions" of the MongoDB Atlas vector index.
export const EMBEDDING_DIMENSIONS = 768;

async function embed(text) {
  const result = await embeddingModel.embedContent({
    content: { role: "user", parts: [{ text }] },
    outputDimensionality: EMBEDDING_DIMENSIONS
  });
  return result.embedding.values;
}

// gemini-embedding-2 takes the task as a text prefix, not as taskType.
export const embedQuery = (text) => embed(`task: search result | query: ${text}`);
export const embedDocument = (text) => embed(`title: none | text: ${text}`);
