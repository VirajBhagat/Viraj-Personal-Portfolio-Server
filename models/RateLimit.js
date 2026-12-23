import mongoose from "mongoose";

const RateLimitSchema = new mongoose.Schema(
  {
    _id: String, // limit name + scrambled visitor address
    hits: Number,
    // MongoDB deletes each record by itself once it has expired.
    expiresAt: { type: Date, expires: 0 },
  },
  { collection: "chat_rate_limits", versionKey: false }
);

export default mongoose.model("RateLimit", RateLimitSchema);
