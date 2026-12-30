import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, FakeFieldValue } from "./helpers/fake-firestore.js";
import { createQuotaEngine } from "../src/quota/engine.js";
import { getQuotaPolicies, resetPolicyCache } from "../src/quota/policies.js";
import { quotaDocId } from "../src/quota/jakarta-date.js";

const FIXED_NOW = new Date("2026-12-22T05:00:00.000Z"); // 12:00 WIB

function setup() {
  resetPolicyCache();
  const db = new FakeFirestore();
  const engine = createQuotaEngine({ db, FieldValue: FakeFieldValue, getPolicies: getQuotaPolicies });
  return { db, engine };
}

test("kuota harian diinisialisasi terpisah per tanggal Jakarta", async () => {
  const { db, engine } = setup();
  const first = await engine.getSnapshot("uid-1", "free", FIXED_NOW);
  assert.equal(first.date, "2026-12-22");
  assert.equal(first.timezone, "Asia/Jakarta");
  assert.equal(first.tools.media_downloader.limit, 10);
  assert.equal(first.tools.alight_motion.limit, 3);
  assert.ok(db.docs.has(`daily_quotas/${quotaDocId("uid-1", "2026-12-22")}`));

  const nextDay = await engine.getSnapshot("uid-1", "free", new Date("2026-12-21T17:00:00.000Z"));
  assert.equal(nextDay.date, "2026-12-22");
  assert.ok(db.docs.has(`daily_quotas/${quotaDocId("uid-1", "2026-12-22")}`));

  const tomorrow = await engine.getSnapshot("uid-1", "free", new Date("2026-12-22T17:00:00.000Z"));
  assert.equal(tomorrow.date, "2026-12-23");
  assert.equal(tomorrow.tools.media_downloader.used, 0);
});

test("permintaan bersamaan tidak melebihi batas kuota", async () => {
  const { db, engine } = setup();
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, (_, index) =>
      engine.reserve({
        uid: "uid-1", plan: "free", toolId: "alight_motion",
        requestId: `req-concurrent-${index}`, now: FIXED_NOW
      })
    )
  );
  const ok = results.filter((r) => r.status === "fulfilled");
  const exceeded = results.filter((r) => r.status === "rejected" && r.reason?.code === "QUOTA_EXCEEDED");
  assert.equal(ok.length, 3);
  assert.equal(exceeded.length, 5);

  const doc = db.docs.get(`daily_quotas/${quotaDocId("uid-1", "2026-12-22")}`);
  assert.equal(doc.tools.alight_motion.used, 3);
  assert.equal(doc.tools.media_downloader.used, 0);
});

test("requestId sama tidak memotong kuota dua kali", async () => {
  const { db, engine } = setup();
  const first = await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "remove_bg", requestId: "req-same-id-01", now: FIXED_NOW
  });
  assert.equal(first.duplicate, false);
  await engine.commit({ uid: "uid-1", toolId: "remove_bg", requestId: "req-same-id-01", result: { ok: true } });

  const again = await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "remove_bg", requestId: "req-same-id-01", now: FIXED_NOW
  });
  assert.equal(again.duplicate, true);
  assert.equal(again.result.ok, true);

  const doc = db.docs.get(`daily_quotas/${quotaDocId("uid-1", "2026-12-22")}`);
  assert.equal(doc.tools.remove_bg.used, 1);
});

test("refund mengembalikan kuota bila penyedia gagal dan mencatat log gagal", async () => {
  const { db, engine } = setup();
  await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "media_downloader", requestId: "req-fail-0001", now: FIXED_NOW
  });
  await engine.refund({ uid: "uid-1", toolId: "media_downloader", requestId: "req-fail-0001" });

  const quota = await engine.getSnapshot("uid-1", "free", FIXED_NOW);
  assert.equal(quota.tools.media_downloader.used, 0);
  assert.equal(quota.tools.media_downloader.remaining, 10);

  const logs = await engine.getUsageLogs("uid-1");
  assert.equal(logs.length, 1);
  assert.equal(logs[0].status, "failed");
  assert.equal(logs[0].usageAmount, 0);
});

test("kuota terpisah saat melewati tengah malam WIB", async () => {
  const { db, engine } = setup();
  const beforeMidnight = new Date("2026-12-21T16:59:59.000Z"); // 23:59:59 WIB
  const afterMidnight = new Date("2026-12-21T17:00:00.000Z"); // 00:00:00 WIB

  const first = await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "alight_motion",
    requestId: "req-before-midnight", now: beforeMidnight
  });
  assert.equal(first.view.date, "2026-12-21");
  assert.equal(first.view.tools.alight_motion.used, 1);

  for (let i = 2; i <= 3; i++) {
    await engine.reserve({
      uid: "uid-1", plan: "free", toolId: "alight_motion",
      requestId: `req-before-${i}`, now: beforeMidnight
    });
  }
  await assert.rejects(
    engine.reserve({
      uid: "uid-1", plan: "free", toolId: "alight_motion",
      requestId: "req-before-4", now: beforeMidnight
    }),
    (error) => error.code === "QUOTA_EXCEEDED"
  );

  const fresh = await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "alight_motion",
    requestId: "req-after-midnight", now: afterMidnight
  });
  assert.equal(fresh.view.date, "2026-12-22");
  assert.equal(fresh.view.tools.alight_motion.used, 1);
  assert.equal(fresh.view.tools.alight_motion.remaining, 2);
  assert.ok(db.docs.has(`daily_quotas/${quotaDocId("uid-1", "2026-12-21")}`));
});

test("requestId tidak dapat dipakai ulang untuk alat berbeda", async () => {
  const { engine } = setup();
  await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "remove_bg", requestId: "req-conflict-01", now: FIXED_NOW
  });
  await engine.commit({
    uid: "uid-1", toolId: "remove_bg", requestId: "req-conflict-01", result: { ok: true }
  });

  await assert.rejects(
    engine.reserve({
      uid: "uid-1", plan: "free", toolId: "media_downloader", requestId: "req-conflict-01", now: FIXED_NOW
    }),
    (error) => error.code === "IDEMPOTENCY_CONFLICT"
  );
});

test("reservasi pending yang macet dipulihkan setelah TTL", async () => {
  const { engine } = setup();
  await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "alight_motion", requestId: "req-stale-0001", now: FIXED_NOW
  });

  const withinTtl = new Date(FIXED_NOW.getTime() + 60 * 1000);
  await assert.rejects(
    engine.reserve({
      uid: "uid-1", plan: "free", toolId: "alight_motion", requestId: "req-stale-0001", now: withinTtl
    }),
    (error) => error.code === "REQUEST_IN_PROGRESS"
  );

  const afterTtl = new Date(FIXED_NOW.getTime() + 11 * 60 * 1000);
  const recovered = await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "alight_motion", requestId: "req-stale-0001", now: afterTtl
  });
  assert.equal(recovered.duplicate, false);
  assert.equal(recovered.view.tools.alight_motion.used, 1);
  assert.equal(recovered.view.tools.alight_motion.remaining, 2);

  await engine.commit({
    uid: "uid-1", toolId: "alight_motion", requestId: "req-stale-0001", result: { ok: true }
  });
  const logs = await engine.getUsageLogs("uid-1");
  assert.equal(logs.length, 1);
  assert.equal(logs[0].status, "success");
});

test("commit menulis usage log dengan usageAmount 1", async () => {
  const { engine } = setup();
  await engine.reserve({
    uid: "uid-1", plan: "free", toolId: "am_tiktok_preset", requestId: "req-ok-00001", now: FIXED_NOW
  });
  await engine.commit({ uid: "uid-1", toolId: "am_tiktok_preset", requestId: "req-ok-00001" });
  const logs = await engine.getUsageLogs("uid-1");
  assert.equal(logs.length, 1);
  assert.equal(logs[0].status, "success");
  assert.equal(logs[0].usageAmount, 1);
});
