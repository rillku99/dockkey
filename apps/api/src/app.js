import express from "express";
import { loadConfig } from "./config/env.js";
import { getFirebaseServices } from "./firebase/admin.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { corsMiddleware, securityHeaders } from "./middleware/security.js";
import {
  createFirestoreRateLimitStore, createMemoryRateLimitStore, createRateLimiter
} from "./middleware/rate-limit.js";
import { requestTimeout, withTimeout } from "./middleware/timeout.js";
import { getQuotaPolicies } from "./quota/policies.js";
import { createQuotaEngine } from "./quota/engine.js";
import { createUserService } from "./services/user-service.js";
import { createToolService } from "./services/tool-service.js";
import { createAlightMotionProvider } from "./providers/alight-motion/index.js";
import { createMediaDownloaderProvider } from "./providers/media-downloader/index.js";
import { createRemoveBgProvider } from "./providers/remove-bg/index.js";
import { createAmTiktokPresetProvider } from "./providers/am-tiktok-preset/index.js";
import { createAuthController } from "./controllers/auth-controller.js";
import { createUserController } from "./controllers/user-controller.js";
import { createToolController } from "./controllers/tool-controller.js";
import { createSystemController } from "./controllers/system-controller.js";
import { createAuthRoutes } from "./routes/auth.js";
import { createUserRoutes } from "./routes/user.js";
import { createToolRoutes } from "./routes/tools.js";
import { createSystemRoutes } from "./routes/system.js";

/** Proxy malas: Firebase Admin baru diakses saat endpoint terlindungi dipanggil. */
function lazy(target) {
  return new Proxy({}, {
    get(_unused, property) {
      const value = target()[property];
      return typeof value === "function" ? value.bind(target()) : value;
    }
  });
}

export function createApp({ config = loadConfig(), overrides = {} } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy ?? false);

  const resolveFirebase = overrides.firebase ?? (() => getFirebaseServices(config));
  const db = overrides.db ?? lazy(() => resolveFirebase().db);
  const FieldValue = overrides.FieldValue ?? {
    serverTimestamp: () => resolveFirebase().FieldValue.serverTimestamp()
  };

  const verifyIdToken = overrides.verifyIdToken ??
    ((token, checkRevoked) => resolveFirebase().auth.verifyIdToken(token, checkRevoked));
  const revokeRefreshTokens = overrides.revokeRefreshTokens ??
    ((uid) => resolveFirebase().auth.revokeRefreshTokens(uid));

  const quotaEngine = overrides.quotaEngine ?? createQuotaEngine({
    db,
    FieldValue,
    getPolicies: (database) => getQuotaPolicies(database)
  });
  const userService = overrides.userService ?? createUserService({
    db,
    FieldValue,
    quotaEngine,
    defaultPlan: config.defaultPlan
  });

  const resolveMedia = createMediaDownloaderProvider(config);
  const providers = overrides.providers ?? {
    alight_motion: createAlightMotionProvider(config),
    media_downloader: resolveMedia,
    remove_bg: createRemoveBgProvider(config),
    am_tiktok_preset: createAmTiktokPresetProvider(config, resolveMedia)
  };
  const runTool = overrides.runTool ?? createToolService({
    quotaEngine,
    providers,
    withTimeout,
    maxTimeoutMs: config.requestTimeoutMs
  });

  const requireAuth = createAuthMiddleware({ verifyIdToken });
  const rateLimitStore = config.rateLimitStore === "firestore"
    ? createFirestoreRateLimitStore({ db, FieldValue })
    : createMemoryRateLimitStore();
  const rateLimit = createRateLimiter({
    windowSeconds: config.rateLimitWindowSeconds,
    maxRequests: config.rateLimitMaxRequests,
    store: rateLimitStore,
    fallbackStore: config.rateLimitStore === "firestore" ? createMemoryRateLimitStore() : undefined
  });

  const authController = createAuthController({ verifyIdToken, revokeRefreshTokens, userService, quotaEngine });
  const userController = createUserController({ userService, quotaEngine });
  const toolController = createToolController({ runTool, userService });
  const systemController = createSystemController();

  app.use(securityHeaders);
  app.use(corsMiddleware(config));
  app.use(express.json({ limit: config.maxBodyBytes }));
  app.use(requestTimeout(config));

  const api = express.Router();
  api.get("/health", rateLimit, systemController.health);
  api.use("/system", createSystemRoutes({ controller: systemController, rateLimit }));
  api.use("/auth", createAuthRoutes({ controller: authController, requireAuth, rateLimit }));
  api.use("/user", createUserRoutes({ controller: userController, requireAuth, rateLimit }));
  api.use("/tools", createToolRoutes({ controller: toolController, requireAuth, rateLimit }));
  api.use(notFoundHandler);

  app.use("/api", api);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
