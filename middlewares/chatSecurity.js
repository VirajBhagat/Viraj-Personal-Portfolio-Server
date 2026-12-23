import cors from "cors";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import RateLimitStore from "../services/rateLimitStore.js";

export const MAX_QUESTION_LENGTH = 500;

// Websites allowed to use the chatbot from a browser.
// To change them, set ALLOWED_ORIGINS="https://a.com,https://b.com" on the host.
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  "https://viraj-personal-portfolio-delta.vercel.app,http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""));

export const chatCors = cors({ origin: allowedOrigins, methods: ["POST"] });

// Only trust the visitor-IP header that the current host sets itself.
// X-Forwarded-For can be faked to get around the limits.
function clientIp(req) {
  const ip =
    (process.env.VERCEL && req.get("x-vercel-forwarded-for")) ||
    (process.env.RENDER && req.get("cf-connecting-ip")) ||
    req.socket.remoteAddress;
  return ipKeyGenerator(ip.split(",")[0].trim());
}

const limit = (name, windowMs, max) =>
  rateLimit({
    windowMs,
    limit: max,
    store: new RateLimitStore(name),
    keyGenerator: clientIp,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many questions. Please try again later." },
  });

// Per visitor: 10 questions a minute and 100 a day.
export const chatLimits = [
  limit("minute", 60 * 1000, 10),
  limit("day", 24 * 60 * 60 * 1000, 100),
];

export function validateQuestion(req, res, next) {
  const question = req.body?.question;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ error: "Question required" });
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return res.status(400).json({
      error: `Please keep the question under ${MAX_QUESTION_LENGTH} characters.`,
    });
  }
  req.body.question = question.trim();
  next();
}
