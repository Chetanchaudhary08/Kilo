import mongoose from 'mongoose';
import { env } from './env';

const MAX_ATTEMPTS = 8;
const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

mongoose.set('strictQuery', true);

export async function connectDB(): Promise<typeof mongoose> {
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      const conn = await mongoose.connect(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10_000,
        maxPoolSize: 10,
        autoIndex: true,
      });
      // eslint-disable-next-line no-console
      console.log(`[db] connected to ${conn.connection.name} (attempt ${attempt})`);
      return conn;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (attempt >= MAX_ATTEMPTS) {
        // eslint-disable-next-line no-console
        console.error(`[db] giving up after ${attempt} attempts: ${message}`);
        throw err;
      }
      const delay = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1)) + Math.floor(Math.random() * 500);
      // eslint-disable-next-line no-console
      console.warn(`[db] connection attempt ${attempt} failed (${message}); retrying in ${delay} ms`);
      await sleep(delay);
    }
  }
}

export async function pingDB(): Promise<boolean> {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return false;
    await mongoose.connection.db.admin().command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
