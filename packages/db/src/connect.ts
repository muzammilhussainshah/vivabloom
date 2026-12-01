import mongoose from "mongoose";

declare global {
  // eslint-disable-next-line no-var
  var _monocouponMongoose:
    | { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null }
    | undefined;
}

const cached = globalThis._monocouponMongoose ?? { conn: null, promise: null };
globalThis._monocouponMongoose = cached;

export async function connectToDatabase(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not set. Copy .env.example to .env.local (or .env) and add your MongoDB connection string."
    );
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    // Atlas M0 caps the cluster at 500 connections, and every Vercel function
    // instance gets its own pool. On 2026-12-01 a burst of instances (ISR
    // revalidation + builds) filled all 500: builds failed with "SSL alert
    // number 80" and live pages 500'd. A smaller pool plus an idle timeout
    // lets warm-but-quiet instances hand their sockets back instead of
    // holding them until the instance dies.
    cached.promise = mongoose.connect(uri, { bufferCommands: false, maxPoolSize: 5, maxIdleTimeMS: 30_000 }).catch((err) => {
      // Don't leave a rejected promise cached — a transient failure (e.g. a
      // DNS blip resolving the SRV record) would otherwise be replayed on
      // every request forever instead of retrying.
      cached.promise = null;
      throw err;
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
