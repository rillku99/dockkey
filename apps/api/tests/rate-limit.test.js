import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, FakeFieldValue } from "./helpers/fake-firestore.js";
import {
  createFirestoreRateLimitStore,
  createMemoryRateLimitStore,
  createRateLimiter,
  windowStartFor
} from "../src/middleware/rate-limit.js";

test("store Firestore berbagi hitungan lintas instance", async () => {
  const db = new FakeFirestore();
  const firstStore = createFirestoreRateLimitStore({ db, FieldValue: FakeFieldValue });
  const secondStore = createFirestoreRateLimitStore({ db, FieldValue: FakeFieldValue });
  const now = Date.UTC(2026, 11, 30, 5, 0, 10);
  const windowMs = 60_000;
  const input = { key: "uid-1:203.0.113.1", windowStart: windowStartFor(now, windowMs), windowMs, now };

  assert.equal((await firstStore.hit(input)).count, 1);
  assert.equal((await secondStore.hit(input)).count, 2);

  const docs = [...db.docs.entries()].filter(([path]) => path.startsWith("rate_limits/"));
  assert.equal(docs.length, 1);
  assert.equal(docs[0][1].count, 2);
  assert.equal(docs[0][1].windowStart, input.windowStart);
});

test("rate limiter memakai fallback memori saat store terpusat gagal", async () => {
  const failingStore = {
    kind: "firestore",
    async hit() {
      throw new Error("firestore tidak tersedia");
    }
  };
  const limiter = createRateLimiter({
    windowSeconds: 60,
    maxRequests: 1,
    store: failingStore,
    fallbackStore: createMemoryRateLimitStore()
  });

  function invoke() {
    return new Promise((resolve) => {
      const headers = {};
      const req = { auth: { uid: "uid-1" }, ip: "203.0.113.1" };
      const res = { setHeader: (name, value) => { headers[name] = value; } };
      limiter(req, res, (error) => resolve({ error, headers }));
    });
  }

  const first = await invoke();
  assert.equal(first.error, undefined);

  const second = await invoke();
  assert.equal(second.error?.code, "RATE_LIMITED");
  assert.ok(Number(second.headers["Retry-After"]) >= 1);
});
