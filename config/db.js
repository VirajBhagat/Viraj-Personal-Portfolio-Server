import mongoose from "mongoose";

mongoose.set("bufferCommands", false);

let connecting = null;

// Call this inside every request that needs the database. On Vercel the server
// is paused between requests, so a connection started in the background may
// never finish. Requests that arrive together all wait for the same connection.
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return;

  connecting ??= mongoose
    .disconnect() // drop a dead connection, if there is one
    .then(() =>
      mongoose.connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 30000,
        maxPoolSize: 5, // keep it small: each server copy has its own pool
      })
    )
    .then(() => console.log("MongoDB connected"))
    .finally(() => {
      connecting = null; // after a failure, the next request tries again
    });

  await connecting;
};

export default connectDB;
