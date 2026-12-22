import test from "node:test";
import assert from "node:assert/strict";
import { jakartaDateString, nextJakartaResetIso, quotaDocId } from "../src/quota/jakarta-date.js";

test("tanggal WIB berganti tepat pukul 00:00 Asia/Jakarta", () => {
  // 2026-12-21 16:59:59 UTC = 2026-12-21 23:59:59 WIB
  assert.equal(jakartaDateString(new Date("2026-12-21T16:59:59.000Z")), "2026-12-21");
  // 2026-12-21 17:00:00 UTC = 2026-12-22 00:00:00 WIB
  assert.equal(jakartaDateString(new Date("2026-12-21T17:00:00.000Z")), "2026-12-22");
});

test("reset berikutnya selalu 00:00 WIB", () => {
  assert.equal(nextJakartaResetIso(new Date("2026-12-21T17:00:00.000Z")), "2026-12-22T17:00:00.000Z");
  assert.equal(nextJakartaResetIso(new Date("2026-12-22T10:30:00.000Z")), "2026-12-22T17:00:00.000Z");
  assert.equal(nextJakartaResetIso(new Date("2026-12-31T17:00:00.000Z")), "2027-01-01T17:00:00.000Z");
});

test("ID dokumen kuota memakai UID dan tanggal Jakarta", () => {
  assert.equal(quotaDocId("abc123", "2026-12-22"), "abc123_2026-12-22");
});
