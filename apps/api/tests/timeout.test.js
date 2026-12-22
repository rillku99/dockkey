import test from "node:test";
import assert from "node:assert/strict";
import { withTimeout } from "../src/middleware/timeout.js";

test("withTimeout menyelesaikan operasi cepat", async () => {
  assert.equal(await withTimeout(Promise.resolve("selesai"), 500), "selesai");
});

test("withTimeout menolak operasi lambat dengan 504", async () => {
  await assert.rejects(
    withTimeout(new Promise(() => undefined), 10),
    (error) => error.status === 504 && error.code === "REQUEST_TIMEOUT"
  );
});
