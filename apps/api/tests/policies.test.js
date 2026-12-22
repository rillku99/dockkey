import test from "node:test";
import assert from "node:assert/strict";
import { getQuotaPolicies, resetPolicyCache } from "../src/quota/policies.js";

function dbWithDoc(doc) {
  return {
    collection(name) {
      return {
        doc(id) {
          return {
            async get() {
              if (name === "system_config" && id === "tool_quotas" && doc) {
                return { exists: true, data: () => doc };
              }
              return { exists: false, data: () => undefined };
            }
          };
        }
      };
    }
  };
}

test("batas kuota dibaca dari system_config/tool_quotas", async () => {
  resetPolicyCache();
  const policies = await getQuotaPolicies(dbWithDoc({
    plan: "free",
    timezone: "Asia/Jakarta",
    tools: {
      remove_bg: { limit: 2, unit: "image", label: "Remove BG Custom" }
    }
  }), { forceRefresh: true });
  assert.equal(policies.source, "firestore");
  assert.equal(policies.tools.remove_bg.limit, 2);
  assert.equal(policies.tools.remove_bg.label, "Remove BG Custom");
  assert.equal(policies.tools.alight_motion.limit, 3);
});

test("fallback memakai konfigurasi pusat bila dokumen tidak ada", async () => {
  resetPolicyCache();
  const policies = await getQuotaPolicies(dbWithDoc(null), { forceRefresh: true });
  assert.equal(policies.source, "central_config");
  assert.equal(policies.timezone, "Asia/Jakarta");
  assert.equal(policies.tools.media_downloader.limit, 10);
});
