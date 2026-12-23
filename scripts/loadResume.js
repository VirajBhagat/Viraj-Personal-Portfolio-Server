// Replaces the chatbot's saved resume with data/resume.txt.
//   npm run load-resume              check only, writes nothing
//   npm run load-resume -- --apply   back up old chunks, then replace them
// Run it again after editing resume.txt or changing the embedding model.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import ResumeChunk from "../models/ResumeChunk.js";
import { embedDocument, EMBEDDING_DIMENSIONS } from "../services/gemini.js";

const INDEX_NAME = "vector_index"; // same name as in services/vectorSearch.js
const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data");
const apply = process.argv.includes("--apply");

// Returns true if the index exists, false if missing, null if it can't be read.
async function checkIndex() {
  let index;
  try {
    index = (await ResumeChunk.collection.listSearchIndexes().toArray())
      .find((i) => i.name === INDEX_NAME);
  } catch (err) {
    console.warn("Could not read the search indexes:", err.message);
    return null;
  }
  if (!index) return false;

  const field = index.latestDefinition?.fields?.find((f) => f.path === "embedding");
  if (field?.numDimensions !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Index "${INDEX_NAME}" has ${field?.numDimensions} dimensions, expected ${EMBEDDING_DIMENSIONS}. Nothing was changed.`
    );
  }
  return true;
}

async function main() {
  // One chunk per block of text; blocks are separated by a blank line.
  const chunks = fs.readFileSync(path.join(DATA_DIR, "resume.txt"), "utf8")
    .split(/\r?\n\s*\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (!chunks.length) throw new Error("data/resume.txt is empty.");

  const docs = [];
  for (const content of chunks) {
    docs.push({ content, embedding: await embedDocument(content) });
  }
  console.log(`Embedded ${docs.length} chunks (${EMBEDDING_DIMENSIONS} dimensions).`);

  await connectDB().catch((err) => {
    throw new Error(`Could not connect to MongoDB: ${err.message}. Nothing was changed.`);
  });

  const hasIndex = await checkIndex();
  const old = await ResumeChunk.find().lean();
  console.log(`Database "${mongoose.connection.name}" has ${old.length} old chunks.`);

  if (!apply) {
    console.log("Check only. Add --apply to replace them.");
    return;
  }

  if (old.length) {
    const file = path.join(DATA_DIR, `backup-${Date.now()}.json`);
    fs.writeFileSync(file, JSON.stringify(old));
    console.log("Old chunks saved to", file);
  }

  // Insert first, so a failure here never leaves the chatbot without data.
  await ResumeChunk.insertMany(docs);
  await ResumeChunk.deleteMany({ _id: { $in: old.map((d) => d._id) } });
  console.log(`Saved ${docs.length} new chunks, removed ${old.length} old ones.`);

  if (hasIndex === false) {
    await ResumeChunk.collection.createSearchIndex({
      name: INDEX_NAME,
      type: "vectorSearch",
      definition: {
        fields: [{
          type: "vector",
          path: "embedding",
          numDimensions: EMBEDDING_DIMENSIONS,
          similarity: "cosine"
        }]
      }
    });
    console.log(`Created "${INDEX_NAME}". Atlas needs a minute or two to build it.`);
  }
}

main()
  .catch((err) => {
    console.error("Failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
