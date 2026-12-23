import mongoose from "mongoose";
import connectDB from "./config/db.js";
import express from "express";
import dotenv from "dotenv";

// import openaiIngestRoute from "./routes/openai/ingest.js";
// import openaiChatRoute from "./routes/openai/chat.js";

import geminiChatRoute from "./routes/gemini/chat.js";
import { chatCors, chatLimits, validateQuestion } from "./middlewares/chatSecurity.js";

dotenv.config();

const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  next();
});

// Open AI
// app.use("/api/openai/ingest", openaiIngestRoute);
// app.use("/api/openai/chat", openaiChatRoute);

// Gemini AI
app.use(
  "/api/gemini/chat",
  chatCors,
  express.json({ limit: "10kb" }),
  validateQuestion,
  chatLimits,
  geminiChatRoute
);

// Never send internal error details to visitors.
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({
    error: status === 500 ? "Something went wrong." : "Invalid request.",
  });
});

app.get("/", async (req, res) => {
  await connectDB().catch((err) => console.error(err.message));

  const mongoStates = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };

  res.json({
    server: "live",
    mongoDB: mongoStates[mongoose.connection.readyState] || "unknown",
    time: new Date().toISOString(),
  });
});

console.log("Server set!");
app.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});
