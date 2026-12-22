import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config/env.js";
import { AppError } from "../src/middleware/error-handler.js";
import { FakeFirestore, FakeFieldValue } from "./helpers/fake-firestore.js";
import { createQuotaEngine } from "../src/quota/engine.js";
import { getQuotaPolicies, resetPolicyCache } from "../src/quota/policies.js";
import { createUserService } from "../src/services/user-service.js";

function startTestServer(overrides = {}, configOverrides = {}) {
  resetPolicyCache();
  const db = new FakeFirestore();
  const quotaEngine = createQuotaEngine({ db, FieldValue: FakeFieldValue, getPolicies: getQuotaPolicies });
  const userService = createUserService({ db, FieldValue: FakeFieldValue, quotaEngine });
  const revoked = [];
  const config = {
    ...loadConfig({ NODE_ENV: "test", DOCKKEY_ALLOWED_ORIGINS: "" }),
    rateLimitMaxRequests: 500,
    ...configOverrides
  };
  const app = createApp({
    config,
    overrides: {
      db,
      FieldValue: FakeFieldValue,
      quotaEngine,
      userService,
      verifyIdToken: async (token) => {
        if (token === "valid-firebase-token") {
          return {
            uid: "uid-test-1",
            email: "user@example.com",
            name: "User DockKey",
            picture: "https://example.com/avatar.png",
            firebase: { sign_in_provider: "google.com" }
          };
        }
        if (token === "expired-firebase-token") {
          const error = new Error("Token expired");
          error.code = "auth/id-token-expired";
          throw error;
        }
        if (token === "password-firebase-token") {
          return {
            uid: "uid-password",
            email: "user@example.com",
            firebase: { sign_in_provider: "password" }
          };
        }
        const error = new Error("Invalid token");
        error.code = "auth/invalid-id-token";
        throw error;
      },
      revokeRefreshTokens: async (uid) => { revoked.push(uid); },
      ...overrides
    }
  });
  const server = createServer(app);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      resolve({ base, db, revoked, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

async function call(base, path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, body: await response.json() };
}

test("health, autentikasi Google, profil, kuota, logout, dan envelope error", async () => {
  const server = await startTestServer();
  try {
    const health = await call(server.base, "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.data.status, "ok");
    assert.equal(health.body.data.quotaTimezone, "Asia/Jakarta");

    const missing = await call(server.base, "/api/auth/me");
    assert.equal(missing.status, 401);
    assert.equal(missing.body.error.code, "AUTH_REQUIRED");

    const invalid = await call(server.base, "/api/auth/google", {
      method: "POST", body: { idToken: "invalid-token-value-123456" }
    });
    assert.equal(invalid.status, 401);
    assert.equal(invalid.body.error.code, "SESSION_EXPIRED");

    const login = await call(server.base, "/api/auth/google", {
      method: "POST", body: { idToken: "valid-firebase-token" }
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.uid, "uid-test-1");
    assert.equal(login.body.data.user.plan, "free");
    assert.equal(login.body.data.quota.tools.remove_bg.limit, 5);

    const quota = await call(server.base, "/api/user/quota", { token: "valid-firebase-token" });
    assert.equal(quota.status, 200);
    assert.equal(quota.body.data.plan, "free");

    const settings = await call(server.base, "/api/user/settings", {
      method: "PATCH", token: "valid-firebase-token", body: { theme: "dark" }
    });
    assert.equal(settings.status, 200);
    assert.equal(settings.body.data.theme, "dark");

    const forbiddenSettings = await call(server.base, "/api/user/settings", {
      method: "PATCH", token: "valid-firebase-token", body: { plan: "pro" }
    });
    assert.equal(forbiddenSettings.status, 200);
    assert.equal(forbiddenSettings.body.data.plan, undefined);

    const logout = await call(server.base, "/api/auth/logout", {
      method: "POST", token: "valid-firebase-token"
    });
    assert.equal(logout.status, 200);
    assert.deepEqual(server.revoked, ["uid-test-1"]);

    const unknown = await call(server.base, "/api/tidak-ada");
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.error.code, "NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("tool tanpa auth ditolak, dan kegagalan penyedia tidak mengonsumsi kuota", async () => {
  let shouldFail = true;
  const server = await startTestServer({
    providers: {
      remove_bg: async () => {
        if (shouldFail) throw new AppError(502, "PROVIDER_UNAVAILABLE", "Penyedia sedang gangguan.");
        return { image: "aGVsbG8=", bytes: 5, format: "png", provider: "FakeProvider" };
      }
    }
  });
  try {
    const login = await call(server.base, "/api/auth/google", {
      method: "POST", body: { idToken: "valid-firebase-token" }
    });
    assert.equal(login.status, 200);

    const unauth = await call(server.base, "/api/tools/remove-bg", {
      method: "POST", body: { image: "aGVsbG8td29ybGQ=" }
    });
    assert.equal(unauth.status, 401);

    const failed = await call(server.base, "/api/tools/remove-bg", {
      method: "POST",
      token: "valid-firebase-token",
      body: { image: "aGVsbG8td29ybGQ=", requestId: "req-fail-000001" }
    });
    assert.equal(failed.status, 502);
    assert.equal(failed.body.error.code, "PROVIDER_UNAVAILABLE");

    const quotaAfterFail = await call(server.base, "/api/user/quota", { token: "valid-firebase-token" });
    assert.equal(quotaAfterFail.body.data.tools.remove_bg.used, 0);

    shouldFail = false;
    const ok = await call(server.base, "/api/tools/remove-bg", {
      method: "POST",
      token: "valid-firebase-token",
      body: { image: "aGVsbG8td29ybGQ=", requestId: "req-ok-0000001" }
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.format, "png");
    assert.equal(ok.body.meta.quota.tools.remove_bg.used, 1);

    const usage = await call(server.base, "/api/user/usage", { token: "valid-firebase-token" });
    assert.equal(usage.body.data.items.length, 2);
    assert.deepEqual(
      usage.body.data.items.map((i) => i.status).sort(),
      ["failed", "success"]
    );
  } finally {
    await server.close();
  }
});

test("token kedaluwarsa, provider non-Google, kuota habis, dan duplikasi requestId", async () => {
  const server = await startTestServer({
    providers: {
      remove_bg: async () => ({ image: "aGVsbG8=", bytes: 5, format: "png", provider: "FakeProvider" })
    }
  });
  try {
    const expired = await call(server.base, "/api/auth/me", { token: "expired-firebase-token" });
    assert.equal(expired.status, 401);
    assert.equal(expired.body.error.code, "SESSION_EXPIRED");

    const password = await call(server.base, "/api/auth/google", {
      method: "POST", body: { idToken: "password-firebase-token" }
    });
    assert.equal(password.status, 401);
    assert.equal(password.body.error.code, "GOOGLE_SIGN_IN_REQUIRED");

    const invalidBody = await call(server.base, "/api/auth/google", {
      method: "POST", body: {}
    });
    assert.equal(invalidBody.status, 400);
    assert.equal(invalidBody.body.error.code, "INVALID_REQUEST");

    const login = await call(server.base, "/api/auth/google", {
      method: "POST", body: { idToken: "valid-firebase-token" }
    });
    assert.equal(login.status, 200);

    const body = { image: "aGVsbG8td29ybGQ=" };
    for (let i = 0; i < 5; i++) {
      const res = await call(server.base, "/api/tools/remove-bg", {
        method: "POST",
        token: "valid-firebase-token",
        body: { ...body, requestId: `req-quota-${i + 1}` }
      });
      assert.equal(res.status, 200);
    }

    const exhausted = await call(server.base, "/api/tools/remove-bg", {
      method: "POST",
      token: "valid-firebase-token",
      body: { ...body, requestId: "req-quota-6" }
    });
    assert.equal(exhausted.status, 429);
    assert.equal(exhausted.body.error.code, "QUOTA_EXCEEDED");

    const duplicate = await call(server.base, "/api/tools/remove-bg", {
      method: "POST",
      token: "valid-firebase-token",
      body: { ...body, requestId: "req-quota-1" }
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, "DUPLICATE_REQUEST");

    const otherTool = await call(server.base, "/api/tools/alight-motion", {
      method: "POST",
      token: "valid-firebase-token",
      body: { action: "send", email: "user@example.com", requestId: "req-am-00001" }
    });
    assert.equal(otherTool.status, 503);
    assert.equal(otherTool.body.error.code, "PROVIDER_NOT_CONFIGURED");
  } finally {
    await server.close();
  }
});

test("rate limiting mengembalikan 429 RATE_LIMITED", async () => {
  const server = await startTestServer({}, { rateLimitMaxRequests: 2 });
  try {
    assert.equal((await call(server.base, "/api/health")).status, 200);
    assert.equal((await call(server.base, "/api/health")).status, 200);
    const third = await call(server.base, "/api/health");
    assert.equal(third.status, 429);
    assert.equal(third.body.error.code, "RATE_LIMITED");
  } finally {
    await server.close();
  }
});
