import mongoose from "mongoose";
import { AsyncLocalStorage } from "node:async_hooks";

// PER-REQUEST CONNECTIONS (switch: DB_PER_REQUEST=1 in wrangler.jsonc, set by cf-worker.js around every request).
// A Cloudflare Worker may not use a socket that another request opened ("Cannot perform I/O on behalf of a different request"), and
// the shared connection below gets closed under a request that is still reading. When the switch is on, each request opens its own
// connection the first time it needs the database, and cf-worker.js closes it a few seconds after the answer has been sent.
// The same AsyncLocalStorage object is shared through globalThis because cf-worker.js and the site are bundled separately.
export const als = globalThis.__pdALS || (globalThis.__pdALS = new AsyncLocalStorage());
const perRequest = () => process.env.DB_PER_REQUEST === "1" && !!als.getStore();

// One connection is reused for a short while. On Cloudflare Workers a connection kept for long goes stale
// (Atlas closes idle sockets) and then every query waits forever ("Worker threw exception", error 1101),
// so a connection older than MAX_AGE_MS, or one that is not open, is replaced by a fresh one.
const MAX_AGE_MS = 20000;
const cached = global._mongoose || (global._mongoose = { conn: null, at: 0, refresh: null });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function requestDB() {
  const st = als.getStore();
  if (st.conn && st.conn.readyState === 1) return st.conn;
  // only this request ever waits on this promise, so sharing it between its own parallel queries is safe
  st.connecting ??= (async () => {
    const t0 = Date.now();
    try {
      const c = await mongoose.createConnection(process.env.MONGODB_URI, {
        maxPoolSize: 4, minPoolSize: 0, autoIndex: false, autoCreate: false, dbName: process.env.MONGODB_DB || "pakdharti",
        serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000, socketTimeoutMS: 20000, maxIdleTimeMS: 15000,
      }).asPromise();
      st.conn = c;
      (st.all ||= []).push(c);
      console.log(`[t] db-connect ${Date.now() - t0}ms`);
      return c;
    } finally { st.connecting = null; }
  })();
  return st.connecting;
}

/** Close the connections a request opened (called by cf-worker.js a few seconds after the answer was sent). */
export async function closeRequestDB(st) {
  const list = st?.all || []; st.all = []; st.conn = null;
  await Promise.all(list.map((c) => c.close().catch(() => {})));
}

/** The raw database handle (for work the models cannot do), whichever way the connection is made. */
export async function dbHandle() {
  const c = await connectDB();
  return c.db || mongoose.connection.db;
}

export async function connectDB() {
  if (perRequest()) return requestDB();
  if (cached.conn && mongoose.connection.readyState === 1 && Date.now() - cached.at < MAX_AGE_MS) return cached.conn;
  // Another request is already connecting. Do NOT wait on ITS promise: on Workers a promise made by one request can leave
  // another request hanging for ever ("code had hung" -> error 1101). Look at the connection state with this request's own timer instead.
  if (cached.refresh && Date.now() - (cached.refreshAt || 0) < 10000) {
    for (let i = 0; i < 80 && mongoose.connection.readyState !== 1; i++) await sleep(50);
    if (mongoose.connection.readyState === 1) return cached.conn || mongoose;
    if (cached.refresh && Date.now() - (cached.refreshAt || 0) < 10000) cached.refresh = null;   // it did not finish in 4 s: this request connects for itself
  }
  if (!cached.refresh) cached.refreshAt = Date.now();
  cached.refresh ??= (async () => {
    const t0 = Date.now();
    try {
      if (mongoose.connection.readyState !== 0) await Promise.race([mongoose.disconnect().catch(() => {}), sleep(2000)]);
      // The database name is fixed here so a connection string without "/pakdharti" can never open an empty database.
      cached.conn = await mongoose.connect(process.env.MONGODB_URI, {
        maxPoolSize: 5, autoIndex: false, autoCreate: false, dbName: process.env.MONGODB_DB || "pakdharti",
        serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000, socketTimeoutMS: 20000, maxIdleTimeMS: 15000,
      });
      cached.at = Date.now();
      if (Date.now() - t0 > 1500) console.log(`[db] connect ${Date.now() - t0}ms`);
      return cached.conn;
    } catch (e) {
      cached.conn = null;
      console.error("[db] connect failed:", e?.message);
      throw e;
    } finally { cached.refresh = null; }
  })();
  return cached.refresh;
}

/** Run a database step; when it fails (stale socket, "timed out") renew the connection and run it again (up to `tries` times). For long jobs. */
export async function withDB(fn, tries = 3) {
  for (let i = 0; ; i++) {
    await connectDB();
    try { return await fn(); }
    catch (e) {
      if (i >= tries - 1) throw e;
      console.error("[db] step failed, renewing the connection:", String(e?.message || e).slice(0, 120));
      if (perRequest()) await closeRequestDB(als.getStore()); else cached.at = 0;
      await sleep(600);
    }
  }
}

/** Call at the start of a request that must not touch a database link made by an earlier request (a Worker cannot use I/O of another request: "different request"). */
export function freshDB() { if (perRequest()) return; cached.at = 0; cached.refresh = null; }

/** Measures one step and writes "[t] name 123ms" to the live log (temporary, to find what makes a first page view slow). */
export async function timed(name, fn) {
  const t0 = Date.now();
  try { return await fn(); }
  finally { console.log(`[t] ${name} ${Date.now() - t0}ms`); }
}
