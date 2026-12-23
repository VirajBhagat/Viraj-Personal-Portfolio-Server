import crypto from "node:crypto";
import connectDB from "../config/db.js";
import RateLimit from "../models/RateLimit.js";

let indexReady = null;

// Creates the index that deletes expired records, once per server start.
function ensureIndex() {
  indexReady ??= RateLimit.createIndexes().catch((err) => {
    console.error("Rate limit index:", err.message);
    indexReady = null;
  });
  return indexReady;
}

// Keeps the counts in MongoDB. Vercel can run several copies of the server and
// restart them at any time, so counts kept in memory would not be reliable.
export default class RateLimitStore {
  constructor(name) {
    this.prefix = name;
  }

  init(options) {
    this.windowMs = options.windowMs;
  }

  // Never store real visitor addresses.
  id(key) {
    const hash = crypto
      .createHmac("sha256", process.env.MONGO_URI)
      .update(key)
      .digest("hex");
    return `${this.prefix}:${hash}`;
  }

  async increment(key) {
    await connectDB();
    await ensureIndex();
    const active = { $gt: ["$expiresAt", "$$NOW"] };
    const count = () =>
      RateLimit.collection.findOneAndUpdate(
        { _id: this.id(key) },
        [
          {
            $set: {
              hits: { $cond: [active, { $add: ["$hits", 1] }, 1] },
              expiresAt: {
                $cond: [active, "$expiresAt", { $add: ["$$NOW", this.windowMs] }],
              },
            },
          },
        ],
        { upsert: true, returnDocument: "after" }
      );

    let record;
    try {
      record = await count();
    } catch (err) {
      if (err.code !== 11000) throw err;
      record = await count(); // two first questions arrived at the same moment
    }
    return { totalHits: record.hits, resetTime: record.expiresAt };
  }

  async decrement(key) {
    await connectDB();
    await RateLimit.collection.updateOne(
      { _id: this.id(key), hits: { $gt: 0 } },
      { $inc: { hits: -1 } }
    );
  }

  async resetKey(key) {
    await connectDB();
    await RateLimit.collection.deleteOne({ _id: this.id(key) });
  }
}
